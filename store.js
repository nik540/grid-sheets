// Инициализация пространства имён модулей
window.SheetModules = window.SheetModules || {};

// Модуль управления состоянием, автосохранением и историей (Undo/Redo)
const SheetStore = (() => {
  const STORAGE_KEY = 'grid_sheet_modular_v2';

  let history = [];
  let redoStack = [];
  let saveTimer = null;

  // Начальная структура документа по умолчанию с актуальными шаблонами
  let state = {
    title: 'Новая таблица',
    rows: [
      { id: 'r1', tpl: 'header', cols: ['Основной раздел'], locked: false },
      { id: 'r2', tpl: 'darkblock', cols: [{ text: 'Тёмный блок' }, { text: 'С верхней рамкой' }], locked: false, lockedCols: {} },
      { id: 'r3', tpl: 'darkblock-flat', cols: [{ text: 'Продолжение' }, { text: 'Без верхней рамки' }], locked: false, lockedCols: {} },
      { id: 'r4', tpl: 'lightblock', cols: [{ text: 'Светлый блок' }, { text: 'С верхней рамкой' }], locked: false, lockedCols: {} },
      { id: 'r5', tpl: 'lightblock-flat', cols: [{ text: 'Продолжение' }, { text: 'Без верхней рамки' }], locked: false, lockedCols: {} }
    ]
  };

  // Генератор уникальных идентификаторов для строк
  function uid() {
    return 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // Приведение загруженных данных к актуальному формату
  function normalizeState(raw) {
    if (!raw || !Array.isArray(raw.rows)) return state;
    raw.rows.forEach(r => {
      if (!r.id) r.id = uid();
      if (!r.lockedCols) r.lockedCols = {};
    });
    state = raw;
    return state;
  }

  // Загрузка кэшированной таблицы из localStorage
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved) normalizeState(saved);
    } catch (e) {}
    return state;
  }

  // Асинхронная загрузка таблицы с бэкенда Node.js (/api/load)
  async function loadFromServer() {
    try {
      const res = await fetch('/api/load', { cache: 'no-store' });
      if (!res.ok) return null;
      const remoteData = await res.json();
      normalizeState(remoteData);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {}
      return state;
    } catch (e) {
      return null;
    }
  }

  // Отложенное гибридное автосохранение (в браузер и на диск сервера)
  function save(titleText, onStatus) {
    if (onStatus) onStatus('Сохранение...');
    clearTimeout(saveTimer);

    saveTimer = setTimeout(async () => {
      state.title = titleText;
      const payload = JSON.stringify(state);
      let localOk = false;

      // Сохранение в локальный кэш браузера
      try {
        localStorage.setItem(STORAGE_KEY, payload);
        localOk = true;
      } catch (e) {}

      // Отправка данных на сервер для записи в data.json
      try {
        const res = await fetch('/api/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload
        });
        if (res.ok) {
          if (onStatus) onStatus('Файл ✓');
          return;
        }
      } catch (e) {}

      if (onStatus) {
        onStatus(localOk ? 'Локально ✓' : 'Ошибка');
      }
    }, 300);
  }

  // Запись текущего снимка таблицы в стек отмены (макс. 30 шагов)
  function pushHistory(titleText, activeIndex, activeCol) {
    state.title = titleText;
    history.push(JSON.stringify({ state, activeIndex, activeCol }));
    if (history.length > 30) history.shift();
    redoStack = [];
  }

  // Откат на один шаг назад (Undo)
  function undo(titleText, activeIndex, activeCol) {
    if (!history.length) return null;
    state.title = titleText;
    redoStack.push(JSON.stringify({ state, activeIndex, activeCol }));
    const prev = JSON.parse(history.pop());
    state = prev.state;
    return prev;
  }

  // Возврат отменённого шага (Redo)
  function redo(titleText, activeIndex, activeCol) {
    if (!redoStack.length) return null;
    state.title = titleText;
    history.push(JSON.stringify({ state, activeIndex, activeCol }));
    const next = JSON.parse(redoStack.pop());
    state = next.state;
    return next;
  }

  // Публичный интерфейс модуля хранилища
  return {
    uid,
    getState: () => state,
    canUndo: () => history.length > 0,
    canRedo: () => redoStack.length > 0,
    load,
    loadFromServer,
    save,
    pushHistory,
    undo,
    redo
  };
})();
