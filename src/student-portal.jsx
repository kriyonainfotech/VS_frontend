import { staffSections } from './shared/staff-permissions.mjs';
import { bookingsOverlap } from './shared/booking-times.mjs';
import { indianMobileMessage, indianPhoneMessage, normalizeIndianMobile, normalizeIndianPhone } from './shared/indian-phone.mjs';
import { defaultSeatFloor, seatKey } from './shared/seat-identity.mjs';
import { StaffRecords } from './staff-records.jsx';
import { StudentHistory } from './student-history.jsx';
import { BranchDirectory } from './branch-directory.jsx';
import { BranchFilter } from './branch-filter.jsx';
import { PhoneField } from './phone-field.jsx';
import { EnquiryInbox, PublicLibrarySettings } from './owner-public-library.jsx';
import { FinanceWorkspace } from './finance.jsx';
import { MasterDatabase } from './master-database.jsx';
import { ManualReminder, ReceiptShare, WhatsAppSettings, receiptMeta, whatsappLink } from './whatsapp.jsx';
import { createPaymentQrPdf, createReceiptPdf } from './receipt-pdf.js';
import { parseStudentImport } from './student-import.js';
import { Fragment, useEffect, useId, useState, useRef } from 'react';
import logo from './vision-space-logo.png';
import registrationHall from './reading-hall-editorial.webp';
import { DialogClose } from './dialog-close.jsx';
import { ActionIcon } from './action-icon.jsx';
import { SeatBooking, SeatDropdown } from './seat-booking.jsx';
import { formatShiftRange, shiftColorKey, shiftDisplayName, sortShifts } from './shift-colors.js';
import { MembershipDatePicker } from './membership-date-picker.jsx';
import { pickerPopover, usePickerInput, usePickerPopup } from './picker-controls.js';
import { OwnerPaymentRequests, StudentPaymentRequests } from './payment-requests.jsx';
import './student-portal.css';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const dateLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const timeLabel = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const weekdayLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' });
const dayMs = 86_400_000;
const defaultRenewalMonths = [1, 3, 6];
const formatDate = (day) => dateLabel.format(new Date(day + 'T00:00:00Z'));
const amountLabel = (amount) => currency.format(amount / 100);
const rupeeInput = (paise) => paise == null ? '' : (paise / 100).toFixed(2);
const shiftClock = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'UTC', hour12: true });
const fullDayShift = 'Full Day / 24 hours';

const formatShiftTime = (value) => shiftClock.format(new Date('2000-01-01T' + value + ':00Z'));

function shiftHours(shift, timing) {
  if (shift === fullDayShift) return '24 hours';
  if (!timing) return 'Timing not set';
  const { start, end } = timing;
  return `${formatShiftTime(start)} – ${formatShiftTime(end)}${end < start ? ' next day' : ''} IST`;
}

function MembershipFeeSummary({ payment }) {
  if (payment?.feePaise == null) return null;
  return <dl className="membership-fee-summary">
    <div><dt>Membership fee</dt><dd>{amountLabel(payment.feePaise)}</dd></div>
    <div><dt>Received</dt><dd>{amountLabel(payment.receivedPaise)}</dd></div>
    <div><dt>Balance due</dt><dd>{amountLabel(payment.balancePaise)}</dd></div>
  </dl>;
}

function ShiftTimePicker({ label, name, form, value, defaultValue, onChange, disabled, required }) {
  const trigger = useRef(null);
  const panel = useRef(null);
  const [draft, setDraft] = useState(null);
  const popupId = useId();
  const { input, error, selected, choose, invalid } = usePickerInput({ value, defaultValue, onChange }, trigger);
  usePickerPopup(Boolean(draft), trigger, panel);

  function close() {
    setDraft(null);
    trigger.current.focus();
  }

  function open() {
    if (draft) return close();
    const [hour, minute] = (selected || '09:00').split(':');
    setDraft({ hour: Number(hour) % 12 || 12, minute, period: Number(hour) >= 12 ? 'PM' : 'AM' });
  }

  return <div className="seat-dropdown-field picker-field shift-time-field" data-open={!!draft}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDraft(null); }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && draft) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }}>
    <span id={popupId + '-label'}>{label}</span>
    <input ref={input} className="picker-form-value" form={form} type="time" name={name} value={selected}
      required={required} disabled={disabled} tabIndex={-1} aria-hidden="true" onChange={() => {}} onInvalid={invalid} />
    <button ref={trigger} className="seat-dropdown-trigger shift-time-trigger" type="button" disabled={disabled}
      aria-invalid={error ? true : undefined} aria-describedby={error ? popupId + '-error' : undefined}
      aria-expanded={!!draft} aria-controls={draft ? popupId : undefined}
      aria-labelledby={popupId + '-label ' + popupId + '-value'} onClick={open}>
      <span id={popupId + '-value'}>{selected ? formatShiftTime(selected) : 'Select time'}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" />
      </svg>
    </button>
    {error && <small className="picker-error" id={popupId + '-error'}>{error}</small>}
    {draft && <div ref={panel} id={popupId} className="shift-time-popup picker-popup" popover={pickerPopover} role="group" aria-labelledby={popupId + '-label'}>
      <div className="shift-time-period" role="group" aria-label="AM or PM">
        {['AM', 'PM'].map((period) => <button key={period} type="button" aria-pressed={draft.period === period}
          onClick={() => setDraft({ ...draft, period })}>{period}</button>)}
      </div>
      <div className="shift-time-hours" role="group" aria-label="Hour">
        {Array.from({ length: 12 }, (_, index) => index + 1).map((hour) =>
          <button key={hour} type="button" aria-pressed={draft.hour === hour}
            onClick={() => setDraft({ ...draft, hour })}>{hour}</button>)}
      </div>
      <div className="shift-time-footer">
        <label>Minutes<input type="text" inputMode="numeric" maxLength={2} value={draft.minute}
          onChange={(event) => setDraft({ ...draft, minute: event.target.value.replace(/\D/g, '') })}
          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} /></label>
        <button className="portal-primary" type="button" disabled={!draft.minute || Number(draft.minute) > 59}
          onClick={() => {
            const hour = draft.hour % 12 + (draft.period === 'PM' ? 12 : 0);
            choose(`${String(hour).padStart(2, '0')}:${draft.minute.padStart(2, '0')}`);
            close();
          }}>Apply time</button>
      </div>
    </div>}
  </div>;
}

function ShiftTimingFields({ timing, working, onTimingChange }) {
  const [start, setStart] = useState(timing?.start ?? '');
  const [end, setEnd] = useState(timing?.end ?? '');
  return <div className="student-assignment-fields">
    <ShiftTimePicker label="Starts (IST)" name="start" form="student-shift-hours-form" value={start}
      onChange={(value) => { setStart(value); onTimingChange?.({ start: value, end }); }} disabled={working} />
    <ShiftTimePicker label="Ends (IST)" name="end" form="student-shift-hours-form" value={end}
      onChange={(value) => { setEnd(value); onTimingChange?.({ start, end: value }); }} disabled={working} />
    <button form="student-shift-hours-form" className="portal-secondary" disabled={working || !start || !end || start === end}>
      Save hours
    </button>
  </div>;
}
const weekDays = (today) => Array.from({ length: 7 }, (_, offset) =>
  new Date(Date.parse(today) - offset * dayMs).toISOString().slice(0, 10));

function renewalEnd(start, months) {
  const date = new Date(start + 'T00:00:00Z');
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate() - 1, lastDay)))
    .toISOString().slice(0, 10);
}

function StudentWeek({ today, attendance }) {
  const currentDay = new Date(today + 'T00:00:00Z');
  const monday = currentDay.getTime() - (currentDay.getUTCDay() + 6) % 7 * dayMs;
  const days = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(monday + offset * dayMs);
    const day = date.toISOString().slice(0, 10);
    return { date, day, attended: attendance.some((entry) => entry.day === day) };
  });
  const count = days.filter(({ attended }) => attended).length;

  return (
    <section className="student-id-panel" aria-labelledby="student-week-title">
      <div className="student-week-heading">
        <h2 id="student-week-title">This week</h2>
        <a href="#attendance">{count} {count === 1 ? 'day present' : 'days present'}</a>
      </div>
      <ol className="student-week">
        {days.map(({ date, day, attended }) => (
          <li key={day} aria-current={day === today ? 'date' : undefined}>
            <span className="student-week-mark" data-attended={attended} aria-hidden="true">{attended ? '✓' : day === today ? '•' : ''}</span>
            <span>{weekdayLabel.format(date)}</span>
            <span className="sr-only">{attended ? 'Present' : day > today ? 'Upcoming' : 'Not marked'}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const navigationIcons = {
  home: 'm3 10 9-7 9 7v10h-6v-6H9v6H3z',
  fees: 'M6 4h12M6 9h12M14 20l-7-7h3a4.5 4.5 0 0 0 0-9',
  bookings: 'M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4 M8 13h3 M13 16h3',
  'staff-access': 'M3 5h18v15H3z M6 16q2-5 6 0 M9 9a2 2 0 1 0 .01 0 M15 10h3 M15 14h3',
  students: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M18 4a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-4',
  settings: 'M4 6h16 M4 12h16 M4 18h16 M8 4v4 M16 10v4 M10 16v4',
  registration: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6',
  'registration-qr': 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h4v4h-4 M14 21v-2',
  'digital-id': 'M3 5h18v14H3z M10 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M5 16a3 3 0 0 1 6 0 M14 10h4 M14 14h4',
  membership: 'M12 2l3 3 4 1 1 4 2 2-2 2-1 4-4 1-3 3-3-3-4-1-1-4-2-2 2-2 1-4 4-1z M9 12l2 2 4-4',
  attendance: 'M9 4H5v17h14V4h-4 M9 3h6v4H9z M8 13l3 3 5-6',
  'owner-attendance': 'M9 4H5v17h14V4h-4 M9 3h6v4H9z M8 13l3 3 5-6',
  branches: 'M3 21h18 M5 21V5h10v16 M15 10h4v11 M8 8h4 M8 12h4 M8 16h4',
  enquiries: 'M3 5h18v13H7l-4 3V5 M7 9h10 M7 13h8',
  finance: 'M4 19h16 M6 16v-4 M12 16V7 M18 16V4',
  database: 'M3 5h18v14H3z M3 9.5h18 M3 14h18 M9 9.5V19 M15 9.5V19',
  revenue: 'M3 17l6-6 4 4 8-8 M15 7h6v6',
  payments: 'M3 6h18v12H3z M3 10h18 M7 14h4',
  account: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M6 19a6 6 0 0 1 12 0',
};

function PortalIcon({ name }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={navigationIcons[name]} />
    </svg>
  );
}

function PortalShell({ title, navigation, defaultSection, accountName, accountEmail, onSignOut, onEditProfile,
  busy, sidebar = false, className = '', renderTopbarAction, children }) {
  const menu = useRef(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const sidebarId = useId();
  const profileName = accountName || (accountEmail ? 'Student account' : 'Superadmin');
  const accountInitial = (accountName || accountEmail || profileName).trim().charAt(0).toUpperCase();
  const readHashSection = () => location.hash.slice(1).split('/')[0];
  const [section, setSection] = useState(readHashSection);
  const activeSection = navigation.some(([id]) => id === section)
    ? section
    : defaultSection || navigation[0][0];
  const topbarAction = renderTopbarAction?.(activeSection);

  useEffect(() => {
    function syncSection() {
      setSection(readHashSection());
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', syncSection);
    return () => window.removeEventListener('hashchange', syncSection);
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 56.01rem)');
    function closeDrawer() {
      if (desktop.matches) menu.current?.close();
    }
    desktop.addEventListener('change', closeDrawer);
    return () => desktop.removeEventListener('change', closeDrawer);
  }, []);

  const renderNavigation = (onSelect) => (
    <nav className="portal-navigation" aria-label={title}>
      {navigation.filter(([id]) => id !== 'account').map(([id, label]) => (
        <a key={id} href={'#' + id} onClick={onSelect} aria-label={label}
          aria-current={activeSection === id ? 'location' : undefined}>
          <span className="portal-nav-icon" aria-hidden="true">
            <PortalIcon name={id} />
          </span>
          <span className="portal-nav-label">{label}</span>
          {id === 'digital-id' && <span className="portal-nav-short" aria-hidden="true">ID</span>}
          {id === 'membership' && <span className="portal-nav-short" aria-hidden="true">Plan</span>}
        </a>
      ))}
    </nav>
  );

  const brand = (
    <div className="portal-brand">
      <img src={logo} alt="" />
      <div><strong>Vision Space</strong><span>{title}</span></div>
    </div>
  );

  return (
    <div className={`portal portal-shell ${sidebar ? 'portal-shell--sidebar' : ''} ${className}`}
      data-sidebar-open={sidebarOpen}>
      {sidebar && <aside id={sidebarId} className="portal-sidebar">
        {brand}
        {renderNavigation()}
      </aside>}
      <header className="portal-topbar">
        <div className="portal-topbar-inner">
          <div className="portal-location">
            <button type="button" className="portal-secondary portal-menu-toggle" aria-haspopup="dialog"
              aria-label="Open navigation" title="Open navigation" onClick={() => menu.current.showModal()}>
              <ActionIcon name="menu" />
            </button>
            {brand}
          </div>
          {sidebar && (
            <div className="portal-topbar-section">
              <button type="button" className="portal-secondary portal-sidebar-toggle" aria-controls={sidebarId}
                aria-expanded={sidebarOpen} aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
                title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'} onClick={() => setSidebarOpen((open) => !open)}>
                <ActionIcon name="menu" />
              </button>
              <span>{title}</span>
              <strong>{navigation.find(([id]) => id === activeSection)?.[1]}</strong>
            </div>
          )}
          {!sidebar && renderNavigation()}
          {topbarAction && <div className="portal-topbar-action">{topbarAction}</div>}
          <details className="portal-profile-menu"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.stopPropagation();
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary').focus();
              }
            }}>
            <summary aria-label="Profile options">
              <span className="portal-profile-initial" aria-hidden="true">{accountInitial}</span>
              <span className="portal-profile-name" aria-hidden="true">{profileName}</span>
            </summary>
            <div className="portal-profile-options">
              <div className="portal-profile-identity">
                <span className="portal-profile-initial" aria-hidden="true">{accountInitial}</span>
                <div>
                  <strong>{profileName}</strong>
                  <span>{accountEmail || title}</span>
                </div>
              </div>
              <div className="portal-profile-links">
                {onEditProfile && <button type="button" aria-haspopup="dialog" disabled={busy} onClick={(event) => {
                  const profile = event.currentTarget.closest('details');
                  profile.open = false;
                  profile.querySelector('summary').focus();
                  onEditProfile();
                }}>
                  <ActionIcon name="edit" />
                  Edit profile
                </button>}
                {navigation.some(([id]) => id === 'account') && (
                  <a href="#account" onClick={(event) => { event.currentTarget.closest('details').open = false; }}>
                    <svg aria-hidden="true" viewBox="0 0 24 24"><path d={navigationIcons.account} /></svg>
                    Account details
                  </a>
                )}
                <button type="button" className="portal-profile-signout" onClick={onSignOut} disabled={busy}>
                  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M10 4H5v16h5 M10 12h10 M16 8l4 4-4 4" /></svg>
                  Sign out
                </button>
              </div>
            </div>
          </details>
        </div>
      </header>
      <dialog ref={menu} className="portal-menu" aria-label="Portal navigation"
        onClick={(event) => { if (event.target === event.currentTarget) menu.current.close(); }}>
        <div className="portal-menu-heading">
          {brand}
          <DialogClose label="Close navigation" onClick={() => menu.current.close()} />
        </div>
        {renderNavigation(() => menu.current.close())}
      </dialog>
      <main className="portal-main">{children(activeSection)}</main>
    </div>
  );
}

const photoFileTypes = '.jpg,.jpeg,.png,image/jpeg,image/png';
const maxPhotoDataLength = 'data:image/jpeg;base64,'.length + Math.floor(512 * 1024 / 3) * 4;

async function photoData(file, maxDimension = 768) {
  if (!file?.size || (!['image/jpeg', 'image/png'].includes(file.type) && !/\.(jpe?g|png)$/i.test(file.name))) {
    throw new Error('Choose a JPG, JPEG or PNG photo.');
  }
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = objectUrl;
    await image.decode();
    const dimensions = [...new Set([maxDimension, 1200, 960, 768, 560].filter((size) => size <= maxDimension))];
    for (const dim of dimensions) {
      const scale = Math.min(1, dim / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d', { alpha: false });
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.82, 0.65, 0.5, 0.35]) {
        const photo = canvas.toDataURL('image/jpeg', quality);
        if (photo.length <= maxPhotoDataLength) return photo;
      }
    }
  } catch {
    throw new Error('Could not read the photo. Choose another JPG, JPEG or PNG.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
  throw new Error('Choose a smaller photo. The compressed image must be at most 512 KB.');
}

function RegistrationPhoto({ settings }) {
  return settings?.photo !== 'hidden' && <label>Student photo
    <small>JPG, JPEG or PNG{settings?.photo === 'optional' ? ' · Optional' : ''}</small>
    <input name="photo" type="file" accept={photoFileTypes} required={settings?.photo !== 'optional'} />
  </label>;
}

const registrationFieldTypes = [
  ['text', 'Short text'],
  ['textarea', 'Long text'],
  ['number', 'Number'],
  ['email', 'Email'],
  ['tel', 'Phone'],
  ['date', 'Date'],
  ['select', 'Dropdown'],
  ['radio', 'Radio buttons'],
  ['checkbox', 'Checkbox / Multi-select'],
];

const registrationOptionTypes = new Set(['select', 'radio', 'checkbox']);

const coreRegistrationFields = [
  { id: 'name', label: 'Full name', type: 'text', placeholder: '', required: true, enabled: true, options: [], system: true, locked: true },
  { id: 'age', label: 'Age', type: 'number', placeholder: '', required: true, enabled: true, options: [], system: true, locked: false },
  { id: 'email', label: 'Email', type: 'email', placeholder: '', required: true, enabled: true, options: [], system: true, locked: true },
  { id: 'phone', label: 'Mobile number', type: 'tel', placeholder: '', required: true, enabled: true, options: [], system: true, locked: false },
  { id: 'address', label: 'Address', type: 'textarea', placeholder: '', required: true, enabled: true, options: [], system: true, locked: false },
  { id: 'emergencyContact', label: 'Emergency contact number', type: 'tel', placeholder: '', required: true, enabled: true, options: [], system: true, locked: false },
  { id: 'branch', label: 'Preferred branch admin', type: 'select', placeholder: 'Any branch admin', required: false, enabled: true, options: [], system: true, locked: false },
  { id: 'photo', label: 'Student photo', type: 'file', placeholder: '', required: false, enabled: true, options: [], system: true, locked: false },
  { id: 'aadhaarPhoto', label: 'Aadhaar card', type: 'file', placeholder: '', required: false, enabled: true, options: [], system: true, locked: false },
  { id: 'panPhoto', label: 'PAN card', type: 'file', placeholder: '', required: false, enabled: true, options: [], system: true, locked: false },
];
const coreRegistrationIds = new Set(coreRegistrationFields.map((field) => field.id));
const registrationFieldTypeLabels = {
  text: 'Short text',
  textarea: 'Long text',
  number: 'Number',
  email: 'Email',
  tel: 'Phone',
  date: 'Date',
  select: 'Dropdown',
  radio: 'Radio buttons',
  checkbox: 'Checkbox / Multi-select',
  file: 'Photo upload',
};

function resolvedRegistrationFields(settings) {
  const saved = settings?.customFields;
  if (Array.isArray(saved) && saved.some((field) => coreRegistrationIds.has(field?.id))) {
    const present = new Set(saved.map((field) => field.id));
    const missingCore = coreRegistrationFields.filter((field) => !present.has(field.id));
    return [...missingCore, ...saved];
  }
  const photoMode = settings?.photo ?? 'optional';
  const hydratedCore = coreRegistrationFields.map((field) => field.id === 'photo'
    ? { ...field, enabled: photoMode !== 'hidden', required: photoMode === 'required' }
    : { ...field });
  return [...hydratedCore, ...(Array.isArray(saved) ? saved : [])];
}

function collectCustomFieldAnswers(formData, settings) {
  const fields = resolvedRegistrationFields(settings).filter((field) => !field.system && !coreRegistrationIds.has(field.id) && field.enabled !== false);
  const answers = {};
  for (const field of fields) {
    const key = 'custom:' + field.id;
    const hasOptions = Array.isArray(field.options) && field.options.length > 0;
    if (field.type === 'checkbox') {
      answers[field.id] = hasOptions ? formData.getAll(key).map(String) : formData.get(key) === 'on';
    } else {
      answers[field.id] = String(formData.get(key) ?? '');
    }
  }
  return answers;
}

function formatCustomFieldValue(value) {
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value === null || value === undefined ? '' : String(value);
}

function DynamicRegistrationFields({ settings, wideClassName = '' }) {
  const fields = resolvedRegistrationFields(settings).filter((field) => !field.system && !coreRegistrationIds.has(field.id) && field.enabled !== false);
  if (!fields.length) return null;
  return fields.map((field) => {
    const name = 'custom:' + field.id;
    const hasOptions = Array.isArray(field.options) && field.options.length > 0;
    const isWide = wideClassName && (field.type === 'textarea' || field.type === 'radio' || field.type === 'checkbox' || wideClassName === 'public-registration-wide');
    const wrapperClass = isWide && wideClassName ? wideClassName : undefined;
    if (field.type === 'textarea') {
      return <label key={field.id} className={wrapperClass}><span>{field.label}{!field.required && <small> (optional)</small>}</span>
        <textarea name={name} rows={2} maxLength={1000} placeholder={field.placeholder || undefined} required={field.required} />
      </label>;
    }
    if (field.type === 'select') {
      return <label key={field.id} className={wrapperClass}><span>{field.label}{!field.required && <small> (optional)</small>}</span>
        <select name={name} defaultValue="" required={field.required}>
          <option value="">{field.placeholder || 'Select an option'}</option>
          {field.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
        </select>
      </label>;
    }
    if (field.type === 'radio') {
      return <fieldset key={field.id} className={`dynamic-choice-group${wrapperClass ? ' ' + wrapperClass : ''}`}>
        <legend>{field.label}{!field.required && <small> (optional)</small>}</legend>
        <div className="dynamic-choice-options">
          {field.options.map((opt) => <label key={opt}>
            <input type="radio" name={name} value={opt} required={field.required} />
            <span>{opt}</span>
          </label>)}
        </div>
      </fieldset>;
    }
    if (field.type === 'checkbox') {
      if (hasOptions) {
        return <fieldset key={field.id} className={`dynamic-choice-group${wrapperClass ? ' ' + wrapperClass : ''}`}>
          <legend>{field.label}{!field.required && <small> (optional)</small>}</legend>
          <div className="dynamic-choice-options">
            {field.options.map((opt) => <label key={opt}>
              <input type="checkbox" name={name} value={opt} />
              <span>{opt}</span>
            </label>)}
          </div>
        </fieldset>;
      }
      return <label key={field.id} className={`dynamic-checkbox-single${wrapperClass ? ' ' + wrapperClass : ''}`}>
        <input type="checkbox" name={name} required={field.required} />
        <span>{field.label}{!field.required && <small> (optional)</small>}</span>
      </label>;
    }
    const maxLength = field.type === 'email' ? 254 : field.type === 'tel' ? 20 : field.type === 'text' ? 200 : undefined;
    return <label key={field.id} className={wrapperClass}><span>{field.label}{!field.required && <small> (optional)</small>}</span>
      <input name={name} type={field.type} maxLength={maxLength}
        step={field.type === 'number' ? 'any' : undefined}
        placeholder={field.placeholder || undefined} required={field.required} />
    </label>;
  });
}

function RegistrationQuestion({ settings }) {
  return settings?.extraLabel && <label>{settings.extraLabel}
    <input name="registrationAnswer" maxLength={150} required={settings.extraRequired} />
  </label>;
}

function RegistrationDocuments() {
  return idDocuments.map(([kind, label, , field]) => <label key={kind}>{label} photo (optional)
    <small>JPG, JPEG or PNG</small>
    <input name={field} type="file" accept={photoFileTypes} />
  </label>);
}

async function publicRegistrationRequest(body) {
  const response = await fetch('/api/public/student-registration', body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Registration is temporarily unavailable. Please try again.');
  return result;
}

function PublicRegistrationUpload({ name, label, required = false }) {
  const id = useId();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function clearFile() {
    input.current.value = '';
    setFile(null);
    input.current.focus();
  }

  return <div className="registration-upload" data-selected={Boolean(file)}>
    <div className="registration-upload-preview" aria-hidden="true">
      {preview && file ? <img src={preview} alt="" /> : <ActionIcon name={name === 'photo' ? 'photo' : 'identity'} />}
    </div>
    <div className="registration-upload-info">
      <span id={id}>{label}</span>
      {file ? <small title={file.name}>{file.name}</small> : <small>{required ? 'Required' : 'Optional'}</small>}
    </div>
    <label className="registration-upload-label">
      <span className="registration-upload-action" aria-hidden="true">
        <ActionIcon name="import" />{file ? 'Change' : 'Choose file'}
      </span>
      <input ref={input} name={name} type="file" accept={photoFileTypes} required={required}
        aria-labelledby={id} aria-describedby="registration-upload-formats"
        onChange={(event) => setFile(event.target.files[0] ?? null)} />
    </label>
    {file && <button className="registration-upload-remove" type="button" aria-label={`Remove ${label}`}
      title="Remove file" onClick={clearFile}><ActionIcon name="close" /></button>}
  </div>;
}

async function collectRegistrationPayload(form, settings) {
  const photoFields = ['photo', ...idDocuments.map(([, , , field]) => field)];
  const photos = {};
  for (const field of photoFields) {
    const file = form.get(field);
    if (file?.size) photos[field] = await photoData(file, field === 'photo' ? 768 : 1024);
  }
  return {
    name: form.get('name') ?? '',
    email: form.get('email') ?? '',
    phone: form.get('phone') ?? '',
    age: form.get('age') ? Number(form.get('age')) : undefined,
    address: form.get('address') ?? '',
    emergencyContact: form.get('emergencyContact') ?? '',
    branch: form.get('branch') ?? '',
    paymentMode: form.get('paymentMode') ?? '',
    registrationAnswer: form.get('registrationAnswer'),
    customFields: collectCustomFieldAnswers(form, settings),
    ...photos,
  };
}

function RegistrationFormBody({ settings, branches = [], defaultBranch = '', emailValue = '', emailReadOnly = false, optionalUploads = false }) {
  const orderedFields = resolvedRegistrationFields(settings).filter((field) => field.enabled !== false);
  const detailFields = orderedFields.filter((field) => field.type !== 'file');
  const fileFields = orderedFields.filter((field) => field.type === 'file');
  const branchList = Array.isArray(branches) && branches.length ? branches : (settings?.branches ?? []);
  const selectedBranch = branchList.find((name) => name === defaultBranch || name.toLowerCase() === String(defaultBranch).toLowerCase()) ?? '';

  return <>
    <fieldset className="public-registration-fields">
      <legend>Personal details</legend>
      <div className="public-registration-grid">
        {detailFields.map((field) => {
          const isCore = coreRegistrationIds.has(field.id);
          if (isCore) {
            if (field.id === 'name') {
              return <label key={field.id} className="public-registration-name">{field.label}
                <input name="name" autoComplete="name" maxLength={80} placeholder={field.placeholder || undefined} required />
              </label>;
            }
            if (field.id === 'age') {
              return <label key={field.id} className="public-registration-age">
                <span>{field.label}{!field.required && <small> (optional)</small>}</span>
                <input name="age" type="number" inputMode="numeric" min={1} max={120} step={1}
                  placeholder={field.placeholder || undefined} required={field.required} />
              </label>;
            }
            if (field.id === 'email') {
              return <label key={field.id}>
                <span>{field.label}</span>
                <input name="email" type="email" autoComplete="email" maxLength={254}
                  {...(emailReadOnly ? { value: emailValue, readOnly: true } : { placeholder: field.placeholder || undefined })}
                  required aria-describedby="registration-email-note" />
                <small id="registration-email-note">
                  {emailReadOnly ? 'Signed in with Google.' : 'Use the email you’ll sign in with later.'}
                </small>
              </label>;
            }
            if (field.id === 'phone') {
              return <PhoneField key={field.id} name="phone" label={field.label} autoComplete="tel-national"
                required={field.required} nationalDigits className="public-registration-mobile"
                describedBy="registration-mobile-error">
                <small id="registration-mobile-error">{indianMobileMessage}</small>
              </PhoneField>;
            }
            if (field.id === 'address') {
              return <label key={field.id} className="public-registration-wide">
                <span>{field.label}{!field.required && <small> (optional)</small>}</span>
                <textarea name="address" autoComplete="street-address" rows={2} maxLength={500}
                  placeholder={field.placeholder || undefined} required={field.required} />
              </label>;
            }
            if (field.id === 'emergencyContact') {
              return <PhoneField key={field.id} name="emergencyContact" label={field.label} mobile={false} required={field.required} />;
            }
            if (field.id === 'branch') {
              if (!branchList.length) return null;
              return <label key={field.id}>
                <span>{field.label}</span>
                <select name="branch" required defaultValue={selectedBranch || branchList[0]}>
                  {branchList.map((branchName) => <option key={branchName}>{branchName}</option>)}
                </select>
              </label>;
            }
            return null;
          }
          const singleSettings = { ...settings, customFields: [field] };
          const wideCustom = field.type === 'text' || field.type === 'textarea' || field.type === 'radio' || field.type === 'checkbox';
          return <DynamicRegistrationFields key={field.id} settings={singleSettings} wideClassName={wideCustom ? 'public-registration-wide' : ''} />;
        })}
        <label>
          <span>Mode of payment <small>(optional)</small></span>
          <select name="paymentMode" defaultValue="">
            <option value="">Not specified</option>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Bank transfer">Bank transfer</option>
            <option value="Card">Card</option>
            <option value="Other">Other</option>
          </select>
        </label>
      </div>
    </fieldset>
    {fileFields.length > 0 && <fieldset className="public-registration-fields public-registration-documents">
      <legend>{fileFields.some((field) => field.id === 'photo') ? 'Photo and documents' : 'Documents'}</legend>
      <p id="registration-upload-formats">JPG, JPEG or PNG</p>
      <div className="registration-upload-list">
        {fileFields.map((field) => (
          <PublicRegistrationUpload key={field.id} name={field.id} label={field.label} required={!optionalUploads && field.required} />
        ))}
      </div>
    </fieldset>}
  </>;
}

export function PublicStudentRegistration() {
  const [settings, setSettings] = useState(null);
  const [failure, setFailure] = useState('');
  const [working, setWorking] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const confirmation = useRef(null);
  const invitedBranch = new URLSearchParams(location.search).get('branch');

  function loadSettings() {
    setFailure('');
    publicRegistrationRequest().then(setSettings).catch((problem) => setFailure(problem.message));
  }

  useEffect(loadSettings, []);
  useEffect(() => { if (submitted) confirmation.current.focus(); }, [submitted]);

  async function register(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setFailure('');
    setWorking(true);
    try {
      await publicRegistrationRequest(await collectRegistrationPayload(form, settings));
      setSubmitted(true);
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setWorking(false);
    }
  }

  return <main className="portal public-student-registration">
    <div className="public-registration-layout">
      <div className="public-registration-brand">
        <div className="public-registration-mark">
          <img src={logo} alt="" />
          <div><strong>Vision Space</strong><span>Reading Hall</span></div>
        </div>
        <div className="public-registration-hall" aria-hidden="true">
          <img src={registrationHall} alt="" />
        </div>
      </div>
      <section className="public-registration-content" aria-labelledby="public-registration-title">
        {submitted ?
          <div className="public-registration-confirmation">
            <span aria-hidden="true">✓</span>
            <h1 id="public-registration-title" tabIndex={-1} ref={confirmation}>Registration submitted</h1>
            <p>The library will review your registration and contact you about your seat.</p>
          </div>
          : <>
            <header className="public-registration-heading">
              <h1 id="public-registration-title">Student registration</h1>
              <p>Apply for a seat at Vision Space.</p>
            </header>
            {!settings && (failure ? <>
              <p className="portal-alert" role="alert">{failure}</p>
              <button type="button" className="portal-secondary" onClick={loadSettings}>Try again</button>
            </> : <p className="portal-muted" role="status">Loading registration…</p>)}
            {settings && (
              <form className="portal-form" onSubmit={register}>
                <RegistrationFormBody settings={settings} branches={settings.branches ?? []} defaultBranch={invitedBranch ?? ''} />
                {failure && <p className="portal-alert" role="alert">{failure}</p>}
                <button className="public-registration-submit" disabled={working}>
                  {working ? 'Submitting…' : 'Submit registration'}<ActionIcon name="arrow" />
                </button>
              </form>
            )}
          </>}
      </section>
    </div>
  </main>;
}

export function StudentRegistration({ request, email, settings, branches = [], onRegistered, onSignOut, busy, error }) {
  const dialog = useRef(null);
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function register(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setWorking(true);
    setFailure('');
    try {
      const payload = await collectRegistrationPayload(form, settings);
      const profile = await request('student/register', payload);
      onRegistered(profile);
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setWorking(false);
    }
  }

  return <dialog ref={dialog} className="portal portal-card student-action-dialog student-registration-dialog student-registration-dialog--wide"
    aria-labelledby="student-registration-title" onCancel={(event) => event.preventDefault()}>
    <h2 id="student-registration-title">Student registration</h2>
    <p className="portal-muted">The library will review your registration and assign your seat.</p>
    {(failure || error) && <p className="portal-alert" role="alert">{failure || error}</p>}
    <form className="portal-form" onSubmit={register}>
      <RegistrationFormBody settings={settings} branches={branches} emailValue={email ?? ''} emailReadOnly />
      <div className="student-registration-actions">
        <button type="button" className="portal-secondary" onClick={onSignOut} disabled={working || busy}>Sign out</button>
        <button className="portal-primary" disabled={working || busy}>{working ? 'Submitting…' : 'Submit registration'}</button>
      </div>
    </form>
  </dialog>;
}

const idDocuments = [
  ['aadhaar', 'Aadhaar card', 'hasAadhaarPhoto', 'aadhaarPhoto'],
  ['pan', 'PAN card', 'hasPanPhoto', 'panPhoto'],
];

function StudentDocumentGrid({ student, baseUrl, version, busy, onUpload, onRemove }) {
  return <section className="student-documents-section" aria-label="ID documents">
    <h3>ID documents</h3>
    <div className="student-documents-grid">
      {idDocuments.map(([kind, label, flag]) => {
        const present = Boolean(student?.[flag]);
        const url = `${baseUrl}/${kind}?v=${version}`;
        return <article className="student-document-card" key={kind}>
          <header>
            <strong>{label}</strong>
            <span className={`portal-student-status ${present ? 'portal-student-status--approved' : ''}`}>
              {present ? 'Uploaded' : 'Not uploaded'}
            </span>
          </header>
          {present ? <a className="student-document-preview" href={url} target="_blank" rel="noopener noreferrer"
            title={`Open ${label} photo`}>
            <img src={url} alt={label} loading="lazy" />
          </a> : <p className="portal-muted">No {label.toLowerCase()} uploaded.</p>}
          {onUpload && <div className="student-document-actions">
            <label className="portal-secondary student-document-upload">
              {present ? 'Replace' : 'Upload'}
              <input type="file" accept={photoFileTypes} disabled={busy} onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) onUpload(kind, file);
              }} />
            </label>
            {present && onRemove && <button type="button" className="portal-secondary staff-revoke portal-icon-button" disabled={busy}
              title={`Remove ${label}`} aria-label={`Remove ${label}`}
              onClick={() => onRemove(kind)}><ActionIcon name="delete" /></button>}
          </div>}
        </article>;
      })}
    </div>
  </section>;
}

export function StudentPortal({ request, session, initialData, onSignOut, setSession, busy, error }) {
  const [data, setData] = useState(initialData);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [docVersion, setDocVersion] = useState(0);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [checkInScan, setCheckInScan] = useState(() => {
    const params = new URLSearchParams(location.search);
    const seatCode = params.get('seatCheckIn');
    const shiftCode = params.get('checkIn');
    if (seatCode) return { code: seatCode, kind: 'seat' };
    if (shiftCode) return { code: shiftCode, kind: 'shift' };
    return null;
  });
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [checkInError, setCheckInError] = useState('');
  const [checkInDone, setCheckInDone] = useState(null);
  const receiptDialog = useRef(null);
  const editProfileDialog = useRef(null);
  const checkInDialog = useRef(null);
  const photoUrl = '/api/auth/student/photo?v=' + photoVersion;
  const hasAssignment = Boolean(data?.assignment);

  useEffect(() => {
    if (!checkInScan || !data) return;
    if (checkInDialog.current && !checkInDialog.current.open) {
      checkInDialog.current.showModal();
    }
  }, [checkInScan, data]);

  function closeCheckInDialog() {
    setCheckInScan(null);
    setCheckInError('');
    setCheckInDone(null);
    if (location.search && (location.search.includes('seatCheckIn=') || location.search.includes('checkIn='))) {
      history.replaceState(null, '', location.pathname + (location.hash || '#attendance'));
    }
    if (checkInDialog.current?.open) checkInDialog.current.close();
  }

  async function submitSeatCheckIn() {
    if (!checkInScan || !data?.id) return;
    setCheckInBusy(true);
    setCheckInError('');
    try {
      const updated = await request('student/check-in', {
        code: checkInScan.code,
        studentId: data.id,
      });
      setData(updated);
      setCheckInDone(updated.checkIn ?? { day: updated.today, seat: updated.assignment?.seat, shift: updated.assignment?.shift });
      setMessage('Attendance marked present!');
      if (location.search && (location.search.includes('seatCheckIn=') || location.search.includes('checkIn='))) {
        history.replaceState(null, '', location.pathname + '#attendance');
      }
    } catch (problem) {
      setCheckInError(problem.message);
    } finally {
      setCheckInBusy(false);
    }
  }

  useEffect(() => {
    if (data?.status !== 'pending' || working) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const latest = await request('student');
        if (active) setData((current) => current?.status === 'pending' ? latest : current);
      } catch {
        // The manual refresh button can report errors while background checks retry.
      }
    }, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, [data?.status, request, working]);

  useEffect(() => {
    if (!hasAssignment || working) return;
    let active = true;
    async function refreshStudentRecords() {
      if (document.hidden) return;
      try {
        const latest = await request('student');
        if (active) setData(latest);
      } catch {
        // Background refresh retries while the portal is open.
      }
    }
    window.addEventListener('hashchange', refreshStudentRecords);
    const timer = setInterval(refreshStudentRecords, 15_000);
    return () => {
      active = false;
      window.removeEventListener('hashchange', refreshStudentRecords);
      clearInterval(timer);
    };
  }, [hasAssignment, request, working]);

  async function perform(action) {
    setWorking(true);
    setFailure('');
    setMessage('');
    try {
      await action();
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setWorking(false);
    }
  }

  function showReceipt(payment) {
    setReceipt(payment);
    receiptDialog.current.showModal();
  }

  const assignment = data?.assignment;
  const seatVacated = assignment?.state === 'vacated';
  const canRequestRenewal = assignment?.validFrom <= data?.today && !seatVacated &&
    assignment?.state !== 'reserved' && assignment?.type !== 'floating' && Boolean(assignment?.validUntil);
  const membershipStatus = assignment && (seatVacated ? 'Seat unassigned' :
    data.today > assignment.validUntil ? 'Expired' : !data.membershipPaid ? 'Payment pending' :
      data.today < assignment.validFrom ? 'Starts soon' : 'Active');
  const checkedInToday = data?.attendance?.some((entry) => entry.day === data.today);
  const attendanceDays = assignment ? weekDays(data.today).filter((day) =>
    day >= assignment.validFrom && day <= assignment.validUntil) : [];
  const firstName = data?.name?.trim().split(/\s+/)[0];
  const lastPayment = data?.payments?.[0];
  const openPayment = data?.paymentRequests?.find(({ status }) => status === 'pending' || status === 'review');
  const membershipDays = assignment
    ? (Date.parse(assignment.validUntil) - Date.parse(assignment.validFrom)) / dayMs + 1
    : 0;
  const navigation = assignment
    ? [['digital-id', 'Digital ID'], ['membership', 'Membership'], ['attendance', 'Attendance'], ['payments', 'Payments']]
    : data ? [['registration', 'Registration']] : [];
  const refresh = () => perform(async () => setData(await request('student')));

  return (
    <PortalShell title="Student portal" className="student-portal" sidebar navigation={[...navigation, ['account', 'Account']]}
      accountName={data?.name || 'Student'} accountEmail={session.email} onSignOut={onSignOut} busy={busy || working}
      onEditProfile={() => {
        setFailure('');
        setMessage('');
        editProfileDialog.current.querySelector('form').reset();
        editProfileDialog.current.showModal();
      }}>
      {(activeSection) => <>
        {(failure || error) && <p className="portal-alert" role="alert">{failure || error}</p>}
        {message && <p className="portal-message" role="status">{message}</p>}
        {data?.status === 'pending' && (
          <section className="student-id-page" id="registration" hidden={activeSection !== 'registration'}>
            <header className="student-id-intro workspace-heading student-portal-heading">
              <p>Hi {firstName}</p>
              <h1>Registration <em>submitted.</em></h1>
            </header>
            <div className="student-id-layout">
              <article className="student-id student-pending-card">
                <div className="student-id-header">
                  <span>Vision Space · Student registration</span>
                  <span className="student-id-status student-id-status--pending">Pending approval</span>
                </div>
                <h2>Your application is under review</h2>
                <p>The library will review your registration and assign a seat. Your digital ID will appear here once it’s ready.</p>
              </article>
              <section className="student-id-panel student-registration-steps">
                <h2>Registration status</h2>
                <ol>
                  <li><span aria-hidden="true">✓</span><div><strong>Application submitted</strong><small>Completed</small></div></li>
                  <li aria-current="step"><span aria-hidden="true">2</span><div><strong>Library approval and seat assignment</strong><small>In review</small></div></li>
                  <li><span aria-hidden="true">3</span><div><strong>Membership payment</strong><small>Digital ID opens after confirmation</small></div></li>
                </ol>
                <div className="portal-linked-actions">
                  <button className="portal-secondary" type="button" onClick={refresh} disabled={working}>
                    {working ? 'Checking status…' : 'Refresh status'}
                  </button>
                </div>
              </section>
            </div>
          </section>
        )}
        {assignment && (
          <>
            <section className="student-id-page" id="digital-id" aria-labelledby="digital-id-title"
              hidden={activeSection !== 'digital-id'}>
              <header className="student-id-intro workspace-heading student-portal-heading">
                <h1 id="digital-id-title">Digital student ID</h1>
                <p>Welcome, {firstName}. View your seat, membership and attendance.</p>
              </header>
              {!seatVacated && !data.membershipPaid ? <section className="portal-card" aria-label="Membership payment">
                <h2>Payment confirmation required</h2>
                <p className="portal-muted">Your seat has been assigned. Your Digital ID becomes available after the library confirms your membership payment.</p>
                <a className="portal-primary" href="#payments">Open payments</a>
              </section> : <div className="student-id-layout">
                <article className="student-id" aria-label="Student library card">
                  <div className="student-id-header">
                    <div className="student-id-brand">
                      <img src={logo} alt="" />
                      <div><strong>Vision Space</strong><span>Library membership</span></div>
                    </div>
                    <span className="student-id-status" data-active={membershipStatus === 'Active'}>
                      {membershipStatus}
                    </span>
                  </div>
                  <div className="student-identity">
                    <div className="student-id-photo">
                      <span aria-hidden="true">{data.name?.trim().charAt(0).toUpperCase()}</span>
                      <img key={photoUrl} src={photoUrl} alt="Student photo"
                        onError={(event) => { event.currentTarget.hidden = true; }} />
                    </div>
                    <div>
                      <h2>{data.name}</h2>
                      <p>{assignment.branch}</p>
                      <p className="student-member-number">{data.id}</p>
                    </div>
                  </div>
                  <dl className="student-id-facts">
                    <div><dt>Seat</dt><dd>{seatVacated ? 'Unassigned' : assignment.seat}</dd></div>
                    <div><dt>Shift</dt><dd>{seatVacated ? '—' : assignment.shift}</dd>
                      {!seatVacated && <small>{shiftHours(assignment.shift, data.shiftTiming)}</small>}</div>
                    <div><dt>Valid until</dt><dd><time dateTime={assignment.validUntil}>{formatDate(assignment.validUntil)}</time></dd></div>
                  </dl>
                </article>
                <div className="student-id-details">
                  <a href="#attendance" className="student-check-in">
                    <PortalIcon name="attendance" />
                    {checkedInToday ? 'Present today' : 'View attendance'}
                  </a>
                  <StudentWeek today={data.today} attendance={data.attendance} />
                  <div className="student-summary-grid">
                    <section className="student-id-panel student-summary">
                      <h2>Days left</h2>
                      <strong>{seatVacated ? '—' : data.daysLeft}</strong>
                      {!seatVacated && membershipDays > 0 && <progress aria-label="Membership days remaining" max={membershipDays} value={data.daysLeft} />}
                      <a href="#membership">Membership details <span aria-hidden="true">↗</span></a>
                    </section>
                    <section className="student-id-panel student-summary">
                      <h2>{openPayment ? 'Payment request' : 'Last paid'}</h2>
                      <strong>{openPayment ? amountLabel(openPayment.amountPaise) : lastPayment ? amountLabel(lastPayment.amountPaise) : '—'}</strong>
                      {openPayment ? <a href="#payments">{openPayment.status === 'review' ? 'Awaiting verification' : 'View payment request'} <span aria-hidden="true">↗</span></a>
                        : lastPayment
                        ? <button type="button" onClick={() => showReceipt(lastPayment)}>View receipt <span aria-hidden="true">↗</span></button>
                        : <a href="#payments">Payment history <span aria-hidden="true">↗</span></a>}
                    </section>
                  </div>
                </div>
              </div>}
            </section>
            <section className="student-portal-section" id="membership" aria-labelledby="membership-title" hidden={activeSection !== 'membership'}>
              <header className="workspace-heading">
                <div>
                  <h1 id="membership-title">Membership</h1>
                  <p>{seatVacated ? 'Seat currently unassigned' : `${assignment.branch} · Seat ${assignment.seat}`}</p>
                </div>
                <span className="portal-status" data-active={membershipStatus === 'Active'}>{membershipStatus}</span>
              </header>
              <div className="portal-card">
                <dl className="student-facts portal-account-facts membership-facts">
                  <div><dt>Days remaining</dt><dd>{seatVacated ? '—' : data.daysLeft}</dd></div>
                  <div><dt>Valid from</dt><dd>{formatDate(assignment.validFrom)}</dd></div>
                  <div><dt>Valid until</dt><dd>{formatDate(assignment.validUntil)}</dd></div>
                  <div><dt>Seat</dt><dd>{seatVacated ? 'Unassigned' : `${assignment.branch} / ${assignment.seat}`}</dd></div>
                  <div><dt>Shift</dt><dd>{seatVacated ? '—' : assignment.shift}</dd>
                    {!seatVacated && <small>{shiftHours(assignment.shift, data.shiftTiming)}</small>}</div>
                </dl>
                <div className="portal-linked-actions">
                  {canRequestRenewal && !data.renewalRequestedAt && <button type="button" className="portal-primary"
                    disabled={working} onClick={() => perform(async () => {
                      const updated = await request('student/renewal-request', {
                        validFrom: assignment.validFrom, validUntil: assignment.validUntil,
                      });
                      setData(updated);
                      setMessage('Your renewal request has been sent to the library.');
                    })}>Request renewal</button>}
                  <a className="portal-secondary" href="#payments">{openPayment ? 'View payment request' : 'Payments'}</a>
                  <a className="portal-secondary" href="#attendance">Attendance</a>
                  <button type="button" className="portal-secondary" onClick={refresh} disabled={working}>Refresh details</button>
                </div>
                {canRequestRenewal && data.renewalRequestedAt &&
                  <p className="portal-muted student-renewal-request-note">Renewal requested. The library will confirm your next term.</p>}
              </div>
            </section>
            <section className="student-portal-section" id="attendance" aria-labelledby="attendance-title" hidden={activeSection !== 'attendance'}>
              <header className="workspace-heading">
                <div>
                  <h1 id="attendance-title">Attendance</h1>
                  {!seatVacated && <p>{assignment.branch} · Seat {assignment.seat} · {assignment.shift}</p>}
                </div>
                <span className="portal-status" data-active={checkedInToday}>
                  {checkedInToday ? 'Present today' : membershipStatus === 'Active' ? 'Attendance active' : membershipStatus}
                </span>
              </header>
              <div className="portal-card">
                {checkedInToday ? <p className="portal-message" role="status">Marked present today.</p> :
                  membershipStatus === 'Payment pending' ? <div className="portal-linked-actions">
                    <p className="portal-muted">Attendance opens after payment confirmation.</p>
                    <a className="portal-secondary" href="#payments">Open payments</a>
                  </div> : membershipStatus !== 'Active' ? <p className="portal-muted">An active seat assignment is required for attendance.</p>
                  : <p className="portal-muted">Scan the QR code on your seat during your shift to mark attendance, or ask management for manual check-in.</p>}
                <h3>Last 7 days</h3>
                {attendanceDays.length ? <div className="portal-table-scroll" tabIndex={0} role="region" aria-label="Attendance records"><table className="vs-cards">
                  <thead><tr><th scope="col">Date</th><th scope="col">Seat</th><th scope="col">Shift</th><th scope="col">Status</th></tr></thead>
                  <tbody>{attendanceDays.map((day) => {
                    const entry = data.attendance.find((record) => record.day === day);
                    return <tr key={day}><td className="vs-card-head">{formatDate(day)}</td><td data-label="Seat">{entry?.seat ?? '—'}</td><td data-label="Shift">{entry?.shift ?? '—'}</td>
                      <td data-label="Status" className="vs-card-full">{entry ? 'Present' : 'Not marked'}</td></tr>;
                  })}</tbody>
                </table></div> : <p className="portal-muted">No days in your assignment fall within the last 7 days.</p>}
              </div>
            </section>
            <section className="student-portal-section" id="payments" aria-labelledby="payments-title" hidden={activeSection !== 'payments'}>
              <header className="workspace-heading">
                <div>
                  <h1 id="payments-title">Payments</h1>
                  <p>Fee balance, UPI payment requests and downloadable receipts.</p>
                </div>
                <a className="portal-secondary" href="#membership">Membership</a>
              </header>
              <div className="portal-card">
                <MembershipFeeSummary payment={data.membershipPayment} />
                <StudentPaymentRequests requests={data.paymentRequests ?? []} amountLabel={amountLabel} formatDate={formatDate}
                  QrLink={QrLink} busy={working}
                  onReference={(id, reference) => perform(async () => {
                    setData(await request('student/payment-requests/' + id + '/reference', { reference }));
                    setMessage('Reference submitted for verification.');
                  })} />
                <h3>Payment history</h3>
                {data.payments.length ? <div className="portal-table-scroll" tabIndex={0} role="region" aria-label="Payment records"><table className="vs-cards">
                  <thead><tr><th scope="col">Date</th><th scope="col">Amount</th><th scope="col">Method</th><th scope="col">Receipt</th></tr></thead>
                  <tbody>{data.payments.map((payment) =>
                    <tr key={payment._id}><td className="vs-card-head">{formatDate(payment.date)}</td><td data-label="Amount">{amountLabel(payment.amountPaise)}</td>
                      <td data-label="Method">{payment.method}</td><td className="vs-card-actions"><button className="portal-secondary" onClick={() => showReceipt(payment)}>View</button></td></tr>)}</tbody>
                </table></div> : <p className="portal-muted">No payments recorded yet.</p>}
              </div>
            </section>
          </>
        )}
        <section className="student-portal-section" id="account" aria-labelledby="account-title" hidden={activeSection !== 'account'}>
          <header className="workspace-heading">
            <div>
              <h1 id="account-title">Account details</h1>
              <p>Contact information, ID documents and reminder preferences.</p>
            </div>
          </header>
          <div className="portal-card portal-account-card">
            {(data?.name || session.email || session.phone) && (
              <dl className="student-facts portal-account-facts">
                {data?.name && <div><dt>Full name</dt><dd>{data.name}</dd></div>}
                {session.email && <div><dt>Email</dt><dd>{session.email}</dd></div>}
                {(data?.phone || session.phone) && <div><dt>Mobile number</dt><dd>+91 {data?.phone || session.phone}</dd></div>}
              </dl>
            )}
            {data && data.status !== 'unregistered' && <StudentDocumentGrid student={data} baseUrl="/api/auth/student/documents"
              version={docVersion} busy={working || busy}
              onUpload={(kind, file) => perform(async () => {
                const encoded = await photoData(file, 1024);
                const field = kind === 'aadhaar' ? 'aadhaarPhoto' : 'panPhoto';
                setData(await request('student/profile', { name: data.name, [field]: encoded }));
                setDocVersion((current) => current + 1);
                setMessage((kind === 'aadhaar' ? 'Aadhaar' : 'PAN') + ' card photo saved.');
              })}
              onRemove={(kind) => perform(async () => {
                const field = kind === 'aadhaar' ? 'aadhaarPhoto' : 'panPhoto';
                setData(await request('student/profile', { name: data.name, [field]: null }));
                setDocVersion((current) => current + 1);
                setMessage((kind === 'aadhaar' ? 'Aadhaar' : 'PAN') + ' card photo removed.');
              })} />}
            {data?.phone && <section className="student-documents-section" aria-label="Notifications">
              <h3>Notifications</h3>
              <form className="portal-form" onSubmit={(event) => {
                event.preventDefault();
                perform(async () => {
                  const updated = await request('student/whatsapp-reminders', { enabled: !data.whatsappReminders });
                  setData(updated);
                  setMessage(updated.whatsappReminders ? 'WhatsApp reminders enabled.' : 'WhatsApp reminders turned off.');
                });
              }}>
                <p className="portal-muted">WhatsApp membership and fee reminders {data.whatsappReminders ? 'are currently on.' : 'are currently off.'}</p>
                <button className="portal-secondary" disabled={working || busy}>
                  {data.whatsappReminders ? 'Turn off WhatsApp reminders' : 'Enable WhatsApp reminders'}
                </button>
              </form>
            </section>}
            {!data?.phone && !session.phone && (
              <section className="student-documents-section" aria-label="Mobile number">
                <h3>Add mobile number</h3>
                <form className="portal-form" onSubmit={(event) => {
                  event.preventDefault();
                  const phone = new FormData(event.currentTarget).get('phone');
                  perform(async () => setSession(await request('phone', { phone })));
                }}>
                  <PhoneField label="Mobile number" name="phone" autoComplete="tel-national" required />
                  <button className="portal-primary" disabled={working || busy}>Save phone number</button>
                </form>
              </section>
            )}
          </div>
        </section>
        <dialog ref={checkInDialog} className="portal-card student-action-dialog student-check-in-dialog"
          aria-labelledby="student-check-in-dialog-title"
          onClose={() => { if (checkInScan) closeCheckInDialog(); }}
          onCancel={(event) => { if (checkInBusy) event.preventDefault(); }}>
          <header className="dialog-heading">
            <h2 id="student-check-in-dialog-title">{checkInDone ? 'Attendance marked' : 'Mark attendance'}</h2>
            <DialogClose label="Close attendance check-in" disabled={checkInBusy} onClick={closeCheckInDialog} />
          </header>
          <div className="student-check-in-dialog-body">
            {assignment && !seatVacated && (
              <dl className="student-check-in-summary">
                <div><dt>Student</dt><dd>{data?.name}</dd></div>
                <div><dt>Seat</dt><dd>{assignment.seat}</dd></div>
                <div><dt>Shift</dt><dd>{assignment.shift}</dd></div>
                <div><dt>Date</dt><dd>{data?.today ? formatDate(data.today) : 'Today'}</dd></div>
              </dl>
            )}
            {checkInError && <p className="portal-alert" role="alert">{checkInError}</p>}
            {checkInDone ? (
              <div className="student-check-in-done" role="status">
                <p className="portal-message">
                  Present marked for seat <strong>{checkInDone.seat}</strong> ({checkInDone.shift})
                  {checkInDone.checkedInAt && ` at ${timeLabel.format(new Date(checkInDone.checkedInAt))}`}.
                </p>
                <button type="button" className="portal-primary" onClick={closeCheckInDialog}>Done</button>
              </div>
            ) : checkedInToday ? (
              <div className="student-check-in-done" role="status">
                <p className="portal-message">You are already marked present today.</p>
                <button type="button" className="portal-primary" onClick={closeCheckInDialog}>Done</button>
              </div>
            ) : !assignment || seatVacated ? (
              <div className="student-check-in-done">
                <p className="portal-alert" role="alert">An active seat assignment is required to mark attendance.</p>
                <button type="button" className="portal-secondary" onClick={closeCheckInDialog}>Close</button>
              </div>
            ) : !data.membershipPaid ? (
              <div className="student-check-in-done">
                <p className="portal-alert" role="alert">Membership payment must be confirmed before marking attendance.</p>
                <a className="portal-primary" href="#payments" onClick={closeCheckInDialog}>Open payments</a>
              </div>
            ) : (
              <div className="student-check-in-actions">
                <p className="portal-muted">Confirm your seat QR scan to mark today’s attendance.</p>
                <button type="button" className="portal-primary" disabled={checkInBusy} onClick={submitSeatCheckIn}>
                  {checkInBusy ? 'Marking…' : 'Mark attendance'}
                </button>
              </div>
            )}
          </div>
        </dialog>
        <dialog ref={editProfileDialog} className="portal-card student-action-dialog student-profile-dialog" aria-labelledby="student-edit-profile-title"
          onCancel={(event) => { if (working) event.preventDefault(); }}>
          <div className="portal-section-heading student-profile-heading">
            <div>
              <h2 id="student-edit-profile-title">Edit profile</h2>
            </div>
            <DialogClose label="Close edit profile" onClick={() => editProfileDialog.current.close()} disabled={working || busy} />
          </div>
          {failure && <p className="portal-alert" role="alert">{failure}</p>}
          <form className="portal-form" onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            perform(async () => {
              const file = form.get('photo');
              const aadhaarFile = form.get('aadhaarPhoto');
              const panFile = form.get('panPhoto');
              const photo = file?.size ? await photoData(file) : undefined;
              const aadhaarPhoto = aadhaarFile?.size ? await photoData(aadhaarFile, 1024)
                : form.get('removeAadhaar') ? null : undefined;
              const panPhoto = panFile?.size ? await photoData(panFile, 1024)
                : form.get('removePan') ? null : undefined;
              setData(await request('student/profile', {
                name: form.get('name'),
                phone: form.get('phone'),
                email: form.get('email'),
                address: form.get('address'),
                age: Number(form.get('age')),
                emergencyContact: form.get('emergencyContact'),
                photo,
                ...(aadhaarPhoto !== undefined && { aadhaarPhoto }),
                ...(panPhoto !== undefined && { panPhoto }),
              }));
              if (photo !== undefined) setPhotoVersion((current) => current + 1);
              if (aadhaarPhoto !== undefined || panPhoto !== undefined) setDocVersion((current) => current + 1);
              editProfileDialog.current.close();
              setMessage('Profile updated.');
            });
          }}>
            <div className="student-profile-photo">
              <div className="student-profile-avatar">
                <span aria-hidden="true">{data?.name?.trim().charAt(0).toUpperCase()}</span>
                <img key={photoUrl} src={photoUrl} alt="Current Digital ID photo" loading="lazy"
                  onError={(event) => { event.currentTarget.hidden = true; }} />
              </div>
              <label>Digital ID photo
                <small>JPG, JPEG or PNG. Large photos are resized automatically.</small>
                <input className="student-profile-file" name="photo" type="file" accept={photoFileTypes} />
              </label>
            </div>
            <label>Full name<input name="name" autoComplete="name" defaultValue={data?.name} maxLength={80} required /></label>
            <label>Age<input name="age" type="number" min={1} max={120} defaultValue={data?.age} required /></label>
            <label>Contact email<input name="email" type="email" autoComplete="email"
              defaultValue={data?.email || session.email} maxLength={254} required /></label>
            <PhoneField label="Mobile number" name="phone" autoComplete="tel-national" required
              defaultValue={data?.phone || session.phone} />
            <label>Address<textarea name="address" autoComplete="street-address"
              defaultValue={data?.address} rows={2} maxLength={500} required /></label>
            <PhoneField label="Emergency contact number" name="emergencyContact" required mobile={false}
              defaultValue={data?.emergencyContact} />
            <label>Aadhaar card photo <small>{data?.hasAadhaarPhoto ? 'Uploaded — choose a file to replace' : 'JPG, JPEG or PNG (optional)'}</small>
              <input className="student-profile-file" name="aadhaarPhoto" type="file" accept={photoFileTypes} />
              {data?.hasAadhaarPhoto && <span className="student-doc-remove-check"><input type="checkbox" name="removeAadhaar" value="1" /> Remove Aadhaar card photo</span>}
            </label>
            <label>PAN card photo <small>{data?.hasPanPhoto ? 'Uploaded — choose a file to replace' : 'JPG, JPEG or PNG (optional)'}</small>
              <input className="student-profile-file" name="panPhoto" type="file" accept={photoFileTypes} />
              {data?.hasPanPhoto && <span className="student-doc-remove-check"><input type="checkbox" name="removePan" value="1" /> Remove PAN card photo</span>}
            </label>
            <div className="student-profile-footer">
              <button className="portal-secondary" type="button" disabled={working || busy}
                onClick={() => editProfileDialog.current.close()}>Cancel</button>
              <button className="portal-primary" disabled={working || busy}>{working ? 'Saving…' : 'Save profile'}</button>
            </div>
          </form>
        </dialog>
        <dialog ref={receiptDialog} className="portal-card portal-receipt" aria-labelledby="receipt-title">
          {receipt && <>
            <header className="dialog-heading">
              <h2 id="receipt-title">Vision Space payment receipt</h2>
              <DialogClose onClick={() => receiptDialog.current.close()} />
            </header>
            <dl className="student-facts">
              <div><dt>Receipt number</dt><dd>{receipt._id}</dd></div>
              <div><dt>Student</dt><dd>{data.name}</dd></div>
              <div><dt>Date</dt><dd>{formatDate(receipt.date)}</dd></div>
              <div><dt>Amount received</dt><dd>{amountLabel(receipt.amountPaise)}</dd></div>
              <div><dt>Payment method</dt><dd>{receipt.method}</dd></div>
            </dl>
            <div className="receipt-actions">
              <button className="portal-primary" onClick={() => window.print()}>Print receipt</button>
              <ReceiptShare receipt={receipt} studentName={data.name} studentPhone={data.phone} assignment={assignment}
                balancePaise={data.membershipPayment?.balancePaise} />
            </div>
          </>}
        </dialog>
      </>}
    </PortalShell>
  );
}

function activeMembership(assignment, today) {
  return assignment && studentStatus(assignment) === 'approved' &&
    assignment.validFrom <= today && assignment.validUntil >= today;
}

function endingMembership(assignment, today) {
  const cutoff = new Date(Date.parse(today) + 7 * dayMs).toISOString().slice(0, 10);
  return activeMembership(assignment, today) && assignment.validUntil <= cutoff;
}

function outstandingFee(student, today) {
  const { assignment, membershipPayment } = student;
  return studentStatus(assignment) === 'approved' && assignment.validFrom <= today
    ? membershipPayment?.balancePaise ?? 0 : 0;
}

const expiryTags = [
  { id: 'soon', label: '1–3 days', note: 'Includes today', min: 0, max: 3 },
  { id: 'next', label: '4–5 days', note: 'Until expiry', min: 4, max: 5 },
  { id: 'buffer', label: 'Buffer period', note: '1–5 days after expiry', min: -5, max: -1 },
  { id: 'expired', label: 'Expired', note: '6+ days after expiry', min: -Infinity, max: -6 },
];

function OwnerExpiryTags({ students, today, onRenew }) {
  const dialog = useRef(null);
  const [selected, setSelected] = useState(null);
  const daysUntil = ({ assignment }) => (Date.parse(assignment.validUntil) - Date.parse(today)) / dayMs;
  const memberships = students.filter(({ assignment }) => studentStatus(assignment) === 'approved' &&
    assignment.type !== 'floating' && assignment.validFrom <= today && assignment.validUntil >= assignment.validFrom);
  const tags = expiryTags.map((tag) => ({ ...tag, students: memberships
    .filter((student) => {
      const days = daysUntil(student);
      return days >= tag.min && days <= tag.max;
    })
    .sort((a, b) => tag.max < 0 ? daysUntil(b) - daysUntil(a) : daysUntil(a) - daysUntil(b)) }));
  const active = tags.find(({ id }) => id === selected);

  return <section className="portal-card owner-expiry-section" aria-labelledby="owner-expiry-title">
    <h2 id="owner-expiry-title">Membership expiries</h2>
    <div className="owner-expiry-tags">
      {tags.map(({ id, label, note, students }) =>
        <button key={id} type="button" className="owner-expiry-tag" data-expiry={id} aria-haspopup="dialog"
          onClick={() => { setSelected(id); dialog.current.showModal(); }}>
          <span><strong>{label}</strong><small>{note}</small></span>
          <b>{students.length}</b>
        </button>)}
    </div>
    <dialog ref={dialog} className="portal-card student-action-dialog owner-expiry-dialog"
      aria-labelledby="owner-expiry-list-title">
      <header className="dialog-heading">
        <div><h2 id="owner-expiry-list-title">{active?.label ?? 'Membership expiries'}</h2>
          {active && <p className="portal-muted">{active.note} · {active.students.length} {active.students.length === 1 ? 'student' : 'students'}</p>}
        </div>
        <DialogClose onClick={() => dialog.current.close()} />
      </header>
      {active?.students.length ? <ul className="owner-expiry-list">
        {active.students.map(({ _id, name, assignment, renewalRequestedAt }) => <li key={_id}>
          <span className="portal-student-initial" aria-hidden="true">{name?.trim().charAt(0).toUpperCase()}</span>
          <div><strong>{name}</strong>
            <small>{assignment.branch} · Seat {assignment.seat} · Expiry <time dateTime={assignment.validUntil}>{formatDate(assignment.validUntil)}</time></small>
            {renewalRequestedAt && <small className="owner-expiry-request">Renewal requested</small>}
          </div>
          <button type="button" className="portal-secondary" aria-label={`Renew ${name}`} onClick={() => {
            dialog.current.close();
            onRenew(_id);
          }}>Renew</button>
        </li>)}
      </ul> : <p className="portal-muted">No students in this group.</p>}
    </dialog>
  </section>;
}

function OwnerHome({ data, seatCount, reviewStudent, renewStudent }) {
  const { students, today, collections } = data;
  const recent = weekDays(today).reverse().map((day) => ({
    day,
    total: collections.filter(({ _id }) => _id.date === day)
      .reduce((sum, { amountPaise }) => sum + amountPaise, 0),
  }));
  const todayTotal = recent.at(-1).total;
  const weekTotal = recent.reduce((sum, { total }) => sum + total, 0);
  const outstanding = students.reduce((total, student) => total + outstandingFee(student, today), 0);
  const peak = Math.max(1, ...recent.map(({ total }) => total));
  const todayPayments = collections.filter(({ _id }) => _id.date === today);
  const paymentCount = todayPayments.reduce((sum, { count }) => sum + count, 0);
  const active = students.filter(({ assignment }) => assignment && assignment.state !== 'vacated' &&
    assignment.validFrom <= today && assignment.validUntil >= today);
  const occupied = new Set(active.map(({ assignment }) =>
    seatKey(assignment.branch, assignment.floor ?? defaultSeatFloor, assignment.seat))).size;
  const pending = students.filter(({ assignment }) => !assignment);
  const ending = active.filter(({ assignment }) => endingMembership(assignment, today))
    .sort((a, b) => a.assignment.validUntil.localeCompare(b.assignment.validUntil));
  const requested = students.filter(({ assignment, renewalRequestedAt }) =>
    studentStatus(assignment) === 'approved' && renewalRequestedAt)
    .sort((a, b) => a.renewalRequestedAt.localeCompare(b.renewalRequestedAt));
  const followUps = [...requested, ...pending, ...ending.filter(({ renewalRequestedAt }) => !renewalRequestedAt)].slice(0, 5);

  return (
    <section className="owner-home" aria-labelledby="owner-home-title">
      <header className="student-id-intro workspace-heading">
        <h1 id="owner-home-title">Library overview</h1>
        <p><time dateTime={today}>{formatDate(today)}</time></p>
      </header>
      <OwnerExpiryTags students={students} today={today} onRenew={renewStudent} />
      <div className="owner-home-grid">
        <article className="owner-collections">
          <div className="owner-collections-heading">
            <div><h2>Collected today</h2><strong>{amountLabel(todayTotal)}</strong></div>
            <span>7-day total · {amountLabel(weekTotal)}</span>
          </div>
          <div className="owner-collection-bars" role="group" aria-label="Daily collections">
            {recent.map(({ day, total }) => <div key={day} className="owner-collection-day"
              data-today={day === today} title={amountLabel(total)}>
              <span className="owner-collection-track" aria-hidden="true">
                <span style={{ height: `${total / peak * 100}%` }} />
              </span>
              <span>{weekdayLabel.format(new Date(day + 'T00:00:00Z'))}</span>
              <span className="sr-only">{amountLabel(total)}</span>
            </div>)}
          </div>
          <div className="owner-collection-foot">
            <span>{paymentCount} {paymentCount === 1 ? 'payment' : 'payments'}</span>
            <span>{[...todayPayments.reduce((methods, { _id, count }) =>
              methods.set(_id.method, (methods.get(_id.method) ?? 0) + count), new Map())]
              .map(([method, count]) => `${count} ${method}`).join(' · ')}</span>
          </div>
        </article>
        <div className="owner-home-side">
          <div className="owner-metrics">
            <a className="portal-card" href="#bookings"><h2>Seats filled</h2>
              <strong>{occupied}{seatCount !== null && <small> / {seatCount}</small>}</strong>
              {seatCount > 0 && <progress aria-label="Seats filled" value={occupied} max={seatCount} />}
            </a>
            <a className="portal-card" href="#students"><h2>Fees pending</h2><strong>{amountLabel(outstanding)}</strong></a>
            <a className="portal-card" href="#students"><h2>Pending approvals</h2><strong>{pending.length}</strong></a>
            <a className="portal-card" href="#students"><h2>Expiring in 7 days</h2><strong>{ending.length}</strong></a>
          </div>
          <section className="portal-card owner-actions" aria-labelledby="owner-actions-title">
            <h2 id="owner-actions-title">Quick actions</h2>
            <div className="owner-shortcuts">
              {[['bookings', 'Book seat'], ['students', 'Collect fee', 'fees'], ['enquiries', 'Enquiries'], ['finance', 'Finance']]
                .map(([id, label, icon]) => <a key={id} href={'#' + id}><span><PortalIcon name={icon ?? id} /></span>{label}</a>)}
            </div>
          </section>
        </div>
      </div>
      <section className="portal-card owner-follow-ups" aria-labelledby="owner-follow-up-title">
        <div className="portal-section-heading">
          <h2 id="owner-follow-up-title">Needs you today</h2><a href="#students">See all</a>
        </div>
        {followUps.length ? <ul>
          {followUps.map(({ _id, name, assignment, renewalRequestedAt }) => <li key={_id}>
            <a href="#students" onClick={(event) => {
              if (renewalRequestedAt) {
                event.preventDefault();
                renewStudent(_id);
              } else reviewStudent(_id);
            }}>
              <span className="portal-student-initial" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
              <span><strong>{name}</strong><small>{assignment
                ? `Seat ${assignment.seat} · Expiry ${formatDate(assignment.validUntil)}`
                : 'Waiting for seat assignment'}</small></span>
              <span className={`portal-student-status portal-student-status--${assignment ? 'reserved' : 'pending'}`}>
                {renewalRequestedAt ? 'Renewal requested' : assignment ? 'Expiring soon' : 'Pending approval'}
              </span>
            </a>
          </li>)}
        </ul> : <p className="portal-muted">No pending registrations or memberships ending in the next seven days.</p>}
      </section>
    </section>
  );
}

function RenewalDurationsCard({ renewalMonths, renewalPrices = {}, working, onSave }) {
  const [selected, setSelected] = useState(() => new Set(renewalMonths));
  const [prices, setPrices] = useState(() => Object.fromEntries(
    Object.entries(renewalPrices ?? {}).map(([k, v]) => [k, rupeeInput(v)]),
  ));
  const [draftMonth, setDraftMonth] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftError, setDraftError] = useState('');

  useEffect(() => {
    setSelected(new Set(renewalMonths));
  }, [renewalMonths.join(',')]);

  useEffect(() => {
    setPrices(Object.fromEntries(Object.entries(renewalPrices ?? {}).map(([k, v]) => [k, rupeeInput(v)])));
  }, [JSON.stringify(renewalPrices ?? {})]);

  const ordered = [...selected].sort((a, b) => a - b);

  function toggle(month) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(month)) next.delete(month);
      else next.add(month);
      return next;
    });
  }

  function addManualMembership() {
    const num = Number(draftMonth);
    if (!Number.isInteger(num) || num < 1 || num > 12) {
      setDraftError('Enter whole months between 1 and 12.');
      return;
    }
    const priceText = draftPrice.trim();
    if (priceText && (!Number.isFinite(Number(priceText)) || Number(priceText) <= 0)) {
      setDraftError('Enter a valid price above 0.');
      return;
    }
    setDraftError('');
    setSelected((current) => new Set(current).add(num));
    if (priceText) {
      setPrices((current) => ({ ...current, [String(num)]: priceText }));
    }
    setDraftMonth('');
    setDraftPrice('');
  }

  const pricePayload = Object.fromEntries(
    ordered.map((m) => [String(m), prices[String(m)] ?? '']).filter(([, v]) => String(v).trim() !== ''),
  );

  return (
    <section className="portal-card settings-card" aria-labelledby="membership-settings-title">
      <div className="settings-card-head">
        <div>
          <h2 id="membership-settings-title">Membership plans</h2>
          <p className="portal-muted">Tap quick durations or manually add a plan with months and price (₹).</p>
        </div>
      </div>
      <form className="portal-form settings-card-form" onSubmit={onSave}>
        <input type="hidden" name="renewalMonths" value={ordered.join(', ')} />
        <input type="hidden" name="renewalPrices" value={JSON.stringify(pricePayload)} />

        <div className="settings-month-chips" role="group" aria-label="Quick durations">
          {[1, 2, 3, 4, 6, 12].map((month) => {
            const active = selected.has(month);
            return (
              <button key={month} type="button" className="settings-month-chip"
                aria-pressed={active} disabled={working} onClick={() => toggle(month)}>
                {month} {month === 1 ? 'month' : 'months'}
              </button>
            );
          })}
        </div>

        <div className="settings-add-plan-row">
          <div className="settings-plan-field">
            <span className="settings-plan-label">Months (1–12)</span>
            <input type="number" inputMode="numeric" min="1" max="12" step="1"
              placeholder="e.g. 5" value={draftMonth} disabled={working}
              onChange={(event) => { setDraftMonth(event.target.value); setDraftError(''); }}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addManualMembership(); } }} />
          </div>
          <div className="settings-plan-field">
            <span className="settings-plan-label">Price (₹)</span>
            <div className="settings-duration-price-input">
              <span aria-hidden="true">₹</span>
              <input type="number" inputMode="decimal" min="0.01" max="9999999.99" step="0.01"
                placeholder="Optional" value={draftPrice} disabled={working}
                onChange={(event) => { setDraftPrice(event.target.value); setDraftError(''); }}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addManualMembership(); } }} />
            </div>
          </div>
          <button type="button" className="portal-secondary settings-add-plan-btn" disabled={working} onClick={addManualMembership}>
            + Add plan
          </button>
        </div>
        {draftError && <small className="picker-error" role="alert">{draftError}</small>}

        {ordered.length > 0 ? (
          <ul className="settings-plan-list" aria-label="Configured membership plans">
            {ordered.map((month) => (
              <li key={month} className="settings-plan-item">
                <strong>{month} {month === 1 ? 'month' : 'months'}</strong>
                <div className="settings-duration-price-input settings-duration-price-input--inline">
                  <span aria-hidden="true">₹</span>
                  <input type="number" inputMode="decimal" min="0.01" max="9999999.99" step="0.01"
                    aria-label={`Price for ${month} ${month === 1 ? 'month' : 'months'}`}
                    placeholder="Manual fee" disabled={working}
                    value={prices[String(month)] ?? ''}
                    onChange={(event) => setPrices((current) => ({ ...current, [String(month)]: event.target.value }))} />
                </div>
                <button type="button" className="settings-plan-remove" disabled={working}
                  title={`Remove ${month} ${month === 1 ? 'month' : 'months'}`}
                  aria-label={`Remove ${month} ${month === 1 ? 'month' : 'months'}`}
                  onClick={() => toggle(month)}>×</button>
              </li>
            ))}
          </ul>
        ) : (
          <small className="portal-muted">No quick plans added yet — custom dates &amp; manual fee only.</small>
        )}

        <div className="settings-card-footer">
          <button className="portal-primary" disabled={working}>Save membership plans</button>
        </div>
      </form>
    </section>
  );
}

function BranchShiftSettings({ branches, shifts, shiftDefaults, request, onSaved, onDeleted }) {
  const [chosenBranch, setBranch] = useState('');
  const [editor, setEditor] = useState('');
  const [draftShift, setDraftShift] = useState('');
  const [customName, setCustomName] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [allBranches, setAllBranches] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [forceDelete, setForceDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const dialog = useRef(null);
  const branch = branches.includes(chosenBranch) ? chosenBranch : branches[0] ?? '';
  const byShift = new Map(shiftDefaults.filter((entry) => entry.branch.toLowerCase() === branch.toLowerCase())
    .map((entry) => [entry.shift, entry]));
  const saved = sortShifts([...byShift.keys()]).map((shift) => byShift.get(shift));
  const presetAvailable = sortShifts(shifts).filter((shift) => allBranches || !byShift.has(shift));
  const creating = editor === 'new';
  const usingCustomNew = creating && draftShift === '__custom__';
  const selectedPreset = creating ? (draftShift === '__custom__' ? '' : (presetAvailable.includes(draftShift) ? draftShift : presetAvailable[0] ?? '__custom__')) : editor;
  const formShift = creating ? (selectedPreset === '__custom__' ? customName.trim() : selectedPreset) : renameDraft.trim();
  const setting = creating ? byShift.get(formShift) : byShift.get(editor);
  const isFullDay = (creating ? selectedPreset : editor) === fullDayShift && formShift === fullDayShift;

  useEffect(() => {
    if (editor && !dialog.current.open) dialog.current.showModal();
  }, [editor]);

  function open(mode) {
    setFailure('');
    setAllBranches(false);
    setConfirmDelete(false);
    setForceDelete(false);
    setCustomName('');
    setRenameDraft(mode === 'new' ? '' : mode);
    setDraftShift(mode === 'new' && !presetAvailable.length ? '__custom__' : '');
    setEditor(mode);
  }

  async function save(event) {
    event.preventDefault();
    if (!formShift) {
      setFailure('Enter a shift name.');
      return;
    }
    const raw = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setFailure('');
    try {
      const payload = {
        ...raw,
        shift: formShift,
        ...(!creating && editor !== formShift ? { previousShift: editor } : {}),
        ...(allBranches ? { allBranches: true } : { branch }),
      };
      const result = await request('owner/branch-shift-defaults', payload);
      onSaved(result);
      dialog.current.close();
    } catch (error) {
      setFailure(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeShift(force = false) {
    setSaving(true);
    setFailure('');
    try {
      const result = await request('owner/branch-shift-defaults/delete', {
        shift: editor,
        ...(allBranches ? { allBranches: true } : { branch }),
        ...(force ? { force: true } : {}),
      });
      onDeleted?.(result);
      dialog.current.close();
    } catch (error) {
      setFailure(error.message);
      if (/active booking/i.test(error.message)) setForceDelete(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="portal-card settings-card settings-shifts-card" aria-labelledby="branch-shifts-title">
      <div className="settings-card-head settings-shifts-head">
        <div>
          <h2 id="branch-shifts-title">Shifts</h2>
          <p className="portal-muted">
            {branch ? `Configured shift timings for ${branch}.` : 'Set timings for each shift.'}
          </p>
        </div>
        {branches.length > 0 && (
          <div className="settings-shifts-toolbar">
            {branches.length > 1 && (
              <select className="settings-branch-select" aria-label="Choose branch admin" value={branch}
                onChange={(event) => setBranch(event.target.value)}>
                {branches.map((name) => <option key={name}>{name}</option>)}
              </select>
            )}
            <button className="portal-primary" type="button" onClick={() => open('new')} aria-haspopup="dialog">
              + Add shift
            </button>
          </div>
        )}
      </div>

      {!branches.length ? (
        <p className="portal-muted">Add a branch admin under <a href="#branches">Branch Admin</a> first to set up shifts.</p>
      ) : saved.length ? (
        <div className="settings-shift-cards">
          {saved.map((entry) => (
            <article key={entry.shift} className="settings-shift-item">
              <div className="settings-shift-item-top">
                <span className="shift-pill" data-shift-color={shiftColorKey(entry.shift)}>
                  {shiftDisplayName(entry.shift)}
                </span>
                <div className="settings-shift-item-actions">
                  <button className="settings-shift-edit-btn" type="button"
                    title={`Edit ${entry.shift} shift`} aria-label={`Edit ${entry.shift} shift`}
                    onClick={() => open(entry.shift)}>
                    <ActionIcon name="edit" /> Edit
                  </button>
                  <button className="settings-shift-edit-btn ui-danger" type="button"
                    title={`Delete ${entry.shift} shift`} aria-label={`Delete ${entry.shift} shift`}
                    onClick={() => { open(entry.shift); setConfirmDelete(true); }}>
                    <ActionIcon name="delete" />
                  </button>
                </div>
              </div>
              <div className="settings-shift-item-meta">
                <span>{shiftHours(entry.shift, entry)}</span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="portal-muted settings-empty-note">No shifts added yet for {branch}. Click <strong>+ Add shift</strong> to create your first shift.</p>
      )}

      <dialog className="portal-card student-action-dialog" ref={dialog} aria-labelledby="branch-shift-dialog-title"
        onClose={() => { setEditor(''); setConfirmDelete(false); setForceDelete(false); }} onCancel={(event) => { if (saving) event.preventDefault(); }}>
        <header className="dialog-heading">
          <h2 id="branch-shift-dialog-title">{creating ? 'Add shift' : confirmDelete ? `Delete ${shiftDisplayName(editor)}?` : `Edit ${shiftDisplayName(editor)}`}</h2>
          <DialogClose disabled={saving} onClick={() => dialog.current.close()} />
        </header>
        {editor && !confirmDelete && <form key={editor} className="portal-form branch-shift-editor" onSubmit={save}>
          {failure && <p className="portal-alert" role="alert">{failure}</p>}
          {branches.length > 1 && (
            <label>Apply to<select value={allBranches ? 'all' : 'branch'} disabled={saving}
              onChange={(event) => setAllBranches(event.target.value === 'all')}>
              <option value="branch">{branch}</option>
              <option value="all">All branch admins</option>
            </select></label>
          )}
          {allBranches && <p className="portal-muted">Existing settings for this shift will be updated in every branch admin.</p>}
          {creating ? <>
            <label>Shift<select value={selectedPreset === '__custom__' || usingCustomNew ? '__custom__' : selectedPreset} disabled={saving}
              onChange={(event) => setDraftShift(event.target.value)}>
              {presetAvailable.map((name) => <option key={name} value={name}>{shiftDisplayName(name)}</option>)}
              <option value="__custom__">Custom shift name…</option>
            </select></label>
            {(selectedPreset === '__custom__' || usingCustomNew) && (
              <label>Custom shift name
                <input value={customName} onChange={(e) => setCustomName(e.target.value)}
                  maxLength={60} placeholder="e.g. Semi, Early Bird, Morning A" required autoFocus />
              </label>
            )}
          </> : (
            <label>Shift name
              <input value={renameDraft} onChange={(e) => setRenameDraft(e.target.value)}
                maxLength={60} placeholder="e.g. Morning, Semi, Day Batch" required />
            </label>
          )}
          <fieldset key={isFullDay ? 'full-day' : 'timed'} className="branch-shift-fields" disabled={saving}>
            {!isFullDay ? <div className="branch-shift-times">
              <ShiftTimePicker label="Start time" name="start" defaultValue={setting?.start} required />
              <ShiftTimePicker label="End time" name="end" defaultValue={setting?.end} required />
            </div> : <p className="portal-muted">24-hour full day shift — no start or end time needed.</p>}
          </fieldset>
          <div className="branch-shift-toolbar">
            {!creating && (
              <button className="portal-secondary ui-danger branch-shift-delete-trigger" type="button" disabled={saving}
                onClick={() => { setFailure(''); setForceDelete(false); setConfirmDelete(true); }}>
                <ActionIcon name="delete" /> Delete
              </button>
            )}
            <button className="portal-secondary" type="button" disabled={saving} onClick={() => dialog.current.close()}>Cancel</button>
            <button className="portal-primary" disabled={saving || !formShift}>
              {saving ? 'Saving…' : allBranches ? 'Save to all' : creating ? 'Create shift' : 'Save changes'}
            </button>
          </div>
        </form>}
        {editor && confirmDelete && <div className="portal-form branch-shift-editor">
          {failure && <p className="portal-alert" role="alert">{failure}</p>}
          <p>Delete <strong>{shiftDisplayName(editor)}</strong> from {allBranches ? 'all branch admins' : <strong>{branch}</strong>}?</p>
          {branches.length > 1 && (
            <label>Delete from<select value={allBranches ? 'all' : 'branch'} disabled={saving}
              onChange={(event) => { setAllBranches(event.target.value === 'all'); setForceDelete(false); setFailure(''); }}>
              <option value="branch">{branch}</option>
              <option value="all">All branch admins</option>
            </select></label>
          )}
          <p className="portal-muted">Existing student history and payment receipts remain safe.</p>
          <div className="branch-shift-toolbar">
            <button className="portal-secondary" type="button" disabled={saving} onClick={() => { setFailure(''); setForceDelete(false); setConfirmDelete(false); }}>Back</button>
            <button className="portal-primary ui-danger" type="button" disabled={saving} onClick={() => removeShift(forceDelete)}>
              <ActionIcon name="delete" />{saving ? 'Deleting…' : forceDelete ? 'Delete anyway' : 'Confirm delete'}
            </button>
          </div>
        </div>}
      </dialog>
    </section>
  );
}

function createEmptyCustomField() {
  return {
    id: 'f_' + Math.random().toString(36).slice(2, 10),
    label: '',
    type: 'text',
    placeholder: '',
    required: false,
    enabled: true,
    optionsText: '',
  };
}

function buildBuilderFields(settings) {
  return resolvedRegistrationFields(settings).map((field) => ({
    ...field,
    system: Boolean(field.system || coreRegistrationIds.has(field.id)),
    locked: Boolean(field.locked || field.id === 'name' || field.id === 'email'),
    enabled: field.enabled !== false,
    optionsText: Array.isArray(field.options) ? field.options.join('\n') : '',
  }));
}

function RegistrationSettings({ settings, request, working, onSaved }) {
  const dialog = useRef(null);
  const [fields, setFields] = useState(() => buildBuilderFields(settings));
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const savedFields = buildBuilderFields(settings);
  const savedVisibleCount = savedFields.filter((field) => field.enabled).length;
  const savedCustomCount = savedFields.filter((field) => !field.system).length;
  const customCount = fields.filter((field) => !field.system).length;
  const busy = working || saving;

  function openDialog() {
    setFields(buildBuilderFields(settings));
    setFailure('');
    dialog.current?.showModal();
  }

  function updateField(index, patch) {
    setFields((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  }

  function moveField(index, direction) {
    setFields((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeField(index) {
    setFields((current) => current.filter((item, i) => i !== index || item.system));
  }

  async function submitForm(event) {
    event.preventDefault();
    setSaving(true);
    setFailure('');
    try {
      const result = await request('owner/registration-settings', {
        customFields: fields.map(({ id, label, type, placeholder, required, enabled, optionsText, system, locked }) => ({
          id,
          label,
          type,
          placeholder,
          required: locked ? true : required,
          enabled: locked ? true : enabled,
          system,
          locked,
          options: !system && registrationOptionTypes.has(type)
            ? optionsText.split(/[\n,]/).map((opt) => opt.trim()).filter(Boolean)
            : [],
        })),
      });
      dialog.current?.close();
      onSaved(result);
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setSaving(false);
    }
  }

  return <section className="portal-card reg-builder-card" aria-labelledby="registration-settings-title">
    <div className="reg-builder-heading">
      <div>
        <h2 id="registration-settings-title">Registration form</h2>
        <p className="portal-muted">
          {savedVisibleCount} of {savedFields.length} fields visible · {savedCustomCount}/30 custom fields.
          Customize the Join QR and student registration forms.
        </p>
      </div>
      <button type="button" className="portal-primary" aria-haspopup="dialog" disabled={busy} onClick={openDialog}>
        <ActionIcon name="edit" />Edit registration form
      </button>
    </div>
    <dialog ref={dialog} className="portal-card student-action-dialog reg-builder-dialog"
      aria-labelledby="reg-builder-dialog-title"
      onCancel={(event) => { if (busy) event.preventDefault(); else setFailure(''); }}>
      <header className="dialog-heading">
        <div>
          <h2 id="reg-builder-dialog-title">Registration form builder</h2>
          <p className="portal-muted">{fields.length} total · {customCount}/30 custom</p>
        </div>
        <DialogClose disabled={busy} onClick={() => { setFailure(''); dialog.current?.close(); }} />
      </header>
      <form className="portal-form reg-builder-form" onSubmit={submitForm}>
        {failure && <p className="portal-alert" role="alert">{failure}</p>}
        <div className="reg-builder-list">
          {fields.map((field, index) => {
            const isCore = Boolean(field.system);
            const isLocked = Boolean(field.locked);
            const needsOptions = !isCore && registrationOptionTypes.has(field.type);
            const showPlaceholder = !['radio', 'checkbox', 'date', 'file'].includes(field.type) &&
              field.id !== 'phone' && field.id !== 'emergencyContact';
            return <article key={field.id} className={`reg-builder-item${field.enabled ? '' : ' is-disabled'}`}>
              <header className="reg-builder-item-head">
                <span className="reg-builder-badge">#{index + 1}</span>
                {isCore && <span className="reg-builder-core-badge">{isLocked ? 'Required core' : 'Core'}</span>}
                <label className="reg-builder-enable">
                  <input type="checkbox" checked={isLocked ? true : field.enabled} disabled={busy || isLocked}
                    onChange={(event) => updateField(index, { enabled: event.target.checked })} />
                  <span>{field.enabled ? 'Visible' : 'Hidden'}</span>
                </label>
                <div className="reg-builder-item-actions">
                  <button type="button" className="portal-secondary portal-icon-button" disabled={busy || index === 0}
                    title="Move up" aria-label={`Move field ${index + 1} up`} onClick={() => moveField(index, -1)}>↑</button>
                  <button type="button" className="portal-secondary portal-icon-button" disabled={busy || index === fields.length - 1}
                    title="Move down" aria-label={`Move field ${index + 1} down`} onClick={() => moveField(index, 1)}>↓</button>
                  {!isCore && <button type="button" className="portal-secondary ui-danger portal-icon-button" disabled={busy}
                    title="Delete field" aria-label={`Delete field ${index + 1}`} onClick={() => removeField(index)}>
                    <ActionIcon name="delete" />
                  </button>}
                </div>
              </header>
              <div className="reg-builder-item-grid">
                <label>Field label
                  <input type="text" maxLength={80} value={field.label} required disabled={busy}
                    placeholder="e.g. Father's name, College, Study goal"
                    onChange={(event) => updateField(index, { label: event.target.value })} />
                </label>
                <label>Field type
                  {isCore ? (
                    <input type="text" value={registrationFieldTypeLabels[field.type] ?? field.type} readOnly disabled />
                  ) : (
                    <select value={field.type} disabled={busy}
                      onChange={(event) => updateField(index, { type: event.target.value })}>
                      {registrationFieldTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  )}
                </label>
                <label>Requirement
                  <select value={String(isLocked ? true : field.required)} disabled={busy || isLocked}
                    onChange={(event) => updateField(index, { required: event.target.value === 'true' })}>
                    <option value="false">Optional</option>
                    <option value="true">Required</option>
                  </select>
                </label>
                {showPlaceholder && <label className="reg-builder-wide">Placeholder (optional)
                  <input type="text" maxLength={120} value={field.placeholder ?? ''} disabled={busy}
                    placeholder="Hint shown inside the field"
                    onChange={(event) => updateField(index, { placeholder: event.target.value })} />
                </label>}
                {needsOptions && <label className="reg-builder-wide">
                  {field.type === 'checkbox' ? 'Options (optional — leave blank for single Yes/No checkbox)' : 'Options (one per line or comma-separated)'}
                  <textarea rows={2} value={field.optionsText} disabled={busy}
                    required={field.type === 'select' || field.type === 'radio'}
                    placeholder={field.type === 'checkbox' ? 'e.g. Morning, Evening (or blank for Yes/No)' : 'e.g.\nOption 1\nOption 2\nOption 3'}
                    onChange={(event) => updateField(index, { optionsText: event.target.value })} />
                </label>}
              </div>
            </article>;
          })}
        </div>
        <div className="reg-builder-footer">
          <button type="button" className="portal-secondary" disabled={busy || customCount >= 30}
            onClick={() => setFields((current) => [...current, { ...createEmptyCustomField(), system: false, locked: false }])}>
            <ActionIcon name="add" />Add field
          </button>
          <div className="reg-builder-footer-actions">
            <button type="button" className="portal-secondary" disabled={busy}
              onClick={() => { setFailure(''); dialog.current?.close(); }}>Cancel</button>
            <button className="portal-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save registration form'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  </section>;
}

export function StudentAdmin({ request, onSignOut, busy, error, session, setSession }) {
  const isOwner = !session?.role || session.role === 'superadmin';
  const permissions = session?.permissions ?? [];
  const can = (permission) => isOwner || permissions.includes(permission);
  const lockedBranch = !isOwner ? (session?.branch || '') : '';
  const [data, setData] = useState(null);
  const renewalMonths = data?.renewalMonths ?? defaultRenewalMonths;
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [seats, setSeats] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [studentFocus, setStudentFocus] = useState(null);
  const [renewalFocus, setRenewalFocus] = useState(null);
  const [selectedBranch, setSelectedBranch] = useState(() => isOwner ? (sessionStorage.getItem('vs_owner_branch') || '') : '');
  const branch = lockedBranch || selectedBranch;
  const setBranch = (value) => {
    if (lockedBranch) return;
    setSelectedBranch(value);
    if (value) sessionStorage.setItem('vs_owner_branch', value);
    else sessionStorage.removeItem('vs_owner_branch');
  };
  const [financeFilterTarget, setFinanceFilterTarget] = useState(null);
  const [collectionsRevision, setCollectionsRevision] = useState(0);
  const [settingsTab, setSettingsTab] = useState(() => {
    const [section, subview] = location.hash.slice(1).split('/');
    if (section === 'settings' && ['general', 'communications', 'website'].includes(subview)) return subview;
    return sessionStorage.getItem('vs_settings_tab') || 'general';
  });
  const selectSettingsTab = (id) => {
    setSettingsTab(id);
    sessionStorage.setItem('vs_settings_tab', id);
    const nextHash = id === 'website'
      ? `#settings/website/${sessionStorage.getItem('vs_website_part') || 'banner'}`
      : `#settings/${id}`;
    history.replaceState(null, '', nextHash);
  };
  const branches = [...new Set([...(data?.branches ?? []), ...(seats ?? []).map((seat) => seat.branch)])].sort((a, b) => a.localeCompare(b));
  const inBranch = (name) => !branch || name?.toLowerCase() === branch.toLowerCase();
  const visibleBranches = branches.filter(inBranch);
  const visibleStudents = branch ? data?.students.filter(({ assignment, intakeBranch }) => inBranch(assignment?.branch ?? intakeBranch)) : data?.students;
  const seatCount = seats && (branch ? seats.filter((seat) => inBranch(seat.branch)).length : seats.length);
  const canLoadWorkspace = isOwner || permissions.length > 0;
  const canViewStudents = can('students');
  const canViewRenewals = can('home') || can('students');
  const canViewSeats = can('seats') || can('students');
  const canViewGeneralSettings = can('membershipSettings') || can('shiftSettings') || can('settings');
  const canViewCommsSettings = can('registrationSettings') || can('whatsappSettings');
  const canViewWebsiteSettings = can('websiteSettings');
  const availableSettingsTabs = [
    ...(canViewGeneralSettings ? [['general', 'General & Shifts']] : []),
    ...((!isOwner || !branch) && canViewCommsSettings ? [['communications', 'Registration & WhatsApp']] : []),
    ...((!isOwner || !branch) && canViewWebsiteSettings ? [['website', 'Public Website']] : []),
  ];
  const activeSettingsTab = availableSettingsTabs.some(([id]) => id === settingsTab)
    ? settingsTab : availableSettingsTabs[0]?.[0] ?? 'general';

  useEffect(() => {
    if (isOwner || !setSession) return;
    let active = true;
    async function syncSession() {
      try {
        const latest = await request('staff/session');
        if (active && latest) setSession(latest);
      } catch {
        // Keep current session until next refresh.
      }
    }
    const timer = window.setInterval(syncSession, 15_000);
    window.addEventListener('focus', syncSession);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', syncSession);
    };
  }, [isOwner, request, setSession]);

  useEffect(() => {
    if (!canLoadWorkspace) {
      setData(null);
      return;
    }
    request('owner/students').then(setData).catch((problem) => setFailure(problem.message));
  }, [request, canLoadWorkspace]);

  useEffect(() => {
    let active = true;
    let refreshing = false;

    async function refreshStudents() {
      if (!canViewStudents || refreshing || document.hidden || location.hash !== '#students') return;
      refreshing = true;
      try {
        const { students, today } = await request('owner/students');
        if (active) setData((current) => {
          if (!current) return current;
          if (today !== current.today) return { ...current, today, students };
          const existing = new Set(current.students.map(({ _id }) => _id));
          const added = students.filter(({ _id }) => !existing.has(_id));
          return added.length ? { ...current, students: [...added, ...current.students] } : current;
        });
      } catch {
        // The next refresh will retry while the directory stays open.
      } finally {
        refreshing = false;
      }
    }

    const timer = window.setInterval(refreshStudents, 15_000);
    window.addEventListener('hashchange', refreshStudents);
    document.addEventListener('visibilitychange', refreshStudents);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('hashchange', refreshStudents);
      document.removeEventListener('visibilitychange', refreshStudents);
    };
  }, [request]);

  useEffect(() => {
    if (!collectionsRevision) return;
    let active = true;
    request('owner/collections').then((report) => {
      if (active) setData((current) => current && { ...current, ...report });
    }).catch((problem) => { if (active) setFailure(problem.message); });
    return () => { active = false; };
  }, [collectionsRevision, request]);

  useEffect(() => {
    let active = true;
    let loading = false;
    async function refreshRenewalRequests() {
      if (!canViewRenewals || loading || document.hidden || !['', '#home'].includes(location.hash)) return;
      loading = true;
      try {
        const { students, today } = await request('owner/renewal-requests');
        if (!active) return;
        const pending = new Map(students.map((student) => [student._id, student]));
        setData((current) => {
          if (!current) return current;
          let changed = current.today !== today;
          const updated = current.students.map((student) => {
            const incoming = pending.get(student._id);
            if (incoming && (incoming.assignment?.validFrom !== student.assignment?.validFrom ||
                incoming.assignment?.validUntil !== student.assignment?.validUntil)) return student;
            const renewalRequestedAt = incoming?.renewalRequestedAt;
            if (student.renewalRequestedAt === renewalRequestedAt) return student;
            changed = true;
            return { ...student, renewalRequestedAt };
          });
          return changed ? { ...current, today, students: updated } : current;
        });
      } catch {
        // Retry while the owner dashboard is open.
      } finally {
        loading = false;
      }
    }
    const timer = window.setInterval(refreshRenewalRequests, 15_000);
    window.addEventListener('hashchange', refreshRenewalRequests);
    document.addEventListener('visibilitychange', refreshRenewalRequests);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('hashchange', refreshRenewalRequests);
      document.removeEventListener('visibilitychange', refreshRenewalRequests);
    };
  }, [request]);

  async function handle(event, path, onSuccess) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setWorking(true);
    setFailure('');
    setMessage('');
    try {
      if (path === 'owner/registration-settings') values.extraRequired = values.extraRequired === 'true';
      if (path === 'owner/whatsapp-settings') {
        for (const field of ['expiryDays', 'feeDays', 'hour']) values[field] = Number(values[field]);
        for (const field of ['expiryEnabled', 'feeEnabled']) values[field] = values[field] === 'true';
      }
      const result = typeof path === 'function' ? await path(values) : await request(path, values);
      onSuccess(result, form);
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setWorking(false);
    }
  }

  function updateStudent(student) {
    setData((current) => current && ({
      ...current,
      students: current.students.map((entry) => entry._id === student._id ? student : entry),
    }));
  }

  function removeStudent(id) {
    setData((current) => {
      if (!current) return current;
      const students = current.students.filter((entry) => entry._id !== id);
      return { ...current, students };
    });
    setSelectedStudentId((current) => (current === id ? null : current));
    setStudentFocus((current) => (current === id ? null : current));
    setRenewalFocus((current) => (current === id ? null : current));
    refreshCollections();
  }

  function showStudentInList(id) {
    setSelectedStudentId(id);
    setStudentFocus(id);
  }

  function renewStudent(id) {
    setFailure('');
    setMessage('');
    setStudentFocus(null);
    setSelectedStudentId(id);
    setRenewalFocus(id);
    location.hash = 'students';
  }

  function refreshCollections() {
    setCollectionsRevision((revision) => revision + 1);
  }

  function renderBranchFilter(section) {
    if (!isOwner) return null;
    if (section === 'finance' && data) return <div ref={setFinanceFilterTarget} />;
    return <BranchFilter value={branch} onChange={setBranch} options={[
      ['', 'All branch admins'],
      ...branches.map((name) => [name, name]),
      ...(branch && !branches.includes(branch) ? [[branch, branch]] : []),
    ]} />;
  }

  const navigation = [
    ...(can('home') ? [['home', 'Home']] : []),
    ...(can('branches') ? [['branches', 'Branch Admin']] : []),
    ...(can('management') ? [['staff-access', 'Management']] : []),
    ...(!isOwner && can('attendance') ? [['owner-attendance', 'Attendance']] : []),
    ...(can('seats') ? [['bookings', 'Seats']] : []),
    ...(can('students') ? [['students', 'Students']] : []),
    ...(can('finance') || can('revenue') ? [['finance', 'Finance']] : []),
    ...(can('students') || can('finance') || can('revenue') ? [['database', 'Database']] : []),
    ...(can('enquiries') ? [['enquiries', 'Enquiries']] : []),
    ...(can('settings') ? [['settings', 'Settings']] : []),
    ...(can('joinQr') ? [['registration-qr', 'Join QR']] : []),
  ];
  const shellNavigation = navigation.length ? navigation : [['no-access', 'Access']];

  return (
    <PortalShell title={isOwner ? 'Owner workspace' : 'Management workspace'} className="owner-portal"
      accountName={isOwner ? undefined : (session?.name || 'Management')}
      accountEmail={isOwner ? undefined : session?.email}
      onSignOut={onSignOut} busy={busy} sidebar
      renderTopbarAction={renderBranchFilter}
      navigation={shellNavigation}>
      {(activeSection) => <>
        {activeSection === 'no-access' && <section className="portal-card">
          <h1>No permissions assigned</h1>
          <p className="portal-muted">No workspace permissions are assigned to your account yet. Ask the owner to grant access.</p>
        </section>}
        {canViewSeats && <SeatBooking registeredBranches={branches} request={request} onStudentChange={updateStudent} onSeatsChange={setSeats} QrLink={QrLink}
          canAddSeat={can('addSeat')}
          canEditSeat={can('editSeat')}
          canRemoveSeat={can('removeSeat')}
          canAssignSeat={can('assignSeat')}
          canAddStudent={can('addStudent')}
          canSeatQr={can('seatQr')}
          registrationSettings={data?.registration}
          RegistrationFormBody={RegistrationFormBody}
          collectRegistrationPayload={collectRegistrationPayload}
          onStudentSelect={canViewStudents ? showStudentInList : undefined} shiftDefaults={data?.shiftDefaults} branch={branch} onBranchChange={setBranch}
          hidden={activeSection !== 'bookings'} />}
        {(failure || error) && <p className="portal-alert" role="alert">{failure || error}</p>}
        {message && <p className="portal-message" role="status">{message}</p>}
        {canLoadWorkspace && !data && !failure && <p role="status">Loading workspace…</p>}
        {data && <>
          {activeSection === 'owner-attendance' && !isOwner && can('attendance') && <StaffAttendance key={branch} request={request}
            shifts={data.shifts} today={data.today} branch={branch} canMark={can('mark')} canRemove={can('removeAttendance')} />}
          {activeSection === 'staff-access' && <AttendanceStaffAccess request={request} branchFilter={branch} branches={branches} />}
          {activeSection === 'branches' && <BranchDirectory request={request} names={visibleBranches} seats={seats}
            branchFilter={branch} details={data.branchDetails ?? []} onChange={(changed, removed, previousName) => {
              const oldName = previousName || changed.name;
              const renamed = !removed && previousName && previousName !== changed.name;
              if (removed) {
                setBranch((current) => current === changed.name ? '' : current);
                setSeats((current) => current && current.filter((seat) => seat.branch !== changed.name));
              } else if (renamed) setBranch((current) => current === previousName ? changed.name : current);
              if (renamed) {
                setSeats((current) => current && current.map((seat) => seat.branch === previousName
                  ? { ...seat, branch: changed.name, key: seatKey(changed.name, seat.floor ?? defaultSeatFloor, seat.seat) } : seat));
              }
              setData((current) => {
                const movedStaff = !removed && Array.isArray(changed.staff) ? new Set(changed.staff) : null;
                const previousDetails = (current.branchDetails ?? [])
                  .filter((entry) => entry.name !== changed.name && entry.name !== oldName)
                  .map((entry) => movedStaff && Array.isArray(entry.staff)
                    ? { ...entry, staff: entry.staff.filter((email) => !movedStaff.has(email)) }
                    : entry);
                const nextStudents = removed ? current.students.map((student) => {
                  const updates = {};
                  if (student.intakeBranch === changed.name) updates.intakeBranch = undefined;
                  if (student.assignment?.branch === changed.name) updates.assignment = null;
                  return Object.keys(updates).length ? { ...student, ...updates } : student;
                }) : renamed ? current.students.map((student) => {
                  const updates = {};
                  if (student.intakeBranch === previousName) updates.intakeBranch = changed.name;
                  if (student.assignment?.branch === previousName) {
                    updates.assignment = { ...student.assignment, branch: changed.name };
                  }
                  if (student.shiftTimings && typeof student.shiftTimings === 'object') {
                    const nextTimings = {};
                    let timingChanged = false;
                    for (const [key, entry] of Object.entries(student.shiftTimings)) {
                      if (entry?.branch === previousName) {
                        nextTimings[key] = { ...entry, branch: changed.name };
                        timingChanged = true;
                      } else {
                        nextTimings[key] = entry;
                      }
                    }
                    if (timingChanged) updates.shiftTimings = nextTimings;
                  }
                  return Object.keys(updates).length ? { ...student, ...updates } : student;
                }) : current.students;
                const nextShiftDefaults = removed
                  ? (current.shiftDefaults ?? []).filter((entry) => entry.branch !== changed.name)
                  : renamed ? (current.shiftDefaults ?? []).map((entry) =>
                    entry.branch === previousName ? { ...entry, branch: changed.name } : entry) : current.shiftDefaults;
                return {
                  ...current,
                  branches: [...new Set([...(current.branches ?? []).filter((name) => name !== changed.name && name !== oldName), ...(removed ? [] : [changed.name])])],
                  branchDetails: [...previousDetails, ...(removed ? [] : [changed])],
                  students: nextStudents,
                  shiftDefaults: nextShiftDefaults,
                };
              });
            }} />}
          {activeSection === 'enquiries' && <EnquiryInbox key={branch} request={request} branch={branch} />}
          {activeSection === 'finance' && <FinanceWorkspace request={request} today={data.today}
            isOwner={isOwner} canTransfer={can('transferFunds')}
            branch={branch} branches={branches} onBranchChange={setBranch} branchFilterTarget={financeFilterTarget}
            amountLabel={amountLabel} formatDate={formatDate} onPaymentVoided={({ student }) => {
              updateStudent(student);
              refreshCollections();
            }} />}
          {activeSection === 'database' && <MasterDatabase
            students={visibleStudents} shifts={data.shifts ?? []} today={data.today} branch={branch} request={request}
            amountLabel={amountLabel} formatDate={formatDate}
            canFinance={can('finance') || can('revenue')}
            onSelectStudent={can('students') ? showStudentInList : undefined} />}
          {activeSection === 'home' && <OwnerHome data={{ ...data, students: visibleStudents,
            collections: branch ? data.collections.filter(({ _id }) => inBranch(_id.branch)) : data.collections,
          }} seatCount={seatCount} reviewStudent={setSelectedStudentId} renewStudent={renewStudent} />}
          {activeSection === 'settings' && <section className="owner-settings" aria-labelledby="workspace-settings-title">
            <header className="workspace-heading">
              <div>
                <h1 id="workspace-settings-title">Settings</h1>
                <p>{branch ? `Branch Admin shift settings for ${branch}` : 'Manage memberships, UPI, shifts, WhatsApp, and public website.'}</p>
              </div>
              {availableSettingsTabs.length > 1 && <div className="finance-views owner-settings-tabs" role="tablist" aria-label="Settings sections">
                {availableSettingsTabs.map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={activeSettingsTab === id} aria-pressed={activeSettingsTab === id}
                    onClick={() => selectSettingsTab(id)}>{label}</button>
                ))}
              </div>}
            </header>
            {activeSettingsTab === 'general' && canViewGeneralSettings && <div className="settings-general-layout">
              {(!isOwner || !branch) && can('membershipSettings') && <div className="settings-general-top">
                <RenewalDurationsCard renewalMonths={renewalMonths} renewalPrices={data.renewalPrices ?? {}} working={working}
                  onSave={(event) => handle(event, 'owner/membership-settings', ({ renewalMonths: nextMonths, renewalPrices: nextPrices }) => {
                    setData((current) => ({ ...current, renewalMonths: nextMonths, renewalPrices: nextPrices ?? {} }));
                    setMessage('Renewal durations & prices saved.');
                  })} />
                <section className="portal-card settings-card" aria-labelledby="payment-settings-title">
                  <div className="settings-card-head">
                    <div>
                      <h2 id="payment-settings-title">Payment UPI ID</h2>
                      <p className="portal-muted">Auto-fills whenever you generate a student payment QR code.</p>
                    </div>
                  </div>
                  <form className="portal-form settings-card-form" onSubmit={(event) => handle(event, 'owner/membership-settings', ({ defaultUpiId }, form) => {
                    setData((current) => ({ ...current, defaultUpiId }));
                    form.elements.upiId.value = defaultUpiId;
                    setMessage('Default UPI ID saved.');
                  })}>
                    <label>UPI ID
                      <input name="upiId" defaultValue={data.defaultUpiId ?? ''} placeholder="e.g. yourname@oksbi"
                        autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={254} disabled={working} />
                    </label>
                    <div className="settings-card-footer">
                      <button className="portal-primary" disabled={working}>Save UPI ID</button>
                    </div>
                  </form>
                </section>
              </div>}
              {can('shiftSettings') && <BranchShiftSettings key={branch} branches={visibleBranches} shifts={data.shifts} request={request}
                shiftDefaults={data.shiftDefaults ?? []}
                onSaved={({ setting, settings = [setting], previousShift, removedIds = [] }) => {
                  const dropIds = new Set([...removedIds, ...settings.map(({ _id }) => _id)]);
                  setData((current) => {
                    const nextDefaults = [...(current.shiftDefaults ?? []).filter((entry) => !dropIds.has(entry._id)), ...settings];
                    const nextShifts = [...new Set([...(current.shifts ?? []), ...settings.map((entry) => entry.shift)])];
                    const updatedBranches = new Set(settings.map((entry) => entry.branch.toLowerCase()));
                    const nextStudents = previousShift
                      ? (current.students ?? []).map((student) =>
                        student.assignment?.shift === previousShift && updatedBranches.has((student.assignment?.branch || '').toLowerCase())
                          ? { ...student, assignment: { ...student.assignment, shift: settings[0].shift } }
                          : student)
                      : current.students;
                    return { ...current, shiftDefaults: nextDefaults, shifts: nextShifts, students: nextStudents };
                  });
                  setMessage(previousShift ? `Shift renamed to ${settings[0].shift}.` : 'Branch Admin shift defaults saved.');
                }}
                onDeleted={({ deletedIds = [], shift }) => {
                  const drop = new Set(deletedIds);
                  setData((current) => ({
                    ...current,
                    shiftDefaults: (current.shiftDefaults ?? []).filter((entry) => !drop.has(entry._id)),
                  }));
                  setMessage(`Shift "${shift}" deleted.`);
                }} />}
            </div>}
            {activeSettingsTab === 'communications' && canViewCommsSettings && <>{can('registrationSettings') && <RegistrationSettings key={JSON.stringify(data.registration)} settings={data.registration} request={request} working={working}
              onSaved={({ registration }) => {
                setData((current) => ({ ...current, registration }));
                setMessage('Registration form saved.');
              }} />}
            {can('whatsappSettings') && data.whatsapp && <WhatsAppSettings key={JSON.stringify(data.whatsapp)} settings={data.whatsapp} working={working}
              onSave={(event) => handle(event, 'owner/whatsapp-settings', ({ whatsapp }) => {
                setData((current) => ({ ...current, whatsapp }));
                setMessage('WhatsApp settings saved.');
              })} />}</>}
            {activeSettingsTab === 'website' && canViewWebsiteSettings && <PublicLibrarySettings request={request} encodePhoto={photoData} />}
          </section>}
          {activeSection === 'registration-qr' && <section className="owner-qr-page" id="registration-qr">
            <header className="workspace-heading">
              <div>
                <h1>Join QR</h1>
                <p>Students can scan the QR to register. New entries appear under Students → Pending.</p>
              </div>
            </header>
            <div className="portal-card portal-qr-card">
              <h2>{branch ? `Registration QR · ${branch}` : 'Student registration QR'}</h2>
              <QrLink url={data.registrationUrl + (branch ? '?' + new URLSearchParams({ branch }) : '')}
                label="Student registration QR" downloadName="vision-space-join-qr.gif" />
              {data.registrationOnLan
                ? <p className="portal-muted">Phones must be on the same network as this computer while Vision Space is running.</p>
                : ['localhost', '127.0.0.1', '[::1]'].includes(new URL(data.registrationUrl).hostname)
                  && <p className="portal-muted">Connect this computer to your local network to share the QR with phones.</p>}
            </div>
          </section>}
          {activeSection === 'students' && <StudentWorkspace
            students={visibleStudents} allStudents={data.students} branch={branch} seats={seats} shifts={data.shifts}
            registrationSettings={data.registration}
            studentFocus={studentFocus} onStudentFocused={() => setStudentFocus(null)} whatsapp={data.whatsapp}
            renewalFocus={renewalFocus} onRenewalOpened={() => setRenewalFocus(null)}
            renewalMonths={renewalMonths} renewalPrices={data.renewalPrices ?? {}} shiftDefaults={data.shiftDefaults ?? []}
            selectedId={selectedStudentId} setSelectedId={setSelectedStudentId} today={data.today}
            working={working} failure={failure} handle={handle} request={request} onCreated={(created) => {
              const createdIds = new Set(created.map(({ _id }) => _id));
              setData((current) => ({ ...current, students: [...created, ...current.students.filter(({ _id }) => !createdIds.has(_id))] }));
            }}
            updateStudent={updateStudent} onDeleted={removeStudent} canRemoveStudent={can('removeStudent')} registeredBranches={branches}
            recordReceipt={refreshCollections} setMessage={setMessage} />}

        </>}
      </>}
    </PortalShell>
  );
}

export function StaffPortal({ request, session, onSignOut, busy, error }) {
  const [options, setOptions] = useState(null);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await request('staff/attendance-options');
        if (active) { setOptions(result); setFailure(''); }
      } catch (problem) {
        if (active) { setOptions(null); setFailure(problem.message); }
      }
    }
    load();
    const timer = setInterval(load, 15000);
    window.addEventListener('focus', load);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', load); };
  }, [request]);
  const permissions = options?.permissions ?? [];
  const navigation = [['home', 'My branch admin']];
  if (options?.branch) {
    if (permissions.includes('attendance')) navigation.push(['owner-attendance', 'Attendance']);
    if (permissions.includes('students')) navigation.push(['students', 'Students']);
    if (permissions.includes('seats')) navigation.push(['bookings', 'Seats']);
  }

  return <PortalShell title="Management portal" navigation={navigation} sidebar
    accountName={session.name || 'Management'} accountEmail={session.email} onSignOut={onSignOut} busy={busy}>
    {(section) => <>
      {(failure || error) && <p className="portal-alert" role="alert">{failure || error}</p>}
      {!options && !failure && <p className="portal-muted" role="status">Loading branch admin access…</p>}
      {section === 'home' && options && <section className="owner-home" aria-labelledby="staff-home-title">
        <header className="student-id-intro workspace-heading">
          <div>
            <h1 id="staff-home-title">{options.branch || 'My branch admin'}</h1>
            <p>Signed in as {session.name || session.email}</p>
          </div>
          {options.today && <p><time dateTime={options.today}>{formatDate(options.today)}</time></p>}
        </header>
        {!options.branch ? <section className="portal-card">
          <h2>No branch admin assigned</h2>
          <p className="portal-muted">No branch admin is assigned to your account yet. Ask the owner to assign you to a branch admin.</p>
        </section> : <div className="owner-home-side">
          <div className="owner-metrics staff-metrics">
            {options.students && <a className="portal-card" href="#students"><h2>Students</h2><strong>{options.students.length}</strong></a>}
            {options.seats && <a className="portal-card" href="#bookings"><h2>Seats</h2><strong>{options.seats.length}</strong></a>}
            {options.students && (permissions.includes('fees') || permissions.includes('collectFees')) && (
              <a className="portal-card" href="#students"><h2>Fee pending</h2>
                <strong>{options.students.filter((s) => s.seat && !s.paid).length}</strong></a>
            )}
            <div className="portal-card"><h2>Shifts</h2><strong>{options.shifts?.length ?? 0}</strong></div>
          </div>
          <section className="portal-card owner-actions" aria-labelledby="staff-actions-title">
            <h2 id="staff-actions-title">Quick actions</h2>
            {navigation.length > 1 ? <div className="owner-shortcuts staff-shortcuts">
              {navigation.slice(1).map(([id, label]) => <a key={id} href={'#' + id}><span><PortalIcon name={id} /></span>{label}</a>)}
            </div> : <p className="portal-muted">No operational permissions assigned yet. Contact the owner for branch admin permissions.</p>}
          </section>
        </div>}
      </section>}
      {section === 'owner-attendance' && options && <StaffAttendance key={options.branch} request={request} shifts={options.shifts}
        today={options.today} branch={options.branch} canMark={permissions.includes('mark')} canRemove={permissions.includes('removeAttendance')} />}
      {(section === 'students' || section === 'bookings') && options && <StaffRecords key={options.branch + section}
        section={section} options={options} request={request} amountLabel={amountLabel}
        refresh={async () => setOptions(await request('staff/attendance-options'))} />}
    </>}
  </PortalShell>;
}

function StaffAttendance({ request, shifts, today, branch, canMark, canRemove }) {
  const [day, setDay] = useState(today);
  const [shift, setShift] = useState('');
  const selection = { day, branch, shift };
  const query = new URLSearchParams(selection).toString();

  return (
    <section id="owner-attendance" className="staff-attendance-page" aria-labelledby="owner-attendance-title">
      <header className="workspace-heading">
        <div>
          <h1 id="owner-attendance-title">Attendance</h1>
          <p>{branch} · {formatDate(day)}</p>
        </div>
      </header>
      <div className="portal-card">
        <div className="portal-form portal-admin-form owner-attendance-filters">
          <MembershipDatePicker label="Date" value={day} max={today} today={today} onChange={setDay} allowClear={false} />
          <label>Branch Admin<select value={branch} disabled><option>{branch}</option></select></label>
          <label>Shift<select value={shift} onChange={(event) => setShift(event.target.value)}>
            <option value="">All shifts</option>
            {shifts.map((name) => <option key={name}>{name}</option>)}
          </select></label>
        </div>
        {(!day || day > today) && <p className="portal-muted">Choose a date up to today.</p>}
        {day && day <= today && <AttendanceRoster key={query + canMark} canMark={canMark} canRemove={canRemove} request={request}
          selection={selection} query={query} />}
      </div>
    </section>
  );
}

const staffFieldRules = {
  name: (value) => !value ? 'Enter the management member’s full name.' : value.length > 80 ? 'Use up to 80 characters.' : '',
  role: (value) => value.length > 80 ? 'Use up to 80 characters for the designation.' : '',
  email: (value) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254 ? 'Enter a valid management email address.' : '',
  password: (value) => !value.trim() || value.length < 8 || value.length > 128 ? 'Use a password between 8 and 128 characters.' : '',
  phone: (value) => value && !normalizeIndianMobile(value) ? indianMobileMessage : '',
  emergencyContact: (value) => value && !normalizeIndianPhone(value) ? indianPhoneMessage : '',
  salary: (value) => value && !/^\d{1,7}(?:\.\d{1,2})?$/.test(value)
    ? 'Enter a salary from 0 to ₹99,99,999.99 with up to two decimal places.' : '',
  address: (value) => value.length > 300 ? 'Use up to 300 characters for the address.' : '',
};
const staffPhotoFields = ['aadhaarPhoto', 'panPhoto'];
const isStaffFormField = (input) => input.name && input.willValidate && input.type !== 'submit';
const staffFieldErrorId = (name) => 'staff-validation-' + name;

function staffFieldMessage(input) {
  if (input.validity.customError || input.validity.badInput) return input.validationMessage;
  if (input.name === 'password' && !input.required && input.value === '') return '';
  if (staffPhotoFields.includes(input.name) && input.files?.length) {
    const [file] = input.files;
    if (!file.size || !['image/jpeg', 'image/png'].includes(file.type) && !/\.(jpe?g|png)$/i.test(file.name)) {
      return 'Choose a JPG, JPEG or PNG photo.';
    }
  }
  const value = input.name === 'password' ? input.value : input.value.trim();
  return staffFieldRules[input.name]?.(value) || input.validationMessage;
}

function StaffFieldError({ name, message }) {
  return message && <small id={staffFieldErrorId(name)} className="staff-field-error">{message}</small>;
}

function StaffPasswordField({ label, savedValue, error, optional = false }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const readOnly = savedValue !== undefined;
  return <div className="login-password-field staff-password-field">
    <label htmlFor={id}>{label}</label>
    <div className="login-password">
      <input id={id} name={readOnly ? undefined : 'password'} type={visible ? 'text' : 'password'}
        autoComplete={readOnly ? 'off' : 'new-password'} defaultValue={savedValue} readOnly={readOnly}
        minLength={8} maxLength={128} required={!readOnly && !optional} aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-note ${staffFieldErrorId('password')}` : id + '-note'} />
      <button type="button" className="login-password-toggle" aria-controls={id}
        aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
        <ActionIcon name={visible ? 'eyeOff' : 'eye'} />
      </button>
    </div>
    <small id={id + '-note'}>{readOnly ? 'Available until you close this dialog.'
      : optional ? 'Leave blank to keep the current password. A new password needs at least 8 characters.'
        : 'Use at least 8 characters.'}</small>
    <StaffFieldError name="password" message={error} />
  </div>;
}

const sectionIconKeys = {
  home: 'home',
  branches: 'branches',
  management: 'staff-access',
  attendance: 'owner-attendance',
  seats: 'bookings',
  students: 'students',
  finance: 'finance',
  revenue: 'revenue',
  enquiries: 'enquiries',
  settings: 'settings',
  joinQr: 'registration-qr',
};

function AttendanceStaffAccess({ request, branchFilter, branches = [] }) {
  const editor = useRef(null);
  function openEditor(person = null, passwordOnly = false) {
    setEditing(person);
    setChangingPassword(passwordOnly);
    setSavedCredentials(null);
    setFieldErrors({});
    setPermissions(person?.permissions ?? []);
    setOpenSections(new Set());
    setNotice('');
    setFailure('');
    editor.current.showModal();
  }
  const labels = Object.fromEntries(staffSections.flatMap(({ key, title, actions }) => [[key, 'View ' + title], ...actions]));
  const [editing, setEditing] = useState(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const [savedCredentials, setSavedCredentials] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [permissions, setPermissions] = useState([]);
  const [openSections, setOpenSections] = useState(() => new Set());
  const [notice, setNotice] = useState('');
  function toggleSectionOpen(key) {
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  function setSectionAll(section, checked) {
    const ids = [section.key, ...section.actions.map(([id]) => id)];
    setPermissions((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return [...next];
    });
  }
  function toggle(section, action, checked) {
    setPermissions((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(section.key);
        next.add(action);
      } else {
        next.delete(action);
        if (action === section.key) section.actions.forEach(([id]) => next.delete(id));
      }
      return [...next];
    });
  }
  const [staff, setStaff] = useState(null);
  const [failure, setFailure] = useState('');
  const [working, setWorking] = useState(false);
  const [docVersion, setDocVersion] = useState(0);
  useEffect(() => {
    request('owner/attendance-staff').then((result) => setStaff(result.staff)).catch((problem) => setFailure(problem.message));
  }, [request]);

  function setFieldError(name, message) {
    setFieldErrors((current) => ({ ...current, [name]: message }));
  }

  function checkStaffField(event) {
    const input = event.target;
    if (!isStaffFormField(input)) return;
    const phoneInput = input.name === 'phone' || input.name === 'emergencyContact';
    if (event.type === 'blur' || fieldErrors[input.name] || phoneInput && input.value.length === 10 || input.type === 'file') {
      setFieldError(input.name, staffFieldMessage(input));
    }
  }

  function fieldAttributes(name) {
    return fieldErrors[name] ? { 'aria-invalid': true, 'aria-describedby': staffFieldErrorId(name) } : {};
  }

  function fieldError(name) {
    return <StaffFieldError name={name} message={fieldErrors[name]} />;
  }

  async function save(values, form) {
    setWorking(true);
    setFailure('');
    setNotice('');
    try {
      const person = await request('owner/attendance-staff', values);
      const { email, revoked } = person;
      form?.reset();
      if (values.password) setSavedCredentials({ email, password: values.password });
      else if (form) editor.current.close();
      setDocVersion((current) => current + 1);
      setNotice(revoked ? 'Management account deleted.' : values.password
        ? `Password saved for ${email}. Use it on the management sign-in page.`
        : 'Management access saved.');
      setStaff((current) => {
        const remaining = (current ?? []).filter((entry) => entry.email !== email);
        return revoked ? remaining : [...remaining, person];
      });
    } catch (problem) {
      setFailure(problem.message);
    } finally {
      setWorking(false);
    }
  }

  async function submitStaffForm(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const failures = Array.from(formElement.elements).filter(isStaffFormField)
      .map((input) => ({ input, message: staffFieldMessage(input) })).filter(({ message }) => message);
    setFieldErrors(Object.fromEntries(failures.map(({ input, message }) => [input.name, message])));
    if (failures.length) {
      setFailure('');
      const { input } = failures[0];
      const target = input.closest('.picker-field')?.querySelector('button') ?? input;
      target.focus();
      return;
    }
    const formData = new FormData(formElement);
    const password = formData.get('password');
    if (changingPassword) {
      await save({ email: editing.email, password }, formElement);
      return;
    }
    const payload = {
      name: formData.get('name'),
      role: formData.get('role'),
      email: formData.get('email'),
      branch: formData.get('branch') ?? '',
      ...(password && { password }),
      phone: formData.get('phone'),
      emergencyContact: formData.get('emergencyContact'),
      joiningDate: formData.get('joiningDate'),
      salary: formData.get('salary'),
      address: formData.get('address'),
      permissions,
    };
    for (const name of staffPhotoFields) {
      const file = formData.get(name);
      try {
        if (file?.size) {
          payload[name] = await photoData(file, 1024);
          if (payload[name].length > maxPhotoDataLength) throw new Error('Choose a smaller photo.');
        } else if (formData.get(name === 'aadhaarPhoto' ? 'removeAadhaar' : 'removePan')) {
          payload[name] = null;
        }
      } catch (problem) {
        setFieldError(name, problem.message);
        formElement.elements.namedItem(name)?.focus();
        return;
      }
    }
    save(payload, formElement);
  }

  const branchStaff = staff?.filter(({ branch }) => !branchFilter || branch?.toLowerCase() === branchFilter.toLowerCase());
  const branchCount = new Set(branchStaff?.map((person) => person.branch).filter(Boolean)).size;
  const allPermissions = staffSections.flatMap(({ key, actions }) => [key, ...actions.map(([id]) => id)]);
  const allPermissionsSelected = allPermissions.every((id) => permissions.includes(id));

  return <section className="staff-directory" aria-labelledby="attendance-staff-title">
    <header className="staff-directory-heading workspace-heading">
      <div><h1 id="attendance-staff-title">Management</h1>
        {branchStaff && <p>{branchStaff.length} management {branchStaff.length === 1 ? 'account' : 'accounts'} · {branchCount} assigned {branchCount === 1 ? 'branch admin' : 'branch admins'}</p>}</div>
      <div className="staff-access-actions">
        <button className="portal-primary" type="button" aria-haspopup="dialog" disabled={working} onClick={() => openEditor()}>
          <ActionIcon name="add" />Add management
        </button>
      </div>
    </header>
    <dialog ref={editor} className="staff-access-editor" data-password-dialog={changingPassword || !!savedCredentials} aria-labelledby="staff-editor-title"
      onCancel={(event) => { if (working) event.preventDefault(); }}
      onClose={() => {
        editor.current?.querySelector('form')?.reset();
        setSavedCredentials(null);
        setChangingPassword(false);
        setEditing(null);
        setPermissions([]);
        setOpenSections(new Set());
        setFailure('');
        setFieldErrors({});
      }}>
      <header className="dialog-heading"><h2 id="staff-editor-title">{savedCredentials ? 'Password saved'
        : changingPassword ? 'Change password' : editing ? 'Edit management access' : 'Add management'}</h2>
        <DialogClose disabled={working} onClick={() => editor.current.close()} /></header>

    {savedCredentials ? <div className="portal-form staff-password-result">
      <p className="portal-muted" role="status">{savedCredentials.email}</p>
      <StaffPasswordField label="Saved sign-in password" savedValue={savedCredentials.password} />
      <button type="button" className="portal-primary" autoFocus onClick={() => editor.current.close()}>Done</button>
    </div> : changingPassword ? <form key="change-password" className="portal-form" noValidate
      onBlur={checkStaffField} onInput={checkStaffField} onSubmit={submitStaffForm}>
      <p className="portal-muted">{editing.email}</p>
      <StaffPasswordField label="New sign-in password" error={fieldErrors.password} />
      {failure && <p className="portal-alert" role="alert">{failure}</p>}
      <div className="staff-access-actions">
        <button type="button" className="portal-secondary" disabled={working} onClick={() => editor.current.close()}>Cancel</button>
        <button className="portal-primary" disabled={working}>{working ? 'Saving…' : 'Save password'}</button>
      </div>
    </form> : <form key={editing?.email ?? 'new'} className="portal-form" noValidate
      onBlur={checkStaffField} onInput={checkStaffField} onSubmit={submitStaffForm}>
      <label>Full name<input name="name" defaultValue={editing?.name} maxLength={80} required {...fieldAttributes('name')} />{fieldError('name')}</label>
      <label>Role / Designation (optional)<input name="role" defaultValue={editing?.role} maxLength={80}
        placeholder="e.g. Manager, Receptionist" {...fieldAttributes('role')} />{fieldError('role')}</label>
      <label>Assigned branch admin
        <select name="branch" defaultValue={editing ? (editing.branch ?? '') : branchFilter}>
          <option value="">Unassigned</option>
          {[...new Set([...branches, ...(editing?.branch ? [editing.branch] : [])])].map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      </label>
      <label>Management email<input name="email" type="email" defaultValue={editing?.email} readOnly={!!editing} maxLength={254} required
        {...fieldAttributes('email')} />{fieldError('email')}</label>
      <StaffPasswordField label={editing ? 'New sign-in password (optional)' : 'Sign-in password'}
        optional={!!editing} error={fieldErrors.password} />
      <PhoneField label="Mobile number (optional)" name="phone" defaultValue={editing?.phone} nationalDigits
        invalid={fieldErrors.phone ? true : undefined} describedBy={fieldErrors.phone ? staffFieldErrorId('phone') : undefined}
        onPasteError={(message) => setFieldError('phone', message)}>{fieldError('phone')}</PhoneField>
      <PhoneField label="Emergency contact (optional)" name="emergencyContact" defaultValue={editing?.emergencyContact} mobile={false} nationalDigits
        invalid={fieldErrors.emergencyContact ? true : undefined} describedBy={fieldErrors.emergencyContact ? staffFieldErrorId('emergencyContact') : undefined}
        onPasteError={(message) => setFieldError('emergencyContact', message)}>{fieldError('emergencyContact')}</PhoneField>
      <MembershipDatePicker label="Joining date (optional)" name="joiningDate" defaultValue={editing?.joiningDate} />
      <label>Monthly salary in ₹ (optional)<input name="salary" type="number" inputMode="decimal" min="0" max="9999999.99" step="0.01"
        defaultValue={editing?.salaryPaise != null ? rupeeInput(editing.salaryPaise) : ''}
        {...fieldAttributes('salary')} />{fieldError('salary')}</label>
      <label className="staff-form-wide">Address (optional)<textarea name="address" rows={2} maxLength={300} defaultValue={editing?.address}
        placeholder="Residential address" {...fieldAttributes('address')} />{fieldError('address')}</label>
      <label>Aadhaar card photo (optional)
        <small>{editing?.hasAadhaarPhoto ? <>Uploaded · <a className="staff-doc-link"
          href={`/api/auth/owner/attendance-staff/${encodeURIComponent(editing.email)}/documents/aadhaar?v=${docVersion}`}
          target="_blank" rel="noopener noreferrer">View</a></> : 'JPG, JPEG or PNG'}</small>
        <input className="student-profile-file" name="aadhaarPhoto" type="file" accept={photoFileTypes} {...fieldAttributes('aadhaarPhoto')} />
        {fieldError('aadhaarPhoto')}
        {editing?.hasAadhaarPhoto && <span className="student-doc-remove-check"><input type="checkbox" name="removeAadhaar" value="1" /> Remove Aadhaar card photo</span>}
      </label>
      <label>PAN card photo (optional)
        <small>{editing?.hasPanPhoto ? <>Uploaded · <a className="staff-doc-link"
          href={`/api/auth/owner/attendance-staff/${encodeURIComponent(editing.email)}/documents/pan?v=${docVersion}`}
          target="_blank" rel="noopener noreferrer">View</a></> : 'JPG, JPEG or PNG'}</small>
        <input className="student-profile-file" name="panPhoto" type="file" accept={photoFileTypes} {...fieldAttributes('panPhoto')} />
        {fieldError('panPhoto')}
        {editing?.hasPanPhoto && <span className="student-doc-remove-check"><input type="checkbox" name="removePan" value="1" /> Remove PAN card photo</span>}
      </label>
      <div className="staff-form-wide staff-permissions-header">
        <span>Permissions ({permissions.length} selected)</span>
        <button type="button" className="portal-secondary"
          onClick={() => setPermissions(allPermissionsSelected ? [] : allPermissions)}>
          {allPermissionsSelected ? 'Clear all' : 'Select all'}
        </button>
      </div>
      <div className="staff-form-wide staff-permissions-accordion" role="group" aria-label="Permissions by sidebar section">
        {staffSections.map((section) => {
          const sectionIds = [section.key, ...section.actions.map(([id]) => id)];
          const selectedCount = sectionIds.filter((id) => permissions.includes(id)).length;
          const allSelected = selectedCount === sectionIds.length;
          const expanded = openSections.has(section.key);
          const panelId = `staff-perm-panel-${section.key}`;
          return <div className={`staff-perm-accordion-item${expanded ? ' is-open' : ''}${selectedCount ? ' has-access' : ''}`} key={section.key}>
            <button type="button" className="staff-perm-accordion-trigger" aria-expanded={expanded}
              aria-controls={panelId} onClick={() => toggleSectionOpen(section.key)}>
              <span className="staff-perm-accordion-label">
                <span className="staff-perm-accordion-icon" aria-hidden="true">
                  <PortalIcon name={sectionIconKeys[section.key] ?? 'home'} />
                </span>
                <strong>{section.title}</strong>
              </span>
              <span className="staff-perm-accordion-meta">
                <span className="staff-perm-accordion-count">
                  {selectedCount === 0 ? 'Off' : allSelected ? 'All' : `${selectedCount}/${sectionIds.length}`}
                </span>
                <svg className="staff-perm-accordion-chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
                  fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </span>
            </button>
            {expanded && <div id={panelId} className="staff-perm-accordion-body">
              {section.actions.length > 0 && <div className="staff-perm-accordion-toolbar">
                <span>{selectedCount} of {sectionIds.length} enabled</span>
                <button type="button" className="staff-perm-section-toggle"
                  onClick={() => setSectionAll(section, !allSelected)}>
                  {allSelected ? 'Clear section' : 'Select section'}
                </button>
              </div>}
              <div className="staff-perm-accordion-options">
                {[[section.key, 'View ' + section.title.toLowerCase()], ...section.actions].map(([id, label]) =>
                  <label key={id}><input type="checkbox" checked={permissions.includes(id)}
                    onChange={(event) => toggle(section, id, event.target.checked)} /><span>{label}</span></label>)}
              </div>
            </div>}
          </div>;
        })}
      </div>
      {failure && <p className="portal-alert" role="alert">{failure}</p>}
      <div className="staff-access-actions staff-form-wide">
        <button type="button" className="portal-secondary" disabled={working} onClick={() => editor.current.close()}>Cancel</button>
        <button className="portal-primary" disabled={working}>{working ? 'Saving…' : 'Save access'}</button>
      </div>
    </form>}
    </dialog>
    {notice && <p role="status" className="portal-message">{notice}</p>}
    {failure && <p className="portal-alert" role="alert">{failure}</p>}
    {!staff && !failure && <p className="portal-muted" role="status">Loading management access…</p>}
    {branchStaff && <StaffRoster key={branchFilter} staff={branchStaff} branch={branchFilter} labels={labels} working={working}
      onEdit={openEditor} onPassword={(person) => openEditor(person, true)} onDelete={(email) => {
        if (window.confirm(`Delete the management account for ${email}?`)) save({ email, revoke: true });
      }} />}
  </section>;
}

function StaffRoster({ staff, branch, labels, working, onEdit, onPassword, onDelete }) {
  const filterId = useId();
  const permissionsDialog = useRef(null);
  const [search, setSearch] = useState('');
  const [checkedEmails, setCheckedEmails] = useState([]);
  const [viewingPermissions, setViewingPermissions] = useState(null);
  const selected = new Set(staff.filter(({ email }) => checkedEmails.includes(email)).map(({ email }) => email));
  const term = search.trim().toLowerCase();
  const visible = staff.filter(({ email, name, phone, role, branch }) => (!selected.size || selected.has(email)) &&
    [name, email, phone, role, branch || 'Unassigned'].some((value) => (value ?? '').toLowerCase().includes(term)));

  function toggleStaff(email, checked) {
    if (checked) selected.add(email);
    else selected.delete(email);
    setCheckedEmails([...selected]);
  }

  function openPermissions(person) {
    setViewingPermissions(person);
    permissionsDialog.current?.showModal();
  }

  return <section className="staff-roster" aria-labelledby="staff-list-title">
    <header>
      <h2 id="staff-list-title">Management directory</h2>
      {staff.length > 0 && <div className="staff-roster-controls">
        <button type="button" className="staff-filter-trigger" popoverTarget={filterId}
          aria-label={`Filter management, ${selected.size ? `${selected.size} selected` : 'all management'}`}>
          {selected.size ? `${selected.size} selected` : 'All management'}
        </button>
        <div id={filterId} className="staff-filter" popover="auto" aria-label="Filter management">
          <button type="button" className="staff-filter-all" aria-pressed={!selected.size}
            onClick={() => setCheckedEmails([])}>All management</button>
          <fieldset aria-label="Management members">
            {staff.map(({ email, name, branch: assignedBranch }) => <label key={email}>
              <input type="checkbox" checked={selected.has(email)}
                onChange={(event) => toggleStaff(email, event.target.checked)} />
              <span>{name || email}<small>{name ? email : (assignedBranch || 'Unassigned')}</small></span>
            </label>)}
          </fieldset>
        </div>
        <div className="workspace-search"><ActionIcon name="search" />
          <input type="search" aria-label="Search management by name, email, mobile or branch admin" placeholder="Search management"
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
      </div>}
    </header>
    {!visible.length ? <div className="staff-empty" role="status">
      <p>{staff.length ? 'No management matches your filters.' : branch ? 'No management assigned to this branch admin.' : 'Add your first management member to assign branch admin access.'}</p>
      {staff.length > 0 && <button type="button" className="portal-secondary" onClick={() => { setSearch(''); setCheckedEmails([]); }}>Clear filters</button>}
    </div> :
      <div className="staff-table-wrap" tabIndex={0} role="region" aria-label="Management roster">
        <table className="vs-cards"><thead><tr><th scope="col">Management member</th><th scope="col">Mobile</th><th scope="col">Branch Admin</th>
          <th scope="col">Permissions</th><th scope="col">Actions</th></tr></thead>
        <tbody>{visible.map((person) => {
          const { email, name, phone, role, branch: assignedBranch, permissions: assigned = [] } = person;
          const avatar = (name || email).trim().charAt(0).toUpperCase();
          return <tr key={email}>
            <td className="vs-card-head"><div className="staff-identity"><span aria-hidden="true">{avatar}</span>
              <div><strong>{name || email}</strong>{name && <small>{email}{role ? ` · ${role}` : ''}</small>}</div>
            </div></td>
            <td data-label="Mobile">{phone ? `+91 ${phone}` : '—'}</td>
            <td data-label="Branch Admin">{assignedBranch || <span className="portal-student-status portal-student-status--pending">Unassigned</span>}</td>
            <td data-label="Permissions" className="vs-card-full">
              <button type="button" className="portal-secondary staff-permissions-trigger" aria-haspopup="dialog"
                title={`View permissions for ${name || email}`}
                aria-label={`View permissions for ${name || email} (${assigned.length})`}
                onClick={() => openPermissions(person)}>
                <ActionIcon name="eye" />
                <span>{assigned.length ? `${assigned.length} ${assigned.length === 1 ? 'permission' : 'permissions'}` : 'None'}</span>
              </button>
            </td>
            <td className="vs-card-actions"><div className="staff-access-actions staff-roster-actions">
              <button type="button" className="portal-secondary" disabled={working} aria-haspopup="dialog" title="Edit management"
                aria-label={`Edit management details for ${name || email}`} onClick={() => onEdit(person)}><ActionIcon name="edit" /></button>
              <button type="button" className="portal-secondary" disabled={working} aria-haspopup="dialog" title="Change password"
                aria-label={`Change password for ${name || email}`} onClick={() => onPassword(person)}><ActionIcon name="key" /></button>
              <button type="button" className="portal-secondary ui-danger" disabled={working} title="Delete management"
                aria-label={`Delete management account for ${name || email}`} onClick={() => onDelete(email)}><ActionIcon name="delete" /></button>
            </div></td>
          </tr>;
        })}</tbody>
      </table></div>}
    <dialog ref={permissionsDialog} className="portal-card student-action-dialog staff-permissions-dialog"
      aria-labelledby="staff-permissions-title" onClose={() => setViewingPermissions(null)}>
      {viewingPermissions && (() => {
        const assignedSet = new Set(viewingPermissions.permissions ?? []);
        const grouped = staffSections.map((section) => ({
          ...section,
          granted: [section.key, ...section.actions.map(([id]) => id)].filter((id) => assignedSet.has(id)),
        })).filter(({ granted }) => granted.length > 0);
        const total = assignedSet.size;
        return <>
          <header className="dialog-heading">
            <div>
              <h2 id="staff-permissions-title">Permissions</h2>
              <p className="portal-muted">{viewingPermissions.name || viewingPermissions.email}{viewingPermissions.branch ? ` · ${viewingPermissions.branch}` : ' · Unassigned'}</p>
            </div>
            <DialogClose label="Close permissions" onClick={() => permissionsDialog.current.close()} />
          </header>
          {total ? <div className="staff-permissions-groups">
            {grouped.map((section) => <section key={section.key} className="staff-permissions-group">
              <h3>{section.title}</h3>
              <ul className="staff-grants">
                {section.granted.map((key) => <li key={key}>{labels[key] ?? key}</li>)}
              </ul>
            </section>)}
          </div> : <p className="portal-muted">No permissions assigned yet.</p>}
          <div className="student-profile-footer">
            <button type="button" className="portal-secondary" onClick={() => permissionsDialog.current.close()}>Close</button>
            <button type="button" className="portal-primary" disabled={working} onClick={() => {
              const target = viewingPermissions;
              permissionsDialog.current.close();
              onEdit(target);
            }}><ActionIcon name="edit" />Edit access</button>
          </div>
        </>;
      })()}
    </dialog>
  </section>;
}

function AttendanceRoster({ request, selection, query, canMark, canRemove }) {
  const endpoint = 'staff/attendance';
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState(null);
  const [failure, setFailure] = useState('');
  const [workingId, setWorkingId] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (workingId) return;
    let active = true;
    function load() {
      request(endpoint + '?' + query)
        .then(({ students }) => { if (active) setStudents(students); })
        .catch((error) => { if (active) { setStudents(null); setFailure(error.message); } });
    }
    load();
    const timer = setInterval(load, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, [request, endpoint, query, reload, workingId]);

  async function markPresent(id, branch, shift) {
    setWorkingId(id);
    setFailure('');
    try {
      const { attendance } = await request(endpoint + '/' + id + '/present', { day: selection.day, branch, shift });
      setStudents((current) => current.map((student) => student._id === id ? { ...student, attendance } : student));
    } catch (error) {
      setFailure(error.message);
    } finally {
      setWorkingId(null);
    }
  }

  async function removeManual(id, attendance) {
    if (!window.confirm('Delete this manual attendance entry?')) return;
    setWorkingId(id);
    setFailure('');
    try {
      await request('staff/attendance/' + id + '/delete', { branch: attendance.branch, day: attendance.day, shift: attendance.shift });
      setReload((value) => value + 1);
    } catch (problem) { setFailure(problem.message); }
    finally { setWorkingId(null); }
  }

  const searchTerm = search.trim().toLowerCase();
  const visibleStudents = students?.filter(({ name, seat }) =>
    name.toLowerCase().includes(searchTerm) || (seat ?? '').toLowerCase().includes(searchTerm));
  const presentCount = students?.filter(({ attendance }) => attendance).length;

  return (
    <>
      {failure && <p className="portal-alert" role="alert">{failure}</p>}
      {!students && (failure
        ? <button className="portal-secondary" type="button" onClick={() => { setFailure(''); setReload((value) => value + 1); }}>Retry</button>
        : <p className="portal-muted" role="status">Loading students…</p>)}
      {students?.length === 0 && <p className="portal-muted" role="status">No students assigned for this date, branch admin and shift.</p>}
      {students && <dl className="attendance-roster-summary">
        <div><dt>Total students</dt><dd>{students.length}</dd></div>
        <div><dt>Present</dt><dd>{presentCount}</dd></div>
        <div><dt>Not marked</dt><dd>{students.length - presentCount}</dd></div>
      </dl>}
      {!!students?.length && <>
          <div className="portal-form attendance-roster-search">
            <label>Search students
              <input type="search" placeholder="Name or seat" value={search}
                onChange={(event) => setSearch(event.target.value)} />
            </label>
          </div>
          {!visibleStudents.length && <p className="portal-muted" role="status">No students match your search.</p>}
          {!!visibleStudents.length && <div className="portal-table-scroll attendance-roster-table" tabIndex={0} role="region" aria-label="Attendance roster">
            <table className="vs-cards">
              <thead><tr><th scope="col">Student</th><th scope="col">Seat</th>
                {!selection.shift && <th scope="col">Shift</th>}
                <th scope="col">Attendance</th></tr></thead>
              <tbody>{visibleStudents.map(({ _id, name, seat, floor, branch, shift, attendance, paymentPending }) => <tr key={_id}>
                <th scope="row" className="vs-card-head">{name}</th><td data-label="Seat">{seat ?? '—'}{floor && ` · ${floor}`}</td>
                {!selection.shift && <td data-label="Shift">{shift ?? '—'}</td>}
                <td data-label="Attendance" className="vs-card-full">{attendance
                  ? <span role="status">Present
                    {((selection.branch && attendance.branch !== selection.branch) ||
                      (selection.shift && attendance.shift !== selection.shift)) && ` · ${attendance.branch} / ${attendance.shift}`}
                  </span>
                  : !canMark ? <span>Not marked</span> : paymentPending ? <span className="portal-student-status portal-student-status--pending">Payment pending</span>
                  : <button type="button" className="portal-primary" disabled={workingId !== null}
                    onClick={() => markPresent(_id, branch, selection.shift || shift)} aria-label={`Mark present: ${name}`}>
                    {workingId === _id ? 'Saving…' : 'Mark present'}
                  </button>}
                  {canRemove && attendance?.source === 'manual' && <button type="button" className="portal-secondary ui-danger portal-icon-button" disabled={!!workingId}
                    title={`Delete manual attendance entry for ${name}`} aria-label={`Delete manual attendance entry for ${name}`}
                    onClick={() => removeManual(_id, attendance)}><ActionIcon name="delete" /></button>}</td>
              </tr>)}</tbody>
            </table>
          </div>}
      </>}
    </>
  );
}

const studentStatuses = {
  reserved: 'Reserved',
  vacated: 'Seat unassigned',
  approved: 'Approved',
  pending: 'Pending approval',
};

function studentStatus(assignment) {
  if (!assignment) return 'pending';
  return assignment.state === 'reserved' || assignment.state === 'vacated' ? assignment.state : 'approved';
}

function sameSeatAssignment(first, second) {
  const fields = ['branch', 'seat', 'shift', 'state', 'type', 'validFrom', 'validUntil', 'feePaise'];
  return first && second && fields.every((field) => first[field] === second[field]) &&
    (first.floor ?? defaultSeatFloor) === (second.floor ?? defaultSeatFloor);
}

function StudentIntake({ request, onCreated, branch, branches = [], registrationSettings }) {
  const dialog = useRef(null);
  const [mode, setMode] = useState('manual');
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState(null);

  function open(nextMode) {
    setMode(nextMode);
    setResult(null);
    dialog.current.showModal();
  }

  async function submit(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setWorking(true);
    setResult(null);
    let count = 0;
    const issues = [];
    try {
      if (mode === 'manual') {
        const payload = await collectRegistrationPayload(form, registrationSettings);
        const { created, skipped } = await request('owner/students/create', {
          ...(branch && { branch }),
          enforceRegistration: true,
          students: [payload],
        });
        if (created.length) onCreated(created);
        count += created.length;
        issues.push(...skipped.map(({ reason }) => reason));
      } else {
        const rows = await parseStudentImport(form.get('file'));
        const records = [];
        for (const row of rows) {
          const phone = normalizeIndianMobile(row.phone);
          if (row.phone.trim() && !phone) {
            issues.push(`Row ${row.row}: ${indianMobileMessage}`);
          } else {
            records.push({ ...row, phone });
          }
        }
        for (let offset = 0; offset < records.length; offset += 100) {
          const batch = records.slice(offset, offset + 100);
          const { created, skipped } = await request('owner/students/create', {
            ...(branch && { branch }),
            students: batch.map(({ name, email, phone }) => ({
              name: name.slice(0, 81),
              email: email.slice(0, 255),
              phone,
            })),
          });
          if (created.length) onCreated(created);
          count += created.length;
          issues.push(...skipped.map(({ index, reason }) => `Row ${batch[index].row}: ${reason}`));
        }
      }
      if (!issues.length) formElement.reset();
      setResult({ count, issues });
    } catch (error) {
      setResult({ count, issues: [...issues, error.message] });
    } finally {
      setWorking(false);
    }
  }

  return <div className="student-intake-actions">
    <button type="button" className="portal-primary" onClick={() => open('manual')}><ActionIcon name="add" />Add student</button>
    <button type="button" className="portal-secondary" onClick={() => open('import')}><ActionIcon name="import" />Import students</button>
    <dialog ref={dialog} className={`portal-card student-action-dialog${mode === 'manual' ? ' student-registration-dialog--wide student-intake-dialog' : ' student-intake-dialog'}`}
      aria-labelledby="student-intake-title"
      onCancel={(event) => { if (working) event.preventDefault(); }}>
      <header className="dialog-heading">
        <div>
          <h2 id="student-intake-title">{mode === 'manual' ? 'Add student' : 'Import students'}</h2>
        </div>
        <DialogClose onClick={() => dialog.current.close()} disabled={working} />
      </header>
      <form key={mode} className="portal-form" onSubmit={submit}>
        {mode === 'manual' ? (
          <RegistrationFormBody settings={registrationSettings} branches={branches} defaultBranch={branch} optionalUploads />
        ) : <label>CSV or Excel (.xlsx) file<input name="file" type="file" accept=".csv,.xlsx" required />
          <small>Use Name and Email columns. Phone is optional. For Excel, use the first worksheet.</small>
        </label>}
        <footer className="student-intake-footer">
          <button type="button" className="portal-secondary" disabled={working} onClick={() => dialog.current.close()}>Cancel</button>
          <button className="portal-primary" disabled={working}>{working ? 'Saving…' : mode === 'manual' ? 'Save student' : 'Import file'}</button>
        </footer>
      </form>
      {result && <div className="portal-form" role="status">
        <p>{result.count} {result.count === 1 ? 'student' : 'students'} added.</p>
        {result.issues.length > 0 && <ul className="student-intake-issues">
          {result.issues.map((issue, index) => <li key={index}>{issue}</li>)}
        </ul>}
      </div>}
    </dialog>
  </div>;
}

function StudentWorkspace({ students, allStudents, branch, seats, shifts, shiftDefaults, whatsapp, studentFocus, onStudentFocused, selectedId, setSelectedId, today,
  working, failure, handle, request, onCreated, updateStudent, onDeleted, canRemoveStudent = false, registeredBranches, recordReceipt, setMessage, renewalMonths, renewalPrices = {}, renewalFocus, onRenewalOpened,
  registrationSettings }) {
  const [query, setQuery] = useState('');
  const newSince = new Date(Date.parse(today) - 6 * dayMs).toISOString().slice(0, 10);
  const [status, setStatus] = useState('all');
  const [shiftFilter, setShiftFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [periodMode, setPeriodMode] = useState('all');
  const [dateBasis, setDateBasis] = useState('joining');
  const [filterDate, setFilterDate] = useState(today || '');
  const [filterMonth, setFilterMonth] = useState((today || '').slice(0, 7));
  const [filterYear, setFilterYear] = useState((today || '').slice(0, 4));
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [showAllBranchRequests, setShowAllBranchRequests] = useState(false);
  const [detailStudentId, setDetailStudentId] = useState('');
  const [detailInitialView, setDetailInitialView] = useState('view');
  const [paymentStudentId, setPaymentStudentId] = useState('');
  const [paymentInitialStatus, setPaymentInitialStatus] = useState('');
  const [openPaymentMenuId, setOpenPaymentMenuId] = useState('');
  const [quickActionBusyId, setQuickActionBusyId] = useState('');
  const [quickPreview, setQuickPreview] = useState(null);
  const [quickQrBusy, setQuickQrBusy] = useState(false);
  const [quickQrError, setQuickQrError] = useState('');
  const [quickQrCopied, setQuickQrCopied] = useState(false);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [confirmDeleteRequestId, setConfirmDeleteRequestId] = useState('');
  const [deletingRequestId, setDeletingRequestId] = useState('');
  const [requestActionError, setRequestActionError] = useState('');
  const detailDialog = useRef(null);
  const paymentDialog = useRef(null);
  const quickPreviewDialog = useRef(null);
  const requestsDialog = useRef(null);

  const orderedShifts = sortShifts(shifts);
  const allPendingRequests = allStudents.filter(({ assignment }) => !assignment);
  const branchPendingRequests = allPendingRequests.filter(({ intakeBranch }) =>
    !branch || !intakeBranch || intakeBranch.toLowerCase() === branch.toLowerCase());
  const otherBranchPendingCount = allPendingRequests.length - branchPendingRequests.length;
  const pendingRequests = showAllBranchRequests ? allPendingRequests : branchPendingRequests;
  const assignedStudents = students.filter(({ assignment }) => Boolean(assignment)).map((student) => {
    const { assignment, subscriptions = [] } = student;
    if (studentStatus(assignment) !== 'approved') return student;
    const primary = subscriptions.find((term) => activeMembership(term, today))
      ?? subscriptions.find((term) => term.isCurrentAssignment);
    if (!primary) return student;
    return {
      ...student,
      assignment: primary,
      membershipPayment: primary,
      membershipPaid: primary.paid,
      otherSubs: subscriptions.filter((term) => term !== primary),
    };
  });
  const activeCount = assignedStudents.filter(({ assignment }) => activeMembership(assignment, today)).length;
  const endingCount = assignedStudents.filter(({ assignment }) => endingMembership(assignment, today)).length;
  const dueCount = assignedStudents.filter((student) => outstandingFee(student, today) > 0).length;
  const vacatedCount = assignedStudents.filter(({ assignment }) => studentStatus(assignment) === 'vacated').length;

  const filterTabs = [
    ['all', 'All', assignedStudents.length],
    ['active', 'Active', activeCount],
    ['ending', 'Ending', endingCount],
    ['due', 'Fee due', dueCount],
    ['vacated', 'Unassigned', vacatedCount],
  ];

  const shiftCount = (shiftName) => assignedStudents.filter(({ assignment }) =>
    assignment && assignment.state !== 'vacated' && assignment.shift === shiftName).length;

  const baseYear = Number((today || '2026').slice(0, 4)) || new Date().getFullYear();
  const yearOptions = [...new Set([
    String(baseYear - 1),
    String(baseYear),
    String(baseYear + 1),
    ...assignedStudents.flatMap(({ assignment, createdAt, assignmentHistory }) => [
      assignment?.validFrom?.slice(0, 4),
      assignment?.validUntil?.slice(0, 4),
      createdAt?.slice(0, 4),
      ...(assignmentHistory ?? []).flatMap((term) => [term?.validFrom?.slice(0, 4), term?.validUntil?.slice(0, 4)]),
    ]).filter((value) => /^\d{4}$/.test(value ?? '')),
  ])].sort((a, b) => b.localeCompare(a));

  const monthNames = [
    ['01', 'January'], ['02', 'February'], ['03', 'March'], ['04', 'April'],
    ['05', 'May'], ['06', 'June'], ['07', 'July'], ['08', 'August'],
    ['09', 'September'], ['10', 'October'], ['11', 'November'], ['12', 'December'],
  ];
  const [selectedMonthYear, selectedMonthNum] = (filterMonth || (today || '2026-12').slice(0, 7)).split('-');

  const matchesDateBounds = (targetDate) => {
    if (!targetDate) return false;
    if (periodMode === 'date') return !filterDate || targetDate === filterDate;
    if (periodMode === 'month') return !filterMonth || targetDate.slice(0, 7) === filterMonth;
    if (periodMode === 'year') return !filterYear || targetDate.slice(0, 4) === filterYear;
    if (periodMode === 'range') {
      if (rangeStart && targetDate < rangeStart) return false;
      if (rangeEnd && targetDate > rangeEnd) return false;
      return true;
    }
    return true;
  };

  const matchesPeriod = (student) => {
    if (periodMode === 'all') return true;
    if (dateBasis === 'history') {
      const terms = [
        ...(student.assignment ? [student.assignment] : []),
        ...(student.otherSubs ?? []),
        ...(student.assignmentHistory ?? []),
      ];
      return terms.some((term) => matchesDateBounds(term?.validFrom || '') || matchesDateBounds(term?.validUntil || ''));
    }
    const targetDate = dateBasis === 'ending'
      ? (student.assignment?.validUntil || '')
      : (student.assignment?.validFrom || student.createdAt?.slice(0, 10) || '');
    return matchesDateBounds(targetDate);
  };

  const hasExtraFilters = paymentFilter !== 'all' || periodMode !== 'all';
  const clearAllFilters = () => {
    setShiftFilter('all');
    setStatus('all');
    setQuery('');
    setPaymentFilter('all');
    setPeriodMode('all');
    setDateBasis('joining');
    setFilterDate(today || '');
    setFilterMonth((today || '').slice(0, 7));
    setFilterYear((today || '').slice(0, 4));
    setRangeStart('');
    setRangeEnd('');
  };

  const search = query.trim().toLowerCase();
  const visible = assignedStudents.filter((student) => {
    const { name, email, phone, assignment } = student;
    if (shiftFilter !== 'all') {
      if (shiftFilter === 'unassigned') {
        if (assignment?.state !== 'vacated') return false;
      } else if (!assignment || assignment.state === 'vacated' || assignment.shift !== shiftFilter) {
        return false;
      }
    }
    if (paymentFilter !== 'all') {
      const isPaid = Boolean(student.membershipPaid) && outstandingFee(student, today) === 0;
      if (paymentFilter === 'paid' && !isPaid) return false;
      if (paymentFilter === 'pending' && isPaid) return false;
    }
    if (!matchesPeriod(student)) return false;
    const filters = {
      all: true,
      active: activeMembership(assignment, today),
      ending: endingMembership(assignment, today),
      due: outstandingFee(student, today) > 0,
      new: student.createdAt?.slice(0, 10) >= newSince,
      [studentStatus(assignment)]: true,
    };
    return filters[status] && [name, email, phone, assignment?.seat].some((value) => String(value ?? '').toLowerCase().includes(search));
  });

  const detailStudent = allStudents.find(({ _id }) => _id === detailStudentId) ?? null;
  const paymentStudent = allStudents.find(({ _id }) => _id === paymentStudentId) ?? null;

  useEffect(() => {
    if (detailStudent && detailDialog.current && !detailDialog.current.open) {
      detailDialog.current.showModal();
    } else if (!detailStudent && detailDialog.current?.open) {
      detailDialog.current.close();
    }
  }, [detailStudent]);

  const isQuickStatusChange = Boolean(paymentStudent && (paymentInitialStatus === 'paid' || paymentInitialStatus === 'pending'));

  useEffect(() => {
    if (paymentStudent && !isQuickStatusChange && paymentDialog.current && !paymentDialog.current.open) {
      paymentDialog.current.showModal();
    } else if ((!paymentStudent || isQuickStatusChange) && paymentDialog.current?.open) {
      paymentDialog.current.close();
    }
  }, [paymentStudent, isQuickStatusChange]);

  useEffect(() => {
    if (requestsOpen && requestsDialog.current && !requestsDialog.current.open) {
      requestsDialog.current.showModal();
    } else if (!requestsOpen && requestsDialog.current?.open) {
      requestsDialog.current.close();
    }
  }, [requestsOpen]);

  const focusedRow = useRef(null);
  useEffect(() => {
    if (!studentFocus || !focusedRow.current) return;
    focusedRow.current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    onStudentFocused();
  }, [studentFocus, onStudentFocused]);

  useEffect(() => {
    if (renewalFocus) {
      setSelectedId(renewalFocus);
      setDetailInitialView('renew');
      setDetailStudentId(renewalFocus);
      onRenewalOpened?.();
    }
  }, [renewalFocus]);

  function openDetail(id, view = 'view') {
    setSelectedId(id);
    setDetailInitialView(view);
    setDetailStudentId(id);
  }

  function openPayment(id, initialStatus = '') {
    setOpenPaymentMenuId('');
    setSelectedId(id);
    setPaymentInitialStatus(initialStatus);
    setPaymentStudentId(id);
  }

  useEffect(() => {
    if (quickPreview?.url && quickPreview.type === 'receipt') {
      return () => URL.revokeObjectURL(quickPreview.url);
    }
  }, [quickPreview]);

  useEffect(() => {
    const dialog = quickPreviewDialog.current;
    if (!dialog) return;
    if (quickPreview && !dialog.open) dialog.showModal();
    else if (!quickPreview && dialog.open) dialog.close();
  }, [quickPreview]);

  async function downloadReceiptForStudent(student) {
    if (quickActionBusyId) return;
    setQuickActionBusyId(student._id);
    try {
      const data = await request('owner/students/' + student._id + '/payment-requests');
      const receipts = (data?.receipts ?? []).filter((r) => r.amountPaise > 0 && r.date);
      const { assignment, membershipPayment } = student;
      const receipt = receipts.find((r) => r.membership
        ? r.membership.validFrom === assignment.validFrom && r.membership.validUntil === assignment.validUntil
        : r.date >= assignment.validFrom && r.date <= assignment.validUntil);
      if (!receipt) {
        setMessage('No receipt found for this student yet.');
        return;
      }
      const meta = receiptMeta(receipt, student.name, data?.phone ?? student.phone, assignment, membershipPayment?.balancePaise, {
        studentMeta: data?.studentDetails ?? { _id: student._id, email: student.email, phone: student.phone, address: student.address, createdAt: student.createdAt },
        branchDetails: data?.branchDetails,
        totalFeePaise: membershipPayment?.feePaise,
        paidTotalPaise: membershipPayment?.receivedPaise,
      });
      const pdf = await createReceiptPdf('Payment receipt', [], meta);
      const safeName = student.name?.trim().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60) || 'student';
      const filename = `${safeName}-receipt-${receipt.date}-${String(receipt._id).slice(-8)}.pdf`;
      const file = new File([pdf], filename, { type: 'application/pdf' });
      const messageText = [
        'Vision Space · Payment receipt',
        `Student: ${student.name}`,
        `Receipt No: ${String(receipt._id).slice(-8).toUpperCase()}`,
        `Date: ${formatDate(receipt.date)}`,
        `Amount received: ${amountLabel(receipt.amountPaise)}`,
        `Payment mode: ${receipt.accountName || receipt.method || '—'}`,
      ].join('\n');
      setQuickPreview({
        type: 'receipt',
        studentName: student.name,
        phone: data?.phone ?? student.phone ?? '',
        url: URL.createObjectURL(file),
        filename,
        file,
        message: messageText,
      });
    } catch {
      openPayment(student._id, '');
    } finally {
      setQuickActionBusyId('');
    }
  }

  function makeLocalUpiUrl(upiId, amountPaise) {
    const params = new URLSearchParams({
      pa: upiId,
      pn: 'Vision Space',
      tn: 'Vision Space library fee',
      am: (amountPaise / 100).toFixed(2),
      cu: 'INR',
    });
    return 'upi://pay?' + params.toString();
  }

  async function buildQrPreviewData(student, data, pendingQr, overrideUpiId = '', overrideAmountPaise = null) {
    const assignedFeePaise = student.assignment?.feePaise ?? 0;
    const balancePaise = student.membershipPayment?.balancePaise;
    const duePaise = (balancePaise != null && balancePaise > 0) ? balancePaise : 0;
    const suggestedPaise = duePaise > 0 ? duePaise : assignedFeePaise;
    const upiId = overrideUpiId || (pendingQr?.upiUrl
      ? new URL(pendingQr.upiUrl).searchParams.get('pa') || ''
      : data?.defaultUpiId || '');
    const amountPaise = overrideAmountPaise != null ? overrideAmountPaise : (pendingQr?.amountPaise ?? suggestedPaise);
    const amountValue = amountPaise > 0 ? (amountPaise / 100).toFixed(2) : '';
    const accounts = data?.accounts ?? [];
    const previousId = pendingQr?.accountId;
    const legacyMethod = previousId === 'default:Bank transfer' ? 'Bank transfer' : 'UPI';
    const firstUpiAccount = accounts.find(({ method }) => method === 'UPI' || method === 'Bank transfer')?.id;
    const accountId = ['default:UPI', 'default:Bank transfer'].includes(previousId)
      ? accounts.find(({ id, method }) => id.startsWith('default:') && method === legacyMethod)?.id
      : previousId ?? data?.accountId ?? firstUpiAccount;
    const upiUrl = pendingQr?.upiUrl && !overrideUpiId && overrideAmountPaise == null
      ? pendingQr.upiUrl
      : (upiId && amountPaise > 0 ? makeLocalUpiUrl(upiId, amountPaise) : '');
    const qrSrc = upiUrl ? await (async () => {
      const { default: qrcode } = await import('qrcode-generator');
      const code = qrcode(0, 'M');
      code.addData(upiUrl);
      code.make();
      return code.createDataURL(6, 20);
    })() : '';
    const safeName = student.name?.trim().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60) || 'student';
    const studentUrl = data?.studentUrl;
    let shareableUrl = false;
    try {
      shareableUrl = Boolean(studentUrl && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(studentUrl).hostname));
    } catch { shareableUrl = false; }
    const messageText = amountPaise > 0
      ? `Your Vision Space library fee payment request is for ${amountLabel(amountPaise)}.${upiId ? `\nUPI ID: ${upiId}` : ''}${
        shareableUrl ? `\nOpen Payments to view your QR: ${studentUrl}` : ''}`
      : 'Please complete your Vision Space library fee payment.';
    return {
      type: 'qr',
      studentId: student._id,
      studentName: student.name,
      student,
      phone: data?.phone ?? student.phone ?? '',
      url: qrSrc,
      upiUrl,
      filename: `${safeName}-payment-qr.gif`,
      requestId: pendingQr?._id ?? '',
      upiId,
      accountId: accountId ?? '',
      accounts,
      amountValue,
      amountText: amountPaise > 0 ? amountLabel(amountPaise) : '',
      duePaise,
      assignedFeePaise,
      studentUrl,
      defaultUpiId: data?.defaultUpiId ?? '',
      message: messageText,
    };
  }

  async function downloadPaymentQrForStudent(student) {
    if (quickActionBusyId) return;
    setQuickActionBusyId(student._id);
    setQuickQrError('');
    try {
      const endpoint = 'owner/students/' + student._id + '/payment-requests';
      const data = await request(endpoint);
      const pendingQr = (data?.requests ?? []).find((r) => r.status === 'pending' && r.upiUrl) ?? null;
      setQuickPreview(await buildQrPreviewData(student, data, pendingQr));
    } catch {
      setQuickPreview(await buildQrPreviewData(student, { phone: student.phone ?? '' }, null));
    } finally {
      setQuickActionBusyId('');
    }
  }

  function makeQrPngBlobPromise(upiUrl) {
    return import('qrcode-generator').then(({ default: qrcode }) => new Promise((resolve, reject) => {
      try {
        const code = qrcode(0, 'M');
        code.addData(upiUrl);
        code.make();
        const count = code.getModuleCount();
        const quiet = 4;
        const cell = 10;
        const size = (count + quiet * 2) * cell;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#000000';
        for (let r = 0; r < count; r++) {
          for (let c = 0; c < count; c++) {
            if (code.isDark(r, c)) {
              ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
            }
          }
        }
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('QR export failed'))), 'image/png');
      } catch (err) {
        reject(err);
      }
    }));
  }

  function copyQrImageNow(upiUrl) {
    if (!upiUrl || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      return Promise.resolve(false);
    }
    try {
      // Pass the PNG blob promise synchronously to preserve Chrome's user gesture!
      return navigator.clipboard.write([new ClipboardItem({ 'image/png': makeQrPngBlobPromise(upiUrl) })])
        .then(() => true)
        .catch(() => false);
    } catch {
      return Promise.resolve(false);
    }
  }

  async function handleCopyQr() {
    if (!quickPreview?.upiUrl) return;
    const ok = await copyQrImageNow(quickPreview.upiUrl);
    if (ok) {
      setQuickQrCopied(true);
      setMessage('QR image copied! Press Ctrl+V in WhatsApp to paste.');
      setTimeout(() => setQuickQrCopied(false), 2500);
    } else {
      setQuickQrError('Clipboard blocked — use Download QR and attach it in WhatsApp.');
    }
  }

  async function buildQuickQrPdfBlob() {
    if (!quickPreview?.url) return null;
    const student = quickPreview.student;
    const amountPaise = Math.round((Number(quickPreview.amountValue) || 0) * 100);
    return createPaymentQrPdf({
      studentName: quickPreview.studentName,
      phone: quickPreview.phone,
      upiId: quickPreview.upiId,
      amountPaise,
      qrDataUrl: quickPreview.url,
      seat: student?.assignment?.seat || '',
      shift: student?.assignment?.shift ? shiftDisplayName(student.assignment.shift) : '',
      branchName: student?.assignment?.branch || '',
    });
  }

  async function handleDownloadQrPdf() {
    if (!quickPreview?.url || quickQrBusy) return;
    setQuickQrBusy(true);
    setQuickQrError('');
    try {
      const pdf = await buildQuickQrPdfBlob();
      if (!pdf) return;
      const url = URL.createObjectURL(pdf);
      const safeName = quickPreview.studentName?.trim().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60) || 'student';
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeName}-payment-qr.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setMessage('Payment QR PDF downloaded! WhatsApp mein attach karke send karo.');
    } catch {
      setQuickQrError('Could not generate Payment QR PDF.');
    } finally {
      setQuickQrBusy(false);
    }
  }

  async function handleOpenQrPdf() {
    if (!quickPreview?.url || quickQrBusy) return;
    setQuickQrBusy(true);
    setQuickQrError('');
    try {
      const pdf = await buildQuickQrPdfBlob();
      if (!pdf) return;
      const url = URL.createObjectURL(pdf);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setQuickQrError('Could not open Payment QR PDF.');
    } finally {
      setQuickQrBusy(false);
    }
  }

  async function shareQrOnWhatsApp(event) {
    event.preventDefault();
    if (!quickPreview?.upiUrl) return;
    const copyPromise = copyQrImageNow(quickPreview.upiUrl);
    const copied = await copyPromise;
    window.open(whatsappLink(quickPreview.message, quickPreview.phone), '_blank', 'noopener,noreferrer');
    if (copied) {
      setQuickQrCopied(true);
      setMessage('QR copied! WhatsApp mein Ctrl+V dabao aur Enter press karo.');
      setTimeout(() => setQuickQrCopied(false), 2500);
    } else {
      const link = document.createElement('a');
      link.href = quickPreview.url;
      link.download = quickPreview.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setMessage('QR downloaded! Drag or attach it into the WhatsApp chat.');
    }
  }

  function toggleExpandRow(student) {
    const { _id } = student;
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(_id)) next.delete(_id);
      else next.add(_id);
      return next;
    });
  }

  async function saveQuickQr(event) {
    event.preventDefault();
    if (!quickPreview || quickPreview.type !== 'qr' || quickQrBusy) return;
    const form = new FormData(event.currentTarget);
    const upiId = String(form.get('upiId') ?? '').trim();
    const amountStr = String(form.get('amount') ?? '').trim();
    const amountNum = Number(amountStr);
    if (!/^[^@\s]+@[^@\s]+$/.test(upiId)) {
      setQuickQrError('Enter a valid UPI ID (e.g. name@bank).');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setQuickQrError('Enter a valid amount above 0.');
      return;
    }
    const amountPaise = Math.round(amountNum * 100);
    setQuickQrBusy(true);
    setQuickQrError('');
    let savedRequest = null;
    try {
      if (quickPreview.accountId && quickPreview.duePaise > 0 && amountPaise <= quickPreview.duePaise) {
        const endpoint = 'owner/students/' + quickPreview.studentId + '/payment-requests';
        const result = await request(endpoint, {
          upiId,
          amount: (amountPaise / 100).toFixed(2),
          accountId: quickPreview.accountId,
          ...(quickPreview.requestId ? { replaceId: quickPreview.requestId } : {}),
        });
        savedRequest = result?.paymentRequest ?? null;
      }
    } catch {
      // Fall back to direct scannable UPI QR preview without blocking generation.
    }
    try {
      const nextPreview = await buildQrPreviewData(
        quickPreview.student,
        {
          phone: quickPreview.phone,
          studentUrl: quickPreview.studentUrl,
          defaultUpiId: quickPreview.defaultUpiId,
          accounts: quickPreview.accounts,
          accountId: quickPreview.accountId,
        },
        savedRequest,
        savedRequest ? '' : upiId,
        savedRequest ? null : amountPaise,
      );
      setQuickPreview(nextPreview);
      setMessage('Payment QR generated.');
    } catch (error) {
      setQuickQrError(error.message || 'Could not generate payment QR.');
    } finally {
      setQuickQrBusy(false);
    }
  }

  async function cancelQuickQr() {
    if (!quickPreview?.requestId || quickQrBusy) return;
    setQuickQrBusy(true);
    setQuickQrError('');
    try {
      await request(`owner/students/${quickPreview.studentId}/payment-requests/${quickPreview.requestId}/status`, {
        status: 'cancelled',
      });
      const nextPreview = await buildQrPreviewData(
        quickPreview.student,
        { phone: quickPreview.phone, studentUrl: quickPreview.studentUrl, defaultUpiId: quickPreview.defaultUpiId },
        null,
      );
      setQuickPreview(nextPreview);
      setMessage('Payment QR cancelled.');
    } catch (error) {
      setQuickQrError(error.message || 'Could not cancel payment QR.');
    } finally {
      setQuickQrBusy(false);
    }
  }

  return (
    <section id="students" className="student-workspace student-mgmt-workspace" aria-labelledby="student-workspace-title">
      <header className="student-workspace-title workspace-heading">
        <div>
          <h2 id="student-workspace-title">Student Management</h2>
          <p className="portal-muted">
            {assignedStudents.length} assigned · {branchPendingRequests.length} pending {branchPendingRequests.length === 1 ? 'request' : 'requests'}
            {otherBranchPendingCount > 0 && ` (+${otherBranchPendingCount} other branch)`}
          </p>
        </div>
        <div className="student-mgmt-header-actions">
          <button type="button"
            className={`portal-secondary student-requests-trigger${allPendingRequests.length ? ' student-requests-trigger--active' : ''}`}
            onClick={() => setRequestsOpen(true)}>
            Requests <span className="student-requests-badge">{branchPendingRequests.length}</span>
          </button>
          <StudentIntake request={request} onCreated={onCreated} branch={branch}
            branches={registeredBranches} registrationSettings={registrationSettings} />
        </div>
      </header>

      <div className="student-mgmt-shift-tabs" role="tablist" aria-label="Filter students by shift">
        <button type="button" role="tab" aria-selected={shiftFilter === 'all'}
          className="student-mgmt-shift-tab" onClick={() => setShiftFilter('all')}>
          All Shifts ({assignedStudents.length})
        </button>
        {orderedShifts.map((shiftName) => (
          <button key={shiftName} type="button" role="tab" aria-selected={shiftFilter === shiftName}
            className="student-mgmt-shift-tab" onClick={() => setShiftFilter(shiftName)}>
            <span className="shift-dot" data-shift-color={shiftColorKey(shiftName)} aria-hidden="true" />
            {shiftDisplayName(shiftName)} ({shiftCount(shiftName)})
          </button>
        ))}
        {vacatedCount > 0 && (
          <button type="button" role="tab" aria-selected={shiftFilter === 'unassigned'}
            className="student-mgmt-shift-tab" onClick={() => setShiftFilter('unassigned')}>
            Unassigned ({vacatedCount})
          </button>
        )}
      </div>

      <div className="student-directory-toolbar student-directory-toolbar--extended">
        <div className="student-directory-toolbar-row">
          <div className="portal-form student-directory-search">
            <label className="workspace-search" aria-label="Search students">
              <ActionIcon name="search" />
              <input type="search" value={query} placeholder="Search name, email, phone, seat…"
                onChange={(event) => setQuery(event.target.value)} />
            </label>
          </div>
          <div className="student-filter-strip" role="group" aria-label="Filter students">
            <div className="student-filter-group">
              <span className="student-filter-label">Status</span>
              <select aria-label="Filter by student status" value={status} onChange={(event) => setStatus(event.target.value)}>
                {filterTabs.map(([id, label, count]) => (
                  <option key={id} value={id}>{label} ({count})</option>
                ))}
              </select>
            </div>
            <span className="student-filter-divider" aria-hidden="true" />
            <div className="student-filter-group">
              <span className="student-filter-label">Payment</span>
              <div className="student-segmented" role="group" aria-label="Payment status">
                {[['all', 'All'], ['paid', 'Paid'], ['pending', 'Pending']].map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={paymentFilter === id}
                    className={paymentFilter === id ? 'is-active' : undefined}
                    onClick={() => setPaymentFilter(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <span className="student-filter-divider" aria-hidden="true" />
            <div className="student-filter-group student-filter-group--period">
              <span className="student-filter-label">Period</span>
              <select aria-label="Filter by period" value={periodMode} onChange={(event) => setPeriodMode(event.target.value)}>
                <option value="all">All time</option>
                <option value="month">By month</option>
                <option value="date">By date</option>
                <option value="range">Date range</option>
                <option value="year">By year</option>
              </select>
              {periodMode !== 'all' && (
                <select aria-label="Match date type" value={dateBasis} onChange={(event) => setDateBasis(event.target.value)}>
                  <option value="joining">Joining date</option>
                  <option value="ending">Ending date</option>
                  <option value="history">Any term (incl. history)</option>
                </select>
              )}
              {periodMode === 'date' && (
                <input type="date" aria-label="Select date" value={filterDate} onChange={(event) => setFilterDate(event.target.value)} />
              )}
              {periodMode === 'month' && (
                <>
                  <select aria-label="Select month" value={selectedMonthNum || '01'}
                    onChange={(event) => setFilterMonth(`${selectedMonthYear || String(baseYear)}-${event.target.value}`)}>
                    {monthNames.map(([num, label]) => <option key={num} value={num}>{label}</option>)}
                  </select>
                  <select aria-label="Select year" value={selectedMonthYear || String(baseYear)}
                    onChange={(event) => setFilterMonth(`${event.target.value}-${selectedMonthNum || '01'}`)}>
                    {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                  </select>
                </>
              )}
              {periodMode === 'year' && (
                <select aria-label="Select year" value={filterYear} onChange={(event) => setFilterYear(event.target.value)}>
                  {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              )}
              {periodMode === 'range' && (
                <div className="student-filter-range">
                  <input type="date" aria-label="From date" value={rangeStart} onChange={(event) => setRangeStart(event.target.value)} />
                  <span>to</span>
                  <input type="date" aria-label="To date" value={rangeEnd} onChange={(event) => setRangeEnd(event.target.value)} />
                </div>
              )}
            </div>
            <div className="student-filter-summary">
              <span className="student-filter-showing">
                <strong>{visible.length}</strong> / {assignedStudents.length}
              </span>
              {(shiftFilter !== 'all' || status !== 'all' || query || hasExtraFilters) && (
                <button type="button" className="student-filter-reset" onClick={clearAllFilters}>
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {!visible.length ? (
        <div className="portal-card portal-empty" role="status">
          <p>{assignedStudents.length ? 'No matching students.' : pendingRequests.length ? 'No assigned students yet. Open Requests to assign pending students.' : 'No students yet.'}</p>
          {(shiftFilter !== 'all' || status !== 'all' || query || hasExtraFilters) && (
            <button type="button" className="portal-secondary" onClick={clearAllFilters}>
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="portal-card student-mgmt-table-card">
          <div className="portal-table-scroll" tabIndex={0} role="region" aria-label="Students table">
            <table className="student-mgmt-table vs-cards">
              <thead>
                <tr>
                  <th scope="col">S.No</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Seat No.</th>
                  <th scope="col">Shift</th>
                  <th scope="col">Duration</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((student, index) => {
                  const { _id, name, email, phone, assignment, membershipPaid, membershipPayment, otherSubs = [] } = student;
                  const activeSeat = assignment && assignment.state !== 'vacated' ? assignment : null;
                  const hasMultipleSubs = otherSubs.length > 0;
                  const { seat: rowSeat, shift: rowShift, validFrom: rowValidFrom, validUntil: rowValidUntil } = activeSeat ?? {};
                  const rowPaid = Boolean(membershipPaid);
                  const rowDuePaise = membershipPayment?.balancePaise ?? (activeSeat && !rowPaid ? activeSeat.feePaise : 0);
                  const canOpenPayment = assignment.state !== 'reserved';
                  const canChangePayment = assignment.isCurrentAssignment !== false;
                  const duration = rowValidFrom && rowValidUntil
                    ? `${formatDate(rowValidFrom)} – ${formatDate(rowValidUntil)}`
                    : '—';
                  const isExpanded = hasMultipleSubs && expandedIds.has(_id);
                  return (
                    <Fragment key={_id}>
                    <tr ref={studentFocus === _id ? focusedRow : null} data-selected={selectedId === _id}
                      className={isExpanded ? 'is-expanded' : undefined} onClick={() => openDetail(_id)}>
                      <td className="student-mgmt-sno" onClick={hasMultipleSubs ? (event) => event.stopPropagation() : undefined}>
                        {hasMultipleSubs ? (
                          <button type="button" className="student-mgmt-expand-btn"
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? 'Hide' : 'Show'} additional subscriptions for ${name}`}
                            title={isExpanded ? 'Hide added subscriptions' : `Show ${otherSubs.length} more ${otherSubs.length === 1 ? 'subscription' : 'subscriptions'}`}
                            onClick={() => toggleExpandRow(student)}>
                            <span className="student-mgmt-expand-caret" aria-hidden="true">▸</span>
                            <span>{index + 1}</span>
                          </button>
                        ) : (
                          <span>{index + 1}</span>
                        )}
                      </td>
                      <td className="vs-card-head">
                        <div className="student-mgmt-name">
                          <strong>{name}</strong>
                          {email && <small>{email}</small>}
                        </div>
                      </td>
                      <td data-label="Phone">{phone || '—'}</td>
                      <td data-label="Seat" className="student-mgmt-seat">{rowSeat || '—'}</td>
                      <td data-label="Shift">
                        {rowShift ? (
                          <span className="shift-pill" data-shift-color={shiftColorKey(rowShift)}>
                            {shiftDisplayName(rowShift)}
                          </span>
                        ) : <span className="portal-muted">Unassigned</span>}
                      </td>
                      <td data-label="Duration" className="student-mgmt-duration">
                        {duration}
                        {otherSubs.some((term) => term.status === 'Upcoming') && (
                          <button type="button" className="student-mgmt-expand-btn"
                            aria-expanded={isExpanded} aria-controls={`subscriptions-${_id}`}
                            onClick={(event) => { event.stopPropagation(); toggleExpandRow(student); }}>
                            Upcoming <span className="student-mgmt-expand-caret" aria-hidden="true">▸</span>
                          </button>
                        )}
                      </td>
                      <td data-label="Payment" onClick={(event) => event.stopPropagation()} className="student-mgmt-payment-cell vs-card-full">
                        {canOpenPayment ? (
                          <div className="student-mgmt-payment-inline">
                            {canChangePayment ? <div className="owner-payment-status-picker student-mgmt-payment-picker"
                              onBlur={(event) => {
                                if (!event.currentTarget.contains(event.relatedTarget)) {
                                  setOpenPaymentMenuId((current) => current === _id ? '' : current);
                                }
                              }}
                              onKeyDown={(event) => {
                                if (event.key === 'Escape' && openPaymentMenuId === _id) {
                                  event.preventDefault();
                                  setOpenPaymentMenuId('');
                                }
                              }}>
                              <button type="button"
                                aria-expanded={openPaymentMenuId === _id}
                                aria-haspopup="menu"
                                className={`student-mgmt-payment-btn${rowPaid ? ' is-paid' : ' is-pending'}`}
                                onClick={() => setOpenPaymentMenuId((current) => current === _id ? '' : _id)}>
                                {rowPaid ? 'Paid' : `Pending${rowDuePaise ? ` · ${amountLabel(rowDuePaise)}` : ''}`}
                                <span aria-hidden="true">⌄</span>
                              </button>
                              {openPaymentMenuId === _id && (
                                <div className="owner-payment-status-options student-mgmt-payment-menu"
                                  role="menu" aria-label={`Payment status for ${name}`}>
                                  <button type="button" role="menuitemradio" aria-checked={!rowPaid}
                                    onClick={() => {
                                      if (!rowPaid) { setOpenPaymentMenuId(''); return; }
                                      openPayment(_id, 'pending');
                                    }}>
                                    Pending
                                  </button>
                                  <button type="button" role="menuitemradio" aria-checked={Boolean(rowPaid)}
                                    onClick={() => {
                                      if (rowPaid) { setOpenPaymentMenuId(''); return; }
                                      openPayment(_id, 'paid');
                                    }}>
                                    Paid
                                  </button>
                                </div>
                              )}
                            </div> : (
                              <span className={`student-mgmt-sub-pay${rowPaid ? ' is-paid' : ' is-pending'}`}>
                                {rowPaid ? 'Paid' : `Pending${rowDuePaise ? ` · ${amountLabel(rowDuePaise)}` : ''}`}
                              </span>
                            )}
                            {rowPaid && (
                              <button type="button"
                                className="student-mgmt-payment-quick-btn is-receipt"
                                disabled={quickActionBusyId === _id}
                                title={`Download receipt for ${name}`}
                                aria-label={`Download receipt for ${name}`}
                                onClick={() => downloadReceiptForStudent(student)}>
                                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M6 2h9l5 5v15l-3-2-2 2-3-2-3 2-2-2-3 2V4a2 2 0 0 1 2-2z" />
                                  <path d="M12 10v6" />
                                  <path d="m9 13 3 3 3-3" />
                                </svg>
                              </button>
                            )}
                            {canChangePayment && <button type="button"
                              className="student-mgmt-payment-quick-btn is-qr"
                              disabled={quickActionBusyId === _id}
                              title={`Payment QR for ${name}`}
                              aria-label={`Payment QR for ${name}`}
                              onClick={() => downloadPaymentQrForStudent(student)}>
                              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="3" width="7" height="7" rx="1" />
                                <rect x="14" y="3" width="7" height="7" rx="1" />
                                <rect x="3" y="14" width="7" height="7" rx="1" />
                                <path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M18 18h3v3h-3z" />
                              </svg>
                            </button>}
                          </div>
                        ) : <span className="portal-muted">—</span>}
                      </td>
                      <td className="vs-card-actions" onClick={(event) => event.stopPropagation()}>
                        <div className="student-mgmt-actions">
                          <button type="button" className="student-mgmt-icon-btn" title={`View ${name}`} aria-label={`View ${name}`}
                            onClick={() => openDetail(_id)}>
                            <ActionIcon name="eye" />
                          </button>
                          <button type="button" className="student-mgmt-icon-btn" title={`Edit ${name}`} aria-label={`Edit ${name}`}
                            onClick={() => openDetail(_id, 'edit')}>
                            <ActionIcon name="edit" />
                          </button>
                          <button type="button" className="student-mgmt-icon-btn student-mgmt-icon-btn--danger" title={`Delete ${name}`} aria-label={`Delete ${name}`}
                            onClick={() => openDetail(_id, 'delete')}>
                            <ActionIcon name="delete" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr id={`subscriptions-${_id}`} className="student-mgmt-expand-row">
                        <td colSpan={8}>
                          <div className="student-mgmt-sub-panel">
                            <table className="student-mgmt-sub-table vs-cards" aria-label={`Additional subscriptions for ${name}`}>
                              <thead>
                                <tr>
                                  <th scope="col">Subscription</th>
                                  <th scope="col">Seat</th>
                                  <th scope="col">Shift</th>
                                  <th scope="col">Duration</th>
                                  <th scope="col">Fee</th>
                                  <th scope="col">Payment</th>
                                </tr>
                              </thead>
                              <tbody>
                                {otherSubs.map((row, idx) => (
                                  <tr key={`${row.validFrom}/${row.validUntil}`}>
                                    <td className="vs-card-head">
                                      <span className="student-mgmt-sub-label">
                                        <strong>Subscription {idx + 2}</strong>
                                        <span className="sdp-sub-status"
                                          data-active={row.status === 'Active' || row.status === 'Upcoming'}
                                          data-status={row.status.toLowerCase()}>
                                          {row.status}
                                        </span>
                                      </span>
                                    </td>
                                    <td data-label="Seat" className="student-mgmt-seat">{row.seat || '—'}</td>
                                    <td data-label="Shift">
                                      {row.shift ? (
                                        <span className="shift-pill" data-shift-color={shiftColorKey(row.shift)}>
                                          {shiftDisplayName(row.shift)}
                                        </span>
                                      ) : '—'}
                                    </td>
                                    <td data-label="Duration" className="student-mgmt-duration">
                                      {formatDate(row.validFrom)} – {formatDate(row.validUntil)}
                                    </td>
                                    <td data-label="Fee">{row.feePaise != null ? amountLabel(row.feePaise) : '—'}</td>
                                    <td data-label="Payment">
                                      <span className={`student-mgmt-sub-pay${row.paid ? ' is-paid' : ' is-pending'}`}>
                                        {row.paid ? 'Paid' : `Pending${row.balancePaise ? ` · ${amountLabel(row.balancePaise)}` : ''}`}
                                      </span>
                                      {row.paymentMode && <small className="student-mgmt-sub-mode"> · {row.paymentMode}</small>}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3-column clean student detail popup with in-popup Renew, Edit, Delete */}
      <dialog ref={detailDialog} className="student-profile-popup"
        aria-labelledby="student-detail-popup-title"
        onClose={() => { setDetailStudentId(''); setDetailInitialView('view'); setSelectedId(null); }}
        onClick={(event) => { if (event.target === event.currentTarget) detailDialog.current.close(); }}>
        {detailStudent && (
          <StudentDetailPopup key={`${detailStudent._id}-${detailInitialView}`}
            student={detailStudent} students={allStudents} seats={seats} shifts={shifts}
            defaultBranch={branch} initialView={detailInitialView}
            renewalMonths={renewalMonths} renewalPrices={renewalPrices} shiftDefaults={shiftDefaults} whatsapp={whatsapp}
            today={today} request={request} updateStudent={updateStudent}
            onRenewed={(id) => setExpandedIds((current) => new Set(current).add(id))}
            onDeleted={(id) => { setDetailStudentId(''); setSelectedId(null); onDeleted(id); }}
            registeredBranches={registeredBranches} recordReceipt={recordReceipt}
            setMessage={setMessage}
            onOpenPayments={(id) => { detailDialog.current.close(); openPayment(id, ''); }}
            onClose={() => detailDialog.current.close()} />
        )}
      </dialog>

      {/* Direct quick status confirmation (no intermediate Payments popup) */}
      {isQuickStatusChange && paymentStudent?.assignment && paymentStudent.assignment.state !== 'reserved' && (
        <OwnerPaymentRequests key={`quick-${paymentStudent._id}-${paymentInitialStatus}`}
          studentId={paymentStudent._id} studentName={paymentStudent.name} studentPhone={paymentStudent.phone}
          request={request} today={today} amountLabel={amountLabel}
          formatDate={formatDate} recordReceipt={recordReceipt} updateStudent={updateStudent}
          membershipPayment={paymentStudent.membershipPayment} membershipPaid={paymentStudent.membershipPaid}
          assignment={paymentStudent.assignment} QrLink={QrLink}
          initialStatus={paymentInitialStatus} statusOnly
          onClose={(msg) => {
            if (msg) setMessage(msg);
            setPaymentStudentId('');
            setPaymentInitialStatus('');
            setSelectedId(null);
          }} />
      )}

      {/* Focused Payment & QR modal opened only when explicitly requested */}
      <dialog ref={paymentDialog} className="portal-card student-action-dialog student-mgmt-payment-dialog"
        aria-labelledby="student-mgmt-payment-title"
        onClose={() => { setPaymentStudentId(''); setPaymentInitialStatus(''); setSelectedId(null); }}
        onClick={(event) => { if (event.target === event.currentTarget) paymentDialog.current.close(); }}>
        <header className="dialog-heading">
          <div>
            <h2 id="student-mgmt-payment-title">Payments · {paymentStudent?.name}</h2>
            {paymentStudent?.assignment && (
              <p className="portal-muted">
                Seat {paymentStudent.assignment.seat} · {shiftDisplayName(paymentStudent.assignment.shift)} · {paymentStudent.assignment.branch}
              </p>
            )}
          </div>
          <DialogClose label="Close payments" onClick={() => paymentDialog.current.close()} />
        </header>
        {!isQuickStatusChange && paymentStudent?.assignment && paymentStudent.assignment.state !== 'reserved' && (
          <OwnerPaymentRequests key={`${paymentStudent._id}-full`}
            studentId={paymentStudent._id} studentName={paymentStudent.name} studentPhone={paymentStudent.phone}
            request={request} today={today} amountLabel={amountLabel}
            formatDate={formatDate} recordReceipt={recordReceipt} updateStudent={updateStudent}
            membershipPayment={paymentStudent.membershipPayment} membershipPaid={paymentStudent.membershipPaid}
            assignment={paymentStudent.assignment} QrLink={QrLink} />
        )}
      </dialog>

      {/* Quick Receipt / Payment QR Preview Popup with Download + Share on WhatsApp */}
      <dialog ref={quickPreviewDialog}
        className={`portal-card student-action-dialog ${quickPreview?.type === 'receipt' ? 'receipt-preview-dialog' : 'quick-qr-preview-dialog'}`}
        aria-labelledby="quick-preview-title"
        onClose={() => { setQuickPreview(null); setQuickQrError(''); }}
        onClick={(event) => { if (event.target === event.currentTarget && !quickQrBusy) quickPreviewDialog.current.close(); }}>
        {quickPreview && <>
          <header className="dialog-heading">
            <div>
              <h2 id="quick-preview-title">
                {quickPreview.type === 'receipt' ? `Receipt · ${quickPreview.studentName}` : `Payment QR · ${quickPreview.studentName}`}
              </h2>
              {quickPreview.type === 'qr' && (quickPreview.amountText || quickPreview.upiId) && (
                <p className="portal-muted">
                  {[quickPreview.amountText, quickPreview.upiId].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <DialogClose label="Close preview" disabled={quickQrBusy} onClick={() => quickPreviewDialog.current.close()} />
          </header>
          {quickPreview.type === 'receipt' ? (
            <>
              <iframe className="receipt-preview-pdf" title="Payment receipt PDF preview" src={quickPreview.url} />
              <div className="whatsapp-actions quick-preview-actions">
                <a className="portal-primary" href={quickPreview.url} download={quickPreview.filename}>Download PDF</a>
                <a className="receipt-share-whatsapp" target="_blank" rel="noopener noreferrer"
                  href={whatsappLink(quickPreview.message, quickPreview.phone)}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                  </svg>
                  <span>Share on WhatsApp</span>
                </a>
                <a className="portal-secondary" href={quickPreview.url} target="_blank" rel="noopener">Open PDF</a>
              </div>
              <p className="portal-muted" style={{ margin: '0.5rem 0 0', fontSize: '0.8rem' }}>
                Download the PDF, then attach it in the WhatsApp chat.
              </p>
            </>
          ) : (
            <div className="quick-qr-layout">
              <div className="quick-qr-preview-body">
                {quickPreview.url ? (
                  <div className="portal-qr-frame">
                    <img src={quickPreview.url} alt={`Payment QR for ${quickPreview.studentName}`} />
                  </div>
                ) : (
                  <div className="portal-qr-frame quick-qr-empty">
                    <span>Enter UPI ID &amp; amount to generate QR</span>
                  </div>
                )}
                {quickPreview.url && (
                  <>
                    <div className="whatsapp-actions quick-preview-actions quick-preview-actions--center">
                      <button type="button" className="portal-primary" disabled={quickQrBusy} onClick={handleDownloadQrPdf}>
                        Download PDF
                      </button>
                      <button type="button" className="portal-secondary" disabled={quickQrBusy} onClick={handleOpenQrPdf}>
                        Open PDF
                      </button>
                      <a className="receipt-share-whatsapp" target="_blank" rel="noopener noreferrer"
                        href={whatsappLink(quickPreview.message, quickPreview.phone)}
                        onClick={shareQrOnWhatsApp}>
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                        </svg>
                        <span>Share on WhatsApp</span>
                      </a>
                      <button type="button" className="portal-secondary" onClick={handleCopyQr}>
                        {quickQrCopied ? 'Copied!' : 'Copy QR'}
                      </button>
                      <a className="portal-secondary" href={quickPreview.url} download={quickPreview.filename}>Download QR</a>
                    </div>
                    <p className="portal-muted quick-qr-note">
                      <strong>Download PDF</strong> karke WhatsApp mein attach karo, ya <strong>Share on WhatsApp</strong> dabake <strong>Ctrl+V</strong> se QR paste karo.
                    </p>
                  </>
                )}
              </div>
              <form key={`${quickPreview.studentId}-${quickPreview.requestId || 'new-qr'}-${quickPreview.amountValue}`} className="portal-form quick-qr-form" onSubmit={saveQuickQr}>
                {quickQrError && <p className="portal-alert" role="alert">{quickQrError}</p>}
                <label>UPI ID
                  <input name="upiId" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false}
                    defaultValue={quickPreview.upiId} placeholder="name@bank" maxLength={254} required disabled={quickQrBusy} />
                </label>
                <label>Amount (₹)
                  <input name="amount" type="number" inputMode="decimal"
                    defaultValue={quickPreview.amountValue}
                    min="0.01" max="9999999.99"
                    step="0.01" placeholder="Enter amount" required disabled={quickQrBusy} />
                  {quickPreview.duePaise > 0
                    ? <small>Balance due: {amountLabel(quickPreview.duePaise)}</small>
                    : quickPreview.assignedFeePaise > 0 && <small>Assigned fee: {amountLabel(quickPreview.assignedFeePaise)}</small>}
                </label>
                <div className="quick-qr-form-actions">
                  <button className="portal-primary" disabled={quickQrBusy}>
                    {quickQrBusy ? 'Saving…' : quickPreview.requestId ? 'Update QR' : 'Generate QR'}
                  </button>
                  {quickPreview.requestId && (
                    <button type="button" className="portal-secondary" disabled={quickQrBusy} onClick={cancelQuickQr}>
                      Cancel QR
                    </button>
                  )}
                </div>
                <p className="portal-muted quick-qr-note">
                  Enter a different UPI ID or amount above to generate a new payment QR.
                </p>
              </form>
            </div>
          )}
        </>}
      </dialog>

      {/* Right-side slide-over drawer for Google Login / Join QR / Pending Requests */}
      <dialog ref={requestsDialog} className="student-requests-drawer"
        aria-labelledby="student-requests-title"
        onClose={() => { setRequestsOpen(false); setConfirmDeleteRequestId(''); setRequestActionError(''); }}
        onClick={(event) => { if (event.target === event.currentTarget) requestsDialog.current.close(); }}>
        <div className="student-requests-drawer-panel">
          <header className="student-requests-drawer-header">
            <div className="student-requests-drawer-heading">
              <div className="student-requests-drawer-title-row">
                <h2 id="student-requests-title">Student Requests</h2>
                <span className="student-requests-count-pill">{pendingRequests.length}</span>
              </div>
              <p className="portal-muted">
                Waiting for seat assignment
                {branch && !showAllBranchRequests ? ` · ${branch} + unassigned` : ''}
              </p>
            </div>
            <DialogClose label="Close requests drawer" onClick={() => requestsDialog.current.close()} />
          </header>
          <div className="student-requests-drawer-body">
            {requestActionError && <p className="portal-alert" role="alert">{requestActionError}</p>}
            {otherBranchPendingCount > 0 && (
              <div className="student-requests-filter-bar">
                <button type="button" className="portal-secondary"
                  aria-pressed={showAllBranchRequests}
                  onClick={() => setShowAllBranchRequests((current) => !current)}>
                  {showAllBranchRequests ? `Show only ${branch}` : `Show all branches (+${otherBranchPendingCount})`}
                </button>
              </div>
            )}
            {pendingRequests.length ? (
              <ul className="student-requests-list">
                {pendingRequests.map((student) => (
                  <li key={student._id} className={`student-request-card${confirmDeleteRequestId === student._id ? ' student-request-card--confirming' : ''}`}>
                    <div className="student-request-top">
                      <span className="portal-student-initial student-request-avatar" aria-hidden="true">
                        {student.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
                      </span>
                      <div className="student-request-info">
                        <strong>{student.name}</strong>
                        <small>{student.email}</small>
                        {student.phone && <small className="student-request-phone">{student.phone}</small>}
                      </div>
                      <div className="student-request-side">
                        {canRemoveStudent && confirmDeleteRequestId !== student._id && (
                          <button type="button" className="student-request-delete-btn"
                            aria-label={`Delete request for ${student.name}`}
                            title="Delete request"
                            onClick={() => { setRequestActionError(''); setConfirmDeleteRequestId(student._id); }}>
                            <ActionIcon name="delete" />
                          </button>
                        )}
                        <div className="student-request-tags">
                          <span className={`student-request-tag${student.qrRegistration ? ' student-request-tag--qr' : ''}`}>
                            {student.qrRegistration ? 'Join QR' : 'Google login'}
                          </span>
                          {student.intakeBranch && (
                            <span className="student-request-tag student-request-tag--branch">{student.intakeBranch}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    {confirmDeleteRequestId === student._id ? (
                      <div className="student-request-confirm-bar" role="group" aria-label={`Confirm deleting ${student.name}`}>
                        <span>Delete this request?</span>
                        <div className="student-request-confirm-buttons">
                          <button type="button" className="portal-secondary" disabled={deletingRequestId === student._id}
                            onClick={() => { setConfirmDeleteRequestId(''); setRequestActionError(''); }}>
                            Cancel
                          </button>
                          <button type="button" className="portal-primary student-request-confirm-delete" disabled={deletingRequestId === student._id}
                            onClick={async () => {
                              setDeletingRequestId(student._id);
                              setRequestActionError('');
                              try {
                                await request(`owner/students/${student._id}/delete`, {});
                                onDeleted(student._id);
                                setConfirmDeleteRequestId('');
                                setMessage?.(`Deleted request for ${student.name}.`);
                              } catch (err) {
                                setRequestActionError(err.message);
                              } finally {
                                setDeletingRequestId('');
                              }
                            }}>
                            <ActionIcon name="delete" />{deletingRequestId === student._id ? 'Deleting…' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="student-request-actions">
                        <button type="button" className="portal-secondary"
                          onClick={() => { setRequestsOpen(false); openDetail(student._id, 'view'); }}>
                          View details
                        </button>
                        <button type="button" className="portal-primary"
                          onClick={() => { setRequestsOpen(false); openDetail(student._id, 'assign'); }}>
                          Assign seat
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="portal-muted student-requests-empty">No pending Google login or form requests.</p>
            )}
          </div>
        </div>
      </dialog>

      {/*
      === OLD SPLIT-PANE STUDENT WORKSPACE (commented out as requested) ===
      {!selected ? <div className="portal-card portal-empty" role="status">
        <p>{students.length ? 'No matching students.' : 'No registrations yet.'}</p>
        {students.length > 0 && <button type="button" className="portal-secondary" onClick={() => { setStatus('all'); setQuery(''); }}>Clear filters</button>}
      </div> : (
        <div className="student-workspace-grid" ref={grid}>
          <ul className="portal-card student-workspace-list" aria-label="Student list">
            {visible.map(({ _id, name, email, phone, assignment, membershipPaid }) => {
              const state = studentStatus(assignment);
              const valid = state === 'approved' && assignment.validUntil && assignment.validFrom;
              const termDays = valid ? Math.max(1, (Date.parse(assignment.validUntil) - Date.parse(assignment.validFrom)) / dayMs + 1) : 0;
              const daysLeft = valid ? Math.max(0, (Date.parse(assignment.validUntil) - Math.max(Date.parse(today), Date.parse(assignment.validFrom))) / dayMs + 1) : 0;
              const displayState = valid && assignment.validUntil < today ? 'Expired'
                : valid && !membershipPaid ? 'Payment pending'
                : valid && assignment.validFrom > today ? 'Upcoming'
                : valid && daysLeft <= 7 ? 'Ending'
                  : valid ? 'Active' : studentStatuses[state];
              return (
              <li key={_id}>
                <button type="button" className="student-workspace-option" aria-pressed={_id === selectedStudentId}
                  aria-controls="student-workspace-selection"
                  onClick={() => {
                    setSelectedId(_id);
                    if (getComputedStyle(grid.current).getPropertyValue('--student-detail-stacked') === '1') {
                      detail.current.focus();
                    }
                  }}>
                  <span className="portal-student-initial" aria-hidden="true">{name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>
                  <span className="student-workspace-option-text">
                    <strong>{name}</strong>
                    <small>{assignment?.state !== 'vacated' && assignment?.seat
                      ? `Seat ${assignment.seat} · ${assignment.shift}` : email || phone}</small>
                  </span>
                  <span className={'portal-student-status portal-student-status--' + state} data-membership={displayState}>{displayState}</span>
                  {valid && <span className="student-row-progress">
                    <progress aria-label="Membership days remaining" value={daysLeft} max={termDays} />
                    <small>{daysLeft} {daysLeft === 1 ? 'day' : 'days'} left</small>
                  </span>}
                </button>
              </li>
              );
            })}
          </ul>
          <div className="student-workspace-detail" id="student-workspace-selection" ref={detail} tabIndex={-1}>
            <StudentWorkspaceDetail key={selected._id} student={selected} students={allStudents} seats={seats} shifts={shifts}
              defaultBranch={branch}
              openRenewal={renewalFocus === selected._id} onRenewalOpened={onRenewalOpened}
              renewalMonths={renewalMonths} renewalPrices={renewalPrices} shiftDefaults={shiftDefaults} whatsapp={whatsapp}
              working={working} failure={failure}
              today={today} handle={handle} request={request} updateStudent={updateStudent} onDeleted={onDeleted}
              registeredBranches={registeredBranches} recordReceipt={recordReceipt}
              setMessage={setMessage} />
          </div>
        </div>
      )}
      */}
    </section>
  );
}

function StudentDetailPopup({
  student, students, seats, shifts, defaultBranch = '', initialView = 'view',
  renewalMonths, renewalPrices = {}, shiftDefaults, today, request, updateStudent, onDeleted,
  registeredBranches = [], setMessage, onOpenPayments, onClose, onRenewed,
}) {
  const { _id, name, email, phone, assignment, membershipPayment, membershipPaid } = student;
  const activeSeat = assignment && assignment.state !== 'vacated' ? assignment : null;
  const [view, setView] = useState(
    initialView === 'assign' && !activeSeat ? 'assign'
      : initialView === 'renew' && activeSeat && activeSeat.type !== 'floating' ? 'renew'
        : initialView === 'edit' ? 'edit'
          : initialView === 'delete' ? 'delete' : 'view',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState(null);
  const [fallbackPaymentMode, setFallbackPaymentMode] = useState(null);
  const [docVersion, setDocVersion] = useState(0);
  const [photoMissing, setPhotoMissing] = useState(false);
  const [aadhaarMissing, setAadhaarMissing] = useState(false);
  const [panMissing, setPanMissing] = useState(false);

  const branches = [...new Set([...(seats ?? []).map((item) => item.branch), ...registeredBranches])];
  const initialBranch = activeSeat?.branch || student.intakeBranch || defaultBranch || branches[0] || '';
  const [subBranch, setSubBranch] = useState(initialBranch);
  const [subShift, setSubShift] = useState(activeSeat?.shift || '');
  const [subSeatKey, setSubSeatKey] = useState(() => activeSeat
    ? seatKey(activeSeat.branch, activeSeat.floor ?? defaultSeatFloor, activeSeat.seat) : '');
  const nextTermStart = activeSeat?.validUntil && activeSeat.validUntil >= today
    ? new Date(Date.parse(activeSeat.validUntil) + dayMs).toISOString().slice(0, 10) : today;
  const [validFrom, setValidFrom] = useState(nextTermStart);
  const [validUntil, setValidUntil] = useState(() => renewalEnd(nextTermStart, renewalMonths[0] ?? 1));
  const [selectedMonths, setSelectedMonths] = useState(renewalMonths[0] ?? 1);
  const [feeAmount, setFeeAmount] = useState(rupeeInput(activeSeat?.feePaise));
  const [editFrom, setEditFrom] = useState(activeSeat?.validFrom ?? today);
  const [editUntil, setEditUntil] = useState(activeSeat?.validUntil ?? today);
  const [editShift, setEditShift] = useState(activeSeat?.shift ?? '');
  const [editFee, setEditFee] = useState(rupeeInput(activeSeat?.feePaise));

  useEffect(() => {
    setEditFrom(activeSeat?.validFrom ?? today);
    setEditUntil(activeSeat?.validUntil ?? today);
    setEditShift(activeSeat?.shift ?? '');
    setEditFee(rupeeInput(activeSeat?.feePaise));
  }, [activeSeat?.validFrom, activeSeat?.validUntil, activeSeat?.shift, activeSeat?.feePaise, today]);

  useEffect(() => {
    let active = true;
    request(`owner/students/${_id}/history`)
      .then((res) => { if (active) setHistory(res); })
      .catch(() => {});
    return () => { active = false; };
  }, [_id, request]);

  useEffect(() => {
    if (membershipPayment?.paymentMode !== undefined || !activeSeat?.validFrom || !activeSeat?.validUntil || !(membershipPayment?.receivedPaise > 0)) {
      setFallbackPaymentMode(null);
      return;
    }
    let active = true;
    request(`owner/students/${_id}/payment-requests`)
      .then((res) => {
        if (!active) return;
        const matching = (res?.receipts ?? []).filter((receipt) => receipt.amountPaise > 0 && receipt.date &&
          (receipt.membership
            ? receipt.membership.validFrom === activeSeat.validFrom && receipt.membership.validUntil === activeSeat.validUntil
            : receipt.date >= activeSeat.validFrom && receipt.date <= activeSeat.validUntil));
        const modes = [...new Set(matching.map((receipt) => receipt.accountName || receipt.method).filter(Boolean))];
        setFallbackPaymentMode(modes.length ? modes.join(', ') : null);
      })
      .catch(() => { if (active) setFallbackPaymentMode(null); });
    return () => { active = false; };
  }, [_id, request, membershipPayment?.paymentMode, membershipPayment?.receivedPaise, activeSeat?.validFrom, activeSeat?.validUntil]);

  const paymentModeLabel = membershipPayment?.paymentMode || student.paymentMode || fallbackPaymentMode;

  const forShift = (entry, location, shiftName) =>
    entry.branch.toLowerCase() === String(location).toLowerCase() && entry.shift === shiftName;
  const defaultFor = (location, shiftName) => shiftDefaults.find((entry) => forShift(entry, location, shiftName));
  const timingFor = (location, shiftName, person = student) =>
    Object.values(person.shiftTimings ?? {}).find((entry) => forShift(entry, location, shiftName)) ?? defaultFor(location, shiftName);

  const branchShifts = (() => {
    const ordered = sortShifts(shifts);
    if (!subBranch) return ordered;
    const configured = ordered.filter((shiftName) => shiftDefaults.some((entry) => forShift(entry, subBranch, shiftName)));
    if (!configured.length) return ordered;
    return ordered.filter((shiftName) => configured.includes(shiftName) || (activeSeat?.branch?.toLowerCase() === subBranch.toLowerCase() && activeSeat?.shift === shiftName));
  })();

  const branchSeats = (seats ?? []).filter((item) => item.branch.toLowerCase() === subBranch.toLowerCase())
    .sort((a, b) => (a.floor ?? '').localeCompare(b.floor ?? '', undefined, { numeric: true, sensitivity: 'base' }) ||
      (a.seat ?? '').localeCompare(b.seat ?? '', undefined, { numeric: true, sensitivity: 'base' }));

  const effectiveTiming = timingFor(subBranch, subShift);
  const checkFrom = validFrom || today;
  const checkUntil = validUntil && validUntil >= checkFrom ? validUntil : checkFrom;
  const availableSeats = subBranch && subShift
    ? branchSeats.filter((seatItem) => !students.some((person) => {
      if (person._id === _id) return false;
      const booking = person.assignment;
      if (!booking || booking.state === 'vacated') return false;
      if (seatKey(booking.branch, booking.floor ?? defaultSeatFloor, booking.seat) !== seatItem.key) return false;
      return bookingsOverlap({ shift: subShift, validFrom: checkFrom, validUntil: checkUntil }, effectiveTiming, booking, timingFor(booking.branch, booking.shift, person));
    }))
    : [];
  const chosenSeat = availableSeats.find(({ key }) => key === subSeatKey)
    ?? (activeSeat && seatKey(activeSeat.branch, activeSeat.floor ?? defaultSeatFloor, activeSeat.seat) === subSeatKey ? activeSeat : null);
  const defaultFee = defaultFor(subBranch, subShift)?.feePaise;
  const duePaise = membershipPayment?.balancePaise ?? (activeSeat && !membershipPaid ? activeSeat.feePaise : 0);

  function enterRenewOrAssign(targetView) {
    setError('');
    setNotice('');
    if (targetView === 'renew' && activeSeat) {
      setSubBranch(activeSeat.branch);
      setSubShift(activeSeat.shift);
      setSubSeatKey(seatKey(activeSeat.branch, activeSeat.floor ?? defaultSeatFloor, activeSeat.seat));
      const baseStart = activeSeat.validUntil && activeSeat.validUntil >= today
        ? new Date(Date.parse(activeSeat.validUntil) + dayMs).toISOString().slice(0, 10) : today;
      setValidFrom(baseStart);
      const months = renewalMonths[0] ?? 1;
      setSelectedMonths(months);
      setValidUntil(renewalEnd(baseStart, months));
      setFeeAmount(rupeeInput(activeSeat.feePaise ?? defaultFor(activeSeat.branch, activeSeat.shift)?.feePaise));
    } else if (targetView === 'assign') {
      const nextShift = branchShifts[0] ?? '';
      setSubBranch(initialBranch);
      setSubShift(nextShift);
      setSubSeatKey('');
      setValidFrom(today);
      const months = renewalMonths[0] ?? 1;
      setSelectedMonths(months);
      setValidUntil(renewalEnd(today, months));
      setFeeAmount(rupeeInput(defaultFor(initialBranch, nextShift)?.feePaise));
    }
    setView(targetView);
  }

  async function saveSubscription(event) {
    event.preventDefault();
    const isRenew = view === 'renew';
    if (isRenew && activeSeat?.validUntil && validFrom <= activeSeat.validUntil) {
      setError(`New subscription must start after ${formatDate(activeSeat.validUntil)}.`);
      return;
    }
    if (!chosenSeat || !subBranch || !subShift || !validFrom || !validUntil || Number(feeAmount) <= 0) {
      setError('Complete all subscription fields with valid dates and fee.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        branch: subBranch,
        floor: chosenSeat.floor ?? defaultSeatFloor,
        seat: chosenSeat.seat,
        shift: subShift,
        validFrom,
        validUntil,
        feeAmount,
        ...(isRenew && activeSeat && {
          intent: 'renew',
          previousValidFrom: activeSeat.validFrom,
          previousValidUntil: activeSeat.validUntil,
        }),
      };
      const { student: updated } = await request(`owner/students/${_id}/approve`, payload);
      updateStudent(updated);
      if (isRenew) onRenewed(_id);
      setMessage(isRenew ? 'Subscription renewed.' : 'Seat assigned.');
      setNotice(isRenew ? 'Subscription renewed.' : 'Seat assigned.');
      setView('view');
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const branchOpts = [...new Set([...registeredBranches, ...branches, ...(student.intakeBranch ? [student.intakeBranch] : [])])];
      const payload = {
        name: form.get('name'),
        email: form.get('email'),
        phone: form.get('phone') ?? '',
        age: form.get('age') ?? '',
        emergencyContact: form.get('emergencyContact') ?? '',
        address: form.get('address') ?? '',
        paymentMode: form.get('paymentMode') ?? '',
        ...(branchOpts.length > 0 && !activeSeat && { intakeBranch: form.get('intakeBranch') ?? '' }),
      };
      let subscriptionPayload = null;
      if (activeSeat) {
        const nextFrom = String(form.get('editValidFrom') || editFrom || '').trim();
        const nextUntil = activeSeat.type === 'floating' ? nextFrom : String(form.get('editValidUntil') || editUntil || '').trim();
        const nextShift = String(form.get('editShift') || editShift || activeSeat.shift).trim();
        const feeText = String(form.get('editFeeAmount') ?? editFee ?? '').trim();
        const nextFeePaise = feeText ? Math.round(Number(feeText) * 100) : null;
        if (!nextFrom || !nextUntil || nextUntil < nextFrom) {
          throw new Error('End date cannot be before start date.');
        }
        if (feeText && (!Number.isFinite(Number(feeText)) || Number(feeText) <= 0)) {
          throw new Error('Enter a valid fee amount above 0.');
        }
        const subscriptionChanged = nextFrom !== activeSeat.validFrom
          || nextUntil !== activeSeat.validUntil
          || nextShift !== activeSeat.shift
          || (nextFeePaise != null && nextFeePaise !== activeSeat.feePaise);
        if (subscriptionChanged) {
          subscriptionPayload = {
            branch: activeSeat.branch,
            floor: activeSeat.floor ?? defaultSeatFloor,
            seat: activeSeat.seat,
            shift: nextShift,
            validFrom: nextFrom,
            validUntil: nextUntil,
            ...(feeText ? { feeAmount: feeText } : {}),
          };
        }
      }
      const { student: updatedProfile } = await request(`owner/students/${_id}/edit`, payload);
      let latestStudent = updatedProfile;
      if (subscriptionPayload) {
        try {
          const { student: updatedSub } = await request(`owner/students/${_id}/approve`, subscriptionPayload);
          latestStudent = updatedSub;
        } catch (subErr) {
          updateStudent(updatedProfile);
          throw subErr;
        }
      }
      updateStudent(latestStudent);
      const msg = subscriptionPayload ? 'Student profile & subscription updated.' : 'Student profile updated.';
      setMessage(msg);
      setNotice(msg);
      setView('view');
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteProfile() {
    setBusy(true);
    setError('');
    try {
      await request(`owner/students/${_id}/delete`, {});
      onDeleted(_id);
      setMessage('Student profile deleted.');
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  }

  async function uploadDoc(kind, file) {
    setBusy(true);
    setError('');
    try {
      const field = kind === 'photo' ? 'photo' : kind === 'aadhaar' ? 'aadhaarPhoto' : 'panPhoto';
      const label = kind === 'photo' ? 'Student photo' : kind === 'aadhaar' ? 'Aadhaar card' : 'PAN card';
      const value = file ? await photoData(file, 1024) : null;
      const { student: updated } = await request(`owner/students/${_id}/documents`, { [field]: value });
      updateStudent(updated);
      setDocVersion((v) => v + 1);
      if (kind === 'photo') setPhotoMissing(!value);
      if (kind === 'aadhaar') setAadhaarMissing(!value);
      if (kind === 'pan') setPanMissing(!value);
      setNotice(label + (value ? ' updated.' : ' removed.'));
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  const basicRows = [
    ['Student Name', name],
    ['Email', email],
    ['Phone Number', phone],
    ['Emergency Contact', student.emergencyContact ? '+91 ' + student.emergencyContact : ''],
    ['Age', student.age],
    ['Address', student.address],
    ['Mode of Payment', student.paymentMode || paymentModeLabel || ''],
    ['Branch Admin', activeSeat?.branch || student.intakeBranch],
    ...((student.registrationFields ?? []).map((entry) => [entry.label, formatCustomFieldValue(entry.value)])),
    ...(!(student.registrationFields?.length) && student.registrationAnswer ? [['Additional info', student.registrationAnswer]] : []),
  ];

  const pastSubscriptions = (history?.timeline ?? []).filter((entry) =>
    entry.kind === 'renewed' || entry.kind === 'recorded' || entry.kind === 'released');

  const subscriptionStatus = !activeSeat ? 'Unassigned'
    : activeSeat.validUntil < today ? 'Expired'
      : activeSeat.state === 'reserved' ? 'Reserved'
        : activeSeat.validFrom > today ? 'Upcoming' : 'Active';

  const branchOptions = [...new Set([...registeredBranches, ...branches, ...(student.intakeBranch ? [student.intakeBranch] : [])])];

  if (view === 'renew' || view === 'assign') {
    const isRenew = view === 'renew';
    const renewMinStart = isRenew && activeSeat?.validUntil
      ? new Date(Date.parse(activeSeat.validUntil) + dayMs).toISOString().slice(0, 10)
      : undefined;
    return (
      <div className="sdp-shell">
        <header className="sdp-topbar">
          <button type="button" className="sdp-back-btn" disabled={busy} onClick={() => { setError(''); setView('view'); }}>
            <span aria-hidden="true">←</span> {isRenew ? 'Renew Subscription' : 'Assign Seat'}
          </button>
          <div className="sdp-topbar-actions">
            <button type="button" className="sdp-btn-outline" disabled={busy} onClick={() => { setError(''); setView('view'); }}>Cancel</button>
            <button type="submit" form="sdp-sub-form" className="sdp-btn-green"
              disabled={busy || !chosenSeat || !subShift || !validFrom || !validUntil || (renewMinStart && validFrom < renewMinStart) || Number(feeAmount) <= 0}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </header>
        <div className="sdp-summary-strip">
          <div><span>Student Name</span><strong>{name || '—'}</strong></div>
          <div><span>Phone Number</span><strong>{phone || '—'}</strong></div>
          <div><span>Current Seat</span><strong>{activeSeat ? activeSeat.seat : 'Unassigned'}</strong></div>
          <div><span>Last Subscription Duration</span><strong>{activeSeat?.validFrom && activeSeat?.validUntil ? `${formatDate(activeSeat.validFrom)} – ${formatDate(activeSeat.validUntil)}` : '—'}</strong></div>
        </div>
        <div className="sdp-body">
          {error && <p className="portal-alert" role="alert">{error}</p>}
          <form id="sdp-sub-form" className="sdp-sub-form-card" onSubmit={saveSubscription}>
            <h3>{isRenew ? 'Renew Subscription' : 'New Subscription'}</h3>
            {isRenew && renewMinStart && (
              <p className="portal-muted" style={{ margin: '-0.25rem 0 0.75rem', fontSize: '0.82rem' }}>
                Current subscription ends on <strong>{formatDate(activeSeat.validUntil)}</strong> — next subscription can start from <strong>{formatDate(renewMinStart)}</strong> onwards.
              </p>
            )}
            {renewalMonths.length > 0 && (
              <div className="student-renewal-options sdp-duration-pills" aria-label="Quick duration">
                {renewalMonths.map((months) => {
                  const end = renewalEnd(validFrom || renewMinStart || today, months);
                  const presetPaise = renewalPrices?.[String(months)];
                  return (
                    <button key={months} type="button" className="portal-secondary" aria-pressed={validUntil === end}
                      onClick={() => {
                        const base = validFrom || renewMinStart || today;
                        if (!validFrom) setValidFrom(base);
                        setSelectedMonths(months);
                        setValidUntil(renewalEnd(base, months));
                        if (presetPaise) setFeeAmount(rupeeInput(presetPaise));
                      }}>
                      <strong>{months} {months === 1 ? 'month' : 'months'}{presetPaise ? ` · ₹${(presetPaise / 100).toFixed(0)}` : ''}</strong>
                      <small>Until {formatDate(end)}</small>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="sdp-form-grid">
              <MembershipDatePicker label="Start Date" name="validFrom" value={validFrom} min={renewMinStart} today={today}
                onChange={(value) => {
                  setValidFrom(value);
                  if (value && selectedMonths) setValidUntil(renewalEnd(value, selectedMonths));
                }} />
              <MembershipDatePicker label="End Date" name="validUntil" value={validUntil} min={validFrom} today={today}
                onChange={(value) => {
                  setValidUntil(value);
                  setSelectedMonths(value && validFrom ? renewalMonths.find((m) => renewalEnd(validFrom, m) === value) ?? null : null);
                }} />
              {!isRenew && (
                <SeatDropdown name="branch" label="Branch Admin" value={subBranch} below
                  disabled={Boolean(student.intakeBranch)}
                  choices={(student.intakeBranch ? [student.intakeBranch] : branches).map((b) => ({
                    value: b,
                    label: b,
                    ...(student.intakeBranch ? { description: 'Student belongs to this branch' } : {}),
                  }))}
                  onChange={(nextBranch) => {
                    setSubBranch(nextBranch);
                    setSubSeatKey('');
                  }} />
              )}
              <SeatDropdown name="shift" label="Shift" value={subShift} below disabled={!subBranch}
                placeholder="Select shift"
                choices={branchShifts.map((shiftName) => {
                  const slotTiming = timingFor(subBranch, shiftName);
                  return {
                    value: shiftName,
                    label: shiftDisplayName(shiftName),
                    color: shiftColorKey(shiftName),
                    pillNote: formatShiftRange(slotTiming, fullDayShift, shiftName),
                    description: shiftHours(shiftName, slotTiming),
                  };
                })}
                onChange={(nextShift) => {
                  setSubShift(nextShift);
                  if (!isRenew) setSubSeatKey('');
                  setFeeAmount(rupeeInput(defaultFor(subBranch, nextShift)?.feePaise));
                }} />
              {isRenew && activeSeat ? (
                <label className="sdp-readonly-field">
                  <span>Seat No.</span>
                  <div className="sdp-readonly-box">{activeSeat.seat} · {activeSeat.branch}</div>
                </label>
              ) : (
                <SeatDropdown name="seatChoice" label={`Seat No. (${availableSeats.length} free)`} value={subSeatKey} below searchable
                  disabled={!subBranch || !subShift || !availableSeats.length}
                  placeholder={!subShift ? 'Select shift first' : 'Select seat'}
                  choices={availableSeats.map(({ key, seat }) => ({ value: key, label: seat }))}
                  onChange={setSubSeatKey} />
              )}
              <label className="sdp-fee-field">
                <span>Total Fee (₹)</span>
                <div className="sdp-fee-input-group">
                  <input type="number" inputMode="decimal" min="0.01" max="9999999.99" step="0.01"
                    value={feeAmount} onChange={(event) => setFeeAmount(event.target.value)} required />
                  {defaultFee != null && (
                    <button type="button" onClick={() => setFeeAmount(rupeeInput(defaultFee))}>
                      Default ₹{(defaultFee / 100).toFixed(0)}
                    </button>
                  )}
                </div>
              </label>
              <label className="sdp-readonly-field">
                <span>Current Balance Due</span>
                <div className="sdp-readonly-box">{amountLabel(duePaise || 0)}</div>
              </label>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (view === 'edit') {
    return (
      <div className="sdp-shell">
        <header className="sdp-topbar">
          <button type="button" className="sdp-back-btn" disabled={busy} onClick={() => { setError(''); setView('view'); }}>
            <span aria-hidden="true">←</span> Edit Student Profile
          </button>
          <div className="sdp-topbar-actions">
            <button type="button" className="sdp-btn-outline" disabled={busy} onClick={() => { setError(''); setView('view'); }}>Cancel</button>
            <button type="submit" form="sdp-edit-form" className="sdp-btn-green" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </header>
        <div className="sdp-body">
          {error && <p className="portal-alert" role="alert">{error}</p>}
          <form id="sdp-edit-form" className="sdp-sub-form-card" onSubmit={saveProfile}>
            <div className="sdp-form-grid">
              <label><span>Full name</span><input name="name" defaultValue={name} maxLength={80} required /></label>
              <label><span>Email</span><input name="email" type="email" defaultValue={email} maxLength={254} required /></label>
              <PhoneField label="Mobile number (optional)" name="phone" defaultValue={phone} nationalDigits />
              <label><span>Age (optional)</span><input name="age" type="number" inputMode="numeric" min={1} max={120} step={1} defaultValue={student.age ?? ''} /></label>
              <PhoneField label="Emergency contact (optional)" name="emergencyContact" defaultValue={student.emergencyContact} mobile={false} nationalDigits />
              {branchOptions.length > 0 && (
                <label><span>{activeSeat ? 'Branch admin (vacate seat to change)' : 'Preferred branch admin'}</span>
                  <select name="intakeBranch" defaultValue={student.intakeBranch || activeSeat?.branch || branchOptions[0]} disabled={Boolean(activeSeat)}>
                    {branchOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
              )}
              <label><span>Mode of payment (optional)</span>
                <select name="paymentMode" defaultValue={student.paymentMode ?? ''}>
                  <option value="">Not specified</option>
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank transfer">Bank transfer</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="sdp-form-wide"><span>Address (optional)</span>
                <textarea name="address" rows={2} maxLength={500} defaultValue={student.address ?? ''} />
              </label>
            </div>
            {activeSeat && (
              <div className="sdp-edit-sub-section">
                <div className="sdp-edit-sub-head">
                  <h4>Subscription Details</h4>
                  <span className="sdp-edit-sub-seat">Seat {activeSeat.seat} · {activeSeat.branch}</span>
                </div>
                <div className="sdp-form-grid">
                  <MembershipDatePicker label="Start Date" name="editValidFrom" value={editFrom} today={today}
                    allowClear={false} required
                    onChange={(next) => {
                      setEditFrom(next);
                      if (activeSeat.type === 'floating' || next > editUntil) setEditUntil(next);
                    }} />
                  {activeSeat.type !== 'floating' && (
                    <MembershipDatePicker label="End Date" name="editValidUntil" value={editUntil} min={editFrom} today={today}
                      allowClear={false} required onChange={setEditUntil} />
                  )}
                  <label><span>Shift</span>
                    <select name="editShift" value={editShift} onChange={(event) => setEditShift(event.target.value)} required>
                      {branchShifts.map((shiftOption) => (
                        <option key={shiftOption} value={shiftOption}>{shiftDisplayName(shiftOption)}</option>
                      ))}
                    </select>
                  </label>
                  <label><span>Fee (₹)</span>
                    <input name="editFeeAmount" type="number" inputMode="decimal" min="0.01" max="9999999.99" step="0.01"
                      value={editFee} placeholder="Enter fee amount" onChange={(event) => setEditFee(event.target.value)} />
                  </label>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  if (view === 'delete') {
    return (
      <div className="sdp-shell">
        <header className="sdp-topbar">
          <button type="button" className="sdp-back-btn" disabled={busy} onClick={() => { setError(''); setView('view'); }}>
            <span aria-hidden="true">←</span> Delete Student Profile
          </button>
          <DialogClose label="Close student popup" disabled={busy} onClick={onClose} />
        </header>
        <div className="sdp-body">
          <div className="sdp-sub-form-card sdp-delete-confirm">
            <h3>Permanently delete {name || email}?</h3>
            <p className="portal-muted">
              {activeSeat ? `Their seat (${activeSeat.seat}) will become available again. ` : ''}
              Their profile, attendance, and payment history will be removed and this cannot be undone.
            </p>
            {error && <p className="portal-alert" role="alert">{error}</p>}
            <div className="sdp-delete-actions">
              <button type="button" className="sdp-btn-outline" disabled={busy} onClick={() => { setError(''); setView('view'); }}>Cancel</button>
              <button type="button" className="sdp-btn-red" disabled={busy} onClick={deleteProfile}>
                <ActionIcon name="delete" /> {busy ? 'Deleting…' : 'Delete profile'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sdp-shell">
      <header className="sdp-topbar">
        <div className="sdp-title-group">
          <h2 id="student-detail-popup-title">{name || 'Student Profile'}</h2>
          {activeSeat && (
            <span className="shift-pill" data-shift-color={shiftColorKey(activeSeat.shift)}>
              {shiftDisplayName(activeSeat.shift)} · {activeSeat.seat}
            </span>
          )}
        </div>
        <DialogClose label="Close student details" onClick={onClose} />
      </header>
      <div className="sdp-body sdp-body--with-bar">
        {error && <p className="portal-alert" role="alert">{error}</p>}
        {notice && <p className="portal-message" role="status">{notice}</p>}
        <div className="sdp-columns">
          {/* Column 1: Photo, Aadhaar, PAN */}
          <aside className="sdp-col-media">
            <h4>Image and Aadhaar</h4>
            <div className="sdp-media-box">
              {!photoMissing ? (
                <a href={`/api/auth/owner/students/${_id}/photo?v=${docVersion}`} target="_blank" rel="noopener noreferrer" title="Open student photo">
                  <img src={`/api/auth/owner/students/${_id}/photo?v=${docVersion}`} alt={name} onError={() => setPhotoMissing(true)} />
                </a>
              ) : (
                <span className="sdp-media-placeholder">{name?.trim().charAt(0).toUpperCase() || 'S'}</span>
              )}
            </div>
            <small className="sdp-media-caption">Student Photo</small>
            <div className="sdp-media-actions">
              <label className="sdp-media-action-btn">
                <span>{photoMissing ? 'Upload' : 'Change'}</span>
                <input type="file" accept={photoFileTypes} disabled={busy} onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) uploadDoc('photo', file);
                }} />
              </label>
              {!photoMissing && (
                <button type="button" className="sdp-media-action-btn is-danger" disabled={busy}
                  onClick={() => uploadDoc('photo', null)}>Remove</button>
              )}
            </div>

            <div className="sdp-media-box">
              {student.hasAadhaarPhoto && !aadhaarMissing ? (
                <a href={`/api/auth/owner/students/${_id}/documents/aadhaar?v=${docVersion}`} target="_blank" rel="noopener noreferrer" title="Open Aadhaar card">
                  <img src={`/api/auth/owner/students/${_id}/documents/aadhaar?v=${docVersion}`} alt="Aadhaar card" onError={() => setAadhaarMissing(true)} />
                </a>
              ) : (
                <label className="sdp-media-upload">
                  <span>+ Upload</span>
                  <input type="file" accept={photoFileTypes} disabled={busy} onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) uploadDoc('aadhaar', file);
                  }} />
                </label>
              )}
            </div>
            <small className="sdp-media-caption">Aadhaar Card</small>

            <div className="sdp-media-box">
              {student.hasPanPhoto && !panMissing ? (
                <a href={`/api/auth/owner/students/${_id}/documents/pan?v=${docVersion}`} target="_blank" rel="noopener noreferrer" title="Open PAN card">
                  <img src={`/api/auth/owner/students/${_id}/documents/pan?v=${docVersion}`} alt="PAN card" onError={() => setPanMissing(true)} />
                </a>
              ) : (
                <label className="sdp-media-upload">
                  <span>+ Upload</span>
                  <input type="file" accept={photoFileTypes} disabled={busy} onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) uploadDoc('pan', file);
                  }} />
                </label>
              )}
            </div>
            <small className="sdp-media-caption">PAN Card</small>
          </aside>

          {/* Column 2: Basic Details */}
          <section className="sdp-card">
            <h3 className="sdp-card-heading">Basic Details</h3>
            <dl className="sdp-detail-list">
              {basicRows.map(([label, value], index) => (
                <div key={`${label}-${index}`}>
                  <dt>{label}</dt>
                  <dd data-missing={!value}>{value || 'Not provided'}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Column 3: Subscription Details */}
          <section className="sdp-card">
            <h3 className="sdp-card-heading">Subscription Details</h3>
            {activeSeat ? (
              <article className="sdp-sub-card sdp-sub-card--active">
                <div className="sdp-sub-card-head">
                  <div>
                    <strong>Subscription 1</strong>
                    <span className="sdp-sub-status" data-active={subscriptionStatus === 'Active'}>{subscriptionStatus}</span>
                  </div>
                </div>
                <dl className="sdp-detail-list">
                  <div><dt>Start and End Date</dt><dd>{formatDate(activeSeat.validFrom)} – {formatDate(activeSeat.validUntil)}</dd></div>
                  <div>
                    <dt>Shift</dt>
                    <dd>
                      <span className="shift-pill" data-shift-color={shiftColorKey(activeSeat.shift)}>
                        {shiftDisplayName(activeSeat.shift)}
                      </span>
                    </dd>
                  </div>
                  <div><dt>Seat No.</dt><dd>{activeSeat.seat}</dd></div>
                  <div><dt>Total Fee</dt><dd>{activeSeat.feePaise != null ? amountLabel(activeSeat.feePaise) : '—'}</dd></div>
                  <div>
                    <dt>Payment Status</dt>
                    <dd>{membershipPaid ? 'Paid' : `Pending${duePaise ? ` (${amountLabel(duePaise)} due)` : ''}`}</dd>
                  </div>
                  <div>
                    <dt>Payment Mode</dt>
                    <dd data-missing={!paymentModeLabel ? 'true' : undefined}>{paymentModeLabel || 'Not recorded'}</dd>
                  </div>
                </dl>
              </article>
            ) : (
              <div className="sdp-no-sub">
                <p className="portal-muted">No active seat assigned.</p>
                <button type="button" className="sdp-btn-green" onClick={() => enterRenewOrAssign('assign')}>
                  Assign seat
                </button>
              </div>
            )}

            {pastSubscriptions.length > 0 && (
              <div className="sdp-past-subs">
                <h4>Previous Subscriptions</h4>
                {pastSubscriptions.map((entry, idx) => {
                  const term = entry.previous ?? entry.assignment;
                  if (!term) return null;
                  return (
                    <article key={entry._id || idx} className="sdp-sub-card">
                      <div className="sdp-sub-card-head">
                        <strong>Subscription {idx + 2}</strong>
                        <span className="sdp-sub-status" data-active="false">Past</span>
                      </div>
                      <dl className="sdp-detail-list sdp-detail-list--compact">
                        {term.validFrom && term.validUntil && <div><dt>Dates</dt><dd>{formatDate(term.validFrom)} – {formatDate(term.validUntil)}</dd></div>}
                        {term.seat && <div><dt>Seat / Shift</dt><dd>{term.seat} · {term.shift}</dd></div>}
                        {term.feePaise != null && <div><dt>Fee</dt><dd>{amountLabel(term.feePaise)}</dd></div>}
                      </dl>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Floating Bottom Action Pill */}
      <div className="sdp-floating-bar" role="group" aria-label="Student actions">
        {activeSeat && activeSeat.type !== 'floating' ? (
          <button type="button" className="sdp-pill-btn sdp-pill-btn--renew" onClick={() => enterRenewOrAssign('renew')}>
            <span aria-hidden="true">↻</span> Renew
          </button>
        ) : (
          <button type="button" className="sdp-pill-btn sdp-pill-btn--renew" onClick={() => enterRenewOrAssign('assign')}>
            <span aria-hidden="true">+</span> Assign
          </button>
        )}
      </div>
    </div>
  );
}

function StudentWorkspaceDetail({ student, students, seats, shifts, working, failure, today, handle,
  defaultBranch = '',
  request, updateStudent, onDeleted, registeredBranches = [], recordReceipt, setMessage, renewalMonths, shiftDefaults, whatsapp, openRenewal, onRenewalOpened }) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const assignmentDialog = useRef(null);
  const removeAssignmentDialog = useRef(null);
  const profileDialog = useRef(null);
  const editProfileDialog = useRef(null);
  const deleteProfileDialog = useRef(null);
  const membershipEnd = useRef(null);
  const [renewing, setRenewing] = useState(false);
  const [seatToRemove, setSeatToRemove] = useState(null);
  const [docBusy, setDocBusy] = useState(false);
  const [docError, setDocError] = useState('');
  const [docNotice, setDocNotice] = useState('');
  const [docVersion, setDocVersion] = useState(0);
  const { _id, name, email, phone, assignment } = student;
  const [branch, setBranch] = useState(assignment?.branch ?? '');
  const [selectedSeat, setSelectedSeat] = useState(() => assignment
    ? seatKey(assignment.branch, assignment.floor ?? defaultSeatFloor, assignment.seat) : '');
  const [selectedShift, setSelectedShift] = useState(assignment?.shift ?? '');
  const [draftTiming, setDraftTiming] = useState(null);
  const [validFrom, setValidFrom] = useState(assignment?.validFrom ?? today);
  const [validUntil, setValidUntil] = useState(assignment?.validUntil ?? '');
  const [selectedMonths, setSelectedMonths] = useState(null);
  const [feeAmount, setFeeAmount] = useState(rupeeInput(assignment?.feePaise));
  const branches = [...new Set(seats?.map((item) => item.branch))];
  const matchedDefaultBranch = defaultBranch
    ? branches.find((name) => name === defaultBranch || name.toLowerCase() === defaultBranch.toLowerCase()) ?? ''
    : '';
  const initialBranch = assignment?.branch || matchedDefaultBranch;
  const branchSeats = (seats?.filter((item) => item.branch === branch) ?? []).sort((first, second) =>
    (first.floor ?? '').localeCompare(second.floor ?? '', undefined, { numeric: true, sensitivity: 'base' }) ||
    (first.seat ?? '').localeCompare(second.seat ?? '', undefined, { numeric: true, sensitivity: 'base' }));
  const forShift = (entry, location, shift) =>
    entry.branch.toLowerCase() === location.toLowerCase() && entry.shift === shift;
  const defaultFor = (location, shift) => shiftDefaults.find((entry) => forShift(entry, location, shift));
  const customTimingFor = (location, shift, person = student) => Object.values(person.shiftTimings ?? {}).find((entry) =>
    forShift(entry, location, shift));
  const timingFor = (location, shift, person = student) => customTimingFor(location, shift, person) ?? defaultFor(location, shift);
  const shiftsForBranch = (location) => {
    if (!location) return [];
    const ordered = sortShifts(shifts);
    const configured = ordered.filter((shift) => shiftDefaults.some((entry) => forShift(entry, location, shift)));
    if (!configured.length) return ordered;
    return ordered.filter((shift) => configured.includes(shift) ||
      (assignment?.state !== 'vacated' && assignment?.branch?.toLowerCase() === location.toLowerCase() && assignment?.shift === shift));
  };
  const branchShifts = shiftsForBranch(branch);
  const defaultTiming = defaultFor(branch, selectedShift);
  const customTiming = customTimingFor(branch, selectedShift);
  const hasCustomTiming = Boolean(customTiming && (!defaultTiming ||
    customTiming.start !== defaultTiming.start || customTiming.end !== defaultTiming.end));
  const defaultFee = defaultTiming?.feePaise;
  const timing = timingFor(branch, selectedShift);
  const activeTiming = draftTiming?.start && draftTiming?.end && draftTiming.start !== draftTiming.end ? draftTiming : timing;
  const activeTimingMatchesDefault = Boolean(defaultTiming && activeTiming &&
    activeTiming.start === defaultTiming.start && activeTiming.end === defaultTiming.end);
  const showTimingEditor = branch && selectedShift && selectedShift !== fullDayShift;
  const checkFrom = validFrom || today;
  const checkUntil = validUntil && validUntil >= checkFrom ? validUntil : checkFrom;
  const availabilityRequest = { shift: selectedShift, validFrom: checkFrom, validUntil: checkUntil };
  const availableSeats = branch && selectedShift
    ? branchSeats.filter((seatItem) => !students.some((person) => {
      if (person._id === _id) return false;
      const booking = person.assignment;
      if (!booking || booking.state === 'vacated') return false;
      if (seatKey(booking.branch, booking.floor ?? defaultSeatFloor, booking.seat) !== seatItem.key) return false;
      return bookingsOverlap(
        availabilityRequest,
        activeTiming,
        booking,
        timingFor(booking.branch, booking.shift, person),
      );
    }))
    : [];
  const effectiveSelectedSeat = availableSeats.some(({ key }) => key === selectedSeat) ? selectedSeat : '';
  const selectedLocation = availableSeats.find(({ key }) => key === effectiveSelectedSeat);
  const requested = { shift: selectedShift, validFrom, validUntil };
  const overlapsRequested = (person) => bookingsOverlap(requested, activeTiming, person.assignment,
    timingFor(person.assignment.branch, person.assignment.shift, person));
  const bookings = selectedLocation && selectedShift ? students.filter((person) => {
    const booking = person.assignment;
    return booking && booking.state !== 'vacated' &&
      seatKey(booking.branch, booking.floor ?? defaultSeatFloor, booking.seat) === effectiveSelectedSeat &&
      (booking.shift === selectedShift || booking.shift === fullDayShift || selectedShift === fullDayShift || overlapsRequested(person));
  })
    .sort((first, second) => first.assignment.validFrom.localeCompare(second.assignment.validFrom)) : [];
  const hasConflict = validFrom && validUntil && validFrom <= validUntil && bookings.some((booking) =>
    booking._id !== _id && overlapsRequested(booking));
  const status = studentStatus(assignment);
  const seat = assignment && status !== 'vacated' ? assignment : null;
  const nextTerm = seat?.validUntil >= today
    ? new Date(Date.parse(seat.validUntil) + dayMs).toISOString().slice(0, 10) : today;

  function openAssignment(isRenew) {
    setRenewing(isRenew);
    setBranch(initialBranch);
    setSelectedSeat(assignment ? seatKey(assignment.branch, assignment.floor ?? defaultSeatFloor, assignment.seat) : '');
    setSelectedShift(assignment?.shift ?? '');
    setDraftTiming(null);
    const start = isRenew && seat ? (seat.validUntil < today ? today : nextTerm) : (assignment?.validFrom ?? today);
    const end = isRenew ? '' : (assignment?.validUntil ?? '');
    setValidFrom(start);
    setValidUntil(end);
    setSelectedMonths(end ? renewalMonths.find((months) => renewalEnd(start, months) === end) ?? null : null);
    setFeeAmount(rupeeInput(isRenew ? assignment?.feePaise : seat?.feePaise));
    assignmentDialog.current.showModal();
  }

  useEffect(() => {
    if (!openRenewal) return;
    if (status === 'approved' && seat?.type !== 'floating' && !assignmentDialog.current.open) openAssignment(true);
    onRenewalOpened();
  }, [openRenewal]);

  async function removeAssignment() {
    const { students: currentStudents } = await request('owner/bookings');
    const current = currentStudents.find((entry) => entry._id === _id);
    if (!current?.updatedAt || !sameSeatAssignment(current.assignment, seatToRemove)) {
      if (current) updateStudent(current);
      throw new Error('The seat assignment changed. Close this dialog and review the current assignment.');
    }
    return request('owner/bookings/' + _id + '/vacate', { version: current.updatedAt });
  }

  async function saveDocument(kind, file) {
    setDocBusy(true);
    setDocError('');
    setDocNotice('');
    try {
      const field = kind === 'aadhaar' ? 'aadhaarPhoto' : 'panPhoto';
      const value = file ? await photoData(file, 1024) : null;
      const { student: updated } = await request(`owner/students/${_id}/documents`, { [field]: value });
      updateStudent(updated);
      setDocVersion((current) => current + 1);
      setDocNotice((kind === 'aadhaar' ? 'Aadhaar' : 'PAN') + (value ? ' card photo saved.' : ' card photo removed.'));
    } catch (problem) {
      setDocError(problem.message);
    } finally {
      setDocBusy(false);
    }
  }

  const branchOptions = [...new Set([...registeredBranches, ...branches, ...(student.intakeBranch ? [student.intakeBranch] : [])])];

  async function saveProfileEdit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setProfileBusy(true);
    setProfileError('');
    try {
      const payload = {
        name: form.get('name'),
        email: form.get('email'),
        phone: form.get('phone') ?? '',
        age: form.get('age') ?? '',
        emergencyContact: form.get('emergencyContact') ?? '',
        address: form.get('address') ?? '',
        ...(branchOptions.length > 0 && { intakeBranch: form.get('intakeBranch') ?? '' }),
      };
      const { student: updated } = await request(`owner/students/${_id}/edit`, payload);
      updateStudent(updated);
      editProfileDialog.current.close();
      setMessage('Student profile updated.');
    } catch (problem) {
      setProfileError(problem.message);
    } finally {
      setProfileBusy(false);
    }
  }

  async function confirmProfileDelete(event) {
    event.preventDefault();
    setProfileBusy(true);
    setProfileError('');
    try {
      await request(`owner/students/${_id}/delete`, {});
      deleteProfileDialog.current.close();
      onDeleted(_id);
      setMessage('Student profile deleted.');
    } catch (problem) {
      setProfileError(problem.message);
    } finally {
      setProfileBusy(false);
    }
  }

  return (
    <>
      <section className="student-workspace-profile" aria-labelledby="student-profile-name">
        <div className="student-workspace-identity">
          <div className="student-profile-avatar">
            <span aria-hidden="true">{name?.trim().charAt(0).toUpperCase()}</span>
            <img src={'/api/auth/owner/students/' + _id + '/photo'} alt="" loading="lazy"
              onError={(event) => { event.currentTarget.hidden = true; }} />
          </div>
          <div>
            <h3 id="student-profile-name">{name}</h3>
            {email && <p>{email}</p>}
            {phone && <p>{phone}</p>}
          </div>
          <span className={'portal-student-status portal-student-status--' + status}>{studentStatuses[status]}</span>
          {status === 'approved' && <span className={`portal-student-status portal-student-status--${student.membershipPaid ? 'approved' : 'pending'}`}>
            {student.membershipPaid ? 'Payment confirmed' : 'Payment pending'}
          </span>}
          <div className="student-profile-actions" role="group" aria-label="Profile actions">
            <button type="button" className="portal-secondary portal-icon-button" aria-haspopup="dialog"
              aria-label="View profile" title="View profile"
              onClick={() => { setDocError(''); setDocNotice(''); setProfileOpen(true); profileDialog.current.showModal(); }}>
              <ActionIcon name="eye" />
            </button>
            <button type="button" className="portal-secondary portal-icon-button" aria-haspopup="dialog"
              aria-label="Edit profile" title="Edit profile" disabled={working || profileBusy}
              onClick={() => { setProfileError(''); setEditingProfile(true); editProfileDialog.current.showModal(); }}>
              <ActionIcon name="edit" />
            </button>
            <button type="button" className="portal-secondary portal-icon-button ui-danger" aria-haspopup="dialog"
              aria-label="Delete profile" title="Delete profile" disabled={working || profileBusy}
              onClick={() => { setProfileError(''); deleteProfileDialog.current.showModal(); }}>
              <ActionIcon name="delete" />
            </button>
          </div>
        </div>
        <dialog ref={editProfileDialog} className="portal-card student-action-dialog student-profile-dialog"
          aria-labelledby="owner-edit-student-title" onClose={() => { setEditingProfile(false); setProfileError(''); }}
          onCancel={(event) => { if (profileBusy) event.preventDefault(); }}>
          <header className="dialog-heading student-profile-heading">
            <h2 id="owner-edit-student-title">Edit student profile</h2>
            <DialogClose label="Close edit student profile" onClick={() => editProfileDialog.current.close()} disabled={profileBusy} />
          </header>
          {editingProfile && <form className="portal-form" onSubmit={saveProfileEdit}>
            <label>Full name<input name="name" defaultValue={name} maxLength={80} required /></label>
            <label>Email<input name="email" type="email" defaultValue={email} maxLength={254} required /></label>
            <PhoneField label="Mobile number (optional)" name="phone" defaultValue={phone} nationalDigits />
            <label>Age (optional)<input name="age" type="number" inputMode="numeric" min={1} max={120} step={1}
              defaultValue={student.age ?? ''} /></label>
            <PhoneField label="Emergency contact (optional)" name="emergencyContact"
              defaultValue={student.emergencyContact} mobile={false} nationalDigits />
            {branchOptions.length > 0 && <label>Preferred branch admin
              <select name="intakeBranch" defaultValue={student.intakeBranch || seat?.branch || branchOptions[0]}>
                {branchOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>}
            <label>Address (optional)<textarea name="address" rows={2} maxLength={500}
              defaultValue={student.address ?? ''} /></label>
            {profileError && <p className="portal-alert" role="alert">{profileError}</p>}
            <div className="student-profile-footer">
              <button type="button" className="portal-secondary" disabled={profileBusy}
                onClick={() => editProfileDialog.current.close()}>Cancel</button>
              <button className="portal-primary" disabled={profileBusy}>{profileBusy ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form>}
        </dialog>
        <dialog ref={deleteProfileDialog} className="portal-card student-action-dialog"
          aria-labelledby="owner-delete-student-title" onClose={() => setProfileError('')}
          onCancel={(event) => { if (profileBusy) event.preventDefault(); }}>
          <header className="dialog-heading student-action-heading">
            <h3 id="owner-delete-student-title">Delete student profile</h3>
            <DialogClose label="Close delete student profile" onClick={() => deleteProfileDialog.current.close()} disabled={profileBusy} />
          </header>
          <p>
            Permanently delete <strong>{name || email}</strong>{email && name ? ` (${email})` : ''}?{' '}
            {seat ? `Their seat (${seat.seat}) will become available again. ` : ''}
            Their profile, attendance, and payment history will be removed and this cannot be undone.
          </p>
          {profileError && <p className="portal-alert" role="alert">{profileError}</p>}
          <form className="student-profile-footer" onSubmit={confirmProfileDelete}>
            <button type="button" className="portal-secondary" disabled={profileBusy}
              onClick={() => deleteProfileDialog.current.close()}>Cancel</button>
            <button className="portal-primary ui-danger" disabled={profileBusy}>
              <ActionIcon name="delete" />{profileBusy ? 'Deleting…' : 'Delete profile'}
            </button>
          </form>
        </dialog>
        <dialog ref={profileDialog} className="portal-card student-action-dialog owner-student-profile-dialog"
          aria-labelledby="owner-student-profile-title" onClose={() => setProfileOpen(false)}>
          <header className="dialog-heading">
            <h2 id="owner-student-profile-title">Student profile</h2>
            <DialogClose label="Close student profile" onClick={() => profileDialog.current.close()} disabled={docBusy} />
          </header>
          <div className="owner-student-profile-identity">
            <div className="student-profile-avatar">
              <span aria-hidden="true">{name?.trim().charAt(0).toUpperCase()}</span>
              <img src={'/api/auth/owner/students/' + _id + '/photo'} alt="" loading="lazy"
                onError={(event) => { event.currentTarget.hidden = true; }} />
            </div>
            <h3>{name || 'Name not provided'}</h3>
          </div>
          <dl className="student-contact-details">
            {[
              ['Mobile number', phone],
              ['Contact email', email],
              ['Emergency contact', student.emergencyContact && '+91 ' + student.emergencyContact],
              ['Age', student.age],
              ['Address', student.address],
              ['Preferred branch admin', student.intakeBranch],
              ...((student.registrationFields ?? []).map((entry) => [entry.label, formatCustomFieldValue(entry.value)])),
              ...(!(student.registrationFields?.length) && student.registrationAnswer
                ? [['Extra registration field', student.registrationAnswer]] : []),
            ].map(([label, value], index) => (
              <div key={label + '-' + index}>
                <dt>{label}</dt>
                <dd data-missing={!value}>{value || 'Not provided'}</dd>
              </div>
            ))}
          </dl>
          {docError && <p className="portal-alert" role="alert">{docError}</p>}
          {docNotice && <p className="portal-message" role="status">{docNotice}</p>}
          <StudentDocumentGrid student={student} baseUrl={`/api/auth/owner/students/${_id}/documents`}
            version={docVersion} busy={docBusy}
            onUpload={(kind, file) => saveDocument(kind, file)}
            onRemove={(kind) => saveDocument(kind, null)} />
          {profileOpen && <StudentHistory studentId={_id} request={request} formatDate={formatDate} amountLabel={amountLabel} />}
        </dialog>
        <section className="student-assignment-panel" aria-labelledby="student-assignment-title">
          <div className="portal-section-heading">
            <h3 id="student-assignment-title">Seat assignment</h3>
            <div className="student-record-actions">
              <ManualReminder settings={whatsapp} student={student} today={today} amountLabel={amountLabel} formatDate={formatDate} />
              {status === 'approved' && seat?.type !== 'floating' && (
                <button type="button" className="portal-secondary" aria-haspopup="dialog" onClick={() => openAssignment(true)}>Renew membership</button>
              )}
              <button type="button" className="portal-primary" aria-haspopup="dialog"
                onClick={() => openAssignment(false)}>
                <ActionIcon name={seat ? 'edit' : 'add'} />{seat ? 'Edit assignment' : 'Assign seat'}
              </button>
              {seat && <button type="button" className="portal-secondary student-remove-assignment ui-danger" aria-haspopup="dialog"
                aria-label="Remove assignment" title="Remove assignment" disabled={working} onClick={() => {
                  setSeatToRemove(seat);
                  removeAssignmentDialog.current.showModal();
                }}><ActionIcon name="delete" /></button>}
            </div>
          </div>
          {seat ? (
            <dl className="student-assignment-overview">
              <div><dt>Branch Admin</dt><dd>{seat.branch}</dd></div>
              <div><dt>Seat</dt><dd>{seat.seat}</dd></div>
              <div><dt>Shift</dt><dd>{seat.shift}</dd><small>{shiftHours(seat.shift, timingFor(seat.branch, seat.shift))}</small></div>
              <div><dt>Valid from</dt><dd>{seat.validFrom ? formatDate(seat.validFrom) : 'Not set'}</dd></div>
              <div><dt>Valid until</dt><dd>{seat.validUntil ? formatDate(seat.validUntil) : 'Not set'}</dd></div>
            </dl>
          ) : <p className="portal-muted">No seat assigned.</p>}
        </section>
        {assignment && assignment.state !== 'reserved' && (
          <div className="student-assignment-panel" id="student-payments-panel">
            <OwnerPaymentRequests studentId={_id} studentName={name} studentPhone={phone} request={request} today={today} amountLabel={amountLabel}
              formatDate={formatDate} recordReceipt={recordReceipt} updateStudent={updateStudent}
              membershipPayment={student.membershipPayment} membershipPaid={student.membershipPaid}
              assignment={assignment} QrLink={QrLink} />
          </div>
        )}
      </section>
      <dialog ref={removeAssignmentDialog} className="portal-card student-action-dialog"
        aria-labelledby="remove-assignment-title" onClose={() => setSeatToRemove(null)}
        onCancel={(event) => { if (working) event.preventDefault(); }}>
        <header className="dialog-heading student-action-heading">
          <h3 id="remove-assignment-title">Remove assignment</h3>
          <DialogClose onClick={() => removeAssignmentDialog.current.close()} disabled={working} />
        </header>
        {seatToRemove && <p>Release seat {seatToRemove.seat} for {name} ({seatToRemove.shift} shift)? The seat will be available for booking. Recorded payments stay in the student’s history.</p>}
        {failure && <p className="portal-alert" role="alert">{failure}</p>}
        <form className="student-profile-footer" onSubmit={(event) => handle(event, removeAssignment, ({ student }) => {
          updateStudent(student);
          setSelectedSeat('');
          setSelectedShift('');
          setValidFrom('');
          setValidUntil('');
          setSelectedMonths(null);
          removeAssignmentDialog.current.close();
          setMessage('Seat assignment removed.');
        })}>
          <button type="button" className="portal-secondary" disabled={working} autoFocus
            onClick={() => removeAssignmentDialog.current.close()}>Cancel</button>
          <button className="portal-primary ui-danger" disabled={working || !sameSeatAssignment(seat, seatToRemove)}>
            <ActionIcon name="delete" />{working ? 'Removing…' : 'Remove assignment'}
          </button>
        </form>
      </dialog>
      <dialog ref={assignmentDialog} className="portal-card student-action-dialog" aria-labelledby="assignment-dialog-title">
        <header className="student-action-heading dialog-heading">
          <div>
            <h3 id="assignment-dialog-title">{renewing ? 'Renew membership' : seat ? 'Edit assignment' : 'Assign seat'}</h3>
            <p>{name}</p>
          </div>
          <DialogClose onClick={() => assignmentDialog.current.close()} disabled={working} />
        </header>
        {failure && <p className="portal-alert" role="alert">{failure}</p>}
        <form className="portal-form student-assignment-form" onSubmit={(event) =>
          handle(event, 'owner/students/' + _id + '/approve', ({ student }, form) => {
            const submittedFee = Number(new FormData(form).get('feeAmount'));
            const expectedFee = Math.round(submittedFee * 100);
            if (student?.assignment?.feePaise !== expectedFee) {
              throw new Error('The running backend did not save the fee. Restart the backend and try saving again.');
            }
            updateStudent(student);
            assignmentDialog.current?.close();
            setMessage(renewing ? 'Membership renewed.' : 'Student assignment saved.');
          })}>
          {renewing && <>
            <input type="hidden" name="intent" value="renew" />
            <input type="hidden" name="previousValidFrom" value={assignment?.validFrom ?? ''} />
            <input type="hidden" name="previousValidUntil" value={assignment?.validUntil ?? ''} />
          </>}
          <fieldset className="student-assignment-group">
            <legend>Seat location</legend>
            <div className="student-assignment-fields student-assignment-fields--location">
              <SeatDropdown name="branch" label="Branch Admin" value={branch} below disabled={!branches.length || Boolean(seat)}
                placeholder={seats ? undefined : 'Loading branch admins…'} choices={branches.map((name) => ({ value: name, label: name }))}
                onChange={(name) => {
                  const nextShift = shiftsForBranch(name).includes(selectedShift) ? selectedShift : '';
                  setBranch(name);
                  setSelectedShift(nextShift);
                  setSelectedSeat('');
                  setDraftTiming(null);
                  if (!seat?.feePaise) setFeeAmount(rupeeInput(defaultFor(name, nextShift)?.feePaise));
                }} />
              {seat && <input type="hidden" name="branch" value={branch} />}
              <SeatDropdown name="shift" label="Shift" value={selectedShift} below disabled={!branch}
                placeholder={branch ? 'Select shift' : 'Select branch admin first'}
                choices={branchShifts.map((shift) => {
                  const slotTiming = timingFor(branch, shift);
                  return {
                    value: shift,
                    label: shift,
                    color: shiftColorKey(shift),
                    pillNote: formatShiftRange(slotTiming, fullDayShift, shift),
                    description: shiftHours(shift, slotTiming),
                  };
                })}
                onChange={(shift) => {
                  setSelectedShift(shift);
                  setDraftTiming(null);
                  if (!seat?.feePaise) setFeeAmount(rupeeInput(defaultFor(branch, shift)?.feePaise));
                }} />
            </div>
            {selectedShift && <div className="student-shift-timing" key={branch + selectedShift + timing?.start + timing?.end}>
              <div className="student-shift-timing-header">
                <p className="student-shift-timing-title">
                  <span className="shift-pill" data-shift-color={shiftColorKey(selectedShift)}>{selectedShift}</span>
                  <span>{shiftHours(selectedShift, activeTiming)}</span>
                </p>
                {showTimingEditor && <small className="portal-muted">
                  {!activeTimingMatchesDefault && defaultTiming
                    ? `Custom time · Default: ${shiftHours(selectedShift, defaultTiming)}`
                    : activeTimingMatchesDefault
                      ? 'Using branch shift default'
                      : 'Set custom hours for this student'}
                </small>}
              </div>
              {showTimingEditor && <ShiftTimingFields timing={timing} working={working} onTimingChange={setDraftTiming} />}
              {showTimingEditor && hasCustomTiming && defaultTiming && (
                <button type="submit" form="student-shift-reset-form" className="portal-secondary student-shift-reset" disabled={working}>
                  Use shift default ({shiftHours(selectedShift, defaultTiming)})
                </button>
              )}
            </div>}
            <div className="student-assignment-fields student-assignment-seat-row">
              <SeatDropdown name="seatChoice"
                label={branch && selectedShift ? `Seat (${availableSeats.length} free for selected time)` : 'Seat'}
                value={effectiveSelectedSeat} below searchable
                disabled={!branch || !selectedShift || !availableSeats.length || Boolean(seat)}
                placeholder={!branch ? 'Select branch admin first' : !selectedShift ? 'Select shift first' : !availableSeats.length ? 'No seats available for this time' : 'Select seat'}
                emptyMessage="No seats available for this time"
                choices={availableSeats.map(({ key, seat, type }) => ({
                  value: key,
                  label: seat,
                  ...(type === 'floating' && { description: 'Floating (single-day)' }),
                }))}
                onChange={setSelectedSeat} />
              <input type="hidden" name="seat" value={selectedLocation?.seat ?? ''} />
              <input type="hidden" name="floor" value={selectedLocation?.floor ?? ''} />
              {showTimingEditor && activeTiming?.start && activeTiming?.end && (!activeTimingMatchesDefault || hasCustomTiming) && <>
                <input type="hidden" name="shiftStart" value={activeTiming.start} />
                <input type="hidden" name="shiftEnd" value={activeTiming.end} />
              </>}
            </div>
            {seat && <p className="portal-muted">This student is already assigned to seat {seat.seat}. Remove the current assignment to assign a different seat.</p>}
            {seats?.length === 0 && <p className="portal-muted">Add a branch admin and seat under <a href="#bookings" onClick={() => assignmentDialog.current.close()}>Seats</a> first.</p>}
          </fieldset>
          <fieldset className="student-assignment-group">
            <legend>Membership validity</legend>
            {renewalMonths.length > 0 && <div className="student-renewal-options" aria-label="Quick duration">
              {renewalMonths.map((months) => {
                const startBase = validFrom || (renewing && seat ? (seat.validUntil < today ? today : nextTerm) : today);
                const end = renewalEnd(startBase, months);
                return <button type="button" key={months} className="portal-secondary" aria-pressed={validUntil === end} onClick={() => {
                  if (!validFrom) setValidFrom(startBase);
                  setSelectedMonths(months);
                  setValidUntil(end);
                }}>
                  <strong>{months} {months === 1 ? 'month' : 'months'}</strong>
                  <small>Until {formatDate(end)}</small>
                </button>;
              })}
            </div>}
            <div className="student-assignment-fields">
              <MembershipDatePicker label="Valid from" name="validFrom" value={validFrom} today={today}
                onChange={(value) => {
                  const previousStart = validFrom || today;
                  setValidFrom(value);
                  if (!value) return;
                  const duration = selectedMonths ?? (validUntil
                    ? renewalMonths.find((months) => renewalEnd(previousStart, months) === validUntil) ?? null
                    : null);
                  if (duration) {
                    setSelectedMonths(duration);
                    setValidUntil(renewalEnd(value, duration));
                  } else if (validUntil && validUntil < value) {
                    setValidUntil('');
                  }
                }} />
              <MembershipDatePicker label="Valid until" name="validUntil" value={validUntil} min={validFrom}
                today={today} onChange={(value) => {
                  setValidUntil(value);
                  const startBase = validFrom || today;
                  setSelectedMonths(value ? renewalMonths.find((months) => renewalEnd(startBase, months) === value) ?? null : null);
                }} buttonRef={membershipEnd} />
            </div>
          </fieldset>
          <fieldset className="student-assignment-group">
            <legend>Membership fee</legend>
            <label>Amount (₹)<input name="feeAmount" type="number" inputMode="decimal" min="0.01" max="9999999.99"
              step="0.01" value={feeAmount} onChange={(event) => setFeeAmount(event.target.value)} required /></label>
            {defaultFee && <button type="button" className="portal-secondary"
              onClick={() => setFeeAmount(rupeeInput(defaultFee))}>Use branch admin default</button>}
            <p className="portal-muted">Confirm payment after the fee is received.</p>
          </fieldset>
          {selectedLocation && selectedShift && <section className="student-seat-periods" aria-label="Seat availability">
            <h4>Seat {selectedLocation.seat} · {selectedShift} availability</h4>
            {hasConflict && <p className="portal-alert" role="status">This seat is already booked or reserved for part of the selected dates.</p>}
            {bookings.length ? <ul>
              {bookings.map((booking) => <li key={booking._id}>
                <span>{formatDate(booking.assignment.validFrom)} – {formatDate(booking.assignment.validUntil)}</span>
                <span>{booking._id === _id ? 'Current assignment' : booking.assignment.state === 'reserved' ? 'Reserved' : 'Booked'}
                  {booking.assignment.shift !== selectedShift && ` · ${booking.assignment.shift}`}</span>
              </li>)}
            </ul> : <p className="portal-muted">No bookings or reservations for this shift.</p>}
          </section>}
          <div className="student-assignment-actions">
            <button type="submit" className="portal-primary student-assignment-submit"
              disabled={working || hasConflict || Number(feeAmount) <= 0 || !validFrom || !validUntil || validUntil < validFrom ||
                !selectedShift || !selectedLocation}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>
              {renewing ? 'Save renewal' : assignment ? 'Save assignment' : 'Approve student'}
            </button>
          </div>
        </form>
        {showTimingEditor && <form id="student-shift-hours-form"
          onSubmit={(event) => handle(event, 'owner/students/' + _id + '/shift-timing', ({ student }) => {
            updateStudent(student);
            setDraftTiming(null);
            setMessage('Student shift timing saved.');
          })}>
            <input type="hidden" name="branch" value={branch} />
            <input type="hidden" name="shift" value={selectedShift} />
        </form>}
        {showTimingEditor && hasCustomTiming && defaultTiming && <form id="student-shift-reset-form"
          onSubmit={(event) => handle(event, 'owner/students/' + _id + '/shift-timing', ({ student }) => {
            updateStudent(student);
            setDraftTiming(null);
            setMessage('Shift timing reset to branch default.');
          })}>
            <input type="hidden" name="branch" value={branch} />
            <input type="hidden" name="shift" value={selectedShift} />
            <input type="hidden" name="reset" value="true" />
        </form>}
      </dialog>

    </>
  );
}

function QrLink({ url, label, payment = false, preview = false, downloadName }) {
  const [image, setImage] = useState(null);
  const [failedUrl, setFailedUrl] = useState(null);
  const [copyResult, setCopyResult] = useState(null);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyResult({ url, message: 'Link copied.' });
    } catch {
      setCopyResult({ url, message: 'Could not copy. Select and copy the link above.' });
    }
  }

  useEffect(() => {
    let active = true;
    import('qrcode-generator').then(({ default: qrcode }) => {
      const code = qrcode(0, 'M');
      code.addData(url);
      code.make();
      if (active) setImage({ url, src: code.createDataURL(5, 20) });
    }).catch(() => { if (active) setFailedUrl(url); });
    return () => { active = false; };
  }, [url]);

  return <div className="portal-qr" data-preview={preview ? 'true' : undefined}>
    {image?.url === url && (
      <div className="portal-qr-frame">
        <img src={image.src} alt={label} />
      </div>
    )}
    {preview && downloadName && image?.url === url && (
      <div className="portal-qr-actions">
        <a href={image.src} download={downloadName} className="portal-primary portal-qr-btn">Download QR</a>
      </div>
    )}
    {preview && image?.url !== url && <p className="portal-muted" role="status">
      {failedUrl === url ? 'QR preview could not be generated.' : 'Generating QR preview…'}
    </p>}
    {!preview && <div className="portal-qr-address">
      <p>{payment ? 'Scan with your UPI app or open UPI on this device.' :
        image?.url === url ? 'Scan the QR code or open the link below.' : 'Open the link below.'}</p>
      <a className="portal-qr-url" href={url} target="_blank" rel="noopener noreferrer">
        {payment ? 'Open UPI app' : url}
      </a>
      <div className="portal-qr-actions">
        {downloadName && image?.url === url && (
          <a href={image.src} download={downloadName} className="portal-primary portal-qr-btn">Download QR</a>
        )}
        <button type="button" className="portal-secondary portal-qr-btn" onClick={copyLink}>Copy link</button>
        {copyResult?.url === url && <span className="portal-qr-status" role="status">{copyResult.message}</span>}
      </div>
    </div>}
  </div>;
}
