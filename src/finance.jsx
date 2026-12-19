import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DialogClose } from './dialog-close.jsx';
import { ActionIcon } from './action-icon.jsx';
import { BranchFilter } from './branch-filter.jsx';
import { MembershipDatePicker } from './membership-date-picker.jsx';
import { downloadFinanceWorkbook } from './finance-export.js';
import './finance.css';

const periods = [['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
const timestamp = (day) => Date.parse(day + 'T00:00:00Z');
const dayMs = 86400000;
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const scopeOf = (entry) => entry.branch ? 'branch:' + entry.branch.toLowerCase()
  : entry.type === 'expense' ? 'shared' : 'unassigned';
const branchOf = (entry) => entry.branch || (entry.type === 'expense' ? 'Shared' : 'Unassigned');
const emptyTotals = () => ({ income: 0, expense: 0 });

function summarize(entries, key) {
  const groups = new Map();
  for (const entry of entries) {
    const label = key(entry);
    if (!groups.has(label)) groups.set(label, emptyTotals());
    groups.get(label)[entry.type] += entry.amountPaise;
  }
  return groups;
}

function sum(entries) {
  return summarize(entries, () => '').get('') ?? emptyTotals();
}

function FinanceChart({ start, end, entries, amountLabel, kind }) {
  const totals = summarize(entries, ({ date }) => date);
  const days = Array.from({ length: (timestamp(end) - timestamp(start)) / dayMs + 1 }, (_, index) =>
    new Date(timestamp(start) + index * dayMs).toISOString().slice(0, 10));
  const rawPeak = Math.max(100, ...Array.from(totals.values(), (entry) => entry[kind]));
  const unit = 10 ** Math.floor(Math.log10(rawPeak / 2));
  const peak = Math.ceil(rawPeak / (unit * 2)) * unit * 2;
  const chartTotal = sum(entries)[kind];
  const step = days.length > 14 ? 7 : 1;
  const isIncome = kind === 'income';
  const labelText = isIncome ? 'Collection' : 'Expenses';
  return <section className="portal-card finance-chart" aria-labelledby="finance-chart-title">
    <div className="finance-section-heading">
      <h2 id="finance-chart-title">{isIncome ? 'Daily collection' : 'Daily expenses'}</h2>
      <div className="finance-legend"><span data-kind={kind}>{labelText}</span></div>
    </div>
    <div className="finance-chart-layout" role="img"
      aria-label={`${labelText} by day. Total ${labelText.toLowerCase()} ${amountLabel(chartTotal)}.`}>
      <div className="finance-chart-scale" aria-hidden="true">
        {[peak, peak / 2, 0].map((value) => <span key={value}>{amountLabel(value).replace(/\.00$/, '')}</span>)}
      </div>
      <div className="finance-chart-grid" style={{ '--finance-days': days.length }}>
        {days.map((date, index) => {
          const total = (totals.get(date) ?? emptyTotals())[kind];
          const label = shortDate.format(timestamp(date));
          return <div key={date} className="finance-chart-day"
            title={`${label} · ${labelText} ${amountLabel(total)}`}>
            <div className="finance-bars" aria-hidden="true">
              <span data-kind={kind} style={{ height: `${total / peak * 100}%` }} />
            </div>
            <small>{index % step === 0 ? label : ''}</small>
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

function split(entries, type, key) {
  return [...summarize(entries.filter((entry) => entry.type === type), key)]
    .map(([label, totals]) => [label, totals[type]]).sort((a, b) => b[1] - a[1]);
}

function ExpenseDialog({ dialog, expense, data, today, initialBranch, request, onChange }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [removing, setRemoving] = useState(false);
  const branches = [...new Set([...data.activeBranches, ...(expense?.branch ? [expense.branch] : [])])].sort();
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
    <div className="portal-section-heading">
      <h2 id="expense-dialog-title">{removing ? 'Remove expense?' : expense ? 'Edit expense' : 'Add expense'}</h2>
      <DialogClose disabled={busy} onClick={() => dialog.current.close()} />
    </div>
    {failure && <p className="portal-alert" role="alert">{failure}</p>}
    {removing ? <p>Remove this expense from the ledger and profit totals?</p> : <>
      <div className="finance-form-grid">
        <label>Amount (INR)<input name="amount" type="number" min="0.01" max="9999999.99" step="0.01"
          defaultValue={expense ? (expense.amountPaise / 100).toFixed(2) : ''} required /></label>
        <MembershipDatePicker label="Date" name="date" defaultValue={date} today={today} max={today} required />
        <label>Category<input name="category" list="finance-expense-categories" maxLength={60}
          defaultValue={expense?.category ?? ''} required /></label>
        <datalist id="finance-expense-categories">{data.categories.map((category) => <option key={category} value={category} />)}</datalist>
        <label>Payment mode<select name="method" defaultValue={expense?.method ?? 'Cash'}>
          {data.paymentModes.map((method) => <option key={method}>{method}</option>)}
        </select></label>
        <label>Branch<select name="branch" defaultValue={expense?.branch ?? initialBranch}>
          <option value="">Shared across branches</option>
          {branches.map((branch) => <option key={branch}>{branch}</option>)}
        </select></label>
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
      const result = await request(`owner/students/${studentId}/payments/${_id}/void`, { date, amountPaise });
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
    <div className="portal-section-heading">
      <h2 id="payment-void-title">Void payment?</h2>
      <DialogClose disabled={busy} onClick={() => dialog.current.close()} />
    </div>
    {failure && <p className="portal-alert" role="alert">{failure}</p>}
    <p>{payment.title} · {amountLabel(payment.amountPaise)} · {payment.method} · {formatDate(payment.date)}</p>
    <p>Use this for a payment recorded by mistake. Voiding the entry updates the membership balance and Finance report. Any money received must be returned separately.</p>
    <div className="finance-actions">
      <button type="button" className="portal-secondary" disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
      <button className="portal-primary ui-danger" disabled={busy}><ActionIcon name="delete" />{busy ? 'Voiding…' : 'Void payment'}</button>
    </div>
  </form>;
}

function TransactionLedger({ entries, mode = 'collection', amountLabel, formatDate, onEdit }) {
  const [search, setSearch] = useState('');
  const expensesOnly = mode === 'expenses';
  const title = expensesOnly ? 'Expense entries' : 'Collection entries';
  const term = search.trim().toLowerCase();
  const visible = !term ? entries : entries.filter((entry) =>
    [entry.title, entry.category, entry.branch, entry.method].some((value) => (value ?? '').toLowerCase().includes(term)));
  return <section className="portal-card finance-ledger">
    <div className="finance-section-heading">
      <h2>{title}</h2><span>{visible.length} {visible.length === 1 ? 'entry' : 'entries'}</span>
    </div>
    {entries.length > 5 && <div className="portal-form attendance-roster-search finance-print-hidden">
      <label>Search {expensesOnly ? 'expenses' : 'collections'}
        <span className="workspace-search">
          <ActionIcon name="search" />
          <input type="search" placeholder={expensesOnly ? 'Description, category, branch or mode' : 'Student, branch or mode'}
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </span>
      </label>
    </div>}
    {visible.length ? <div className="portal-table-scroll" tabIndex={0} role="region" aria-label={title}><table>
      <thead><tr><th scope="col">Date</th><th scope="col">{expensesOnly ? 'Expense' : 'Student'}</th><th scope="col">Branch</th>
        <th scope="col">Payment mode</th><th scope="col">Amount</th><th scope="col" className="finance-print-hidden">Action</th></tr></thead>
      <tbody>{visible.map((entry) => <tr key={entry.type + entry._id}>
        <td>{formatDate(entry.date)}</td>
        <td><strong>{entry.title}</strong><small>{entry.category}</small></td>
        <td>{branchOf(entry)}{entry.branchInferred && <small>Inferred</small>}</td><td>{entry.method}</td>
        <td className="finance-amount" data-kind={entry.type}>
          {amountLabel(entry.amountPaise)}
        </td>
        <td className="finance-print-hidden">
          {entry.type === 'expense' && <button type="button" className="portal-secondary portal-icon-button"
            title={'Edit expense ' + entry.title} aria-label={'Edit expense ' + entry.title} onClick={() => onEdit(entry)}><ActionIcon name="edit" /></button>}
          {entry.canVoid && <button type="button" className="portal-secondary ui-danger"
            aria-label={'Void payment for ' + entry.title} onClick={() => onEdit(entry)}><ActionIcon name="delete" />Void payment</button>}
        </td>
      </tr>)}</tbody>
    </table></div> : <p className="portal-muted">No {expensesOnly ? 'expenses' : 'collections'} for this period and branch.</p>}
  </section>;
}

export function FinanceWorkspace({ request, today, amountLabel, formatDate, onPaymentVoided,
  branch, branches, onBranchChange, branchFilterTarget }) {
  const [view, setView] = useState('collection');
  const showExpenses = view === 'expenses';
  const [period, setPeriod] = useState('monthly');
  const [anchor, setAnchor] = useState(today);
  const [extraScope, setExtraScope] = useState('');
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState(null);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(undefined);
  const voidingPayment = editing?.type === 'income';
  const dialog = useRef(null);
  const endpoint = 'owner/finance?' + new URLSearchParams({ period, anchor });
  const current = loaded?.endpoint === endpoint && loaded.revision === revision ? loaded : null;
  const data = current?.data;
  const activeScope = branch ? 'branch:' + branch.toLowerCase() : extraScope || 'all';
  const selectableBranch = data?.activeBranches.find((name) => 'branch:' + name.toLowerCase() === activeScope) ?? '';
  const branchFilters = new Map([
    ['all', 'All branches'],
    ...[...branches, ...(data?.branches ?? []), branch].filter(Boolean).map((name) => ['branch:' + name.toLowerCase(), name]),
    ['shared', 'Shared expenses'], ['unassigned', 'Unassigned income'],
  ]);

  function changeScope(scope) {
    setExtraScope(scope === 'shared' || scope === 'unassigned' ? scope : '');
    onBranchChange(scope.startsWith('branch:') ? branchFilters.get(scope) : '');
  }

  useEffect(() => {
    let active = true;
    request(endpoint).then((data) => {
      if (active) setLoaded({ endpoint, revision, data });
    }).catch((error) => {
      if (active) setLoaded({ endpoint, revision, error: error.message });
    });
    return () => { active = false; };
  }, [endpoint, revision, request]);

  useEffect(() => {
    if (editing !== undefined && !dialog.current.open) dialog.current.showModal();
  }, [editing]);

  const entries = data?.entries.filter((entry) => activeScope === 'all' || scopeOf(entry) === activeScope) ?? [];
  const incomeEntries = entries.filter(({ type }) => type === 'income');
  const expenseEntries = entries.filter(({ type }) => type === 'expense');
  const { income, expense } = sum(entries);
  const profit = income - expense;
  const paymentModes = split(entries, 'income', ({ method }) => method);
  const categoryTotals = split(entries, 'expense', ({ category }) => category);
  const dateRange = data && (period === 'monthly' ? monthName.format(timestamp(data.start))
    : data.start === data.end ? formatDate(data.start) : formatDate(data.start) + ' – ' + formatDate(data.end));
  const branchLabel = branchFilters.get(activeScope);
  const branchTotals = activeScope === 'all' ? [...summarize(entries, scopeOf)].map(([key, totals]) =>
    [branchFilters.get(key) ?? key, totals]).sort((a, b) => a[0].localeCompare(b[0])) : [];
  const dayTotals = [...summarize(entries, ({ date }) => date)].sort((a, b) => a[0].localeCompare(b[0]));

  function exportExcel() {
    const totalsRow = ([label, totals]) => [label, totals.income / 100, totals.expense / 100, (totals.income - totals.expense) / 100];
    const summary = [
      ['Vision Space Finance', dateRange, branchLabel],
      ['Income (INR)', 'Expenses (INR)', 'Net profit (INR)'],
      [income / 100, expense / 100, profit / 100], [],
      ['Date', 'Income (INR)', 'Expenses (INR)', 'Net profit (INR)'], ...dayTotals.map(totalsRow), [],
      ...(branchTotals.length ? [['Branch', 'Income (INR)', 'Expenses (INR)', 'Net profit (INR)'], ...branchTotals.map(totalsRow), []] : []),
      ['Income payment mode', 'Amount (INR)'], ...paymentModes.map(([label, amount]) => [label, amount / 100]), [],
      ['Expense category', 'Amount (INR)'], ...categoryTotals.map(([label, amount]) => [label, amount / 100]),
    ];
    const transactions = [['Date', 'Type', 'Name or description', 'Category', 'Branch', 'Payment mode', 'Amount (INR)', 'Branch inferred'],
      ...entries.map((entry) => [entry.date, entry.type, entry.title, entry.category, branchOf(entry), entry.method,
        entry.amountPaise / 100, entry.branchInferred ? 'Yes' : ''])];
    downloadFinanceWorkbook('vision-space-finance-' + data.start + '-' + data.end, summary, transactions);
  }

  return <section className="finance-workspace" aria-labelledby="finance-title">
    {branchFilterTarget && createPortal(
      <BranchFilter value={activeScope} onChange={changeScope} options={[...branchFilters]} />, branchFilterTarget,
    )}
    <header className="finance-header workspace-heading">
      <div><h1 id="finance-title">{showExpenses ? 'Expenses' : 'Collection'}</h1><p className="portal-muted">{dateRange ?? (showExpenses ? 'Expenses' : 'Membership collections')} · {branchLabel}</p></div>
      <div className="finance-actions finance-print-hidden">
        <button className="portal-secondary" disabled={!data} onClick={exportExcel}>Export Excel</button>
        <button className="portal-secondary" disabled={!data} onClick={() => window.print()}>Print / Save PDF</button>
        <button className="portal-primary" disabled={!data} onClick={() => setEditing(null)}><ActionIcon name="add" />Add expense</button>
      </div>
    </header>
    <div className="finance-controls finance-print-hidden">
      <div className="finance-views" role="group" aria-label="Finance view">
        <button type="button" aria-pressed={view === 'collection'} onClick={() => setView('collection')}>Collection</button>
        <button type="button" aria-pressed={view === 'expenses'} onClick={() => setView('expenses')}>Expenses</button>
      </div>
      <div className="finance-report-filters">
        <div className="finance-periods" role="group" aria-label="Report period">
          {periods.map(([key, label]) => <button type="button" key={key} aria-pressed={period === key}
            onClick={() => setPeriod(key)}>{label}</button>)}
        </div>
        <MembershipDatePicker label="Report date" max={today} today={today} value={anchor} onChange={setAnchor} allowClear={false} />
      </div>
    </div>
    {message && <p className="portal-message finance-print-hidden" role="status">{message}</p>}
    {!current && <p className="portal-muted" role="status">Loading finance report…</p>}
    {current?.error && <div className="finance-actions">
      <p className="portal-alert" role="alert">{current.error}</p>
      <button className="portal-secondary" onClick={() => setRevision((value) => value + 1)}>Retry</button>
    </div>}
    {data && showExpenses && <>
      <div className="finance-expense-summary">
        <dl className="portal-card finance-expense-total" data-kind="expense">
          <div className="finance-total"><dt>Total expenses</dt><dd>{amountLabel(expense)}</dd></div>
        </dl>
        <Breakdown kind="expense" title="Expenses by category" rows={categoryTotals} amountLabel={amountLabel} />
      </div>
      <FinanceChart start={data.start} end={data.end} entries={expenseEntries} amountLabel={amountLabel} kind="expense" />
      <TransactionLedger entries={expenseEntries} mode="expenses" amountLabel={amountLabel} formatDate={formatDate} onEdit={setEditing} />
    </>}
    {data && !showExpenses && <>
      <div className="finance-expense-summary">
        <dl className="portal-card finance-expense-total" data-kind="income">
          <div className="finance-total"><dt>Total collection</dt><dd>{amountLabel(income)}</dd></div>
        </dl>
        <Breakdown kind="income" title="Collection by payment mode" rows={paymentModes} amountLabel={amountLabel} />
      </div>
      <FinanceChart start={data.start} end={data.end} entries={incomeEntries} amountLabel={amountLabel} kind="income" />
      {branchTotals.length > 0 && <section className="portal-card finance-ledger finance-print-only">
        <h2>Branch collection summary</h2>
        <div className="portal-table-scroll"><table>
          <thead><tr><th scope="col">Branch</th><th scope="col">Collection</th></tr></thead>
          <tbody>{branchTotals.filter(([, totals]) => totals.income > 0).map(([label, totals]) => <tr key={label}><th scope="row">{label}</th>
            <td>{amountLabel(totals.income)}</td></tr>)}</tbody>
        </table></div>
      </section>}
      <TransactionLedger entries={incomeEntries} mode="collection" amountLabel={amountLabel} formatDate={formatDate} onEdit={setEditing} />
    </>}
    <dialog ref={dialog} className="portal-card student-action-dialog finance-print-hidden"
      aria-labelledby={voidingPayment ? 'payment-void-title' : 'expense-dialog-title'}
      onClose={() => setEditing(undefined)}>
      {voidingPayment && <PaymentVoidDialog key={editing._id} dialog={dialog} payment={editing}
        request={request} amountLabel={amountLabel} formatDate={formatDate} onVoided={(result) => {
          onPaymentVoided(result);
          setMessage('Payment voided.');
          setRevision((value) => value + 1);
        }} />}
      {editing !== undefined && !voidingPayment && data && <ExpenseDialog key={editing?._id ?? 'new'} dialog={dialog} expense={editing}
        data={data} today={today} initialBranch={selectableBranch} request={request} onChange={(notice) => {
          setMessage(notice);
          setView('expenses');
          setRevision((value) => value + 1);
        }} />}
    </dialog>
  </section>;
}
