const zlib = require('zlib');

function unescapeXml(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

function colRefToIndex(ref) {
  const letters = (ref.match(/^[A-Z]+/i) || ['A'])[0].toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function unzipEntries(buf) {
  const entries = new Map();
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error('Некорректный ZIP/XLSX архив');

  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);

    const fileName = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen);
    ptr += 46 + nameLen + extraLen + commentLen;

    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compData = buf.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries.set(fileName, compData.toString('utf8'));
    } else if (method === 8) {
      entries.set(fileName, zlib.inflateRawSync(compData).toString('utf8'));
    }
  }
  return entries;
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const list = [];
  const siRegex = /<si[^>]*>([\s\S]*?)<\/si>/gi;
  let m;
  while ((m = siRegex.exec(xml)) !== null) {
    const tParts = [];
    const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/gi;
    let tm;
    while ((tm = tRegex.exec(m[1])) !== null) {
      tParts.push(unescapeXml(tm[1]));
    }
    list.push(tParts.join(''));
  }
  return list;
}

function parseXlsxBuffer(buf) {
  const entries = unzipEntries(buf);
  const sharedStrings = parseSharedStrings(entries.get('xl/sharedStrings.xml'));

  let sheetXml = entries.get('xl/worksheets/sheet1.xml');
  if (!sheetXml) {
    for (const [k, v] of entries.entries()) {
      if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(k)) {
        sheetXml = v;
        break;
      }
    }
  }
  if (!sheetXml) throw new Error('Лист с данными не найден в XLSX');

  const rows = [];
  const rowRegex = /<row[^>]*>([\s\S]*?)<\/row>/gi;
  let rm;
  while ((rm = rowRegex.exec(sheetXml)) !== null) {
    const cols = [{ title: '', desc: '' }, { text: '' }, { price: '', old: '' }, { qty: '' }];
    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/gi;
    let cm;
    while ((cm = cellRegex.exec(rm[1])) !== null) {
      const attrs = cm[1];
      const inner = cm[2];
      const rMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
      const tMatch = attrs.match(/\bt="([^"]+)"/i);
      const colIdx = rMatch ? colRefToIndex(rMatch[1]) : 0;
      if (colIdx > 3) continue;

      const type = tMatch ? tMatch[1] : '';
      let val = '';

      if (type === 's') {
        const vMatch = inner.match(/<v[^>]*>(\d+)<\/v>/i);
        val = vMatch ? (sharedStrings[Number(vMatch[1])] || '') : '';
      } else if (type === 'inlineStr') {
        const tParts = [];
        const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/gi;
        let tm;
        while ((tm = tRegex.exec(inner)) !== null) {
          tParts.push(unescapeXml(tm[1]));
        }
        val = tParts.join('');
      } else {
        const vMatch = inner.match(/<v[^>]*>([\s\S]*?)<\/v>/i);
        val = vMatch ? unescapeXml(vMatch[1]) : '';
      }

      const lines = val.split(/\r?\n/);
      if (colIdx === 0) {
        cols[0] = { title: lines[0] || '', desc: lines.slice(1).join('\n') || '' };
      } else if (colIdx === 1) {
        cols[1] = { text: val };
      } else if (colIdx === 2) {
        cols[2] = { price: lines[0] || '', old: lines[1] || '' };
      } else if (colIdx === 3) {
        cols[3] = { qty: val };
      }
    }

    rows.push({
      tpl: 'default',
      header: rows.length === 0,
      cols
    });
  }

  return {
    title: 'Импорт XLSX',
    updatedAt: Date.now(),
    rows: rows.length ? rows : [{ tpl: 'default', header: false, cols: [{ title: '', desc: '' }, { text: '' }, { price: '0', old: '' }, { qty: '1' }] }]
  };
}

module.exports = { parseXlsxBuffer };
