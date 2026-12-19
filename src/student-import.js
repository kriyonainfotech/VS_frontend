function readCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (quoted || !cell) {
        quoted = !quoted;
      } else {
        throw new Error('The CSV contains an invalid quote.');
      }
    } else if (!quoted && character === ',') {
      row.push(cell);
      cell = '';
    } else if (!quoted && (character === '\n' || character === '\r')) {
      rows.push([...row, cell]);
      row = [];
      cell = '';
      if (character === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error('The CSV has an unclosed quoted cell.');
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

async function readWorkbook(file) {
  const data = new DataView(await file.arrayBuffer());
  let footer = data.byteLength - 22;
  const earliest = Math.max(0, footer - 65535);
  while (footer >= earliest && data.getUint32(footer, true) !== 0x06054b50) footer -= 1;
  if (footer < earliest) throw new Error('Choose a valid .xlsx workbook.');
  const decoder = new TextDecoder();
  const slice = (offset, length) => new Uint8Array(data.buffer, offset, length);
  const entries = new Map();
  let offset = data.getUint32(footer + 16, true);
  for (let index = 0; index < data.getUint16(footer + 10, true); index += 1) {
    if (data.getUint32(offset, true) !== 0x02014b50) throw new Error('The workbook ZIP directory is invalid.');
    const nameLength = data.getUint16(offset + 28, true);
    entries.set(decoder.decode(slice(offset + 46, nameLength)), offset);
    offset += 46 + nameLength + data.getUint16(offset + 30, true) + data.getUint16(offset + 32, true);
  }

  async function xml(path) {
    const entry = entries.get(path);
    if (entry === undefined) throw new Error('A required workbook file is missing.');
    if (data.getUint32(entry + 24, true) > 5_000_000) throw new Error('The worksheet is too large.');
    const header = data.getUint32(entry + 42, true);
    const start = header + 30 + data.getUint16(header + 26, true) + data.getUint16(header + 28, true);
    const bytes = slice(start, data.getUint32(entry + 20, true));
    const method = data.getUint16(entry + 10, true);
    if (method !== 0 && method !== 8) throw new Error('The workbook uses unsupported compression.');
    const stream = new Blob([bytes]).stream();
    const content = method === 0 ? stream : stream.pipeThrough(new DecompressionStream('deflate-raw'));
    let size = 0;
    const limited = content.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > 5_000_000) throw new Error('The worksheet is too large.');
        controller.enqueue(chunk);
      },
    }));
    const document = new DOMParser().parseFromString(await new Response(limited).text(), 'application/xml');
    if (document.querySelector('parsererror')) throw new Error('The workbook contains invalid XML.');
    return document;
  }

  const workbook = await xml('xl/workbook.xml');
  const firstSheet = workbook.getElementsByTagNameNS('*', 'sheet')[0];
  const relationshipId = firstSheet?.getAttributeNS(
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id',
  ) ?? firstSheet?.getAttribute('r:id');
  const relationships = await xml('xl/_rels/workbook.xml.rels');
  const relationship = [...relationships.getElementsByTagNameNS('*', 'Relationship')].find(
    (entry) => entry.getAttribute('Id') === relationshipId,
  );
  const target = relationship?.getAttribute('Target');
  if (!target) throw new Error('The workbook has no readable first worksheet.');
  const sheetPath = new URL(target, 'https://workbook.invalid/xl/').pathname.slice(1);
  const worksheet = await xml(sheetPath);
  const textOf = (element) => [...element.getElementsByTagNameNS('*', 't')].map(({ textContent }) => textContent).join('');
  const shared = entries.has('xl/sharedStrings.xml')
    ? [...(await xml('xl/sharedStrings.xml')).getElementsByTagNameNS('*', 'si')].map(textOf) : [];
  return [...worksheet.getElementsByTagNameNS('*', 'row')].map((line) => {
    const row = [];
    for (const cell of line.getElementsByTagNameNS('*', 'c')) {
      const letters = cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
      const column = letters ? [...letters].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1 : row.length;
      const value = cell.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? '';
      const type = cell.getAttribute('t');
      row[column] = type === 's' ? shared[Number(value)] ?? '' : type === 'inlineStr' ? textOf(cell) : value;
    }
    return row;
  });
}

export async function parseStudentImport(file) {
  if (file.size > 5_000_000) throw new Error('Choose a file under 5 MB.');
  const filename = file.name.toLowerCase();
  if (!filename.endsWith('.csv') && !filename.endsWith('.xlsx')) throw new Error('Choose a CSV or .xlsx file.');
  const rows = filename.endsWith('.xlsx') ? await readWorkbook(file) : readCsv(await file.text());
  const [header, ...data] = rows;
  const columns = header?.map((value) => value?.trim().toLowerCase()) ?? [];
  const nameColumn = columns.findIndex((value) => ['name', 'full name'].includes(value));
  const emailColumn = columns.findIndex((value) => ['email', 'google email'].includes(value));
  const phoneColumn = columns.findIndex((value) => ['phone', 'mobile', 'mobile number'].includes(value));
  if (nameColumn < 0 || emailColumn < 0) throw new Error('The first row must include Name and Email columns.');
  const records = data.map((row, index) => ({
    row: index + 2,
    name: row[nameColumn]?.trim() ?? '',
    email: row[emailColumn]?.trim() ?? '',
    phone: row[phoneColumn]?.trim() ?? '',
  })).filter(({ name, email, phone }) => name || email || phone);
  if (!records.length) throw new Error('Add at least one student below the header.');
  return records;
}
