const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const storage = require('./server/storage');
const { buildStaticHtml } = require('./server/export-html');
const { buildXlsxBuffer } = require('./server/export-xlsx');
const { parseXlsxBuffer } = require('./server/import-xlsx');

const PORT = 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

storage.init(ROOT_DIR);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, callback) {
  let body = '';
  let size = 0;
  req.on('data', chunk => {
    size += chunk.length;
    if (size > 10 * 1024 * 1024) {
      req.destroy();
      return;
    }
    body += chunk;
  });
  req.on('end', () => {
    try {
      callback(null, body ? JSON.parse(body) : {});
    } catch (e) {
      callback(e);
    }
  });
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const cleanUrl = parsedUrl.pathname;
  const docId = parsedUrl.searchParams.get('doc') || 'default';

  if (req.method === 'GET' && cleanUrl === '/api/ping') {
    return sendJson(res, 200, { status: 'online', time: Date.now() });
  }

  // 1. Список всех таблиц
  if (req.method === 'GET' && cleanUrl === '/api/docs') {
    return sendJson(res, 200, { docs: storage.listDocs() });
  }

  // 2. Создание новой таблицы
  if (req.method === 'POST' && cleanUrl === '/api/docs/create') {
    return readJsonBody(req, (err, data) => {
      if (err) return sendJson(res, 400, { error: 'invalid_json' });
      const created = storage.createDoc(data.title, data.initialData);
      return sendJson(res, 200, { ok: true, id: created.id, doc: created.doc });
    });
  }

  // 3. Удаление таблицы
  if (req.method === 'POST' && cleanUrl === '/api/docs/delete') {
    return readJsonBody(req, (err, data) => {
      if (err || !data.id) return sendJson(res, 400, { error: 'missing_id' });
      const ok = storage.deleteDoc(data.id);
      return sendJson(res, ok ? 200 : 404, { ok });
    });
  }

  // 4. Список сохранённых копий (бэкапов) для документа
  if (req.method === 'GET' && cleanUrl === '/api/backups') {
    return sendJson(res, 200, { backups: storage.listBackups(docId) });
  }

  // 5. Восстановление из резервной копии
  if (req.method === 'POST' && cleanUrl === '/api/backups/restore') {
    return readJsonBody(req, (err, data) => {
      if (err || !data.docId || !data.backupName) {
        return sendJson(res, 400, { error: 'missing_params' });
      }
      const restored = storage.restoreBackup(data.docId, data.backupName);
      if (!restored) return sendJson(res, 404, { error: 'backup_not_found' });
      return sendJson(res, 200, { ok: true, doc: restored });
    });
  }

  // 6. Загрузка конкретной таблицы
  if (req.method === 'GET' && cleanUrl === '/api/load') {
    storage.loadRaw(docId, (err, raw) => {
      if (err) {
        const docs = storage.listDocs();
        if (docs.length > 0) {
          return storage.loadRaw(docs[0].id, (e2, raw2) => {
            if (e2) return sendJson(res, 404, { error: 'not_found' });
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
            res.end(raw2);
          });
        }
        return sendJson(res, 404, { error: 'not_found' });
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(raw);
    });
    return;
  }

  // 7. Сохранение конкретной таблицы (с автопереименованием ID при смене заголовка)
  if (req.method === 'POST' && cleanUrl === '/api/save') {
    return readJsonBody(req, (err, parsed) => {
      if (err || !parsed || !Array.isArray(parsed.rows)) {
        return sendJson(res, 400, { error: 'invalid_schema' });
      }
      const formatted = JSON.stringify(parsed, null, 2);
      storage.saveAtomically(docId, parsed, formatted, (writeErr, finalDocId) => {
        if (writeErr) return sendJson(res, 500, { error: 'disk_write_error' });
        sendJson(res, 200, { ok: true, docId: finalDocId });
      });
    });
  }

  // 8. Экспорт JSON
  if (req.method === 'GET' && cleanUrl === '/api/export') {
    const safeId = storage.sanitizeId(docId);
    storage.loadRaw(safeId, (err, raw) => {
      if (err) return sendJson(res, 404, { error: 'no_data_file' });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeId}.json"`
      });
      res.end(raw);
    });
    return;
  }

  // 9. Экспорт в статический HTML без JS (одной или всех таблиц из карусели)
  if (req.method === 'GET' && cleanUrl === '/api/export-html') {
    try {
      const exportAll = parsedUrl.searchParams.get('all') === '1';
      if (exportAll) {
        const allDocs = storage.listDocs();
        const files = allDocs.length
          ? allDocs.map(d => storage.getSheetPath(d.id))
          : [storage.getSheetPath(docId)];
        const staticHtml = buildStaticHtml(ROOT_DIR, files, 'Все таблицы');
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': 'attachment; filename="all-sheets.html"'
        });
        res.end(staticHtml);
      } else {
        const dataFile = storage.getSheetPath(docId);
        const staticHtml = buildStaticHtml(ROOT_DIR, dataFile);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': `attachment; filename="${storage.sanitizeId(docId)}.html"`
        });
        res.end(staticHtml);
      }
    } catch (e) {
      sendJson(res, 500, { error: 'export_html_failed', details: e.message });
    }
    return;
  }

  // 10. Экспорт в Excel (.xlsx)
  if (req.method === 'GET' && cleanUrl === '/api/export-xlsx') {
    try {
      const dataFile = storage.getSheetPath(docId);
      const xlsxBuf = buildXlsxBuffer(dataFile);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${storage.sanitizeId(docId)}.xlsx"`,
        'Content-Length': xlsxBuf.length
      });
      res.end(xlsxBuf);
    } catch (e) {
      sendJson(res, 500, { error: 'export_xlsx_failed', details: e.message });
    }
    return;
  }

  // 11. Импорт из Excel (.xlsx)
  if (req.method === 'POST' && cleanUrl === '/api/import-xlsx') {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 15 * 1024 * 1024) {
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const fileBuf = Buffer.concat(chunks);
        const importedData = parseXlsxBuffer(fileBuf);
        sendJson(res, 200, importedData);
      } catch (e) {
        sendJson(res, 400, { error: 'import_xlsx_failed', details: e.message });
      }
    });
    return;
  }

  // Раздача статических файлов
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
  console.log(`Папка таблиц: ${path.join(ROOT_DIR, 'sheets')}`);
  console.log('=========================================');
});
