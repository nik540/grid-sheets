// Модуль переключения тем (Светлая, Тёмная, Контрастная)
// Чтобы отключить модуль, закомментируйте <script src="themes.js"> в index.html
window.SheetModules = window.SheetModules || {};

window.SheetModules.themes = (() => {
  const THEME_KEY = 'grid_sheet_theme';
  const THEMES = [
    { id: 'light', name: '☀ Светлая' },
    { id: 'dark', name: '🌙 Тёмная' },
    { id: 'contrast', name: '◐ Контраст' }
  ];

  let currentTheme = 'light';
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) currentTheme = saved;
  } catch (e) {}

  // Применение темы к документу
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

  // Отрисовка раздела в меню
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

  return { renderMenu };
})();
