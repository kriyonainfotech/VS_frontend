import { useEffect, useMemo, useState } from 'react';
import { ActionIcon } from './action-icon.jsx';
import { downloadWorkbook } from './finance-export.js';
import { shiftDisplayName, sortShifts } from './shift-colors.js';
import './master-database.css';

const toRupees = (paise) => (typeof paise === 'number' && Number.isFinite(paise) ? paise / 100 : null);
const sumPaise = (list, fn) => list.reduce((total, item) => total + (fn(item) ?? 0), 0);

function daysDiffFromToday(validUntil, today) {
  if (!validUntil || !today) return null;
  const end = Date.parse(validUntil + 'T00:00:00Z');
  const now = Date.parse(today + 'T00:00:00Z');
  if (!Number.isFinite(end) || !Number.isFinite(now)) return null;
  return Math.round((end - now) / 86_400_000);
}

function durationFromDates(validFrom, validUntil) {
  if (!validFrom || !validUntil) return null;
  const start = Date.parse(validFrom + 'T00:00:00Z');
  const end = Date.parse(validUntil + 'T00:00:00Z');
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / 86_400_000);
}

function membershipState(student, today) {
  const assignment = student.assignment;
  if (!assignment || assignment.state === 'vacated') return 'Unassigned';
  if (assignment.state === 'reserved') return 'Reserved';
  if (!assignment.validFrom || !assignment.validUntil) return 'Assigned';
  if (assignment.validFrom > today) return 'Upcoming';
  if (assignment.validUntil < today) return 'Past';
  return 'Active';
}

function paymentStatusLabel(student) {
  if (!student.assignment || student.assignment.state === 'vacated') return '—';
  if (student.membershipPaid) return 'Paid';
  const fee = student.membershipPayment?.feePaise;
  const received = student.membershipPayment?.receivedPaise ?? 0;
  if (fee == null && received === 0) return 'No Fee Set';
  return 'Pending';
}

function fieldValue(student, id) {
  return (student.registrationFields ?? []).find((entry) => entry.id === id)?.value;
}

function buildStudentRow(student, today) {
  const a = student.assignment ?? {};
  const mp = student.membershipPayment ?? {};
  const validFrom = a.validFrom || '';
  const validUntil = a.validUntil || '';
  const durationDays = student.durationDays ?? fieldValue(student, 'duration_days') ?? durationFromDates(validFrom, validUntil);
  const daysRemaining = daysDiffFromToday(validUntil, today);
  const rentCol1Paise = student.rentCol1Paise ?? (fieldValue(student, 'rent_col_1') != null ? Math.round(Number(fieldValue(student, 'rent_col_1')) * 100) : null);
  const rentCol2Paise = student.rentCol2Paise ?? (fieldValue(student, 'rent_col_2') != null ? Math.round(Number(fieldValue(student, 'rent_col_2')) * 100) : null);
  const depositCol1Paise = student.depositCol1Paise ?? (fieldValue(student, 'deposit_col_1') != null ? Math.round(Number(fieldValue(student, 'deposit_col_1')) * 100) : null);
  const depositCol2Paise = student.depositCol2Paise ?? (fieldValue(student, 'deposit_col_2') != null ? Math.round(Number(fieldValue(student, 'deposit_col_2')) * 100) : null);
  const depositPaise = student.depositPaise ?? ((depositCol1Paise != null || depositCol2Paise != null) ? (depositCol1Paise ?? 0) + (depositCol2Paise ?? 0) : null);
  const totalRentPaise = mp.feePaise ?? ((rentCol1Paise != null || rentCol2Paise != null) ? (rentCol1Paise ?? 0) + (rentCol2Paise ?? 0) : null);
  const receivedPaise = mp.receivedPaise ?? 0;
  const balancePaise = mp.balancePaise ?? (totalRentPaise != null ? Math.max(0, totalRentPaise - receivedPaise) : null);
  const status = membershipState(student, today);
  const payStatus = paymentStatusLabel(student);
  const branch = a.branch || student.intakeBranch || '';
  const shift = a.shift || '';
  const planTag = student.isSemi ? 'semi' : (fieldValue(student, 'plan_tag') || '');
  const notes = student.notes || fieldValue(student, 'notes') || '';
  const sheetFlag = student.sheetFlag || fieldValue(student, 'sheet_flag') || '';
  const rentRaw = student.rentRaw || fieldValue(student, 'rent_raw') || '';
  const alternatePhone = student.alternatePhone || fieldValue(student, 'alternate_phone') || '';
  const whatsappLink = student.whatsappLink || fieldValue(student, 'whatsapp_link') || '';
  const referenceSeat = student.referenceSeat || fieldValue(student, 'reference_seat') || '';
  const sourceRow = student.importSource?.sheetRowLabel || fieldValue(student, 'source_batch_row') || '';

  return {
    id: student._id,
    branch,
    seat: a.seat || '',
    referenceSeat,
    name: student.name || '',
    phone: student.phone || '',
    alternatePhone,
    email: student.email || '',
    shift,
    shiftLabel: shift ? shiftDisplayName(shift) : '',
    planTag,
    validFrom,
    validUntil,
    durationDays,
    daysRemaining,
    status,
    rentCol1Paise,
    rentCol2Paise,
    rentRaw,
    totalRentPaise,
    receivedPaise,
    balancePaise,
    depositCol1Paise,
    depositCol2Paise,
    depositPaise,
    paymentMode: mp.paymentMode || student.paymentMode || '',
    payStatus,
    notes,
    sheetFlag,
    whatsappLink,
    sourceRow,
  };
}

const columns = [
  { key: 'seat', label: 'Seat', sticky: 'seat' },
  { key: 'name', label: 'Student Name', sticky: 'name' },
  { key: 'branch', label: 'Branch' },
  { key: 'phone', label: 'Contact' },
  { key: 'shiftLabel', label: 'Shift' },
  { key: 'validFrom', label: 'Joining Date' },
  { key: 'validUntil', label: 'Ending Date' },
  { key: 'durationDays', label: 'Days', numeric: true },
  { key: 'daysRemaining', label: 'Rem.', numeric: true },
  { key: 'status', label: 'Status' },
  { key: 'rentCol1Paise', label: 'Rent Col 1', numeric: true },
  { key: 'rentCol2Paise', label: 'Rent Col 2', numeric: true },
  { key: 'totalRentPaise', label: 'Total Rent', numeric: true },
  { key: 'receivedPaise', label: 'Received', numeric: true },
  { key: 'balancePaise', label: 'Due', numeric: true },
  { key: 'depositCol1Paise', label: 'Deposit 1', numeric: true },
  { key: 'depositCol2Paise', label: 'Deposit 2', numeric: true },
  { key: 'depositPaise', label: 'Deposit', numeric: true },
  { key: 'paymentMode', label: 'Mode' },
  { key: 'payStatus', label: 'Payment' },
  { key: 'referenceSeat', label: 'Ref Seat' },
  { key: 'alternatePhone', label: 'Alt Contact' },
  { key: 'notes', label: 'Notes / Remarks' },
  { key: 'sheetFlag', label: 'Flag' },
  { key: 'sourceRow', label: 'Source' },
];

function periodBounds(mode, dateVal, monthVal, yearVal, rangeStart, rangeEnd) {
  if (mode === 'date' && dateVal) return { start: dateVal, end: dateVal, label: dateVal };
  if (mode === 'month' && monthVal && /^\d{4}-\d{2}$/.test(monthVal)) {
    const [y, m] = monthVal.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      start: `${monthVal}-01`,
      end: `${monthVal}-${String(lastDay).padStart(2, '0')}`,
      label: monthVal,
    };
  }
  if (mode === 'year' && /^\d{4}$/.test(yearVal)) {
    return { start: `${yearVal}-01-01`, end: `${yearVal}-12-31`, label: yearVal };
  }
  if (mode === 'range' && (rangeStart || rangeEnd)) {
    return {
      start: rangeStart || '0000-01-01',
      end: rangeEnd || '9999-12-31',
      label: `${rangeStart || 'start'} to ${rangeEnd || 'end'}`,
    };
  }
  return null;
}

function matchesDateRange(value, bounds) {
  if (!bounds) return true;
  if (!value) return false;
  return value >= bounds.start && value <= bounds.end;
}

function rowMatchesPeriod(row, bounds, basis) {
  if (!bounds) return true;
  if (basis === 'ending') return matchesDateRange(row.validUntil, bounds);
  if (basis === 'active') {
    if (!row.validFrom && !row.validUntil) return false;
    const start = row.validFrom || row.validUntil;
    const end = row.validUntil || row.validFrom;
    return start <= bounds.end && end >= bounds.start;
  }
  return matchesDateRange(row.validFrom, bounds);
}

export function MasterDatabase({ students = [], shifts = [], today, branch, request, amountLabel, formatDate, canFinance = false, onSelectStudent }) {
  const [tab, setTab] = useState(() => {
    const [section, subview] = location.hash.slice(1).split('/');
    if (section === 'database' && ['students', 'finance'].includes(subview)) return subview;
    const saved = sessionStorage.getItem('vs_database_tab');
    return ['students', 'finance'].includes(saved) ? saved : 'students';
  });
  const selectTab = (next) => {
    setTab(next);
    sessionStorage.setItem('vs_database_tab', next);
    history.replaceState(null, '', `#database/${next}`);
  };
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [payFilter, setPayFilter] = useState('all');
  const [shiftFilter, setShiftFilter] = useState('all');
  const [periodMode, setPeriodMode] = useState('all');
  const [dateBasis, setDateBasis] = useState('joining');
  const [filterDate, setFilterDate] = useState(today || '');
  const [filterMonth, setFilterMonth] = useState((today || '').slice(0, 7));
  const [filterYear, setFilterYear] = useState((today || '').slice(0, 4));
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [sort, setSort] = useState({ key: 'seat', dir: 'asc' });
  const [finance, setFinance] = useState(null);
  const [financeError, setFinanceError] = useState('');
  const [loadingFinance, setLoadingFinance] = useState(canFinance);

  useEffect(() => {
    if (!canFinance) return;
    let active = true;
    setLoadingFinance(true);
    setFinanceError('');
    request('owner/finance/all')
      .then((result) => { if (active) setFinance(result); })
      .catch((error) => { if (active) setFinanceError(error.message); })
      .finally(() => { if (active) setLoadingFinance(false); });
    return () => { active = false; };
  }, [canFinance, request, branch]);

  const allRows = useMemo(() => students.map((student) => buildStudentRow(student, today)), [students, today]);
  const shiftOptions = useMemo(() => {
    const merged = new Set([...shifts, ...allRows.map((row) => row.shift)].filter(Boolean));
    return sortShifts([...merged]);
  }, [shifts, allRows]);
  const yearOptions = useMemo(() => {
    const years = new Set();
    if (today && /^\d{4}/.test(today)) years.add(today.slice(0, 4));
    for (const row of allRows) {
      if (row.validFrom && /^\d{4}/.test(row.validFrom)) years.add(row.validFrom.slice(0, 4));
      if (row.validUntil && /^\d{4}/.test(row.validUntil)) years.add(row.validUntil.slice(0, 4));
    }
    for (const p of finance?.payments ?? []) {
      if (p.date && /^\d{4}/.test(p.date)) years.add(p.date.slice(0, 4));
    }
    for (const e of finance?.expenses ?? []) {
      if (e.date && /^\d{4}/.test(e.date)) years.add(e.date.slice(0, 4));
    }
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [allRows, finance, today]);
  const bounds = useMemo(
    () => periodBounds(periodMode, filterDate, filterMonth, filterYear, rangeStart, rangeEnd),
    [periodMode, filterDate, filterMonth, filterYear, rangeStart, rangeEnd]
  );
  const hasActiveFilters = Boolean(
    search.trim() || statusFilter !== 'all' || payFilter !== 'all' || shiftFilter !== 'all' || periodMode !== 'all'
  );
  function clearFilters() {
    setSearch('');
    setStatusFilter('all');
    setPayFilter('all');
    setShiftFilter('all');
    setPeriodMode('all');
    setDateBasis('joining');
    setRangeStart('');
    setRangeEnd('');
  }

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allRows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (payFilter !== 'all' && row.payStatus !== payFilter) return false;
      if (shiftFilter !== 'all' && row.shift !== shiftFilter) return false;
      if (!rowMatchesPeriod(row, bounds, dateBasis)) return false;
      if (!q) return true;
      return [
        row.seat, row.referenceSeat, row.name, row.phone, row.alternatePhone,
        row.email, row.branch, row.shiftLabel, row.planTag, row.notes, row.sheetFlag, row.sourceRow,
      ].some((value) => String(value ?? '').toLowerCase().includes(q));
    });
    const { key, dir } = sort;
    const factor = dir === 'desc' ? -1 : 1;
    return [...list].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (av == null || av === '') return (bv == null || bv === '') ? 0 : 1;
      if (bv == null || bv === '') return -1;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * factor;
      return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * factor;
    });
  }, [allRows, search, statusFilter, payFilter, shiftFilter, bounds, dateBasis, sort]);

  const studentTotals = useMemo(() => ({
    count: filteredRows.length,
    active: filteredRows.filter((r) => r.status === 'Active').length,
    past: filteredRows.filter((r) => r.status === 'Past').length,
    paid: filteredRows.filter((r) => r.payStatus === 'Paid').length,
    pending: filteredRows.filter((r) => r.payStatus === 'Pending').length,
    rent1: sumPaise(filteredRows, (r) => r.rentCol1Paise),
    rent2: sumPaise(filteredRows, (r) => r.rentCol2Paise),
    totalRent: sumPaise(filteredRows, (r) => r.totalRentPaise),
    received: sumPaise(filteredRows, (r) => r.receivedPaise),
    due: sumPaise(filteredRows, (r) => r.balancePaise),
    dep1: sumPaise(filteredRows, (r) => r.depositCol1Paise),
    dep2: sumPaise(filteredRows, (r) => r.depositCol2Paise),
    depTotal: sumPaise(filteredRows, (r) => r.depositPaise),
  }), [filteredRows]);

  const scopedPayments = useMemo(() => {
    const list = finance?.payments ?? [];
    return list.filter((p) =>
      (!branch || (p.branch || '').toLowerCase() === branch.toLowerCase()) &&
      matchesDateRange(p.date, bounds));
  }, [finance, branch, bounds]);
  const scopedExpenses = useMemo(() => {
    const list = finance?.expenses ?? [];
    return list.filter((e) =>
      (!branch || (e.branch || '').toLowerCase() === branch.toLowerCase()) &&
      matchesDateRange(e.date, bounds));
  }, [finance, branch, bounds]);
  const scopedAccounts = useMemo(() => {
    const list = finance?.accounts ?? [];
    return branch ? list.filter((a) => !a.branch || a.branch.toLowerCase() === branch.toLowerCase()) : list;
  }, [finance, branch]);

  const financeTotals = useMemo(() => {
    const collected = sumPaise(scopedPayments, (p) => p.amountPaise);
    const expenses = sumPaise(scopedExpenses, (e) => e.amountPaise);
    return { collected, expenses, net: collected - expenses };
  }, [scopedPayments, scopedExpenses]);

  function toggleSort(key) {
    setSort((current) => current.key === key
      ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
      : { key, dir: 'asc' });
  }

  function exportExcel() {
    const branchLabel = branch || 'All branches';
    const summaryRows = [
      ['Metric', 'Value'],
      ['Branch Filter', branchLabel],
      ['Period Filter', bounds ? `${periodMode} (${bounds.label})` : 'All time'],
      ['Date Basis (Students)', periodMode !== 'all' ? dateBasis : 'All'],
      ['Shift Filter', shiftFilter === 'all' ? 'All shifts' : shiftDisplayName(shiftFilter)],
      ['Export Date', today],
      ['Total Student Records', studentTotals.count],
      ['Active Memberships', studentTotals.active],
      ['Past Memberships', studentTotals.past],
      ['Paid Students', studentTotals.paid],
      ['Pending Students', studentTotals.pending],
      ['Rent Col 1 (INR)', toRupees(studentTotals.rent1) ?? 0],
      ['Rent Col 2 (INR)', toRupees(studentTotals.rent2) ?? 0],
      ['Total Rent (INR)', toRupees(studentTotals.totalRent) ?? 0],
      ['Total Received (INR)', toRupees(studentTotals.received) ?? 0],
      ['Total Balance Due (INR)', toRupees(studentTotals.due) ?? 0],
      ['Deposit Col 1 (INR)', toRupees(studentTotals.dep1) ?? 0],
      ['Deposit Col 2 (INR)', toRupees(studentTotals.dep2) ?? 0],
      ['Total Deposit (INR)', toRupees(studentTotals.depTotal) ?? 0],
      ...(canFinance ? [
        ['Finance Collections Total (INR)', toRupees(financeTotals.collected) ?? 0],
        ['Finance Expenses Total (INR)', toRupees(financeTotals.expenses) ?? 0],
        ['Finance Net (Collections - Expenses) (INR)', toRupees(financeTotals.net) ?? 0],
      ] : []),
    ];

    const studentSheetRows = [
      [
        '#', 'Branch', 'Seat No.', 'Ref Seat', 'Student Name', 'Contact', 'Alt Contact', 'Email',
        'Shift', 'Plan Tag', 'Joining Date', 'Ending Date', 'Duration (Days)', 'Days Remaining',
        'Membership Status', 'Rent Col 1 (INR)', 'Rent Col 2 (INR)', 'Rent Raw', 'Total Rent (INR)',
        'Received (INR)', 'Balance Due (INR)', 'Deposit Col 1 (INR)', 'Deposit Col 2 (INR)',
        'Deposit Total (INR)', 'Payment Mode', 'Payment Status', 'Notes / Remarks', 'Sheet Flag',
        'WhatsApp Link', 'Source Row',
      ],
      ...filteredRows.map((r, index) => [
        index + 1,
        r.branch,
        r.seat,
        r.referenceSeat,
        r.name,
        r.phone,
        r.alternatePhone,
        r.email,
        r.shiftLabel,
        r.planTag,
        r.validFrom,
        r.validUntil,
        r.durationDays ?? '',
        r.daysRemaining ?? '',
        r.status,
        toRupees(r.rentCol1Paise) ?? '',
        toRupees(r.rentCol2Paise) ?? '',
        r.rentRaw,
        toRupees(r.totalRentPaise) ?? '',
        toRupees(r.receivedPaise) ?? '',
        toRupees(r.balancePaise) ?? '',
        toRupees(r.depositCol1Paise) ?? '',
        toRupees(r.depositCol2Paise) ?? '',
        toRupees(r.depositPaise) ?? '',
        r.paymentMode,
        r.payStatus,
        r.notes,
        r.sheetFlag,
        r.whatsappLink,
        r.sourceRow,
      ]),
      [
        'TOTAL', '', `${studentTotals.count} rows`, '', '', '', '', '', '', '', '', '', '', '', '',
        toRupees(studentTotals.rent1) ?? 0,
        toRupees(studentTotals.rent2) ?? 0,
        '',
        toRupees(studentTotals.totalRent) ?? 0,
        toRupees(studentTotals.received) ?? 0,
        toRupees(studentTotals.due) ?? 0,
        toRupees(studentTotals.dep1) ?? 0,
        toRupees(studentTotals.dep2) ?? 0,
        toRupees(studentTotals.depTotal) ?? 0,
        '', '', '', '', '', '',
      ],
    ];

    const sheets = [
      { name: 'Summary', rows: summaryRows },
      { name: 'Students', rows: studentSheetRows },
    ];

    if (canFinance) {
      sheets.push({
        name: 'Collections',
        rows: [
          ['Date', 'Student', 'Branch', 'Account', 'Mode', 'Amount (INR)', 'UPI Reference'],
          ...scopedPayments.map((p) => [
            p.date || '', p.title || '', p.branch || '', p.accountName || '', p.method || '',
            toRupees(p.amountPaise) ?? 0, p.upiReference || '',
          ]),
          ['TOTAL', `${scopedPayments.length} entries`, '', '', '', toRupees(financeTotals.collected) ?? 0, ''],
        ],
      });
      sheets.push({
        name: 'Expenses & Accounts',
        rows: [
          ['Type', 'Date', 'Branch', 'Category / Account', 'Description / Mode', 'Amount / Balance (INR)'],
          ...scopedExpenses.map((e) => [
            'Expense', e.date || '', e.branch || '', e.category || '', e.title || e.description || '',
            toRupees(e.amountPaise) ?? 0,
          ]),
          ['EXPENSES TOTAL', '', '', '', `${scopedExpenses.length} entries`, toRupees(financeTotals.expenses) ?? 0],
          ['', '', '', '', '', ''],
          ['ACCOUNT', 'Branch', 'Archived', 'Account Name', 'Method', 'Current Balance (INR)'],
          ...scopedAccounts.map((a) => [
            'Account', a.branch || 'Shared', a.archived ? 'Yes' : 'No', a.name || '', a.method || '',
            toRupees(a.balancePaise) ?? 0,
          ]),
        ],
      });
    }

    const slug = (branch || 'all-branches').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadWorkbook(`vision-space-master-${slug}-${today}`, sheets);
  }

  return (
    <section className="master-db" aria-labelledby="master-db-title">
      <header className="workspace-heading master-db-heading">
        <div>
          <h1 id="master-db-title">Master <em>Database</em></h1>
          <p>{branch || 'All branch admins'} · Excel-like student &amp; finance sheet</p>
        </div>
        <button type="button" className="portal-primary master-db-export" onClick={exportExcel}>
          <ActionIcon name="import" />Download Excel (.xlsx)
        </button>
      </header>

      <div className="master-db-kpis" role="region" aria-label="Database summary totals">
        <article className="portal-card"><span>Records</span><strong>{studentTotals.count}</strong><small>{studentTotals.active} active · {studentTotals.past} past</small></article>
        <article className="portal-card"><span>Total Rent</span><strong>{amountLabel(studentTotals.totalRent)}</strong><small>Col 1: {amountLabel(studentTotals.rent1)} · Col 2: {amountLabel(studentTotals.rent2)}</small></article>
        <article className="portal-card"><span>Received</span><strong>{amountLabel(studentTotals.received)}</strong><small>{studentTotals.paid} paid · {studentTotals.pending} pending</small></article>
        <article className="portal-card"><span>Balance Due</span><strong>{amountLabel(studentTotals.due)}</strong><small>Across filtered rows</small></article>
        <article className="portal-card"><span>Total Deposit</span><strong>{amountLabel(studentTotals.depTotal)}</strong><small>Col 1: {amountLabel(studentTotals.dep1)} · Col 2: {amountLabel(studentTotals.dep2)}</small></article>
        {canFinance && (
          <article className="portal-card">
            <span>Finance Net</span>
            <strong>{loadingFinance ? '…' : amountLabel(financeTotals.net)}</strong>
            <small>{loadingFinance ? 'Loading…' : `In ${amountLabel(financeTotals.collected)} · Out ${amountLabel(financeTotals.expenses)}`}</small>
          </article>
        )}
      </div>

      {canFinance && (
        <div className="master-db-tabs" role="tablist" aria-label="Database views">
          <button type="button" role="tab" aria-selected={tab === 'students'} onClick={() => selectTab('students')}>
            Students Master Sheet ({filteredRows.length})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'finance'} onClick={() => selectTab('finance')}>
            Finance Ledger ({scopedPayments.length + scopedExpenses.length})
          </button>
        </div>
      )}

      {tab === 'students' && (
        <div className="portal-card master-db-sheet-card">
          <div className="master-db-toolbar">
            <label className="master-db-search">
              <span className="sr-only">Search students</span>
              <ActionIcon name="search" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, seat, phone, notes…" />
            </label>
            <select aria-label="Filter by membership status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="Active">Active</option>
              <option value="Past">Past</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Reserved">Reserved</option>
              <option value="Unassigned">Unassigned</option>
            </select>
            <select aria-label="Filter by payment status" value={payFilter} onChange={(e) => setPayFilter(e.target.value)}>
              <option value="all">All payments</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
              <option value="No Fee Set">No Fee Set</option>
            </select>
            <select aria-label="Filter by shift" value={shiftFilter} onChange={(e) => setShiftFilter(e.target.value)}>
              <option value="all">All shifts</option>
              {shiftOptions.map((s) => <option key={s} value={s}>{shiftDisplayName(s)}</option>)}
            </select>
            <select aria-label="Filter by period" value={periodMode} onChange={(e) => setPeriodMode(e.target.value)}>
              <option value="all">All time</option>
              <option value="date">By date</option>
              <option value="month">By month</option>
              <option value="year">By year</option>
              <option value="range">Date range</option>
            </select>
            {periodMode !== 'all' && (
              <select aria-label="Date basis" value={dateBasis} onChange={(e) => setDateBasis(e.target.value)}>
                <option value="joining">Joining date</option>
                <option value="ending">Ending date</option>
                <option value="active">Active in period</option>
              </select>
            )}
            {periodMode === 'date' && (
              <input type="date" aria-label="Select date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
            )}
            {periodMode === 'month' && (
              <input type="month" aria-label="Select month" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} />
            )}
            {periodMode === 'year' && (
              <select aria-label="Select year" value={filterYear} onChange={(e) => setFilterYear(e.target.value)}>
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
            {periodMode === 'range' && (
              <div className="master-db-range">
                <input type="date" aria-label="From date" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} />
                <span>to</span>
                <input type="date" aria-label="To date" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} />
              </div>
            )}
            {hasActiveFilters && (
              <button type="button" className="portal-secondary master-db-clear" onClick={clearFilters}>Clear</button>
            )}
          </div>

          <div className="master-db-scroll" tabIndex={0} role="region" aria-label="Students Excel-like spreadsheet">
            <table className="master-db-table">
              <thead>
                <tr>
                  <th className="col-num">#</th>
                  {columns.map((col) => (
                    <th key={col.key}
                      className={`${col.numeric ? 'is-num ' : ''}${col.sticky ? `sticky-${col.sticky}` : ''}`.trim()}>
                      <button type="button" onClick={() => toggleSort(col.key)}>
                        <span>{col.label}</span>
                        {sort.key === col.key && <span aria-hidden="true">{sort.dir === 'asc' ? ' ▲' : ' ▼'}</span>}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.length === 0 ? (
                  <tr><td colSpan={columns.length + 1} className="master-db-empty">No student rows match these filters.</td></tr>
                ) : filteredRows.map((row, index) => (
                  <tr key={row.id}>
                    <td className="col-num">{index + 1}</td>
                    <td className="sticky-seat is-mono">{row.seat || '—'}</td>
                    <td className="sticky-name">
                      {onSelectStudent
                        ? <button type="button" className="master-db-link" onClick={() => onSelectStudent(row.id)}>{row.name || '—'}</button>
                        : (row.name || '—')}
                      {row.planTag === 'semi' && <span className="master-db-tag">semi</span>}
                    </td>
                    <td>{row.branch || '—'}</td>
                    <td className="is-mono">{row.phone || '—'}</td>
                    <td>{row.shiftLabel || '—'}</td>
                    <td className="is-mono">{row.validFrom || '—'}</td>
                    <td className="is-mono">{row.validUntil || '—'}</td>
                    <td className="is-num is-mono">{row.durationDays ?? '—'}</td>
                    <td className={`is-num is-mono ${row.daysRemaining != null ? (row.daysRemaining >= 0 ? 'is-pos' : 'is-neg') : ''}`}>
                      {row.daysRemaining ?? '—'}
                    </td>
                    <td><span className={`master-db-pill is-${row.status.toLowerCase()}`}>{row.status}</span></td>
                    <td className="is-num is-mono">
                      {row.rentCol1Paise != null ? amountLabel(row.rentCol1Paise) : '—'}
                      {row.rentRaw && <small className="master-db-raw"> ({row.rentRaw})</small>}
                    </td>
                    <td className="is-num is-mono">{row.rentCol2Paise != null ? amountLabel(row.rentCol2Paise) : '—'}</td>
                    <td className="is-num is-mono"><strong>{row.totalRentPaise != null ? amountLabel(row.totalRentPaise) : '—'}</strong></td>
                    <td className="is-num is-mono">{amountLabel(row.receivedPaise)}</td>
                    <td className="is-num is-mono">{row.balancePaise != null ? amountLabel(row.balancePaise) : '—'}</td>
                    <td className="is-num is-mono">{row.depositCol1Paise != null ? amountLabel(row.depositCol1Paise) : '—'}</td>
                    <td className="is-num is-mono">{row.depositCol2Paise != null ? amountLabel(row.depositCol2Paise) : '—'}</td>
                    <td className="is-num is-mono"><strong>{row.depositPaise != null ? amountLabel(row.depositPaise) : '—'}</strong></td>
                    <td>{row.paymentMode || '—'}</td>
                    <td><span className={`master-db-pill is-${row.payStatus.toLowerCase().replace(/\s+/g, '-')}`}>{row.payStatus}</span></td>
                    <td className="is-mono">{row.referenceSeat || '—'}</td>
                    <td className="is-mono">{row.alternatePhone || '—'}</td>
                    <td className="col-notes" title={row.notes}>{row.notes || '—'}</td>
                    <td>{row.sheetFlag || '—'}</td>
                    <td>{row.sourceRow || '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="col-num">Σ</td>
                  <td className="sticky-seat">{studentTotals.count}</td>
                  <td className="sticky-name">Totals</td>
                  <td colSpan={8} />
                  <td className="is-num is-mono">{amountLabel(studentTotals.rent1)}</td>
                  <td className="is-num is-mono">{amountLabel(studentTotals.rent2)}</td>
                  <td className="is-num is-mono">{amountLabel(studentTotals.totalRent)}</td>
                  <td className="is-num is-mono">{amountLabel(studentTotals.received)}</td>
                  <td className="is-num is-mono">{amountLabel(studentTotals.due)}</td>
                  <td className="is-num is-mono">{amountLabel(studentTotals.dep1)}</td>
                  <td className="is-num is-mono">{amountLabel(studentTotals.dep2)}</td>
                  <td className="is-num is-mono">{amountLabel(studentTotals.depTotal)}</td>
                  <td colSpan={6} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {canFinance && tab === 'finance' && (
        <div className="master-db-finance-grid">
          <div className="portal-card master-db-sheet-card">
            <div className="master-db-toolbar">
              <select aria-label="Filter finance by period" value={periodMode} onChange={(e) => setPeriodMode(e.target.value)}>
                <option value="all">All time</option>
                <option value="date">By date</option>
                <option value="month">By month</option>
                <option value="year">By year</option>
                <option value="range">Date range</option>
              </select>
              {periodMode === 'date' && (
                <input type="date" aria-label="Select date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
              )}
              {periodMode === 'month' && (
                <input type="month" aria-label="Select month" value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} />
              )}
              {periodMode === 'year' && (
                <select aria-label="Select year" value={filterYear} onChange={(e) => setFilterYear(e.target.value)}>
                  {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              )}
              {periodMode === 'range' && (
                <div className="master-db-range">
                  <input type="date" aria-label="From date" value={rangeStart} onChange={(e) => setRangeStart(e.target.value)} />
                  <span>to</span>
                  <input type="date" aria-label="To date" value={rangeEnd} onChange={(e) => setRangeEnd(e.target.value)} />
                </div>
              )}
              {periodMode !== 'all' && (
                <button type="button" className="portal-secondary master-db-clear" onClick={() => { setPeriodMode('all'); setRangeStart(''); setRangeEnd(''); }}>Clear</button>
              )}
            </div>
          </div>
          {financeError && <p className="portal-alert" role="alert">{financeError}</p>}
          {loadingFinance && <p className="portal-muted" role="status">Loading all-time finance records…</p>}
          {!loadingFinance && finance && (
            <>
              <div className="portal-card master-db-sheet-card">
                <header className="master-db-subhead">
                  <h2>Account Balances</h2>
                  <small>{scopedAccounts.length} accounts</small>
                </header>
                <div className="master-db-scroll">
                  <table className="master-db-table">
                    <thead><tr><th>Account</th><th>Branch</th><th>Method</th><th className="is-num">Balance</th></tr></thead>
                    <tbody>
                      {scopedAccounts.length === 0 ? (
                        <tr><td colSpan={4} className="master-db-empty">No finance accounts found.</td></tr>
                      ) : scopedAccounts.map((acc) => (
                        <tr key={acc.id}>
                          <td><strong>{acc.name}</strong>{acc.archived && <span className="master-db-tag">archived</span>}</td>
                          <td>{acc.branch || 'Shared'}</td>
                          <td>{acc.method}</td>
                          <td className="is-num is-mono"><strong>{amountLabel(acc.balancePaise)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="portal-card master-db-sheet-card">
                <header className="master-db-subhead">
                  <h2>Collections (Active in Finance)</h2>
                  <small>{scopedPayments.length} entries · {amountLabel(financeTotals.collected)}</small>
                </header>
                <div className="master-db-scroll">
                  <table className="master-db-table">
                    <thead><tr><th>Date</th><th>Student</th><th>Branch</th><th>Account</th><th>Mode</th><th className="is-num">Amount</th></tr></thead>
                    <tbody>
                      {scopedPayments.length === 0 ? (
                        <tr><td colSpan={6} className="master-db-empty">No collection entries in Finance.</td></tr>
                      ) : scopedPayments.map((p) => (
                        <tr key={p._id}>
                          <td className="is-mono">{p.date ? formatDate(p.date) : '—'}</td>
                          <td>{p.title || '—'}</td>
                          <td>{p.branch || '—'}</td>
                          <td>{p.accountName || '—'}</td>
                          <td>{p.method || '—'}</td>
                          <td className="is-num is-mono"><strong>{amountLabel(p.amountPaise)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="portal-card master-db-sheet-card">
                <header className="master-db-subhead">
                  <h2>Expenses</h2>
                  <small>{scopedExpenses.length} entries · {amountLabel(financeTotals.expenses)}</small>
                </header>
                <div className="master-db-scroll">
                  <table className="master-db-table">
                    <thead><tr><th>Date</th><th>Branch</th><th>Category</th><th>Description</th><th>Account</th><th className="is-num">Amount</th></tr></thead>
                    <tbody>
                      {scopedExpenses.length === 0 ? (
                        <tr><td colSpan={6} className="master-db-empty">No expenses recorded.</td></tr>
                      ) : scopedExpenses.map((e) => (
                        <tr key={e._id}>
                          <td className="is-mono">{e.date ? formatDate(e.date) : '—'}</td>
                          <td>{e.branch || '—'}</td>
                          <td>{e.category || '—'}</td>
                          <td>{e.title || e.description || '—'}</td>
                          <td>{e.accountName || e.method || '—'}</td>
                          <td className="is-num is-mono"><strong>{amountLabel(e.amountPaise)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
