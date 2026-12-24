import visionSpaceLogo from './vision-space-logo.png';

const pageWidth = 1000;
const pageHeight = 1414;
const margin = 64;
const contentWidth = pageWidth - margin * 2;

const EMERALD = '#009966';
const RED = '#e11d48';
const INK = '#111827';
const MUTED = '#6b7280';
const SUBTLE = '#4b5563';
const BORDER = '#d1d5db';
const LIGHT_BORDER = '#e5e7eb';
const HEADER_BG = '#f3f4f6';
const WHITE = '#ffffff';

const DEFAULT_TERMS = [
  'All users are required to maintain silence to ensure a peaceful study environment.',
  'Mobile phones must be kept on silent mode to avoid disturbing others.',
  'Food and beverages are strictly prohibited inside the library or study space.',
  'Users must handle books, furniture, and all library property with care.',
  'Study spaces are assigned to specific users; please use only your designated area.',
  'Once paid, the membership or usage fees will not be refunded under any circumstances.',
];

function imagePdf(jpeg) {
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let size = 0;

  function append(value) {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    parts.push(bytes);
    size += typeof bytes.byteLength === 'number' ? bytes.byteLength : bytes.size;
  }

  function object(id, ...values) {
    offsets[id] = size;
    append(id + ' 0 obj\n');
    values.forEach(append);
    append('\nendobj\n');
  }

  const width = 595.28;
  const height = 841.89;
  const pageCommands = `q ${width} 0 0 ${height} 0 0 cm /ReceiptImage Do Q\n`;
  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /ReceiptImage 5 0 R >> >> /Contents 4 0 R >>`);
  object(4, `<< /Length ${pageCommands.length} >>\nstream\n`, pageCommands, 'endstream');
  object(5, `<< /Type /XObject /Subtype /Image /Width ${pageWidth} /Height ${pageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`,
    jpeg, '\nendstream');
  const startXref = size;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function formatRs(paise) {
  const num = Number(paise);
  if (!Number.isFinite(num)) return '—';
  const rupees = num / 100;
  const hasDecimals = num % 100 !== 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rupees);
  return `Rs ${formatted}`;
}

function numberToIndianWords(input) {
  const num = Math.floor(Math.abs(Number(input) || 0));
  if (num === 0) return 'Zero';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function twoDigits(n) {
    if (n < 20) return ones[n];
    return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  }

  function threeDigits(n) {
    const hundred = Math.floor(n / 100);
    const rest = n % 100;
    const parts = [];
    if (hundred) parts.push(`${ones[hundred]} Hundred`);
    if (rest) parts.push(twoDigits(rest));
    return parts.join(' ');
  }

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const remainder = num % 1000;
  const parts = [];
  if (crore) parts.push(`${numberToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (remainder) parts.push(threeDigits(remainder));
  return parts.join(' ');
}

function amountInWords(paise) {
  const value = Math.max(0, Math.round(Number(paise) || 0));
  const rupees = Math.floor(value / 100);
  const remPaise = value % 100;
  if (!rupees && !remPaise) return 'Zero Rupees Only';
  const parts = [];
  if (rupees) parts.push(`${numberToIndianWords(rupees)} ${rupees === 1 ? 'Rupee' : 'Rupees'}`);
  if (remPaise) parts.push(`${numberToIndianWords(remPaise)} Paise`);
  return `${parts.join(' and ')} Only`;
}

function formatDmy(isoOrDate) {
  if (!isoOrDate) return 'N/A';
  const date = isoOrDate instanceof Date ? isoOrDate
    : /^\d{4}-\d{2}-\d{2}$/.test(String(isoOrDate))
      ? new Date(`${isoOrDate}T00:00:00Z`)
      : new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return 'N/A';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatTimestamp(now = new Date()) {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export async function createReceiptPdf(title, sections, meta = null) {
  await Promise.all([
    document.fonts.load('700 28px "DM Sans"'),
    document.fonts.load('600 20px "DM Sans"'),
    document.fonts.load('400 18px "DM Sans"'),
  ]);
  const logo = await loadImage(visionSpaceLogo);

  const canvas = document.createElement('canvas');
  canvas.width = pageWidth;
  canvas.height = pageHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('PDF preview is unavailable.');

  function drawText(value, x, y, { size = 18, weight = 400, color = INK, align = 'left', maxWidth } = {}) {
    ctx.font = `${weight} ${size}px "DM Sans", sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(String(value ?? ''), x, y, maxWidth);
  }

  function wrapLines(value, maxWidth, size = 18, weight = 400) {
    ctx.font = `${weight} ${size}px "DM Sans", sans-serif`;
    const words = String(value ?? '').split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${current} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  }

  function drawSectionHeader(label, y) {
    drawText(String(label).toUpperCase(), margin, y, { size: 21, weight: 700, color: EMERALD });
    ctx.strokeStyle = EMERALD;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(margin, y + 18);
    ctx.lineTo(margin + contentWidth, y + 18);
    ctx.stroke();
    return y + 48;
  }

  // White background + top emerald bar
  ctx.textBaseline = 'middle';
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, pageWidth, pageHeight);
  ctx.fillStyle = EMERALD;
  ctx.fillRect(0, 0, pageWidth, 16);

  // Header left: logo + VisionSpace + branch address & contact
  const now = new Date();
  const headerTop = 58;
  const logoSize = 90;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(margin, headerTop, logoSize, logoSize, 8);
  ctx.clip();
  if (logo) {
    ctx.drawImage(logo, margin, headerTop, logoSize, logoSize);
  } else {
    ctx.fillStyle = '#111111';
    ctx.fillRect(margin, headerTop, logoSize, logoSize);
    drawText('VS', margin + logoSize / 2, headerTop + logoSize / 2, { size: 36, weight: 700, color: '#e5b84b', align: 'center' });
  }
  ctx.restore();

  const brandX = margin + logoSize + 24;
  drawText('VisionSpace', brandX, headerTop + 20, { size: 34, weight: 700, color: EMERALD });
  const branchAddress = meta?.branchAddress || meta?.branchName || 'Vision Space Reading Hall';
  const branchPhone = meta?.branchPhone || '';
  const addrLines = wrapLines(branchAddress, 440, 17, 400).slice(0, 2);
  let infoY = headerTop + 56;
  for (const line of addrLines) {
    drawText(line, brandX, infoY, { size: 17, weight: 400, color: SUBTLE });
    infoY += 24;
  }
  if (branchPhone) {
    drawText(`Contact: ${branchPhone}`, brandX, infoY, { size: 17, weight: 400, color: SUBTLE });
  }

  // Header right: RECEIPT + Generated date
  const rightX = margin + contentWidth;
  drawText('RECEIPT', rightX, headerTop + 20, { size: 28, weight: 700, color: RED, align: 'right' });
  drawText(meta?.generatedDateLabel || 'Generated date', rightX, headerTop + 58, { size: 16, weight: 400, color: MUTED, align: 'right' });
  drawText(formatDmy(meta?.generatedAt || now), rightX, headerTop + 84, { size: 18, weight: 600, color: INK, align: 'right' });

  let y = headerTop + logoSize + 64;

  // Fallback for legacy callers without meta
  if (!meta) {
    for (const { heading, rows } of sections) {
      if (!rows.length) continue;
      y = drawSectionHeader(heading, y);
      for (const [label, value] of rows) {
        drawText(`${label}:`, margin, y, { size: 18, weight: 600, color: INK });
        drawText(value, margin + 260, y, { size: 18, weight: 400, color: SUBTLE, maxWidth: contentWidth - 260 });
        y += 34;
      }
      y += 28;
    }
  } else {
    // 1. STUDENT INFORMATION
    y = drawSectionHeader(meta.labels?.studentInfo || 'STUDENT INFORMATION', y);
    const colGap = 40;
    const colWidth = (contentWidth - colGap) / 2;
    const leftLabelX = margin;
    const leftValX = margin + 150;
    const rightLabelX = margin + colWidth + colGap;
    const rightValX = rightLabelX + 170;

    const studentRows = [
      ['Name:', meta.studentName || 'N/A', 'Address:', meta.studentAddress || 'N/A'],
      ['Member ID:', meta.memberId || 'N/A', 'Email:', meta.studentEmail || 'N/A'],
      ['Phone:', meta.studentPhone || 'N/A', 'Registration Date:', meta.registrationDate ? formatDmy(meta.registrationDate) : 'N/A'],
    ];

    for (const [lLabel, lVal, rLabel, rVal] of studentRows) {
      const leftLines = wrapLines(lVal, colWidth - 150, 17, 400).slice(0, 2);
      const rightLines = wrapLines(rVal, colWidth - 170, 17, 400).slice(0, 2);
      drawText(lLabel, leftLabelX, y, { size: 17, weight: 700, color: INK });
      leftLines.forEach((line, i) => drawText(line, leftValX, y + i * 24, { size: 17, weight: 400, color: SUBTLE }));
      drawText(rLabel, rightLabelX, y, { size: 17, weight: 700, color: INK });
      rightLines.forEach((line, i) => drawText(line, rightValX, y + i * 24, { size: 17, weight: 400, color: SUBTLE }));
      y += Math.max(leftLines.length, rightLines.length) * 24 + 14;
    }
    y += 28;

    // 2. SUBSCRIPTION DETAILS
    y = drawSectionHeader(meta.labels?.subscriptionDetails || 'SUBSCRIPTION DETAILS', y);
    const colDesc = margin + 14;
    const colDur = margin + 350;
    const colMode = margin + 625;
    const colAmt = margin + contentWidth - 14;

    // Table header bar
    ctx.fillStyle = HEADER_BG;
    ctx.fillRect(margin, y - 14, contentWidth, 44);
    drawText('Description', colDesc, y + 8, { size: 17, weight: 700, color: INK });
    drawText('Duration', colDur, y + 8, { size: 17, weight: 700, color: INK });
    drawText('Payment Mode', colMode, y + 8, { size: 17, weight: 700, color: INK });
    drawText('Amount', colAmt, y + 8, { size: 17, weight: 700, color: INK, align: 'right' });
    y += 52;

    const descLines = wrapLines(meta.description || 'Library Membership', 320, 17, 400).slice(0, 2);
    const totalPaise = meta.totalAmountPaise ?? meta.amountPaidPaise ?? 0;
    const paidPaise = meta.amountPaidPaise ?? 0;
    const balancePaise = meta.balanceDuePaise ?? Math.max(0, totalPaise - paidPaise);

    descLines.forEach((line, i) => drawText(line, colDesc, y + i * 24, { size: 17, weight: 400, color: SUBTLE }));
    drawText(meta.durationText || '—', colDur, y, { size: 17, weight: 400, color: SUBTLE, maxWidth: 260 });
    drawText(meta.paymentMode || '—', colMode, y, { size: 17, weight: 400, color: SUBTLE, maxWidth: 130 });
    drawText(formatRs(totalPaise), colAmt, y, { size: 17, weight: 400, color: INK, align: 'right' });

    y += Math.max(descLines.length, 1) * 24 + 16;
    ctx.strokeStyle = LIGHT_BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(margin, y);
    ctx.lineTo(margin + contentWidth, y);
    ctx.stroke();
    y += 42;

    // 3. PAYMENT SUMMARY
    y = drawSectionHeader(meta.labels?.paymentSummary || 'PAYMENT SUMMARY', y);
    const boxWidth = 370;
    const boxX = margin + contentWidth - boxWidth;
    const boxY = y - 10;
    const boxHeight = 132;

    // Left: Amount in Words
    drawText('Amount in Words:', margin, y + 8, { size: 18, weight: 700, color: INK });
    const wordsText = amountInWords(totalPaise);
    const wordsLines = wrapLines(wordsText, boxX - margin - 32, 17, 400).slice(0, 3);
    wordsLines.forEach((line, i) => drawText(line, margin, y + 40 + i * 25, { size: 17, weight: 400, color: SUBTLE }));

    if (meta.receiptNumber) {
      drawText(`Receipt No: ${String(meta.receiptNumber).slice(-8).toUpperCase()}`, margin, y + 112, { size: 14, weight: 400, color: MUTED });
    }
    if (meta.upiReference) {
      drawText(`UPI Ref: ${meta.upiReference}`, margin, y + 132, { size: 14, weight: 400, color: MUTED });
    }

    // Right: Summary box
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);

    drawText('Total Amount:', boxX + 20, boxY + 28, { size: 18, weight: 700, color: INK });
    drawText(formatRs(totalPaise), boxX + boxWidth - 20, boxY + 28, { size: 18, weight: 600, color: INK, align: 'right' });

    drawText('Amount Paid:', boxX + 20, boxY + 66, { size: 18, weight: 700, color: INK });
    drawText(formatRs(paidPaise), boxX + boxWidth - 20, boxY + 66, { size: 18, weight: 600, color: INK, align: 'right' });

    drawText('Balance Due:', boxX + 20, boxY + 104, { size: 18, weight: 700, color: INK });
    drawText(formatRs(balancePaise), boxX + boxWidth - 20, boxY + 104, {
      size: 18,
      weight: 700,
      color: balancePaise > 0 ? RED : EMERALD,
      align: 'right',
    });

    y = Math.max(boxY + boxHeight, y + 136) + 52;

    // 4. TERMS & CONDITIONS
    y = drawSectionHeader(meta.labels?.terms || 'TERMS & CONDITIONS', y);
    const terms = Array.isArray(meta.terms) && meta.terms.length ? meta.terms : DEFAULT_TERMS;
    for (const term of terms) {
      const tLines = wrapLines(term, contentWidth, 16.5, 400);
      for (const line of tLines) {
        drawText(line, margin, y, { size: 16.5, weight: 400, color: SUBTLE });
        y += 24;
      }
      y += 6;
    }

    // 5. Signatures
    const sigY = Math.max(y + 52, pageHeight - 270);
    drawText('Student Signature', margin, sigY, { size: 18, weight: 700, color: INK });
    drawText('For VisionSpace', rightX, sigY, { size: 18, weight: 700, color: INK, align: 'right' });

    const lineY = sigY + 95;
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1.5;
    // Left signature line
    ctx.beginPath();
    ctx.moveTo(margin, lineY);
    ctx.lineTo(margin + 270, lineY);
    ctx.stroke();
    drawText(meta.studentName || 'Student', margin, lineY + 24, { size: 16, weight: 400, color: SUBTLE });

    // Right signature line
    ctx.beginPath();
    ctx.moveTo(rightX - 270, lineY);
    ctx.lineTo(rightX, lineY);
    ctx.stroke();
    drawText('Authorized Signatory', rightX, lineY + 24, { size: 16, weight: 400, color: SUBTLE, align: 'right' });
  }

  // Footer
  const footerLineY = pageHeight - 78;
  ctx.strokeStyle = LIGHT_BORDER;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(margin, footerLineY);
  ctx.lineTo(margin + contentWidth, footerLineY);
  ctx.stroke();
  drawText(`Generated on: ${formatTimestamp(now)}`, margin, footerLineY + 28, { size: 15, weight: 400, color: MUTED });
  drawText('Vision Space', rightX, footerLineY + 28, { size: 15, weight: 600, color: EMERALD, align: 'right' });

  const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!image) throw new Error('PDF preview is unavailable.');
  return imagePdf(image);
}

export async function createPaymentQrPdf({ studentName, phone, upiId, amountPaise, qrDataUrl, seat, shift, branchName }) {
  await Promise.all([
    document.fonts.load('700 28px "DM Sans"'),
    document.fonts.load('600 20px "DM Sans"'),
    document.fonts.load('400 18px "DM Sans"'),
  ]);
  const [logo, qrImg] = await Promise.all([
    loadImage(visionSpaceLogo),
    loadImage(qrDataUrl),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = pageWidth;
  canvas.height = pageHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('PDF preview is unavailable.');

  function drawText(value, x, y, { size = 18, weight = 400, color = INK, align = 'left', maxWidth } = {}) {
    ctx.font = `${weight} ${size}px "DM Sans", sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(String(value ?? ''), x, y, maxWidth);
  }

  ctx.textBaseline = 'middle';
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, pageWidth, pageHeight);
  ctx.fillStyle = EMERALD;
  ctx.fillRect(0, 0, pageWidth, 16);

  const headerTop = 58;
  const logoSize = 84;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(margin, headerTop, logoSize, logoSize, 8);
  ctx.clip();
  if (logo) {
    ctx.drawImage(logo, margin, headerTop, logoSize, logoSize);
  } else {
    ctx.fillStyle = '#111111';
    ctx.fillRect(margin, headerTop, logoSize, logoSize);
    drawText('VS', margin + logoSize / 2, headerTop + logoSize / 2, { size: 32, weight: 700, color: '#e5b84b', align: 'center' });
  }
  ctx.restore();

  const brandX = margin + logoSize + 24;
  drawText('VisionSpace', brandX, headerTop + 26, { size: 34, weight: 700, color: EMERALD });
  drawText(branchName || 'Vision Space Reading Hall', brandX, headerTop + 62, { size: 18, weight: 400, color: SUBTLE });

  const rightX = margin + contentWidth;
  drawText('PAYMENT QR', rightX, headerTop + 26, { size: 26, weight: 700, color: '#b45309', align: 'right' });
  drawText(formatDmy(new Date()), rightX, headerTop + 62, { size: 18, weight: 600, color: INK, align: 'right' });

  // Divider
  ctx.strokeStyle = EMERALD;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(margin, headerTop + logoSize + 36);
  ctx.lineTo(rightX, headerTop + logoSize + 36);
  ctx.stroke();

  // Student info
  let y = headerTop + logoSize + 86;
  drawText(studentName || 'Student', pageWidth / 2, y, { size: 30, weight: 700, color: INK, align: 'center' });
  y += 38;
  const subParts = [phone, seat && `Seat ${seat}`, shift].filter(Boolean);
  if (subParts.length) {
    drawText(subParts.join('  ·  '), pageWidth / 2, y, { size: 18, weight: 400, color: SUBTLE, align: 'center' });
    y += 40;
  }

  // Highlighted amount pill
  const amountText = amountPaise > 0 ? formatRs(amountPaise) : '—';
  const boxW = 460;
  const boxX = (pageWidth - boxW) / 2;
  ctx.fillStyle = '#fef7e6';
  ctx.strokeStyle = '#e5b84b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(boxX, y, boxW, 100, 14);
  ctx.fill();
  ctx.stroke();
  drawText('AMOUNT TO PAY', pageWidth / 2, y + 30, { size: 15, weight: 700, color: '#92400e', align: 'center' });
  drawText(amountText, pageWidth / 2, y + 68, { size: 36, weight: 700, color: INK, align: 'center' });
  y += 140;

  // Crisp QR frame
  const frameSize = 470;
  const frameX = (pageWidth - frameSize) / 2;
  ctx.fillStyle = WHITE;
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(frameX, y, frameSize, frameSize, 18);
  ctx.fill();
  ctx.stroke();
  if (qrImg) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImg, frameX + 26, y + 26, frameSize - 52, frameSize - 52);
    ctx.imageSmoothingEnabled = true;
  }
  y += frameSize + 44;

  // UPI ID box
  ctx.fillStyle = HEADER_BG;
  ctx.beginPath();
  ctx.roundRect(boxX, y, boxW, 74, 12);
  ctx.fill();
  drawText('UPI ID', pageWidth / 2, y + 22, { size: 14, weight: 700, color: MUTED, align: 'center' });
  drawText(upiId || '—', pageWidth / 2, y + 50, { size: 22, weight: 700, color: INK, align: 'center', maxWidth: boxW - 30 });
  y += 110;

  // Instructions
  drawText('Scan this QR code with Google Pay, PhonePe, Paytm or any UPI app.', pageWidth / 2, y, {
    size: 18, weight: 500, color: SUBTLE, align: 'center',
  });
  y += 30;
  drawText('After payment, share the screenshot or 12-digit UTR reference with Vision Space.', pageWidth / 2, y, {
    size: 16, weight: 400, color: MUTED, align: 'center',
  });

  // Footer
  const footerLineY = pageHeight - 78;
  ctx.strokeStyle = LIGHT_BORDER;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(margin, footerLineY);
  ctx.lineTo(rightX, footerLineY);
  ctx.stroke();
  drawText(`Generated on: ${formatTimestamp(new Date())}`, margin, footerLineY + 28, { size: 15, weight: 400, color: MUTED });
  drawText('Vision Space', rightX, footerLineY + 28, { size: 15, weight: 600, color: EMERALD, align: 'right' });

  const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!image) throw new Error('PDF preview is unavailable.');
  return imagePdf(image);
}
