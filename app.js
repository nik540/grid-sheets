// Точка входа: инициализация и координация всех модулей приложения
document.addEventListener('DOMContentLoaded', () => {
  const grid = document.getElementById('grid');
  const titleEl = document.getElementById('doc-title');
  const statusEl = document.getElementById('save-status');
  const modeBadge = document.getElementById('mode-badge');
  const btnDel = document.getElementById('btn-del');

  const ModModes = window.SheetModules.modes || null;
  const ModThemes = window.SheetModules.themes || null;
  const ModTemplates = window.SheetModules.templates;
  const ModRenderer = window.SheetModules.renderer;
  const ModMenu = window.SheetModules.menu;

  ModTemplates.init();

  let state = SheetStore.load();
  let activeIndex = null;
  let activeCol = null;
  let titleChangedSinceFocus = false;

  titleEl.textContent = state.title;

  const setStatus = msg => { statusEl.textContent = msg; };
  const triggerSave = () => SheetStore.save(titleEl.textContent, setStatus);
  const recordHistory = () => SheetStore.pushHistory(titleEl.textContent, activeIndex, activeCol);

  function setActive(index, col = null) {
    activeIndex = index;
    activeCol = col;
    grid.querySelectorAll('.row-group').forEach((g, i) => {
      g.classList.toggle('active', i === index);
    });
  }

  function syncPermissionsUI() {
    const canStruct = ModModes ? ModModes.canModifyStructure() : true;
    const canTitle = ModModes ? ModModes.canEditTitle() : true;

    titleEl.contentEditable = canTitle ? 'true' : 'false';
    btnDel.classList.toggle('disabled', !canStruct);
    if (modeBadge && ModModes) modeBadge.textContent = ModModes.getBadge();
  }

  function refresh() {
    if (document.activeElement) document.activeElement.blur();
    syncPermissionsUI();
    ModRenderer.renderGrid(grid, state.rows, activeIndex, {
      onSelect: setActive,
      onBeforeChange: recordHistory,
      onChange: triggerSave,
      onNotify: setStatus
    });
  }

  const appApi = {
    getContext: () => ({ rows: state.rows, activeIndex, activeCol }),
    refresh,
    save: triggerSave,
    recordHistory,

    addRow() {
      if (ModModes && !ModModes.canModifyStructure()) return;
      if (document.activeElement) document.activeElement.blur();
      recordHistory();
      const res = ModTemplates.addRow(state.rows, activeIndex);
      activeIndex = res.activeIndex;
      if (res.scrolled) window.scrollTo(0, document.body.scrollHeight);
      refresh();
      triggerSave();
    },

    deleteRow() {
      if (ModModes && !ModModes.canModifyStructure()) return;
      if (!state.rows.length) return;
      if (document.activeElement) document.activeElement.blur();
      recordHistory();
      activeIndex = ModTemplates.deleteRow(state.rows, activeIndex);
      refresh();
      triggerSave();
    },

    convertActiveRow(newTplId) {
      if (activeIndex === null || !state.rows[activeIndex]) return;
      if (state.rows[activeIndex].tpl === newTplId) return;
      recordHistory();
      if (ModTemplates.convertRow(state.rows, activeIndex, newTplId)) {
        refresh();
        triggerSave();
      }
    },

    undo() {
      const res = SheetStore.undo(titleEl.textContent, activeIndex, activeCol);
      if (!res) return;
      state = res.state;
      activeIndex = res.activeIndex;
      activeCol = res.activeCol;
      titleEl.textContent = state.title;
      refresh();
      triggerSave();
    },

    redo() {
      const res = SheetStore.redo(titleEl.textContent, activeIndex, activeCol);
      if (!res) return;
      state = res.state;
      activeIndex = res.activeIndex;
      activeCol = res.activeCol;
      titleEl.textContent = state.title;
      refresh();
      triggerSave();
    },

    syncFromServer() {
      statusEl.textContent = 'Загрузка...';
      SheetStore.loadFromServer().then(serverState => {
        if (serverState) {
          state = serverState;
          titleEl.textContent = state.title;
          refresh();
          statusEl.textContent = 'Файл ✓';
        } else {
          statusEl.textContent = 'Сервер недоступен';
        }
      });
    },

    exportJson() {
      state.title = titleEl.textContent;
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(state.title || 'table').trim()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },

    exportStaticHtml() {
      const theme = ModThemes ? ModThemes.getTheme() : 'light';
      window.location.href = `/api/export-html?theme=${encodeURIComponent(theme)}`;
    },

    exportXlsx() {
      window.location.href = '/api/export-xlsx';
    }
  };

  ModMenu.init(appApi);
  btnDel.addEventListener('click', () => appApi.deleteRow());

  titleEl.addEventListener('paste', ModRenderer.handlePlainPaste);
  titleEl.addEventListener('focus', () => { titleChangedSinceFocus = false; });
  titleEl.addEventListener('input', () => {
    if (!titleChangedSinceFocus) {
      recordHistory();
      titleChangedSinceFocus = true;
    }
    triggerSave();
  });

  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.grid-table') && !e.target.closest('.bottom-bar') && !e.target.closest('.menu')) {
      setActive(null, null);
    }
  });

  refresh();
  appApi.syncFromServer();
});
