// Модуль шаблонов и операций со строками (добавление, удаление, смена формата)
window.SheetModules = window.SheetModules || {};

window.SheetModules.templates = (() => {
  const templates = {};
  let currentTpl = null;

  // Считывание всех <template data-tpl> из DOM
  function init() {
    document.querySelectorAll('template[data-tpl]').forEach(t => {
      const id = t.dataset.tpl;
      templates[id] = { id, name: t.dataset.name || id, el: t };
    });
    currentTpl = Object.keys(templates)[0];
  }

  function getTemplate(id) {
    return templates[id] || templates[Object.keys(templates)[0]];
  }

  function getAll() {
    return Object.values(templates);
  }

  function getCurrentId() {
    return currentTpl;
  }

  function setCurrentId(id) {
    if (templates[id]) currentTpl = id;
  }

  // Добавление новой строки (под активной или в конец)
  function addRow(rows, activeIndex) {
    const newRow = {
      id: SheetStore.uid(),
      tpl: currentTpl,
      cols: [],
      locked: false,
      lockedCols: {}
    };

    if (activeIndex !== null && rows[activeIndex]) {
      const nextIndex = activeIndex + 1;
      rows.splice(nextIndex, 0, newRow);
      return { activeIndex: nextIndex, scrolled: false };
    } else {
      rows.push(newRow);
      return { activeIndex, scrolled: true };
    }
  }

  // Удаление строки (активной или последней)
  function deleteRow(rows, activeIndex) {
    if (!rows.length) return activeIndex;

    if (activeIndex !== null && rows[activeIndex]) {
      rows.splice(activeIndex, 1);
      return activeIndex >= rows.length ? (rows.length ? rows.length - 1 : null) : activeIndex;
    } else {
      rows.pop();
      return activeIndex;
    }
  }

  // Изменение шаблона у выбранной строки
  function convertRow(rows, activeIndex, newTplId) {
    if (activeIndex === null || !rows[activeIndex]) return false;
    if (rows[activeIndex].tpl === newTplId) return false;
    rows[activeIndex].tpl = newTplId;
    return true;
  }

  return {
    init,
    getTemplate,
    getAll,
    getCurrentId,
    setCurrentId,
    addRow,
    deleteRow,
    convertRow
  };
})();
