const fs = require('fs');
const path = require('path');

// Сборка чистого статического HTML файла строго по структуре html>body>.main>.container>...
function buildStaticHtml(rootDir, dataFile) {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const rawData = fs.existsSync(dataFile)
    ? JSON.parse(fs.readFileSync(dataFile, 'utf8'))
    : { title: 'Таблица', rows: [] };

  const tplStyleMatch = indexHtml.match(/<style id="template-styles">([\s\S]*?)<\/style>/i);
  const tplStyles = tplStyleMatch ? tplStyleMatch[1] : '';

  const templates = {};
  const tplRegex = /<template[^>]*data-tpl="([^"]+)"[^>]*>([\s\S]*?)<\/template>/gi;
  let match;
  while ((match = tplRegex.exec(indexHtml)) !== null) {
    templates[match[1]] = match[2].trim();
  }
  const defaultTplKey = Object.keys(templates)[0];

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
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html {
      font-size: 14px;
      overflow-wrap: anywhere;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: grid;
      justify-items: stretch;
      align-items: stretch;
      justify-content: stretch;
      align-content: stretch;
      min-height: 92vh;
      grid-template-rows: auto 1fr auto;
    }
    .main {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(100vmin, 100vh);
      overflow-x: auto;
      scroll-snap-type: x mandatory;
    }
    .container {
      background-color: #eee;
      scroll-snap-align: center;
      overflow-y: auto;
      height: 92vh;
      border: 1px dashed #ece89d;
    }
    .sub-el {
      white-space: pre-wrap;
      word-break: break-word;
      max-width: 100%;
    }
${tplStyles}
  </style>
</head>
<body>
  <div class="main">
    <div class="container">
${renderedRows}
    </div>
  </div>
</body>
</html>`;
}

module.exports = { buildStaticHtml };
