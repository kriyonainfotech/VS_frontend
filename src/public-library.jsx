import { useEffect, useRef, useState } from 'react';
import { PhoneField } from './phone-field.jsx';
import logo from './vision-space-logo.png';
import illustration from './reading-hall-editorial.webp';
import './public-library.css';

const defaultFacilities = [
  { title: 'Quiet reading space', description: 'A calm shared hall built for independent study and exam preparation.' },
  { title: 'Shift-based seating', description: 'Choose a morning, afternoon, evening, night, or full-day routine.' },
  { title: 'Assigned study desks', description: 'Dedicated seating so you can settle in and stay consistent every day.' },
  { title: 'Student portal', description: 'View your assigned seat, membership dates, and payment receipts online.' },
];
const defaultJoinSteps = [
  { title: 'Enquire or visit', description: 'Send your preferred branch admin and shift online, or drop by the reading hall.' },
  { title: 'Pick your seat & shift', description: 'Choose an available desk and a study schedule that fits your daily routine.' },
  { title: 'Manage your membership', description: 'View your assigned seat, membership validity, and fee receipts anytime online.' },
];
const emptySite = {
  heroTagline: 'Vision Space Reading Hall',
  heroTitle: 'A calm space built for deep focus.',
  heroSubtitle: 'Dedicated reading desks, flexible daily shifts, and a clean digital portal for your assigned seat, membership, and payment receipts.',
  heroLogoCaption: '',
  memberCardEyebrow: 'For members',
  memberCardTitle: 'Student portal',
  memberCardDescription: 'Check your assigned seat, membership dates, and download fee receipts anytime.',
  memberCardCta: 'Open student login',
  aboutHeading: 'Designed for consistent daily study.',
  about: 'Vision Space is a reading hall for independent study, exam preparation and building a consistent study routine. Enquire about seating, shifts and membership at your preferred branch admin.',
  enquiryHeading: 'Reserve or ask about a seat.',
  enquirySubtitle: 'Share your preferred shift or write your own timing. Our library team will reach out with availability.',
  footerTagline: 'Self-study reading hall with assigned seating and flexible daily shifts.',
  facilityItems: defaultFacilities,
  steps: defaultJoinSteps,
  branches: [],
  branchDetails: [],
  rates: [],
  shifts: [],
  publicShifts: [],
  photos: [],
};
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const time = (value) => clock.format(new Date('2000-01-01T' + value + ':00Z'));

const shiftIconPaths = {
  Morning: 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.36-6.36-1.41 1.41M7.05 16.95l-1.41 1.41m12.72 0-1.41-1.41M7.05 7.05 5.64 5.64M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  Afternoon: 'M12 4a8 8 0 1 0 8 8h-8V4Z',
  Evening: 'M17 18a5 5 0 0 0-10 0M12 9V3m-4.2 7.2L6.4 8.8m9.8 1.4 1.4-1.4M3 18h18',
  Night: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  'Full Day / 24 hours': 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-14v4l3 2',
};

const facilityIconPaths = [
  'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z',
  'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-14v4l3 2',
  'M7 13V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v7M5 13h14v4H5zm2 4v3m10-3v3',
  'M3 5h18v14H3z M10 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M5 16a3 3 0 0 1 6 0 M14 10h4 M14 14h4',
];

function LineIcon({ path, size = 18 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>;
}

function enquiryId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function Brand() {
  return <a className="library-brand" href="/" aria-label="Vision Space Reading Hall home">
    <span className="library-brand-mark" aria-hidden="true">
      <span className="library-brand-symbol"><img src={logo} alt="" width="1455" height="1608" /></span>
    </span>
    <span className="library-brand-copy"><strong>Vision Space</strong><small>Reading Hall</small></span>
  </a>;
}

function configuredShifts(site, branch) {
  const configured = new Set((site.configuredShifts ?? site.rates)
    .filter((item) => !branch || item.branch === branch).map(({ shift }) => shift));
  return site.shifts.filter((shift) => configured.has(shift));
}

function Rates({ site, selectedBranch, onSelectBranch, onEnquire }) {
  const customShifts = site.publicShifts ?? [];
  const hasCustom = customShifts.length > 0;
  const defaultBranch = site.branches.find((name) => configuredShifts(site, name).length) ?? site.branches[0] ?? '';
  const branch = site.branches.includes(selectedBranch) ? selectedBranch : defaultBranch;
  const offeredShifts = site.publishFees ? configuredShifts(site, branch) : [];
  const rates = site.rates.filter((rate) => rate.branch === branch);

  return <section className="library-section library-wrap library-shifts" id="shifts" aria-labelledby="library-shifts-title">
    <header className="library-shifts-intro">
      <div>
        <span className="library-eyebrow">Study routines</span>
        <h2 id="library-shifts-title">Choose a <em>shift</em> that fits your day.</h2>
      </div>
      {!hasCustom && site.publishFees && site.branches.length > 1 && (site.branches.length <= 5 ? (
        <div className="library-branch-tabs" role="group" aria-label="Branch Admin">
          {site.branches.map((option) => (
            <button key={option} type="button" aria-pressed={branch === option} onClick={() => onSelectBranch(option)}>
              {option}
            </button>
          ))}
        </div>
      ) : (
        <label className="library-field">Branch Admin
          <select value={branch} onChange={(event) => onSelectBranch(event.target.value)}>
            {site.branches.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
      ))}
    </header>
    {hasCustom ? <ul className="library-shift-grid">
      {customShifts.map((item, index) => {
        const icon = shiftIconPaths[item.name] ?? shiftIconPaths['Full Day / 24 hours'];
        const label = item.hours ? `${item.name} (${item.hours})` : item.name;
        return <li key={item.name + index} className="library-shift-card">
          <div className="library-shift-top">
            <span className="library-shift-icon"><LineIcon path={icon} size={18} /></span>
            <span className="library-shift-badge">Shift</span>
          </div>
          <div className="library-shift-body">
            <h3>{item.name}</h3>
            <p className="library-shift-hours">{item.hours || 'Flexible study slot · Enquire for timings'}</p>
          </div>
          <div className="library-shift-foot">
            <div className="library-shift-fee">
              <small>{item.fee ? 'Membership fee' : 'Membership'}</small>
              <strong>{item.fee || 'Enquire for fee'}</strong>
            </div>
            <a href="#enquiry" className="library-button library-button--outline"
              aria-label={`Enquire about ${item.name}`} onClick={() => onEnquire({ branch: '', shift: label, customMode: false })}>
              Select <span aria-hidden="true">→</span>
            </a>
          </div>
        </li>;
      })}
    </ul> : offeredShifts.length > 0 ? <ul className="library-shift-grid">
      {offeredShifts.map((shift) => {
        const rate = rates.find((item) => item.shift === shift);
        const hours = rate?.start && rate.end ? `${time(rate.start)} – ${time(rate.end)}${rate.end < rate.start ? ' next day' : ''}` : '';
        const icon = shiftIconPaths[shift] ?? shiftIconPaths['Full Day / 24 hours'];
        return <li key={shift} className="library-shift-card">
          <div className="library-shift-top">
            <span className="library-shift-icon"><LineIcon path={icon} size={18} /></span>
            {branch && <span className="library-shift-badge">{branch}</span>}
          </div>
          <div className="library-shift-body">
            <h3>{shift}</h3>
            <p className="library-shift-hours">{hours || 'Flexible study slot · Enquire for timings'}</p>
          </div>
          <div className="library-shift-foot">
            {rate?.feePaise > 0 ? (
              <div className="library-shift-fee">
                <small>Membership fee</small>
                <strong>{money.format(rate.feePaise / 100)}</strong>
              </div>
            ) : (
              <div className="library-shift-fee">
                <small>Membership</small>
                <strong>Enquire for fee</strong>
              </div>
            )}
            <a href="#enquiry" className="library-button library-button--outline"
              aria-label={`Enquire about ${shift} at ${branch}`} onClick={() => onEnquire({ branch, shift, customMode: false })}>
              Select <span aria-hidden="true">→</span>
            </a>
          </div>
        </li>;
      })}
    </ul> : <div className="library-shift-empty">
      <div>
        <h3>Flexible study timings</h3>
        <p>Tell us your preferred study schedule below, or enquire for branch admin timings and fees.</p>
      </div>
      <a className="library-button library-button--primary" href="#enquiry"
        onClick={() => onEnquire({ branch, shift: '', customMode: true })}>
        Write preferred timing <span aria-hidden="true">↗</span>
      </a>
    </div>}
  </section>;
}

function Enquiry({ site, preference, setPreference, onSelectBranch }) {
  const [state, setState] = useState({ status: '', message: '' });
  const lastSubmission = useRef(null);
  const branch = site.branches.includes(preference.branch) ? preference.branch : '';
  const branchInfo = (site.branchDetails ?? []).find((item) => item.name === branch);
  const branchMapUrl = branchInfo?.mapsUrl || (branchInfo?.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(branchInfo.address) : '');
  const configured = site.publishFees ? configuredShifts(site, branch) : [];
  const customLabels = (site.publicShifts ?? []).map((item) => item.hours ? `${item.name} (${item.hours})` : item.name).filter(Boolean);
  const shiftOptions = customLabels.length ? [...new Set(customLabels)] : [...new Set(configured)];
  const shift = preference.shift ?? '';
  const isCustomMode = preference.customMode || (shift !== '' && !shiftOptions.includes(shift)) || shiftOptions.length === 0;

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    const values = { ...raw, shift: (shift || '').trim() };
    const payload = JSON.stringify(values);
    setState({ status: 'busy', message: '' });
    try {
      if (lastSubmission.current?.payload !== payload) lastSubmission.current = { payload, id: enquiryId() };
      const response = await fetch('/api/public/enquiries', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, requestId: lastSubmission.current.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.received) throw new Error(result.error || 'We could not save your enquiry. Please try again.');
      form.reset();
      setPreference({ branch: '', shift: '', customMode: false });
      lastSubmission.current = null;
      setState({ status: 'success', message: 'Enquiry received. The library team can contact you on the number you provided.' });
    } catch (error) {
      setState({ status: 'error', message: error.message });
    }
  }

  return <section id="enquiry" className="library-enquiry" aria-labelledby="library-enquiry-title">
    <div className="library-enquiry-intro">
      <span className="library-eyebrow">Seat enquiry</span>
      <h2 id="library-enquiry-title">{site.enquiryHeading || 'Reserve or ask about a seat.'}</h2>
      <p>{site.enquirySubtitle || 'Share your preferred shift or write your own timing. Our library team will reach out with availability.'}</p>
    </div>
    {(branch || shift) && <div className="library-selected-pill" role="status">
      <span>Selected: <strong>{[branch, shift].filter(Boolean).join(' · ')}</strong>
        {branchMapUrl && <> · <a className="library-inline-link" href={branchMapUrl} target="_blank" rel="noopener noreferrer">Google Maps ↗</a></>}
      </span>
      <button type="button" onClick={() => { setPreference({ branch: '', shift: '', customMode: false }); onSelectBranch?.(''); }} aria-label="Clear selection">Clear</button>
    </div>}
    <form className="library-enquiry-form" onSubmit={submit}>
      <div className="library-form-grid">
        <label className="library-field">Full name<input name="name" autoComplete="name" placeholder="Your name" maxLength={80} required /></label>
        <PhoneField className="library-field" label="Mobile number" name="phone" autoComplete="tel" required />
        {site.branches.length > 0 && <label className="library-field">Preferred branch admin<select name="branch" value={branch}
          onChange={(event) => {
            const next = event.target.value;
            setPreference({ branch: next, shift, customMode: isCustomMode });
            onSelectBranch?.(next);
          }}>
          <option value="">Any branch admin</option>{site.branches.map((option) => <option key={option}>{option}</option>)}
        </select></label>}
        {shiftOptions.length > 0 && <label className="library-field">Preferred shift
          <select value={isCustomMode ? '__custom__' : shift} onChange={(event) => {
            const value = event.target.value;
            if (value === '__custom__') {
              setPreference({ branch, shift: '', customMode: true });
            } else {
              setPreference({ branch, shift: value, customMode: false });
            }
          }}>
            <option value="">Any shift</option>
            {shiftOptions.map((option) => <option key={option} value={option}>{option}</option>)}
            <option value="__custom__">Write custom timing manually…</option>
          </select>
        </label>}
      </div>
      {isCustomMode ? (
        <label className="library-field">Preferred timing (manual)
          <input name="shift" value={shift} maxLength={80}
            placeholder="e.g. 7:00 AM - 2:00 PM"
            onChange={(event) => setPreference({ branch, shift: event.target.value, customMode: true })} />
        </label>
      ) : (
        <button type="button" className="library-inline-toggle"
          onClick={() => setPreference({ branch, shift: '', customMode: true })}>
          Want a different schedule? Write custom timing manually →
        </button>
      )}
      <label className="library-field"><span>Email <small>(optional)</small></span><input name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} /></label>
      <label className="library-field">Message<textarea name="message" rows={3} maxLength={600} placeholder="Preferred joining date, shift, or any questions…" required /></label>
      <label className="library-enquiry-trap" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <button className="library-button library-button--accent" disabled={state.status === 'busy'}>
        {state.status === 'busy' ? 'Sending…' : 'Send enquiry'}
      </button>
      {state.message && <p className="library-feedback" data-status={state.status}
        role={state.status === 'error' ? 'alert' : 'status'}>{state.message}</p>}
    </form>
  </section>;
}

export function PublicLibrary() {
  const [site, setSite] = useState(emptySite);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [preference, setPreference] = useState({ branch: '', shift: '', customMode: false });
  useEffect(() => {
    document.title = 'Vision Space Reading Hall | Self-study library';
    const controller = new AbortController();
    fetch('/api/public/library', { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (data) setSite(data); }).catch(() => {});
    return () => controller.abort();
  }, []);
  const facilityDetails = site.facilityItems !== undefined
    ? site.facilityItems
    : (site.facilities?.length ? site.facilities.map((title) => ({ title, description: '' })) : []);
  const steps = site.steps ?? [];
  const customShifts = site.publicShifts ?? [];
  const heroShiftLabels = customShifts.length
    ? customShifts.map(({ name }) => name).filter(Boolean)
    : (site.publishFees && site.configuredShifts?.length
      ? [...new Set(site.configuredShifts.map(({ shift }) => shift))]
      : []);
  const heroCardPhoto = site.photos.find(({ slot }) => slot === 'hero-card');
  const heroTagline = site.heroTagline ?? '';
  const heroTitle = site.heroTitle ?? '';
  const heroSubtitle = site.heroSubtitle ?? '';
  const heroLogoCaption = site.heroLogoCaption === 'Vision Space Reading Hall' && heroCardPhoto
    ? '' : (site.heroLogoCaption ?? '');
  const memberCardEyebrow = site.memberCardEyebrow ?? 'For members';
  const memberCardTitle = site.memberCardTitle ?? 'Student portal';
  const memberCardDescription = site.memberCardDescription ?? 'Check your assigned seat, membership dates, and download fee receipts anytime.';
  const memberCardCta = site.memberCardCta ?? 'Open student login';
  const aboutHeading = site.aboutHeading ?? '';
  const aboutCopy = site.about ?? '';
  const footerTagline = site.footerTagline ?? '';
  const showAbout = !!(aboutHeading || aboutCopy || facilityDetails.length || site.branches.length);
  const activeBranchName = site.branches.includes(selectedBranch)
    ? selectedBranch
    : (site.branches.length === 1 ? site.branches[0] : '');
  const activeBranchDetail = (site.branchDetails ?? []).find((item) => item.name === activeBranchName);
  const visitAddress = activeBranchDetail?.address || site.address || '';
  const visitPhone = activeBranchDetail?.phone || site.callPhone || '';
  const map = activeBranchDetail?.mapsUrl
    || (activeBranchDetail?.address && 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(activeBranchDetail.address))
    || (site.address && 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(site.address))
    || '';
  const galleryPhotos = site.photos.filter(({ slot }) => slot !== 'hero' && slot !== 'hero-card');
  const whatsapp = site.whatsappPhone && 'https://wa.me/91' + site.whatsappPhone +
    '?text=' + encodeURIComponent('Hello Vision Space, I would like to enquire about a study seat.');

  return <div className="library-page">
    <a className="library-skip" href="#library-content">Skip to content</a>
    <div className="library-header-shell">
      <header className="library-header library-wrap">
        <Brand />
        <nav aria-label="Library website">
          {showAbout && <a href="#about">About</a>}
          <a href="#shifts">Shifts</a>
          {galleryPhotos.length > 0 && <a href="#photos">Photos</a>}
          <a href="#visit">Visit</a>
        </nav>
        <div className="library-header-actions">
          <a className="library-button library-button--outline library-login" href="/student/login">Student login</a>
          <a className="library-button library-button--primary" href="#enquiry">Enquire <span aria-hidden="true">↗</span></a>
        </div>
      </header>
    </div>

    <main id="library-content">
      <section className="library-hero" aria-labelledby="library-title">
        <div className="library-wrap">
          {(heroTagline || heroTitle || heroSubtitle) && <div className="library-hero-center">
            {heroTagline && <span className="library-hero-label">{heroTagline}</span>}
            {heroTitle && <h1 id="library-title">{heroTitle}</h1>}
            {heroSubtitle && <p>{heroSubtitle}</p>}
            <div className="library-actions">
              <a className="library-button library-button--primary" href="#enquiry">Enquire about a seat <span aria-hidden="true">↗</span></a>
              <a className="library-button library-button--outline" href="#shifts">Explore shifts</a>
            </div>
          </div>}

          <div className={heroCardPhoto ? 'library-hero-bento library-hero-bento--square' : 'library-hero-bento'}>
            {heroCardPhoto ? (
              <figure className="library-bento-photo library-bento-photo--square">
                <img src={heroCardPhoto.src} alt={heroCardPhoto.alt || 'Vision Space'} fetchPriority="high" />
                {heroLogoCaption && <figcaption>{heroLogoCaption}</figcaption>}
              </figure>
            ) : (
              <figure className="library-bento-photo library-bento-photo--logo">
                <div className="library-bento-logo-inner">
                  <img src={logo} alt="Vision Space Reading Hall logo" fetchPriority="high" />
                </div>
                {heroLogoCaption && <figcaption>{heroLogoCaption}</figcaption>}
              </figure>
            )}

            <div className="library-bento-stack">
              <article className="library-bento-card library-bento-card--warm">
                <div className="library-bento-head">
                  <span className="library-eyebrow">Schedules</span>
                  <LineIcon path={shiftIconPaths.Morning} size={18} />
                </div>
                <strong>{heroShiftLabels.length ? `${heroShiftLabels.length} study ${heroShiftLabels.length === 1 ? 'shift' : 'shifts'}` : 'Flexible study timings'}</strong>
                <p>{heroShiftLabels.length
                  ? (customShifts.length
                    ? customShifts.slice(0, 3).map((s) => s.hours ? `${s.name} (${s.hours})` : s.name).join(' · ')
                    : 'Choose a study schedule tailored to your daily routine.')
                  : 'Pick a listed shift or write your own preferred study hours in the enquiry form.'}</p>
                {heroShiftLabels.length > 0 && <div className="library-bento-tags">
                  {heroShiftLabels.slice(0, 4).map((s) => (
                    <span key={s}>{s === 'Full Day / 24 hours' ? '24 hours' : s}</span>
                  ))}
                </div>}
                <a className="library-inline-link" href="#shifts">View shifts &amp; timings →</a>
              </article>

              {(memberCardTitle || memberCardDescription) && <article className="library-bento-card">
                <div className="library-bento-head">
                  {memberCardEyebrow && <span className="library-eyebrow">{memberCardEyebrow}</span>}
                  <LineIcon path={facilityIconPaths[3]} size={18} />
                </div>
                {memberCardTitle && <strong>{memberCardTitle}</strong>}
                {memberCardDescription && <p>{memberCardDescription}</p>}
                <a className="library-inline-link" href="/student/login">{memberCardCta || 'Open student login'} ↗</a>
              </article>}
            </div>
          </div>
        </div>
      </section>

      {showAbout && <section id="about" className="library-section library-wrap library-about-section" aria-labelledby="library-about-title">
        <div className="library-overview">
          {(aboutHeading || aboutCopy || site.branches.length > 0) && <div className="library-about">
            <span className="library-eyebrow">About Vision Space</span>
            {aboutHeading && <h2 id="library-about-title">{aboutHeading}</h2>}
            {aboutCopy && <p>{aboutCopy}</p>}
            {site.branches.length > 0 && <div className="library-branch-pills" aria-label="Available branch admins">
              <span>Our branch admins — click to select</span>
              <ul>
                {site.branches.map((branch) => (
                  <li key={branch}>
                    <a href={site.publishFees && !customShifts.length ? '#shifts' : '#enquiry'}
                      onClick={() => {
                        setSelectedBranch(branch);
                        setPreference((prev) => ({ ...prev, branch }));
                      }}>{branch}</a>
                  </li>
                ))}
              </ul>
            </div>}
          </div>}

          {facilityDetails.length > 0 && <div id="facilities" className="library-facilities" aria-labelledby="library-facilities-title">
            <h2 id="library-facilities-title" className="sr-only">Facilities</h2>
            <ul>{facilityDetails.map(({ title, description }, index) => <li key={title + index}>
              <span className="library-facility-icon" aria-hidden="true">
                <LineIcon path={facilityIconPaths[index % facilityIconPaths.length]} size={18} />
              </span>
              <div>
                <h3>{title}</h3>
                {description && <p>{description}</p>}
              </div>
            </li>)}</ul>
          </div>}
        </div>
      </section>}

      <Rates site={site} selectedBranch={selectedBranch} onSelectBranch={setSelectedBranch} onEnquire={setPreference} />

      {steps.length > 0 && <section className="library-section library-wrap library-steps-section" aria-labelledby="library-steps-title">
        <header className="library-section-head">
          <span className="library-eyebrow">How it works</span>
          <h2 id="library-steps-title">Simple onboarding in <em>{steps.length === 3 ? 'three steps.' : `${steps.length} ${steps.length === 1 ? 'step.' : 'steps.'}`}</em></h2>
        </header>
        <ol className="library-steps-grid">
          {steps.map(({ title, description }, index) => (
            <li key={title + index}>
              <span className="library-step-number">{String(index + 1).padStart(2, '0')}</span>
              {title && <h3>{title}</h3>}
              {description && <p>{description}</p>}
            </li>
          ))}
        </ol>
      </section>}

      {galleryPhotos.length > 0 && <section id="photos" className="library-section library-wrap" aria-labelledby="library-photos-title">
        <div className="library-section-head">
          <span className="library-eyebrow">Inside the hall</span>
          <h2 id="library-photos-title">Reading hall <em>photos.</em></h2>
        </div>
        <div className="library-gallery">{galleryPhotos.map(({ slot, src, alt }) => (
          <figure key={slot}><img src={src} alt={alt} loading="lazy" />{alt && <figcaption>{alt}</figcaption>}</figure>
        ))}</div>
      </section>}

      <section className="library-section library-wrap" aria-label="Contact and location">
        <div className="library-concierge">
          <Enquiry site={site} preference={preference} setPreference={setPreference} onSelectBranch={setSelectedBranch} />
          <section id="visit" className="library-visit" aria-labelledby="library-visit-title">
            <div className="library-visit-copy">
              <span className="library-eyebrow">Location &amp; contact</span>
              <h2 id="library-visit-title">Visit the <em>reading hall.</em></h2>
              {site.branches.length > 1 && (site.branches.length <= 5 ? (
                <div className="library-branch-tabs" role="group" aria-label="Select branch">
                  {site.branches.map((option) => (
                    <button key={option} type="button" aria-pressed={activeBranchName === option}
                      onClick={() => {
                        setSelectedBranch(option);
                        setPreference((prev) => ({ ...prev, branch: option }));
                      }}>
                      {option}
                    </button>
                  ))}
                </div>
              ) : (
                <label className="library-field">Branch
                  <select value={activeBranchName} onChange={(event) => {
                    const next = event.target.value;
                    setSelectedBranch(next);
                    setPreference((prev) => ({ ...prev, branch: next }));
                  }}>
                    <option value="">All branches</option>
                    {site.branches.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
              ))}
              <div className="library-visit-address">
                <strong>{activeBranchDetail ? `${activeBranchDetail.name} address` : 'Address'}</strong>
                {visitAddress ? <address>{visitAddress}</address> : <p>Contact the library for directions and visiting hours.</p>}
              </div>
              <div className="library-actions">
                {map && <a className="library-button library-button--primary" target="_blank" rel="noopener noreferrer" href={map}>Open in Google Maps ↗</a>}
                {visitPhone && <a className="library-button library-button--outline" href={'tel:+91' + visitPhone}>Call</a>}
                {whatsapp && <a className="library-button library-button--outline" target="_blank" rel="noopener noreferrer" href={whatsapp}>WhatsApp</a>}
                {!map && !whatsapp && !visitPhone && <a className="library-button library-button--outline" href="#enquiry">Ask for directions</a>}
              </div>
            </div>
            {site.mapEmbed && <iframe src={site.mapEmbed} title="Vision Space on Google Maps" loading="lazy"
              referrerPolicy="no-referrer" allowFullScreen />}
          </section>
        </div>
      </section>
    </main>

    <footer className="library-footer">
      <div className="library-wrap library-footer-inner">
        <div className="library-footer-brand">
          <Brand />
          {footerTagline && <p>{footerTagline}</p>}
        </div>
        <nav aria-label="Footer">
          {showAbout && <a href="#about">About</a>}
          <a href="#shifts">Shifts</a>
          <a href="#enquiry">Enquire</a>
          <a href="/management/login">Management login</a>
          <a className="library-button library-button--primary library-login" href="/student/login">Student login <span aria-hidden="true">&#8599;</span></a>
        </nav>
      </div>
    </footer>
  </div>;
}
