window.SheetModules = window.SheetModules || {};

// Модуль управления цветовыми темами (Светлая и Тёмная)
window.SheetModules.themes = (() => {
  const THEME_KEY = 'grid_sheet_theme';
  const THEMES = [
    { id: 'light', name: '☀ Светлая' },
    { id: 'dark', name: '🌙 Тёмная' }
  ];

  // Восстановление сохранённой темы при запуске (с откатом на светлую, если была выбрана удалённая тема)
  let currentTheme = 'light';
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') currentTheme = saved;
  } catch (e) {}

  // Установка CSS-атрибута темы на корневой элемент <html>
  function applyTheme(id) {
    currentTheme = id;
    if (id === 'light') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', id);
    }
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch (e) {}
  }

  applyTheme(currentTheme);

  // Отрисовка блока выбора темы во всплывающем меню
  function renderMenu(container, closeMenu) {
    const section = document.createElement('div');
    section.className = 'menu-section';
    section.innerHTML = `<div class="menu-title">Тема оформления</div><div class="option-grid"></div>`;
    const grid = section.querySelector('.option-grid');

    THEMES.forEach(t => {
      const opt = document.createElement('div');
      opt.className = 'option' + (t.id === currentTheme ? ' selected' : '');
      opt.textContent = t.name;
      opt.addEventListener('click', () => {
        applyTheme(t.id);
        closeMenu();
      });
      grid.appendChild(opt);
    });

    container.appendChild(section);
  }

  return {
    getTheme: () => currentTheme,
    renderMenu
  };
})();
