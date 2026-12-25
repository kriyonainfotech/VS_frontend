import { useEffect, useRef, useState } from 'react';
import { DialogClose } from './dialog-close.jsx';
import { ActionIcon } from './action-icon.jsx';
import { MembershipDatePicker } from './membership-date-picker.jsx';
import { PaymentAccountField } from './payment-account-field.jsx';

export function StaffRecords({ section, options, request, refresh, amountLabel }) {
  const student = section === 'students';
  const noun = student ? 'student' : 'seat';
  const title = student ? 'Students' : 'Seats';
  const records = student ? options.students : options.seats;
  const allowed = (action) => options.permissions.includes(action + (student ? 'Student' : 'Seat'));
  const collectFees = student && options.permissions.includes('collectFees');
  const actions = allowed('edit') || allowed('remove') || collectFees;
  const phone = student && options.permissions.includes('contacts');
  const fees = student && (options.permissions.includes('fees') || collectFees);
  const dialog = useRef(null);
  const [editor, setEditor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    if (editor) dialog.current?.showModal();
  }, [editor]);

  function open(mode, record = {}) {
    setError('');
    setNotice('');
    setEditor({ mode, record, ...(mode === 'payment' && { collectionId: crypto.randomUUID() }) });
  }
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const id = editor.record.id ?? editor.record._id;
    const resource = student ? 'students' : 'seats';
    const route = 'staff/' + resource + '/' + (id ? id + '/' : '') + editor.mode;
    const term = editor.record.feeCollection;
    const paymentContext = editor.mode === 'payment'
      ? { validFrom: term.validFrom, validUntil: term.validUntil, collectionId: editor.collectionId }
      : {};
    setBusy(true);
    setError('');
    try {
      const result = await request(route, { ...values, branch: options.branch, ...paymentContext });
      dialog.current?.close();
      setNotice(editor.mode === 'payment'
        ? `${amountLabel(result.amountPaise)} recorded for ${editor.record.name}.`
        : title + ' updated.');
      await refresh();
    } catch (problem) {
      setError(problem.message);
    } finally { setBusy(false); }
  }
  if (!records) return null;
  const mode = editor?.mode;
  const term = search.trim().toLowerCase();
  const filtered = !term ? records : records.filter((row) =>
    (student ? [row.name, row.seat, row.floor, row.shift, row.phone] : [row.floor, row.seat, row.type])
      .some((value) => (value ?? '').toLowerCase().includes(term)));
  const visible = student ? filtered : [...filtered].sort((first, second) =>
    (first.floor ?? '').localeCompare(second.floor ?? '', undefined, { numeric: true, sensitivity: 'base' }) ||
    (first.seat ?? '').localeCompare(second.seat ?? '', undefined, { numeric: true, sensitivity: 'base' }));
  return <section className="staff-records-page" aria-labelledby="staff-records-title">
    <header className="workspace-heading">
      <div>
        <h1 id="staff-records-title">{title}</h1>
        <p>{options.branch} · {records.length} {records.length === 1 ? noun : title.toLowerCase()}</p>
      </div>
      {allowed('add') && <button className="portal-primary" onClick={() => open('create')}><ActionIcon name="add" />Add {noun}</button>}
    </header>
    <div className="portal-card">
      {notice && <p className="portal-message" role="status">{notice}</p>}
      {!editor && error && <p className="portal-alert" role="alert">{error}</p>}
      {records.length > 0 && <div className="portal-form attendance-roster-search">
        <label>Search {title.toLowerCase()}
          <span className="workspace-search">
            <ActionIcon name="search" />
            <input type="search" placeholder={student ? 'Name, seat, shift or mobile' : 'Floor, seat or type'}
              value={search} onChange={(event) => setSearch(event.target.value)} />
          </span>
        </label>
      </div>}
      {!records.length ? <p className="portal-muted">No {title.toLowerCase()} in this branch admin.</p>
        : !visible.length ? <div className="portal-empty" role="status">
          <p>No {title.toLowerCase()} match your search.</p>
          <button type="button" className="portal-secondary" onClick={() => setSearch('')}>Clear search</button>
        </div> : <div className="portal-table-scroll" tabIndex={0} role="region" aria-label={title}><table className="vs-cards">
      <thead><tr><th>{student ? 'Student' : 'Floor'}</th><th>Seat</th><th>{student ? 'Shift' : 'Type'}</th>
        {phone && <th>Mobile</th>}{fees && <th>Membership payment</th>}{actions && <th>Actions</th>}</tr></thead>
      <tbody>{visible.map((row) => <tr key={row.id ?? row._id}><td className="vs-card-head"><strong>{student ? row.name : row.floor}</strong></td>
        <td data-label="Seat">{row.seat || 'Unassigned'}{student && row.floor && ` · ${row.floor}`}</td><td data-label={student ? 'Shift' : 'Type'}>{student ? row.shift || '—' : row.type}</td>
        {phone && <td data-label="Mobile">{row.phone || '—'}</td>}{fees && <td data-label="Payment">{row.seat ? (row.paid ? 'Paid' : 'Pending') : '—'}</td>}
        {actions && <td className="vs-card-actions"><div className="staff-access-actions">{allowed('edit') && <button type="button" className="portal-secondary portal-icon-button"
          title={`Edit ${row.name ?? row.seat}`} aria-label={`Edit ${row.name ?? row.seat}`} onClick={() => open('edit', row)}><ActionIcon name="edit" /></button>}
          {collectFees && row.feeCollection && <button type="button" className="portal-secondary" aria-haspopup="dialog"
            aria-label={`Record payment for ${row.name}`} onClick={() => open('payment', row)}><ActionIcon name="add" />Record payment</button>}
          {allowed('remove') && (!student || row.unclaimed) && <button type="button" className="staff-revoke portal-icon-button"
            title={`Delete ${row.name ?? row.seat}`} aria-label={`Delete ${row.name ?? row.seat}`} onClick={() => open('delete', row)}><ActionIcon name="delete" /></button>}</div></td>}
      </tr>)}</tbody></table></div>}
    </div>
    {editor && <dialog ref={dialog} className="portal-card student-action-dialog" aria-labelledby="staff-record-title"
      onClose={() => setEditor(null)} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <header className="dialog-heading"><h2 id="staff-record-title">
        {mode === 'payment' ? 'Record membership payment' : `${{ create: 'Create', delete: 'Delete', edit: 'Edit' }[mode]} ${noun}`}
      </h2>
        <DialogClose disabled={busy} onClick={() => dialog.current.close()} /></header>
      <form className="portal-form" onSubmit={submit}>
        {mode === 'payment' ? <StaffPaymentFields record={editor.record} today={options.today} amountLabel={amountLabel} accounts={options.accounts} />
          : mode === 'delete' ? <p>Delete <strong>{editor.record.name ?? editor.record.seat}</strong> from {options.branch}?</p>
          : student ? <>
            <label>Student name<input name="name" defaultValue={editor.record.name} maxLength={80} required /></label>
            {mode === 'create' && <label>Student email<input type="email" name="email" required /></label>}
          </> : <>
            {mode === 'create' && <><label>Floor<input name="floor" maxLength={80} required /></label>
              <label>Seat label<input name="seat" maxLength={80} required /></label></>}
            <label>Seat type<select name="type" defaultValue={editor.record.type ?? 'fixed'}><option value="fixed">Fixed</option><option value="floating">Floating</option></select></label>
          </>}
        {error && <p className="portal-alert" role="alert">{error}</p>}
        <div className="staff-access-actions"><button type="button" disabled={busy} className="portal-secondary" onClick={() => dialog.current.close()}>Cancel</button>
          <button disabled={busy} className={mode === 'delete' ? 'portal-primary ui-danger' : 'portal-primary'}>
            {mode === 'delete' && <ActionIcon name="delete" />}{mode === 'payment' ? 'Record payment' : mode === 'delete' ? 'Delete' : 'Save'}
          </button></div>
      </form>
    </dialog>}
  </section>;
}

function StaffPaymentFields({ record, today, amountLabel, accounts }) {
  const { balancePaise, receivedPaise } = record.feeCollection;
  const balance = balancePaise === null ? undefined : (balancePaise / 100).toFixed(2);
  return <>
    <p><strong>{record.name}</strong> · {record.seat}</p>
    <p className="portal-muted">Received {amountLabel(receivedPaise)} · {balance === undefined
      ? 'Membership fee is not set' : `Balance due ${amountLabel(balancePaise)}`}</p>
    <label>Amount (INR)<input name="amount" type="number" min="0.01" max={balance ?? '9999999.99'}
      step="0.01" defaultValue={balance} required /></label>
    <MembershipDatePicker label="Received date" name="date" defaultValue={today} today={today} max={today} required />
    <PaymentAccountField accounts={accounts} />
    {balance === undefined && <label className="staff-payment-settlement">
      <input name="settlesMembership" type="checkbox" value="yes" defaultChecked />Mark membership paid
    </label>}
  </>;
}
