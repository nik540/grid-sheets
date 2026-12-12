window.SheetModules = window.SheetModules || {};

window.SheetModules.modes = (() => {
  const MODE_KEY = 'grid_sheet_mode_v2';
  const MODES = [
    { id: 'read', name: '👁 Чтение', badge: 'Чтение' },
    { id: 'edit', name: '✏ Редакт.', badge: '' },
    { id: 'paste', name: '📋 Вставка', badge: 'Вставка' }
    /*
    { id: 'admin', name: '🛡 Админ', badge: 'Админ' },
    { id: 'restricted', name: '🔐 Огранич.', badge: 'Огранич.' }
    */
  ];

  let currentMode = 'read';
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved && MODES.some(m => m.id === saved)) {
      currentMode = saved;
    }
  } catch (e) {}

  function setMode(id, app) {
    currentMode = id;
    try {
      localStorage.setItem(MODE_KEY, id);
    } catch (e) {}
    app.refresh();
  }

  function isSectionLocked(rows, rowIndex) {
    for (let i = rowIndex; i >= 0; i--) {
      if (rows[i].tpl === 'header') {
        return Boolean(rows[i].locked);
      }
    }
    return false;
  }

  function isCellLocked(rows, rowIndex, colIndex) {
    const row = rows[rowIndex];
    if (!row) return false;
    if (row.locked) return true;
    if (row.lockedCols && row.lockedCols[colIndex]) return true;
    if (isSectionLocked(rows, rowIndex)) return true;
    return false;
  }

  function canEditCell(rows, rowIndex, colIndex) {
    if (currentMode === 'read' || currentMode === 'paste') return false;
    return !isCellLocked(rows, rowIndex, colIndex);
  }

  function canPasteCell(rows, rowIndex, colIndex) {
    if (currentMode !== 'paste') return false;
    return !isCellLocked(rows, rowIndex, colIndex);
  }

  function canEditTitle() {
    return currentMode === 'edit';
  }

  function canModifyStructure() {
    return currentMode === 'edit' || currentMode === 'paste';
  }

  function renderMenu(container, closeMenu, app) {
    const section = document.createElement('div');
    section.className = 'menu-section';
    section.innerHTML = `<div class="option-grid grid-3"></div>`;
    const grid = section.querySelector('.option-grid');

    MODES.forEach(m => {
      const opt = document.createElement('div');
      opt.className = 'option' + (m.id === currentMode ? ' selected' : '');
      opt.textContent = m.name;
      opt.addEventListener('click', () => {
        setMode(m.id, app);
        closeMenu();
      });
      grid.appendChild(opt);
    });

    container.appendChild(section);
  }

  function getBadge() {
    const found = MODES.find(m => m.id === currentMode);
    return found ? found.badge : '';
  }

  return {
    getMode: () => currentMode,
    getBadge,
    isCellLocked,
    canEditCell,
    canPasteCell,
    canEditTitle,
    canModifyStructure,
    renderMenu
  };
})();
