window.AppState = (function() {
  const state = {
    activeDocId: 'default',
    docsList: [],
    isServerOnline: false,
    contextTargetCell: null,
    contextTargetSubEl: null
  };

  function getActiveContainer() {
    return document.querySelector(`#main-carousel .container[data-doc-id="${state.activeDocId}"]`)
      || document.querySelector('#main-carousel .container');
  }

  function extractSheetData(docId = state.activeDocId) {
    const container = document.querySelector(`#main-carousel .container[data-doc-id="${docId}"]`)
      || getActiveContainer();
    const meta = state.docsList.find(d => d.id === docId);
    const title = meta ? meta.title : 'Таблица';

    const rows = [];
    if (container) {
      container.querySelectorAll('.row').forEach(rowEl => {
        const tpl = rowEl.dataset.tpl || 'default';
        const header = rowEl.classList.contains('col-header');
        const cols = [];

        rowEl.querySelectorAll('.cell').forEach(cellEl => {
          const colIdx = Number(cellEl.dataset.col || cols.length);
          const subEls = cellEl.querySelectorAll('.sub-el');
          if (subEls.length > 0) {
            const obj = {};
            subEls.forEach((sub, idx) => {
              const field = sub.dataset.field || `item_${idx}`;
              obj[field] = sub.textContent;
            });
            cols[colIdx] = obj;
          } else {
            cols[colIdx] = cellEl.textContent;
          }
        });

        rows.push({ tpl, header, cols });
      });
    }

    return {
      title,
      updatedAt: Date.now(),
      rows
    };
  }

  return { state, getActiveContainer, extractSheetData };
})();
