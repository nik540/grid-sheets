window.SheetModules = window.SheetModules || {};

window.SheetModules.renderer = (() => {
  let textChangedSinceFocus = false;

  function bindEditable(el, rIdx, cIdx, canEdit, callbacks, onUpdate) {
    const ModClipboard = window.SheetModules.clipboard;

    el.spellcheck = false;
    el.setAttribute('spellcheck', 'false');
    el.contentEditable = canEdit ? 'true' : 'false';

    el.addEventListener('pointerdown', () => callbacks.onSelect(rIdx, cIdx));
    if (!canEdit) return;

    el.addEventListener('focus', () => {
      callbacks.onSelect(rIdx, cIdx);
      textChangedSinceFocus = false;
    });

    el.addEventListener('paste', ModClipboard.handlePlainPaste);

    el.addEventListener('input', () => {
      if (!textChangedSinceFocus) {
        callbacks.onBeforeChange();
        textChangedSinceFocus = true;
      }
      onUpdate(el.innerHTML);
      callbacks.onChange();
    });
  }

  function renderGrid(gridEl, rows, activeIndex, callbacks) {
    const ModTemplates = window.SheetModules.templates;
    const ModModes = window.SheetModules.modes || null;
    const ModClipboard = window.SheetModules.clipboard;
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
          const firstField = fields[0];
          const firstKey = firstField.dataset.field;

          if (typeof row.cols[col] !== 'object' || row.cols[col] === null) {
            const oldText = row.cols[col];
            row.cols[col] = {};
            if (oldText) row.cols[col][firstKey] = oldText;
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
            ModClipboard.bindPasteModeGestures(cell, firstField, rIdx, col, canPaste, callbacks, val => {
              rows[rIdx].cols[col][firstKey] = val;
            });
          } else {
            cell.addEventListener('pointerdown', () => callbacks.onSelect(rIdx, col));
            cell.addEventListener('click', e => {
              if (e.target === cell && firstField && canEdit) firstField.focus();
            });
          }
        } else {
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
            ModClipboard.bindPasteModeGestures(cell, cell, rIdx, col, canPaste, callbacks, val => {
              rows[rIdx].cols[col] = val;
            });
          }
        }
      });

      gridEl.appendChild(clone);
    });
  }

  return { renderGrid };
})();
