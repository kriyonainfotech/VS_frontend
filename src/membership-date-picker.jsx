import { useId, useRef, useState } from 'react';
import { pickerPopover, usePickerInput, usePickerPopup } from './picker-controls.js';

const monthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' });
const dayLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' });
const displayDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const isoDate = (date) => date.toISOString().slice(0, 10);
const monthDate = (month, day = 1) => new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), day));
const shiftMonth = (month, offset) => new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + offset, 1));

const currentDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function MembershipDatePicker({ label, name, value, defaultValue, min, max, today = currentDay(), onChange,
  buttonRef, allowClear = true, required = false, disabled = false }) {
  const localTrigger = useRef(null);
  const trigger = buttonRef ?? localTrigger;
  const panel = useRef(null);
  const [month, setMonth] = useState(null);
  const id = useId();
  const open = month !== null;
  const { input, error, selected, choose, invalid } = usePickerInput({ value, defaultValue, onChange }, trigger);
  usePickerPopup(open, trigger, panel);

  function close() {
    setMonth(null);
    trigger.current.focus();
  }

  function selectDate(date) {
    choose(date);
    close();
  }

  const days = open ? Array.from({ length: 42 }, (_, index) =>
    monthDate(month, index + 1 - month.getUTCDay())) : [];
  const previous = open ? shiftMonth(month, -1) : null;
  const canGoBack = open && (!min || isoDate(monthDate(month, 0)) >= min);
  const canGoForward = open && (!max || isoDate(shiftMonth(month, 1)) <= max);
  const year = month?.getUTCFullYear();
  const todayYear = Number(today.slice(0, 4));
  const fromYear = min ? Number(min.slice(0, 4)) : Math.min(todayYear - 100, year ?? todayYear);
  const toYear = max ? Number(max.slice(0, 4)) : Math.max(todayYear + 100, year ?? todayYear);

  function changeYear(nextYear) {
    const date = isoDate(new Date(Date.UTC(nextYear, month.getUTCMonth(), 1)));
    const initial = min && date.slice(0, 7) < min.slice(0, 7) ? min : max && date > max ? max : date;
    setMonth(new Date(initial.slice(0, 7) + '-01T00:00:00Z'));
  }

  return <div className="seat-dropdown-field picker-field membership-date-field"
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setMonth(null); }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }}>
    <span id={id + '-label'}>{label}</span>
    <input ref={input} className="picker-form-value" type="date" name={name} min={min} max={max}
      value={selected} required={required} disabled={disabled} tabIndex={-1} aria-hidden="true" onChange={() => {}} onInvalid={invalid} />
    <button ref={trigger} type="button" className="seat-dropdown-trigger membership-date-trigger" aria-expanded={open}
      disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={error ? id + '-error' : undefined}
      aria-controls={open ? id : undefined} aria-labelledby={id + '-label ' + id + '-value'}
      onClick={() => {
        if (open) return close();
        const date = selected || today;
        const initial = min && date < min ? min : max && date > max ? max : date;
        setMonth(new Date(initial.slice(0, 7) + '-01T00:00:00Z'));
      }}>
      <span id={id + '-value'}>{selected ? displayDate.format(new Date(selected + 'T00:00:00Z')) : 'Select date'}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="4" y="6" width="16" height="14" rx="2" /><path d="M8 4v4m8-4v4M4 10h16" />
      </svg>
    </button>
    {error && <small className="picker-error" id={id + '-error'}>{error}</small>}
    {open && <div className="membership-calendar picker-popup" ref={panel} id={id} popover={pickerPopover} role="group" aria-labelledby={id + '-label'}>
      <div className="membership-calendar-header">
        <button type="button" disabled={!canGoBack} onClick={() => setMonth(previous)} aria-label="Previous month">‹</button>
        <strong aria-live="polite">{monthLabel.format(month)}</strong>
        <select className="calendar-year" aria-label="Calendar year" value={year} onChange={(event) => changeYear(Number(event.target.value))}>
          {Array.from({ length: Math.max(0, toYear - fromYear + 1) }, (_, index) => fromYear + index)
            .map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        <button type="button" disabled={!canGoForward} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">›</button>
      </div>
      <div className="membership-calendar-grid">
        {weekdays.map((day) => <span key={day}>{day}</span>)}
        {days.map((day) => {
          const date = isoDate(day);
          return <button key={date} type="button" aria-label={dayLabel.format(day)} aria-pressed={date === selected}
            aria-current={date === today ? 'date' : undefined}
            data-other-month={day.getUTCMonth() !== month.getUTCMonth()} disabled={(min && date < min) || (max && date > max)}
            onClick={() => selectDate(date)}>{day.getUTCDate()}</button>;
        })}
      </div>
      <div className="membership-calendar-footer">
        {allowClear && !required && <button type="button" disabled={!selected} onClick={() => selectDate('')}>Clear</button>}
        <button type="button" disabled={(min && today < min) || (max && today > max)} onClick={() => selectDate(today)}>Today</button>
      </div>
    </div>}
  </div>;
}
