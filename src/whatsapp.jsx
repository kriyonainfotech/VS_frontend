import { useEffect, useId, useRef, useState } from 'react';
import { DialogClose } from './dialog-close.jsx';
import { createReceiptPdf } from './receipt-pdf.js';
import { shiftDisplayName } from './shift-colors.js';

const receipts = {
  en: {
    locale: 'en-IN', title: 'Payment receipt', student: 'Student', number: 'Receipt number',
    studentInfo: 'Student information', membership: 'Membership details', payment: 'Payment details',
    phone: 'Mobile number', branch: 'Branch Admin', seat: 'Seat', shift: 'Shift', period: 'Membership period',
    fee: 'Membership fee', due: 'Balance due', reference: 'UPI reference',
    date: 'Date', amount: 'Amount received', method: 'Payment method', methods: { Cash: 'Cash', Other: 'Other' },
  },
  hi: {
    locale: 'hi-IN', title: 'भुगतान रसीद', student: 'विद्यार्थी', number: 'रसीद संख्या',
    studentInfo: 'विद्यार्थी की जानकारी', membership: 'सदस्यता की जानकारी', payment: 'भुगतान की जानकारी',
    phone: 'मोबाइल नंबर', branch: 'शाखा', seat: 'सीट', shift: 'शिफ्ट', period: 'सदस्यता अवधि',
    fee: 'सदस्यता शुल्क', due: 'बकाया राशि', reference: 'UPI संदर्भ',
    date: 'तारीख', amount: 'प्राप्त राशि', method: 'भुगतान का तरीका', methods: { Cash: 'नकद', Other: 'अन्य' },
  },
  gu: {
    locale: 'gu-IN', title: 'ચુકવણીની રસીદ', student: 'વિદ્યાર્થી', number: 'રસીદ નંબર',
    studentInfo: 'વિદ્યાર્થીની માહિતી', membership: 'સભ્યપદની વિગતો', payment: 'ચુકવણીની વિગતો',
    phone: 'મોબાઇલ નંબર', branch: 'શાખા', seat: 'બેઠક', shift: 'પાળી', period: 'સભ્યપદની અવધિ',
    fee: 'સભ્યપદ ફી', due: 'બાકી રકમ', reference: 'UPI સંદર્ભ',
    date: 'તારીખ', amount: 'મળેલી રકમ', method: 'ચુકવણીની રીત', methods: { Cash: 'રોકડ', Other: 'અન્ય' },
  },
};

export function whatsappMobile(phone) {
  if (typeof phone !== 'string' && typeof phone !== 'number') return '';
  const mobile = String(phone).replace(/[\s()+-]/g, '').replace(/^91(?=\d{10}$)/, '');
  return /^\d{10}$/.test(mobile) ? mobile : '';
}

export function whatsappLink(message, phone) {
  const mobile = whatsappMobile(phone);
  return 'https://wa.me/' + (mobile ? '91' + mobile : '') + '?text=' + encodeURIComponent(message);
}

function receiptFormatting(language) {
  const copy = receipts[language];
  const date = new Intl.DateTimeFormat(copy.locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const money = new Intl.NumberFormat(copy.locale, { style: 'currency', currency: 'INR' });
  return { copy, date: (value) => date.format(new Date(value + 'T00:00:00Z')),
    amount: (value) => money.format(value / 100), method: (value) => copy.methods[value] ?? value };
}

function receiptMessage(receipt, studentName, language) {
  const { copy, date, amount, method } = receiptFormatting(language);
  return [`Vision Space · ${copy.title}`, `${copy.student}: ${studentName}`, `${copy.number}: ${receipt._id}`, `${copy.date}: ${date(receipt.date)}`,
    `${copy.amount}: ${amount(receipt.amountPaise)}`, `${copy.method}: ${method(receipt.method)}`].join('\n');
}

function receiptSections(receipt, studentName, studentPhone, assignment, balancePaise, language) {
  const { copy, date, amount, method } = receiptFormatting(language);
  const term = receipt.membership ?? (assignment?.validFrom <= receipt.date && receipt.date <= assignment?.validUntil ? assignment : null);
  const currentTerm = term && term.validFrom === assignment?.validFrom && term.validUntil === assignment?.validUntil;
  const branch = receipt.branch || (currentTerm ? assignment.branch : '');
  return [
    { heading: copy.studentInfo, rows: [[copy.student, studentName], ...(studentPhone ? [[copy.phone, studentPhone]] : [])] },
    { heading: copy.membership, rows: [
      ...(term ? [[copy.period, date(term.validFrom) + ' – ' + date(term.validUntil)]] : []),
      ...(branch ? [[copy.branch, branch]] : []),
      ...(currentTerm && assignment.seat ? [[copy.seat, assignment.seat]] : []),
      ...(currentTerm && assignment.shift ? [[copy.shift, assignment.shift]] : []),
      ...(currentTerm && assignment.feePaise != null ? [[copy.fee, amount(assignment.feePaise)]] : []),
      ...(currentTerm && balancePaise != null ? [[copy.due, amount(balancePaise)]] : []),
    ] },
    { heading: copy.payment, rows: [
      [copy.number, receipt._id], [copy.date, date(receipt.date)], [copy.amount, amount(receipt.amountPaise)],
      [copy.method, method(receipt.method)], ...(receipt.upiReference ? [[copy.reference, receipt.upiReference]] : []),
    ] },
  ];
}

function dmyDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function receiptMeta(receipt, studentName, studentPhone, assignment, balancePaise, { studentMeta, branchDetails, totalFeePaise, paidTotalPaise } = {}) {
  const term = receipt.membership ?? (assignment?.validFrom <= receipt.date && receipt.date <= assignment?.validUntil ? assignment : null);
  const currentTerm = term && term.validFrom === assignment?.validFrom && term.validUntil === assignment?.validUntil;
  const branchName = branchDetails?.name || receipt.branch || (currentTerm ? assignment.branch : '');
  const seatType = assignment?.type === 'floating' ? 'Floating' : 'Fixed';
  const descParts = [];
  if (currentTerm && assignment?.seat) descParts.push(seatType, assignment.seat);
  if (currentTerm && assignment?.shift) descParts.push(shiftDisplayName(assignment.shift));
  const totalAmountPaise = currentTerm && (totalFeePaise ?? assignment?.feePaise) != null
    ? (totalFeePaise ?? assignment.feePaise) : receipt.amountPaise;
  const amountPaidPaise = currentTerm && paidTotalPaise != null ? paidTotalPaise : receipt.amountPaise;
  const balanceDuePaise = currentTerm && balancePaise != null
    ? balancePaise : Math.max(0, totalAmountPaise - amountPaidPaise);
  const rawId = String(studentMeta?._id || '');
  const memberId = rawId ? `VS-${rawId.slice(-6).toUpperCase()}` : 'N/A';

  return {
    branchName,
    branchAddress: branchDetails?.address || branchName,
    branchPhone: branchDetails?.phone || '',
    generatedAt: receipt.date || new Date(),
    studentName: studentName || 'N/A',
    memberId,
    studentPhone: whatsappMobile(studentMeta?.phone) || whatsappMobile(studentPhone) || 'N/A',
    studentAddress: studentMeta?.address || 'N/A',
    studentEmail: studentMeta?.email || 'N/A',
    registrationDate: studentMeta?.createdAt || null,
    description: descParts.length ? descParts.join(', ') : 'Library Membership',
    durationText: term?.validFrom && term?.validUntil ? `${dmyDate(term.validFrom)} to ${dmyDate(term.validUntil)}` : '—',
    paymentMode: receipt.accountName || receipt.method || '—',
    totalAmountPaise,
    amountPaidPaise,
    balanceDuePaise,
    receiptNumber: receipt._id,
    upiReference: receipt.upiReference || '',
  };
}

export function ReceiptShare({ receipt, studentName, studentPhone, phone, assignment, balancePaise,
  studentMeta, branchDetails, totalFeePaise, paidTotalPaise,
  buttonLabel = 'Share receipt on WhatsApp', inline = false }) {
  const [language, setLanguage] = useState('en');
  const [preview, setPreview] = useState(null);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useRef(null);
  const title = useId();

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function openReceipt() {
    setBusy(true);
    setFailure('');
    try {
      const meta = receiptMeta(receipt, studentName, studentPhone, assignment, balancePaise, {
        studentMeta, branchDetails, totalFeePaise, paidTotalPaise,
      });
      const pdf = await createReceiptPdf(receipts[language].title,
        receiptSections(receipt, studentName, studentPhone, assignment, balancePaise, language), meta);
      const name = studentName?.trim().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60) || 'student';
      const file = new File([pdf], `${name}-receipt-${receipt.date}-${String(receipt._id).slice(-8)}.pdf`, { type: 'application/pdf' });
      setPreview({ file, url: URL.createObjectURL(file), message: receiptMessage(receipt, studentName, language) });
      dialog.current.showModal();
    } catch {
      setFailure('Could not generate the receipt PDF. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function sharePdf() {
    try {
      await navigator.share({ files: [preview.file], title: receipts[language].title, text: preview.message });
    } catch (error) {
      if (error.name !== 'AbortError') setFailure('Download the PDF and attach it in WhatsApp.');
    }
  }

  const canSharePdf = Boolean(preview && navigator.canShare?.({ files: [preview.file] }));
  const shareButton = (
    <button className="receipt-share-whatsapp" type="button" disabled={busy} onClick={openReceipt}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      </svg>
      <span>{busy ? 'Preparing PDF…' : buttonLabel}</span>
    </button>
  );
  const languageSelect = (
    <label className="receipt-share-field receipt-share-language">
      <span>Language</span>
      <select value={language} onChange={(event) => setLanguage(event.target.value)}>
        <option value="en">English</option><option value="hi">हिन्दी</option><option value="gu">ગુજરાતી</option>
      </select>
    </label>
  );
  return <>
    {inline ? <>
      {languageSelect}
      {shareButton}
    </> : <div className="whatsapp-actions">
      {languageSelect}
      {shareButton}
    </div>}
    {failure && !preview && <p className="portal-alert receipt-share-error" role="alert">{failure}</p>}
    <dialog ref={dialog} className="portal-card student-action-dialog receipt-preview-dialog" aria-labelledby={title}
      onClose={() => { setPreview(null); setFailure(''); }}>
      {preview && <>
        <header className="dialog-heading">
          <h2 id={title}>Receipt PDF</h2>
          <DialogClose onClick={() => dialog.current.close()} />
        </header>
        <iframe className="receipt-preview-pdf" title="Payment receipt PDF preview" src={preview.url} />
        {failure && <p className="portal-alert" role="alert">{failure}</p>}
        <div className="whatsapp-actions">
          {canSharePdf && <button className="portal-primary" type="button" onClick={sharePdf}>Share PDF</button>}
          <a className="portal-secondary" href={preview.url} target="_blank" rel="noopener">Open PDF</a>
          <a className="portal-secondary" href={preview.url} download={preview.file.name}>Download PDF</a>
          <a className="portal-secondary" target="_blank" rel="noopener noreferrer"
            href={whatsappLink(preview.message, phone)}>Open WhatsApp</a>
        </div>
        {!canSharePdf && <p className="portal-muted">Download the receipt, then attach the PDF in WhatsApp.</p>}
      </>}
    </dialog>
  </>;
}

export function ManualReminder({ settings, student, today, amountLabel, formatDate }) {
  const { assignment, membershipPayment, name, phone } = student;
  const balance = membershipPayment?.balancePaise ?? 0;
  if (!settings || !phone || !assignment?.validUntil || ['reserved', 'vacated'].includes(assignment.state)) return null;
  const expires = assignment.validUntil >= today;
  if (!expires && !balance) return null;
  const variables = { name, date: formatDate(assignment.validUntil), balance: amountLabel(balance) };
  const link = (template) => whatsappLink(template.replace(/\{(name|date|balance)\}/g, (_, key) => variables[key]), phone);

  return <details className="manual-whatsapp-reminder">
    <summary className="portal-secondary">Remind</summary>
    <div className="whatsapp-actions">
      {expires && <a className="portal-secondary" href={link(settings.manualExpiry)} target="_blank" rel="noopener noreferrer">
        Expiry reminder
      </a>}
      {balance > 0 && <a className="portal-secondary" href={link(settings.manualFee)} target="_blank" rel="noopener noreferrer">
        Fee reminder
      </a>}
    </div>
  </details>;
}

export function WhatsAppSettings({ settings, working, onSave }) {
  return <section className="portal-card" aria-labelledby="whatsapp-settings-title">
    <h2 id="whatsapp-settings-title">WhatsApp reminders</h2>
    <p className="portal-muted">Cloud API {settings.providerConfigured ? 'configured' : 'setup required for automatic reminders'}.
      Automatic messages go to students who enable them in their account.</p>
    <form className="portal-form whatsapp-settings-form" onSubmit={onSave}>
      <div className="whatsapp-settings-grid">
        <fieldset className="portal-form">
          <legend>Expiry reminder</legend>
          <label>Automatic sending<select name="expiryEnabled" defaultValue={String(settings.expiryEnabled)}>
            <option value="false">Off</option><option value="true">On</option>
          </select></label>
          <label>Days before expiry<input name="expiryDays" type="number" min="1" max="30" defaultValue={settings.expiryDays} required /></label>
          <label>Approved Meta template name<input name="expiryTemplate" pattern="[a-z0-9_]+" maxLength={128}
            defaultValue={settings.expiryTemplate} />
            <small>Body variables in order: student name, expiry date.</small>
          </label>
          <label>Manual message<textarea name="manualExpiry" defaultValue={settings.manualExpiry} maxLength={500} required /></label>
        </fieldset>
        <fieldset className="portal-form">
          <legend>Pending-fee reminder</legend>
          <label>Automatic sending<select name="feeEnabled" defaultValue={String(settings.feeEnabled)}>
            <option value="false">Off</option><option value="true">On</option>
          </select></label>
          <label>Days before expiry<input name="feeDays" type="number" min="0" max="30" defaultValue={settings.feeDays} required />
            <small>Use 0 to start on the expiry date. Unsent reminders are eligible for 7 days after expiry.</small>
          </label>
          <label>Approved Meta template name<input name="feeTemplate" pattern="[a-z0-9_]+" maxLength={128}
            defaultValue={settings.feeTemplate} />
            <small>Body variables in order: student name, balance, expiry date.</small>
          </label>
          <label>Manual message<textarea name="manualFee" defaultValue={settings.manualFee} maxLength={500} required /></label>
        </fieldset>
        <fieldset className="portal-form">
          <legend>Automatic delivery</legend>
          <label>Send hour (IST)<input name="hour" type="number" min="0" max="23" defaultValue={settings.hour} required /></label>
          <label>Approved template language<select name="language" defaultValue={settings.language}>
            <option value="en_US">English (US)</option><option value="en_GB">English (UK)</option><option value="en">English</option>
            <option value="hi">Hindi</option><option value="gu">Gujarati</option>
          </select></label>
          <small>Manual messages accept {'{name}'}, {'{date}'} and {'{balance}'}.</small>
        </fieldset>
      </div>
      <button className="portal-primary" disabled={working}>Save WhatsApp settings</button>
    </form>
  </section>;
}
