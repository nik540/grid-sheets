const fs = require('fs');
const path = require('path');

let SHEETS_DIR = '';
let BACKUPS_DIR = '';
const lastBackupTime = new Map();
const BACKUP_INTERVAL_MS = 60 * 1000;
const MAX_BACKUPS_PER_DOC = 25;

function sanitizeId(id) {
  return String(id || 'default').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'default';
}

function getSheetPath(docId) {
  return path.join(SHEETS_DIR, `${sanitizeId(docId)}.json`);
}

function getBackupDir(docId) {
  return path.join(BACKUPS_DIR, sanitizeId(docId));
}

function defaultDocTemplate(title = 'Таблица 1') {
  return {
    title,
    updatedAt: Date.now(),
    rows: [
      {
        tpl: 'default',
        header: true,
        cols: [
          { title: 'Наименование', desc: 'Подзаголовок' },
          { text: 'Заметка' },
          { price: 'Цена', old: '' },
          { qty: 'Кол-во' }
        ]
      },
      {
        tpl: 'default',
        header: false,
        cols: [
          { title: 'Пример позиции', desc: 'Описание элемента' },
          { text: 'В наличии' },
          { price: '1500', old: '1800' },
          { qty: '1' }
        ]
      }
    ]
  };
}

function init(rootDir) {
  SHEETS_DIR = path.join(rootDir, 'sheets');
  BACKUPS_DIR = path.join(rootDir, 'backups');

  if (!fs.existsSync(SHEETS_DIR)) fs.mkdirSync(SHEETS_DIR, { recursive: true });
  if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });

  const files = fs.readdirSync(SHEETS_DIR).filter(f => f.endsWith('.json'));
  if (files.length === 0) {
    const defPath = getSheetPath('default');
    fs.writeFileSync(defPath, JSON.stringify(defaultDocTemplate('Таблица 1'), null, 2), 'utf8');
  }
}

function listDocs() {
  if (!fs.existsSync(SHEETS_DIR)) return [];
  const files = fs.readdirSync(SHEETS_DIR).filter(f => f.endsWith('.json'));
  const docs = files.map(file => {
    const id = file.replace(/\.json$/, '');
    const fullPath = path.join(SHEETS_DIR, file);
    try {
      const stat = fs.statSync(fullPath);
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      return {
        id,
        title: parsed.title || id,
        updatedAt: parsed.updatedAt || stat.mtimeMs
      };
    } catch (e) {
      return { id, title: id, updatedAt: 0 };
    }
  });
  return docs.sort((a, b) => (a.id === 'default' ? -1 : b.id === 'default' ? 1 : a.id.localeCompare(b.id)));
}

function createDoc(title, initialData) {
  const id = `doc_${Date.now().toString(36)}`;
  const doc = initialData && Array.isArray(initialData.rows)
    ? { ...initialData, title: title || initialData.title || 'Новая таблица', updatedAt: Date.now() }
    : defaultDocTemplate(title || 'Новая таблица');
  fs.writeFileSync(getSheetPath(id), JSON.stringify(doc, null, 2), 'utf8');
  return { id, doc };
}

function deleteDoc(docId) {
  const safeId = sanitizeId(docId);
  const filePath = getSheetPath(safeId);
  if (!fs.existsSync(filePath)) return false;

  createBackupIfNeeded(safeId, true);
  fs.unlinkSync(filePath);
  return true;
}

function loadRaw(docId, callback) {
  const filePath = getSheetPath(docId);
  fs.readFile(filePath, 'utf8', callback);
}

function formatTimestamp() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

function createBackupIfNeeded(docId, force = false) {
  const safeId = sanitizeId(docId);
  const filePath = getSheetPath(safeId);
  if (!fs.existsSync(filePath)) return;

  const now = Date.now();
  const prev = lastBackupTime.get(safeId) || 0;
  if (!force && now - prev < BACKUP_INTERVAL_MS) return;

  const bDir = getBackupDir(safeId);
  if (!fs.existsSync(bDir)) fs.mkdirSync(bDir, { recursive: true });

  const backupFile = path.join(bDir, `${formatTimestamp()}.json`);
  try {
    fs.copyFileSync(filePath, backupFile);
    lastBackupTime.set(safeId, now);

    const existing = fs.readdirSync(bDir).filter(f => f.endsWith('.json')).sort();
    while (existing.length > MAX_BACKUPS_PER_DOC) {
      const oldest = existing.shift();
      fs.unlinkSync(path.join(bDir, oldest));
    }
  } catch (e) {}
}

function saveAtomically(docId, parsedObj, formattedStr, callback) {
  const safeId = sanitizeId(docId);
  createBackupIfNeeded(safeId, false);

  const filePath = getSheetPath(safeId);
  const tmpPath = `${filePath}.tmp`;

  fs.writeFile(tmpPath, formattedStr, 'utf8', err => {
    if (err) return callback(err);
    fs.rename(tmpPath, filePath, renameErr => {
      if (renameErr) return callback(renameErr);
      callback(null, safeId);
    });
  });
}

function listBackups(docId) {
  const bDir = getBackupDir(docId);
  if (!fs.existsSync(bDir)) return [];
  return fs.readdirSync(bDir).filter(f => f.endsWith('.json')).sort().reverse();
}

function restoreBackup(docId, backupName) {
  const safeId = sanitizeId(docId);
  const safeBackup = path.basename(backupName);
  const backupPath = path.join(getBackupDir(safeId), safeBackup);
  if (!fs.existsSync(backupPath)) return null;

  createBackupIfNeeded(safeId, true);
  const content = fs.readFileSync(backupPath, 'utf8');
  const parsed = JSON.parse(content);
  parsed.updatedAt = Date.now();
  fs.writeFileSync(getSheetPath(safeId), JSON.stringify(parsed, null, 2), 'utf8');
  return parsed;
}

module.exports = {
  init,
  sanitizeId,
  getSheetPath,
  listDocs,
  createDoc,
  deleteDoc,
  loadRaw,
  saveAtomically,
  listBackups,
  restoreBackup
};
