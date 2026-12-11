window.SheetModules = window.SheetModules || {};

const SheetStore = (() => {
  const STORAGE_KEY = 'grid_sheet_modular_v3';

  let history = [];
  let redoStack = [];
  let saveTimer = null;

  let state = {
    title: 'Новая таблица',
    rows: [
      { id: 'r1', tpl: 'header', cols: ['Основной раздел'], locked: false },
      { id: 'r2', tpl: 'darkblock', cols: [{ text: '' }, { text: '' }], locked: false, lockedCols: {} },
      { id: 'r3', tpl: 'darkblock-flat', cols: [{ text: '' }, { text: '' }], locked: false, lockedCols: {} }
    ]
  };

  function uid() {
    return 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function normalizeState(raw) {
    if (!raw || !Array.isArray(raw.rows)) return state;
    raw.rows.forEach(r => {
      if (!r.id) r.id = uid();
      if (!r.lockedCols) r.lockedCols = {};
    });
    state = raw;
    return state;
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved) normalizeState(saved);
    } catch (e) {}
    return state;
  }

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

  function save(titleText, onStatus) {
    if (onStatus) onStatus('Сохранение...');
    clearTimeout(saveTimer);

    saveTimer = setTimeout(async () => {
      state.title = titleText;
      const payload = JSON.stringify(state);
      let localOk = false;

      try {
        localStorage.setItem(STORAGE_KEY, payload);
        localOk = true;
      } catch (e) {}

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

  function pushHistory(titleText, activeIndex, activeCol) {
    state.title = titleText;
    history.push(JSON.stringify({ state, activeIndex, activeCol }));
    if (history.length > 30) history.shift();
    redoStack = [];
  }

  function undo(titleText, activeIndex, activeCol) {
    if (!history.length) return null;
    state.title = titleText;
    redoStack.push(JSON.stringify({ state, activeIndex, activeCol }));
    const prev = JSON.parse(history.pop());
    state = prev.state;
    return prev;
  }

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
    loadFromServer,
    save,
    pushHistory,
    undo,
    redo
  };
})();
