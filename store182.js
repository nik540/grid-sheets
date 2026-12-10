// Модуль хранения данных, автосохранения, истории и правил доступа
window.SheetModules = window.SheetModules || {};

const SheetStore = (() => {
  const STORAGE_KEY = 'grid_sheet_modular_v1';

  let history = [];
  let redoStack = [];
  let saveTimer = null;

  // Начальное состояние таблицы
  let state = {
    title: 'Новая таблица',
    rows: [
      { id: 'r1', tpl: 'header', cols: ['Раздел 1'], locked: false },
      { id: 'r2', tpl: 'row', cols: ['Пункт 1', 'Описание'], locked: false, lockedCols: {} },
      { id: 'r3', tpl: 'darkblock', cols: [{ text: 'Параметр' }, { text: 'Значение' }], locked: false, lockedCols: {} }
    ]
  };

  // Генерация уникального ID для каждой строки
  function uid() {
    return 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // Загрузка из localStorage
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.rows)) {
        saved.rows.forEach(r => {
          if (!r.id) r.id = uid();
          if (!r.lockedCols) r.lockedCols = {};
        });
        state = saved;
      }
    } catch (e) {}
    return state;
  }

  // Автосохранение (250 мс)
  function save(titleText, onStatus) {
    if (onStatus) onStatus('Сохранение...');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        state.title = titleText;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        if (onStatus) onStatus('Сохранено');
      } catch (e) {
        if (onStatus) onStatus('Не сохранено');
      }
    }, 250);
  }

  // Запись снимка в историю (до 30 шагов)
  function pushHistory(titleText, activeIndex, activeCol) {
    state.title = titleText;
    history.push(JSON.stringify({ state, activeIndex, activeCol }));
    if (history.length > 30) history.shift();
    redoStack = [];
  }

  // Отмена (Undo)
  function undo(titleText, activeIndex, activeCol) {
    if (!history.length) return null;
    state.title = titleText;
    redoStack.push(JSON.stringify({ state, activeIndex, activeCol }));
    const prev = JSON.parse(history.pop());
    state = prev.state;
    return prev;
  }

  // Возврат (Redo)
  function redo(titleText, activeIndex, activeCol) {
    if (!redoStack.length) return null;
    state.title = titleText;
    history.push(JSON.stringify({ state, activeIndex, activeCol }));
    const next = JSON.parse(redoStack.pop());
    state = next.state;
    return next;
  }

  return {
    uid,
    getState: () => state,
    canUndo: () => history.length > 0,
    canRedo: () => redoStack.length > 0,
    load,
    save,
    pushHistory,
    undo,
    redo
  };
})();
