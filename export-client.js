window.SheetModules = window.SheetModules || {};

window.SheetModules.exporter = (() => {
  function exportJson(state, titleText) {
    state.title = titleText;
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(state.title || 'table').trim()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportStaticHtml() {
    const ModThemes = window.SheetModules.themes || null;
    const theme = ModThemes ? ModThemes.getTheme() : 'light';
    const docId = SheetStore.getCurrentDocId();
    window.location.href = `/api/export-html?doc=${encodeURIComponent(docId)}&theme=${encodeURIComponent(theme)}`;
  }

  function exportXlsx() {
    const docId = SheetStore.getCurrentDocId();
    window.location.href = `/api/export-xlsx?doc=${encodeURIComponent(docId)}`;
  }

  function syncFromServer(onLoaded, onStatus) {
    if (onStatus) onStatus('Загрузка...');
    SheetStore.loadFromServer().then(serverState => {
      if (serverState) {
        onLoaded(serverState);
        if (onStatus) onStatus('Файл ✓');
      } else {
        if (onStatus) onStatus('Сервер недоступен');
      }
    });
  }

  async function importFile(file, onImported, onStatus) {
    if (!file) return;
    const fileName = file.name.toLowerCase();
    if (onStatus) onStatus('Импорт...');

    try {
      if (fileName.endsWith('.json')) {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || !Array.isArray(parsed.rows)) {
          if (onStatus) onStatus('Неверный JSON');
          return;
        }
        onImported(parsed);
        if (onStatus) onStatus('JSON загружен ✓');
      } else if (fileName.endsWith('.xlsx')) {
        const res = await fetch('/api/import-xlsx', {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file
        });
        if (!res.ok) {
          if (onStatus) onStatus('Ошибка XLSX');
          return;
        }
        const importedData = await res.json();
        onImported(importedData);
        if (onStatus) onStatus('Excel загружен ✓');
      } else {
        if (onStatus) onStatus('Только .xlsx / .json');
      }
    } catch (e) {
      if (onStatus) onStatus('Ошибка импорта');
    }
  }

  return {
    exportJson,
    exportStaticHtml,
    exportXlsx,
    syncFromServer,
    importFile
  };
})();
