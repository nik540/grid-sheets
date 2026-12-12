window.AppStorage = (function() {
  const { state, extractSheetData } = window.AppState;
  const syncBadge = document.getElementById('sync-status');
  let saveTimer = null;

  function setStatus(type, text) {
    if (!syncBadge) return;
    syncBadge.className = `sync-badge ${type}`;
    syncBadge.textContent = text;
  }

  function saveLocalBackup(docId, data) {
    try {
      localStorage.setItem(`sheet_backup_${docId}`, JSON.stringify(data));
    } catch (e) {}
  }

  function loadLocalBackup(docId) {
    try {
      const raw = localStorage.getItem(`sheet_backup_${docId}`);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  async function checkServer() {
    try {
      const res = await fetch('/api/ping', { cache: 'no-store' });
      state.isServerOnline = res.ok;
      setStatus(res.ok ? 'online' : 'offline', res.ok ? 'Сервер OK' : 'Офлайн');
      return res.ok;
    } catch (e) {
      state.isServerOnline = false;
      setStatus('offline', 'Офлайн');
      return false;
    }
  }

  async function fetchDocsList() {
    if (!state.isServerOnline) return [];
    try {
      const res = await fetch('/api/docs', { cache: 'no-store' });
      if (!res.ok) return [];
      const data = await res.json();
      return data.docs || [];
    } catch (e) {
      return [];
    }
  }

  async function loadDocFromServer(docId) {
    if (!state.isServerOnline) return loadLocalBackup(docId);
    try {
      const res = await fetch(`/api/load?doc=${encodeURIComponent(docId)}`, { cache: 'no-store' });
      if (!res.ok) return loadLocalBackup(docId);
      const data = await res.json();
      saveLocalBackup(docId, data);
      return data;
    } catch (e) {
      return loadLocalBackup(docId);
    }
  }

  async function pushToServer(docId, payload) {
    saveLocalBackup(docId, payload);
    if (!state.isServerOnline) {
      setStatus('offline', 'Сохранено локально');
      return false;
    }
    try {
      setStatus('saving', 'Сохранение...');
      const res = await fetch(`/api/save?doc=${encodeURIComponent(docId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('save_failed');
      setStatus('online', 'Сохранено');
      return true;
    } catch (e) {
      setStatus('error', 'Ошибка сохранения');
      return false;
    }
  }

  async function saveNow(docId = state.activeDocId) {
    clearTimeout(saveTimer);
    const payload = extractSheetData(docId);
    return pushToServer(docId, payload);
  }

  function scheduleSave(docId = state.activeDocId) {
    const payload = extractSheetData(docId);
    saveLocalBackup(docId, payload);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      pushToServer(docId, extractSheetData(docId));
    }, 600);
  }

  async function createDocOnServer(title, initialData) {
    if (!state.isServerOnline) {
      alert('Создание новых таблиц доступно при запущенном сервере.');
      return null;
    }
    const res = await fetch('/api/docs/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, initialData })
    });
    return res.ok ? res.json() : null;
  }

  async function deleteDocOnServer(id) {
    if (!state.isServerOnline) return false;
    const res = await fetch('/api/docs/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    return res.ok;
  }

  async function fetchBackups(docId) {
    if (!state.isServerOnline) return [];
    const res = await fetch(`/api/backups?doc=${encodeURIComponent(docId)}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return data.backups || [];
  }

  async function restoreBackupOnServer(docId, backupName) {
    if (!state.isServerOnline) return null;
    const res = await fetch('/api/backups/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ docId, backupName })
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.doc || null;
  }

  return {
    setStatus,
    checkServer,
    fetchDocsList,
    loadDocFromServer,
    pushToServer,
    saveNow,
    scheduleSave,
    createDocOnServer,
    deleteDocOnServer,
    fetchBackups,
    restoreBackupOnServer
  };
})();
