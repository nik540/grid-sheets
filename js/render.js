window.AppRender = (function() {
  function createRowElement(rowData) {
    const tplKey = rowData.tpl || 'default';
    const tpl = document.getElementById(`tpl-${tplKey}`) || document.getElementById('tpl-default');
    const rowEl = tpl.content.firstElementChild.cloneNode(true);

    if (rowData.header) {
      rowEl.classList.add('col-header');
    } else {
      rowEl.classList.remove('col-header');
    }

    const cols = Array.isArray(rowData.cols) ? rowData.cols : [];
    rowEl.querySelectorAll('.cell').forEach((cellEl, idx) => {
      const colIdx = Number(cellEl.dataset.col ?? idx);
      const colData = cols[colIdx];
      if (colData === undefined) return;

      if (typeof colData === 'object' && colData !== null) {
        const keys = Object.keys(colData);
        const existingSubs = Array.from(cellEl.querySelectorAll('.sub-el'));

        keys.forEach((key, kIdx) => {
          let sub = cellEl.querySelector(`.sub-el[data-field="${key}"]`) || existingSubs[kIdx];
          if (!sub) {
            sub = document.createElement('div');
            sub.className = 'sub-el';
            sub.contentEditable = 'true';
            sub.spellcheck = false;
            cellEl.appendChild(sub);
          }
          sub.dataset.field = key;
          sub.textContent = colData[key] ?? '';
        });

        existingSubs.forEach(sub => {
          if (!keys.includes(sub.dataset.field)) sub.remove();
        });
      } else {
        const sub = cellEl.querySelector('.sub-el');
        if (sub) sub.textContent = String(colData);
        else cellEl.textContent = String(colData);
      }
    });

    return rowEl;
  }

  function renderDoc(docId, docData) {
    let container = document.querySelector(`#main-carousel .container[data-doc-id="${docId}"]`);
    if (!container) {
      container = document.createElement('div');
      container.className = 'container';
      container.dataset.docId = docId;
      document.getElementById('main-carousel').appendChild(container);
    }

    container.innerHTML = '';
    const rows = (docData && Array.isArray(docData.rows)) ? docData.rows : [];
    if (rows.length === 0) {
      container.appendChild(createRowElement({ tpl: 'default', header: false, cols: [] }));
    } else {
      rows.forEach(r => container.appendChild(createRowElement(r)));
    }
  }

  return { createRowElement, renderDoc };
})();
