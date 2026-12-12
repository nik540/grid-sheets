window.AppCarousel = (function() {
  const { state, getActiveContainer } = window.AppState;
  const { renderDoc } = window.AppRender;
  const { fetchDocsList, loadDocFromServer, createDocOnServer, deleteDocOnServer, saveNow } = window.AppStorage;

  const mainCarousel = document.getElementById('main-carousel');
  const docTabs = document.getElementById('doc-tabs');

  function renderTabs() {
    docTabs.innerHTML = '';
    state.docsList.forEach(doc => {
      const btn = document.createElement('button');
      btn.className = 'doc-tab' + (doc.id === state.activeDocId ? ' active' : '');
      btn.textContent = doc.title;
      btn.dataset.docId = doc.id;
      btn.addEventListener('click', () => switchToDoc(doc.id, true));
      docTabs.appendChild(btn);
    });
  }

  function ensureContainers() {
    const existingIds = new Set(
      Array.from(mainCarousel.querySelectorAll('.container')).map(c => c.dataset.docId)
    );
    state.docsList.forEach(doc => {
      if (!existingIds.has(doc.id)) {
        const div = document.createElement('div');
        div.className = 'container';
        div.dataset.docId = doc.id;
        mainCarousel.appendChild(div);
      }
    });
    Array.from(mainCarousel.querySelectorAll('.container')).forEach(c => {
      if (!state.docsList.some(d => d.id === c.dataset.docId) && state.docsList.length > 0) {
        c.remove();
      }
    });
  }

  async function preloadAllDocs() {
    for (const doc of state.docsList) {
      if (doc.id === state.activeDocId) continue;
      const container = mainCarousel.querySelector(`.container[data-doc-id="${doc.id}"]`);
      if (container && container.children.length === 0) {
        const data = await loadDocFromServer(doc.id);
        if (data) renderDoc(doc.id, data);
      }
    }
  }

  async function refreshTabs() {
    state.docsList = await fetchDocsList();
    if (!state.docsList.length) {
      state.docsList = [{ id: state.activeDocId, title: 'Таблица 1' }];
    }
    ensureContainers();
    renderTabs();
    preloadAllDocs();
  }

  async function switchToDoc(docId, smooth = false) {
    if (state.activeDocId && state.activeDocId !== docId) {
      await saveNow(state.activeDocId);
    }
    state.activeDocId = docId;
    renderTabs();

    const container = getActiveContainer();
    if (container) {
      if (container.children.length === 0) {
        const data = await loadDocFromServer(docId);
        if (data) renderDoc(docId, data);
      }
      container.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', inline: 'center', block: 'nearest' });
    }
  }

  let scrollTimer = null;
  mainCarousel.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(async () => {
      const containers = Array.from(mainCarousel.querySelectorAll('.container'));
      if (!containers.length) return;
      const center = mainCarousel.scrollLeft + mainCarousel.clientWidth / 2;
      let closest = containers[0];
      let minDist = Infinity;

      containers.forEach(c => {
        const cCenter = c.offsetLeft + c.offsetWidth / 2;
        const dist = Math.abs(center - cCenter);
        if (dist < minDist) {
          minDist = dist;
          closest = c;
        }
      });

      const newId = closest.dataset.docId;
      if (newId && newId !== state.activeDocId) {
        await saveNow(state.activeDocId);
        state.activeDocId = newId;
        renderTabs();
        if (closest.children.length === 0) {
          const data = await loadDocFromServer(newId);
          if (data) renderDoc(newId, data);
        }
      }
    }, 150);
  });

  async function createNewDoc() {
    const title = prompt('Название новой таблицы:', `Таблица ${state.docsList.length + 1}`);
    if (title === null) return;
    await saveNow(state.activeDocId);

    const created = await createDocOnServer(title.trim() || 'Новая таблица');
    if (created && created.id) {
      await refreshTabs();
      renderDoc(created.id, created.doc);
      await switchToDoc(created.id, true);
    }
  }

  async function deleteCurrentDoc() {
    if (state.docsList.length <= 1) {
      alert('Нельзя удалить единственную таблицу.');
      return;
    }
    if (!confirm('Удалить текущую таблицу? (Её копия останется в папке backups)')) return;
    const oldId = state.activeDocId;
    const ok = await deleteDocOnServer(oldId);
    if (ok) {
      await refreshTabs();
      const nextDoc = state.docsList[0];
      if (nextDoc) await switchToDoc(nextDoc.id, true);
    }
  }

  return { refreshTabs, switchToDoc, createNewDoc, deleteCurrentDoc, renderTabs };
})();
