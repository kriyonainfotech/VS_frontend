import { useEffect, useState } from 'react';
import { ActionIcon } from './action-icon.jsx';
import { MembershipDatePicker } from './membership-date-picker.jsx';
import { downloadFinanceWorkbook } from './finance-export.js';
import './revenue.css';

const periods = [['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
const timestamp = (day) => Date.parse(day + 'T00:00:00Z');
const dayMs = 86_400_000;
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function groupSum(entries, keyFn) {
  const map = new Map();
  for (const entry of entries) {
    const key = keyFn(entry);
    map.set(key, (map.get(key) ?? 0) + entry.amountPaise);
  }
  return map;
}

export function RevenueBreakdown({ title, rows, emptyText, amountLabel, kind }) {
  const max = Math.max(1, ...rows.map(([, amount]) => amount));
  return <section className="portal-card rev-breakdown" data-kind={kind}>
    <h2>{title}</h2>
    {rows.length ? <ul>
      {rows.map(([label, amount]) => <li key={label}>
        <div><span>{label}</span><strong>{amountLabel(amount)}</strong></div>
        <span className="rev-meter" aria-hidden="true">
          <span style={{ width: `${(amount / max) * 100}%` }} />
        </span>
      </li>)}
    </ul> : <p className="portal-muted">{emptyText}</p>}
  </section>;
}

export function RevenueComparisonChart({ start, end, incomeByDay, expenseByDay, amountLabel }) {
  const dayCount = Math.max(1, (timestamp(end) - timestamp(start)) / dayMs + 1);
  const days = Array.from({ length: dayCount }, (_, index) =>
    new Date(timestamp(start) + index * dayMs).toISOString().slice(0, 10));
  const rawPeak = Math.max(100, ...incomeByDay.values(), ...expenseByDay.values());
  const unit = 10 ** Math.floor(Math.log10(rawPeak / 2));
  const peak = Math.ceil(rawPeak / (unit * 2)) * unit * 2;
  const step = days.length > 14 ? 7 : 1;

  return <section className="portal-card rev-chart-card" aria-labelledby="rev-chart-title">
    <div className="rev-chart-head">
      <h2 id="rev-chart-title">Collection vs expenses</h2>
      <div className="rev-legend" aria-hidden="true">
        <span data-kind="income">Collection</span>
        <span data-kind="expense">Expenses</span>
      </div>
    </div>
    <div className="rev-chart-layout">
      <div className="rev-chart-scale" aria-hidden="true">
        {[peak, peak / 2, 0].map((value) => <span key={value}>{amountLabel(value).replace(/\.00$/, '')}</span>)}
      </div>
      <div className="rev-chart-grid" style={{ '--rev-days': days.length }}>
        {days.map((date, index) => {
          const income = incomeByDay.get(date) ?? 0;
          const expense = expenseByDay.get(date) ?? 0;
          const label = shortDate.format(timestamp(date));
          return <div key={date} className="rev-chart-day"
            title={`${label} · Collection ${amountLabel(income)} · Expenses ${amountLabel(expense)} · Profit ${amountLabel(income - expense)}`}>
            <div className="rev-bars" aria-hidden="true">
              <span data-kind="income" style={{ height: `${(income / peak) * 100}%` }} />
              <span data-kind="expense" style={{ height: `${(expense / peak) * 100}%` }} />
            </div>
            <small>{index % step === 0 ? label : ''}</small>
          </div>;
        })}
      </div>
    </div>
  </section>;
}

export function RevenueWorkspace({ request, today, branch, amountLabel, formatDate }) {
  const [period, setPeriod] = useState('monthly');
  const [anchor, setAnchor] = useState(today);
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState(null);

  const endpoint = 'owner/finance?' + new URLSearchParams({ period, anchor });
  const current = loaded?.endpoint === endpoint && loaded.revision === revision ? loaded : null;
  const data = current?.data;

  useEffect(() => {
    let active = true;
    request(endpoint)
      .then((result) => { if (active) setLoaded({ endpoint, revision, data: result }); })
      .catch((error) => { if (active) setLoaded({ endpoint, revision, error: error.message }); });
    return () => { active = false; };
  }, [endpoint, revision, request]);

  const branchKey = branch ? branch.toLowerCase() : '';
  const filteredEntries = (data?.entries ?? []).filter((entry) =>
    !branchKey || (entry.branch || '').toLowerCase() === branchKey);

  const incomeEntries = filteredEntries.filter((entry) => entry.type === 'income');
  const expenseEntries = filteredEntries.filter((entry) => entry.type === 'expense');
  const totalRevenue = incomeEntries.reduce((sum, entry) => sum + entry.amountPaise, 0);
  const totalExpenses = expenseEntries.reduce((sum, entry) => sum + entry.amountPaise, 0);
  const netProfit = totalRevenue - totalExpenses;
  const margin = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;

  const incomeByDay = groupSum(incomeEntries, (entry) => entry.date);
  const expenseByDay = groupSum(expenseEntries, (entry) => entry.date);
  const countByDay = new Map();
  for (const entry of filteredEntries) {
    countByDay.set(entry.date, (countByDay.get(entry.date) ?? 0) + 1);
  }
  const activeDays = [...new Set([...incomeByDay.keys(), ...expenseByDay.keys()])]
    .sort((a, b) => b.localeCompare(a));

  const revenueBreakdown = [...groupSum(incomeEntries, (entry) =>
    branch ? (entry.accountName ?? entry.method) : (entry.branch || 'Unassigned'))]
    .sort((a, b) => b[1] - a[1]);
  const expenseBreakdown = [...groupSum(expenseEntries, (entry) => entry.category || 'Other')]
    .sort((a, b) => b[1] - a[1]);

  const dateRange = data && (period === 'monthly'
    ? monthName.format(timestamp(data.start))
    : data.start === data.end ? formatDate(data.start) : `${formatDate(data.start)} – ${formatDate(data.end)}`);
  const branchLabel = branch || 'All branch admins';

  function exportWorkbook() {
    if (!data) return;
    const summary = [
      ['Vision Space Revenue Report', dateRange, branchLabel],
      ['Total Revenue (INR)', totalRevenue / 100],
      ['Total Expenses (INR)', totalExpenses / 100],
      ['Net Profit (INR)', netProfit / 100],
      ['Margin (%)', margin],
      [],
      ['Date', 'Revenue (INR)', 'Expenses (INR)', 'Net (INR)', 'Entries'],
      ...activeDays.map((date) => {
        const inc = incomeByDay.get(date) ?? 0;
        const exp = expenseByDay.get(date) ?? 0;
        return [date, inc / 100, exp / 100, (inc - exp) / 100, countByDay.get(date) ?? 0];
      }),
    ];
    const transactions = [
      ['Date', 'Type', 'Name / Description', 'Category', 'Branch Admin', 'Payment Account', 'Amount (INR)'],
      ...filteredEntries.map((entry) => [
        entry.date, entry.type, entry.title, entry.category,
        entry.branch || (entry.type === 'expense' ? 'Shared' : 'Unassigned'),
        entry.accountName ?? entry.method, entry.amountPaise / 100,
      ]),
    ];
    downloadFinanceWorkbook(`vision-space-revenue-${data.start}-${data.end}`, summary, transactions);
  }

  return <section className="rev-workspace" aria-labelledby="rev-title">
    <header className="workspace-heading rev-header">
      <div>
        <h1 id="rev-title">Revenue</h1>
        <p className="portal-muted">{dateRange ?? 'Income, expenses & net profit'} · {branchLabel}</p>
      </div>
      <div className="finance-actions finance-print-hidden">
        <button type="button" className="portal-secondary portal-icon-button" disabled={!data}
          title="Export Excel" aria-label="Export Excel" onClick={exportWorkbook}>
          <ActionIcon name="spreadsheet" />
        </button>
        <button type="button" className="portal-secondary portal-icon-button" disabled={!data}
          title="Print / Save PDF" aria-label="Print / Save PDF" onClick={() => window.print()}>
          <ActionIcon name="print" />
        </button>
      </div>
    </header>

    <div className="rev-controls finance-print-hidden">
      <div className="rev-periods" role="group" aria-label="Report period">
        {periods.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>
        ))}
      </div>
      <MembershipDatePicker label="Report date" max={today} today={today} value={anchor} onChange={setAnchor} allowClear={false} />
    </div>

    {!current && <p className="portal-muted" role="status">Loading revenue report…</p>}
    {current?.error && <div className="finance-actions">
      <p className="portal-alert" role="alert">{current.error}</p>
      <button type="button" className="portal-secondary" onClick={() => setRevision((value) => value + 1)}>Retry</button>
    </div>}

    {data && <>
      <dl className="rev-summary">
        <div className="portal-card rev-stat rev-stat--income">
          <dt>Total revenue</dt>
          <dd>{amountLabel(totalRevenue)}</dd>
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
          <small>{totalRevenue > 0 ? `${margin}% margin` : 'No revenue yet'}</small>
        </div>
      </dl>

      <RevenueComparisonChart start={data.start} end={data.end}
        incomeByDay={incomeByDay} expenseByDay={expenseByDay} amountLabel={amountLabel} />

      <div className="rev-breakdowns">
        <RevenueBreakdown kind="income"
          title={branch ? 'Revenue by payment account' : 'Revenue by branch admin'}
          rows={revenueBreakdown} emptyText="No revenue recorded in this period." amountLabel={amountLabel} />
        <RevenueBreakdown kind="expense"
          title="Expenses by category"
          rows={expenseBreakdown} emptyText="No expenses recorded in this period." amountLabel={amountLabel} />
      </div>

      <section className="portal-card rev-table-card" aria-labelledby="rev-daily-title">
        <div className="rev-table-head">
          <h2 id="rev-daily-title">Daily breakdown</h2>
          <a className="portal-secondary finance-print-hidden" href="#finance">Open Finance ledger →</a>
        </div>
        {activeDays.length ? (
          <div className="portal-table-scroll">
            <table className="rev-table vs-cards">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col" className="rev-num">Revenue</th>
                  <th scope="col" className="rev-num">Expenses</th>
                  <th scope="col" className="rev-num">Net</th>
                  <th scope="col" className="rev-num">Entries</th>
                </tr>
              </thead>
              <tbody>
                {activeDays.map((date) => {
                  const inc = incomeByDay.get(date) ?? 0;
                  const exp = expenseByDay.get(date) ?? 0;
                  const net = inc - exp;
                  return <tr key={date}>
                    <th scope="row" className="vs-card-head">{formatDate(date)}</th>
                    <td data-label="Revenue" className="rev-num rev-income">{amountLabel(inc)}</td>
                    <td data-label="Expenses" className="rev-num rev-expense">{amountLabel(exp)}</td>
                    <td data-label="Net" className={`rev-num rev-net ${net < 0 ? 'is-loss' : ''}`}>{amountLabel(net)}</td>
                    <td data-label="Entries" className="rev-num">{countByDay.get(date) ?? 0}</td>
                  </tr>;
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="vs-card-head">Total</th>
                  <td data-label="Revenue" className="rev-num rev-income">{amountLabel(totalRevenue)}</td>
                  <td data-label="Expenses" className="rev-num rev-expense">{amountLabel(totalExpenses)}</td>
                  <td data-label="Net" className={`rev-num rev-net ${netProfit < 0 ? 'is-loss' : ''}`}>{amountLabel(netProfit)}</td>
                  <td data-label="Entries" className="rev-num">{filteredEntries.length}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : <p className="portal-muted rev-empty">No transactions recorded for this period.</p>}
      </section>
    </>}
  </section>;
}
