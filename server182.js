const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;
const DATA_FILE = path.join(ROOT_DIR, 'data.json');
const TEMP_FILE = path.join(ROOT_DIR, 'data.json.tmp');
const BACKUP_DIR = path.join(ROOT_DIR, 'backups');

if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

// Вспомогательная функция отправки JSON-ответа
function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

// Безопасная атомарная запись на диск Android
function saveTableAtomically(jsonString, callback) {
  // 1. Делаем резервную копию предыдущего файла, если он существует
  if (fs.existsSync(DATA_FILE)) {
    const backupFile = path.join(BACKUP_DIR, 'data.backup.json');
    try {
      fs.copyFileSync(DATA_FILE, backupFile);
    } catch (e) {}
  }

  // 2. Пишем во временный файл и заменяем основной
  fs.writeFile(TEMP_FILE, jsonString, 'utf8', err => {
    if (err) return callback(err);
    fs.rename(TEMP_FILE, DATA_FILE, callback);
  });
}

const server = http.createServer((req, res) => {
  const cleanUrl = req.url.split('?')[0];

  // --- API 1: Проверка связи с сервером ---
  if (req.method === 'GET' && cleanUrl === '/api/ping') {
    return sendJson(res, 200, { status: 'online', time: Date.now() });
  }

  // --- API 2: Загрузка таблицы с диска ---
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

  // --- API 3: Сохранение таблицы на диск ---
  if (req.method === 'POST' && cleanUrl === '/api/save') {
    let body = '';
    let size = 0;

    req.on('data', chunk => {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) { // Лимит 10 МБ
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

  // --- API 4: Скачивание файла data.json напрямую ---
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

  // --- Статика: отдача HTML, CSS, JS ---
  const relPath = cleanUrl === '/' ? 'index182.html' : path.normalize(cleanUrl).replace(/^(\.\.[\/\\])+/, '').replace(/^\/+/, '');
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

// Вывод локального и сетевого IP при запуске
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
