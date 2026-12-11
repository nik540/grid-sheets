const fs = require('fs');
const path = require('path');

let dataFile = '';
let tempFile = '';
let backupDir = '';

// Настройка путей и создание папки для резервных копий
function init(rootDir) {
  dataFile = path.join(rootDir, 'data.json');
  tempFile = path.join(rootDir, 'data.json.tmp');
  backupDir = path.join(rootDir, 'backups');

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
}

// Чтение сырого JSON с диска
function loadRaw(callback) {
  fs.readFile(dataFile, 'utf8', callback);
}

// Безопасная атомарная запись через временный файл + копирование бэкапа
function saveAtomically(jsonString, callback) {
  if (fs.existsSync(dataFile)) {
    const backupFile = path.join(backupDir, 'data.backup.json');
    try {
      fs.copyFileSync(dataFile, backupFile);
    } catch (e) {}
  }

  fs.writeFile(tempFile, jsonString, 'utf8', err => {
    if (err) return callback(err);
    fs.rename(tempFile, dataFile, callback);
  });
}

module.exports = {
  init,
  loadRaw,
  saveAtomically
};
