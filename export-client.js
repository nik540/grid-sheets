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
    window.location.href = `/api/export-html?theme=${encodeURIComponent(theme)}`;
  }

  function exportXlsx() {
    window.location.href = '/api/export-xlsx';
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

  return {
    exportJson,
    exportStaticHtml,
    exportXlsx,
    syncFromServer
  };
})();
