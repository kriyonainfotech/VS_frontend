import visionSpaceLogo from './vision-space-logo.png';

const pageWidth = 1000;
const pageHeight = 1414;
const margin = 58;
const contentWidth = pageWidth - margin * 2;

// Vision Space Brand Palette (matches website, dashboard, and logo)
const CHARCOAL = '#242528';
const CHARCOAL_DEEP = '#18191b';
const GOLD = '#efb344';
const BRONZE = '#765018';
const GOLD_SOFT = '#fbefd8';
const CREAM = '#f7f5f0';
const CREAM_SOFT = '#fbfaf7';
const SILVER = '#c5c6c8';
const INK = '#222326';
const MUTED = '#595b61';
const SUBTLE = '#43454a';
const BORDER = '#dedbd4';
const LIGHT_BORDER = '#ebe8e1';
const WHITE = '#ffffff';
const PAID_GREEN = '#166534';
const PAID_BG = '#dcfce7';
const DUE_TEXT = '#9a3412';
const DUE_BG = '#ffedd5';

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
  return `Rs. ${formatted}`;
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

async function loadFonts() {
  await Promise.all([
    document.fonts.load('700 28px "Montserrat"').catch(() => {}),
    document.fonts.load('500 14px "Montserrat"').catch(() => {}),
    document.fonts.load('700 28px "DM Sans"').catch(() => {}),
    document.fonts.load('600 20px "DM Sans"').catch(() => {}),
    document.fonts.load('400 18px "DM Sans"').catch(() => {}),
  ]);
}

function createHelpers(ctx) {
  function drawText(value, x, y, { size = 18, weight = 400, color = INK, align = 'left', family = '"DM Sans", sans-serif', maxWidth, letterSpacing } = {}) {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    if ('letterSpacing' in ctx) ctx.letterSpacing = letterSpacing || '0px';
    ctx.fillText(String(value ?? ''), x, y, maxWidth);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  function wrapLines(value, maxWidth, size = 18, weight = 400, family = '"DM Sans", sans-serif') {
    ctx.font = `${weight} ${size}px ${family}`;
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

  function drawBrandHeader({ logo, badgeLabel, rightMetaTop, rightMetaBottom, subtitle, phone }) {
    const headerHeight = 196;
    const grad = ctx.createLinearGradient(0, 0, pageWidth, headerHeight);
    grad.addColorStop(0, CHARCOAL);
    grad.addColorStop(1, CHARCOAL_DEEP);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, pageWidth, headerHeight);

    // Subtle warm radial glow top-right
    const glow = ctx.createRadialGradient(pageWidth - 120, 40, 20, pageWidth - 120, 40, 340);
    glow.addColorStop(0, 'rgba(239, 179, 68, 0.16)');
    glow.addColorStop(1, 'rgba(239, 179, 68, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, pageWidth, headerHeight);

    // Gold accent stripe along bottom of header
    ctx.fillStyle = GOLD;
    ctx.fillRect(0, headerHeight - 6, pageWidth, 6);

    // Logo badge (crop VS monogram cleanly)
    const logoSize = 96;
    const logoX = margin;
    const logoY = 46;
    ctx.save();
    ctx.fillStyle = '#1b1c1f';
    ctx.strokeStyle = 'rgba(239, 179, 68, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(logoX, logoY, logoSize, logoSize, 16);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(logoX + 12, logoY + 12, logoSize - 24, logoSize - 24, 10);
    ctx.clip();
    if (logo) {
      // Crop the baked-in wordmark so only the VS monogram displays beside live text
      const srcW = logo.naturalWidth || 1455;
      const srcH = Math.round((logo.naturalHeight || 1608) * 0.79);
      ctx.drawImage(logo, 0, 0, srcW, srcH, logoX + 12, logoY + 12, logoSize - 24, logoSize - 24);
    } else {
      drawText('VS', logoX + logoSize / 2, logoY + logoSize / 2, {
        size: 36, weight: 700, color: GOLD, align: 'center', family: '"Montserrat", sans-serif',
      });
    }
    ctx.restore();

    // Brand wordmark matching logo font
    const brandX = logoX + logoSize + 24;
    drawText('VISION SPACE', brandX, logoY + 24, {
      size: 30, weight: 700, color: WHITE, family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '3.5px',
    });
    drawText('READING HALL', brandX, logoY + 53, {
      size: 13, weight: 500, color: GOLD, family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '3.8px',
    });

    // Branch address / phone
    const addrLines = wrapLines(subtitle || 'Self-study reading hall', 460, 15, 400).slice(0, 2);
    let infoY = logoY + 80;
    for (const line of addrLines) {
      drawText(line, brandX, infoY, { size: 15, weight: 400, color: SILVER });
      infoY += 20;
    }
    if (phone) {
      drawText(`Contact: ${phone}`, brandX, infoY, { size: 15, weight: 400, color: SILVER });
    }

    // Right badge + date
    const rightX = margin + contentWidth;
    ctx.font = '700 15px "Montserrat", "DM Sans", sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1.8px';
    const badgeW = Math.max(176, ctx.measureText(badgeLabel).width + 38);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    const badgeH = 38;
    const badgeX = rightX - badgeW;
    const badgeY = logoY + 4;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 999);
    ctx.fill();
    drawText(badgeLabel, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1, {
      size: 14, weight: 700, color: CHARCOAL_DEEP, align: 'center', family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '1.8px',
    });

    if (rightMetaTop) {
      drawText(rightMetaTop, rightX, badgeY + 62, { size: 14, weight: 400, color: SILVER, align: 'right' });
    }
    if (rightMetaBottom) {
      drawText(rightMetaBottom, rightX, badgeY + 86, { size: 19, weight: 600, color: WHITE, align: 'right' });
    }

    return headerHeight;
  }

  function drawSectionHeader(label, y) {
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.roundRect(margin, y - 18, contentWidth, 38, 6);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(margin, y - 18, 5, 38);
    drawText(String(label).toUpperCase(), margin + 18, y + 1, {
      size: 14, weight: 700, color: BRONZE, family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '1.8px',
    });
    return y + 48;
  }

  function drawFooter(now) {
    const footerLineY = pageHeight - 78;
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(margin, footerLineY);
    ctx.lineTo(margin + contentWidth, footerLineY);
    ctx.stroke();

    drawText(`Generated on: ${formatTimestamp(now)}`, margin, footerLineY + 28, { size: 14, weight: 400, color: MUTED });
    drawText('VISION SPACE  ·  READING HALL', margin + contentWidth, footerLineY + 28, {
      size: 13, weight: 700, color: BRONZE, align: 'right', family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '1.8px',
    });

    ctx.fillStyle = CHARCOAL;
    ctx.fillRect(0, pageHeight - 14, pageWidth, 14);
    ctx.fillStyle = GOLD;
    ctx.fillRect(0, pageHeight - 14, Math.round(pageWidth * 0.35), 14);
  }

  return { drawText, wrapLines, drawBrandHeader, drawSectionHeader, drawFooter };
}

export async function createReceiptPdf(title, sections, meta = null) {
  await loadFonts();
  const logo = await loadImage(visionSpaceLogo);

  const canvas = document.createElement('canvas');
  canvas.width = pageWidth;
  canvas.height = pageHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('PDF preview is unavailable.');

  const { drawText, wrapLines, drawBrandHeader, drawSectionHeader, drawFooter } = createHelpers(ctx);
  const now = new Date();
  const rightX = margin + contentWidth;

  ctx.textBaseline = 'middle';
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, pageWidth, pageHeight);

  // Subtle decorative outer frame
  ctx.strokeStyle = LIGHT_BORDER;
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, pageWidth - 40, pageHeight - 40);

  const headerBottom = drawBrandHeader({
    logo,
    badgeLabel: 'PAYMENT RECEIPT',
    rightMetaTop: meta?.receiptNumber
      ? `Receipt #${String(meta.receiptNumber).slice(-8).toUpperCase()}`
      : (meta?.generatedDateLabel || 'Receipt Date'),
    rightMetaBottom: formatDmy(meta?.generatedAt || now),
    subtitle: meta?.branchAddress || meta?.branchName || 'Vision Space Reading Hall',
    phone: meta?.branchPhone || '',
  });

  let y = headerBottom + 48;

  if (!meta) {
    for (const { heading, rows } of sections) {
      if (!rows.length) continue;
      y = drawSectionHeader(heading, y);
      for (const [label, value] of rows) {
        drawText(`${label}:`, margin + 12, y, { size: 17, weight: 600, color: INK });
        drawText(value, margin + 260, y, { size: 17, weight: 400, color: SUBTLE, maxWidth: contentWidth - 270 });
        y += 34;
      }
      y += 22;
    }
  } else {
    // 1. STUDENT INFORMATION
    y = drawSectionHeader(meta.labels?.studentInfo || 'STUDENT INFORMATION', y);

    const colGap = 36;
    const colWidth = (contentWidth - colGap - 36) / 2;
    const leftLabelX = margin + 18;
    const leftValX = margin + 152;
    const rightLabelX = margin + 18 + colWidth + colGap;
    const rightValX = rightLabelX + 162;

    const studentRows = [
      ['Name', meta.studentName || 'N/A', 'Address', meta.studentAddress || 'N/A'],
      ['Member ID', meta.memberId || 'N/A', 'Email', meta.studentEmail || 'N/A'],
      ['Phone', meta.studentPhone || 'N/A', 'Joined On', meta.registrationDate ? formatDmy(meta.registrationDate) : 'N/A'],
    ];

    const cardStartY = y - 14;
    let measureY = y + 4;
    const preparedRows = studentRows.map(([lLabel, lVal, rLabel, rVal]) => {
      const leftLines = wrapLines(lVal, colWidth - 134, 16.5, 500).slice(0, 2);
      const rightLines = wrapLines(rVal, colWidth - 162, 16.5, 500).slice(0, 2);
      const rowH = Math.max(leftLines.length, rightLines.length) * 23 + 16;
      const item = { lLabel, leftLines, rLabel, rightLines, top: measureY, rowH };
      measureY += rowH;
      return item;
    });

    const cardHeight = measureY - cardStartY + 4;
    ctx.fillStyle = CREAM_SOFT;
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(margin, cardStartY, contentWidth, cardHeight, 10);
    ctx.fill();
    ctx.stroke();

    preparedRows.forEach(({ lLabel, leftLines, rLabel, rightLines, top }, idx) => {
      drawText(lLabel, leftLabelX, top, { size: 14, weight: 700, color: MUTED });
      leftLines.forEach((line, i) => drawText(line, leftValX, top + i * 23, { size: 16.5, weight: 500, color: INK }));
      drawText(rLabel, rightLabelX, top, { size: 14, weight: 700, color: MUTED });
      rightLines.forEach((line, i) => drawText(line, rightValX, top + i * 23, { size: 16.5, weight: 500, color: INK }));
      if (idx < preparedRows.length - 1) {
        const sepY = top + preparedRows[idx].rowH - 12;
        ctx.strokeStyle = LIGHT_BORDER;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(margin + 18, sepY);
        ctx.lineTo(rightX - 18, sepY);
        ctx.stroke();
      }
    });

    y = cardStartY + cardHeight + 42;

    // 2. SUBSCRIPTION DETAILS
    y = drawSectionHeader(meta.labels?.subscriptionDetails || 'SUBSCRIPTION DETAILS', y);
    const colDesc = margin + 18;
    const colDur = margin + 355;
    const colMode = margin + 620;
    const colAmt = rightX - 18;

    // Charcoal table header
    ctx.fillStyle = CHARCOAL;
    ctx.beginPath();
    ctx.roundRect(margin, y - 14, contentWidth, 44, [8, 8, 0, 0]);
    ctx.fill();
    drawText('DESCRIPTION', colDesc, y + 8, { size: 13.5, weight: 700, color: GOLD, family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '1px' });
    drawText('DURATION', colDur, y + 8, { size: 13.5, weight: 700, color: GOLD, family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '1px' });
    drawText('PAYMENT MODE', colMode, y + 8, { size: 13.5, weight: 700, color: GOLD, family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '1px' });
    drawText('AMOUNT', colAmt, y + 8, { size: 13.5, weight: 700, color: GOLD, align: 'right', family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '1px' });

    const totalPaise = meta.totalAmountPaise ?? meta.amountPaidPaise ?? 0;
    const paidPaise = meta.amountPaidPaise ?? 0;
    const balancePaise = meta.balanceDuePaise ?? Math.max(0, totalPaise - paidPaise);

    const descLines = wrapLines(meta.description || 'Library Membership', 320, 17, 600).slice(0, 2);
    const bodyHeight = Math.max(descLines.length, 1) * 24 + 34;
    const bodyY = y + 30;
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(margin, bodyY, contentWidth, bodyHeight, [0, 0, 8, 8]);
    ctx.fill();
    ctx.stroke();

    const rowTextY = bodyY + 26;
    descLines.forEach((line, i) => drawText(line, colDesc, rowTextY + i * 24, { size: 17, weight: 600, color: INK }));
    drawText(meta.durationText || '—', colDur, rowTextY, { size: 16.5, weight: 400, color: SUBTLE, maxWidth: 250 });
    drawText(meta.paymentMode || '—', colMode, rowTextY, { size: 16.5, weight: 500, color: SUBTLE, maxWidth: 140 });
    drawText(formatRs(totalPaise), colAmt, rowTextY, { size: 17.5, weight: 700, color: INK, align: 'right' });

    y = bodyY + bodyHeight + 42;

    // 3. PAYMENT SUMMARY
    y = drawSectionHeader(meta.labels?.paymentSummary || 'PAYMENT SUMMARY', y);
    const boxWidth = 376;
    const boxX = rightX - boxWidth;
    const boxY = y - 10;
    const boxHeight = 152;

    // Left: Amount in Words card + metadata
    const leftBoxW = boxX - margin - 24;
    ctx.fillStyle = CREAM_SOFT;
    ctx.strokeStyle = LIGHT_BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(margin, boxY, leftBoxW, boxHeight, 10);
    ctx.fill();
    ctx.stroke();

    drawText('AMOUNT IN WORDS', margin + 18, boxY + 26, {
      size: 12.5, weight: 700, color: BRONZE, family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '1.2px',
    });
    const wordsLines = wrapLines(amountInWords(totalPaise), leftBoxW - 36, 16.5, 500).slice(0, 3);
    wordsLines.forEach((line, i) => drawText(line, margin + 18, boxY + 56 + i * 24, { size: 16.5, weight: 500, color: INK }));

    if (meta.upiReference) {
      drawText(`UPI Ref: ${meta.upiReference}`, margin + 18, boxY + boxHeight - 24, { size: 14, weight: 500, color: MUTED });
    } else if (meta.receiptNumber) {
      drawText(`Receipt No: ${String(meta.receiptNumber).slice(-8).toUpperCase()}`, margin + 18, boxY + boxHeight - 24, { size: 14, weight: 500, color: MUTED });
    }

    // Right: Summary box with subtle gold header edge
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 10);
    ctx.fill();
    ctx.stroke();

    drawText('Total Amount', boxX + 20, boxY + 32, { size: 16.5, weight: 500, color: SUBTLE });
    drawText(formatRs(totalPaise), boxX + boxWidth - 20, boxY + 32, { size: 17.5, weight: 600, color: INK, align: 'right' });

    drawText('Amount Paid', boxX + 20, boxY + 68, { size: 16.5, weight: 500, color: SUBTLE });
    drawText(formatRs(paidPaise), boxX + boxWidth - 20, boxY + 68, { size: 17.5, weight: 600, color: PAID_GREEN, align: 'right' });

    // Divider before balance row
    ctx.fillStyle = balancePaise > 0 ? DUE_BG : PAID_BG;
    ctx.beginPath();
    ctx.roundRect(boxX + 12, boxY + 96, boxWidth - 24, 44, 8);
    ctx.fill();
    drawText(balancePaise > 0 ? 'Balance Due' : 'Status: Paid', boxX + 24, boxY + 118, {
      size: 16, weight: 700, color: balancePaise > 0 ? DUE_TEXT : PAID_GREEN,
    });
    drawText(balancePaise > 0 ? formatRs(balancePaise) : 'PAID IN FULL', boxX + boxWidth - 24, boxY + 118, {
      size: balancePaise > 0 ? 18 : 13.5,
      weight: 700,
      color: balancePaise > 0 ? DUE_TEXT : PAID_GREEN,
      align: 'right',
      family: balancePaise > 0 ? '"DM Sans", sans-serif' : '"Montserrat", "DM Sans", sans-serif',
      letterSpacing: balancePaise > 0 ? '0px' : '1px',
    });

    y = boxY + boxHeight + 44;

    // 4. TERMS & CONDITIONS
    y = drawSectionHeader(meta.labels?.terms || 'TERMS & CONDITIONS', y);
    const terms = Array.isArray(meta.terms) && meta.terms.length ? meta.terms : DEFAULT_TERMS;
    terms.forEach((term, idx) => {
      const num = `${String(idx + 1).padStart(2, '0')}.`;
      drawText(num, margin + 10, y, { size: 15, weight: 700, color: BRONZE });
      const tLines = wrapLines(term, contentWidth - 52, 15.5, 400);
      tLines.forEach((line, i) => {
        drawText(line, margin + 46, y + i * 22, { size: 15.5, weight: 400, color: SUBTLE });
      });
      y += tLines.length * 22 + 8;
    });

    // 5. Signatures
    const sigY = Math.max(y + 42, pageHeight - 252);
    drawText('Student Signature', margin + 10, sigY, { size: 15, weight: 700, color: BRONZE, family: '"Montserrat", "DM Sans", sans-serif' });
    drawText('For Vision Space', rightX - 10, sigY, { size: 15, weight: 700, color: BRONZE, align: 'right', family: '"Montserrat", "DM Sans", sans-serif' });

    const lineY = sigY + 84;
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(margin + 10, lineY);
    ctx.lineTo(margin + 270, lineY);
    ctx.stroke();
    drawText(meta.studentName || 'Student', margin + 10, lineY + 22, { size: 15.5, weight: 500, color: SUBTLE });

    ctx.beginPath();
    ctx.moveTo(rightX - 270, lineY);
    ctx.lineTo(rightX - 10, lineY);
    ctx.stroke();
    drawText('Authorized Signatory', rightX - 10, lineY + 22, { size: 15.5, weight: 500, color: SUBTLE, align: 'right' });
  }

  drawFooter(now);

  const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!image) throw new Error('PDF preview is unavailable.');
  return imagePdf(image);
}

export async function createPaymentQrPdf({ studentName, phone, upiId, amountPaise, qrDataUrl, seat, shift, branchName }) {
  await loadFonts();
  const [logo, qrImg] = await Promise.all([
    loadImage(visionSpaceLogo),
    loadImage(qrDataUrl),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = pageWidth;
  canvas.height = pageHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('PDF preview is unavailable.');

  const { drawText, drawBrandHeader, drawFooter } = createHelpers(ctx);
  const now = new Date();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, pageWidth, pageHeight);

  ctx.strokeStyle = LIGHT_BORDER;
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, pageWidth - 40, pageHeight - 40);

  const headerBottom = drawBrandHeader({
    logo,
    badgeLabel: 'PAYMENT QR',
    rightMetaTop: 'Generated on',
    rightMetaBottom: formatDmy(now),
    subtitle: branchName || 'Vision Space Reading Hall',
    phone: '',
  });

  // Student info
  let y = headerBottom + 78;
  drawText(studentName || 'Student', pageWidth / 2, y, { size: 32, weight: 700, color: CHARCOAL, align: 'center' });
  y += 38;
  const subParts = [phone, seat && `Seat ${seat}`, shift].filter(Boolean);
  if (subParts.length) {
    drawText(subParts.join('  ·  '), pageWidth / 2, y, { size: 18, weight: 500, color: MUTED, align: 'center' });
    y += 46;
  }

  // Highlighted amount pill in brand gold
  const amountText = amountPaise > 0 ? formatRs(amountPaise) : '—';
  const boxW = 470;
  const boxX = (pageWidth - boxW) / 2;
  ctx.fillStyle = GOLD_SOFT;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(boxX, y, boxW, 108, 16);
  ctx.fill();
  ctx.stroke();
  drawText('AMOUNT TO PAY', pageWidth / 2, y + 32, {
    size: 13.5, weight: 700, color: BRONZE, align: 'center', family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '2px',
  });
  drawText(amountText, pageWidth / 2, y + 72, { size: 38, weight: 700, color: CHARCOAL, align: 'center' });
  y += 148;

  // Crisp QR frame with charcoal border
  const frameSize = 470;
  const frameX = (pageWidth - frameSize) / 2;
  ctx.fillStyle = WHITE;
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(frameX, y, frameSize, frameSize, 20);
  ctx.fill();
  ctx.stroke();
  if (qrImg) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrImg, frameX + 26, y + 26, frameSize - 52, frameSize - 52);
    ctx.imageSmoothingEnabled = true;
  }
  y += frameSize + 44;

  // UPI ID box
  ctx.fillStyle = CREAM;
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(boxX, y, boxW, 78, 12);
  ctx.fill();
  ctx.stroke();
  drawText('UPI ID', pageWidth / 2, y + 24, {
    size: 12.5, weight: 700, color: BRONZE, align: 'center', family: '"Montserrat", "DM Sans", sans-serif', letterSpacing: '2px',
  });
  drawText(upiId || '—', pageWidth / 2, y + 52, { size: 22, weight: 700, color: CHARCOAL, align: 'center', maxWidth: boxW - 32 });
  y += 116;

  // Instructions
  drawText('Scan this QR code with Google Pay, PhonePe, Paytm or any UPI app.', pageWidth / 2, y, {
    size: 18, weight: 500, color: SUBTLE, align: 'center',
  });
  y += 30;
  drawText('After payment, share the screenshot or 12-digit UTR reference with Vision Space.', pageWidth / 2, y, {
    size: 16, weight: 400, color: MUTED, align: 'center',
  });

  drawFooter(now);

  const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!image) throw new Error('PDF preview is unavailable.');
  return imagePdf(image);
}
