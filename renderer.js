window.SheetModules = window.SheetModules || {};

// Модуль рендеринга сетки таблицы и привязки событий ввода
window.SheetModules.renderer = (() => {
  let textChangedSinceFocus = false;

  // Вставка из буфера обмена строго в виде чистого текста без стилей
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

    // Перемещаем курсор в конец вставленного текста
    range.setStartAfter(textNode);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);

    // Запускаем событие input для срабатывания автосохранения и истории
    e.currentTarget.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Настройка редактируемого элемента (ячейки или вложенного поля)
  function bindEditable(el, rIdx, cIdx, canEdit, callbacks, onUpdate) {
    el.spellcheck = false;
    el.setAttribute('spellcheck', 'false');
    el.contentEditable = canEdit ? 'true' : 'false';

    // Выделение строки при касании
    el.addEventListener('pointerdown', () => callbacks.onSelect(rIdx, cIdx));
    if (!canEdit) return;

    // Сброс флага истории при установке курсора
    el.addEventListener('focus', () => {
      callbacks.onSelect(rIdx, cIdx);
      textChangedSinceFocus = false;
    });

    // Перехват вставки из буфера обмена (очистка HTML-стилей)
    el.addEventListener('paste', handlePlainPaste);

    // Сохранение данных и запись шага в историю при вводе текста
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

    gridEl.innerHTML = '';

    rows.forEach((row, rIdx) => {
      const tpl = ModTemplates.getTemplate(row.tpl);
      const clone = tpl.el.content.cloneNode(true);
      const group = clone.querySelector('.row-group');
      if (rIdx === activeIndex) group.classList.add('active');

      group.querySelectorAll('.cell').forEach((cell, cIdx) => {
        const col = cell.dataset.col !== undefined ? Number(cell.dataset.col) : cIdx;
        const fields = cell.querySelectorAll('[data-field]');

        // Проверка прав доступа и отображение замка
        const locked = ModModes ? ModModes.isCellLocked(rows, rIdx, col) : false;
        const canEdit = ModModes ? ModModes.canEditCell(rows, rIdx, col) : true;
        if (locked) cell.classList.add('is-locked');

        if (fields.length > 0) {
          // Обработка ячейки-контейнера с несколькими полями (data-field)
          cell.addEventListener('pointerdown', () => callbacks.onSelect(rIdx, col));
          cell.addEventListener('click', e => {
            if (e.target === cell && fields[0] && canEdit) fields[0].focus();
          });

          // Преобразование строки в объект полей при конвертации шаблона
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
        } else {
          // Обработка обычной одиночной ячейки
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
        }
      });

      gridEl.appendChild(clone);
    });
  }

  return { renderGrid, handlePlainPaste };
})();
