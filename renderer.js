window.SheetModules = window.SheetModules || {};

// Модуль рендеринга сетки таблицы и привязки событий ввода/буфера
window.SheetModules.renderer = (() => {
  let textChangedSinceFocus = false;

  // Вставка из буфера обмена в режиме обычного редактирования (без стилей)
  function handlePlainPaste(e) {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text/plain');
    if (!text) return;

    const selection = window.getSelection();
    if (!selection.rangeCount) return;

    selection.deleteFromDocument();
    const range = selection.getRangeAt(0);
    const textNode = document.createTextNode(text);
    range.insertNode(textNode);

    range.setStartAfter(textNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);

    e.currentTarget.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Копирование текста в системный буфер обмена (с резервом для HTTP/Android)
  async function copyToClipboard(text, onNotify) {
    const cleanText = (text || '').trim();
    if (!cleanText) {
      if (onNotify) onNotify('Пусто');
      return;
    }

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(cleanText);
        if (onNotify) onNotify('Скопировано ✓');
        return;
      }
    } catch (e) {}

    // Резервный способ копирования через скрытое текстовое поле
    const ta = document.createElement('textarea');
    ta.value = cleanText;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      if (onNotify) onNotify('Скопировано ✓');
    } catch (e) {
      if (onNotify) onNotify('Ошибка копирования');
    }
    document.body.removeChild(ta);
  }

  // Привязка жестов для режима «Вставка» (без вызова клавиатуры)
  function bindPasteModeGestures(cellEl, targetEl, rIdx, cIdx, canPaste, callbacks, onUpdate) {
    let lastTapTime = 0;
    let holdTimer = null;
    let startX = 0;
    let startY = 0;

    // 1. Долгое нажатие в область ячейки -> Копирование
    cellEl.addEventListener('pointerdown', e => {
      callbacks.onSelect(rIdx, cIdx);
      startX = e.clientX;
      startY = e.clientY;

      holdTimer = setTimeout(() => {
        if (navigator.vibrate) navigator.vibrate(35);
        copyToClipboard(targetEl.textContent, callbacks.onNotify);
      }, 450);
    });

    cellEl.addEventListener('pointermove', e => {
      if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
        clearTimeout(holdTimer);
      }
    });

    cellEl.addEventListener('pointerup', () => clearTimeout(holdTimer));
    cellEl.addEventListener('pointercancel', () => clearTimeout(holdTimer));
    cellEl.addEventListener('contextmenu', e => e.preventDefault());

    // 2. Двойной клик / двойной тап в область ячейки -> Вставка без стилей
    const performPaste = async () => {
      if (!canPaste) {
        if (callbacks.onNotify) callbacks.onNotify('Ячейка защищена 🔒');
        return;
      }
      try {
        const text = await navigator.clipboard.readText();
        if (!text) return;
        callbacks.onBeforeChange();
        targetEl.textContent = text;
        onUpdate(targetEl.innerHTML);
        callbacks.onChange();
        if (navigator.vibrate) navigator.vibrate(20);
      } catch (e) {
        if (callbacks.onNotify) callbacks.onNotify('Нет доступа к буферу');
      }
    };

    // Обработка двойного клика (ПК и Android Chrome)
    cellEl.addEventListener('dblclick', e => {
      e.preventDefault();
      performPaste();
    });

    // Надёжный перехват быстрого двойного тапа на сенсорных экранах
    cellEl.addEventListener('touchend', e => {
      const now = Date.now();
      if (now - lastTapTime > 0 && now - lastTapTime < 320) {
        e.preventDefault();
        lastTapTime = 0;
        performPaste();
      } else {
        lastTapTime = now;
      }
    });
  }

  // Настройка редактируемого элемента
  function bindEditable(el, rIdx, cIdx, canEdit, callbacks, onUpdate) {
    el.spellcheck = false;
    el.setAttribute('spellcheck', 'false');
    el.contentEditable = canEdit ? 'true' : 'false';

    el.addEventListener('pointerdown', () => callbacks.onSelect(rIdx, cIdx));
    if (!canEdit) return;

    el.addEventListener('focus', () => {
      callbacks.onSelect(rIdx, cIdx);
      textChangedSinceFocus = false;
    });

    el.addEventListener('paste', handlePlainPaste);

    el.addEventListener('input', () => {
      if (!textChangedSinceFocus) {
        callbacks.onBeforeChange();
        textChangedSinceFocus = true;
      }
      onUpdate(el.innerHTML);
      callbacks.onChange();
    });
  }

  // Полная отрисовка всех строк и ячеек таблицы
  function renderGrid(gridEl, rows, activeIndex, callbacks) {
    const ModTemplates = window.SheetModules.templates;
    const ModModes = window.SheetModules.modes || null;
    const isPasteMode = ModModes && ModModes.getMode() === 'paste';

    gridEl.innerHTML = '';

    rows.forEach((row, rIdx) => {
      const tpl = ModTemplates.getTemplate(row.tpl);
      const clone = tpl.el.content.cloneNode(true);
      const group = clone.querySelector('.row-group');
      if (rIdx === activeIndex) group.classList.add('active');

      group.querySelectorAll('.cell').forEach((cell, cIdx) => {
        const col = cell.dataset.col !== undefined ? Number(cell.dataset.col) : cIdx;
        const fields = cell.querySelectorAll('[data-field]');

        const locked = ModModes ? ModModes.isCellLocked(rows, rIdx, col) : false;
        const canEdit = ModModes ? ModModes.canEditCell(rows, rIdx, col) : true;
        const canPaste = ModModes ? ModModes.canPasteCell(rows, rIdx, col) : false;
        if (locked) cell.classList.add('is-locked');

        if (fields.length > 0) {
          // Ячейка-контейнер с вложенными полями (data-field)
          if (typeof row.cols[col] !== 'object' || row.cols[col] === null) {
            const oldText = row.cols[col];
            row.cols[col] = {};
            if (oldText) row.cols[col][fields[0].dataset.field] = oldText;
          }

          fields.forEach(fieldEl => {
            const key = fieldEl.dataset.field;
            if (row.cols[col][key] !== undefined) {
              fieldEl.innerHTML = row.cols[col][key];
            } else {
              row.cols[col][key] = fieldEl.innerHTML;
            }
            bindEditable(fieldEl, rIdx, col, canEdit, callbacks, val => {
              rows[rIdx].cols[col][key] = val;
            });
          });

          if (isPasteMode) {
            bindPasteModeGestures(cell, fields[0], rIdx, col, canPaste, callbacks, val => {
              rows[rIdx].cols[col][fields[0].dataset.field] = val;
            });
          } else {
            cell.addEventListener('pointerdown', () => callbacks.onSelect(rIdx, col));
            cell.addEventListener('click', e => {
              if (e.target === cell && fields[0] && canEdit) fields[0].focus();
            });
          }
        } else {
          // Одиночная ячейка
          if (typeof row.cols[col] === 'object' && row.cols[col] !== null) {
            row.cols[col] = Object.values(row.cols[col]).filter(Boolean).join(' ');
          }
          if (row.cols[col] !== undefined) {
            cell.innerHTML = row.cols[col];
          } else {
            row.cols[col] = cell.innerHTML;
          }
          bindEditable(cell, rIdx, col, canEdit, callbacks, val => {
            rows[rIdx].cols[col] = val;
          });

          if (isPasteMode) {
            bindPasteModeGestures(cell, cell, rIdx, col, canPaste, callbacks, val => {
              rows[rIdx].cols[col] = val;
            });
          }
        }
      });

      gridEl.appendChild(clone);
    });
  }

  return { renderGrid, handlePlainPaste };
})();
