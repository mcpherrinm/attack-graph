/**
 * @typedef {import('../model.js').Group} Group
 * @typedef {import('../model.js').Goal} Goal
 */

/**
 * @typedef {Object} ToolbarActions
 * @property {() => void} addGoal
 * @property {() => void} addGroup
 * @property {() => void} addAttack
 * @property {() => void} addControl
 * @property {() => void} toggleAutoLayout
 * @property {() => void} runAnalysis
 * @property {() => void} loadSample
 * @property {() => void} importData
 * @property {() => void} exportData
 * @property {() => void} togglePanel
 */

/**
 * Initialize the toolbar with action buttons.
 * @param {HTMLElement} toolbarEl
 * @param {ToolbarActions} actions
 * @returns {{ setAutoLayoutActive: (active: boolean) => void, setAnalysisActive: (active: boolean) => void, actions: ToolbarActions }}
 */
export function initToolbar(toolbarEl, actions) {
  // Entity buttons
  const addGoalBtn = createButton('+ Goal', 'btn--ghost', actions.addGoal);
  const addGroupBtn = createButton('+ Group', 'btn--ghost', actions.addGroup);
  const addAttackBtn = createButton('+ Attack', 'btn--ghost', actions.addAttack);
  const addControlBtn = createButton('+ Control', 'btn--ghost', actions.addControl);

  const sep1 = createSeparator();

  // Layout & Analysis
  const autoLayoutBtn = createButton('Auto Layout', 'btn--ghost', actions.toggleAutoLayout);
  autoLayoutBtn.id = 'btn-auto-layout';
  const analyzeBtn = createButton('Analyze', 'btn--ghost', actions.runAnalysis);
  analyzeBtn.id = 'btn-analyze';

  const sep2 = createSeparator();

  // Sample / Import / Export
  const sampleBtn = createButton('Sample', 'btn--ghost', actions.loadSample);
  const importBtn = createButton('Import', 'btn--ghost', actions.importData);
  const exportBtn = createButton('Export', 'btn--ghost', actions.exportData);

  // Panel toggle (right-aligned)
  const spacer = document.createElement('div');
  spacer.style.flex = '1';

  const panelBtn = createButton('\u2630', 'btn--ghost btn--icon', actions.togglePanel);
  panelBtn.title = 'Toggle detail panel';

  toolbarEl.append(
    addGoalBtn,
    addGroupBtn,
    addAttackBtn,
    addControlBtn,
    sep1,
    autoLayoutBtn,
    analyzeBtn,
    sep2,
    sampleBtn,
    importBtn,
    exportBtn,
    spacer,
    panelBtn,
  );

  return {
    /** @param {boolean} active */
    setAutoLayoutActive(active) {
      autoLayoutBtn.classList.toggle('btn--active', active);
    },
    /** @param {boolean} active */
    setAnalysisActive(active) {
      analyzeBtn.classList.toggle('btn--active', active);
    },
    actions,
  };
}

/**
 * Create a toolbar button.
 * @param {string} text
 * @param {string} className
 * @param {() => void} onClick
 * @returns {HTMLButtonElement}
 */
function createButton(text, className, onClick) {
  const btn = document.createElement('button');
  btn.className = `btn ${className}`;
  btn.textContent = text;
  btn.addEventListener('click', onClick);
  return btn;
}

/**
 * Create a toolbar separator.
 * @returns {HTMLDivElement}
 */
function createSeparator() {
  const sep = document.createElement('div');
  sep.className = 'toolbar__separator';
  return sep;
}
