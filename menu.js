window.SheetModules = window.SheetModules || {};

window.SheetModules.menu = (() => {
  let dom = {};

  function init(appApi) {
    dom = {
      btnAdd: document.getElementById('btn-add'),
      overlay: document.getElementById('overlay'),
      tplMenu: document.getElementById('tpl-menu'),
      insertPosSection: document.getElementById('insert-pos-section'),
      btnAddAbove: document.getElementById('btn-add-above'),
      btnAddBelow: document.getElementById('btn-add-below'),
      tplSection: document.getElementById('tpl-section'),
      tplList: document.getElementById('tpl-list'),
      convertSection: document.getElementById('convert-section'),
      convertList: document.getElementById('convert-list'),
      moduleSections: document.getElementById('module-sections'),
      historySection: document.getElementById('history-section'),
      btnUndo: document.getElementById('btn-undo'),
      btnRedo: document.getElementById('btn-redo'),
      btnDocsManager: document.getElementById('btn-docs-manager'),
      btnSave: document.getElementById('btn-save'),
      btnImport: document.getElementById('btn-import'),
      fileImportInput: document.getElementById('file-import-input'),
      btnExport: document.getElementById('btn-export'),
      btnExportHtml: document.getElementById('btn-export-html'),
      btnExportHtmlAll: document.getElementById('btn-export-html-all'),
      btnExportXlsx: document.getElementById('btn-export-xlsx')
    };

    const ModTemplates = window.SheetModules.templates;
    const ModDocs = window.SheetModules.docs || null;

    const initialTpl = ModTemplates.getTemplate(ModTemplates.getCurrentId());
    if (initialTpl && dom.btnAdd) {
      dom.btnAdd.textContent = `+ ${initialTpl.name}`;
    }

    ModTemplates.getAll().forEach(t => {
      const addOpt = document.createElement('div');
      addOpt.className = 'option';
      addOpt.dataset.tplId = t.id;
      addOpt.textContent = t.name;
      addOpt.addEventListener('click', () => {
        ModTemplates.setCurrentId(t.id);
        dom.btnAdd.textContent = `+ ${t.name}`;
        close();
      });
      dom.tplList.appendChild(addOpt);

      const convOpt = document.createElement('div');
      convOpt.className = 'option';
      convOpt.dataset.tplId = t.id;
      convOpt.textContent = `→ ${t.name}`;
      convOpt.addEventListener('click', () => {
        appApi.convertActiveRow(t.id);
        close();
      });
      dom.convertList.appendChild(convOpt);
    });

    if (dom.btnAddAbove) {
      dom.btnAddAbove.addEventListener('click', () => {
        appApi.addRow('above');
        close();
      });
    }

    if (dom.btnAddBelow) {
      dom.btnAddBelow.addEventListener('click', () => {
        appApi.addRow('below');
        close();
      });
    }

    let holdTimer = null;
    let longPressed = false;

    dom.btnAdd.addEventListener('pointerdown', () => {
      longPressed = false;
      holdTimer = setTimeout(() => {
        longPressed = true;
        if (navigator.vibrate) navigator.vibrate(35);
        open(appApi);
      }, 450);
    });

    dom.btnAdd.addEventListener('pointerup', () => {
      clearTimeout(holdTimer);
      if (!longPressed) appApi.addRow('below');
    });

    dom.btnAdd.addEventListener('pointercancel', () => clearTimeout(holdTimer));
    dom.btnAdd.addEventListener('contextmenu', e => e.preventDefault());

    if (dom.btnDocsManager && ModDocs) {
      dom.btnDocsManager.addEventListener('click', () => {
        close();
        ModDocs.openModal(appApi);
      });
    }

    if (dom.btnSave) {
      dom.btnSave.addEventListener('click', () => {
        appApi.saveNow();
        close();
      });
    }

    if (dom.btnImport && dom.fileImportInput) {
      dom.btnImport.addEventListener('click', () => {
        dom.fileImportInput.value = '';
        dom.fileImportInput.click();
        close();
      });

      dom.fileImportInput.addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        if (file) appApi.importFile(file);
      });
    }

    if (dom.btnExport) {
      dom.btnExport.addEventListener('click', () => {
        appApi.exportJson();
        close();
      });
    }

    if (dom.btnExportHtml) {
      dom.btnExportHtml.addEventListener('click', () => {
        appApi.exportStaticHtml(false);
        close();
      });
    }

    if (dom.btnExportHtmlAll) {
      dom.btnExportHtmlAll.addEventListener('click', () => {
        appApi.exportStaticHtml(true);
        close();
      });
    }

    if (dom.btnExportXlsx) {
      dom.btnExportXlsx.addEventListener('click', () => {
        appApi.exportXlsx();
        close();
      });
    }

    dom.btnUndo.addEventListener('click', () => { appApi.undo(); close(); });
    dom.btnRedo.addEventListener('click', () => { appApi.redo(); close(); });
    dom.overlay.addEventListener('click', close);
  }

  function open(appApi) {
    if (document.activeElement) document.activeElement.blur();

    const ModTemplates = window.SheetModules.templates;
    const ModThemes = window.SheetModules.themes || null;
    const ModModes = window.SheetModules.modes || null;

    const { rows, activeIndex } = appApi.getContext();
    const canStruct = ModModes ? ModModes.canModifyStructure() : true;
    const currentTpl = ModTemplates.getCurrentId();
    const hasActive = activeIndex !== null && Boolean(rows[activeIndex]);

    if (dom.insertPosSection) {
      dom.insertPosSection.style.display = (canStruct && hasActive) ? 'block' : 'none';
    }

    dom.tplSection.style.display = canStruct ? 'block' : 'none';
    dom.tplList.querySelectorAll('.option').forEach(el => {
      el.classList.toggle('selected', el.dataset.tplId === currentTpl);
    });

    dom.convertSection.style.display = (canStruct && hasActive) ? 'block' : 'none';
    if (hasActive) {
      const activeTpl = rows[activeIndex].tpl;
      dom.convertList.querySelectorAll('.option').forEach(el => {
        el.classList.toggle('selected', el.dataset.tplId === activeTpl);
      });
    }

    dom.moduleSections.innerHTML = '';
    if (ModThemes) ModThemes.renderMenu(dom.moduleSections, close, appApi);
    if (ModModes) ModModes.renderMenu(dom.moduleSections, close, appApi);

    const isReadOnly = ModModes && ModModes.getMode() === 'read';
    dom.historySection.style.display = isReadOnly ? 'none' : 'flex';
    dom.btnUndo.classList.toggle('disabled', !SheetStore.canUndo());
    dom.btnRedo.classList.toggle('disabled', !SheetStore.canRedo());

    dom.overlay.style.display = 'block';
    dom.tplMenu.style.display = 'block';
  }

  function close() {
    dom.overlay.style.display = 'none';
    dom.tplMenu.style.display = 'none';
  }

  return { init, open, close };
})();
