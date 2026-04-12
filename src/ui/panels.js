/** @typedef {import('../model.js').Goal} Goal */
/** @typedef {import('../model.js').Attack} Attack */
/** @typedef {import('../model.js').Group} Group */
/** @typedef {import('../model.js').Control} Control */

import { computeRisk, isAttackBlocked, buildGroupMap } from '../model.js';

/**
 * @typedef {Object} PanelCallbacks
 * @property {(id: string, updates: Partial<Goal>) => Promise<void>} updateGoal
 * @property {(id: string, updates: Partial<Attack>) => Promise<void>} updateAttack
 * @property {(id: string, updates: Partial<Group>) => Promise<void>} updateGroup
 * @property {(id: string, updates: Partial<Control>) => Promise<void>} updateControl
 * @property {(type: string, id: string) => Promise<void>} deleteEntity
 * @property {() => Goal[]} getGoals
 * @property {() => Attack[]} getAttacks
 * @property {() => Group[]} getGroups
 * @property {() => Control[]} getControls
 */

/**
 * @typedef {Object} PathAnalysisResult
 * @property {string[]} goalIds
 * @property {string[]} attackIds
 * @property {number} totalCost
 */

/**
 * Initialize the detail panel.
 * @param {HTMLElement} titleEl
 * @param {HTMLElement} contentEl
 * @param {PanelCallbacks} callbacks
 * @returns {{ showGoal: (goal: Goal) => void, showAttack: (attack: Attack) => void, showGroup: (group: Group) => void, showControl: (control: Control) => void, showAnalysis: (result: PathAnalysisResult | null, startName: string, targetName: string) => void, showEmpty: () => void }}
 */
export function initPanel(titleEl, contentEl, callbacks) {
  function showEmpty() {
    titleEl.textContent = 'Details';
    contentEl.textContent = '';
    const empty = el('div', { className: 'panel__empty' }, 'Select a node or edge to view details');
    contentEl.appendChild(empty);
  }

  /**
   * Display goal details.
   * @param {Goal} goal
   */
  function showGoal(goal) {
    const groups = callbacks.getGroups();
    const group = groups.find((g) => g.id === goal.groupId);

    titleEl.textContent = 'Goal';
    contentEl.textContent = '';

    const card = el('div', { className: 'card' });
    card.append(
      field('Name', textInput(goal.name, 'name')),
      field('Description', textArea(goal.description, 'description')),
      field('Group', selectInput('groupId',
        [{ value: '', label: 'None (ungrouped)' }, ...groups.map((g) => ({ value: g.id, label: g.name }))],
        goal.groupId || '',
      )),
    );
    if (group) {
      const item = el('div', { className: 'prop-list__item' });
      const label = el('span', { className: 'prop-list__label' }, 'Group tags');
      const tagsSpan = el('span');
      for (const t of group.tags) {
        tagsSpan.appendChild(el('span', { className: 'tag tag--group' }, t));
      }
      item.append(label, tagsSpan);
      card.appendChild(item);
    }

    contentEl.append(card, saveDeleteRow());
    bindSave(contentEl, () => {
      const name = getFieldValue(contentEl, 'name');
      const description = getFieldValue(contentEl, 'description');
      const groupId = getFieldValue(contentEl, 'groupId') || null;
      callbacks.updateGoal(goal.id, { name, description, groupId });
    });
    bindDelete(contentEl, () => callbacks.deleteEntity('goal', goal.id));
  }

  /**
   * Display attack details.
   * @param {Attack} attack
   */
  function showAttack(attack) {
    const goals = callbacks.getGoals();
    const groups = callbacks.getGroups();
    const controls = callbacks.getControls();
    const source = goals.find((g) => g.id === attack.sourceId);
    const target = goals.find((g) => g.id === attack.targetId);
    const groupMap = buildGroupMap(groups);
    const blocked = source && target ? isAttackBlocked(attack, source, target, controls, groupMap) : { blocked: false, reason: null };
    const risk = computeRisk(attack);

    const riskClass = risk > 50 ? 'risk-badge--high' : risk > 20 ? 'risk-badge--medium' : 'risk-badge--low';

    titleEl.textContent = 'Attack';
    contentEl.textContent = '';

    const card = el('div', { className: 'card' });

    const badgeRow = el('div', { style: 'display: flex; align-items: center; gap: var(--space-sm); margin-bottom: var(--space-md);' });
    badgeRow.appendChild(el('span', { className: `risk-badge ${riskClass}` }, `Risk: ${risk.toFixed(1)}`));
    if (blocked.blocked) {
      badgeRow.appendChild(el('span', { className: 'blocked-badge' }, `Blocked (${blocked.reason})`));
    }
    card.appendChild(badgeRow);

    const goalOptions = goals.map((g) => ({ value: g.id, label: g.name }));

    card.append(
      field('Name', textInput(attack.name, 'name')),
      field('Description', textArea(attack.description, 'description')),
      field('Source Goal', selectInput('sourceId', goalOptions, attack.sourceId)),
      field('Target Goal', selectInput('targetId', goalOptions, attack.targetId)),
      field('Likelihood (0-1)', numberInput(attack.likelihood, 'likelihood', 0, 1, 0.1)),
      field('Cost', numberInput(attack.cost, 'cost', 0, undefined, 1)),
      field('Tags', tagInputWidget('tags', 'tag--attack', attack.tags)),
    );

    contentEl.append(card, saveDeleteRow());
    setupPanelTagInput(contentEl);

    bindSave(contentEl, () => {
      const name = getFieldValue(contentEl, 'name');
      const description = getFieldValue(contentEl, 'description');
      const sourceId = getFieldValue(contentEl, 'sourceId');
      const targetId = getFieldValue(contentEl, 'targetId');
      const likelihood = parseFloat(getFieldValue(contentEl, 'likelihood')) || 0;
      const cost = parseFloat(getFieldValue(contentEl, 'cost')) || 0;
      const tags = getPanelTagValues(contentEl);
      callbacks.updateAttack(attack.id, { name, description, sourceId, targetId, likelihood, cost, tags });
    });
    bindDelete(contentEl, () => callbacks.deleteEntity('attack', attack.id));
  }

  /**
   * Display group details.
   * @param {Group} group
   */
  function showGroup(group) {
    const allGroups = callbacks.getGroups();
    const goals = callbacks.getGoals();
    const controls = callbacks.getControls();
    const childGoals = goals.filter((g) => g.groupId === group.id);
    const appliedControls = controls.filter((c) => c.groupId === group.id);
    const parentOptions = allGroups.filter((g) => g.id !== group.id);

    titleEl.textContent = 'Group';
    contentEl.textContent = '';

    const card = el('div', { className: 'card' });
    card.append(
      field('Name', textInput(group.name, 'name')),
      field('Description', textArea(group.description, 'description')),
      field('Parent Group', selectInput('parentId',
        [{ value: '', label: 'None (top-level)' }, ...parentOptions.map((g) => ({ value: g.id, label: g.name }))],
        group.parentId || '',
      )),
      field('Tags', tagInputWidget('tags', 'tag--group', group.tags)),
    );
    contentEl.appendChild(card);

    if (childGoals.length > 0) {
      const goalsCard = el('div', { className: 'card', style: 'margin-top: var(--space-md);' });
      goalsCard.appendChild(el('div', { className: 'card__title' }, `Goals in this group (${childGoals.length})`));
      for (const g of childGoals) {
        goalsCard.appendChild(el('div', { className: 'card__meta' }, g.name));
      }
      contentEl.appendChild(goalsCard);
    }

    if (appliedControls.length > 0) {
      const controlsCard = el('div', { className: 'card', style: 'margin-top: var(--space-md);' });
      controlsCard.appendChild(el('div', { className: 'card__title' }, `Applied controls (${appliedControls.length})`));
      for (const c of appliedControls) {
        const meta = el('div', { className: 'card__meta' });
        meta.textContent = `${c.name} [${c.affectedAttackTags.join(', ')}]`;
        controlsCard.appendChild(meta);
      }
      contentEl.appendChild(controlsCard);
    }

    contentEl.appendChild(saveDeleteRow());
    setupPanelTagInput(contentEl);

    bindSave(contentEl, () => {
      const name = getFieldValue(contentEl, 'name');
      const description = getFieldValue(contentEl, 'description');
      const parentId = getFieldValue(contentEl, 'parentId') || null;
      const tags = getPanelTagValues(contentEl);
      callbacks.updateGroup(group.id, { name, description, parentId, tags });
    });
    bindDelete(contentEl, () => callbacks.deleteEntity('group', group.id));
  }

  /**
   * Display control details.
   * @param {Control} control
   */
  function showControl(control) {
    const groups = callbacks.getGroups();
    const group = groups.find((g) => g.id === control.groupId);

    titleEl.textContent = 'Control';
    contentEl.textContent = '';

    const card = el('div', { className: 'card' });
    card.append(
      field('Name', textInput(control.name, 'name')),
      field('Description', textArea(control.description, 'description')),
      field('Applied to Group', selectInput('groupId',
        groups.map((g) => ({ value: g.id, label: g.name })),
        control.groupId,
      )),
      field('Affected Attack Tags', tagInputWidget('affectedAttackTags', 'tag--control', control.affectedAttackTags)),
    );
    if (group) {
      const meta = el('div', { className: 'card__meta', style: 'margin-top: var(--space-sm);' });
      meta.textContent = `Group: ${group.name}`;
      card.appendChild(meta);
    }

    contentEl.append(card, saveDeleteRow());
    setupPanelTagInput(contentEl);

    bindSave(contentEl, () => {
      const name = getFieldValue(contentEl, 'name');
      const description = getFieldValue(contentEl, 'description');
      const groupId = getFieldValue(contentEl, 'groupId');
      const affectedAttackTags = getPanelTagValues(contentEl);
      callbacks.updateControl(control.id, { name, description, groupId, affectedAttackTags });
    });
    bindDelete(contentEl, () => callbacks.deleteEntity('control', control.id));
  }

  /**
   * Display path analysis results.
   * @param {PathAnalysisResult | null} result
   * @param {string} startName
   * @param {string} targetName
   */
  function showAnalysis(result, startName, targetName) {
    titleEl.textContent = 'Analysis';
    contentEl.textContent = '';

    if (!result) {
      const wrapper = el('div', { className: 'path-result' });
      const msg = el('div', { style: 'color: var(--text-secondary); font-size: var(--text-sm);' });
      msg.append(
        'No path found from ',
        el('strong', {}, startName),
        ' to ',
        el('strong', {}, targetName),
        '.',
      );
      wrapper.appendChild(msg);
      contentEl.appendChild(wrapper);
      return;
    }

    const goals = callbacks.getGoals();
    const attacks = callbacks.getAttacks();

    const steps = [];
    for (let i = 0; i < result.goalIds.length; i++) {
      const goal = goals.find((g) => g.id === result.goalIds[i]);
      steps.push(goal?.name || result.goalIds[i]);
      if (i < result.attackIds.length) {
        const attack = attacks.find((a) => a.id === result.attackIds[i]);
        steps.push(`  -- ${attack?.name || '?'} (cost: ${attack?.cost || '?'}) -->`);
      }
    }

    const pathResult = el('div', { className: 'path-result' });
    pathResult.appendChild(el('div', { className: 'path-result__cost' }, `Total Cost: ${result.totalCost.toFixed(1)}`));
    const subtitle = el('div', { style: 'margin-top: var(--space-sm); color: var(--text-secondary); font-size: var(--text-xs);' });
    subtitle.append(startName, ' \u2192 ', targetName);
    pathResult.appendChild(subtitle);

    const stepsCard = el('div', { className: 'card', style: 'margin-top: var(--space-md);' });
    stepsCard.appendChild(el('div', { className: 'card__title' }, 'Path Steps'));
    const stepsBody = el('div', { style: 'font-family: var(--font-mono); font-size: var(--text-xs); color: var(--text-secondary); white-space: pre-line;' });
    stepsBody.textContent = steps.join('\n');
    stepsCard.appendChild(stepsBody);

    contentEl.append(pathResult, stepsCard);
  }

  return { showGoal, showAttack, showGroup, showControl, showAnalysis, showEmpty };
}

// --- DOM helpers ---

/**
 * Create an element with optional attributes and text content.
 * @param {string} tag
 * @param {Record<string, string>} [attrs]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, attrs, text) {
  const e = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'className') e.className = v;
      else if (k === 'style') e.setAttribute('style', v);
      else e.setAttribute(k, v);
    }
  }
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * Create a labeled field wrapper.
 * @param {string} labelText
 * @param {HTMLElement} input
 * @returns {HTMLDivElement}
 */
function field(labelText, input) {
  const div = /** @type {HTMLDivElement} */ (el('div', { className: 'field' }));
  div.appendChild(el('label', { className: 'field__label' }, labelText));
  div.appendChild(input);
  return div;
}

/**
 * @param {string} value
 * @param {string} dataField
 * @returns {HTMLInputElement}
 */
function textInput(value, dataField) {
  const input = /** @type {HTMLInputElement} */ (el('input', { className: 'input', type: 'text', 'data-field': dataField }));
  input.value = value;
  return input;
}

/**
 * @param {string} value
 * @param {string} dataField
 * @returns {HTMLTextAreaElement}
 */
function textArea(value, dataField) {
  const ta = /** @type {HTMLTextAreaElement} */ (el('textarea', { className: 'input', 'data-field': dataField }));
  ta.value = value;
  return ta;
}

/**
 * @param {number} value
 * @param {string} dataField
 * @param {number} [min]
 * @param {number} [max]
 * @param {number} [step]
 * @returns {HTMLInputElement}
 */
function numberInput(value, dataField, min, max, step) {
  const input = /** @type {HTMLInputElement} */ (el('input', { className: 'input', type: 'number', 'data-field': dataField }));
  input.value = String(value);
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  if (step !== undefined) input.step = String(step);
  return input;
}

/**
 * @param {string} dataField
 * @param {{ value: string, label: string }[]} options
 * @param {string} selectedValue
 * @returns {HTMLSelectElement}
 */
function selectInput(dataField, options, selectedValue) {
  const select = /** @type {HTMLSelectElement} */ (el('select', { className: 'input', 'data-field': dataField }));
  for (const opt of options) {
    const option = /** @type {HTMLOptionElement} */ (document.createElement('option'));
    option.value = opt.value;
    option.textContent = opt.label;
    option.selected = opt.value === selectedValue;
    select.appendChild(option);
  }
  return select;
}

/**
 * Build a tag-input widget with existing tags.
 * @param {string} dataField
 * @param {string} tagClass
 * @param {string[]} tags
 * @returns {HTMLDivElement}
 */
function tagInputWidget(dataField, tagClass, tags) {
  const container = /** @type {HTMLDivElement} */ (el('div', { className: 'tag-input panel-tag-input', 'data-field': dataField }));
  for (const t of tags) {
    container.appendChild(createTagEl(t, tagClass));
  }
  const input = /** @type {HTMLInputElement} */ (el('input', { className: 'tag-input__field', placeholder: 'Add tag...' }));
  container.appendChild(input);
  return container;
}

/**
 * Create a single tag element with a remove button.
 * @param {string} value
 * @param {string} tagClass
 * @returns {HTMLSpanElement}
 */
function createTagEl(value, tagClass) {
  const tag = /** @type {HTMLSpanElement} */ (el('span', { className: `tag ${tagClass}` }));
  tag.dataset.value = value;
  tag.appendChild(document.createTextNode(value + ' '));
  const remove = el('span', { className: 'tag__remove' }, '\u00d7');
  tag.appendChild(remove);
  return tag;
}

/** @returns {HTMLDivElement} */
function saveDeleteRow() {
  const row = /** @type {HTMLDivElement} */ (el('div', { style: 'display: flex; gap: var(--space-sm); margin-top: var(--space-md);' }));
  const save = el('button', { className: 'btn btn--primary btn--small panel-save' }, 'Save');
  const del = el('button', { className: 'btn btn--danger btn--small panel-delete' }, 'Delete');
  row.append(save, del);
  return row;
}

// --- Helpers ---

/**
 * Get field value from the panel content.
 * @param {HTMLElement} container
 * @param {string} fieldName
 * @returns {string}
 */
function getFieldValue(container, fieldName) {
  const el = /** @type {HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null} */ (
    container.querySelector(`[data-field="${fieldName}"]`)
  );
  return el ? el.value : '';
}

/**
 * Get tag values from panel tag inputs.
 * @param {HTMLElement} container
 * @returns {string[]}
 */
function getPanelTagValues(container) {
  const tagInput = container.querySelector('.panel-tag-input');
  if (!tagInput) return [];
  return Array.from(tagInput.querySelectorAll('.tag')).map(
    (tag) => /** @type {HTMLElement} */ (tag).dataset.value || '',
  );
}

/**
 * Set up tag input behavior in the panel.
 * @param {HTMLElement} container
 */
function setupPanelTagInput(container) {
  const tagInputs = container.querySelectorAll('.panel-tag-input');
  for (const tagInput of tagInputs) {
    const input = /** @type {HTMLInputElement | null} */ (tagInput.querySelector('.tag-input__field'));
    if (!input) continue;

    tagInput.querySelectorAll('.tag__remove').forEach((btn) => {
      btn.addEventListener('click', () => btn.closest('.tag')?.remove());
    });

    const tagClass = tagInput.querySelector('.tag')?.className.replace(/\s*tag\s*/, '') || 'tag--attack';

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const val = input.value.trim();
        if (val) {
          const tag = createTagEl(val, tagClass);
          tag.querySelector('.tag__remove')?.addEventListener('click', () => tag.remove());
          tagInput.insertBefore(tag, input);
          input.value = '';
        }
      }
    });

    tagInput.addEventListener('click', () => input.focus());
  }
}

/**
 * Bind the save button in the panel.
 * @param {HTMLElement} container
 * @param {() => void} onSave
 */
function bindSave(container, onSave) {
  container.querySelector('.panel-save')?.addEventListener('click', onSave);
}

/**
 * Bind the delete button in the panel.
 * @param {HTMLElement} container
 * @param {() => void} onDelete
 */
function bindDelete(container, onDelete) {
  container.querySelector('.panel-delete')?.addEventListener('click', onDelete);
}
