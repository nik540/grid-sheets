window.SheetModules = window.SheetModules || {};

// Модуль операций над таблицей: строки, шаблоны, история (Undo/Redo) и координация экспорта
window.SheetModules.actions = (() => {
  function createController(dom) {
    const ModModes = window.SheetModules.modes || null;
    const ModTemplates = window.SheetModules.templates;
    const ModExporter = window.SheetModules.exporter;
    const ModCarousel = window.SheetModules.carousel;

    let activeIndex = null;
    let activeCol = null;

    const setStatus = msg => { dom.statusEl.textContent = msg; };

    function syncPermissionsUI() {
      const canStruct = ModModes ? ModModes.canModifyStructure() : true;
      const canTitle = ModModes ? ModModes.canEditTitle() : true;

      dom.titleEl.contentEditable = canTitle ? 'true' : 'false';
      dom.btnDel.classList.toggle('disabled', !canStruct);
      if (dom.modeBadge && ModModes) dom.modeBadge.textContent = ModModes.getBadge();
    }

    const carousel = ModCarousel.createCarousel(dom, {
      onDocChanged(item) {
        activeIndex = null;
        activeCol = null;
        SheetStore.setCurrentDocId(item.id);
        SheetStore.setActiveState(item.doc);
      },
      onCellSelect(rIdx, col, docIdx) {
        if (docIdx !== carousel.getCurrentIndex()) {
          carousel.selectDocByIndex(docIdx, false);
        }
        activeIndex = rIdx;
        activeCol = col;
        carousel.highlightActiveRow(activeIndex);
      },
      onBeforeChange: () => SheetStore.pushHistory(dom.titleEl.textContent, activeIndex, activeCol),
      onChange: () => triggerSave(),
      onNotify: setStatus
    });

    const triggerSave = () => {
      const item = carousel.getCurrentItem();
      if (item) item.doc.title = dom.titleEl.textContent;
      SheetStore.save(dom.titleEl.textContent, setStatus, carousel.handleRenamed);
    };

    const saveNow = () => {
      const item = carousel.getCurrentItem();
      if (item) item.doc.title = dom.titleEl.textContent;
      SheetStore.saveNow(dom.titleEl.textContent, setStatus, carousel.handleRenamed);
    };

    const recordHistory = () => SheetStore.pushHistory(dom.titleEl.textContent, activeIndex, activeCol);

    function setActive(index, col = null) {
      activeIndex = index;
      activeCol = col;
      carousel.highlightActiveRow(activeIndex);
    }

    function refresh() {
      if (document.activeElement && document.activeElement !== dom.titleEl) {
        document.activeElement.blur();
      }
      syncPermissionsUI();
      carousel.renderActiveContainer(activeIndex);
    }

    function applyImportedData(newData) {
      const item = carousel.getCurrentItem();
      if (!item) return;
      recordHistory();
      newData.rows.forEach(r => {
        if (!r.id) r.id = SheetStore.uid();
        if (!r.lockedCols) r.lockedCols = {};
      });
      item.doc.title = newData.title || item.doc.title;
      item.doc.rows = newData.rows;
      SheetStore.setActiveState(item.doc);
      activeIndex = null;
      activeCol = null;
      dom.titleEl.textContent = item.doc.title;
      refresh();
      saveNow();
    }

    return {
      getContext: () => ({ rows: carousel.getCurrentItem().doc.rows, activeIndex, activeCol }),
      setActive,
      selectDocByIndex: carousel.selectDocByIndex,
      selectDocById: carousel.selectDocById,
      refresh,
      save: triggerSave,
      saveNow,
      recordHistory,

      addRow(position = 'below') {
        if (ModModes && !ModModes.canModifyStructure()) return;
        if (document.activeElement) document.activeElement.blur();
        const item = carousel.getCurrentItem();
        const containerEl = carousel.getActiveContainer();
        recordHistory();
        const res = ModTemplates.addRow(item.doc.rows, activeIndex, position);
        activeIndex = res.activeIndex;
        refresh();
        if (res.scrolled && containerEl) containerEl.scrollTop = containerEl.scrollHeight;
        triggerSave();
      },

      deleteRow() {
        if (ModModes && !ModModes.canModifyStructure()) return;
        const item = carousel.getCurrentItem();
        if (!item.doc.rows.length) return;
        if (document.activeElement) document.activeElement.blur();
        recordHistory();
        activeIndex = ModTemplates.deleteRow(item.doc.rows, activeIndex);
        refresh();
        triggerSave();
      },

      convertActiveRow(newTplId) {
        const item = carousel.getCurrentItem();
        if (activeIndex === null || !item.doc.rows[activeIndex]) return;
        if (item.doc.rows[activeIndex].tpl === newTplId) return;
        recordHistory();
        if (ModTemplates.convertRow(item.doc.rows, activeIndex, newTplId)) {
          refresh();
          triggerSave();
        }
      },

      undo() {
        const res = SheetStore.undo(dom.titleEl.textContent, activeIndex, activeCol);
        if (!res) return;
        const item = carousel.getCurrentItem();
        item.doc = res.state;
        activeIndex = res.activeIndex;
        activeCol = res.activeCol;
        dom.titleEl.textContent = item.doc.title;
        refresh();
        triggerSave();
      },

      redo() {
        const res = SheetStore.redo(dom.titleEl.textContent, activeIndex, activeCol);
        if (!res) return;
        const item = carousel.getCurrentItem();
        item.doc = res.state;
        activeIndex = res.activeIndex;
        activeCol = res.activeCol;
        dom.titleEl.textContent = item.doc.title;
        refresh();
        triggerSave();
      },

      async syncFromServer(targetDocId = null) {
        setStatus('Загрузка...');
        const items = await SheetStore.loadAllFromServer();
        syncPermissionsUI();
        if (items && items.length > 0) {
          carousel.setDocs(items, targetDocId);
          activeIndex = null;
          activeCol = null;
          carousel.renderAllContainers(null);
          carousel.scrollToCurrentInstant();
          setStatus('Готово ✓');
        } else {
          carousel.renderAllContainers(activeIndex);
          setStatus('Локально');
        }
      },

      importFile(file) {
        ModExporter.importFile(file, applyImportedData, setStatus);
      },

      exportJson() {
        ModExporter.exportJson(carousel.getCurrentItem().doc, dom.titleEl.textContent);
      },

      exportStaticHtml(exportAll = false) {
        ModExporter.exportStaticHtml(exportAll);
      },

      exportXlsx() {
        ModExporter.exportXlsx();
      }
    };
  }

  return { createController };
})();
