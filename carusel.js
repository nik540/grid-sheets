window.SheetModules = window.SheetModules || {};

// Модуль горизонтальной карусели (.main > .container) и навигации между таблицами
window.SheetModules.carousel = (() => {
  function createCarousel(dom, handlers) {
    const ModRenderer = window.SheetModules.renderer;

    let docsList = [{ id: SheetStore.getCurrentDocId(), doc: SheetStore.load() }];
    let currentDocIdx = 0;

    const getCurrentItem = () => docsList[currentDocIdx] || docsList[0];
    const getActiveContainer = () => dom.mainCarousel.querySelectorAll('.container')[currentDocIdx] || null;

    function updateCounterBadge() {
      if (!dom.docCounter) return;
      dom.docCounter.textContent = docsList.length > 1
        ? `${currentDocIdx + 1}/${docsList.length}`
        : '';
    }

    function syncTopBarTitle() {
      const item = getCurrentItem();
      if (!item) return;
      if (document.activeElement !== dom.titleEl) {
        dom.titleEl.textContent = item.doc.title || 'Новая таблица';
      }
      updateCounterBadge();
    }

    function handleRenamed(oldId, newId) {
      const item = docsList.find(d => d.id === oldId);
      if (item) item.id = newId;
      const container = getActiveContainer();
      if (container) container.dataset.docId = newId;
    }

    function selectDocByIndex(idx, shouldScroll = false) {
      if (idx < 0 || idx >= docsList.length) return;
      const changed = idx !== currentDocIdx;
      currentDocIdx = idx;
      const item = docsList[currentDocIdx];

      if (changed) {
        handlers.onDocChanged(item);
        dom.mainCarousel.querySelectorAll('.row-group.active').forEach(g => g.classList.remove('active'));
      }

      syncTopBarTitle();

      if (shouldScroll) {
        const containers = dom.mainCarousel.querySelectorAll('.container');
        if (containers[idx]) {
          containers[idx].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }
    }

    function selectDocById(docId, shouldScroll = true) {
      const idx = docsList.findIndex(d => d.id === docId);
      if (idx !== -1) selectDocByIndex(idx, shouldScroll);
    }

    function highlightActiveRow(activeIndex) {
      dom.mainCarousel.querySelectorAll('.container').forEach((cont, cIdx) => {
        cont.querySelectorAll('.row-group').forEach((g, rIdx) => {
          g.classList.toggle('active', cIdx === currentDocIdx && rIdx === activeIndex);
        });
      });
    }

    function renderAllContainers(activeIndex) {
      dom.mainCarousel.innerHTML = '';

      docsList.forEach((item, dIdx) => {
        const containerEl = document.createElement('div');
        containerEl.className = 'container';
        containerEl.dataset.docId = item.id;

        ModRenderer.renderGrid(containerEl, item.doc.rows, dIdx === currentDocIdx ? activeIndex : null, {
          onSelect: (rIdx, col) => handlers.onCellSelect(rIdx, col, dIdx),
          onBeforeChange: () => {
            if (dIdx !== currentDocIdx) selectDocByIndex(dIdx, false);
            handlers.onBeforeChange();
          },
          onChange: () => {
            if (dIdx !== currentDocIdx) selectDocByIndex(dIdx, false);
            handlers.onChange();
          },
          onNotify: handlers.onNotify
        });

        dom.mainCarousel.appendChild(containerEl);
      });

      syncTopBarTitle();
    }

    function renderActiveContainer(activeIndex) {
      const containerEl = getActiveContainer();
      const item = getCurrentItem();
      if (!containerEl || !item) return renderAllContainers(activeIndex);

      ModRenderer.renderGrid(containerEl, item.doc.rows, activeIndex, {
        onSelect: (rIdx, col) => handlers.onCellSelect(rIdx, col, currentDocIdx),
        onBeforeChange: handlers.onBeforeChange,
        onChange: handlers.onChange,
        onNotify: handlers.onNotify
      });
      syncTopBarTitle();
    }

    function setDocs(items, targetDocId = null) {
      docsList = items;
      const desiredId = targetDocId || SheetStore.getCurrentDocId();
      const foundIdx = docsList.findIndex(d => d.id === desiredId);
      currentDocIdx = foundIdx !== -1 ? foundIdx : 0;

      const activeItem = docsList[currentDocIdx];
      SheetStore.setCurrentDocId(activeItem.id);
      SheetStore.setActiveState(activeItem.doc);
      return activeItem;
    }

    function scrollToCurrentInstant() {
      const containers = dom.mainCarousel.querySelectorAll('.container');
      if (containers[currentDocIdx]) {
        containers[currentDocIdx].scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
      }
    }

    return {
      getCurrentItem,
      getCurrentIndex: () => currentDocIdx,
      getActiveContainer,
      syncTopBarTitle,
      handleRenamed,
      selectDocByIndex,
      selectDocById,
      highlightActiveRow,
      renderAllContainers,
      renderActiveContainer,
      setDocs,
      scrollToCurrentInstant
    };
  }

  return { createCarousel };
})();
