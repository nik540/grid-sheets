const fs = require('fs');
const { createZipBuffer } = require('./zip');

// Очистка HTML-тегов и экранирование спецсимволов для XML
function cleanCellText(val) {
  let str = '';
  if (val !== undefined && val !== null) {
    str = typeof val === 'object' ? Object.values(val).filter(Boolean).join(' ') : String(val);
  }
  str = str
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/div>|<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .trim();

  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Генерация бинарного буфера Excel (.xlsx) с sharedStrings.xml для Google Таблиц
function buildXlsxBuffer(dataFile) {
  const rawData = fs.existsSync(dataFile)
    ? JSON.parse(fs.readFileSync(dataFile, 'utf8'))
    : { title: 'Таблица', rows: [] };

  const sharedStrings = [];
  const stringMap = new Map();
  let totalStringRefs = 0;

  function addSharedString(val) {
    const clean = cleanCellText(val);
    totalStringRefs++;
    if (stringMap.has(clean)) {
      return stringMap.get(clean);
    }
    const idx = sharedStrings.length;
    sharedStrings.push(clean);
    stringMap.set(clean, idx);
    return idx;
  }

  const sheetRowsXml = [];
  const mergeCellsXml = [];
  let rowNum = 1;

  // Строка 1: Название таблицы (объединение A1:B1)
  const titleIdx = addSharedString(rawData.title || 'Таблица');
  sheetRowsXml.push(
    `<row r="${rowNum}" ht="26" customHeight="1">` +
    `<c r="A${rowNum}" s="1" t="s"><v>${titleIdx}</v></c>` +
    `<c r="B${rowNum}" s="1"/>` +
    `</row>`
  );
  mergeCellsXml.push(`<mergeCell ref="A${rowNum}:B${rowNum}"/>`);
  rowNum++;

  // Строки данных
  (rawData.rows || []).forEach(row => {
    const isHeader = row.tpl === 'header';
    const idx0 = addSharedString(row.cols ? row.cols[0] : '');

    if (isHeader) {
      sheetRowsXml.push(
        `<row r="${rowNum}" ht="22" customHeight="1">` +
        `<c r="A${rowNum}" s="2" t="s"><v>${idx0}</v></c>` +
        `<c r="B${rowNum}" s="2"/>` +
        `</row>`
      );
      mergeCellsXml.push(`<mergeCell ref="A${rowNum}:B${rowNum}"/>`);
    } else {
      const idx1 = addSharedString(row.cols ? row.cols[1] : '');
      sheetRowsXml.push(
        `<row r="${rowNum}">` +
        `<c r="A${rowNum}" s="3" t="s"><v>${idx0}</v></c>` +
        `<c r="B${rowNum}" s="3" t="s"><v>${idx1}</v></c>` +
        `</row>`
      );
    }
    rowNum++;
  });

  const mergesBlock = mergeCellsXml.length
    ? `<mergeCells count="${mergeCellsXml.length}">${mergeCellsXml.join('')}</mergeCells>`
    : '';

  // Полные стандартные пространства имён ECMA-376 / OpenXML
  const NS_BASE = 'http://' + 'schemas.openxmlformats.org';
  const URI_TYPES = `${NS_BASE}/package/2006/content-types`;
  const URI_RELS = `${NS_BASE}/package/2006/relationships`;
  const URI_DOC = `${NS_BASE}/officeDocument/2006/relationships`;
  const URI_MAIN = `${NS_BASE}/spreadsheetml/2006/main`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="${URI_TYPES}">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${URI_RELS}">
  <Relationship Id="rId1" Type="${URI_DOC}/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="${URI_MAIN}" xmlns:r="${URI_DOC}">
  <sheets>
    <sheet name="Таблица" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${URI_RELS}">
  <Relationship Id="rId1" Type="${URI_DOC}/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="${URI_DOC}/styles" Target="styles.xml"/>
  <Relationship Id="rId3" Type="${URI_DOC}/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

  const sharedItemsXml = sharedStrings
    .map(str => `<si><t xml:space="preserve">${str}</t></si>`)
    .join('');

  const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="${URI_MAIN}" count="${totalStringRefs}" uniqueCount="${sharedStrings.length}">${sharedItemsXml}</sst>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${URI_MAIN}">
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF5E5373"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border/>
    <border>
      <left style="thin"><color rgb="FFDADCE0"/></left>
      <right style="thin"><color rgb="FFDADCE0"/></right>
      <top style="thin"><color rgb="FFDADCE0"/></top>
      <bottom style="thin"><color rgb="FFDADCE0"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="${URI_MAIN}">
  <cols>
    <col min="1" max="1" width="32" customWidth="1"/>
    <col min="2" max="2" width="48" customWidth="1"/>
  </cols>
  <sheetData>${sheetRowsXml.join('')}</sheetData>
  ${mergesBlock}
</worksheet>`;

  return createZipBuffer([
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: relsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/sharedStrings.xml', data: sharedStringsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml }
  ]);
}

module.exports = { buildXlsxBuffer };
