import { ReceiptShare } from './whatsapp.jsx';
import { useEffect, useRef, useState } from 'react';
import { DialogClose } from './dialog-close.jsx';
import { MembershipDatePicker } from './membership-date-picker';

const statusLabels = {
  pending: 'Awaiting payment',
  review: 'Awaiting verification',
  paid: 'Paid',
  cancelled: 'Cancelled',
  declined: 'Declined',
};

function RequestHeading({ item, amountLabel, formatDate }) {
  const { booking } = item;
  return <>
    <div className="payment-request-heading">
      <strong>{amountLabel(item.amountPaise)}</strong>
      <span className="portal-status" data-active={item.status === 'paid'}>{statusLabels[item.status]}</span>
    </div>
    {booking && <p className="portal-muted">
      {booking.branch}{booking.floor && ` · ${booking.floor}`} · Seat {booking.seat} · {booking.shift}
      {booking.validFrom && booking.validUntil && <> · {formatDate(booking.validFrom)} to {formatDate(booking.validUntil)}</>}
    </p>}
  </>;
}

export function StudentPaymentRequests({ requests, amountLabel, formatDate, QrLink, onReference, busy }) {
  if (!requests.length) return null;
  return <section className="payment-requests" aria-label="Payment requests">
    <h3>Payment requests</h3>
    {requests.map((item) => <article className="payment-request-card" key={item._id}>
      <RequestHeading item={item} amountLabel={amountLabel} formatDate={formatDate} />
      {item.status === 'pending' && <>
        <p className="portal-muted">Pay this amount using UPI, then enter the payment reference shown in your UPI app.</p>
        <QrLink url={item.upiUrl} label="UPI payment QR" payment />
        <form className="portal-form" onSubmit={(event) => {
          event.preventDefault();
          onReference(item._id, new FormData(event.currentTarget).get('reference'));
        }}>
          <label>UPI reference number<input name="reference" inputMode="numeric" pattern="[0-9]{12}"
            minLength={12} maxLength={12} autoComplete="off" required /></label>
          <button className="portal-primary" disabled={busy}>Submit for verification</button>
        </form>
      </>}
      {item.upiReference && <p className="portal-muted">UPI reference {item.upiReference}</p>}
    </article>)}
  </section>;
}

function ReceivedPaymentFields({ today, initialDate = today, amount, fixedAmount = false, recorded = false, method = 'Cash' }) {
  const [date, setDate] = useState(initialDate);
  return <>
    <label>Received amount (₹)<input name="amount" type="number" inputMode="decimal" defaultValue={amount}
      min="0.01" max="9999999.99" step="0.01" readOnly={fixedAmount} required /></label>
    {recorded && !initialDate ? <label>Received date<input value="Unavailable" readOnly /></label> :
      <MembershipDatePicker label="Received date" name="date" value={date} today={today}
        max={today} onChange={setDate} allowClear={false} />}
    <label>Method{recorded ? <input value={method} readOnly /> :
      <select name="method" required><option>Cash</option><option>UPI</option><option>Other</option></select>}</label>
  </>;
}

function membershipReceipts(assignment, receipts) {
  if (!assignment?.validFrom || !assignment.validUntil) return [];
  const { validFrom, validUntil } = assignment;
  return receipts.filter(({ date, amountPaise, membership }) => date && amountPaise > 0 &&
    (membership
      ? membership.validFrom === validFrom && membership.validUntil === validUntil
      : date >= validFrom && date <= validUntil))
    .sort((first, second) => first.date.localeCompare(second.date));
}

function paidDateFromReceipts(receipts, feePaise) {
  if (!feePaise) return null;
  let received = 0;
  for (const { amountPaise, date } of receipts) {
    received += amountPaise;
    if (received >= feePaise) return date;
  }
  return null;
}

export function OwnerPaymentRequests({ studentId, studentName, request, today, amountLabel, formatDate, recordReceipt, updateStudent,
  membershipPayment, membershipPaid, assignment, studentPhone, QrLink }) {
  const [data, setData] = useState(null);
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [panel, setPanel] = useState('');
  const [previewId, setPreviewId] = useState(null);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const statusButton = useRef(null);
  const studentEndpoint = 'owner/students/' + studentId;
  const endpoint = studentEndpoint + '/payment-requests';
  const requests = data?.requests ?? [];
  const pendingQr = requests.find(({ status }) => status === 'pending');
  const requestsInReview = requests.filter(({ status }) => status === 'review');
  const review = requests.find(({ _id, status }) => _id === panel && status === 'review');
  const preview = requests.find(({ _id, upiUrl }) => _id === previewId && upiUrl);
  const payee = preview ? new URL(preview.upiUrl).searchParams.get('pa') : '';
  const mobile = (data?.phone || studentPhone || '').replace(/[\s()+-]/g, '').replace(/^91(?=\d{10}$)/, '');
  const whatsappNumber = /^\d{10}$/.test(mobile) ? '91' + mobile : '';
  const studentUrl = data?.studentUrl;
  const shareableUrl = studentUrl && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(studentUrl).hostname);
  const shareText = preview && `Your Vision Space library fee payment request is for ${amountLabel(preview.amountPaise)}.${
    shareableUrl ? ` Open Payments to view your QR: ${studentUrl}` : ' Please use the payment QR shared with this message.'}`;
  const balancePaise = membershipPayment?.balancePaise;
  const canGenerateQr = !pendingQr && requestsInReview.length === 0 && balancePaise !== 0;
  const receipts = membershipReceipts(assignment, data?.receipts ?? []);
  const recordedReceipt = receipts.at(-1);
  const shareableReceipts = (data?.receipts ?? []).filter(({ date, amountPaise }) => date && amountPaise > 0);
  const [selectedReceiptId, setSelectedReceiptId] = useState('');
  const shareReceipt = shareableReceipts.find(({ _id }) => _id === selectedReceiptId) ?? shareableReceipts[0];
  const paidOn = membershipPaid ? membershipPayment?.paidOn ??
    paidDateFromReceipts(receipts, membershipPayment?.feePaise) : null;
  const defaultAmount = balancePaise > 0 ? (balancePaise / 100).toFixed(2) : undefined;
  const disabled = busy || loading;

  useEffect(() => {
    let active = true;
    request(endpoint)
      .then((result) => { if (active) setData(result); })
      .catch((error) => { if (active) setFailure(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [endpoint, request]);

  async function save(path, values, success) {
    setBusy(true);
    setFailure('');
    setMessage('');
    try {
      const { paymentRequest, receipt, previousReceipt, student } = await request(path, values);
      if (values.receiptId && (receipt?._id !== values.receiptId || receipt.date !== values.date)) {
        throw new Error('The server did not save the new date. Restart the backend, then reopen the student payment and try again.');
      }
      if (receipt) recordReceipt(receipt, previousReceipt);
      if (student) updateStudent(student);
      setData((current) => ({
        ...current,
        requests: paymentRequest
          ? [paymentRequest, ...(current?.requests ?? []).filter(({ _id }) => _id !== paymentRequest._id && _id !== values.replaceId)]
          : current?.requests ?? [],
        receipts: receipt
          ? [receipt, ...(current?.receipts ?? []).filter(({ _id }) => _id !== receipt._id)]
          : current?.receipts ?? [],
      }));
      if (path !== endpoint) setPanel('');
      setMessage(success);
      return { paymentRequest, student };
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  function toggle(next) {
    setFailure('');
    setPanel((current) => current === next ? '' : next);
  }

  function openQr(requestId = null) {
    setFailure('');
    setMessage('');
    setPanel('qr');
    setPreviewId(requestId);
  }

  const statusDialog = useRef(null);
  const qrDialog = useRef(null);
  const statusConfirmationOpen = panel === 'paid' || panel === 'pending';
  const qrOpen = panel === 'qr';

  useEffect(() => {
    const dialog = statusDialog.current;
    if (statusConfirmationOpen && !dialog.open) dialog.showModal();
    if (!statusConfirmationOpen && dialog.open) dialog.close();
  }, [statusConfirmationOpen]);

  useEffect(() => {
    const dialog = qrDialog.current;
    if (qrOpen && !dialog.open) dialog.showModal();
    if (!qrOpen && dialog.open) dialog.close();
  }, [qrOpen]);

  function closeStatusConfirmation() {
    setFailure('');
    setPanel('');
  }

  const confirmingExistingPayment = membershipPayment?.verificationPending && membershipPayment.covered;

  function openStatusConfirmation(next) {
    setStatusMenuOpen(false);
    statusButton.current.focus();
    if (membershipPaid === (next === 'paid')) return;
    setFailure('');
    setMessage('');
    setPanel(next);
  }

  return (
    <section className="owner-payment-panel" aria-label="Membership payment">
        <div className="portal-table-scroll owner-payment-summary" tabIndex={0} role="region" aria-label="Membership fee summary">
          <table className="owner-payment-table">
            <thead><tr><th scope="col">Membership fee</th><th scope="col">Received</th>
              <th scope="col">Balance due</th><th scope="col">Paid date</th><th scope="col">Status</th></tr></thead>
            <tbody><tr>
              <td>{membershipPayment?.feePaise == null ? 'Not set' : amountLabel(membershipPayment.feePaise)}</td>
              <td>{membershipPayment ? amountLabel(membershipPayment.receivedPaise) : '—'}</td>
              <td>{balancePaise == null ? '—' : amountLabel(balancePaise)}</td>
              <td>{paidOn ? formatDate(paidOn) : '—'}</td>
              <td><div className="owner-payment-status-actions"><div className="owner-payment-status-picker"
                onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setStatusMenuOpen(false); }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && statusMenuOpen) {
                    event.preventDefault();
                    setStatusMenuOpen(false);
                    statusButton.current.focus();
                  }
                }}>
                <button className={`portal-student-status portal-student-status--${membershipPaid ? 'approved' : 'pending'}`}
                  type="button" ref={statusButton} disabled={disabled} aria-expanded={statusMenuOpen}
                  aria-controls={statusMenuOpen ? 'membership-payment-status-options' : undefined}
                  onClick={() => setStatusMenuOpen((current) => !current)}>
                  {membershipPaid ? 'Paid' : 'Payment pending'} <span aria-hidden="true">⌄</span>
                </button>
                {statusMenuOpen && <div id="membership-payment-status-options" className="owner-payment-status-options"
                  role="group" aria-label="Membership payment status">
                  <button type="button" aria-pressed={!membershipPaid} onClick={() => openStatusConfirmation('pending')}>Pending</button>
                  <button type="button" aria-pressed={!!membershipPaid} onClick={() => openStatusConfirmation('paid')}>Paid</button>
                </div>}
              </div>
                {(pendingQr || canGenerateQr) && <button type="button" className="portal-secondary owner-generate-qr"
                  disabled={disabled || !data} aria-haspopup="dialog" onClick={() => openQr(pendingQr?._id)}>
                  {pendingQr ? 'View QR' : 'Generate QR'}
                </button>}
              </div></td>
            </tr>
            {(requestsInReview.length > 0 || loading ||
              message || (failure && !statusConfirmationOpen && !qrOpen)) &&
              <tr className="owner-payment-actions-row"><td colSpan={5}><div className="owner-payment-controls">
                {failure && !statusConfirmationOpen && !qrOpen && <p className="portal-alert" role="alert">{failure}</p>}
                {message && <p className="portal-message" role="status">{message}</p>}
                {loading && <p className="portal-muted" role="status">Checking payments…</p>}
                {review && <form key={review._id} className="portal-form owner-payment-editor" onSubmit={(event) => {
                  event.preventDefault();
                  const values = new FormData(event.currentTarget);
                  save(endpoint + '/' + review._id + '/status',
                    { status: event.nativeEvent.submitter?.value ?? 'paid', date: values.get('date') }, 'Payment status updated.');
                }}>
                  <p className="portal-muted">Match {amountLabel(review.amountPaise)} and reference {review.upiReference} to the bank credit.</p>
                  <MembershipDatePicker label="Received date" name="date" max={today} defaultValue={today} today={today} required />
                  <div className="payment-request-actions">
                    <button className="portal-primary" value="paid" disabled={disabled}>Confirm received</button>
                    <button className="portal-secondary" value="declined" formNoValidate disabled={disabled}>Decline</button>
                  </div>
                </form>}
                {requestsInReview.length > 0 && <ul className="owner-payment-open-requests" aria-label="UPI requests in review">
                  {requestsInReview.map((item) => <li key={item._id}>
                    <div className="owner-payment-request-summary">
                      <strong>UPI QR · {amountLabel(item.amountPaise)}</strong>
                      <small>{item.requestedOn ? formatDate(item.requestedOn) : '—'}</small>
                      <span className="portal-status" data-active="false">{statusLabels[item.status]}</span>
                    </div>
                    <div className="payment-request-actions">
                      <button className="portal-secondary" type="button" disabled={disabled}
                        aria-expanded={panel === item._id} onClick={() => toggle(item._id)}>Review</button>
                      {item.upiReference && <small>Ref {item.upiReference}</small>}
                    </div>
                  </li>)}
                </ul>}
            </div></td></tr>}
            </tbody>
          </table>
        </div>
      {shareReceipt && <details className="owner-whatsapp-receipts">
        <summary>Share a receipt</summary>
        <div className="portal-form">
          <label>Payment<select value={shareReceipt._id} onChange={(event) => setSelectedReceiptId(event.target.value)}>
            {shareableReceipts.map((receipt) => <option key={receipt._id} value={receipt._id}>
              {formatDate(receipt.date)} · {amountLabel(receipt.amountPaise)} · {receipt.method}
            </option>)}
          </select></label>
          <ReceiptShare receipt={shareReceipt} studentName={studentName} phone={whatsappNumber} />
        </div>
      </details>}
      <dialog ref={qrDialog} className="portal-card student-action-dialog owner-payment-qr-panel" aria-labelledby="owner-payment-qr-title"
        onCancel={(event) => { event.preventDefault(); if (!busy) toggle('qr'); }}>
        {qrOpen && <>
          <header className="student-action-heading dialog-heading">
            <h3 id="owner-payment-qr-title">{preview ? 'Payment QR' : 'Generate payment QR'}</h3>
            <DialogClose disabled={busy} onClick={() => toggle('qr')} />
          </header>
          {failure && <p className="portal-alert" role="alert">{failure}</p>}
          <div className={preview ? 'owner-payment-qr-body owner-payment-qr-body-preview' : 'owner-payment-qr-body'}>
            {preview && <div className="owner-payment-qr-preview">
              <QrLink key={preview._id} url={preview.upiUrl} label="Student payment QR" preview downloadName="vision-space-payment-qr.gif" />
              <div className="owner-payment-qr-share">
                <a className="portal-primary" target="_blank" rel="noopener noreferrer"
                  href={'https://wa.me/' + whatsappNumber + '?text=' + encodeURIComponent(shareText)}>Share on WhatsApp</a>
                <p className="portal-muted">{whatsappNumber ? `Student mobile +91 ${mobile}` : 'Choose the student’s chat in WhatsApp.'}</p>
                {!shareableUrl && <p className="portal-muted">Download the QR and attach it in WhatsApp.</p>}
              </div>
            </div>}
            <form key={preview?._id ?? 'new'} className="portal-form owner-payment-qr-edit" onSubmit={async (event) => {
              event.preventDefault();
              const values = Object.fromEntries(new FormData(event.currentTarget));
              if (preview) values.replaceId = preview._id;
              const generated = await save(endpoint, values, '');
              if (generated?.paymentRequest?._id) setPreviewId(generated.paymentRequest._id);
            }}>
              <label>UPI ID<input name="upiId" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false}
                defaultValue={preview ? payee : data?.defaultUpiId} placeholder="name@bank" maxLength={254} required /></label>
              <label>Amount (₹)<input name="amount" type="number" inputMode="decimal"
                defaultValue={preview ? (preview.amountPaise / 100).toFixed(2) : defaultAmount}
                min="0.01" max={defaultAmount ?? '9999999.99'} step="0.01" required />
                {defaultAmount && <small>Current balance due {amountLabel(balancePaise)}</small>}
              </label>
              <div className="owner-payment-qr-form-actions">
                <button className="portal-primary" disabled={disabled}>{busy ? 'Saving…' : preview ? 'Update QR' : 'Generate QR'}</button>
                {preview && <button type="button" className="portal-secondary" disabled={disabled} onClick={() =>
                  save(endpoint + '/' + preview._id + '/status', { status: 'cancelled' }, 'Payment request cancelled.')}>
                  Cancel request
                </button>}
              </div>
            </form>
          </div>
        </>}
      </dialog>
      <dialog ref={statusDialog} className="portal-card student-action-dialog" aria-labelledby="owner-mark-paid-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) closeStatusConfirmation();
        }}>
      {statusConfirmationOpen && <div aria-labelledby="owner-mark-paid-title">
        <header className="student-action-heading dialog-heading">
          <h3 id="owner-mark-paid-title">{panel === 'pending' ? 'Return payment to pending' : 'Mark membership paid'}</h3>
          <DialogClose onClick={closeStatusConfirmation} disabled={busy} />
        </header>
        {failure && <p className="portal-alert" role="alert">{failure}</p>}
        <form className="portal-form owner-payment-editor" onSubmit={async (event) => {
          event.preventDefault();
          if (panel === 'pending' || confirmingExistingPayment) {
            const date = new FormData(event.currentTarget).get('date');
            const correction = panel === 'paid' && recordedReceipt && date !== recordedReceipt.date
              ? { date, receiptId: recordedReceipt._id } : {};
            const message = panel === 'pending' ? 'Payment is pending verification.' :
              correction.receiptId ? 'Received date updated and payment confirmed.' : 'Existing payment confirmed.';
            await save(studentEndpoint + '/payment-status', { status: panel, ...correction }, message);
            return;
          }
          const values = Object.fromEntries(new FormData(event.currentTarget));
          const result = await save(studentEndpoint + '/payment', { ...values, settlesMembership: 'yes' }, '');
          if (!result) return;
          setMessage(result.student?.membershipPaid ? 'Membership paid. Receipt created.' : 'Payment recorded. A balance remains due.');
        }}>
          {panel === 'pending' ? <p className="portal-muted">Digital ID will be locked until payment is confirmed again. The receipt stays on record.</p> :
            confirmingExistingPayment ? <>
              <p className="portal-muted">{receipts.length > 1 ? 'Latest receipt. ' : ''}Recorded total {amountLabel(membershipPayment.receivedPaise)}.</p>
              <ReceivedPaymentFields today={today} initialDate={recordedReceipt?.date ?? ''}
                amount={((recordedReceipt?.amountPaise ?? membershipPayment.receivedPaise) / 100).toFixed(2)}
                method={recordedReceipt?.method ?? 'Unavailable'} fixedAmount recorded />
            </> :
              <ReceivedPaymentFields today={today} amount={defaultAmount} fixedAmount={balancePaise > 0} />}
          <div className="payment-request-actions">
            <button className="portal-primary" disabled={disabled}>{busy ? 'Saving…' : panel === 'pending' ? 'Confirm pending' : 'Confirm paid'}</button>
          </div>
        </form>
      </div>}
      </dialog>
    </section>
  );
}
