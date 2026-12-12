window.AppExport = (function() {
  const { state, extractSheetData, getActiveContainer } = window.AppState;
  const { renderDoc } = window.AppRender;
  const { setStatus, pushToServer } = window.AppStorage;

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportJson() {
    if (state.isServerOnline) {
      window.location.href = `/api/export?doc=${encodeURIComponent(state.activeDocId)}`;
    } else {
      const jsonStr = JSON.stringify(extractSheetData(), null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      triggerDownload(blob, `${state.activeDocId}.json`);
    }
  }

  function buildOfflineStaticHtml(containersList, pageTitle) {
    const tplStyles = document.getElementById('template-styles')?.innerHTML || '';
    const containersHtml = containersList.map(c => {
      const clone = c.cloneNode(true);
      clone.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
      clone.querySelectorAll('[spellcheck]').forEach(el => el.removeAttribute('spellcheck'));
      return `    <div class="container">\n${clone.innerHTML}\n    </div>`;
    }).join('\n');

    const safeTitle = String(pageTitle).replace(/</g, '&lt;').replace(/>/g, '&gt;');

    return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { font-size: 14px; overflow-wrap: anywhere; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: grid;
      justify-items: stretch;
      align-items: stretch;
      justify-content: stretch;
      align-content: stretch;
      min-height: 92vh;
      grid-template-rows: auto 1fr auto;
    }
    .main {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(100vmin, 100vh);
      overflow-x: auto;
      scroll-snap-type: x mandatory;
    }
    .container {
      background-color: #eee;
      scroll-snap-align: center;
      overflow-y: auto;
      height: 92vh;
      border: 1px dashed #ece89d;
    }
    .sub-el { white-space: pre-wrap; word-break: break-word; max-width: 100%; }
${tplStyles}
  </style>
</head>
<body>
  <div class="main">
${containersHtml}
  </div>
</body>
</html>`;
  }

  function exportHtml(exportAll = false) {
    if (state.isServerOnline) {
      const url = exportAll
        ? '/api/export-html?all=1'
        : `/api/export-html?doc=${encodeURIComponent(state.activeDocId)}`;
      window.location.href = url;
    } else {
      const list = exportAll
        ? Array.from(document.querySelectorAll('#main-carousel .container'))
        : [getActiveContainer()];
      const activeMeta = state.docsList.find(d => d.id === state.activeDocId);
      const title = exportAll ? 'Все таблицы' : (activeMeta?.title || 'Таблица');
      const staticHtml = buildOfflineStaticHtml(list, title);
      const blob = new Blob([staticHtml], { type: 'text/html;charset=utf-8' });
      triggerDownload(blob, exportAll ? 'all-sheets.html' : `${state.activeDocId}.html`);
    }
  }

  function exportXlsx() {
    if (!state.isServerOnline) {
      alert('Экспорт в XLSX работает только при запущенном локальном сервере Node.js.');
      return;
    }
    window.location.href = `/api/export-xlsx?doc=${encodeURIComponent(state.activeDocId)}`;
  }

  function importJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        renderDoc(state.activeDocId, parsed);
        setStatus('saving', 'Импорт JSON...');
        await pushToServer(state.activeDocId, parsed);
        if (window.AppCarousel) await window.AppCarousel.refreshTabs();
      } catch (err) {
        alert('Ошибка: некорректный JSON файл.');
      }
    };
    reader.readAsText(file);
  }

  async function importXlsxFile(file) {
    if (!file) return;
    if (!state.isServerOnline) {
      alert('Импорт XLSX работает только при запущенном локальном сервере Node.js.');
      return;
    }
    try {
      setStatus('saving', 'Импорт XLSX...');
      const arrayBuf = await file.arrayBuffer();
      const res = await fetch('/api/import-xlsx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: arrayBuf
      });
      if (!res.ok) throw new Error('Ошибка разбора XLSX');
      const parsed = await res.json();
      renderDoc(state.activeDocId, parsed);
      await pushToServer(state.activeDocId, parsed);
      if (window.AppCarousel) await window.AppCarousel.refreshTabs();
    } catch (err) {
      setStatus('error', 'Ошибка импорта XLSX');
      alert('Не удалось прочитать XLSX файл.');
    }
  }

  return { exportJson, exportHtml, exportXlsx, importJsonFile, importXlsxFile };
})();
