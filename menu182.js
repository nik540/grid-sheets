// Модуль всплывающего меню и обработки короткого/долгого нажатия на кнопку "+"
window.SheetModules = window.SheetModules || {};

window.SheetModules.menu = (() => {
  let dom = {};

  function init(appApi) {
    dom = {
      btnAdd: document.getElementById('btn-add'),
      overlay: document.getElementById('overlay'),
      tplMenu: document.getElementById('tpl-menu'),
      tplSection: document.getElementById('tpl-section'),
      tplList: document.getElementById('tpl-list'),
      convertSection: document.getElementById('convert-section'),
      convertList: document.getElementById('convert-list'),
      moduleSections: document.getElementById('module-sections'),
      historySection: document.getElementById('history-section'),
      btnUndo: document.getElementById('btn-undo'),
      btnRedo: document.getElementById('btn-redo')
    };

    const ModTemplates = window.SheetModules.templates;

    // Заполнение списков шаблонов и конвертации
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

    // Обработка короткого тапа (добавить строку) и долгого удержания (меню)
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
      if (!longPressed) appApi.addRow();
    });

    dom.btnAdd.addEventListener('pointercancel', () => clearTimeout(holdTimer));
    dom.btnAdd.addEventListener('contextmenu', e => e.preventDefault());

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

    // Раздел выбора шаблона
    dom.tplSection.style.display = canStruct ? 'block' : 'none';
    dom.tplList.querySelectorAll('.option').forEach(el => {
      el.classList.toggle('selected', el.dataset.tplId === currentTpl);
    });

    // Раздел смены формата активной строки
    const hasActive = activeIndex !== null && Boolean(rows[activeIndex]);
    dom.convertSection.style.display = (canStruct && hasActive) ? 'block' : 'none';
    if (hasActive) {
      const activeTpl = rows[activeIndex].tpl;
      dom.convertList.querySelectorAll('.option').forEach(el => {
        el.classList.toggle('selected', el.dataset.tplId === activeTpl);
      });
    }

    // Вставка разделов из подключённых модулей (Темы, Режимы и т.д.)
    dom.moduleSections.innerHTML = '';
    if (ModThemes) ModThemes.renderMenu(dom.moduleSections, close, appApi);
    if (ModModes) ModModes.renderMenu(dom.moduleSections, close, appApi);

    // Кнопки Undo / Redo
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
