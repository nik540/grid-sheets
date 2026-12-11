window.SheetModules = window.SheetModules || {};

// Модуль управления несколькими таблицами и историей резервных копий
window.SheetModules.docs = (() => {
  let modalEl = null;
  let overlayEl = null;
  let appRef = null;

  function formatDate(ms) {
    const d = new Date(ms);
    return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' +
           d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function closeModal() {
    if (overlayEl) overlayEl.style.display = 'none';
    if (modalEl) modalEl.style.display = 'none';
  }

  async function openModal(appApi) {
    appRef = appApi;
    overlayEl = document.getElementById('docs-overlay');
    modalEl = document.getElementById('docs-modal');
    if (!modalEl || !overlayEl) return;

    overlayEl.onclick = closeModal;
    document.getElementById('btn-docs-close').onclick = closeModal;

    // Кнопка создания новой таблицы
    document.getElementById('btn-doc-create').onclick = async () => {
      const name = prompt('Название новой таблицы:', 'Новая таблица');
      if (name === null) return;
      const res = await fetch('/api/docs/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: name.trim() || 'Новая таблица' })
      });
      if (res.ok) {
        const data = await res.json();
        SheetStore.setCurrentDocId(data.id);
        appRef.syncFromServer();
        closeModal();
      }
    };

    overlayEl.style.display = 'block';
    modalEl.style.display = 'block';

    await renderLists();
  }

  async function renderLists() {
    const docsListEl = document.getElementById('docs-list');
    const backupsListEl = document.getElementById('backups-list');
    const currentId = SheetStore.getCurrentDocId();

    docsListEl.innerHTML = '<div class="doc-empty">Загрузка списка...</div>';
    backupsListEl.innerHTML = '<div class="doc-empty">Загрузка копий...</div>';

    // 1. Загрузка списка всех таблиц
    try {
      const res = await fetch('/api/docs', { cache: 'no-store' });
      const data = await res.json();
      const docs = data.docs || [];

      docsListEl.innerHTML = '';
      if (!docs.length) {
        docsListEl.innerHTML = '<div class="doc-empty">Нет сохранённых таблиц</div>';
      } else {
        docs.forEach(doc => {
          const isCurrent = doc.id === currentId;
          const row = document.createElement('div');
          row.className = 'doc-item' + (isCurrent ? ' active-doc' : '');

          const info = document.createElement('div');
          info.className = 'doc-info';
          info.innerHTML = `
            <div class="doc-name">${isCurrent ? '● ' : ''}${doc.title}</div>
            <div class="doc-meta">${doc.id}.json • ${formatDate(doc.updatedAt)}</div>
          `;
          info.onclick = () => {
            if (!isCurrent) {
              SheetStore.setCurrentDocId(doc.id);
              appRef.syncFromServer();
            }
            closeModal();
          };
          row.appendChild(info);

          // Кнопка удаления доступна, если таблиц больше одной
          if (docs.length > 1) {
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'doc-del-btn';
            delBtn.textContent = '🗑';
            delBtn.onclick = async e => {
              e.stopPropagation();
              if (!confirm(`Удалить таблицу «${doc.title}»? (Резервная копия сохранится в backups)`)) return;
              const delRes = await fetch('/api/docs/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: doc.id })
              });
              if (delRes.ok) {
                if (isCurrent) {
                  const nextDoc = docs.find(d => d.id !== doc.id);
                  if (nextDoc) {
                    SheetStore.setCurrentDocId(nextDoc.id);
                    appRef.syncFromServer();
                  }
                }
                await renderLists();
              }
            };
            row.appendChild(delBtn);
          }

          docsListEl.appendChild(row);
        });
      }
    } catch (e) {
      docsListEl.innerHTML = '<div class="doc-empty">Ошибка загрузки списка</div>';
    }

    // 2. Загрузка сохраненных копий (бэкапов) для текущей таблицы
    try {
      const bRes = await fetch(`/api/backups?doc=${encodeURIComponent(currentId)}`, { cache: 'no-store' });
      const bData = await bRes.json();
      const backups = bData.backups || [];

      backupsListEl.innerHTML = '';
      if (!backups.length) {
        backupsListEl.innerHTML = '<div class="doc-empty">Для этой таблицы пока нет копий</div>';
      } else {
        backups.forEach(bkp => {
          const item = document.createElement('div');
          item.className = 'doc-item';
          item.innerHTML = `
            <div class="doc-info">
              <div class="doc-name">🕒 Копия от ${formatDate(bkp.time)}</div>
              <div class="doc-meta">${bkp.name} (${Math.max(1, Math.round(bkp.size / 1024))} КБ)</div>
            </div>
            <button type="button" class="doc-restore-btn">Восстановить</button>
          `;

          item.querySelector('.doc-restore-btn').onclick = async () => {
            if (!confirm(`Восстановить таблицу из копии от ${formatDate(bkp.time)}?`)) return;
            const rRes = await fetch('/api/backups/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ docId: currentId, backupName: bkp.name })
            });
            if (rRes.ok) {
              appRef.syncFromServer();
              closeModal();
            }
          };

          backupsListEl.appendChild(item);
        });
      }
    } catch (e) {
      backupsListEl.innerHTML = '<div class="doc-empty">Ошибка загрузки копий</div>';
    }
  }

  return { openModal, closeModal };
})();
