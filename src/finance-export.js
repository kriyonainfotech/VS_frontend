const encoder = new TextEncoder();
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function xmlText(value) {
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const local = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [filename, text] of Object.entries(files)) {
    const name = encoder.encode(filename);
    const data = encoder.encode(text);
    const checksum = crc32(data);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(12, 0x21, true);
    header.setUint32(14, checksum, true);
    header.setUint32(18, data.length, true);
    header.setUint32(22, data.length, true);
    header.setUint16(26, name.length, true);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(14, 0x21, true);
    entry.setUint32(16, checksum, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);

    local.push(header.buffer, name, data);
    directory.push(entry.buffer, name);
    offset += header.byteLength + name.length + data.length;
    directorySize += entry.byteLength + name.length;
  }
  const footer = new DataView(new ArrayBuffer(22));
  footer.setUint32(0, 0x06054b50, true);
  footer.setUint16(8, directory.length / 2, true);
  footer.setUint16(10, directory.length / 2, true);
  footer.setUint32(12, directorySize, true);
  footer.setUint32(16, offset, true);
  return new Blob([...local, ...directory, footer.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function columnLabel(index) {
  let num = index + 1;
  let label = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    num = Math.floor((num - 1) / 26);
  }
  return label;
}

function sanitizeSheetName(name, fallback) {
  const cleaned = String(name || fallback).replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31);
  return cleaned || fallback;
}

function sheetXml(rows) {
  const widths = [];
  for (const row of rows) {
    for (const [column, value] of row.entries()) {
      const length = Array.from(String(value ?? '')).length;
      widths[column] = Math.min(60, Math.max(widths[column] ?? 12, length + 4));
    }
  }
  const columns = widths.map((width, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('');
  return `<worksheet xmlns="${spreadsheet}"><cols>${columns}</cols><sheetData>${rows.map((row, index) =>
    `<row r="${index + 1}">${row.map((value, column) => {
      const ref = columnLabel(column) + (index + 1);
      const cellStyle = index === 0 ? ' s="2"' : '';
      return typeof value === 'number' && Number.isFinite(value)
        ? `<c r="${ref}"${cellStyle}><v>${value}</v></c>`
        : `<c r="${ref}" s="${index === 0 ? 2 : 1}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value ?? '')}</t></is></c>`;
    }).join('')}</row>`).join('')}</sheetData></worksheet>`;
}

export function multiSheetWorkbook(sheets) {
  const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const normalized = sheets.map((sheet, index) => ({
    name: sanitizeSheetName(sheet.name, `Sheet${index + 1}`),
    rows: sheet.rows ?? [],
  }));
  const files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      normalized.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>',
    '_rels/.rels': `<Relationships xmlns="${packageRelationships}"><Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${spreadsheet}" xmlns:r="${relationships}"><sheets>` +
      normalized.map((sheet, index) => `<sheet name="${xmlText(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('') +
      '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packageRelationships}">` +
      normalized.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${relationships}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${normalized.length + 1}" Type="${relationships}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${spreadsheet}">` +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1EFE9"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1"/></xf>' +
      '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  };
  normalized.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = sheetXml(sheet.rows);
  });
  return zip(files);
}

export function financeWorkbook(summary, transactions) {
  return multiSheetWorkbook([
    { name: 'Summary', rows: summary },
    { name: 'Transactions', rows: transactions },
  ]);
}

export function downloadWorkbook(filename, sheets) {
  const url = URL.createObjectURL(multiSheetWorkbook(sheets));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename + '.xlsx';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadFinanceWorkbook(filename, summary, transactions) {
  downloadWorkbook(filename, [
    { name: 'Summary', rows: summary },
    { name: 'Transactions', rows: transactions },
  ]);
}
