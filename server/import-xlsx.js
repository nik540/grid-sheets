const { extractZipEntries } = require('./zip');

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#xA;/gi, '\n')
    .replace(/&#10;/g, '\n');
}

// Парсинг буфера .xlsx в объект { title, rows }
function parseXlsxBuffer(xlsxBuf) {
  const entries = extractZipEntries(xlsxBuf);
  const sheetBuf = entries['xl/worksheets/sheet1.xml'];
  if (!sheetBuf) {
    throw new Error('Лист xl/worksheets/sheet1.xml не найден');
  }

  // 1. Чтение таблицы общих строк (sharedStrings.xml), если она есть
  const sharedStrings = [];
  if (entries['xl/sharedStrings.xml']) {
    const ssXml = entries['xl/sharedStrings.xml'].toString('utf8');
    const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/gi;
    let siMatch;
    while ((siMatch = siRegex.exec(ssXml)) !== null) {
      const tParts = [];
      const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/gi;
      let tMatch;
      while ((tMatch = tRegex.exec(siMatch[1])) !== null) {
        tParts.push(decodeXmlEntities(tMatch[1]));
      }
      sharedStrings.push(tParts.join(''));
    }
  }

  const sheetXml = sheetBuf.toString('utf8');

  // 2. Поиск объединённых строк (A2:B2 и т.д.) для определения заголовков
  const mergedRowNums = new Set();
  const mergeRegex = /<mergeCell\b[^>]*ref="A(\d+):B\1"[^>]*\/?>/gi;
  let mMatch;
  while ((mMatch = mergeRegex.exec(sheetXml)) !== null) {
    mergedRowNums.add(Number(mMatch[1]));
  }

  // 3. Разбор строк и ячеек колонок A и B
  const parsedRows = [];
  const rowRegex = /<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/gi;
  let rMatch;

  while ((rMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowIndex = Number(rMatch[1]);
    const rowInner = rMatch[2];
    const cols = { A: '', B: '' };

    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/gi;
    let cMatch;
    while ((cMatch = cellRegex.exec(rowInner)) !== null) {
      const attrs = cMatch[1];
      const cellBody = cMatch[2];

      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
      if (!refMatch) continue;
      const colLetter = refMatch[1].toUpperCase();
      if (colLetter !== 'A' && colLetter !== 'B') continue;

      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const cellType = typeMatch ? typeMatch[1] : '';

      let val = '';
      if (cellType === 's') {
        const vMatch = cellBody.match(/<v>(\d+)<\/v>/i);
        if (vMatch) val = sharedStrings[Number(vMatch[1])] || '';
      } else if (cellType === 'inlineStr') {
        const tMatch = cellBody.match(/<t\b[^>]*>([\s\S]*?)<\/t>/i);
        if (tMatch) val = decodeXmlEntities(tMatch[1]);
      } else {
        const vMatch = cellBody.match(/<v>([\s\S]*?)<\/v>/i);
        if (vMatch) val = decodeXmlEntities(vMatch[1]);
      }

      cols[colLetter] = val;
    }

    parsedRows.push({
      rowNum: rowIndex,
      isMerged: mergedRowNums.has(rowIndex),
      a: cols.A,
      b: cols.B
    });
  }

  if (!parsedRows.length) {
    return { title: 'Импортированная таблица', rows: [] };
  }

  // Первая строка (если A1:B1 объединены и колонка B пуста) считается заголовком документа
  let title = 'Импортированная таблица';
  let startIdx = 0;
  if (parsedRows[0].isMerged && !parsedRows[0].b) {
    title = parsedRows[0].a || title;
    startIdx = 1;
  }

  // Преобразование строк в шаблоны приложения
  const rows = [];
  let prevWasBlock = false;

  for (let i = startIdx; i < parsedRows.length; i++) {
    const r = parsedRows[i];
    const id = 'r_' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5);

    if (r.isMerged && !r.b) {
      rows.push({
        id,
        tpl: 'header',
        cols: [r.a],
        locked: false,
        lockedCols: {}
      });
      prevWasBlock = false;
    } else {
      rows.push({
        id,
        tpl: prevWasBlock ? 'darkblock-flat' : 'darkblock',
        cols: [{ text: r.a }, { text: r.b }],
        locked: false,
        lockedCols: {}
      });
      prevWasBlock = true;
    }
  }

  return { title, rows };
}

module.exports = { parseXlsxBuffer };
