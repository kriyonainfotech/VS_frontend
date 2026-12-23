const pageWidth = 1000;
const pageHeight = 1414;
const margin = 70;
const contentWidth = pageWidth - margin * 2;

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

export async function createReceiptPdf(title, sections) {
  await Promise.all([
    document.fonts.load('600 22px "DM Sans"'),
    document.fonts.load('400 20px "DM Sans"'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = pageWidth;
  canvas.height = pageHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('PDF preview is unavailable.');
  const theme = getComputedStyle(document.documentElement);
  const color = (name) => theme.getPropertyValue('--vs-' + name).trim();
  const white = color('white');
  const ink = color('ink');
  const muted = color('muted');
  const cream = color('gold-soft');
  const border = color('line');

  function fill(color, x, y, width, height) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  }

  function text(value, x, y, width, size = 20, weight = 400, color = ink) {
    ctx.font = `${weight} ${size}px "DM Sans", sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(String(value), x, y, width);
  }

  ctx.textBaseline = 'middle';
  fill(white, 0, 0, pageWidth, pageHeight);
  const header = ctx.createLinearGradient(margin, margin, margin + contentWidth, margin + 135);
  header.addColorStop(0, white);
  header.addColorStop(1, cream);
  ctx.fillStyle = header;
  ctx.beginPath();
  ctx.roundRect(margin, margin, contentWidth, 135, 7);
  ctx.fill();
  ctx.strokeStyle = color('gold');
  ctx.stroke();
  text('Vision Space', margin + 28, margin + 47, contentWidth - 56, 40, 700);
  text(title, margin + 28, margin + 96, contentWidth - 56, 24, 400, muted);

  let top = margin + 165;
  const labelWidth = 345;
  for (const { heading, rows } of sections) {
    if (!rows.length) continue;
    fill(cream, margin, top, contentWidth, 42);
    ctx.strokeStyle = border;
    ctx.strokeRect(margin, top, contentWidth, 42);
    text(heading, margin + 15, top + 21, contentWidth - 30, 22, 700);
    top += 42;
    for (const [label, value] of rows) {
      fill(color('soft'), margin, top, labelWidth, 43);
      ctx.strokeRect(margin, top, contentWidth, 43);
      ctx.beginPath();
      ctx.moveTo(margin + labelWidth, top);
      ctx.lineTo(margin + labelWidth, top + 43);
      ctx.stroke();
      text(label, margin + 15, top + 21.5, labelWidth - 30, 20, 600);
      text(value, margin + labelWidth + 16, top + 21.5, contentWidth - labelWidth - 32);
      top += 43;
    }
    top += 26;
  }

  const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!image) throw new Error('PDF preview is unavailable.');
  return imagePdf(image);
}
