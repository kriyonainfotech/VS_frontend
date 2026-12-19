import { useState } from 'react';

const receipts = {
  en: {
    locale: 'en-IN', title: 'Vision Space payment receipt', student: 'Student', number: 'Receipt number',
    date: 'Date', amount: 'Amount received', method: 'Payment method', methods: { Cash: 'Cash', Other: 'Other' },
  },
  hi: {
    locale: 'hi-IN', title: 'Vision Space भुगतान रसीद', student: 'विद्यार्थी', number: 'रसीद संख्या',
    date: 'तारीख', amount: 'प्राप्त राशि', method: 'भुगतान का तरीका', methods: { Cash: 'नकद', Other: 'अन्य' },
  },
  gu: {
    locale: 'gu-IN', title: 'Vision Space ચુકવણીની રસીદ', student: 'વિદ્યાર્થી', number: 'રસીદ નંબર',
    date: 'તારીખ', amount: 'મળેલી રકમ', method: 'ચુકવણીની રીત', methods: { Cash: 'રોકડ', Other: 'અન્ય' },
  },
};

export function whatsappLink(message, phone = '') {
  const mobile = phone.replace(/[\s()+-]/g, '').replace(/^91(?=\d{10}$)/, '');
  return 'https://wa.me/' + (/^\d{10}$/.test(mobile) ? '91' + mobile : '') + '?text=' + encodeURIComponent(message);
}

export function receiptMessage(receipt, studentName, language) {
  const copy = receipts[language];
  const date = new Intl.DateTimeFormat(copy.locale, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(receipt.date + 'T00:00:00Z'));
  const amount = new Intl.NumberFormat(copy.locale, { style: 'currency', currency: 'INR' })
    .format(receipt.amountPaise / 100);
  return [copy.title, `${copy.student}: ${studentName}`, `${copy.number}: ${receipt._id}`, `${copy.date}: ${date}`,
    `${copy.amount}: ${amount}`, `${copy.method}: ${copy.methods[receipt.method] ?? receipt.method}`].join('\n');
}

export function ReceiptShare({ receipt, studentName, phone }) {
  const [language, setLanguage] = useState('en');
  return <div className="whatsapp-actions">
    <label>Receipt language<select value={language} onChange={(event) => setLanguage(event.target.value)}>
      <option value="en">English</option><option value="hi">हिन्दी</option><option value="gu">ગુજરાતી</option>
    </select></label>
    <a className="portal-secondary" target="_blank" rel="noopener noreferrer"
      href={whatsappLink(receiptMessage(receipt, studentName, language), phone)}>Share receipt on WhatsApp</a>
  </div>;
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
