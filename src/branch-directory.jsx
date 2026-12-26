import { useEffect, useRef, useState } from 'react';
import { DialogClose } from './dialog-close.jsx';
import { ActionIcon } from './action-icon.jsx';
import { PhoneField } from './phone-field.jsx';
import './branch-directory.css';

export function BranchDirectory({ names, details, seats, request, onChange, branchFilter }) {
  const dialog = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [canForceDelete, setCanForceDelete] = useState(false);
  const [notice, setNotice] = useState('');
  const [staffAccounts, setStaffAccounts] = useState(null);
  const [staffError, setStaffError] = useState('');
  const [selectedStaff, setSelectedStaff] = useState([]);
  const [staffSearch, setStaffSearch] = useState('');
  const entries = new Map(details.map((entry) => [entry.name, entry]));

  const [action, setAction] = useState(null);
  useEffect(() => {
    let active = true;
    request('owner/attendance-staff')
      .then((result) => {
        if (active) {
          setStaffAccounts(result.staff ?? []);
          setStaffError('');
        }
      })
      .catch((problem) => {
        if (active) setStaffError(problem.message);
      });
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    if (action) dialog.current.showModal();
  }, [action]);

  function staffForBranch(branchName, fallback = []) {
    if (!staffAccounts) return fallback;
    return staffAccounts
      .filter((person) => person.branch?.toLowerCase() === branchName.toLowerCase())
      .map((person) => person.email);
  }

  function open(mode, entry = {}) {
    setError('');
    setCanForceDelete(false);
    setNotice('');
    setStaffSearch('');
    setSelectedStaff(mode === 'edit' ? staffForBranch(entry.name, entry.staff ?? []) : []);
    setAction({ mode, entry });
  }

  function toggleStaff(email, checked) {
    setSelectedStaff((current) => {
      const next = new Set(current);
      if (checked) next.add(email);
      else next.delete(email);
      return [...next];
    });
  }

  const deleting = action?.mode === 'delete';
  const editing = action?.mode === 'edit';
  const title = deleting ? 'Delete branch admin' : editing ? 'Edit branch admin' : 'Create branch admin';

  async function submit(event, force = false) {
    event?.preventDefault();
    const form = event?.currentTarget;
    setSaving(true);
    setError('');
    try {
      const values = deleting
        ? { name: action.entry.name, ...(force && { force: true }) }
        : {
          ...Object.fromEntries(new FormData(form)),
          ...(editing && { previousName: action.entry.name }),
          ...(staffAccounts !== null && { staff: selectedStaff }),
        };
      const path = action.mode === 'create' ? 'owner/branches' : 'owner/branches/' + action.mode;
      const branch = await request(path, values);
      const previousName = editing ? action.entry.name : undefined;
      if (deleting && force) {
        setStaffAccounts((current) => current && current.map((person) =>
          person.branch?.toLowerCase() === action.entry.name.toLowerCase()
            ? { ...person, branch: '' } : person));
      } else if (!deleting && Array.isArray(branch.staff)) {
        const assigned = new Set(branch.staff);
        setStaffAccounts((current) => current && current.map((person) => {
          if (assigned.has(person.email)) return { ...person, branch: branch.name };
          if (person.branch?.toLowerCase() === branch.name.toLowerCase() ||
              (previousName && person.branch?.toLowerCase() === previousName.toLowerCase())) {
            return { ...person, branch: '' };
          }
          return person;
        }));
      }
      onChange(branch, deleting, previousName);
      setCanForceDelete(false);
      dialog.current.close();
      setNotice(branch.name + (deleting ? ' deleted.' : editing ? ' updated.' : ' created.'));
    } catch (problem) {
      setError(problem.message);
      if (deleting && /linked to seats|cannot be deleted/i.test(problem.message)) {
        setCanForceDelete(true);
      }
    } finally {
      setSaving(false);
    }
  }

  const term = staffSearch.trim().toLowerCase();
  const visibleStaffOptions = (staffAccounts ?? []).filter((person) =>
    !term || [person.name, person.email, person.role, person.branch].some((value) => (value || '').toLowerCase().includes(term)));
  const staffByEmail = new Map((staffAccounts ?? []).map((person) => [person.email, person]));

  return <section className="branch-directory" aria-labelledby="branches-title">
    <header className="branch-directory-heading workspace-heading">
      <div><h1 id="branches-title">Branch Admin</h1><p>{names.length} {names.length === 1 ? 'branch admin' : 'branch admins'} in your workspace</p></div>
      <button className="portal-primary" aria-haspopup="dialog" onClick={() => open('create')}><ActionIcon name="add" />Create branch admin</button>
    </header>
    {notice && <p className="portal-message" role="status">{notice}</p>}
    {names.length === 0 && <p className="portal-card">{branchFilter ? 'No configured branch admin matches this filter.' : 'Create your first branch admin to start adding seats and assigning management.'}</p>}
    <div className="branch-cards">{names.map((name) => {
      const entry = entries.get(name) ?? { name };
      const inventory = seats?.filter((seat) => seat.branch === name);
      const assignedStaff = staffForBranch(name, entry.staff ?? []);
      return <article className="branch-card" key={name}>
        <header><span className="branch-monogram" aria-hidden="true">{Array.from(name)[0]?.toUpperCase()}</span><h2>{name}</h2></header>
        <dl>
          <div><dt>Address</dt><dd>{entry.address || '—'}</dd></div>
          <div><dt>Google Maps</dt><dd>{entry.mapsUrl ? <a href={entry.mapsUrl} target="_blank" rel="noopener noreferrer">Open map ↗</a> : '—'}</dd></div>
          <div><dt>Contact person</dt><dd>{entry.contactPerson || '—'}</dd></div>
          <div><dt>Mobile</dt><dd>{entry.phone ? <a href={'tel:+91' + entry.phone}>{entry.phone}</a> : '—'}</dd></div>
          <div><dt>Management</dt><dd>{assignedStaff.length ? <ul className="branch-staff-list">{assignedStaff.map((email) => {
            const person = staffByEmail.get(email);
            return <li key={email} title={email}>{person?.name || email}</li>;
          })}</ul> : '—'}</dd></div>
        </dl>
        <footer><span>Seats <b>{inventory?.length ?? '—'}</b></span><span>Management <b>{assignedStaff.length}</b></span></footer>
        <div className="branch-actions">
          <button type="button" className="portal-secondary portal-icon-button" aria-haspopup="dialog"
            title={'Edit ' + name} aria-label={'Edit ' + name} onClick={() => open('edit', entry)}><ActionIcon name="edit" /></button>
          <button type="button" className="portal-secondary ui-danger portal-icon-button" aria-haspopup="dialog"
            title={'Delete ' + name} aria-label={'Delete ' + name} onClick={() => open('delete', entry)}><ActionIcon name="delete" /></button>
        </div>
      </article>;
    })}</div>
    {action && <dialog onClose={() => setAction(null)} ref={dialog} className="portal-card student-action-dialog branch-dialog" aria-labelledby="create-branch-title"
      onCancel={(event) => { if (saving) event.preventDefault(); }}>
      <header className="dialog-heading"><h2 id="create-branch-title">{title}</h2>
        <DialogClose disabled={saving} onClick={() => dialog.current.close()} /></header>
      <form className="portal-form" onSubmit={submit}>
        {deleting ? <p>Delete <strong>{action.entry.name}</strong> from your branch admins?</p> : <>
        <label>Branch admin name<input name="name" defaultValue={action.entry.name} autoFocus required maxLength={80} placeholder="e.g. Satellite" /></label>
        <label>Address (optional)<textarea name="address" defaultValue={action.entry.address} rows={2} maxLength={300} placeholder="Street, area and city" /></label>
        <label>Google Maps link (optional)<input name="mapsUrl" type="url" defaultValue={action.entry.mapsUrl ?? ''} maxLength={500} placeholder="https://maps.app.goo.gl/..." /></label>
        <div className="branch-contact-fields">
          <label>Contact person (optional)<input name="contactPerson" defaultValue={action.entry.contactPerson} maxLength={80} /></label>
          <PhoneField label="Mobile (optional)" name="phone" defaultValue={action.entry.phone} />
        </div>
        <fieldset className="branch-staff-picker">
          <legend>Management members ({selectedStaff.length} selected)</legend>
          {staffError ? <p className="portal-alert" role="alert">{staffError}</p>
            : staffAccounts === null ? <p className="portal-muted">Loading management accounts…</p>
            : !staffAccounts.length ? <p className="portal-muted">No management accounts yet. Add management under Management to assign them here.</p>
            : <>
              {staffAccounts.length > 4 && <input type="search" value={staffSearch} onChange={(event) => setStaffSearch(event.target.value)}
                placeholder="Search management by name, email or branch admin" aria-label="Search management by name, email or branch admin" />}
              {!visibleStaffOptions.length ? <p className="portal-muted">No management accounts match your search.</p>
                : <div className="branch-staff-options">{visibleStaffOptions.map((person) => {
                  const checked = selectedStaff.includes(person.email);
                  const currentBranch = person.branch || '';
                  const sameBranch = editing && currentBranch.toLowerCase() === (action.entry.name ?? '').toLowerCase();
                  const hint = sameBranch
                    ? (checked ? 'Assigned' : 'Will be unassigned')
                    : currentBranch
                      ? (checked ? 'Moves from ' + currentBranch : 'Currently in ' + currentBranch)
                      : 'Unassigned';
                  const subline = [person.name && person.email, hint].filter(Boolean).join(' · ');
                  return <label key={person.email} className={checked ? 'is-selected' : undefined}>
                    <input type="checkbox" checked={checked} disabled={saving}
                      onChange={(event) => toggleStaff(person.email, event.target.checked)} />
                    <span><strong>{person.name || person.email}</strong><small>{subline}</small></span>
                  </label>;
                })}</div>}
            </>}
        </fieldset>
        </>}
        {error && <p className="portal-alert" role="alert">{error}{canForceDelete && ' Deleting anyway will remove this branch admin, its seats and shift defaults, archive its active payment accounts, and unlink assigned management and students (payment history stays safe).'}</p>}
        <footer>
          <button type="button" className="portal-secondary" disabled={saving} onClick={() => dialog.current.close()}>Cancel</button>
          {deleting && canForceDelete ? (
            <button type="button" className="portal-primary ui-danger" disabled={saving} onClick={() => submit(null, true)}>
              <ActionIcon name="delete" />{saving ? 'Deleting…' : 'Delete anyway'}
            </button>
          ) : (
            <button className={deleting ? 'portal-primary ui-danger' : 'portal-primary'} disabled={saving}>
              {deleting && <ActionIcon name="delete" />}{saving ? 'Saving…' : editing ? 'Save changes' : title}
            </button>
          )}
        </footer>
      </form>
    </dialog>}
  </section>;
}
