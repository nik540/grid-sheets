const fs = require('fs');
const path = require('path');

// Сборка чистого статического HTML файла только со стилями таблицы и шаблонов (без стилей интерфейса приложения)
function buildStaticHtml(rootDir, dataFile) {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const rawData = fs.existsSync(dataFile)
    ? JSON.parse(fs.readFileSync(dataFile, 'utf8'))
    : { title: 'Таблица', rows: [] };

  // Извлечение только пользовательских стилей шаблонов страницы (<style id="template-styles">)
  const tplStyleMatch = indexHtml.match(/<style id="template-styles">([\s\S]*?)<\/style>/i);
  const tplStyles = tplStyleMatch ? tplStyleMatch[1] : '';

  // Парсинг HTML-шаблонов строк
  const templates = {};
  const tplRegex = /<template[^>]*data-tpl="([^"]+)"[^>]*>([\s\S]*?)<\/template>/gi;
  let match;
  while ((match = tplRegex.exec(indexHtml)) !== null) {
    templates[match[1]] = match[2].trim();
  }
  const defaultTplKey = Object.keys(templates)[0];

  // Подстановка данных в шаблоны
  const renderedRows = (rawData.rows || []).map(row => {
    let rowHtml = templates[row.tpl] || templates[defaultTplKey] || '';

    rowHtml = rowHtml.replace(
      /(<div[^>]*class="[^"]*\bcell\b[^"]*"[^>]*data-col="(\d+)"[^>]*>)([\s\S]*?)(<\/div>\s*(?=<div[^>]*data-col=|$))/gi,
      (full, openTag, colStr, innerHtml, closeTag) => {
        const colIdx = Number(colStr);
        const colData = row.cols ? row.cols[colIdx] : undefined;

        if (/data-field="/i.test(innerHtml)) {
          const updatedInner = innerHtml.replace(
            /(<[^>]*data-field="([^"]+)"[^>]*>)([\s\S]*?)(<\/[^>]+>)/gi,
            (fFull, fOpen, fieldName, fDefault, fClose) => {
              const val = (colData && typeof colData === 'object' && colData[fieldName] !== undefined)
                ? colData[fieldName]
                : fDefault;
              return `${fOpen}${val}${fClose}`;
            }
          );
          return `${openTag}${updatedInner}${closeTag}`;
        }

        let val = innerHtml;
        if (colData !== undefined) {
          val = (typeof colData === 'object' && colData !== null)
            ? Object.values(colData).filter(Boolean).join(' ')
            : colData;
        }
        return `${openTag}${val}${closeTag}`;
      }
    );

    return rowHtml
      .replace(/\s*contenteditable="[^"]*"/gi, '')
      .replace(/\s*spellcheck="[^"]*"/gi, '');
  }).join('\n');

  const safeTitle = String(rawData.title || 'Таблица').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
    /* Базовая вёрстка самой таблицы (стили интерфейса приложения исключены) */
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #ffffff;
      color: #202124;
    }
    .grid-table {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      width: 100%;
    }
    .row-group {
      display: contents;
    }
    .cell {
      border-right: 1px solid #dadce0;
      border-bottom: 1px solid #dadce0;
      padding: 5px 6px;
      font-size: 14px;
      word-wrap: break-word;
      overflow-wrap: break-word;
      word-break: break-word;
      white-space: pre-wrap;
    }
    .row-group .cell:last-child {
      border-right: none;
    }
    .sub-el {
      min-width: 16px;
      min-height: 1.4em;
      word-wrap: break-word;
      overflow-wrap: break-word;
      word-break: break-word;
      white-space: pre-wrap;
    }

    /* Пользовательские стили шаблонов страницы */
${tplStyles}
  </style>
</head>
<body>
  <div class="grid-table">
${renderedRows}
  </div>
</body>
</html>`;
}

module.exports = { buildStaticHtml };
