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
    contentEl.innerHTML = '<div class="panel__empty">Select a node or edge to view details</div>';
  }

  /**
   * Display goal details.
   * @param {Goal} goal
   */
  function showGoal(goal) {
    const groups = callbacks.getGroups();
    const group = groups.find((g) => g.id === goal.groupId);

    titleEl.textContent = 'Goal';
    contentEl.innerHTML = `
      <div class="card">
        <div class="field">
          <label class="field__label">Name</label>
          <input class="input" type="text" value="${escapeAttr(goal.name)}" data-field="name">
        </div>
        <div class="field">
          <label class="field__label">Description</label>
          <textarea class="input" data-field="description">${escapeHtml(goal.description)}</textarea>
        </div>
        <div class="field">
          <label class="field__label">Group</label>
          <select class="input" data-field="groupId">
            <option value="">None (ungrouped)</option>
            ${groups.map((g) => `<option value="${g.id}" ${g.id === goal.groupId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
          </select>
        </div>
        ${group ? `<div class="prop-list__item"><span class="prop-list__label">Group tags</span><span>${group.tags.map((t) => `<span class="tag tag--group">${escapeHtml(t)}</span>`).join(' ')}</span></div>` : ''}
      </div>
      <div style="display: flex; gap: var(--space-sm); margin-top: var(--space-md);">
        <button class="btn btn--primary btn--small panel-save">Save</button>
        <button class="btn btn--danger btn--small panel-delete">Delete</button>
      </div>
    `;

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
    contentEl.innerHTML = `
      <div class="card">
        <div style="display: flex; align-items: center; gap: var(--space-sm); margin-bottom: var(--space-md);">
          <span class="risk-badge ${riskClass}">Risk: ${risk.toFixed(1)}</span>
          ${blocked.blocked ? `<span class="blocked-badge">Blocked (${blocked.reason})</span>` : ''}
        </div>
        <div class="field">
          <label class="field__label">Name</label>
          <input class="input" type="text" value="${escapeAttr(attack.name)}" data-field="name">
        </div>
        <div class="field">
          <label class="field__label">Description</label>
          <textarea class="input" data-field="description">${escapeHtml(attack.description)}</textarea>
        </div>
        <div class="field">
          <label class="field__label">Source Goal</label>
          <select class="input" data-field="sourceId">
            ${goals.map((g) => `<option value="${g.id}" ${g.id === attack.sourceId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Target Goal</label>
          <select class="input" data-field="targetId">
            ${goals.map((g) => `<option value="${g.id}" ${g.id === attack.targetId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Likelihood (0-1)</label>
          <input class="input" type="number" min="0" max="1" step="0.1" value="${attack.likelihood}" data-field="likelihood">
        </div>
        <div class="field">
          <label class="field__label">Cost</label>
          <input class="input" type="number" min="0" step="1" value="${attack.cost}" data-field="cost">
        </div>
        <div class="field">
          <label class="field__label">Tags</label>
          <div class="tag-input panel-tag-input" data-field="tags">
            ${attack.tags.map((t) => `<span class="tag tag--attack" data-value="${escapeAttr(t)}">${escapeHtml(t)} <span class="tag__remove">&times;</span></span>`).join('')}
            <input class="tag-input__field" placeholder="Add tag...">
          </div>
        </div>
      </div>
      <div style="display: flex; gap: var(--space-sm); margin-top: var(--space-md);">
        <button class="btn btn--primary btn--small panel-save">Save</button>
        <button class="btn btn--danger btn--small panel-delete">Delete</button>
      </div>
    `;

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
    contentEl.innerHTML = `
      <div class="card">
        <div class="field">
          <label class="field__label">Name</label>
          <input class="input" type="text" value="${escapeAttr(group.name)}" data-field="name">
        </div>
        <div class="field">
          <label class="field__label">Description</label>
          <textarea class="input" data-field="description">${escapeHtml(group.description)}</textarea>
        </div>
        <div class="field">
          <label class="field__label">Parent Group</label>
          <select class="input" data-field="parentId">
            <option value="">None (top-level)</option>
            ${parentOptions.map((g) => `<option value="${g.id}" ${g.id === group.parentId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Tags</label>
          <div class="tag-input panel-tag-input" data-field="tags">
            ${group.tags.map((t) => `<span class="tag tag--group" data-value="${escapeAttr(t)}">${escapeHtml(t)} <span class="tag__remove">&times;</span></span>`).join('')}
            <input class="tag-input__field" placeholder="Add tag...">
          </div>
        </div>
      </div>
      ${childGoals.length > 0 ? `
      <div class="card" style="margin-top: var(--space-md);">
        <div class="card__title">Goals in this group (${childGoals.length})</div>
        ${childGoals.map((g) => `<div class="card__meta">${escapeHtml(g.name)}</div>`).join('')}
      </div>` : ''}
      ${appliedControls.length > 0 ? `
      <div class="card" style="margin-top: var(--space-md);">
        <div class="card__title">Applied controls (${appliedControls.length})</div>
        ${appliedControls.map((c) => `<div class="card__meta">${escapeHtml(c.name)} [${c.affectedAttackTags.join(', ')}]</div>`).join('')}
      </div>` : ''}
      <div style="display: flex; gap: var(--space-sm); margin-top: var(--space-md);">
        <button class="btn btn--primary btn--small panel-save">Save</button>
        <button class="btn btn--danger btn--small panel-delete">Delete</button>
      </div>
    `;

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
    contentEl.innerHTML = `
      <div class="card">
        <div class="field">
          <label class="field__label">Name</label>
          <input class="input" type="text" value="${escapeAttr(control.name)}" data-field="name">
        </div>
        <div class="field">
          <label class="field__label">Description</label>
          <textarea class="input" data-field="description">${escapeHtml(control.description)}</textarea>
        </div>
        <div class="field">
          <label class="field__label">Applied to Group</label>
          <select class="input" data-field="groupId">
            ${groups.map((g) => `<option value="${g.id}" ${g.id === control.groupId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label">Affected Attack Tags</label>
          <div class="tag-input panel-tag-input" data-field="affectedAttackTags">
            ${control.affectedAttackTags.map((t) => `<span class="tag tag--control" data-value="${escapeAttr(t)}">${escapeHtml(t)} <span class="tag__remove">&times;</span></span>`).join('')}
            <input class="tag-input__field" placeholder="Add tag...">
          </div>
        </div>
        ${group ? `<div class="card__meta" style="margin-top: var(--space-sm);">Group: ${escapeHtml(group.name)}</div>` : ''}
      </div>
      <div style="display: flex; gap: var(--space-sm); margin-top: var(--space-md);">
        <button class="btn btn--primary btn--small panel-save">Save</button>
        <button class="btn btn--danger btn--small panel-delete">Delete</button>
      </div>
    `;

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
    if (!result) {
      contentEl.innerHTML = `
        <div class="path-result">
          <div style="color: var(--text-secondary); font-size: var(--text-sm);">
            No path found from <strong>${escapeHtml(startName)}</strong> to <strong>${escapeHtml(targetName)}</strong>.
          </div>
        </div>
      `;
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

    contentEl.innerHTML = `
      <div class="path-result">
        <div class="path-result__cost">Total Cost: ${result.totalCost.toFixed(1)}</div>
        <div style="margin-top: var(--space-sm); color: var(--text-secondary); font-size: var(--text-xs);">
          ${escapeHtml(startName)} &rarr; ${escapeHtml(targetName)}
        </div>
      </div>
      <div class="card" style="margin-top: var(--space-md);">
        <div class="card__title">Path Steps</div>
        <div style="font-family: var(--font-mono); font-size: var(--text-xs); color: var(--text-secondary); white-space: pre-line;">
${steps.map((s) => escapeHtml(s)).join('\n')}
        </div>
      </div>
    `;
  }

  return { showGoal, showAttack, showGroup, showControl, showAnalysis, showEmpty };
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

    // Set up remove buttons on existing tags
    tagInput.querySelectorAll('.tag__remove').forEach((btn) => {
      btn.addEventListener('click', () => btn.closest('.tag')?.remove());
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const val = input.value.trim();
        if (val) {
          const tag = document.createElement('span');
          tag.className = 'tag tag--attack';
          tag.dataset.value = val;
          tag.innerHTML = `${escapeHtml(val)} <span class="tag__remove">&times;</span>`;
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

/**
 * Escape HTML.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Escape attribute value.
 * @param {string} str
 * @returns {string}
 */
function escapeAttr(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
