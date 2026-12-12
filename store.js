window.SheetModules = window.SheetModules || {};

const SheetStore = (() => {
  const DOC_ID_KEY = 'grid_sheet_active_doc_id';
  const STORAGE_PREFIX = 'grid_sheet_cache_';

  let currentDocId = 'data';
  try {
    const savedId = localStorage.getItem(DOC_ID_KEY);
    if (savedId) currentDocId = savedId;
  } catch (e) {}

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

  function getCurrentDocId() {
    return currentDocId;
  }

  function setCurrentDocId(id) {
    currentDocId = id;
    history = [];
    redoStack = [];
    try {
      localStorage.setItem(DOC_ID_KEY, id);
    } catch (e) {}
  }

  function uid() {
    return 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function normalizeState(raw) {
    if (!raw || !Array.isArray(raw.rows)) {
      return { title: 'Новая таблица', rows: [] };
    }
    raw.rows.forEach(r => {
      if (!r.id) r.id = uid();
      if (!r.lockedCols) r.lockedCols = {};
    });
    return raw;
  }

  function setActiveState(newState) {
    state = normalizeState(newState);
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + currentDocId));
      if (saved) state = normalizeState(saved);
    } catch (e) {}
    return state;
  }

  async function loadFromServer() {
    try {
      const res = await fetch(`/api/load?doc=${encodeURIComponent(currentDocId)}`, { cache: 'no-store' });
      if (!res.ok) return null;
      const remoteData = await res.json();
      state = normalizeState(remoteData);
      try {
        localStorage.setItem(STORAGE_PREFIX + currentDocId, JSON.stringify(state));
      } catch (e) {}
      return state;
    } catch (e) {
      return null;
    }
  }

  // Загрузка всех таблиц с сервера для горизонтальной карусели
  async function loadAllFromServer() {
    try {
      const listRes = await fetch('/api/docs', { cache: 'no-store' });
      if (!listRes.ok) return null;
      const { docs } = await listRes.json();
      if (!docs || !docs.length) return null;

      const items = await Promise.all(docs.map(async meta => {
        try {
          const r = await fetch(`/api/load?doc=${encodeURIComponent(meta.id)}`, { cache: 'no-store' });
          const docData = r.ok ? normalizeState(await r.json()) : { title: meta.title, rows: [] };
          try {
            localStorage.setItem(STORAGE_PREFIX + meta.id, JSON.stringify(docData));
          } catch (e) {}
          return { id: meta.id, doc: docData };
        } catch (e) {
          return { id: meta.id, doc: { title: meta.title, rows: [] } };
        }
      }));

      return items;
    } catch (e) {
      return null;
    }
  }

  async function saveNow(titleText, onStatus, onRenamed) {
    clearTimeout(saveTimer);
    if (onStatus) onStatus('Сохранение...');

    state.title = titleText;
    const payload = JSON.stringify(state);
    let localOk = false;

    try {
      localStorage.setItem(STORAGE_PREFIX + currentDocId, payload);
      localOk = true;
    } catch (e) {}

    try {
      const res = await fetch(`/api/save?doc=${encodeURIComponent(currentDocId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
      if (res.ok) {
        const info = await res.json();
        if (info.docId && info.docId !== currentDocId) {
          const oldId = currentDocId;
          setCurrentDocId(info.docId);
          try {
            localStorage.removeItem(STORAGE_PREFIX + oldId);
            localStorage.setItem(STORAGE_PREFIX + info.docId, payload);
          } catch (e) {}
          if (onRenamed) onRenamed(oldId, info.docId);
        }
        if (onStatus) onStatus('Сохранено ✓');
        return;
      }
    } catch (e) {}

    if (onStatus) {
      onStatus(localOk ? 'Локально ✓' : 'Ошибка сохранения');
    }
  }

  function save(titleText, onStatus, onRenamed) {
    if (onStatus) onStatus('Сохранение...');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveNow(titleText, onStatus, onRenamed), 300);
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
    getCurrentDocId,
    setCurrentDocId,
    setActiveState,
    getState: () => state,
    canUndo: () => history.length > 0,
    canRedo: () => redoStack.length > 0,
    load,
    loadFromServer,
    loadAllFromServer,
    save,
    saveNow,
    pushHistory,
    undo,
    redo
  };
})();
