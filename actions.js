window.AppActions = (function() {
  const { state, getActiveContainer } = window.AppState;
  const { createRowElement } = window.AppRender;
  const { scheduleSave } = window.AppStorage;

  const mainCarousel = document.getElementById('main-carousel');
  const contextMenu = document.getElementById('context-menu');

  function getRowTemplate() {
    const tpl = document.getElementById('tpl-default');
    const row = tpl.content.firstElementChild.cloneNode(true);
    row.querySelectorAll('.sub-el').forEach(el => {
      if (el.dataset.field === 'price') el.textContent = '0';
      else if (el.dataset.field === 'qty') el.textContent = '1';
      else el.textContent = '';
    });
    return row;
  }

  function addRow(afterRow = null) {
    const container = getActiveContainer();
    if (!container) return;
    const newRow = getRowTemplate();
    if (afterRow && afterRow.parentNode === container) {
      afterRow.after(newRow);
    } else {
      container.appendChild(newRow);
    }
    const firstEditable = newRow.querySelector('.sub-el');
    if (firstEditable) firstEditable.focus();
    scheduleSave();
  }

  function hideContextMenu() {
    contextMenu.classList.add('hidden');
  }

  function showContextMenu(x, y, cell, subEl) {
    state.contextTargetCell = cell;
    state.contextTargetSubEl = subEl;
    contextMenu.classList.remove('hidden');

    const rect = contextMenu.getBoundingClientRect();
    const posX = Math.min(x, window.innerWidth - rect.width - 10);
    const posY = Math.min(y, window.innerHeight - rect.height - 10);
    contextMenu.style.left = `${Math.max(8, posX)}px`;
    contextMenu.style.top = `${Math.max(8, posY)}px`;
  }

  mainCarousel.addEventListener('input', (e) => {
    if (e.target.classList.contains('sub-el')) scheduleSave();
  });

  mainCarousel.addEventListener('contextmenu', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;
    e.preventDefault();
    const subEl = e.target.closest('.sub-el');
    showContextMenu(e.clientX, e.clientY, cell, subEl);
  });

  let longPressTimer = null;
  let touchStartPos = { x: 0, y: 0 };

  mainCarousel.addEventListener('touchstart', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;
    const touch = e.touches[0];
    touchStartPos = { x: touch.clientX, y: touch.clientY };
    const subEl = e.target.closest('.sub-el');

    longPressTimer = setTimeout(() => {
      if (navigator.vibrate) navigator.vibrate(25);
      showContextMenu(touch.clientX, touch.clientY, cell, subEl);
    }, 550);
  }, { passive: true });

  mainCarousel.addEventListener('touchmove', (e) => {
    if (!longPressTimer) return;
    const touch = e.touches[0];
    if (Math.abs(touch.clientX - touchStartPos.x) > 10 || Math.abs(touch.clientY - touchStartPos.y) > 10) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }, { passive: true });

  mainCarousel.addEventListener('touchend', () => {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  });

  document.addEventListener('click', (e) => {
    if (!contextMenu.contains(e.target)) hideContextMenu();
  });

  contextMenu.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn || !state.contextTargetCell) return;

    const action = btn.dataset.action;
    const cell = state.contextTargetCell;
    const row = cell.closest('.row');
    const subEl = state.contextTargetSubEl;

    if (action === 'add-sub') {
      const div = document.createElement('div');
      div.className = 'sub-el';
      div.dataset.field = `item_${cell.children.length}`;
      div.contentEditable = 'true';
      div.spellcheck = false;
      div.textContent = 'Текст';
      cell.appendChild(div);
      div.focus();
      scheduleSave();
    } else if (action === 'del-sub') {
      const target = subEl || cell.lastElementChild;
      if (target && cell.children.length > 1) {
        target.remove();
        scheduleSave();
      } else if (target) {
        target.textContent = '';
        scheduleSave();
      }
    } else if (action === 'toggle-header') {
      if (row) {
        row.classList.toggle('col-header');
        scheduleSave();
      }
    } else if (action === 'move-up' && row && row.previousElementSibling) {
      row.parentNode.insertBefore(row, row.previousElementSibling);
      scheduleSave();
    } else if (action === 'move-down' && row && row.nextElementSibling) {
      row.nextElementSibling.after(row);
      scheduleSave();
    } else if (action === 'add-row-below' && row) {
      addRow(row);
    } else if (action === 'del-row' && row) {
      const container = getActiveContainer();
      if (container && container.children.length > 1) {
        row.remove();
        scheduleSave();
      }
    }

    hideContextMenu();
  });

  return { addRow, createRowElement, hideContextMenu };
})();

