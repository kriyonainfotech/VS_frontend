import { useEffect, useRef, useState } from 'react';
import { PhoneField } from './phone-field.jsx';
import { ActionIcon } from './action-icon.jsx';
import { DialogClose } from './dialog-close.jsx';
import { whatsappLink } from './whatsapp.jsx';
import brandLogo from './vision-space-logo.png';

const websiteParts = [
  ['banner', '1. Top Banner & Cards'],
  ['about', '2. About & Facilities'],
  ['shifts', '3. Shifts & Fees'],
  ['steps', '4. How It Works'],
  ['contact', '5. Enquiry, Contact & Footer'],
];
const defaultCopy = {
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
  facilityItems: [
    { title: 'Quiet reading space', description: 'A calm shared hall built for independent study and exam preparation.' },
    { title: 'Shift-based seating', description: 'Choose a morning, afternoon, evening, night, or full-day routine.' },
    { title: 'Assigned study desks', description: 'Dedicated seating so you can settle in and stay consistent every day.' },
    { title: 'Student portal', description: 'View your assigned seat, membership dates, and payment receipts online.' },
  ],
  steps: [
    { title: 'Enquire or visit', description: 'Send your preferred branch admin and shift online, or drop by the reading hall.' },
    { title: 'Pick your seat & shift', description: 'Choose an available desk and a study schedule that fits your daily routine.' },
    { title: 'Manage your membership', description: 'View your assigned seat, membership validity, and fee receipts anytime online.' },
  ],
};

function updateRow(list, setList, index, key, value) {
  const next = [...list];
  next[index] = { ...next[index], [key]: value };
  setList(next);
}

export function PublicLibrarySettings({ request, encodePhoto }) {
  const [site, setSite] = useState(null);
  const [activePart, setActivePart] = useState(() => {
    const [section, subview, part] = location.hash.slice(1).split('/');
    const validIds = websiteParts.map(([id]) => id);
    if (section === 'settings' && subview === 'website' && validIds.includes(part)) return part;
    const saved = sessionStorage.getItem('vs_website_part');
    return validIds.includes(saved) ? saved : 'banner';
  });
  const selectPart = (id) => {
    setActivePart(id);
    sessionStorage.setItem('vs_website_part', id);
    history.replaceState(null, '', `#settings/website/${id}`);
    setFailure('');
    setNotice('');
  };
  const [publicShifts, setPublicShifts] = useState([]);
  const [facilityItems, setFacilityItems] = useState([]);
  const [steps, setSteps] = useState([]);
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');

  function hydrate(value) {
    const legacyFacilities = (value.facilities ?? []).filter(Boolean).map((title) => ({ title, description: '' }));
    const normalized = {
      ...value,
      heroTagline: value.heroTagline ?? defaultCopy.heroTagline,
      heroTitle: value.heroTitle ?? defaultCopy.heroTitle,
      heroSubtitle: value.heroSubtitle ?? defaultCopy.heroSubtitle,
      heroLogoCaption: value.heroLogoCaption ?? defaultCopy.heroLogoCaption,
      memberCardEyebrow: value.memberCardEyebrow ?? defaultCopy.memberCardEyebrow,
      memberCardTitle: value.memberCardTitle ?? defaultCopy.memberCardTitle,
      memberCardDescription: value.memberCardDescription ?? defaultCopy.memberCardDescription,
      memberCardCta: value.memberCardCta ?? defaultCopy.memberCardCta,
      aboutHeading: value.aboutHeading ?? defaultCopy.aboutHeading,
      about: value.about ?? defaultCopy.about,
      enquiryHeading: value.enquiryHeading ?? defaultCopy.enquiryHeading,
      enquirySubtitle: value.enquirySubtitle ?? defaultCopy.enquirySubtitle,
      footerTagline: value.footerTagline ?? defaultCopy.footerTagline,
      outdatedBackend: !Object.prototype.hasOwnProperty.call(value, 'heroLogoCaption'),
    };
    setSite(normalized);
    setPublicShifts(value.publicShifts ?? []);
    setFacilityItems(value.facilityItems ?? (legacyFacilities.length ? legacyFacilities : defaultCopy.facilityItems));
    setSteps(value.steps ?? defaultCopy.steps);
    setFormKey((k) => k + 1);
  }

  useEffect(() => {
    let active = true;
    request('owner/public-library').then((value) => { if (active) hydrate(value); })
      .catch((error) => { if (active) setFailure(error.message); });
    return () => { active = false; };
  }, [request]);

  async function save(key, action, message) {
    setBusy(key);
    setFailure('');
    setNotice('');
    try {
      const updated = await action();
      hydrate(updated);
      setNotice(message);
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy('');
    }
  }

  function resetSection(part) {
    if (!site) return;
    if (part === 'banner') {
      setSite({
        ...site,
        heroTagline: defaultCopy.heroTagline,
        heroTitle: defaultCopy.heroTitle,
        heroSubtitle: defaultCopy.heroSubtitle,
        heroLogoCaption: defaultCopy.heroLogoCaption,
        memberCardEyebrow: defaultCopy.memberCardEyebrow,
        memberCardTitle: defaultCopy.memberCardTitle,
        memberCardDescription: defaultCopy.memberCardDescription,
        memberCardCta: defaultCopy.memberCardCta,
      });
      setFormKey((k) => k + 1);
    } else if (part === 'about') {
      setSite({ ...site, aboutHeading: defaultCopy.aboutHeading, about: defaultCopy.about });
      setFacilityItems(defaultCopy.facilityItems);
      setFormKey((k) => k + 1);
    } else if (part === 'steps') {
      setSteps(defaultCopy.steps);
    }
    setFailure('');
    setNotice('Sample text loaded. Click Save to publish on the website.');
  }

  return <section className="portal-card owner-public-site" aria-labelledby="public-site-settings-title">
    <div className="portal-section-heading">
      <div>
        <h2 id="public-site-settings-title">Public website</h2>
        <small className="portal-muted">Choose a section below, edit or delete items, and save each part separately.</small>
      </div>
      <a className="portal-secondary" href="/" target="_blank" rel="noopener noreferrer">View website ↗</a>
    </div>

    {site?.outdatedBackend && (
      <p className="portal-alert" role="status">
        Restart the backend terminal (Ctrl+C and re-run Start Vision Space.cmd) so part-wise website saves and manual shifts go live.
      </p>
    )}
    {failure && <p className="portal-alert" role="alert">{failure}</p>}
    {notice && <p className="portal-message" role="status">{notice}</p>}

    {!site ? !failure && <p className="portal-muted" role="status">Loading website settings…</p> : <>
      <div className="owner-site-part-tabs" role="tablist" aria-label="Landing page sections">
        {websiteParts.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={activePart === id}
            className={activePart === id ? 'owner-site-part-tab is-active' : 'owner-site-part-tab'}
            onClick={() => selectPart(id)}>
            {label}
          </button>
        ))}
      </div>

      <div hidden={activePart !== 'banner'} className="owner-site-part-panel">
        <form key={`banner-${formKey}`} className="portal-form" onSubmit={(event) => {
          event.preventDefault();
          const values = Object.fromEntries(new FormData(event.currentTarget));
          save('banner', () => request('owner/public-library', values), 'Top banner & cards saved.');
        }}>
          <div className="owner-site-part-head">
            <h3>1. Top Banner &amp; Hero Cards</h3>
            <p className="portal-muted">Matches the top section of your landing page. Clear any field to hide it. (The “Schedules” card auto-updates from tab 3.)</p>
          </div>
          <label>Small badge above heading
            <input name="heroTagline" maxLength={80} defaultValue={site.heroTagline} placeholder="e.g. Vision Space Reading Hall (or blank to hide)" />
          </label>
          <label>Main big heading
            <input name="heroTitle" maxLength={140} defaultValue={site.heroTitle} placeholder="e.g. A calm space built for deep focus. (or blank to hide)" />
          </label>
          <label>Short subtitle below heading
            <textarea name="heroSubtitle" rows={2} maxLength={300} defaultValue={site.heroSubtitle} placeholder="Describe your reading hall in 1–2 lines" />
          </label>
          <div className="owner-site-list-box">
            <div className="owner-site-list-top">
              <strong>Logo Card Badge</strong>
              <small className="portal-muted">Small pill text at the bottom-left of the hero image / VS logo card.</small>
            </div>
            <label>Badge text
              <input name="heroLogoCaption" maxLength={100} defaultValue={site.heroLogoCaption} placeholder="e.g. Vision Space Reading Hall (or blank to hide)" />
            </label>
          </div>
          <div className="owner-site-list-box">
            <div className="owner-site-list-top">
              <strong>Student Portal Card</strong>
              <small className="portal-muted">Bottom-right card beside the logo card on the landing page.</small>
            </div>
            <div className="owner-site-grid">
              <label>Small label above title
                <input name="memberCardEyebrow" maxLength={60} defaultValue={site.memberCardEyebrow} placeholder="e.g. For members" />
              </label>
              <label>Card title
                <input name="memberCardTitle" maxLength={80} defaultValue={site.memberCardTitle} placeholder="e.g. Student portal" />
              </label>
              <label>Card description
                <textarea name="memberCardDescription" rows={2} maxLength={220} defaultValue={site.memberCardDescription} placeholder="Check your assigned seat, membership dates…" />
              </label>
              <label>Link label
                <input name="memberCardCta" maxLength={60} defaultValue={site.memberCardCta} placeholder="e.g. Open student login" />
              </label>
            </div>
          </div>
          <div className="owner-site-actions">
            <button className="portal-primary" disabled={!!busy}>{busy === 'banner' ? 'Saving…' : 'Save Top Banner & Cards'}</button>
            <button type="button" className="portal-secondary" disabled={!!busy} onClick={() => resetSection('banner')}>Reset default text</button>
          </div>
        </form>

        {(() => {
          const heroCard = site.photos?.find((item) => item.slot === 'hero-card');
          return (
            <form key={`hero-card-${heroCard?.src ?? 'default'}`} className="portal-form owner-site-list-box owner-hero-card-uploader" onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const file = values.get('photo');
              if (!file?.size) return;
              save('hero-card', async () => request('owner/public-library/photos/hero-card', {
                alt: String(values.get('alt') || 'Vision Space').trim(),
                photo: await encodePhoto(file, 1440),
              }), 'Hero card image updated.');
            }}>
              <div className="owner-site-list-top">
                <strong>Hero Card Image (VS Logo Card)</strong>
                <small className="portal-muted">Upload a JPG or PNG to update the hero square card on the landing page.</small>
              </div>
              <div className="owner-hero-card-preview-row">
                <div className={heroCard ? 'owner-hero-card-preview owner-hero-card-preview--square' : 'owner-hero-card-preview owner-hero-card-preview--logo'}>
                  <img src={heroCard ? heroCard.src : brandLogo} alt={heroCard ? heroCard.alt : 'Vision Space'} />
                </div>
                <div className="owner-hero-card-fields">
                  <label>Upload custom JPG or PNG
                    <input name="photo" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" required />
                  </label>
                  <label>Image description (alt text)
                    <input name="alt" maxLength={140} defaultValue={heroCard?.alt ?? 'Vision Space'} placeholder="Vision Space" />
                  </label>
                  <div className="owner-site-actions">
                    <button className="portal-primary" disabled={!!busy}>{busy === 'hero-card' ? 'Uploading…' : (heroCard ? 'Replace Image' : 'Upload Image')}</button>
                  </div>
                  {failure && <p className="portal-alert" role="alert" style={{ margin: 0 }}>{failure}</p>}
                  {notice && <p className="portal-message" role="status" style={{ margin: 0 }}>{notice}</p>}
                </div>
              </div>
            </form>
          );
        })()}
      </div>

      <form key={`about-${formKey}`} hidden={activePart !== 'about'} className="portal-form owner-site-part-panel" onSubmit={(event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        values.facilityItems = facilityItems;
        save('about', () => request('owner/public-library', values), 'About & Facilities saved.');
      }}>
        <div className="owner-site-part-head">
          <h3>About &amp; Facilities</h3>
          <p className="portal-muted">Introduction paragraph and the facility cards beside it.</p>
        </div>
        <div className="owner-site-grid">
          <label>Section heading
            <input name="aboutHeading" maxLength={140} defaultValue={site.aboutHeading} placeholder="e.g. Designed for consistent daily study." />
          </label>
          <label>About description
            <textarea name="about" rows={3} maxLength={650} defaultValue={site.about} placeholder="Explain what your reading hall offers" />
          </label>
        </div>
        <div className="owner-site-list-box">
          <div className="owner-site-list-top">
            <strong>Facilities ({facilityItems.length}/8)</strong>
            <small className="portal-muted">Delete all rows if you want to hide the facilities block.</small>
          </div>
          {facilityItems.map((item, index) => (
            <div className="owner-site-pair-row" key={index}>
              <span className="owner-site-row-badge">#{index + 1}</span>
              <input type="text" placeholder="Facility title (e.g. Quiet reading space)" maxLength={80} value={item.title}
                aria-label="Facility title" onChange={(event) => updateRow(facilityItems, setFacilityItems, index, 'title', event.target.value)} />
              <input type="text" placeholder="Short description (optional)" maxLength={180} value={item.description}
                aria-label="Facility description" onChange={(event) => updateRow(facilityItems, setFacilityItems, index, 'description', event.target.value)} />
              <button type="button" className="portal-secondary ui-danger portal-icon-button" title="Delete facility"
                aria-label="Delete facility" onClick={() => setFacilityItems(facilityItems.filter((_, i) => i !== index))}>
                <ActionIcon name="delete" />
              </button>
            </div>
          ))}
          {facilityItems.length < 8 && (
            <button type="button" className="portal-secondary" onClick={() =>
              setFacilityItems([...facilityItems, { title: '', description: '' }])}>
              <ActionIcon name="add" />Add facility
            </button>
          )}
        </div>
        <div className="owner-site-actions">
          <button className="portal-primary" disabled={!!busy}>{busy === 'about' ? 'Saving…' : 'Save About & Facilities'}</button>
          <button type="button" className="portal-secondary" disabled={!!busy} onClick={() => resetSection('about')}>Reset default text</button>
        </div>
      </form>

      <form key={`shifts-${formKey}`} hidden={activePart !== 'shifts'} className="portal-form owner-site-part-panel" onSubmit={(event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        save('shifts', () => request('owner/public-library', {
          publicShifts,
          publishFees: values.publishFees === 'true',
        }), 'Shifts & Fees saved.');
      }}>
        <div className="owner-site-part-head">
          <h3>Shifts &amp; Fees</h3>
          <p className="portal-muted">Add shifts, timings, and fees you want visitors to see on the landing page. Students can also write their own preferred time in the enquiry form.</p>
        </div>
        <div className="owner-site-list-box">
          <div className="owner-site-list-top">
            <strong>Website shift cards ({publicShifts.length}/12)</strong>
            <small className="portal-muted">Example: Morning · 6:00 AM – 12:00 PM · ₹800 / month</small>
          </div>
          {publicShifts.map((item, index) => (
            <div className="owner-site-shift-row" key={index}>
              <input type="text" placeholder="Shift name (e.g. Morning)" maxLength={60} value={item.name}
                aria-label="Shift name" onChange={(event) => updateRow(publicShifts, setPublicShifts, index, 'name', event.target.value)} />
              <input type="text" placeholder="Timing (e.g. 6:00 AM - 12:00 PM)" maxLength={60} value={item.hours}
                aria-label="Shift timing" onChange={(event) => updateRow(publicShifts, setPublicShifts, index, 'hours', event.target.value)} />
              <input type="text" placeholder="Fee (e.g. ₹800 / month)" maxLength={40} value={item.fee}
                aria-label="Shift fee" onChange={(event) => updateRow(publicShifts, setPublicShifts, index, 'fee', event.target.value)} />
              <button type="button" className="portal-secondary ui-danger portal-icon-button" title="Delete shift"
                aria-label="Delete shift" onClick={() => setPublicShifts(publicShifts.filter((_, i) => i !== index))}>
                <ActionIcon name="delete" />
              </button>
            </div>
          ))}
          {publicShifts.length < 12 && (
            <button type="button" className="portal-secondary" onClick={() =>
              setPublicShifts([...publicShifts, { name: '', hours: '', fee: '' }])}>
              <ActionIcon name="add" />Add shift
            </button>
          )}
        </div>
        <label>If no website shifts are added above
          <select name="publishFees" defaultValue={String(site.publishFees)}>
            <option value="false">Show "Write preferred timing" enquiry box only</option>
            <option value="true">Show branch admin shift defaults automatically</option>
          </select>
        </label>
        <div className="owner-site-actions">
          <button className="portal-primary" disabled={!!busy}>{busy === 'shifts' ? 'Saving…' : 'Save Shifts & Fees'}</button>
        </div>
      </form>

      <form key={`steps-${formKey}`} hidden={activePart !== 'steps'} className="portal-form owner-site-part-panel" onSubmit={(event) => {
        event.preventDefault();
        save('steps', () => request('owner/public-library', { steps }), 'How It Works steps saved.');
      }}>
        <div className="owner-site-part-head">
          <h3>How It Works</h3>
          <p className="portal-muted">Simple joining steps shown below shifts. Delete all steps if you want to hide this section.</p>
        </div>
        <div className="owner-site-list-box">
          {steps.map((item, index) => (
            <div className="owner-site-pair-row" key={index}>
              <span className="owner-site-row-badge">Step {String(index + 1).padStart(2, '0')}</span>
              <input type="text" placeholder={`Step ${index + 1} title`} maxLength={80} value={item.title}
                aria-label={`Step ${index + 1} title`} onChange={(event) => updateRow(steps, setSteps, index, 'title', event.target.value)} />
              <input type="text" placeholder="Step description" maxLength={220} value={item.description}
                aria-label={`Step ${index + 1} description`} onChange={(event) => updateRow(steps, setSteps, index, 'description', event.target.value)} />
              <button type="button" className="portal-secondary ui-danger portal-icon-button" title="Delete step"
                aria-label="Delete step" onClick={() => setSteps(steps.filter((_, i) => i !== index))}>
                <ActionIcon name="delete" />
              </button>
            </div>
          ))}
          {steps.length < 6 && (
            <button type="button" className="portal-secondary" onClick={() =>
              setSteps([...steps, { title: '', description: '' }])}>
              <ActionIcon name="add" />Add step
            </button>
          )}
        </div>
        <div className="owner-site-actions">
          <button className="portal-primary" disabled={!!busy}>{busy === 'steps' ? 'Saving…' : 'Save Steps'}</button>
          <button type="button" className="portal-secondary" disabled={!!busy} onClick={() => resetSection('steps')}>Reset default steps</button>
        </div>
      </form>

      <form key={`contact-${formKey}`} hidden={activePart !== 'contact'} className="portal-form owner-site-part-panel" onSubmit={(event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        save('contact', () => request('owner/public-library', values), 'Enquiry, Contact & Footer saved.');
      }}>
        <div className="owner-site-part-head">
          <h3>5. Enquiry, Contact &amp; Footer</h3>
          <p className="portal-muted">Bottom section of the landing page: enquiry form intro, contact buttons, fallback address, Google Maps embed, and footer tagline.</p>
        </div>
        <div className="owner-site-list-box">
          <div className="owner-site-list-top">
            <strong>Enquiry Form Heading</strong>
            <small className="portal-muted">Left card above the enquiry form fields.</small>
          </div>
          <div className="owner-site-grid">
            <label>Heading
              <input name="enquiryHeading" maxLength={120} defaultValue={site.enquiryHeading} placeholder="e.g. Reserve or ask about a seat." />
            </label>
            <label>Description
              <textarea name="enquirySubtitle" rows={2} maxLength={240} defaultValue={site.enquirySubtitle} placeholder="Share your preferred shift or write your own timing." />
            </label>
          </div>
        </div>
        <div className="owner-site-grid">
          <PhoneField label="Public call number" name="callPhone" defaultValue={site.callPhone} mobile={false} />
          <PhoneField label="Public WhatsApp number" name="whatsappPhone" defaultValue={site.whatsappPhone} />
          <label>Public address (fallback when branch has no address)
            <textarea name="address" rows={2} maxLength={250} defaultValue={site.address} placeholder="Full street / building address" />
          </label>
          <label>Google Maps embed URL
            <input name="mapEmbed" type="url" maxLength={1800} defaultValue={site.mapEmbed}
              placeholder="https://www.google.com/maps/embed?pb=…" />
            <small>Google Maps → Share → Embed a map → copy only the URL inside src="...".</small>
          </label>
        </div>
        <label>Footer description
          <textarea name="footerTagline" rows={2} maxLength={180} defaultValue={site.footerTagline} placeholder="Short line shown under logo in website footer" />
        </label>
        <div className="owner-site-actions">
          <button className="portal-primary" disabled={!!busy}>{busy === 'contact' ? 'Saving…' : 'Save Enquiry, Contact & Footer'}</button>
        </div>
      </form>
    </>}
  </section>;
}

const receivedAt = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});

function initialsOf(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatMobile(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return phone ? `+91 ${phone}` : '—';
}

function buildWhatsappReply(item) {
  const prefs = [item.branch && `Branch: ${item.branch}`, item.shift && `Shift: ${item.shift}`].filter(Boolean);
  return [
    `Hi ${item.name || 'there'},`,
    'Thank you for your enquiry with Vision Space Reading Hall.',
    ...(prefs.length ? [prefs.join(' · ')] : []),
    'How can we help you book your study seat?',
  ].join('\n');
}

function WhatsappGlyph() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.45L3 20.5l1.6-4.7A8.5 8.5 0 1 1 20.5 11.5zm-4.4 2.4c-.2-.1-1.3-.65-1.5-.7-.2-.1-.35-.1-.5.1-.15.2-.6.7-.7.85-.15.15-.25.15-.45.05a6.9 6.9 0 0 1-2.05-1.25 7.6 7.6 0 0 1-1.4-1.75c-.15-.25 0-.35.1-.5.1-.1.25-.25.35-.4.1-.1.15-.2.2-.35.05-.15 0-.25-.05-.35-.05-.1-.5-1.2-.7-1.65-.2-.4-.35-.35-.5-.35h-.4c-.15 0-.4.05-.6.25-.2.25-.8.8-.8 1.9s.8 2.2.95 2.35c.1.15 1.6 2.45 3.9 3.4.55.25.95.35 1.3.45.55.2 1.05.15 1.45.1.45-.05 1.3-.55 1.5-1.05.2-.5.2-.95.1-1.05-.05-.1-.2-.15-.4-.25z" />
  </svg>;
}

export function EnquiryInbox({ request, branch }) {
  const [data, setData] = useState({ rows: [], next: null });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [enquiryToDelete, setEnquiryToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const deleteDialog = useRef(null);
  const endpoint = 'owner/enquiries' + (branch ? '?' + new URLSearchParams({ branch }) : '');

  useEffect(() => {
    const dialog = deleteDialog.current;
    if (!dialog) return;
    if (enquiryToDelete && !dialog.open) dialog.showModal();
    if (!enquiryToDelete && dialog.open) dialog.close();
  }, [enquiryToDelete]);

  useEffect(() => {
    let active = true;
    request(endpoint).then((result) => { if (active) setData(result); })
      .catch((error) => { if (active) setFailure(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [endpoint, request]);

  async function load(before) {
    setLoading(true);
    setFailure('');
    try {
      const page = await request(endpoint + (before ? (branch ? '&' : '?') + 'before=' + encodeURIComponent(before) : ''));
      setData((current) => ({ rows: before ? [...current.rows, ...page.rows] : page.rows, next: page.next }));
    } catch (error) {
      setFailure(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function toggle(enquiry) {
    setBusy(enquiry._id);
    setFailure('');
    try {
      const { enquiry: updated } = await request('owner/enquiries/' + enquiry._id + '/status', {
        status: enquiry.status === 'new' ? 'contacted' : 'new',
      });
      setData((current) => ({ ...current, rows: current.rows.map((row) => row._id === updated._id ? updated : row) }));
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy('');
    }
  }

  async function confirmDelete(event) {
    event.preventDefault();
    if (!enquiryToDelete) return;
    const id = enquiryToDelete._id;
    setBusy(id);
    setDeleteError('');
    try {
      await request('owner/enquiries/' + id + '/delete', {});
      setData((current) => ({ ...current, rows: current.rows.filter((row) => row._id !== id) }));
      setEnquiryToDelete(null);
    } catch (error) {
      setDeleteError(error.message);
    } finally {
      setBusy('');
    }
  }

  const visibleRows = statusFilter === 'all' ? data.rows : data.rows.filter((item) => item.status === statusFilter);
  const newCount = data.rows.filter((item) => item.status === 'new').length;

  return <section className="owner-enquiries" aria-labelledby="owner-enquiry-title">
    <header className="workspace-heading enq-header">
      <div>
        <h1 id="owner-enquiry-title">Website enquiries</h1>
        <p>{branch ? `Filtered for ${branch}` : 'Enquiries submitted on the public reading hall page'} · {newCount} new</p>
      </div>
      <div className="finance-actions">
        <div className="enq-filter-pills" role="group" aria-label="Filter enquiries">
          {[['all', 'All'], ['new', 'New'], ['contacted', 'Contacted']].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={statusFilter === id} onClick={() => setStatusFilter(id)}>{label}</button>
          ))}
        </div>
        <button className="portal-secondary" disabled={loading || !!busy} onClick={() => load()}>Refresh</button>
      </div>
    </header>

    {failure && <p className="portal-alert" role="alert">{failure}</p>}
    {loading && <p className="portal-card portal-muted" role="status">Loading enquiries…</p>}
    {!loading && !failure && !visibleRows.length && (
      <p className="portal-card portal-muted">{data.rows.length ? 'No enquiries match this filter.' : 'No enquiries yet.'}</p>
    )}

    {!!visibleRows.length && (
      <div className="enq-table-card">
        <div className="portal-table-scroll">
          <table className="enq-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Message</th>
                <th scope="col">Contact</th>
                <th scope="col">Branch Admin &amp; Shift</th>
                <th scope="col">Status</th>
                <th scope="col" className="enq-col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((item) => {
                const isNew = item.status === 'new';
                return <tr key={item._id} className={isNew ? 'is-new' : ''}>
                  <td data-label="Name">
                    <div className="enq-person">
                      <span className={`enq-avatar ${isNew ? 'enq-avatar--new' : 'enq-avatar--contacted'}`} aria-hidden="true">
                        {initialsOf(item.name)}
                      </span>
                      <div>
                        <strong>{item.name}</strong>
                        <small>{receivedAt.format(new Date(item.createdAt))}</small>
                      </div>
                    </div>
                  </td>
                  <td data-label="Message" className="enq-cell-message">
                    {item.message || <span className="portal-muted">—</span>}
                  </td>
                  <td data-label="Contact">
                    <div className="enq-contact">
                      {item.phone && <a href={'tel:+91' + item.phone}>{formatMobile(item.phone)}</a>}
                      {item.email && <a className="enq-contact-email" href={'mailto:' + item.email}>{item.email}</a>}
                    </div>
                  </td>
                  <td data-label="Branch Admin & Shift">
                    <div className="enq-branch">
                      <span className="enq-chip">{item.branch || 'Any branch admin'}</span>
                      <small>{item.shift || 'Any shift'}</small>
                    </div>
                  </td>
                  <td data-label="Status">
                    <span className={`portal-student-status portal-student-status--${isNew ? 'pending' : 'approved'}`}>
                      {isNew ? 'New' : 'Contacted'}
                    </span>
                  </td>
                  <td data-label="Actions" className="enq-col-actions">
                    <div className="enq-row-actions">
                      <button type="button" className={isNew ? 'portal-primary' : 'portal-secondary'}
                        disabled={!!busy || loading} onClick={() => toggle(item)}>
                        {busy === item._id ? 'Saving…' : isNew ? 'Mark contacted' : 'Mark new'}
                      </button>
                      {item.phone && (
                        <a className="enq-whatsapp-btn" target="_blank" rel="noopener noreferrer"
                          href={whatsappLink(buildWhatsappReply(item), item.phone)}>
                          <WhatsappGlyph />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <button type="button" className="portal-secondary portal-icon-button ui-danger"
                        title={`Delete enquiry from ${item.name}`}
                        aria-label={`Delete enquiry from ${item.name}`}
                        disabled={!!busy || loading}
                        onClick={() => { setDeleteError(''); setEnquiryToDelete(item); }}>
                        <ActionIcon name="delete" />
                      </button>
                    </div>
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      </div>
    )}

    {data.next && <button className="portal-secondary enq-load-more" disabled={loading || !!busy} onClick={() => load(data.next)}>Load older enquiries</button>}

    <dialog ref={deleteDialog} className="portal-card student-action-dialog"
      aria-labelledby="delete-enquiry-title"
      onClose={() => { setEnquiryToDelete(null); setDeleteError(''); }}
      onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <header className="dialog-heading">
        <h2 id="delete-enquiry-title">Delete enquiry</h2>
        <DialogClose label="Close delete enquiry dialog" disabled={!!busy} onClick={() => deleteDialog.current.close()} />
      </header>
      {enquiryToDelete && (
        <p>
          Permanently delete the enquiry from <strong>{enquiryToDelete.name}</strong>
          {enquiryToDelete.phone ? ` (${formatMobile(enquiryToDelete.phone)})` : ''}? This cannot be undone.
        </p>
      )}
      {deleteError && <p className="portal-alert" role="alert">{deleteError}</p>}
      <form className="student-profile-footer" onSubmit={confirmDelete}>
        <button type="button" className="portal-secondary" disabled={!!busy}
          onClick={() => deleteDialog.current.close()}>Cancel</button>
        <button className="portal-primary ui-danger" disabled={!!busy}>
          <ActionIcon name="delete" />{busy ? 'Deleting…' : 'Delete enquiry'}
        </button>
      </form>
    </dialog>
  </section>;
}
