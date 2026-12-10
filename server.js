// Подключение встроенных модулей Node.js (без внешних зависимостей)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Конфигурация сервера и путей к файлам базы данных
const PORT = 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;
const DATA_FILE = path.join(ROOT_DIR, 'data.json');
const TEMP_FILE = path.join(ROOT_DIR, 'data.json.tmp');
const BACKUP_DIR = path.join(ROOT_DIR, 'backups');

// Создание папки для резервных копий при её отсутствии
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

// Сопоставление расширений файлов с MIME-типами для браузера
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

// Вспомогательная функция отправки JSON-ответа без кэширования
function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

// Атомарная запись данных на диск с предварительным бэкапом
function saveTableAtomically(jsonString, callback) {
  if (fs.existsSync(DATA_FILE)) {
    const backupFile = path.join(BACKUP_DIR, 'data.backup.json');
    try {
      fs.copyFileSync(DATA_FILE, backupFile);
    } catch (e) {}
  }

  fs.writeFile(TEMP_FILE, jsonString, 'utf8', err => {
    if (err) return callback(err);
    fs.rename(TEMP_FILE, DATA_FILE, callback);
  });
}

// Сборка автономного статического HTML+CSS файла без JavaScript
function buildStaticHtml(themeId) {
  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  const rawData = fs.existsSync(DATA_FILE)
    ? JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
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
  const themeAttr = themeId === 'dark' ? ' data-theme="dark"' : '';

  return `<!DOCTYPE html>
<html lang="ru"${themeAttr}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
${styleCss}
${tplStyles}
body { padding-bottom: 24px; }
.bottom-bar, .overlay, .menu, .mode-badge { display: none !important; }
  </style>
</head>
<body>
  <div class="top-bar">
    <div id="doc-title">${rawData.title || 'Таблица'}</div>
  </div>
  <div class="grid-table">
${renderedRows}
  </div>
</body>
</html>`;
}

// Основной HTTP-сервер: обработка API-запросов и раздача файлов
const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const cleanUrl = parsedUrl.pathname;

  if (req.method === 'GET' && cleanUrl === '/api/ping') {
    return sendJson(res, 200, { status: 'online', time: Date.now() });
  }

  if (req.method === 'GET' && cleanUrl === '/api/load') {
    fs.readFile(DATA_FILE, 'utf8', (err, raw) => {
      if (err) return sendJson(res, 404, { error: 'not_found' });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(raw);
    });
    return;
  }

  if (req.method === 'POST' && cleanUrl === '/api/save') {
    let body = '';
    let size = 0;

    req.on('data', chunk => {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) {
        res.writeHead(413);
        res.end('Payload Too Large');
        req.destroy();
        return;
      }
      body += chunk;
    });

    req.on('end', () => {
      try {
        const parsed = JSON.parse(body);
        if (!parsed || !Array.isArray(parsed.rows)) {
          return sendJson(res, 400, { error: 'invalid_schema' });
        }

        const formatted = JSON.stringify(parsed, null, 2);
        saveTableAtomically(formatted, err => {
          if (err) return sendJson(res, 500, { error: 'disk_write_error' });
          sendJson(res, 200, { ok: true, savedAt: new Date().toISOString() });
        });
      } catch (e) {
        sendJson(res, 400, { error: 'invalid_json' });
      }
    });
    return;
  }

  if (req.method === 'GET' && cleanUrl === '/api/export') {
    fs.readFile(DATA_FILE, 'utf8', (err, raw) => {
      if (err) return sendJson(res, 404, { error: 'no_data_file' });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="table-backup.json"'
      });
      res.end(raw);
    });
    return;
  }

  if (req.method === 'GET' && cleanUrl === '/api/export-html') {
    try {
      const themeParam = parsedUrl.searchParams.get('theme') || 'light';
      const staticHtml = buildStaticHtml(themeParam);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': 'attachment; filename="table-static.html"'
      });
      res.end(staticHtml);
    } catch (e) {
      sendJson(res, 500, { error: 'export_html_failed', details: e.message });
    }
    return;
  }

  const relPath = cleanUrl === '/' ? 'index.html' : path.normalize(cleanUrl).replace(/^(\.\.[\/\\])+/, '').replace(/^\/+/, '');
  const filePath = path.join(ROOT_DIR, relPath);
  const ext = path.extname(filePath);

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404: Файл не найден');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

server.listen(PORT, HOST, () => {
  console.log('=========================================');
  console.log(`Таблица запущена на Android!`);
  console.log(`На телефоне: http://localhost:${PORT}`);
  console.log(`По Wi-Fi:    http://${getLocalIp()}:${PORT}`);
  console.log(`Файл базы:   ${DATA_FILE}`);
  console.log('=========================================');
});
