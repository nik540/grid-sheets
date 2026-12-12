// Точка входа: сборка DOM-ссылок, привязка глобальных событий и запуск приложения
document.addEventListener('DOMContentLoaded', () => {
  const dom = {
    mainCarousel: document.getElementById('main-carousel'),
    titleEl: document.getElementById('doc-title'),
    docCounter: document.getElementById('doc-counter'),
    statusEl: document.getElementById('save-status'),
    modeBadge: document.getElementById('mode-badge'),
    btnDel: document.getElementById('btn-del')
  };

  const ModTemplates = window.SheetModules.templates;
  const ModActions = window.SheetModules.actions;
  const ModMenu = window.SheetModules.menu;
  const ModClipboard = window.SheetModules.clipboard;

  ModTemplates.init();

  const appApi = ModActions.createController(dom);
  ModMenu.init(appApi);

  dom.btnDel.addEventListener('click', () => appApi.deleteRow());

  // Отслеживание горизонтального свайпа в карусели .main (scroll-snap)
  let scrollSnapTimer = null;
  dom.mainCarousel.addEventListener('scroll', () => {
    clearTimeout(scrollSnapTimer);
    scrollSnapTimer = setTimeout(() => {
      const width = dom.mainCarousel.clientWidth;
      if (width > 0) {
        const newIdx = Math.round(dom.mainCarousel.scrollLeft / width);
        appApi.selectDocByIndex(newIdx, false);
      }
    }, 80);
  }, { passive: true });

  // Обработка ввода и вставки чистого текста в заголовок документа
  let titleChangedSinceFocus = false;
  dom.titleEl.addEventListener('paste', ModClipboard.handlePlainPaste);
  dom.titleEl.addEventListener('focus', () => { titleChangedSinceFocus = false; });
  dom.titleEl.addEventListener('input', () => {
    if (!titleChangedSinceFocus) {
      appApi.recordHistory();
      titleChangedSinceFocus = true;
    }
    appApi.save();
  });

  // Снятие выделения при клике вне контейнера таблицы и панелей
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.container') && !e.target.closest('.bottom-bar') && !e.target.closest('.menu')) {
      appApi.setActive(null, null);
    }
  });

  // Первичная отрисовка и загрузка всех таблиц с сервера в карусель
  appApi.refresh();
  appApi.syncFromServer();
});
