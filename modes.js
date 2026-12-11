window.SheetModules = window.SheetModules || {};

window.SheetModules.modes = (() => {
  const MODE_KEY = 'grid_sheet_mode_v2';
  const MODES = [
    { id: 'read', name: '👁 Чтение', badge: 'Чтение' },
    { id: 'edit', name: '✏ Редакт.', badge: '' },
    { id: 'paste', name: '📋 Вставка', badge: 'Вставка' },
    /*
    // Чтобы вернуть режимы Админ и Ограниченный — раскомментируйте эти строки:
    { id: 'admin', name: '🛡 Админ', badge: 'Админ' },
    { id: 'restricted', name: '🔐 Огранич.', badge: 'Огранич.' }
    */
  ];

  // По умолчанию активен режим чтения; если сохранён отключённый режим — сброс на 'read'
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
    // if (currentMode === 'admin') return true;
    return !isCellLocked(rows, rowIndex, colIndex);
  }

  function canPasteCell(rows, rowIndex, colIndex) {
    if (currentMode !== 'paste') return false;
    return !isCellLocked(rows, rowIndex, colIndex);
  }

  function canEditTitle() {
    return currentMode === 'edit'; // || currentMode === 'admin';
  }

  function canModifyStructure() {
    return currentMode === 'edit' || currentMode === 'paste'; // || currentMode === 'admin';
  }

  /*
  // Функция блокировки разделов, строк и ячеек (для режима Админ)
  function toggleLock(targetType, rows, rowIndex, colIndex) {
    const row = rows[rowIndex];
    if (!row) return;

    if (targetType === 'section') {
      for (let i = rowIndex; i >= 0; i--) {
        if (rows[i].tpl === 'header') {
          rows[i].locked = !rows[i].locked;
          return;
        }
      }
    } else if (targetType === 'row') {
      row.locked = !row.locked;
    } else if (targetType === 'cell') {
      if (!row.lockedCols) row.lockedCols = {};
      row.lockedCols[colIndex] = !row.lockedCols[colIndex];
    }
  }
  */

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

    /*
    // Панель блокировки элементов (доступна только при включённом режиме Админ)
    const { rows, activeIndex, activeCol } = app.getContext();
    if (currentMode === 'admin' && activeIndex !== null && rows[activeIndex]) {
      const adminSec = document.createElement('div');
      adminSec.className = 'menu-section';

      const row = rows[activeIndex];
      const hasHeaderAbove = rows.slice(0, activeIndex + 1).some(r => r.tpl === 'header');

      if (hasHeaderAbove) {
        const secLocked = isSectionLocked(rows, activeIndex);
        const btnSec = document.createElement('div');
        btnSec.className = 'option';
        btnSec.textContent = secLocked ? '🔓 Разблокировать раздел' : '🔒 Заблокировать весь раздел';
        btnSec.addEventListener('click', () => {
          app.recordHistory();
          toggleLock('section', rows, activeIndex, activeCol);
          app.refresh();
          app.save();
          closeMenu();
        });
        adminSec.appendChild(btnSec);
      }

      const btnRow = document.createElement('div');
      btnRow.className = 'option';
      btnRow.textContent = row.locked ? '🔓 Разблокировать строку' : '🔒 Заблокировать строку';
      btnRow.addEventListener('click', () => {
        app.recordHistory();
        toggleLock('row', rows, activeIndex, activeCol);
        app.refresh();
        app.save();
        closeMenu();
      });
      adminSec.appendChild(btnRow);

      if (activeCol !== null) {
        const cellLocked = Boolean(row.lockedCols && row.lockedCols[activeCol]);
        const btnCell = document.createElement('div');
        btnCell.className = 'option';
        btnCell.textContent = cellLocked
          ? `🔓 Разблокировать ячейку (${activeCol + 1})`
          : `🔒 Заблокировать ячейку (${activeCol + 1})`;
        btnCell.addEventListener('click', () => {
          app.recordHistory();
          toggleLock('cell', rows, activeIndex, activeCol);
          app.refresh();
          app.save();
          closeMenu();
        });
        adminSec.appendChild(btnCell);
      }

      container.appendChild(adminSec);
    }
    */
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
