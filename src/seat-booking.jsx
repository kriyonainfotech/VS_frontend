import { useEffect, useId, useRef, useState } from 'react';
import { DialogClose } from './dialog-close.jsx';
import { ActionIcon } from './action-icon.jsx';
import { MembershipDatePicker } from './membership-date-picker.jsx';
import { PhoneField } from './phone-field.jsx';
import { indianMobileMessage, normalizeIndianMobile } from './shared/indian-phone.mjs';
import { bookingsOverlap, dayMs, fullDayShift as fullDay } from './shared/booking-times.mjs';
import { defaultSeatFloor, mapRowCode, mapRowNumber, maxMapRow, seatKey, seatMapPosition } from './shared/seat-identity.mjs';
import { formatShiftRange, shiftColorKey, shiftDisplayName, sortShifts } from './shift-colors.js';

const allShifts = 'all';
const statusLabel = { free: 'Free', booked: 'Booked', ending: 'Ending soon', reserved: 'Reserved' };
const sameText = (left, right) => left.toLowerCase() === right.toLowerCase();
const weekdayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' });
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' });
const shortDateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const numberedSeatLabel = /^([a-z])-?([1-9]\d{0,2})$/i;
const shiftLabels = {
  [fullDay]: 'Full Day Shift',
  Morning: 'Morning Shift',
  Afternoon: 'Afternoon Shift',
  Evening: 'Evening Shift',
  Night: 'Night Shift',
};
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
    const rowNumber = position && mapRowNumber(position.row);
    const positionKey = rowNumber ? `${rowNumber}:${position.column}` : '';
    if (!positionKey || positions.has(positionKey)) {
      other.push(seat);
      continue;
    }
    positions.set(positionKey, { ...seat, ...position, rowNumber });
  }
  const columns = Math.max(1, ...Array.from(positions.values(), ({ column }) => column));
  const grouped = new Map();
  for (const seat of positions.values()) {
    if (!grouped.has(seat.rowNumber)) grouped.set(seat.rowNumber, []);
    grouped.get(seat.rowNumber).push(seat);
  }
  const rows = Array.from(grouped.entries())
    .sort(([first], [second]) => first - second)
    .map(([, entries]) => entries.sort((a, b) => a.column - b.column));
  return { rows, columns, other };
}

function seatSections(seats) {
  const groups = new Map();
  const other = [];
  for (const seat of seats) {
    const match = numberedSeatLabel.exec(seat.seat);
    if (!match) {
      other.push(seat);
      continue;
    }
    const prefix = match[1].toUpperCase();
    if (!groups.has(prefix)) groups.set(prefix, []);
    groups.get(prefix).push({ seat, number: Number(match[2]) });
  }
  const sections = Array.from(groups.entries())
    .sort(([first], [second]) => first.localeCompare(second, undefined, { numeric: true, sensitivity: 'base' }))
    .map(([prefix, entries]) => {
      const seatList = entries
        .sort((first, second) => first.number - second.number)
        .map(({ seat }) => seat);
      const { rows: groupedRows, columns: groupedColumns, other: unpositioned } = seatRows(seatList);
      return {
        id: prefix,
        label: `Section ${prefix}`,
        seats: seatList,
        rows: groupedRows,
        columns: Math.max(1, groupedColumns),
        other: unpositioned,
      };
    });
  if (other.length) {
    const sorted = [...other].sort((first, second) =>
      (first.seat ?? '').localeCompare(second.seat ?? '', undefined, { numeric: true, sensitivity: 'base' }));
    const { rows: groupedRows, columns: groupedColumns, other: unpositioned } = seatRows(sorted);
    sections.push({
      id: 'other',
      label: 'Other seats',
      seats: sorted,
      rows: groupedRows,
      columns: Math.max(1, groupedColumns),
      other: unpositioned,
    });
  }
  return sections;
}

function seatStatus(occupants, day) {
  if (!occupants.length) return 'free';
  const bookings = occupants.filter(({ assignment }) => assignment.state !== 'reserved');
  if (!bookings.length) return 'reserved';
  return bookings.some(({ assignment }) => Date.parse(assignment.validUntil) - Date.parse(day) <= 3 * dayMs)
    ? 'ending' : 'booked';
}

function seatShiftColor(occupants) {
  if (!occupants.length) return 'free';
  const distinctShifts = [...new Set(occupants.map(({ assignment }) => assignment.shift))];
  return distinctShifts.length > 1 ? 'multiple' : shiftColorKey(distinctShifts[0]);
}

function seatTimingHint(seatOccupants, fallbackTiming) {
  if (!seatOccupants.length) return 'Available';
  return seatOccupants.map(({ name, assignment, bookingTiming }) => {
    const timing = bookingTiming ?? fallbackTiming(assignment.shift);
    const range = formatShiftRange(timing, fullDay, assignment.shift);
    return `${assignment.shift}${range ? ` (${range})` : ''} — ${name}`;
  }).join(', ');
}

export function SeatDropdown({ label, name, value, choices, onChange, below = false, disabled = false,
  placeholder, searchable = false, searchPlaceholder = 'Find seat', emptyMessage = 'No matching seats',
  noMatchesMessage = 'No matching seats' }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const trigger = useRef(null);
  const selectedOption = choices.find((option) => option.value === value);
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
    <span id={id + '-label'}>{label}</span>
    <input type="hidden" name={name} value={value} disabled={disabled} />
    <div className="seat-dropdown" data-open={open}>
      <button ref={trigger} className="seat-dropdown-trigger" type="button" aria-expanded={open}
        aria-controls={open ? id + '-options' : undefined}
        aria-labelledby={id + '-label ' + id + '-value'}
        disabled={disabled} onClick={() => { setQuery(''); setOpen((current) => !current); }}>
        <span id={id + '-value'}>
          {selectedOption
            ? selectedOption.color
              ? <span className="shift-pill shift-pill--trigger" data-shift-color={selectedOption.color}>
                  {selectedOption.label}
                  {selectedOption.pillNote && <span className="shift-pill-note"> ({selectedOption.pillNote})</span>}
                </span>
              : selectedOption.label
            : placeholder ?? 'Select ' + label.toLowerCase()}
        </span>
      </button>
      {open && !disabled && <div className={`seat-dropdown-options${below ? ' seat-dropdown-options--below' : ''}${searchable ? ' seat-dropdown-options--compact' : ''}`}
        id={id + '-options'} role="group" aria-labelledby={id + '-label'}>
        {searchable && <div className="seat-dropdown-search">
          <input type="search" aria-label={`Search ${label.toLowerCase()} options`} placeholder={searchPlaceholder}
            value={query} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
        </div>}
        {visibleChoices.length === 0 && <small className="seat-dropdown-empty">{choices.length ? noMatchesMessage : emptyMessage}</small>}
        {visibleChoices.map((option) => <button key={option.value} type="button" aria-pressed={option.value === value}
          onClick={() => { onChange(option.value); close(); }}>
          <strong className={option.color ? 'seat-dropdown-option-label' : undefined}>
            {option.color && <span className="shift-dot" data-shift-color={option.color} aria-hidden="true" />}
            {option.label}
          </strong>
          {option.description && <small>{option.description}</small>}
        </button>)}
      </div>}
    </div>
  </div>;
}

const seatTypes = [
  { value: 'fixed', label: 'Fixed', description: 'Assigned for a membership period' },
  { value: 'floating', label: 'Floating', description: 'Booked for a single date' },
];

export function SeatBooking({ request, onStudentChange, onSeatsChange, hidden, onStudentSelect, branch, onBranchChange,
  registeredBranches = [], shiftDefaults = [], QrLink, canSeatQr = false,
  registrationSettings, RegistrationFormBody, collectRegistrationPayload }) {
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ floorBranch: '', floor: '', date: '', shift: allShifts });
  const [selected, setSelected] = useState('');
  const [assigningShift, setAssigningShift] = useState('');
  const [addingStudent, setAddingStudent] = useState(false);
  const [lockedStudentId, setLockedStudentId] = useState('');
  const [seatQr, setSeatQr] = useState(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [setup, setSetup] = useState(null);
  const setupDialog = useRef(null);
  const deleteDialog = useRef(null);
  const seatDialog = useRef(null);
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
  const setupBranchSeats = setup ? (data?.seats ?? []).filter((seat) => sameText(seat.branch, setup.branch.trim())) : [];
  const setupFloor = setup?.floor?.trim() || setupBranchSeats[0]?.floor || defaultSeatFloor;
  const setupSeats = setup ? setupBranchSeats.filter((seat) => sameText(seat.floor, setupFloor)) : [];
  const setupLayout = seatRows(setupSeats);
  const usedRowNumbers = setupLayout.rows.map(([seat]) => seat.rowNumber);
  const nextRow = (usedRowNumbers.at(-1) ?? 0) + 1;
  const defaultRow = nextRow <= maxMapRow ? nextRow : 1;
  const setupRowValue = setup?.row ?? String(defaultRow);
  const setupRowNumber = mapRowNumber(setupRowValue);
  const availableRows = Math.max(1, maxMapRow - (setupRowNumber ?? defaultRow) + 1);
  const rowSuggestions = [...new Set([
    ...Array.from({ length: 26 }, (_, index) => index + 1),
    ...usedRowNumbers,
    defaultRow,
  ])].filter((number) => number >= 1 && number <= maxMapRow).sort((first, second) => first - second);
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
  const unassignedStudents = (data?.students ?? []).filter(({ assignment, intakeBranch }) => {
    if (assignment && assignment.state !== 'vacated') return false;
    if (activeBranch && intakeBranch && !sameText(intakeBranch, activeBranch)) return false;
    return true;
  });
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
  const branchShifts = sortShifts((data?.shifts ?? []).filter((shift) =>
    !timings.size || timings.has(shift) || bookedShifts.has(shift)));
  const shift = filters.shift === allShifts || branchShifts.includes(filters.shift)
    ? filters.shift : allShifts;
  const activeAssignShift = shift === allShifts ? assigningShift : shift;
  const otherShifts = shift === allShifts ? branchShifts : branchShifts.filter((value) => value !== shift);
  const defaultFee = timings.get(activeAssignShift)?.feePaise;
  function occupantsFor(key, requestedShift) {
    if (requestedShift === allShifts) {
      return (occupancy.get(key) ?? []).filter(({ assignment }) =>
        assignment.validFrom <= date && assignment.validUntil >= date);
    }
    const requested = { shift: requestedShift, validFrom: date, validUntil: date };
    return (occupancy.get(key) ?? []).filter(({ assignment, bookingTiming }) =>
      bookingsOverlap(requested, timings.get(requestedShift), assignment, bookingTiming));
  }
  const occupants = selectedSeat ? occupantsFor(selectedSeat.key, activeAssignShift || allShifts) : [];
  const seats = currentSeats.map((seat) => {
    const seatOccupants = occupantsFor(seat.key, shift);
    return {
      ...seat,
      status: seatStatus(seatOccupants, date),
      shiftColor: seatShiftColor(seatOccupants),
      seatOccupants,
    };
  });
  const { rows, other } = seatRows(seats);
  const sections = seatSections(seats);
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
    setAssigningShift('');
    setAddingStudent(false);
    setLockedStudentId('');
    setQrOpen(false);
    setSeatQr(null);
    setStudentId('');
  }

  async function openSeatQr(seat) {
    if (!seat) return;
    setQrOpen(true);
    setAddingStudent(false);
    setFailure('');
    if (seatQr && seatQr.branch === seat.branch && seatQr.floor === seat.floor && seatQr.seat === seat.seat) return;
    setQrBusy(true);
    try {
      const result = await request('owner/seats/attendance-qr', {
        branch: seat.branch, floor: seat.floor, seat: seat.seat,
      });
      setSeatQr(result);
    } catch (error) {
      setFailure(error.message);
    } finally {
      setQrBusy(false);
    }
  }

  useEffect(() => {
    const dialog = seatDialog.current;
    if (!dialog) return;
    if (selectedSeat && !dialog.open) dialog.showModal();
    if (!selectedSeat && dialog.open) dialog.close();
  }, [selectedSeat]);

  function selectNextFree() {
    const index = freeSeats.findIndex(({ key }) => key === selected);
    selectSeat(freeSeats[(index + 1) % freeSeats.length].key);
  }

  function openSeatSetup() {
    setFailure('');
    setSetup({
      branch: activeBranch, floor, row: null, column: 1,
      type: 'fixed', count: 4, seatsPerRow: 4, label: '', labelPrefix: null, firstNumber: null,
    });
    setupDialog.current.showModal();
  }

  function changeFilter(field, value) {
    setSelected('');
    setAssigningShift('');
    setAddingStudent(false);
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
    if (values.seat?.trim()) delete values.count;
    const rowNumber = mapRowNumber(values.row);
    if (!rowNumber) {
      setFailure(`Choose a map row from 1–${maxMapRow}.`);
      return;
    }
    const count = values.count ? Number(values.count) : 1;
    const width = Math.min(count, Number(values.seatsPerRow || count));
    const endRow = rowNumber + Math.ceil(count / width) - 1;
    if (endRow > 26 && !(data.seatLayoutVersion >= 4)) {
      setFailure('Restart the backend to create seats beyond row 26.');
      return;
    }
    if (count > width && !(data.seatLayoutVersion >= 2)) {
      setFailure('Restart the backend to create seats across multiple rows.');
      return;
    }
    values.row = mapRowCode(rowNumber);
    const saved = await save(() => request('owner/seats', values), count > 1 ? `${count} seats added.` : 'Seat added.');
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
    const tooltip = seat.seatOccupants?.length
      ? `${seat.seat} · ${seatTimingHint(seat.seatOccupants, (value) => timings.get(value))}`
      : `${seat.seat} · ${statusLabel[seat.status]}`;
    const hasReserved = seat.seatOccupants?.some(({ assignment }) => assignment.state === 'reserved');
    const hasEnding = seat.status === 'ending';
    return <button key={seat.key} type="button"
      className={'booking-seat booking-seat--' + seat.status}
      data-shift-color={seat.shiftColor}
      data-has-reserved={hasReserved && seat.status !== 'reserved' ? 'true' : undefined}
      style={position} aria-pressed={selected === seat.key}
      aria-label={`Seat ${seat.seat}, ${seat.type}, ${tooltip}`}
      title={tooltip}
      onClick={() => selectSeat(seat.key)}>
      {seat.seat}
      {hasEnding && seat.shiftColor !== 'free' && <span className="booking-seat-flag" aria-hidden="true" title="Ending soon" />}
    </button>;
  }

  async function createStudentForSeat(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setWorking(true);
    setFailure('');
    setMessage('');
    try {
      const payload = collectRegistrationPayload && registrationSettings
        ? await collectRegistrationPayload(form, registrationSettings)
        : {
          name: String(form.get('name') ?? '').trim(),
          email: String(form.get('email') ?? '').trim(),
          phone: normalizeIndianMobile(String(form.get('phone') ?? '')),
        };
      const rawPhone = String(form.get('phone') ?? '');
      if (rawPhone.trim() && !normalizeIndianMobile(rawPhone)) {
        setFailure(indianMobileMessage);
        return;
      }
      const { created, skipped } = await request('owner/students/create', {
        ...(activeBranch && { branch: activeBranch }),
        enforceRegistration: Boolean(collectRegistrationPayload && registrationSettings),
        students: [payload],
      });
      if (!created?.length) {
        setFailure(skipped?.[0]?.reason || 'Could not add student.');
        return;
      }
      const newStudent = created[0];
      onStudentChange?.(newStudent);
      const refreshed = await request('owner/bookings');
      setData(refreshed);
      setStudentId(newStudent._id);
      setLockedStudentId(newStudent._id);
      setAddingStudent(false);
      formElement.reset();
      setMessage(`${newStudent.name} added. Select validity and book this seat.`);
    } catch (error) {
      setFailure(error.message);
    } finally {
      setWorking(false);
    }
  }

  function renderOccupants(records) {
    const mixed = records.some(({ assignment }) => assignment.state === 'reserved') &&
      records.some(({ assignment }) => assignment.state !== 'reserved');
    return <ul className="booking-shift-occupants">
      {records.map((record) => {
        const { assignment, name, _id, updatedAt } = record;
        const reserved = assignment.state === 'reserved';
        return <li key={_id}>
          <span className="booking-occupant-initial" aria-hidden="true">{Array.from(name?.trim() || '')[0]?.toUpperCase()}</span>
          <div className="booking-occupant-identity">
            <strong>{name}</strong>
            <span>
              {shift !== allShifts && assignment.shift !== shift && shiftDisplayName(assignment.shift) + ' · '}
              {mixed && (reserved ? 'Reserved · ' : 'Booked · ')}
              {assignment.validUntil && <time dateTime={assignment.validUntil}>
                Until {shortDateFormat.format(new Date(assignment.validUntil + 'T00:00:00Z'))}
              </time>}
            </span>
          </div>
          <div className="booking-occupant-actions">
            {reserved ? <>
              <button type="button" className="portal-primary" disabled={working}
                onClick={() => save(() => request('owner/bookings/' + _id + '/assign', {
                  ...assignment, state: 'booked', version: updatedAt,
                }), 'Reservation confirmed.')}>Confirm booking</button>
              <button type="button" className="portal-secondary" disabled={working}
                onClick={() => save(() => request('owner/bookings/' + _id + '/vacate', {
                  version: updatedAt,
                }), 'Seat released.')}>Cancel reservation</button>
            </> : onStudentSelect && <a className="portal-secondary" href="#students"
              onClick={() => { seatDialog.current.close(); onStudentSelect(_id); }}>
              Payments <ActionIcon name="arrow" />
            </a>}
          </div>
        </li>;
      })}
    </ul>;
  }

  function assign(event) {
    event.preventDefault();
    const { validFrom, validUntil, feeAmount } = Object.fromEntries(new FormData(event.currentTarget));
    const startDate = validFrom || date;
    const endDate = selectedSeat.type === 'floating' ? startDate : validUntil;
    if (endDate < startDate) {
      setFailure('End date cannot be before start date.');
      return;
    }
    save(() => request('owner/bookings/' + student._id + '/assign', {
      branch: selectedSeat.branch, floor: selectedSeat.floor, seat: selectedSeat.seat, shift: activeAssignShift,
      validFrom: startDate, validUntil: endDate, feeAmount,
      version: student.updatedAt, state: 'booked',
    }), 'Seat assignment saved.').then((saved) => {
      if (saved && shift === allShifts) {
        setAssigningShift('');
        setLockedStudentId('');
        setStudentId('');
      }
    });
  }

  return (
    <section className="portal-card" id="bookings" hidden={hidden}>
      <div className="portal-section-heading workspace-heading">
        <div>
          <h2>Pick a <em>seat</em></h2>
          {!!branchSeats.length && <p className="portal-muted">{activeBranch} · {shift === allShifts ? 'All shifts' : shiftLabels[shift] ?? shift}</p>}
        </div>
        {data && (activeBranch ? branchSeats.length > 0 : branches.length > 0) && (
          <div className="booking-map-actions">
            <button className="portal-primary booking-add-seat" type="button"
              onClick={() => openSeatSetup()} aria-haspopup="dialog">
              <ActionIcon name="add" />Add seat
            </button>
          </div>
        )}
      </div>
      {failure && !selectedSeat && !setup && !deletion && <p className="portal-alert" role="alert">{failure}</p>}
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
          return <li key={name}>
            <span className="booking-branch-icon"><ActionIcon name="branch" /></span>
            <div className="booking-branch-name">
              <strong>{name}</strong>
              <span>{inventory.length} {inventory.length === 1 ? 'seat' : 'seats'}</span>
            </div>
            <button type="button" className="portal-secondary" onClick={() => { selectSeat(''); onBranchChange(name); }}
              aria-label={`View seats for ${name}`}>View seats <ActionIcon name="arrow" /></button>
          </li>;
        })}
      </ul>}
      {!!branchSeats.length && <>
        <div className="portal-form portal-admin-form booking-filters">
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
          <div className="booking-shift-tabs">
            <label>
              <input type="radio" name="booking-shift" value={allShifts} checked={shift === allShifts}
                onChange={() => changeFilter('shift', allShifts)} />
              <span className="booking-shift-tab">All Shifts</span>
            </label>
            {branchShifts.map((value) => {
              const range = formatShiftRange(timings.get(value), fullDay, value);
              return <label key={value}>
                <input type="radio" name="booking-shift" value={value} checked={shift === value}
                  onChange={() => changeFilter('shift', value)} />
                <span className="booking-shift-tab">
                  <span className="shift-dot" data-shift-color={shiftColorKey(value)} aria-hidden="true" />
                  <span className="booking-shift-tab-label">
                    {shiftLabels[value] ?? value}
                    {range && <small>({range})</small>}
                  </span>
                </span>
              </label>;
            })}
            <span className="booking-shift-multi-key" aria-label="Multiple shifts booked indicator">
              <span className="shift-dot" data-shift-color="multiple" aria-hidden="true" />
              Multiple Shifts Booked
            </span>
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
            <div className="booking-seat-sections" role="group" aria-label="Seat map">
              {sections.map((section) => {
                const sectionFree = section.seats.filter(({ status }) => status === 'free').length;
                return <section key={section.id} className="booking-seat-section" aria-label={section.label}>
                  <header className="booking-seat-section-header">
                    <h4>{section.label}</h4>
                    <small>{sectionFree} of {section.seats.length} free</small>
                  </header>
                  <div className="booking-seat-section-body">
                    {section.rows.length > 0 && <div className="booking-seat-section-rows" style={{ '--section-columns': section.columns }}>
                      {section.rows.map((row) => <div key={row[0].row} className="booking-seat-section-row" role="group"
                        aria-label={`${section.label} row ${row[0].rowNumber}`}>
                        {row.map((seat) => renderSeat(seat, true))}
                      </div>)}
                    </div>}
                    {section.other.length > 0 && <div className="booking-seat-section-grid">
                      {section.other.map((seat) => renderSeat(seat, false))}
                    </div>}
                  </div>
                </section>;
              })}
            </div>
            <ul className="booking-legend" aria-label="Seat shift colors">
              <li><span className="booking-seat--free" aria-hidden="true" />Free</li>
              {branchShifts.map((value) => (
                <li key={value}><span className="shift-swatch" data-shift-color={shiftColorKey(value)} aria-hidden="true" />{shiftLabels[value] ?? value}</li>
              ))}
              <li><span className="shift-swatch" data-shift-color="multiple" aria-hidden="true" />Multiple shifts</li>
            </ul>
          </div>
        </div>
      </>}
      <dialog ref={seatDialog} className="booking-seat-popup" data-wide={addingStudent ? 'true' : undefined}
        aria-labelledby="booking-seat-popup-title"
        onClose={() => {
          setFailure('');
          setSelected('');
          setAssigningShift('');
          setAddingStudent(false);
          setLockedStudentId('');
          setQrOpen(false);
          setSeatQr(null);
          setStudentId('');
        }}
        onCancel={(event) => { if (working || qrBusy) event.preventDefault(); }}
        onClick={(event) => { if (event.target === event.currentTarget && !working && !qrBusy) seatDialog.current.close(); }}>
        {selectedSeat && <div className="booking-seat-popup-card">
          <header className="booking-seat-popup-header">
            <h3 id="booking-seat-popup-title">
              {qrOpen ? `Seat ${selectedSeat.seat} · Attendance QR`
                : addingStudent ? `Add student · Seat ${selectedSeat.seat}`
                  : `Seat No: ${selectedSeat.seat}`}
            </h3>
            <div className="booking-seat-popup-meta">
              <DialogClose label="Close seat popup" disabled={working || qrBusy} onClick={() => seatDialog.current.close()} />
            </div>
          </header>
          <div className="booking-seat-popup-body">
            {failure && !setup && !deletion && <p className="portal-alert" role="alert">{failure}</p>}
            {qrOpen ? (
              <div className="booking-seat-qr-view">
                <div className="booking-assign-shift-banner">
                  <button type="button" className="portal-secondary" disabled={qrBusy}
                    onClick={() => { setQrOpen(false); setFailure(''); }}>← Back to seat</button>
                  <span className="portal-muted">{selectedSeat.branch} · {selectedSeat.seat}</span>
                </div>
                {qrBusy && <p className="portal-muted" role="status">Generating seat QR…</p>}
                {!qrBusy && seatQr && (
                  <>
                    <QrLink url={seatQr.url} label={`Attendance QR for seat ${seatQr.seat}`}
                      downloadName={`vision-space-seat-${seatQr.seat.replace(/[^a-z0-9_-]/gi, '-')}-qr.gif`} />
                    <p className="portal-muted booking-seat-qr-note">
                      Print and stick this QR on seat <strong>{seatQr.seat}</strong>. When the assigned student scans it during their shift, the attendance mark popup opens automatically.
                    </p>
                  </>
                )}
              </div>
            ) : <>
            {shift === allShifts && !assigningShift && (
              <ul className="booking-shift-breakdown" aria-label="Availability by shift">
                {branchShifts.map((value) => {
                  const overlapping = occupantsFor(selectedSeat.key, value);
                  const directOccupants = overlapping.filter(({ assignment }) => assignment.shift === value);
                  const blockedBy = !directOccupants.length ? overlapping : [];
                  const isReservedOnly = directOccupants.length > 0 && directOccupants.every(({ assignment }) => assignment.state === 'reserved');
                  const range = formatShiftRange(timings.get(value), fullDay, value);
                  const statusKey = directOccupants.length ? (isReservedOnly ? 'reserved' : 'booked')
                    : blockedBy.length ? 'unavailable' : 'free';
                  const statusText = statusKey === 'free' ? 'Available'
                    : statusKey === 'unavailable' ? 'Unavailable'
                      : statusKey === 'reserved' ? 'Reserved' : 'Booked';
                  return <li key={value} className="booking-shift-row" data-status={statusKey}>
                    <div className="booking-shift-row-top">
                      <div className="booking-shift-heading" data-shift-color={shiftColorKey(value)}>
                        <span className="booking-shift-icon"><ShiftIcon shift={value} /></span>
                        <strong>{shiftDisplayName(value)}</strong>
                        {range && <span className="booking-shift-hours">{range}</span>}
                      </div>
                      <div className="booking-shift-controls">
                        <span className="booking-shift-row-status" data-status={statusKey}>{statusText}</span>
                        {statusKey === 'free' && <button type="button" className="booking-shift-add-btn" disabled={working}
                          onClick={() => { setAssigningShift(value); setStudentId(''); }}>
                          <ActionIcon name="add" />Add student
                        </button>}
                      </div>
                    </div>
                    {directOccupants.length > 0 ? renderOccupants(directOccupants) : blockedBy.length > 0 ? (
                      <p className="booking-shift-row-unavailable">
                        Blocked by {blockedBy.map(({ assignment }) => shiftDisplayName(assignment.shift)).filter((label, index, all) => all.indexOf(label) === index).join(', ')}
                      </p>
                    ) : null}
                  </li>;
                })}
              </ul>
            )}
            {(shift !== allShifts || assigningShift) && <>
              {shift === allShifts && assigningShift && (
                <div className="booking-assign-shift-banner">
                  <button type="button" className="portal-secondary" disabled={working}
                    onClick={() => {
                      if (addingStudent) { setAddingStudent(false); setFailure(''); }
                      else { setAssigningShift(''); setLockedStudentId(''); setStudentId(''); }
                    }}>{addingStudent ? '← Back' : '← All shifts'}</button>
                  <span className="shift-pill" data-shift-color={shiftColorKey(assigningShift)}>
                    {shiftDisplayName(assigningShift)}
                  </span>
                </div>
              )}
              {shift !== allShifts && (
                <div className="booking-assign-shift-banner">
                  {addingStudent ? (
                    <button type="button" className="portal-secondary" disabled={working}
                      onClick={() => { setAddingStudent(false); setFailure(''); }}>← Back</button>
                  ) : (
                    <span className="shift-pill" data-shift-color={shiftColorKey(shift)}>
                      {shiftDisplayName(shift)}
                    </span>
                  )}
                  <span className="booking-shift-row-status" data-status={!occupants.length ? 'free' : occupants.every(({ assignment }) => assignment.state === 'reserved') ? 'reserved' : 'booked'}>
                    {addingStudent ? shiftDisplayName(shift) : !occupants.length ? 'Available' : occupants.every(({ assignment }) => assignment.state === 'reserved') ? 'Reserved' : 'Booked'}
                  </span>
                </div>
              )}
              {addingStudent ? (
                <form className="portal-form" onSubmit={createStudentForSeat}>
                  {RegistrationFormBody && registrationSettings ? (
                    <RegistrationFormBody settings={registrationSettings} branches={registeredBranches} defaultBranch={activeBranch} optionalUploads />
                  ) : (
                    <>
                      <label>Full name<input name="name" maxLength={80} required autoFocus /></label>
                      <label>Google email<input name="email" type="email" maxLength={254} required /></label>
                      <PhoneField label="Mobile number (optional)" name="phone" />
                    </>
                  )}
                  <div className="booking-seat-popup-actions">
                    <button type="button" className="portal-secondary" disabled={working}
                      onClick={() => { setAddingStudent(false); setFailure(''); }}>Cancel</button>
                    <button className="portal-primary" disabled={working}>
                      {working ? 'Saving…' : 'Save student'}
                    </button>
                  </div>
                </form>
              ) : occupants.length > 0 ? renderOccupants(occupants) : !unassignedStudents.length ? (
                <div className="booking-seat-empty-students">
                  <p className="portal-muted">
                    {!data.students.length
                      ? 'No students registered yet.'
                      : `No unassigned students available for ${activeBranch || 'this branch admin'}.`}
                  </p>
                  <button type="button" className="booking-shift-add-btn" disabled={working}
                    onClick={() => { setFailure(''); setAddingStudent(true); }}>
                    + Add new student
                  </button>
                </div>
              ) : (
                <form className="portal-form portal-admin-form booking-seat-popup-form" onSubmit={assign}>
                  <div className="booking-student-picker-row booking-seat-popup-span" data-has-action={!student && !lockedStudentId ? 'true' : undefined}>
                    {lockedStudentId && student ? (
                      <div className="booking-locked-student">
                        <span className="booking-locked-student-label">Student</span>
                        <div className="booking-locked-student-card">
                          <strong>{student.name}</strong>
                          {(student.email || student.phone) && <small>{student.email || student.phone}</small>}
                        </div>
                        <input type="hidden" name="student" value={student._id} />
                      </div>
                    ) : (
                      <>
                        <SeatDropdown name="student" label="Student" value={studentId} below searchable
                          placeholder="Select student"
                          searchPlaceholder="Search student"
                          emptyMessage="No unassigned students available"
                          noMatchesMessage="No matching students"
                          choices={unassignedStudents.map((record) => ({
                            value: record._id,
                            label: record.name,
                            description: record.email || record.phone || 'Available',
                          }))}
                          onChange={setStudentId} />
                        {!student && (
                          <button type="button" className="portal-secondary booking-new-student-btn" disabled={working}
                            onClick={() => { setFailure(''); setAddingStudent(true); }}>
                            <ActionIcon name="add" />New student
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {selectedSeat.type !== 'floating' ? (
                    <div className="booking-seat-date-row booking-seat-popup-span">
                      <MembershipDatePicker key={`from-${studentId}-${date}`} label="From date" name="validFrom"
                        today={data?.today} defaultValue={date} required />
                      <MembershipDatePicker key={`until-${studentId}-${date}`} label="To date" name="validUntil"
                        today={data?.today} required />
                    </div>
                  ) : (
                    <>
                      <MembershipDatePicker key={`float-${studentId}-${date}`} label="Date" name="validFrom"
                        today={data?.today} defaultValue={date} required />
                      <p className="portal-muted booking-seat-popup-span">Floating seats are booked for a single date only.</p>
                    </>
                  )}
                  <label className="booking-seat-popup-span">Fee (₹)<input key={JSON.stringify([studentId, activeBranch, activeAssignShift])} name="feeAmount" type="number" inputMode="decimal"
                    min="0.01" max="9999999.99" step="0.01" placeholder="Enter fee amount"
                    defaultValue="" required /></label>
                  <div className="booking-seat-popup-actions">
                    <button className="portal-primary" disabled={working || !student}>
                      Book this seat <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </form>
              )}
            </>}
            </>}
          </div>
        </div>}
      </dialog>
      <dialog ref={setupDialog} className="portal-card student-action-dialog" aria-labelledby="seat-setup-title"
        onClose={() => setSetup(null)} onCancel={(event) => { if (working) event.preventDefault(); }}>
        <header className="dialog-heading">
          <h2 id="seat-setup-title">Add seats</h2>
          <DialogClose disabled={working} onClick={() => { setFailure(''); setupDialog.current.close(); }} />
        </header>
        <p className="portal-muted">Choose where the seats go on the map, then set their labels.</p>
        {failure && setup && <p className="portal-alert" role="alert">{failure}</p>}
        {setup && <form className="portal-form portal-admin-form booking-seat-setup" onSubmit={saveSeatSetup}>
          <label>Branch Admin<input name="branch" list="seat-branch-options" value={setup.branch} maxLength={80} required
            onChange={(event) => setSetup((current) => ({ ...current, branch: event.target.value, floor: '', row: null, labelPrefix: null, firstNumber: null }))} /></label>
          <datalist id="seat-branch-options">{branches.map((name) => <option key={name} value={name} />)}</datalist>
          <input type="hidden" name="floor" value={setupFloor} />
          <label>Map row
            <input name="row" type="number" list="seat-row-options" min="1" max={maxMapRow} step="1"
              value={setupRowValue} required disabled={working}
              onChange={(event) => setSetup((current) => ({ ...current, row: event.target.value }))} />
          </label>
          <datalist id="seat-row-options">{rowSuggestions.map((number) => <option key={number} value={number} />)}</datalist>
          <label>Starting map column<input name="column" type="number" min="1" max="24"
            step="1" value={setup.column} required onChange={(event) => setSetup((current) => ({ ...current, column: event.target.value }))} /></label>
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
          <div className="booking-seat-setup-actions">
            <button className="portal-primary" disabled={working}>
              {working ? 'Saving…' : Number(setup.count) === 1 ? 'Create seat' : 'Create seats'}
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
        <p className="portal-muted">{activeBranch}</p>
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
