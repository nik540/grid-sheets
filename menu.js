window.AppMenu = (function() {
  const { state } = window.AppState;
  const { fetchBackups, restoreBackupOnServer } = window.AppStorage;
  const { renderDoc } = window.AppRender;
  const { addRow } = window.AppActions;
  const { exportJson, exportHtml, exportXlsx, importJsonFile, importXlsxFile } = window.AppExport;
  const { createNewDoc, deleteCurrentDoc } = window.AppCarousel;

  const menuBtn = document.getElementById('menu-btn');
  const dropdown = document.getElementById('dropdown');
  const historyModal = document.getElementById('history-modal');
  const historyList = document.getElementById('history-list');

  function formatBackupName(filename) {
    const clean = filename.replace('.json', '');
    const parts = clean.split('_');
    if (parts.length >= 2) {
      return `${parts[0]} ${parts[1].replace(/-/g, ':')}`;
    }
    return filename;
  }

  async function openHistoryModal() {
    historyList.innerHTML = '<div class="history-empty">Загрузка версий...</div>';
    historyModal.classList.remove('hidden');

    const backups = await fetchBackups(state.activeDocId);
    if (!backups.length) {
      historyList.innerHTML = '<div class="history-empty">Сохранённых копий пока нет. Они создаются автоматически при редактировании.</div>';
      return;
    }

    historyList.innerHTML = '';
    backups.forEach(name => {
      const item = document.createElement('div');
      item.className = 'history-item';

      const label = document.createElement('span');
      label.textContent = formatBackupName(name);

      const btn = document.createElement('button');
      btn.textContent = 'Восстановить';
      btn.addEventListener('click', async () => {
        if (!confirm(`Восстановить версию от ${formatBackupName(name)}?`)) return;
        const restored = await restoreBackupOnServer(state.activeDocId, name);
        if (restored) {
          renderDoc(state.activeDocId, restored);
          historyModal.classList.add('hidden');
        }
      });

      item.appendChild(label);
      item.appendChild(btn);
      historyList.appendChild(item);
    });
  }

  function initMenu() {
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target) && e.target !== menuBtn) {
        dropdown.classList.add('hidden');
      }
    });

    document.getElementById('add-row-btn').addEventListener('click', () => addRow());
    document.getElementById('add-doc-btn').addEventListener('click', () => createNewDoc());

    document.getElementById('export-html').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      exportHtml(false);
    });

    document.getElementById('export-html-all').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      exportHtml(true);
    });

    document.getElementById('export-xlsx').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      exportXlsx();
    });

    const importXlsxInput = document.getElementById('import-xlsx-file');
    document.getElementById('import-xlsx-btn').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      importXlsxInput.click();
    });
    importXlsxInput.addEventListener('change', (e) => {
      importXlsxFile(e.target.files[0]);
      importXlsxInput.value = '';
    });

    document.getElementById('export-json').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      exportJson();
    });

    const importJsonInput = document.getElementById('import-file');
    document.getElementById('import-json-btn').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      importJsonInput.click();
    });
    importJsonInput.addEventListener('change', (e) => {
      importJsonFile(e.target.files[0]);
      importJsonInput.value = '';
    });

    document.getElementById('history-btn').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      openHistoryModal();
    });

    document.getElementById('delete-doc-btn').addEventListener('click', () => {
      dropdown.classList.add('hidden');
      deleteCurrentDoc();
    });

    document.getElementById('close-history-btn').addEventListener('click', () => {
      historyModal.classList.add('hidden');
    });

    historyModal.addEventListener('click', (e) => {
      if (e.target === historyModal) historyModal.classList.add('hidden');
    });
  }

  return { initMenu };
})();

