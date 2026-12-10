// Точка входа: инициализация и координация всех модулей приложения
document.addEventListener('DOMContentLoaded', () => {
  // Ссылки на базовые элементы DOM
  const grid = document.getElementById('grid');
  const titleEl = document.getElementById('doc-title');
  const statusEl = document.getElementById('save-status');
  const modeBadge = document.getElementById('mode-badge');
  const btnDel = document.getElementById('btn-del');

  // Подключение опциональных и обязательных модулей
  const ModModes = window.SheetModules.modes || null;
  const ModThemes = window.SheetModules.themes || null;
  const ModTemplates = window.SheetModules.templates;
  const ModRenderer = window.SheetModules.renderer;
  const ModMenu = window.SheetModules.menu;

  ModTemplates.init();

  // Инициализация состояния документа и выделения
  let state = SheetStore.load();
  let activeIndex = null;
  let activeCol = null;
  let titleChangedSinceFocus = false;

  titleEl.textContent = state.title;

  // Вспомогательные функции сохранения и записи в историю
  const triggerSave = () => SheetStore.save(titleEl.textContent, msg => { statusEl.textContent = msg; });
  const recordHistory = () => SheetStore.pushHistory(titleEl.textContent, activeIndex, activeCol);

  // Установка активной строки и ячейки с подсветкой
  function setActive(index, col = null) {
    activeIndex = index;
    activeCol = col;
    grid.querySelectorAll('.row-group').forEach((g, i) => {
      g.classList.toggle('active', i === index);
    });
  }

  // Синхронизация состояния кнопок и заголовка с текущим режимом доступа
  function syncPermissionsUI() {
    const canStruct = ModModes ? ModModes.canModifyStructure() : true;
    const canTitle = ModModes ? ModModes.canEditTitle() : true;

    titleEl.contentEditable = canTitle ? 'true' : 'false';
    btnDel.classList.toggle('disabled', !canStruct);
    if (modeBadge && ModModes) modeBadge.textContent = ModModes.getBadge();
  }

  // Полное обновление интерфейса таблицы
  function refresh() {
    syncPermissionsUI();
    ModRenderer.renderGrid(grid, state.rows, activeIndex, {
      onSelect: setActive,
      onBeforeChange: recordHistory,
      onChange: triggerSave
    });
  }

  // Единый API для взаимодействия меню и плагинов с ядром приложения
  const appApi = {
    getContext: () => ({ rows: state.rows, activeIndex, activeCol }),
    refresh,
    save: triggerSave,
    recordHistory,

    // Добавление новой строки без вызова экранной клавиатуры
    addRow() {
      if (ModModes && !ModModes.canModifyStructure()) return;
      if (document.activeElement) document.activeElement.blur();
      recordHistory();
      const res = ModTemplates.addRow(state.rows, activeIndex);
      activeIndex = res.activeIndex;
      if (res.scrolled) window.scrollTo(0, document.body.scrollHeight);
      refresh();
      triggerSave();
    },

    // Удаление выделенной или нижней строки без вызова клавиатуры
    deleteRow() {
      if (ModModes && !ModModes.canModifyStructure()) return;
      if (!state.rows.length) return;
      if (document.activeElement) document.activeElement.blur();
      recordHistory();
      activeIndex = ModTemplates.deleteRow(state.rows, activeIndex);
      refresh();
      triggerSave();
    },

    // Смена шаблона для текущей выделенной строки
    convertActiveRow(newTplId) {
      if (activeIndex === null || !state.rows[activeIndex]) return;
      if (state.rows[activeIndex].tpl === newTplId) return;
      recordHistory();
      if (ModTemplates.convertRow(state.rows, activeIndex, newTplId)) {
        refresh();
        triggerSave();
      }
    },

    // Отмена последнего действия (Undo)
    undo() {
      const res = SheetStore.undo(titleEl.textContent, activeIndex, activeCol);
      if (!res) return;
      state = res.state;
      activeIndex = res.activeIndex;
      activeCol = res.activeCol;
      titleEl.textContent = state.title;
      refresh();
      triggerSave();
    },

    // Возврат отменённого действия (Redo)
    redo() {
      const res = SheetStore.redo(titleEl.textContent, activeIndex, activeCol);
      if (!res) return;
      state = res.state;
      activeIndex = res.activeIndex;
      activeCol = res.activeCol;
      titleEl.textContent = state.title;
      refresh();
      triggerSave();
    },

    // Загрузка актуальной версии таблицы из файла data.json на сервере
    syncFromServer() {
      statusEl.textContent = 'Загрузка...';
      SheetStore.loadFromServer().then(serverState => {
        if (serverState) {
          state = serverState;
          titleEl.textContent = state.title;
          refresh();
          statusEl.textContent = 'Файл ✓';
        } else {
          statusEl.textContent = 'Сервер недоступен';
        }
      });
    },

    // Локальное скачивание резервной копии в формате JSON
    exportJson() {
      state.title = titleEl.textContent;
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(state.title || 'table').trim()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },

    // Запрос к серверу на генерацию и скачивание статического HTML без JS
    exportStaticHtml() {
      const theme = ModThemes ? ModThemes.getTheme() : 'light';
      window.location.href = `/api/export-html?theme=${encodeURIComponent(theme)}`;
    }
  };

  // Инициализация меню и глобальных обработчиков событий
  ModMenu.init(appApi);
  btnDel.addEventListener('click', () => appApi.deleteRow());

  // Обработка ввода и вставки чистого текста в заголовок документа
  titleEl.addEventListener('paste', ModRenderer.handlePlainPaste);
  titleEl.addEventListener('focus', () => { titleChangedSinceFocus = false; });
  titleEl.addEventListener('input', () => {
    if (!titleChangedSinceFocus) {
      recordHistory();
      titleChangedSinceFocus = true;
    }
    triggerSave();
  });

  // Снятие выделения при нажатии за пределами таблицы и панелей
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.grid-table') && !e.target.closest('.bottom-bar') && !e.target.closest('.menu')) {
      setActive(null, null);
    }
  });

  // Первичный рендер из кэша и синхронизация с файлом на диске
  refresh();
  appApi.syncFromServer();
});
