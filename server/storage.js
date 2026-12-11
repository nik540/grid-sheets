const fs = require('fs');
const path = require('path');

let rootDir = '';
let sheetsDir = '';
let backupsDir = '';

// Очистка имени файла от опасных символов (поддерживает кириллицу и латиницу)
function sanitizeId(raw) {
  const clean = String(raw || '')
    .replace(/\.json$/i, '')
    .trim()
    .replace(/[\/\\?%*:|"<>]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'default';
}

function getSheetPath(id) {
  return path.join(sheetsDir, `${sanitizeId(id)}.json`);
}

function getDocBackupDir(id) {
  return path.join(backupsDir, sanitizeId(id));
}

// Инициализация папок и миграция старого data.json
function init(baseDir) {
  rootDir = baseDir;
  sheetsDir = path.join(rootDir, 'sheets');
  backupsDir = path.join(rootDir, 'backups');

  if (!fs.existsSync(sheetsDir)) fs.mkdirSync(sheetsDir, { recursive: true });
  if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });

  // Перенос старого data.json в папку sheets/ при первом запуске
  const legacyFile = path.join(rootDir, 'data.json');
  const migratedFile = getSheetPath('data');
  if (fs.existsSync(legacyFile) && !fs.existsSync(migratedFile)) {
    try {
      fs.copyFileSync(legacyFile, migratedFile);
    } catch (e) {}
  }

  // Если таблиц вообще нет — создаём стартовый документ
  const existing = fs.readdirSync(sheetsDir).filter(f => f.endsWith('.json'));
  if (existing.length === 0) {
    const initialDoc = {
      title: 'Новая таблица',
      rows: [
        { id: 'r1', tpl: 'header', cols: ['Основной раздел'], locked: false },
        { id: 'r2', tpl: 'darkblock', cols: [{ text: '' }, { text: '' }], locked: false, lockedCols: {} },
        { id: 'r3', tpl: 'darkblock-flat', cols: [{ text: '' }, { text: '' }], locked: false, lockedCols: {} }
      ]
    };
    fs.writeFileSync(getSheetPath('default'), JSON.stringify(initialDoc, null, 2), 'utf8');
  }
}

// Список всех таблиц в папке sheets/
function listDocs() {
  if (!fs.existsSync(sheetsDir)) return [];
  const files = fs.readdirSync(sheetsDir).filter(f => f.endsWith('.json'));
  return files.map(file => {
    const id = file.replace(/\.json$/i, '');
    const fullPath = path.join(sheetsDir, file);
    const stat = fs.statSync(fullPath);
    let title = id;
    try {
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      if (parsed && parsed.title) title = parsed.title;
    } catch (e) {}
    return { id, title, updatedAt: stat.mtimeMs };
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}

// Чтение таблицы с диска
function loadRaw(docId, callback) {
  const filePath = getSheetPath(docId);
  fs.readFile(filePath, 'utf8', callback);
}

// Создание новой таблицы с уникальным ID
function createDoc(title, initialData) {
  const baseId = sanitizeId(title || 'table');
  let id = baseId;
  let counter = 1;
  while (fs.existsSync(getSheetPath(id))) {
    counter++;
    id = `${baseId}_${counter}`;
  }

  const doc = initialData && Array.isArray(initialData.rows)
    ? initialData
    : {
        title: (title || 'Новая таблица').trim(),
        rows: [
          { id: 'r1', tpl: 'header', cols: ['Раздел 1'], locked: false },
          { id: 'r2', tpl: 'darkblock', cols: [{ text: '' }, { text: '' }], locked: false, lockedCols: {} }
        ]
      };

  fs.writeFileSync(getSheetPath(id), JSON.stringify(doc, null, 2), 'utf8');
  return { id, doc };
}

// Удаление таблицы (перед удалением сохраняется финальная копия в backups/)
function deleteDoc(docId) {
  const safeId = sanitizeId(docId);
  const filePath = getSheetPath(safeId);
  if (!fs.existsSync(filePath)) return false;

  createBackupSnapshot(safeId, filePath);
  fs.unlinkSync(filePath);
  return true;
}

// Создание снапшота в backups/<id>/ с ротацией (хранятся последние 15 копий)
function createBackupSnapshot(safeId, sourcePath) {
  try {
    const docBkpDir = getDocBackupDir(safeId);
    if (!fs.existsSync(docBkpDir)) fs.mkdirSync(docBkpDir, { recursive: true });

    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const bkpFile = path.join(docBkpDir, `${stamp}.json`);
    fs.copyFileSync(sourcePath, bkpFile);

    const allBkps = fs.readdirSync(docBkpDir)
      .filter(f => f.endsWith('.json'))
      .sort();
    while (allBkps.length > 15) {
      const oldest = allBkps.shift();
      fs.unlinkSync(path.join(docBkpDir, oldest));
    }
  } catch (e) {}
}

// Атомарная запись таблицы с сохранением резервной копии
function saveAtomically(docId, jsonString, callback) {
  const safeId = sanitizeId(docId);
  const filePath = getSheetPath(safeId);
  const tempPath = `${filePath}.tmp`;

  if (fs.existsSync(filePath)) {
    createBackupSnapshot(safeId, filePath);
  }

  fs.writeFile(tempPath, jsonString, 'utf8', err => {
    if (err) return callback(err);
    fs.rename(tempPath, filePath, callback);
  });
}

// Список сохраненных резервных копий для выбранного документа
function listBackups(docId) {
  const docBkpDir = getDocBackupDir(docId);
  if (!fs.existsSync(docBkpDir)) return [];

  return fs.readdirSync(docBkpDir)
    .filter(f => f.endsWith('.json'))
    .map(file => {
      const fullPath = path.join(docBkpDir, file);
      const stat = fs.statSync(fullPath);
      return {
        name: file,
        time: stat.mtimeMs,
        size: stat.size
      };
    })
    .sort((a, b) => b.time - a.time);
}

// Восстановление таблицы из выбранной резервной копии
function restoreBackup(docId, backupName) {
  const safeId = sanitizeId(docId);
  const safeBkp = path.basename(backupName);
  const bkpPath = path.join(getDocBackupDir(safeId), safeBkp);
  const targetPath = getSheetPath(safeId);

  if (!fs.existsSync(bkpPath)) return null;

  const raw = fs.readFileSync(bkpPath, 'utf8');
  if (fs.existsSync(targetPath)) {
    createBackupSnapshot(safeId, targetPath);
  }
  fs.writeFileSync(targetPath, raw, 'utf8');
  return JSON.parse(raw);
}

module.exports = {
  init,
  sanitizeId,
  getSheetPath,
  listDocs,
  loadRaw,
  createDoc,
  deleteDoc,
  saveAtomically,
  listBackups,
  restoreBackup
};
