const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Подключение серверных модулей
const storage = require('./server/storage');
const { buildStaticHtml } = require('./server/export-html');
const { buildXlsxBuffer } = require('./server/export-xlsx');

const PORT = 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;
const DATA_FILE = path.join(ROOT_DIR, 'data.json');

// Инициализация хранилища и папки резервных копий
storage.init(ROOT_DIR);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

// Отправка JSON-ответа без кэширования
function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

// Основной HTTP-сервер
const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const cleanUrl = parsedUrl.pathname;

  // 1. Проверка статуса сервера
  if (req.method === 'GET' && cleanUrl === '/api/ping') {
    return sendJson(res, 200, { status: 'online', time: Date.now() });
  }

  // 2. Загрузка базы данных с диска
  if (req.method === 'GET' && cleanUrl === '/api/load') {
    storage.loadRaw((err, raw) => {
      if (err) return sendJson(res, 404, { error: 'not_found' });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(raw);
    });
    return;
  }

  // 3. Сохранение базы данных на диск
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
        storage.saveAtomically(formatted, err => {
          if (err) return sendJson(res, 500, { error: 'disk_write_error' });
          sendJson(res, 200, { ok: true, savedAt: new Date().toISOString() });
        });
      } catch (e) {
        sendJson(res, 400, { error: 'invalid_json' });
      }
    });
    return;
  }

  // 4. Скачивание файла базы JSON
  if (req.method === 'GET' && cleanUrl === '/api/export') {
    storage.loadRaw((err, raw) => {
      if (err) return sendJson(res, 404, { error: 'no_data_file' });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="table-backup.json"'
      });
      res.end(raw);
    });
    return;
  }

  // 5. Экспорт в статический HTML + CSS без JavaScript
  if (req.method === 'GET' && cleanUrl === '/api/export-html') {
    try {
      const themeParam = parsedUrl.searchParams.get('theme') || 'light';
      const staticHtml = buildStaticHtml(ROOT_DIR, DATA_FILE, themeParam);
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

  // 6. Экспорт в формат Excel (.xlsx)
  if (req.method === 'GET' && cleanUrl === '/api/export-xlsx') {
    try {
      const xlsxBuf = buildXlsxBuffer(DATA_FILE);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="table.xlsx"',
        'Content-Length': xlsxBuf.length
      });
      res.end(xlsxBuf);
    } catch (e) {
      sendJson(res, 500, { error: 'export_xlsx_failed', details: e.message });
    }
    return;
  }

  // 7. Раздача статических файлов фронтенда
  const relPath = cleanUrl === '/'
    ? 'index.html'
    : path.normalize(cleanUrl).replace(/^(\.\.[\/\\])+/, '').replace(/^\/+/, '');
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

// Определение локального IP-адреса в сети Wi-Fi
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
  console.log('Таблица запущена на Android!');
  console.log(`На телефоне: http://localhost:${PORT}`);
  console.log(`По Wi-Fi:    http://${getLocalIp()}:${PORT}`);
  console.log(`Файл базы:   ${DATA_FILE}`);
  console.log('=========================================');
});
