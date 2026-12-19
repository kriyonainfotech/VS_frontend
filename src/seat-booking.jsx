import { useEffect, useRef, useState } from 'react';
import { DialogClose } from './dialog-close.jsx';
import { ActionIcon } from './action-icon.jsx';
import { MembershipDatePicker } from './membership-date-picker.jsx';
import { bookingsOverlap, dayMs, fullDayShift as fullDay } from './shared/booking-times.mjs';
import { defaultSeatFloor, seatKey, seatMapPosition } from './shared/seat-identity.mjs';

const statusLabel = { free: 'Free', booked: 'Booked', ending: 'Ending soon', reserved: 'Reserved' };
const sameText = (left, right) => left.toLowerCase() === right.toLowerCase();
const weekdayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' });
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' });
const shortDateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const mapRows = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const numberedSeatLabel = /^([a-z])-?([1-9]\d{0,2})$/i;
const shiftLabels = { [fullDay]: '24 hr' };
const shiftIconPaths = {
  Morning: 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.36-6.36-1.41 1.41M7.05 16.95l-1.41 1.41m12.72 0-1.41-1.41M7.05 7.05 5.64 5.64M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  Afternoon: 'M12 4a8 8 0 1 0 8 8h-8V4Z',
  Evening: 'M17 18a5 5 0 0 0-10 0M12 9V3m-4.2 7.2L6.4 8.8m9.8 1.4 1.4-1.4M3 18h18',
  Night: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  [fullDay]: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-14v4l3 2',
};

function ShiftIcon({ shift }) {
  const path = shiftIconPaths[shift] ?? shiftIconPaths[fullDay];
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>;
}

function seatRows(seats) {
  const positions = new Map();
  const other = [];
  for (const seat of seats) {
    const position = seatMapPosition(seat);
    if (!position || positions.has(position.row + position.column)) {
      other.push(seat);
      continue;
    }
    positions.set(position.row + position.column, { ...seat, ...position });
  }
  const columns = Math.max(1, ...Array.from(positions.values(), ({ column }) => column));
  const rows = Array.from(mapRows, (row) =>
    Array.from(positions.values()).filter((seat) => seat.row === row).sort((a, b) => a.column - b.column))
    .filter((row) => row.length > 0);
  return { rows, columns, other };
}

function seatStatus(occupants, day) {
  if (!occupants.length) return 'free';
  const bookings = occupants.filter(({ assignment }) => assignment.state !== 'reserved');
  if (!bookings.length) return 'reserved';
  return bookings.some(({ assignment }) => Date.parse(assignment.validUntil) - Date.parse(day) <= 3 * dayMs)
    ? 'ending' : 'booked';
}

export function SeatDropdown({ label, name, value, choices, onChange, below = false, disabled = false,
  placeholder, searchable = false, emptyMessage = 'No matching seats' }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const trigger = useRef(null);
  const search = query.trim().toLowerCase();
  const visibleChoices = search ? choices.filter(({ label, description }) =>
    (label + ' ' + (description ?? '')).toLowerCase().includes(search)) : choices;
  function close() {
    setOpen(false);
    trigger.current.focus();
  }
  return <div className="seat-dropdown-field"
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }}>
    <span id={name + '-picker-label'}>{label}</span>
    <input type="hidden" name={name} value={value} disabled={disabled} />
    <div className="seat-dropdown" data-open={open}>
      <button ref={trigger} className="seat-dropdown-trigger" type="button" aria-expanded={open}
        aria-controls={open ? name + '-picker-options' : undefined}
        aria-labelledby={name + '-picker-label ' + name + '-picker-value'}
        disabled={disabled} onClick={() => { setQuery(''); setOpen((current) => !current); }}>
        <span id={name + '-picker-value'}>{choices.find((option) => option.value === value)?.label ?? placeholder ?? 'Select ' + label.toLowerCase()}</span>
      </button>
      {open && !disabled && <div className={`seat-dropdown-options${below ? ' seat-dropdown-options--below' : ''}${searchable ? ' seat-dropdown-options--compact' : ''}`}
        id={name + '-picker-options'} role="group" aria-labelledby={name + '-picker-label'}>
        {searchable && <div className="seat-dropdown-search">
          <input type="search" aria-label={`Search ${label.toLowerCase()} options`} placeholder="Find seat or floor"
            value={query} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
        </div>}
        {visibleChoices.length === 0 && <small className="seat-dropdown-empty">{choices.length ? 'No matching seats' : emptyMessage}</small>}
        {visibleChoices.map((option) => <button key={option.value} type="button" aria-pressed={option.value === value}
          onClick={() => { onChange(option.value); close(); }}>
          <strong>{option.label}</strong>
          {option.description && <small>{option.description}</small>}
        </button>)}
      </div>}
    </div>
  </div>;
}

const rowChoices = Array.from(mapRows, (row, index) => ({ value: row, label: String(index + 1) }));
const seatTypes = [
  { value: 'fixed', label: 'Fixed', description: 'Assigned for a membership period' },
  { value: 'floating', label: 'Floating', description: 'Booked for a single date' },
];

export function SeatBooking({ request, onStudentChange, onSeatsChange, hidden, onFees, branch, onBranchChange,
  registeredBranches = [], shiftDefaults = [] }) {
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ floorBranch: '', floor: '', date: '', shift: 'Morning' });
  const [selected, setSelected] = useState('');
  const [studentId, setStudentId] = useState('');
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [setup, setSetup] = useState(null);
  const setupDialog = useRef(null);
  const deleteDialog = useRef(null);
  const [deletion, setDeletion] = useState(null);
  const setupCount = Number(setup?.count ?? 0);
  const setupRowWidth = Number(setup?.seatsPerRow || 1);
  const setupRows = Math.ceil(setupCount / setupRowWidth);
  const availableColumns = 25 - Number(setup?.column || 1);

  useEffect(() => {
    if (data) onSeatsChange?.(data.seats);
  }, [data?.seats, onSeatsChange]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await request('owner/bookings');
        if (active) {
          setData(result);
          setFailure((previous) => previous === 'Unable to load the seat map.' ? '' : previous);
        }
      } catch {
        if (active) setFailure((previous) => previous || 'Unable to load the seat map.');
      }
    }
    load();
    const timer = setInterval(load, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, [request, hidden]);

  const branches = [...new Set([...(data?.seats ?? []).map(({ branch }) => branch), ...registeredBranches])];
  const activeBranch = branch || (branches.length === 1 ? branches[0] : '');
  const branchSeats = data?.seats.filter((seat) => sameText(seat.branch, activeBranch)) ?? [];
  const floors = [...new Set(branchSeats.map(({ floor }) => floor))];
  const floor = filters.floorBranch === activeBranch && floors.includes(filters.floor) ? filters.floor : floors[0] ?? '';
  const date = filters.date || data?.today || '';
  const quickDates = data?.today ? Array.from({ length: 6 }, (_, offset) =>
    new Date(Date.parse(data.today) + offset * dayMs)) : [];
  const timings = new Map((data?.shiftDefaults ?? shiftDefaults)
    .filter((entry) => sameText(entry.branch, activeBranch)).map((entry) => [entry.shift, entry]));
  const currentSeats = branchSeats.filter((seat) => seat.floor === floor);
  const setupSeats = setup && !setup.moving ? (data?.seats ?? []).filter((seat) =>
    sameText(seat.branch, setup.branch.trim()) && sameText(seat.floor, setup.floor.trim())) : [];
  const setupLayout = seatRows(setupSeats);
  const usedRows = new Set(setupLayout.rows.map(([seat]) => seat.row));
  const lastRow = mapRows.indexOf(setupLayout.rows.at(-1)?.[0].row ?? '-');
  const setupRow = setup?.row ?? mapRows[lastRow + 1] ?? [...mapRows].find((row) => !usedRows.has(row)) ?? 'A';
  const availableRows = mapRows.length - mapRows.indexOf(setupRow);
  const seriesSeat = setupSeats.find((seat) => seat.key === selected && numberedSeatLabel.test(seat.seat))
    ?? [...setupLayout.other, ...setupLayout.rows.flat()].findLast((seat) => numberedSeatLabel.test(seat.seat));
  const labelPrefix = setup?.labelPrefix ?? numberedSeatLabel.exec(seriesSeat?.seat ?? '')?.[1].toUpperCase() ?? 'A';
  const usedNumbers = setupSeats.flatMap(({ seat }) => {
    const match = numberedSeatLabel.exec(seat);
    return match?.[1].toUpperCase() === labelPrefix ? [Number(match[2])] : [];
  });
  const firstNumber = setup?.firstNumber ?? Math.max(0, ...usedNumbers) + 1;
  const selectedSeat = currentSeats.find((seat) => seat.key === selected);
  const selectedPosition = selectedSeat && seatMapPosition(selectedSeat);
  const student = data?.students.find(({ _id }) => _id === studentId);
  const occupancy = new Map();
  const bookedShifts = new Set();
  for (const record of data?.students ?? []) {
    const { assignment } = record;
    if (!assignment || assignment.state === 'vacated' || !sameText(assignment.branch, activeBranch)) continue;
    const key = seatKey(assignment.branch, assignment.floor ?? defaultSeatFloor, assignment.seat);
    if (!occupancy.has(key)) occupancy.set(key, []);
    occupancy.get(key).push(record);
    bookedShifts.add(assignment.shift);
  }
  const branchShifts = (data?.shifts ?? []).filter((shift) =>
    !timings.size || timings.has(shift) || bookedShifts.has(shift));
  const shift = branchShifts.includes(filters.shift) ? filters.shift : branchShifts[0] ?? filters.shift;
  const otherShifts = branchShifts.filter((value) => value !== shift);
  const defaultFee = timings.get(shift)?.feePaise;
  function occupantsFor(key, requestedShift) {
    const requested = { shift: requestedShift, validFrom: date, validUntil: date };
    return (occupancy.get(key) ?? []).filter(({ assignment, bookingTiming }) =>
      bookingsOverlap(requested, timings.get(requestedShift), assignment, bookingTiming));
  }
  const occupants = selectedSeat ? occupantsFor(selectedSeat.key, shift) : [];
  const seats = currentSeats.map((seat) => ({
    ...seat,
    status: seatStatus(occupantsFor(seat.key, shift), date),
  }));
  const { rows, columns, other } = seatRows(seats);
  const removableSeats = [...rows.flat(), ...other].filter(({ _id }) => _id);
  const deleteBatch = deletion?.batchId
    ? removableSeats.filter(({ batchId }) => batchId === deletion.batchId) : [];
  const freeSeats = [...rows.flat(), ...other].filter(({ status }) => status === 'free');
  const reservedCount = seats.filter(({ status }) => status === 'reserved').length;
  const bookedCount = seats.length - freeSeats.length - reservedCount;
  const availability = [
    { label: 'Free', status: 'free', count: freeSeats.length },
    { label: 'Booked', status: 'booked', count: bookedCount },
    { label: 'Reserved', status: 'reserved', count: reservedCount },
  ];

  function selectSeat(key) {
    setSelected(key);
    setStudentId('');
  }

  function selectNextFree() {
    const index = freeSeats.findIndex(({ key }) => key === selected);
    selectSeat(freeSeats[(index + 1) % freeSeats.length].key);
  }

  function openSeatSetup(moving = null) {
    setFailure('');
    const position = moving && seatMapPosition(moving);
    setSetup({
      branch: activeBranch, floor, row: moving ? position?.row ?? 'A' : null, column: position?.column ?? 1,
      type: 'fixed', count: 4, seatsPerRow: 4, label: '', labelPrefix: null, firstNumber: null, moving,
    });
    setupDialog.current.showModal();
  }

  function changeFilter(field, value) {
    setSelected('');
    setFilters((current) => ({ ...current, [field]: value, ...(field === 'floor' && { floorBranch: activeBranch }) }));
  }

  async function save(action, success) {
    setWorking(true);
    setFailure('');
    setMessage('');
    try {
      const result = await action();
      if (result.student) onStudentChange(result.student);
      setMessage(success);
      try {
        setData(await request('owner/bookings'));
      } catch {
        setFailure('The change was saved. The seat map will refresh automatically.');
      }
      return result;
    } catch (error) {
      setFailure(error.message);
      return false;
    } finally {
      setWorking(false);
    }
  }

  async function saveSeatSetup(event) {
    event.preventDefault();
    if (!data?.independentSeatLabels) {
      setFailure('Restart the backend to save the updated seat layout.');
      return;
    }
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (setup.moving) {
      const result = await save(() => request('owner/seats/' + setup.moving._id + '/position', values), 'Seat position updated.');
      if (result) setupDialog.current.close();
      return;
    }
    if (values.seat?.trim()) delete values.count;
    if (Number(values.count) > Number(values.seatsPerRow) && !(data.seatLayoutVersion >= 2)) {
      setFailure('Restart the backend to create seats across multiple rows.');
      return;
    }
    const saved = await save(() => request('owner/seats', values), Number(values.count) > 1 ? `${values.count} seats added.` : 'Seat added.');
    const firstSeat = saved?.seat ?? saved?.seats?.[0];
    if (firstSeat) {
      const { branch, floor, key } = firstSeat;
      setFilters((current) => ({ ...current, floorBranch: branch, floor }));
      onBranchChange(branch);
      selectSeat(key);
      setupDialog.current.close();
    }
  }

  function openSeatDeletion(seat) {
    setFailure('');
    setMessage('');
    setDeletion({ ids: new Set(seat ? [seat._id] : []), batchId: seat?.batchId });
    deleteDialog.current.showModal();
  }

  async function deleteSeats(event) {
    event.preventDefault();
    const ids = [...deletion.ids];
    if (!(data?.seatLayoutVersion >= (ids.length > 1 ? 3 : 2))) {
      setFailure('Restart the backend to delete the selected seats.');
      return;
    }
    const result = await save(
      () => ids.length === 1 ? request(`owner/seats/${ids[0]}/delete`, {}) : request('owner/seats/delete', { ids }),
      ids.length === 1 ? 'Seat deleted.' : `${ids.length} seats deleted.`,
    );
    if (result) {
      if (deletion.ids.has(selectedSeat?._id)) selectSeat('');
      deleteDialog.current.close();
    }
  }

  function renderSeat(seat, onMap) {
    const position = onMap ? { gridColumn: seat.column } : undefined;
    return <button key={seat.key} type="button" className={'booking-seat booking-seat--' + seat.status}
      style={position} aria-pressed={selected === seat.key}
      aria-label={`Seat ${seat.seat}, ${seat.type}, ${statusLabel[seat.status]}`}
      title={`${seat.seat} · ${statusLabel[seat.status]}`}
      onClick={() => selectSeat(seat.key)}>{seat.seat}</button>;
  }

  function assign(event) {
    event.preventDefault();
    const { validUntil, feeAmount } = Object.fromEntries(new FormData(event.currentTarget));
    const state = event.nativeEvent.submitter?.value ?? 'booked';
    save(() => request('owner/bookings/' + student._id + '/assign', {
      branch: selectedSeat.branch, floor: selectedSeat.floor, seat: selectedSeat.seat, shift, validFrom: date,
      validUntil: selectedSeat.type === 'floating' ? date : validUntil, feeAmount,
      version: student.updatedAt, state,
    }), state === 'reserved' ? 'Seat reserved.' : 'Seat assignment saved.');
  }

  return (
    <section className="portal-card" id="bookings" hidden={hidden}>
      <div className="portal-section-heading workspace-heading">
        <div>
          <h2>Pick a <em>seat</em></h2>
          {!!branchSeats.length && <p className="portal-muted">{activeBranch} · {floor} · {shiftLabels[shift] ?? shift}</p>}
        </div>
        {data && (activeBranch ? branchSeats.length > 0 : branches.length > 0) && (
          <div className="booking-map-actions">
            {!!removableSeats.length && <button className="portal-secondary booking-delete-seat" type="button"
              title="Delete seats" aria-label="Delete seats" aria-haspopup="dialog"
              onClick={() => openSeatDeletion()} disabled={working}><ActionIcon name="delete" /></button>}
            <button className="portal-primary booking-add-seat" type="button"
              onClick={() => openSeatSetup()} aria-haspopup="dialog">
              <ActionIcon name="add" />Add seat
            </button>
          </div>
        )}
      </div>
      {failure && !setup && !deletion && <p className="portal-alert" role="alert">{failure}</p>}
      {message && <p className="portal-message" role="status">{message}</p>}
      {!data && !failure && <p role="status">Loading seat map…</p>}
      {data && (activeBranch ? !branchSeats.length : !branches.length) && (
        <div className="booking-empty">
          <span className="booking-empty-icon" aria-hidden="true">
            <ActionIcon name="seat" />
          </span>
          <h3>No seats configured</h3>
          <p>Add your first seat to start assigning seats to students.</p>
          <button type="button" className="portal-primary booking-add-seat" onClick={() => openSeatSetup()} aria-haspopup="dialog">
            <ActionIcon name="add" />Add first seat
          </button>
        </div>
      )}
      {data && !activeBranch && branches.length > 0 && <ul className="booking-branch-cards">
        {branches.map((name) => {
          const inventory = data.seats.filter((seat) => sameText(seat.branch, name));
          const floorCount = new Set(inventory.map(({ floor }) => floor)).size;
          return <li key={name}>
            <span className="booking-branch-icon"><ActionIcon name="branch" /></span>
            <div className="booking-branch-name">
              <strong>{name}</strong>
              <span>{inventory.length} {inventory.length === 1 ? 'seat' : 'seats'} · {floorCount} {floorCount === 1 ? 'floor' : 'floors'}</span>
            </div>
            <button type="button" className="portal-secondary" onClick={() => { selectSeat(''); onBranchChange(name); }}
              aria-label={`View seats for ${name}`}>View seats <ActionIcon name="arrow" /></button>
          </li>;
        })}
      </ul>}
      {!!branchSeats.length && <>
        <div className="portal-form portal-admin-form booking-filters">
          <label>Floor<select value={floor} onChange={(event) => changeFilter('floor', event.target.value)}>
            {floors.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <MembershipDatePicker label="Date" value={date} today={data?.today} onChange={(value) => changeFilter('date', value)} allowClear={false} />
        </div>
        <div className="booking-dates" role="group" aria-label="Quick date selection">
          {quickDates.map((day) => {
            const value = day.toISOString().slice(0, 10);
            return (
              <button key={value} type="button" aria-pressed={date === value}
                aria-label={dateFormat.format(day)} onClick={() => changeFilter('date', value)}>
                <span>{weekdayFormat.format(day)}</span>
                <strong>{day.getUTCDate()}</strong>
              </button>
            );
          })}
        </div>
        <fieldset className="booking-shifts">
          <legend>Shift</legend>
          <div>
            {branchShifts.map((value) => <label key={value}>
              <input type="radio" name="booking-shift" value={value} checked={shift === value}
                onChange={() => changeFilter('shift', value)} />
              <span><i aria-hidden="true"><ShiftIcon shift={value} /></i>{shiftLabels[value] ?? value}</span>
            </label>)}
          </div>
        </fieldset>
        <div className="booking-workspace">
          <div className="booking-map-panel">
            <div className="booking-overview">
              <div className="booking-overview-heading">
                <h3>Seat availability</h3>
                <button type="button" className="booking-find-seat" onClick={selectNextFree}
                  disabled={!freeSeats.length}>
                  {freeSeats.some(({ key }) => key === selected) && freeSeats.length > 1 ? 'Next free seat' : 'Find a free seat'}
                  <span aria-hidden="true">↗</span>
                </button>
              </div>
              <div className="booking-overview-meter" aria-hidden="true">
                {availability.filter(({ count }) => count > 0).map(({ status, count }) =>
                  <span key={status} data-status={status} style={{ flexGrow: count }} />)}
              </div>
              <dl className="booking-overview-counts">
                {availability.map(({ label, status, count }) => <div key={status}>
                  <dt>{label}</dt><dd>{count}</dd>
                </div>)}
              </dl>
              <p className="sr-only" role="status">{selectedSeat ? `Seat ${selectedSeat.seat} selected.` : ''}</p>
            </div>
            <h3 className="booking-map-title">{floor || 'Seat map'}</h3>
            <div className="booking-map-scroll">
              <div className="booking-seat-map" role="group" aria-label="Seat map" style={{ '--seat-columns': columns }}>
                {rows.map((row) => <div key={row[0].row} className="booking-seat-row" role="group"
                  aria-label={`Map row ${mapRows.indexOf(row[0].row) + 1}`}>{row.map((seat) => renderSeat(seat, true))}</div>)}
              </div>
            </div>
            {!!other.length && <div className="booking-other-seats" role="group" aria-label="Seats without map positions">
              {other.map((seat) => renderSeat(seat, false))}
            </div>}
            <ul className="booking-legend" aria-label="Seat statuses">
              {Object.entries({ ...statusLabel, selected: 'Selected' }).map(([status, label]) => (
                <li key={status}><span className={'booking-seat--' + status} aria-hidden="true" />{label}</li>
              ))}
            </ul>
          </div>
        {selectedSeat ? <section className="booking-seat-details" aria-label="Selected seat">
          <div className="booking-selection-heading">
            <div><p>Seat · {shift}{selectedPosition && ` · Row ${mapRows.indexOf(selectedPosition.row) + 1}, column ${selectedPosition.column}`}</p>
              <h3>{selectedSeat.seat}</h3></div>
            <div className="booking-selection-actions">
              <span>{selectedSeat.type} · {statusLabel[seats.find(({ key }) => key === selected)?.status]}</span>
              {selectedSeat._id && <button className="portal-secondary" type="button" aria-haspopup="dialog"
                onClick={() => openSeatSetup(selectedSeat)} disabled={working}><ActionIcon name="edit" />Move position</button>}
              {selectedSeat._id && <button className="portal-secondary booking-delete-seat" type="button"
                title={`Delete seat ${selectedSeat.seat}`} aria-label={`Delete seat ${selectedSeat.seat}`} aria-haspopup="dialog"
                onClick={() => openSeatDeletion(selectedSeat)} disabled={working}><ActionIcon name="delete" /></button>}
            </div>
          </div>
          {!!otherShifts.length && <ul className="booking-seat-availability" aria-label="Availability for other shifts">
            {otherShifts.map((value) => {
              const available = occupantsFor(selectedSeat.key, value).length === 0;
              return <li key={value}>
                <button type="button" data-available={available} aria-pressed={shift === value}
                  aria-label={`${value}, ${available ? 'free' : 'occupied'}`} onClick={() => {
                    setFilters((current) => ({ ...current, shift: value }));
                    setStudentId('');
                  }}>{shiftLabels[value] ?? value}</button>
              </li>;
            })}
          </ul>}
          {occupants.length > 0 ? <ul className="booking-occupants">
            {occupants.map((record) => (
              <li key={record._id}>
                <div className="booking-occupant-identity">
                  <strong>{record.name}</strong>
                  <span>{record.assignment.shift} · {record.assignment.state === 'reserved' ? 'Reserved' : 'Booked'}
                    {record.assignment.validUntil && ` · Until ${shortDateFormat.format(new Date(record.assignment.validUntil + 'T00:00:00Z'))}`}</span>
                </div>
                <div className="booking-occupant-actions">
                  {record.assignment.state !== 'reserved' &&
                    <a className="portal-secondary" href="#students" onClick={() => onFees(record._id)}>Payments</a>}
                  {record.assignment.state === 'reserved' && <button type="button" className="portal-primary" disabled={working}
                    onClick={() => save(() => request('owner/bookings/' + record._id + '/assign', {
                      ...record.assignment, state: 'booked', version: record.updatedAt,
                    }), 'Reservation confirmed.')}>Confirm booking</button>}
                  <button type="button" className="portal-secondary" disabled={working}
                    onClick={() => save(() => request('owner/bookings/' + record._id + '/vacate', {
                      version: record.updatedAt,
                    }), 'Seat released.')}>{record.assignment.state === 'reserved' ? 'Cancel reservation' : 'Vacate seat'}</button>
                </div>
              </li>
            ))}
          </ul> : data.students.length ? <form className="portal-form portal-admin-form" onSubmit={assign}>
            <SeatDropdown name="student" label="Student" value={studentId} below searchable
              placeholder="Select student"
              choices={data.students.map((record) => ({
                value: record._id,
                label: record.name,
                description: record.assignment?.seat ? `Seat ${record.assignment.seat}` : record.email,
              }))}
              onChange={setStudentId} />
            {selectedSeat.type !== 'floating' && <MembershipDatePicker key={studentId} label="Valid until" name="validUntil" min={date}
              today={data?.today} defaultValue={student?.assignment?.validUntil >= date ? student.assignment.validUntil : date} required />}
            {selectedSeat.type === 'floating' && <p className="portal-muted">Floating seats are booked for the selected date only.</p>}
            <label>Membership fee (₹)<input key={JSON.stringify([studentId, activeBranch, shift, defaultFee])} name="feeAmount" type="number" inputMode="decimal"
              min="0.01" max="9999999.99" step="0.01"
              defaultValue={((student?.assignment?.feePaise ?? defaultFee ?? 0) / 100).toFixed(2).replace(/^0\.00$/, '')} required /></label>
            <button className="portal-primary" value="booked" disabled={working || !student}>
              {student?.assignment && student.assignment.state !== 'vacated' ? 'Move seat' : 'Book this seat'} <span aria-hidden="true">→</span>
            </button>
            {(!student?.assignment || student.assignment.state === 'reserved') &&
              <button className="portal-secondary" value="reserved" disabled={working || !student}>Reserve seat</button>}
          </form> : <p className="portal-muted">A student must register before you can book this seat.</p>}
        </section> : <div className="booking-seat-details booking-seat-prompt">
          <h3>Seat details</h3>
          <p>Select a seat to view its availability and manage bookings.</p>
        </div>}
        </div>
      </>}
      <dialog ref={setupDialog} className="portal-card student-action-dialog" aria-labelledby="seat-setup-title"
        onClose={() => setSetup(null)} onCancel={(event) => { if (working) event.preventDefault(); }}>
        <header className="dialog-heading">
          <h2 id="seat-setup-title">{setup?.moving ? `Move seat ${setup.moving.seat}` : 'Add seats'}</h2>
          <DialogClose disabled={working} onClick={() => { setFailure(''); setupDialog.current.close(); }} />
        </header>
        <p className="portal-muted">{setup?.moving
          ? `${setup.moving.branch} · ${setup.moving.floor}`
          : 'Choose where the seats go on the map, then set their labels.'}</p>
        {failure && setup && <p className="portal-alert" role="alert">{failure}</p>}
        {setup && <form className="portal-form portal-admin-form booking-seat-setup" onSubmit={saveSeatSetup}>
          {!setup.moving && <>
            <label>Branch<input name="branch" list="seat-branch-options" value={setup.branch} maxLength={80} required
              onChange={(event) => setSetup((current) => ({ ...current, branch: event.target.value, row: null, labelPrefix: null, firstNumber: null }))} /></label>
            <datalist id="seat-branch-options">{branches.map((name) => <option key={name} value={name} />)}</datalist>
            <label>Floor<input name="floor" list="seat-floor-options" value={setup.floor} maxLength={80} required
              onChange={(event) => setSetup((current) => ({ ...current, floor: event.target.value, row: null, labelPrefix: null, firstNumber: null }))} /></label>
            <datalist id="seat-floor-options">{floors.map((name) => <option key={name} value={name} />)}</datalist>
          </>}
          <label>Map row
            <select name="row" value={setupRow} disabled={working}
              onChange={(event) => setSetup((current) => ({ ...current, row: event.target.value }))}>
              {rowChoices.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>{setup.moving ? 'Map column' : 'Starting map column'}<input name="column" type="number" min="1" max="24"
            step="1" value={setup.column} required onChange={(event) => setSetup((current) => ({ ...current, column: event.target.value }))} /></label>
          {!setup.moving && <>
            <label>Number of seats<input name="count" type="number" min="1" max={availableRows * Math.min(setupRowWidth, availableColumns)}
              step="1" value={setup.count} required onChange={(event) => setSetup((current) => ({ ...current, count: event.target.value }))} /></label>
            {setupCount > 1 && <label>Seats per row<input name="seatsPerRow" type="number" min="1" max={availableColumns}
              step="1" value={setup.seatsPerRow} required
              onChange={(event) => setSetup((current) => ({ ...current, seatsPerRow: event.target.value }))} /></label>}
            <SeatDropdown label="Seat type" name="type" value={setup.type} choices={seatTypes}
              onChange={(type) => setSetup((current) => ({ ...current, type }))} />
            {Number(setup.count) === 1 && <label>Custom seat label (optional)<input name="seat" value={setup.label} maxLength={80}
              onChange={(event) => setSetup((current) => ({ ...current, label: event.target.value }))} /></label>}
            {!(Number(setup.count) === 1 && setup.label.trim()) && <>
              <label>Seat label prefix<input name="labelPrefix" value={labelPrefix} pattern="[A-Za-z]" maxLength={1} required
                onChange={(event) => setSetup((current) => ({ ...current, labelPrefix: event.target.value.toUpperCase(), firstNumber: null }))} /></label>
              <label>First seat number<input name="firstNumber" type="number" min="1" max={1000 - Number(setup.count || 1)}
                step="1" value={firstNumber} required onChange={(event) => setSetup((current) => ({ ...current, firstNumber: event.target.value }))} /></label>
            </>}
            {setupCount > 0 && Number(firstNumber) > 0 && labelPrefix &&
              <p className="booking-seat-preview" aria-live="polite">
                <strong>Labels</strong> {setupCount === 1 && setup.label.trim() ? setup.label.trim() : `${labelPrefix}-${firstNumber}`}
                {setupCount > 1 && ` to ${labelPrefix}-${Number(firstNumber) + setupCount - 1}`}
                {setupRows > 1 && ` across ${setupRows} rows`}
              </p>}
          </>}
          <div className="booking-seat-setup-actions">
            <button className="portal-primary" disabled={working}>
              {working ? 'Saving…' : setup.moving ? 'Save position' : Number(setup.count) === 1 ? 'Create seat' : 'Create seats'}
            </button>
          </div>
        </form>}
      </dialog>
      <dialog ref={deleteDialog} className="portal-card student-action-dialog" aria-labelledby="seat-deletion-title"
        onClose={() => setDeletion(null)}
        onCancel={(event) => { if (working) event.preventDefault(); else setFailure(''); }}>
        <header className="dialog-heading">
          <h2 id="seat-deletion-title">Delete seats</h2>
          <DialogClose disabled={working} onClick={() => { setFailure(''); deleteDialog.current.close(); }} />
        </header>
        <p className="portal-muted">{activeBranch} · {floor}</p>
        {failure && deletion && <p className="portal-alert" role="alert">{failure}</p>}
        {deletion && <form className="booking-seat-deletion" onSubmit={deleteSeats}>
          {deleteBatch.length > 1 && <button className="portal-secondary" type="button" disabled={working}
            onClick={() => setDeletion((current) => ({ ...current, ids: new Set(deleteBatch.map(({ _id }) => _id)) }))}>
            Select batch ({deleteBatch.length})
          </button>}
          <fieldset className="booking-deletion-options" disabled={working}>
            <legend>Select seats to delete</legend>
            {removableSeats.map(({ _id, seat, key }) => <label key={_id}>
              <input type="checkbox" checked={deletion.ids.has(_id)} onChange={(event) => {
                const { checked } = event.target;
                setDeletion((current) => {
                  const ids = new Set(current.ids);
                  if (checked) ids.add(_id);
                  else ids.delete(_id);
                  return { ...current, ids };
                });
              }} />
              <span>{seat}{occupancy.has(key) && <small>Booked or reserved</small>}</span>
            </label>)}
          </fieldset>
          <div className="booking-seat-setup-actions">
            <button className="portal-secondary" type="button" disabled={working}
              onClick={() => { setFailure(''); deleteDialog.current.close(); }}>Cancel</button>
            <button className="portal-secondary booking-delete-seat" disabled={working || !deletion.ids.size}>
              <ActionIcon name="delete" />{working ? 'Deleting…' : deletion.ids.size === 1 ? 'Delete 1 seat' : `Delete ${deletion.ids.size} seats`}
            </button>
          </div>
        </form>}
      </dialog>
    </section>
  );
}
