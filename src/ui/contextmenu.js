/**
 * @typedef {Object} ContextMenuItem
 * @property {string} label
 * @property {() => void} action
 * @property {boolean} [danger]
 * @property {boolean} [separator]
 */

/** @type {HTMLElement | null} */
let activeMenu = null;

/**
 * Show a context menu at the given position.
 * @param {number} x - Page X
 * @param {number} y - Page Y
 * @param {ContextMenuItem[]} items
 */
export function showContextMenu(x, y, items) {
  hideContextMenu();

  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;

  for (const item of items) {
    if (item.separator) {
      const sep = document.createElement('div');
      sep.className = 'context-menu__separator';
      menu.appendChild(sep);
      continue;
    }

    const el = document.createElement('div');
    el.className = `context-menu__item${item.danger ? ' context-menu__item--danger' : ''}`;
    el.textContent = item.label;
    el.addEventListener('click', () => {
      hideContextMenu();
      item.action();
    });
    menu.appendChild(el);
  }

  document.body.appendChild(menu);
  activeMenu = menu;

  // Adjust if off-screen
  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth) {
    menu.style.left = `${x - rect.width}px`;
  }
  if (rect.bottom > window.innerHeight) {
    menu.style.top = `${y - rect.height}px`;
  }

  // Close on click outside
  setTimeout(() => {
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('contextmenu', handleOutsideClick);
  }, 0);
}

/** Hide the active context menu. */
export function hideContextMenu() {
  if (activeMenu) {
    activeMenu.remove();
    activeMenu = null;
    document.removeEventListener('click', handleOutsideClick);
    document.removeEventListener('contextmenu', handleOutsideClick);
  }
}

/** @param {Event} e */
function handleOutsideClick(e) {
  if (activeMenu && !activeMenu.contains(/** @type {Node} */ (e.target))) {
    hideContextMenu();
  }
}
