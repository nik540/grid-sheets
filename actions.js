window.SheetModules = window.SheetModules || {};

window.SheetModules.actions = (() => {
  function createController(dom) {
    const ModModes = window.SheetModules.modes || null;
    const ModTemplates = window.SheetModules.templates;
    const ModRenderer = window.SheetModules.renderer;
    const ModExporter = window.SheetModules.exporter;

    let state = SheetStore.load();
    let activeIndex = null;
    let activeCol = null;

    dom.titleEl.textContent = state.title;

    const setStatus = msg => { dom.statusEl.textContent = msg; };
    const triggerSave = () => SheetStore.save(dom.titleEl.textContent, setStatus);
    const recordHistory = () => SheetStore.pushHistory(dom.titleEl.textContent, activeIndex, activeCol);

    function setActive(index, col = null) {
      activeIndex = index;
      activeCol = col;
      dom.grid.querySelectorAll('.row-group').forEach((g, i) => {
        g.classList.toggle('active', i === index);
      });
    }

    function syncPermissionsUI() {
      const canStruct = ModModes ? ModModes.canModifyStructure() : true;
      const canTitle = ModModes ? ModModes.canEditTitle() : true;

      dom.titleEl.contentEditable = canTitle ? 'true' : 'false';
      dom.btnDel.classList.toggle('disabled', !canStruct);
      if (dom.modeBadge && ModModes) dom.modeBadge.textContent = ModModes.getBadge();
    }

    function refresh() {
      if (document.activeElement) document.activeElement.blur();
      syncPermissionsUI();
      ModRenderer.renderGrid(dom.grid, state.rows, activeIndex, {
        onSelect: setActive,
        onBeforeChange: recordHistory,
        onChange: triggerSave,
        onNotify: setStatus
      });
    }

    function applyImportedData(newData) {
      recordHistory();
      newData.rows.forEach(r => {
        if (!r.id) r.id = SheetStore.uid();
        if (!r.lockedCols) r.lockedCols = {};
      });
      state.title = newData.title || state.title;
      state.rows = newData.rows;
      activeIndex = null;
      activeCol = null;
      dom.titleEl.textContent = state.title;
      refresh();
      triggerSave();
    }

    return {
      getContext: () => ({ rows: state.rows, activeIndex, activeCol }),
      setActive,
      refresh,
      save: triggerSave,
      recordHistory,

      addRow(position = 'below') {
        if (ModModes && !ModModes.canModifyStructure()) return;
        if (document.activeElement) document.activeElement.blur();
        recordHistory();
        const res = ModTemplates.addRow(state.rows, activeIndex, position);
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
        const res = SheetStore.undo(dom.titleEl.textContent, activeIndex, activeCol);
        if (!res) return;
        state = res.state;
        activeIndex = res.activeIndex;
        activeCol = res.activeCol;
        dom.titleEl.textContent = state.title;
        refresh();
        triggerSave();
      },

      redo() {
        const res = SheetStore.redo(dom.titleEl.textContent, activeIndex, activeCol);
        if (!res) return;
        state = res.state;
        activeIndex = res.activeIndex;
        activeCol = res.activeCol;
        dom.titleEl.textContent = state.title;
        refresh();
        triggerSave();
      },

      syncFromServer() {
        ModExporter.syncFromServer(serverState => {
          state = serverState;
          dom.titleEl.textContent = state.title;
          refresh();
        }, setStatus);
      },

      importFile(file) {
        ModExporter.importFile(file, applyImportedData, setStatus);
      },

      exportJson() {
        ModExporter.exportJson(state, dom.titleEl.textContent);
      },

      exportStaticHtml() {
        ModExporter.exportStaticHtml();
      },

      exportXlsx() {
        ModExporter.exportXlsx();
      }
    };
  }

  return { createController };
})();
