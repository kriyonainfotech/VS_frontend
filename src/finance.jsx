import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DialogClose } from './dialog-close.jsx';
import { ActionIcon } from './action-icon.jsx';
import { BranchFilter } from './branch-filter.jsx';
import { MembershipDatePicker } from './membership-date-picker.jsx';
import { downloadFinanceWorkbook } from './finance-export.js';
import { PaymentAccountField } from './payment-account-field.jsx';
import { RevenueBreakdown, RevenueComparisonChart } from './revenue.jsx';
import './finance.css';

const periods = [['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
const timestamp = (day) => Date.parse(day + 'T00:00:00Z');
const dayMs = 86400000;
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const scopeOf = (entry) => entry.branch ? 'branch:' + entry.branch.toLowerCase()
  : entry.type === 'expense' ? 'shared' : 'unassigned';
const branchOf = (entry) => entry.branch || (entry.type === 'expense' ? 'Shared' : 'Unassigned');
const sameBranch = (left = '', right = '') => left.toLowerCase() === right.toLowerCase();

const accountOwner = (entry) => entry.accountOwner || 'Superadmin';
const accountLabel = (entry) => (entry.accountName ?? entry.method) + ' · ' + accountOwner(entry);

function accountBreakdown(entries) {
  const labels = new Map(entries.map((entry) => [entry.accountId, accountLabel(entry)]));
  return [...summarize(entries, (entry) => entry.accountId)]
    .map(([id, amount]) => [labels.get(id), amount]);
}

function summarize(entries, key) {
  const groups = new Map();
  for (const entry of entries) {
    const label = key(entry);
    groups.set(label, (groups.get(label) ?? 0) + entry.amountPaise);
  }
  return groups;
}

function FinanceChart({ start, end, totals, total, amountLabel, kind, label }) {
  const days = Array.from({ length: (timestamp(end) - timestamp(start)) / dayMs + 1 }, (_, index) =>
    new Date(timestamp(start) + index * dayMs).toISOString().slice(0, 10));
  const rawPeak = Math.max(100, ...totals.values());
  const unit = 10 ** Math.floor(Math.log10(rawPeak / 2));
  const peak = Math.ceil(rawPeak / (unit * 2)) * unit * 2;
  const step = days.length > 14 ? 7 : 1;
  return <section className="portal-card finance-chart" aria-labelledby="finance-chart-title">
    <div className="finance-section-heading">
      <h2 id="finance-chart-title">Daily {label.toLowerCase()}</h2>
      <div className="finance-legend"><span data-kind={kind}>{label}</span></div>
    </div>
    <div className="finance-chart-layout" role="img"
      aria-label={`${label} by day. Total ${label.toLowerCase()} ${amountLabel(total)}.`}>
      <div className="finance-chart-scale" aria-hidden="true">
        {[peak, peak / 2, 0].map((value) => <span key={value}>{amountLabel(value).replace(/\.00$/, '')}</span>)}
      </div>
      <div className="finance-chart-grid" style={{ '--finance-days': days.length }}>
        {days.map((date, index) => {
          const amount = totals.get(date) ?? 0;
          const dayLabel = shortDate.format(timestamp(date));
          return <div key={date} className="finance-chart-day"
            title={`${dayLabel} · ${label} ${amountLabel(amount)}`}>
            <div className="finance-bars" aria-hidden="true">
              <span data-kind={kind} style={{ height: `${amount / peak * 100}%` }} />
            </div>
            <small>{index % step === 0 ? dayLabel : ''}</small>
          </div>;
        })}
      </div>
    </div>
  </section>;
}

function Breakdown({ title, rows, amountLabel, kind }) {
  const max = Math.max(1, ...rows.map(([, amount]) => amount));
  return <section className="portal-card finance-breakdown" data-kind={kind}>
    <h2>{title}</h2>
    {rows.length ? <ul>{rows.map(([label, amount]) => <li key={label}>
      <div><span>{label}</span><strong>{amountLabel(amount)}</strong></div>
      <span className="finance-meter" aria-hidden="true"><span style={{ width: `${amount / max * 100}%` }} /></span>
    </li>)}</ul> : <p className="portal-muted">No transactions in this period.</p>}
  </section>;
}

function ExpenseDialog({ dialog, expense, data, today, initialBranch, request, onChange, initialRemoving }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [removing, setRemoving] = useState(initialRemoving);
  const branches = [...new Set([...data.activeBranches, ...(expense?.branch ? [expense.branch] : [])])].sort();
  const [expenseBranch, setExpenseBranch] = useState(expense?.branch ?? initialBranch);
  const date = expense?.date ?? (data.end < today ? data.end : today);
  const [id] = useState(() => expense?._id ?? crypto.randomUUID());

  async function save(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setFailure('');
    try {
      if (removing) {
        await request('owner/finance/expense/' + id + '/void', { version: expense.updatedAt });
      } else {
        await request('owner/finance/expense', { ...values, id, ...(expense && { version: expense.updatedAt }) });
      }
      dialog.current.close();
      onChange(removing ? 'Expense removed from reports.' : 'Expense saved.');
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="portal-form finance-expense-form" onSubmit={save}>
    <header className="dialog-heading">
      <h2 id="expense-dialog-title">{removing ? 'Remove expense?' : expense ? 'Edit expense' : 'Add expense'}</h2>
      <DialogClose disabled={busy} onClick={() => dialog.current.close()} />
    </header>
    {failure && <p className="portal-alert" role="alert">{failure}</p>}
    {removing ? <p>Remove {expense.title} ({(expense.amountPaise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}) from the ledger and profit totals?</p> : <>
      <div className="finance-form-grid">
        <label>Amount (INR)<input name="amount" type="number" min="0.01" max="9999999.99" step="0.01"
          defaultValue={expense ? (expense.amountPaise / 100).toFixed(2) : ''} required /></label>
        <MembershipDatePicker label="Date" name="date" defaultValue={date} today={today} max={today} required />
        <label>Category<select name="category" defaultValue={expense?.category ?? ''} required>
          <option value="" disabled>Select category</option>
          {[...new Set([...data.categories, ...(expense ? [expense.category] : [])])].map((category) =>
            <option key={category}>{category}</option>)}
        </select></label>
        <label>Branch Admin<select name="branch" value={expenseBranch} onChange={(event) => setExpenseBranch(event.target.value)}>
          {data.allowShared && <option value="">Shared across branch admins</option>}
          {branches.map((branch) => <option key={branch}>{branch}</option>)}
        </select></label>
        <PaymentAccountField key={expenseBranch} accounts={data.accounts.filter((account) => sameBranch(account.branch, expenseBranch))}
          defaultAccount={expenseBranch === expense?.branch ? expense.accountId : undefined}
          savedAccount={expenseBranch === expense?.branch ? expense.accountName : undefined} />
      </div>
      <label>Description (optional)<input name="description" maxLength={250} defaultValue={expense?.description ?? ''} /></label>
    </>}
    <div className="finance-actions">
      <button className={removing ? 'portal-primary ui-danger' : 'portal-primary'} disabled={busy}>
        {removing && <ActionIcon name="delete" />}{removing ? 'Remove expense' : 'Save expense'}
      </button>
      {expense && <button className={removing ? 'portal-secondary' : 'portal-secondary ui-danger'} type="button" disabled={busy} onClick={() => setRemoving(!removing)}>
        {!removing && <ActionIcon name="delete" />}{removing ? 'Back' : 'Remove'}
      </button>}
    </div>
  </form>;
}

function PaymentVoidDialog({ dialog, payment, request, amountLabel, formatDate, onVoided }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  async function confirm(event) {
    event.preventDefault();
    setBusy(true);
    setFailure('');
    try {
      const { studentId, _id, date, amountPaise } = payment;
      const result = await request(`owner/students/${studentId}/payments/${_id}/hide-finance`, { date, amountPaise });
      dialog.current.close();
      onVoided(result);
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="portal-form" onSubmit={confirm}
    onKeyDown={(event) => { if (busy && event.key === 'Escape') event.preventDefault(); }}>
    <header className="dialog-heading">
      <h2 id="payment-void-title">Remove from Finance?</h2>
      <DialogClose disabled={busy} onClick={() => dialog.current.close()} />
    </header>
    {failure && <p className="portal-alert" role="alert">{failure}</p>}
    <p>{payment.title} · {amountLabel(payment.amountPaise)} · {payment.method} · {formatDate(payment.date)}</p>
    <p>This hides the entry from Collection entries, Finance totals, and account balances. The student’s payment status and receipt stay Paid.</p>
    <div className="finance-actions">
      <button type="button" className="portal-secondary" disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
      <button className="portal-primary ui-danger" disabled={busy}><ActionIcon name="delete" />{busy ? 'Removing…' : 'Remove from Finance'}</button>
    </div>
  </form>;
}

function TransactionLedger({ entries, mode = 'collection', amountLabel, formatDate, onEdit }) {
  const [search, setSearch] = useState('');
  const expensesOnly = mode === 'expenses';
  const title = expensesOnly ? 'Expense entries' : 'Collection entries';
  const term = search.trim().toLowerCase();
  const visible = !term ? entries : entries.filter((entry) =>
    [entry.title, entry.category, entry.branch, entry.method, entry.accountName, accountOwner(entry)]
      .some((value) => (value ?? '').toLowerCase().includes(term)));
  const matching = new Set(visible);
  const searching = visible.length !== entries.length;
  const entryCount = (count) => `${count} ${count === 1 ? 'entry' : 'entries'}`;
  return <section className="portal-card finance-ledger">
    <div className="finance-section-heading">
      <h2>{title}</h2>
      {searching && <span className="finance-print-hidden">{entryCount(visible.length)}</span>}
      <span className={searching ? 'finance-print-only' : undefined}>{entryCount(entries.length)}</span>
    </div>
    {entries.length > 5 && <div className="portal-form attendance-roster-search finance-print-hidden">
      <label>Search {expensesOnly ? 'expenses' : 'collections'}
        <span className="workspace-search">
          <ActionIcon name="search" />
          <input type="search" placeholder={expensesOnly ? 'Description, category, branch admin or mode' : 'Student, branch admin or mode'}
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </span>
      </label>
    </div>}
    {searching && !visible.length && <p className="portal-muted finance-print-hidden">No matching entries.</p>}
    {entries.length ? <div className={visible.length ? 'portal-table-scroll' : 'portal-table-scroll finance-print-only'}
      tabIndex={0} role="region" aria-label={title}><table className="vs-cards">
      <thead><tr><th scope="col">Date</th><th scope="col">{expensesOnly ? 'Expense' : 'Student'}</th><th scope="col">Branch Admin</th>
        <th scope="col">Payment account</th><th scope="col">Amount</th><th scope="col" className="finance-print-hidden">Action</th></tr></thead>
      <tbody>{entries.map((entry) => <tr key={entry.type + entry._id} className={matching.has(entry) ? undefined : 'finance-print-only'}>
        <td data-label="Date">{formatDate(entry.date)}</td>
        <td className="vs-card-head"><strong>{entry.title}</strong><small>{entry.category}</small></td>
        <td data-label="Branch Admin">{branchOf(entry)}{entry.branchInferred && <small>Inferred</small>}</td>
        <td data-label="Account">{entry.accountName ?? entry.method}
          <small>{accountOwner(entry)}{entry.accountName && entry.accountName !== entry.method && ' · ' + entry.method}</small>
        </td>
        <td className="finance-amount" data-label="Amount" data-kind={entry.type}>
          {amountLabel(entry.amountPaise)}
        </td>
        <td className="vs-card-actions finance-print-hidden">
          {entry.type === 'expense' && <button type="button" className="portal-secondary portal-icon-button"
            title={'Edit expense ' + entry.title} aria-label={'Edit expense ' + entry.title} onClick={() => onEdit(entry)}><ActionIcon name="edit" /></button>}
          {entry.type === 'expense' && <button type="button" className="portal-secondary portal-icon-button ui-danger"
            title={'Delete expense ' + entry.title} aria-label={'Delete expense ' + entry.title}
            onClick={() => onEdit(entry, true)}><ActionIcon name="delete" /></button>}
          {entry.canVoid && <button type="button" className="portal-secondary portal-icon-button ui-danger"
            title="Remove from Finance" aria-label={'Remove from Finance for ' + entry.title} onClick={() => onEdit(entry)}><ActionIcon name="delete" /></button>}
        </td>
      </tr>)}</tbody>
    </table></div> : <p className="portal-muted">No {expensesOnly ? 'expenses' : 'collections'} for this period and branch admin.</p>}
  </section>;
}

function CategoryEditor({ request, onSaved, onCancel }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  async function save(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setFailure('');
    try {
      const { category } = await request('owner/finance/categories', values);
      onSaved(category);
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="portal-card finance-print-hidden" aria-labelledby="finance-category-title">
    <h2 id="finance-category-title">Add category</h2>
    <form className="portal-form" onSubmit={save}>
      <label>Category name<input name="name" maxLength={60} autoFocus required /></label>
      {failure && <p className="portal-alert" role="alert">{failure}</p>}
      <div className="finance-actions">
        <button className="portal-primary" disabled={busy}>Save category</button>
        <button type="button" className="portal-secondary" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  </section>;
}

function FinanceAccounts({ request, amountLabel, onChanged, branch, superadmin, isOwner }) {
  const [data, setData] = useState(null);
  const [revision, setRevision] = useState(0);
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(undefined);
  const [deleting, setDeleting] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const editor = useRef(null);
  const deleteDialog = useRef(null);

  useEffect(() => {
    let active = true;
    request('owner/finance/accounts').then((result) => {
      if (active) setData(result);
    }).catch((error) => {
      if (active) setFailure(error.message);
    });
    return () => { active = false; };
  }, [request, revision]);

  useEffect(() => {
    if (editing !== undefined) editor.current.showModal();
  }, [editing]);

  useEffect(() => {
    if (deleting) deleteDialog.current.showModal();
  }, [deleting]);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setFailure('');
    setMessage('');
    try {
      if (editing) {
        await request('owner/finance/accounts/update', {
          ...values, id: editing.id, version: editing.version, action: 'edit',
        });
      } else {
        await request('owner/finance/accounts', values);
      }
      editor.current.close();
      setMessage(editing ? 'Account updated.' : 'Account created.');
      if (!editing) setShowArchived(false);
      setRevision((value) => value + 1);
      onChanged();
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(account, action) {
    setBusy(true);
    setFailure('');
    setMessage('');
    try {
      await request('owner/finance/accounts/update', { id: account.id, version: account.version, action });
      if (action === 'archive') {
        deleteDialog.current.close();
      }
      setMessage(action === 'archive' ? 'Account removed from payment choices.' : 'Account restored.');
      setRevision((value) => value + 1);
      onChanged();
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  const scopedAccounts = data?.accounts.filter((account) => superadmin ? !account.branch :
    !branch || account.branch.toLowerCase() === branch.toLowerCase()) ?? [];
  const activeAccounts = scopedAccounts.filter((account) => !account.archived);
  const archivedAccounts = scopedAccounts.filter((account) => account.archived);
  const visible = showArchived ? archivedAccounts : activeAccounts;
  const groupByBranch = !branch && !superadmin && isOwner;
  const accountGroups = groupByBranch ? [...visible.reduce((groups, account) => {
    const label = account.branch || 'Superadmin';
    const key = label.toLowerCase();
    const list = groups.get(key)?.accounts ?? [];
    list.push(account);
    groups.set(key, { label, accounts: list });
    return groups;
  }, new Map()).values()].sort((a, b) => {
    if (a.label === 'Superadmin') return 1;
    if (b.label === 'Superadmin') return -1;
    return a.label.localeCompare(b.label);
  }).map((group) => ({
    ...group,
    accounts: [...group.accounts].sort((a, b) => a.name.localeCompare(b.name)),
  })) : [{ label: '', accounts: visible }];

  function renderAccountCard(account) {
    return <article key={account.id} className="portal-card finance-account-card">
      <header>
        <div>
          <h3>{account.name}</h3>
          <small>{account.branch || 'Superadmin'} · {account.method}</small>
        </div>
        <div className="finance-account-actions finance-print-hidden">
          {account.archived ? <button type="button" className="portal-secondary" disabled={busy}
            onClick={() => changeStatus(account, 'restore')}>Restore</button> : <>
            <button type="button" className="portal-secondary portal-icon-button" disabled={busy}
              aria-label={`Edit ${account.name}`} title={`Edit ${account.name}`}
              onClick={() => { setFailure(''); setEditing(account); }}><ActionIcon name="edit" /></button>
            <button type="button" className="portal-secondary portal-icon-button ui-danger" disabled={busy}
              aria-label={`Delete ${account.name}`} title={`Delete ${account.name}`}
              onClick={() => { setFailure(''); setDeleting(account); }}><ActionIcon name="delete" /></button>
          </>}
        </div>
      </header>
      <dl>
        <div className="finance-account-balance" data-negative={account.balancePaise < 0}>
          <dt>Current balance</dt><dd>{amountLabel(account.balancePaise)}</dd>
        </div>
        <div><dt>Opening</dt><dd>{amountLabel(account.openingPaise)}</dd></div>
        <div><dt>Received</dt><dd>{amountLabel(account.receivedPaise)}</dd></div>
        <div><dt>Spent</dt><dd>{amountLabel(account.spentPaise)}</dd></div>
      </dl>
    </article>;
  }

  return <>
    {failure && !deleting && editing === undefined && <div className="finance-actions">
      <p className="portal-alert" role="alert">{failure}</p>
      <button type="button" className="portal-secondary" onClick={() => {
        setFailure('');
        setRevision((value) => value + 1);
      }}>Reload accounts</button>
    </div>}
    {message && <p className="portal-message" role="status">{message}</p>}
    {!data && !failure && <p className="portal-muted" role="status">Loading accounts…</p>}
    {data && <>
      <section className="finance-accounts" aria-labelledby="finance-balances-title">
        <div className="finance-section-heading">
          <h2 id="finance-balances-title">{showArchived ? 'Archived accounts' : 'Account balances'}</h2>
          <div className="finance-actions finance-print-hidden">
            {(showArchived || archivedAccounts.length > 0) && <button type="button" className="portal-secondary"
              onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Active accounts' : 'Archived accounts'}</button>}
            {!superadmin && <button type="button" className="portal-primary" disabled={busy || (isOwner && !data.branches?.length)}
              onClick={() => { setFailure(''); setEditing(null); }}>
              <ActionIcon name="add" />Create account
            </button>}
          </div>
        </div>
        <p className="portal-muted">{branch || (superadmin ? 'Superadmin' : 'All accounts')}</p>
        {visible.length ? (groupByBranch ? <div className="finance-account-groups">
          {accountGroups.map((group) => <section key={group.label} className="finance-account-group" aria-label={group.label}>
            <div className="finance-account-group-heading">
              <h3>{group.label}</h3>
              <span>{group.accounts.length} {group.accounts.length === 1 ? 'account' : 'accounts'}</span>
            </div>
            <div className="finance-accounts-layout">{group.accounts.map(renderAccountCard)}</div>
          </section>)}
        </div> : <div className="finance-accounts-layout">{visible.map(renderAccountCard)}</div>)
          : <p className="portal-muted">{showArchived ? 'No archived accounts.' : 'No active accounts. Create a Cash or UPI account to get started.'}</p>}
      </section>
      <dialog ref={editor} className="portal-card student-action-dialog finance-account-create finance-print-hidden"
        aria-labelledby="finance-new-account-title" onClose={() => { setEditing(undefined); setFailure(''); }}
        onCancel={(event) => { if (busy) event.preventDefault(); }}>
        {editing !== undefined && <form className="portal-form" onSubmit={save}>
          <header className="dialog-heading">
            <h2 id="finance-new-account-title">{editing ? 'Edit account' : 'Create account'}</h2>
            <DialogClose disabled={busy} onClick={() => editor.current.close()} />
          </header>
          {failure && <p className="portal-alert" role="alert">{failure}</p>}
          <label>Account name<input name="name" maxLength={70} defaultValue={editing?.name} required /></label>
          {isOwner && (editing?.builtIn ? <label>Branch<input value={editing.branch || 'Superadmin'} readOnly /></label> :
          <label>Branch
            <select name="branch" required defaultValue={editing?.branch || branch}>
              <option value="" disabled>Select branch</option>
              {data.branches.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>)}
          {editing?.builtIn ? <label>Payment method<input value={editing.method} readOnly /></label> :
          <label>Payment method<select name="method" defaultValue={editing?.method ?? ''} required>
            <option value="" disabled>Select method</option>
            {[...new Set([...data.paymentModes, ...(editing?.method ? [editing.method] : [])])].map((method) =>
              <option key={method}>{method}</option>)}
          </select></label>}
          <label>Opening balance (INR)<input name="openingBalance" type="number" step="0.01" inputMode="decimal"
            min="-9999999.99" max="9999999.99" defaultValue={editing ? (editing.openingPaise / 100).toFixed(2) : '0'} required /></label>
          <div className="finance-actions">
            <button className="portal-primary" disabled={busy}><ActionIcon name={editing ? 'edit' : 'add'} />
              {editing ? 'Save changes' : 'Create account'}
            </button>
            <button type="button" className="portal-secondary" disabled={busy} onClick={() => editor.current.close()}>Cancel</button>
          </div>
        </form>}
      </dialog>
    </>}
    <dialog ref={deleteDialog} className="portal-card student-action-dialog finance-print-hidden"
      aria-labelledby="finance-account-delete-title" onClose={() => setDeleting(null)}
      onCancel={(event) => { if (busy) event.preventDefault(); }}>
      {deleting && <>
        <header className="dialog-heading">
          <h2 id="finance-account-delete-title">Delete account?</h2>
          <DialogClose disabled={busy} onClick={() => deleteDialog.current.close()} />
        </header>
        <p><strong>{deleting.name}</strong> will be archived and removed from payment choices. Its past transactions stay in your reports.</p>
        {failure && <p className="portal-alert" role="alert">{failure}</p>}
        <div className="finance-actions">
          <button type="button" className="portal-secondary" disabled={busy} onClick={() => deleteDialog.current.close()}>Cancel</button>
          <button type="button" className="portal-primary ui-danger" disabled={busy}
            onClick={() => changeStatus(deleting, 'archive')}><ActionIcon name="delete" />Delete account</button>
        </div>
      </>}
    </dialog>
  </>;
}

function FinanceTransfers({ request, amountLabel, formatDate, branch: selectedBranch, isOwner }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [editingTransfer, setEditingTransfer] = useState(null);
  const [deletingTransfer, setDeletingTransfer] = useState(null);
  const [fromBranch, setFromBranch] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [branch, setBranch] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const dialog = useRef(null);
  const deleteDialog = useRef(null);
  const pending = useRef(null);
  const endpoint = 'owner/finance/transfers';

  useEffect(() => {
    let active = true;
    request(endpoint).then((result) => {
      if (active) setData(result);
    }).catch((error) => {
      if (active) setFailure(error.message);
    });
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  useEffect(() => {
    if (deletingTransfer && deleteDialog.current && !deleteDialog.current.open) deleteDialog.current.showModal();
  }, [deletingTransfer]);

  function openTransfer() {
    const allowedSources = data?.sourceBranches ?? data?.branches ?? [];
    const initialBranch = selectedBranch
      ? (allowedSources.find((name) => sameBranch(name, selectedBranch)) ?? allowedSources[0] ?? '')
      : (!isOwner && allowedSources.length === 1 ? allowedSources[0] : '');
    setFailure('');
    setMessage('');
    setEditingTransfer(null);
    setFromBranch(initialBranch);
    setSourceId('');
    setBranch('');
    setDestinationId('');
    setAmount('');
    setDate('');
    pending.current = null;
    setOpen(true);
    request(endpoint).then(setData).catch(() => {});
  }

  function openEditTransfer(entry) {
    setFailure('');
    setMessage('');
    setEditingTransfer(entry);
    setFromBranch(entry.sourceBranch || '');
    setSourceId(entry.sourceId || '');
    setBranch(entry.branch || '');
    setDestinationId(entry.destinationId || '');
    setAmount((entry.amountPaise / 100).toFixed(2));
    setDate(entry.date || '');
    pending.current = null;
    setOpen(true);
    request(endpoint).then(setData).catch(() => {});
  }

  function closeTransfer() {
    dialog.current.close();
  }

  const sourceBranches = data?.sourceBranches ?? data?.branches ?? [];
  const filterBranch = selectedBranch
    ? (data?.branches.find((name) => sameBranch(name, selectedBranch)) ?? selectedBranch)
    : '';
  const sources = data && fromBranch ? data.accounts.filter((account) => sameBranch(account.branch, fromBranch)) : [];
  const effectiveSourceId = sources.some((account) => account.id === sourceId) ? sourceId : '';
  const destinations = data && branch ? data.accounts.filter((account) => sameBranch(account.branch, branch) && account.id !== effectiveSourceId) : [];
  const effectiveDestinationId = destinations.some((account) => account.id === destinationId) ? destinationId : '';
  const source = sources.find((account) => account.id === effectiveSourceId);
  const destination = destinations.find((account) => account.id === effectiveDestinationId);
  const sourceAvailablePaise = source
    ? source.balancePaise
      + (editingTransfer && editingTransfer.sourceId === source.id ? editingTransfer.amountPaise : 0)
      - (editingTransfer && editingTransfer.destinationId === source.id ? editingTransfer.amountPaise : 0)
    : 0;
  const overBalance = source && Math.round(Number(amount) * 100) > sourceAvailablePaise;
  const transfers = data ? data.transfers.filter((entry) =>
    !filterBranch || sameBranch(entry.sourceBranch, filterBranch) || sameBranch(entry.branch, filterBranch)) : [];

  async function submit(event) {
    event.preventDefault();
    if (busy || !source || !destination || overBalance) return;
    setBusy(true);
    setFailure('');
    setMessage('');
    try {
      if (editingTransfer) {
        await request(`${endpoint}/${editingTransfer._id}/edit`, {
          sourceId: effectiveSourceId, sourceBranch: source.branch,
          branch: destination.branch, destinationId: effectiveDestinationId,
          amount, ...(date && { date }),
        });
        dialog.current.close();
        setMessage('Transfer updated.');
      } else {
        const previous = pending.current;
        const retry = previous && previous.sourceId === effectiveSourceId && previous.destinationId === effectiveDestinationId &&
          sameBranch(previous.sourceBranch, source.branch) && sameBranch(previous.branch, destination.branch) && previous.amount === amount;
        pending.current = {
          id: retry ? previous.id : crypto.randomUUID(),
          sourceId: effectiveSourceId, sourceBranch: source.branch,
          branch: destination.branch, destinationId: effectiveDestinationId, amount,
        };
        await request(endpoint, pending.current);
        pending.current = null;
        dialog.current.close();
        setMessage('Transfer recorded.');
      }
      setData(await request(endpoint));
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(event) {
    event.preventDefault();
    if (busy || !deletingTransfer) return;
    setBusy(true);
    setFailure('');
    setMessage('');
    try {
      await request(`${endpoint}/${deletingTransfer._id}/delete`, {});
      deleteDialog.current.close();
      setMessage('Transfer deleted.');
      setData(await request(endpoint));
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {failure && !open && !deletingTransfer && <p className="portal-alert" role="alert">{failure}</p>}
    {message && <p className="portal-message" role="status">{message}</p>}
    {!data && !failure && <p className="portal-muted" role="status">Loading transfers…</p>}
    {data && <>
      <section className="portal-card finance-ledger">
        <div className="finance-section-heading">
          <h2>Transfer entries</h2>
          <div className="finance-actions finance-print-hidden">
            <span>{transfers.length} {transfers.length === 1 ? 'entry' : 'entries'}</span>
            <button type="button" className="portal-primary" disabled={busy || !data.branches?.length}
              onClick={openTransfer}>
              <ActionIcon name="add" />New transfer
            </button>
          </div>
        </div>
        {transfers.length ? <div className="portal-table-scroll">
          <table className="vs-cards">
            <thead><tr><th>Date</th><th>From</th><th>To</th><th>Amount</th><th className="finance-print-hidden">Actions</th></tr></thead>
            <tbody>{transfers.map((entry) => {
              const canModify = isOwner || sourceBranches.some((name) => sameBranch(name, entry.sourceBranch));
              return <tr key={entry._id}>
                <td className="vs-card-head">{formatDate(entry.date)}</td>
                <td data-label="From">{entry.sourceName}<small>{entry.sourceBranch || 'Superadmin'}</small></td>
                <td data-label="To">{entry.destinationName}<small>{entry.branch}</small></td>
                <td data-label="Amount"><strong>{amountLabel(entry.amountPaise)}</strong></td>
                <td data-label="Actions" className="finance-print-hidden">
                  {canModify ? <div className="finance-row-actions">
                    <button type="button" className="portal-secondary portal-icon-button" disabled={busy}
                      aria-label={`Edit transfer ${formatDate(entry.date)}`} title="Edit transfer"
                      onClick={() => openEditTransfer(entry)}>
                      <ActionIcon name="edit" />
                    </button>
                    <button type="button" className="portal-secondary portal-icon-button ui-danger" disabled={busy}
                      aria-label={`Delete transfer ${formatDate(entry.date)}`} title="Delete transfer"
                      onClick={() => { setFailure(''); setMessage(''); setDeletingTransfer(entry); }}>
                      <ActionIcon name="delete" />
                    </button>
                  </div> : '—'}
                </td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <p className="portal-muted">{filterBranch ? 'No transfers for this branch yet.' : 'No transfers yet.'}</p>}
      </section>
      <dialog ref={dialog} className="portal-card student-action-dialog finance-transfer-dialog finance-print-hidden"
        aria-labelledby="finance-transfer-title" onClose={() => { setOpen(false); setEditingTransfer(null); setFailure(''); }}
        onCancel={(event) => { if (busy) event.preventDefault(); }}>
        {open && <form className="portal-form finance-transfer-form" onSubmit={submit}>
          <header className="dialog-heading">
            <h2 id="finance-transfer-title">{editingTransfer ? 'Edit transfer' : 'New transfer'}</h2>
            <DialogClose disabled={busy} onClick={closeTransfer} />
          </header>
          {failure && <p className="portal-alert" role="alert">{failure}</p>}
          <div className="finance-transfer-accounts">
            <fieldset disabled={busy}>
              <legend>From</legend>
              <label>Branch
                <select required disabled={!isOwner && sourceBranches.length === 1} value={fromBranch} onChange={(event) => {
                  setFromBranch(event.target.value);
                  setSourceId('');
                }}>
                  <option value="">Select branch</option>
                  {sourceBranches.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label>Source account
                <select required disabled={!sources.length} value={effectiveSourceId} onChange={(event) => {
                  setSourceId(event.target.value);
                  if (event.target.value === effectiveDestinationId) setDestinationId('');
                }}>
                  <option value="">Select account</option>
                  {sources.map((account) => <option value={account.id} key={account.id}>{account.name} · {account.method}</option>)}
                </select>
              </label>
              {source && <p>Available balance <strong>{amountLabel(sourceAvailablePaise)}</strong></p>}
              {fromBranch && !sources.length && <p className="portal-muted">No active accounts in this branch.</p>}
            </fieldset>
            <fieldset disabled={busy}>
              <legend>To</legend>
              <label>Branch
                <select required value={branch} onChange={(event) => { setBranch(event.target.value); setDestinationId(''); }}>
                  <option value="">Select branch</option>
                  {data.branches.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label>Destination account
                <select required disabled={!branch || !destinations.length} value={effectiveDestinationId}
                  onChange={(event) => setDestinationId(event.target.value)}>
                  <option value="">Select account</option>
                  {destinations.map((account) => <option value={account.id} key={account.id}>{account.name} · {account.method}</option>)}
                </select>
              </label>
              {destination && destination.balancePaise !== undefined && <p>Current balance <strong>{amountLabel(destination.balancePaise)}</strong></p>}
              {branch && !destinations.length && <p className="portal-muted">No other active accounts in this branch.</p>}
            </fieldset>
          </div>
          {editingTransfer && <label>Date
            <input type="date" required disabled={busy} value={date} onChange={(event) => setDate(event.target.value)} />
          </label>}
          <label>Amount (INR)
            <input type="number" required min="0.01" step="0.01" max="9999999.99" disabled={busy}
              value={amount} onChange={(event) => setAmount(event.target.value)} />
          </label>
          {overBalance && <p className="portal-alert" role="alert">Amount exceeds the available balance.</p>}
          <div className="finance-actions">
            <button type="button" className="portal-secondary" disabled={busy} onClick={closeTransfer}>Cancel</button>
            <button className="portal-primary" disabled={busy || !source || !destination || !amount || overBalance}>
              {busy ? (editingTransfer ? 'Saving…' : 'Recording…') : (editingTransfer ? 'Save changes' : 'Record transfer')}
            </button>
          </div>
        </form>}
      </dialog>
      <dialog ref={deleteDialog} className="portal-card student-action-dialog finance-print-hidden"
        aria-labelledby="finance-transfer-delete-title"
        onClose={() => { setDeletingTransfer(null); setFailure(''); }}
        onCancel={(event) => { if (busy) event.preventDefault(); }}>
        {deletingTransfer && <form className="portal-form" onSubmit={confirmDelete}>
          <header className="dialog-heading">
            <h2 id="finance-transfer-delete-title">Delete transfer?</h2>
            <DialogClose disabled={busy} onClick={() => deleteDialog.current.close()} />
          </header>
          <p>
            Remove the <strong>{amountLabel(deletingTransfer.amountPaise)}</strong> transfer from{' '}
            <strong>{deletingTransfer.sourceName}</strong> ({deletingTransfer.sourceBranch || 'Superadmin'}) to{' '}
            <strong>{deletingTransfer.destinationName}</strong> ({deletingTransfer.branch}) on{' '}
            <strong>{formatDate(deletingTransfer.date)}</strong>? Both account balances will update automatically.
          </p>
          {failure && <p className="portal-alert" role="alert">{failure}</p>}
          <div className="finance-actions">
            <button type="button" className="portal-secondary" disabled={busy} onClick={() => deleteDialog.current.close()}>Cancel</button>
            <button className="portal-primary ui-danger" disabled={busy}>
              <ActionIcon name="delete" />{busy ? 'Deleting…' : 'Delete transfer'}
            </button>
          </div>
        </form>}
      </dialog>
    </>}
  </>;
}

const financeViews = ['collection', 'expenses', 'accounts', 'profit', 'transfer'];
function readFinanceView(canTransfer) {
  const [section, subview] = location.hash.slice(1).split('/');
  if (section === 'finance' && financeViews.includes(subview) && (subview !== 'transfer' || canTransfer)) {
    return subview;
  }
  return 'collection';
}

export function FinanceWorkspace({ request, today, amountLabel, formatDate, onPaymentVoided, isOwner,
  canTransfer = isOwner, branch, branches, onBranchChange, branchFilterTarget }) {
  const [view, setView] = useState(() => readFinanceView(canTransfer));
  const showAccounts = view === 'accounts';
  const showTransfers = canTransfer && view === 'transfer';
  const showExpenses = view === 'expenses';
  const showProfit = view === 'profit';
  const kind = showExpenses ? 'expense' : 'income';
  const reportLabel = showProfit ? 'Profit' : showExpenses ? 'Expenses' : 'Collection';
  const specialScope = showExpenses ? 'shared' : 'unassigned';
  const [period, setPeriod] = useState('monthly');
  const [anchor, setAnchor] = useState(today);
  const [extraScope, setExtraScope] = useState('');
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState(null);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(undefined);
  const [removingExpense, setRemovingExpense] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const voidingPayment = editing?.type === 'income';
  const dialog = useRef(null);
  const endpoint = 'owner/finance?' + new URLSearchParams({ period, anchor });
  const current = loaded?.endpoint === endpoint && loaded.revision === revision ? loaded : null;
  const data = current?.data;
  const activeScope = showAccounts && !branch && extraScope === 'superadmin' ? extraScope
    : branch ? 'branch:' + branch.toLowerCase() : extraScope === specialScope ? extraScope : 'all';
  const selectableBranch = data?.activeBranches.find((name) => 'branch:' + name.toLowerCase() === activeScope) ?? '';
  const branchFilters = new Map([
    ['all', showAccounts ? 'All accounts' : 'All branch admins'],
    ...[...branches, ...(data?.branches ?? []), branch].filter(Boolean).map((name) => ['branch:' + name.toLowerCase(), name]),
    ...(showAccounts ? [['superadmin', 'Superadmin']] : showTransfers ? [] : [[specialScope, showExpenses ? 'Shared expenses' : 'Unassigned income']]),
  ]);

  function changeScope(scope) {
    setExtraScope(scope.startsWith('branch:') || scope === 'all' ? '' : scope);
    onBranchChange(scope.startsWith('branch:') ? (branchFilters.get(scope) ?? scope.slice('branch:'.length)) : '');
  }

  useEffect(() => {
    function syncView() {
      const [section, subview] = location.hash.slice(1).split('/');
      if (section === 'finance' && financeViews.includes(subview) && (subview !== 'transfer' || canTransfer)) {
        setView(subview);
      }
    }
    window.addEventListener('hashchange', syncView);
    return () => window.removeEventListener('hashchange', syncView);
  }, [canTransfer]);

  useEffect(() => {
    if (showAccounts || showTransfers) return;
    let active = true;
    request(endpoint).then((data) => {
      if (active) setLoaded({ endpoint, revision, data });
    }).catch((error) => {
      if (active) setLoaded({ endpoint, revision, error: error.message });
    });
    return () => { active = false; };
  }, [endpoint, revision, request, showAccounts, showTransfers]);

  useEffect(() => {
    if (editing !== undefined && !dialog.current.open) dialog.current.showModal();
  }, [editing]);

  const scopedAllEntries = data?.entries.filter((entry) => activeScope === 'all' || scopeOf(entry) === activeScope) ?? [];
  const incomeEntries = scopedAllEntries.filter((entry) => entry.type === 'income');
  const expenseEntries = scopedAllEntries.filter((entry) => entry.type === 'expense');
  const totalCollection = incomeEntries.reduce((sum, entry) => sum + entry.amountPaise, 0);
  const totalExpenses = expenseEntries.reduce((sum, entry) => sum + entry.amountPaise, 0);
  const netProfit = totalCollection - totalExpenses;
  const profitMargin = totalCollection > 0 ? Math.round((netProfit / totalCollection) * 100) : 0;
  const incomeByDay = summarize(incomeEntries, ({ date }) => date);
  const expenseByDay = summarize(expenseEntries, ({ date }) => date);
  const profitCountByDay = new Map();
  for (const entry of scopedAllEntries) {
    profitCountByDay.set(entry.date, (profitCountByDay.get(entry.date) ?? 0) + 1);
  }
  const profitDays = [...new Set([...incomeByDay.keys(), ...expenseByDay.keys()])]
    .sort((a, b) => b.localeCompare(a));
  const profitIncomeBreakdown = (branch ? accountBreakdown(incomeEntries)
    : [...summarize(incomeEntries, (entry) => entry.branch || 'Unassigned')])
    .sort((a, b) => b[1] - a[1]);
  const profitExpenseBreakdown = [...summarize(expenseEntries, (entry) => entry.category || 'Other')]
    .sort((a, b) => b[1] - a[1]);

  const entries = showProfit
    ? scopedAllEntries
    : data?.entries.filter((entry) => entry.type === kind && (activeScope === 'all' || scopeOf(entry) === activeScope)) ?? [];
  const total = entries.reduce((sum, entry) => sum + entry.amountPaise, 0);
  const breakdown = (showExpenses ? [...summarize(entries, (entry) => entry.category)] : accountBreakdown(entries))
    .sort((a, b) => b[1] - a[1]);
  const dayTotals = summarize(entries, ({ date }) => date);
  const dateRange = data && (period === 'monthly' ? monthName.format(timestamp(data.start))
    : data.start === data.end ? formatDate(data.start) : formatDate(data.start) + ' – ' + formatDate(data.end));
  const branchLabel = branchFilters.get(activeScope);
  const branchTotals = activeScope === 'all' ? [...summarize(entries, scopeOf)].map(([key, amount]) =>
    [branchFilters.get(key) ?? key, amount]).sort((a, b) => a[0].localeCompare(b[0])) : [];

  function exportExcel() {
    if (showProfit) {
      const summary = [
        ['Vision Space Profit Report', dateRange, branchLabel],
        ['Total Collection (INR)', totalCollection / 100],
        ['Total Expenses (INR)', totalExpenses / 100],
        ['Net Profit (INR)', netProfit / 100],
        ['Margin (%)', profitMargin],
        [],
        ['Date', 'Collection (INR)', 'Expenses (INR)', 'Profit (INR)', 'Entries'],
        ...profitDays.map((date) => {
          const inc = incomeByDay.get(date) ?? 0;
          const exp = expenseByDay.get(date) ?? 0;
          return [date, inc / 100, exp / 100, (inc - exp) / 100, profitCountByDay.get(date) ?? 0];
        }),
      ];
      const transactions = [
        ['Date', 'Type', 'Name or description', 'Category', 'Branch Admin', 'Payment account', 'Amount (INR)'],
        ...scopedAllEntries.map((entry) => [
          entry.date, entry.type, entry.title, entry.category,
          branchOf(entry), accountLabel(entry), entry.amountPaise / 100,
        ]),
      ];
      downloadFinanceWorkbook('vision-space-profit-' + data.start + '-' + data.end, summary, transactions);
      return;
    }
    const amountHeading = reportLabel + ' (INR)';
    const breakdownHeading = showExpenses ? 'Expense category' : 'Payment account';
    const dayRows = [...dayTotals]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([date, amount]) => [date, amount / 100]);
    const branchRows = branchTotals.map(([label, amount]) => [label, amount / 100]);
    const summary = [
      ['Vision Space ' + reportLabel, dateRange, branchLabel],
      ['Total ' + amountHeading, total / 100], [],
      ['Date', amountHeading], ...dayRows, [],
      ...(branchRows.length ? [['Branch Admin', amountHeading], ...branchRows, []] : []),
      [breakdownHeading, 'Amount (INR)'], ...breakdown.map(([label, amount]) => [label, amount / 100]),
    ];
    const transactions = [['Date', 'Type', 'Name or description', 'Category', 'Branch Admin', 'Payment account', 'Payment mode', 'Amount (INR)', 'Branch admin inferred'],
      ...entries.map((entry) => [entry.date, entry.type, entry.title, entry.category, branchOf(entry), accountLabel(entry), entry.method,
        entry.amountPaise / 100, entry.branchInferred ? 'Yes' : ''])];
    downloadFinanceWorkbook('vision-space-' + view + '-' + data.start + '-' + data.end, summary, transactions);
  }

  const viewTabs = <div className="finance-views" role="group" aria-label="Finance view">
    {[['collection', 'Collection'], ['expenses', 'Expenses'], ['accounts', 'Accounts'], ['profit', 'Profit'],
      ...(canTransfer ? [['transfer', 'Transfer']] : [])].map(([id, label]) =>
      <button key={id} type="button" aria-pressed={view === id} onClick={() => {
        setAddingCategory(false);
        setView(id);
        history.replaceState(null, '', '#finance/' + id);
      }}>{label}</button>)}
  </div>;

  if (showAccounts || showTransfers) return <section className="finance-workspace" aria-labelledby="finance-title">
    {branchFilterTarget && createPortal(
      <BranchFilter value={activeScope} onChange={changeScope} options={[...branchFilters]} />, branchFilterTarget,
    )}
    <header className="finance-header workspace-heading">
      <div>
        <h1 id="finance-title">{showTransfers ? 'Transfer' : 'Accounts'}</h1>
        {showTransfers && <p className="portal-muted">{branchLabel}</p>}
      </div>
    </header>
    <div className="finance-controls finance-print-hidden">{viewTabs}</div>
    {showTransfers ? <FinanceTransfers request={request} amountLabel={amountLabel} formatDate={formatDate}
      branch={branch} isOwner={isOwner} />
      : <FinanceAccounts request={request} amountLabel={amountLabel} branch={branch} superadmin={activeScope === 'superadmin'}
        isOwner={isOwner} onChanged={() => setRevision((value) => value + 1)} />}
  </section>;

  return <section className="finance-workspace" aria-labelledby="finance-title">
    {branchFilterTarget && createPortal(
      <BranchFilter value={activeScope} onChange={changeScope} options={[...branchFilters]} />, branchFilterTarget,
    )}
    <header className="finance-header workspace-heading">
      <div><h1 id="finance-title">{reportLabel}</h1><p className="portal-muted">{dateRange ?? (showProfit ? 'Collection minus expenses' : showExpenses ? 'Expenses' : 'Membership collections')} · {branchLabel}</p></div>
      <div className="finance-actions finance-print-hidden">
        <button type="button" className="portal-secondary portal-icon-button" disabled={!data}
          title="Export Excel" aria-label="Export Excel" onClick={exportExcel}>
          <ActionIcon name="spreadsheet" />
        </button>
        <button type="button" className="portal-secondary portal-icon-button" disabled={!data}
          title="Print / Save PDF" aria-label="Print / Save PDF" onClick={() => window.print()}>
          <ActionIcon name="print" />
        </button>
        {showExpenses && <>
          <button type="button" className="portal-secondary" aria-expanded={addingCategory}
            onClick={() => setAddingCategory((open) => !open)}><ActionIcon name="add" />Add category</button>
          <button className="portal-primary" disabled={!data} onClick={() => setEditing(null)}>
            <ActionIcon name="add" />Add expense
          </button>
        </>}
      </div>
    </header>
    <div className="finance-controls finance-print-hidden">
      {viewTabs}
      <div className="finance-report-filters">
        <div className="finance-periods" role="group" aria-label="Report period">
          {periods.map(([key, label]) => <button type="button" key={key} aria-pressed={period === key}
            onClick={() => setPeriod(key)}>{label}</button>)}
        </div>
        <MembershipDatePicker label="Report date" max={today} today={today} value={anchor} onChange={setAnchor} allowClear={false} />
      </div>
    </div>
    {showExpenses && addingCategory && <CategoryEditor request={request} onCancel={() => setAddingCategory(false)}
      onSaved={(category) => {
        setAddingCategory(false);
        setMessage(`Category “${category}” is available in Add expense.`);
        setRevision((value) => value + 1);
      }} />}
    {message && <p className="portal-message finance-print-hidden" role="status">{message}</p>}
    {!current && <p className="portal-muted" role="status">Loading finance report…</p>}
    {current?.error && <div className="finance-actions">
      <p className="portal-alert" role="alert">{current.error}</p>
      <button className="portal-secondary" onClick={() => setRevision((value) => value + 1)}>Retry</button>
    </div>}
    {data && (showProfit ? <>
      <dl className="rev-summary">
        <div className="portal-card rev-stat rev-stat--income">
          <dt>Total collection</dt>
          <dd>{amountLabel(totalCollection)}</dd>
          <small>{incomeEntries.length} {incomeEntries.length === 1 ? 'payment' : 'payments'}</small>
        </div>
        <div className="portal-card rev-stat rev-stat--expense">
          <dt>Total expenses</dt>
          <dd>{amountLabel(totalExpenses)}</dd>
          <small>{expenseEntries.length} {expenseEntries.length === 1 ? 'expense' : 'expenses'}</small>
        </div>
        <div className={`portal-card rev-stat rev-stat--net ${netProfit < 0 ? 'is-loss' : ''}`}>
          <dt>{netProfit < 0 ? 'Net loss' : 'Net profit'}</dt>
          <dd>{amountLabel(netProfit)}</dd>
          <small>Collection − Expenses{totalCollection > 0 ? ` · ${profitMargin}% margin` : ''}</small>
        </div>
      </dl>

      <RevenueComparisonChart start={data.start} end={data.end}
        incomeByDay={incomeByDay} expenseByDay={expenseByDay} amountLabel={amountLabel} />

      <div className="rev-breakdowns">
        <RevenueBreakdown kind="income"
          title={branch ? 'Collection by payment account' : 'Collection by branch admin'}
          rows={profitIncomeBreakdown} emptyText="No collection recorded in this period." amountLabel={amountLabel} />
        <RevenueBreakdown kind="expense"
          title="Expenses by category"
          rows={profitExpenseBreakdown} emptyText="No expenses recorded in this period." amountLabel={amountLabel} />
      </div>

      <section className="portal-card rev-table-card" aria-labelledby="finance-profit-daily-title">
        <div className="rev-table-head">
          <h2 id="finance-profit-daily-title">Daily profit breakdown</h2>
        </div>
        {profitDays.length ? (
          <div className="portal-table-scroll">
            <table className="rev-table vs-cards">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col" className="rev-num">Collection</th>
                  <th scope="col" className="rev-num">Expenses</th>
                  <th scope="col" className="rev-num">Profit</th>
                  <th scope="col" className="rev-num">Entries</th>
                </tr>
              </thead>
              <tbody>
                {profitDays.map((date) => {
                  const inc = incomeByDay.get(date) ?? 0;
                  const exp = expenseByDay.get(date) ?? 0;
                  const net = inc - exp;
                  return <tr key={date}>
                    <th scope="row" className="vs-card-head">{formatDate(date)}</th>
                    <td data-label="Collection" className="rev-num rev-income">{amountLabel(inc)}</td>
                    <td data-label="Expenses" className="rev-num rev-expense">{amountLabel(exp)}</td>
                    <td data-label="Profit" className={`rev-num rev-net ${net < 0 ? 'is-loss' : ''}`}>{amountLabel(net)}</td>
                    <td data-label="Entries" className="rev-num">{profitCountByDay.get(date) ?? 0}</td>
                  </tr>;
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="vs-card-head">Total</th>
                  <td data-label="Collection" className="rev-num rev-income">{amountLabel(totalCollection)}</td>
                  <td data-label="Expenses" className="rev-num rev-expense">{amountLabel(totalExpenses)}</td>
                  <td data-label="Profit" className={`rev-num rev-net ${netProfit < 0 ? 'is-loss' : ''}`}>{amountLabel(netProfit)}</td>
                  <td data-label="Entries" className="rev-num">{scopedAllEntries.length}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : <p className="portal-muted rev-empty">No transactions recorded for this period.</p>}
      </section>
    </> : <>
      <div className="finance-expense-summary">
        <dl className="portal-card finance-expense-total" data-kind={kind}>
          <div className="finance-total"><dt>Total {reportLabel.toLowerCase()}</dt><dd>{amountLabel(total)}</dd></div>
        </dl>
        <Breakdown kind={kind} title={showExpenses ? 'Expenses by category' : 'Collection by payment account'}
          rows={breakdown} amountLabel={amountLabel} />
      </div>
      <FinanceChart start={data.start} end={data.end} totals={dayTotals} total={total}
        amountLabel={amountLabel} kind={kind} label={reportLabel} />
      {branchTotals.length > 0 && <section className="portal-card finance-ledger finance-print-only">
        <h2>Branch Admin {reportLabel.toLowerCase()} summary</h2>
        <div className="portal-table-scroll"><table>
          <thead><tr><th scope="col">Branch Admin</th><th scope="col">{reportLabel}</th></tr></thead>
          <tbody>{branchTotals.map(([label, amount]) => <tr key={label}><th scope="row">{label}</th>
            <td>{amountLabel(amount)}</td></tr>)}</tbody>
        </table></div>
      </section>}
      <TransactionLedger key={view} entries={entries} mode={view} amountLabel={amountLabel}
        formatDate={formatDate} onEdit={(entry, removing = false) => {
          setRemovingExpense(removing);
          setEditing(entry);
        }} />
    </>)}
    <dialog ref={dialog} className="portal-card student-action-dialog finance-print-hidden"
      aria-labelledby={voidingPayment ? 'payment-void-title' : 'expense-dialog-title'}
      onClose={() => { setEditing(undefined); setRemovingExpense(false); }}>
      {voidingPayment && <PaymentVoidDialog key={editing._id} dialog={dialog} payment={editing}
        request={request} amountLabel={amountLabel} formatDate={formatDate} onVoided={(result) => {
          onPaymentVoided(result);
          setMessage('Entry removed from Finance. Student remains Paid.');
          setRevision((value) => value + 1);
        }} />}
      {editing !== undefined && !voidingPayment && data && <ExpenseDialog key={editing?._id ?? 'new'} dialog={dialog} expense={editing}
        initialRemoving={removingExpense}
        data={data} today={today} initialBranch={selectableBranch || (isOwner ? '' : data.activeBranches[0])} request={request} onChange={(notice) => {
          setMessage(notice);
          setView('expenses');
          setRevision((value) => value + 1);
        }} />}
    </dialog>
  </section>;
}
