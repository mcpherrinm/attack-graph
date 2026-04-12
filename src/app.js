import { openGraphDB, getAllGoals, getAllAttacks, getAllGroups, getAllControls, putGoal, putAttack, putGroup, putControl, deleteGoal, deleteAttack, deleteGroup, deleteControl } from './db.js';
import { createGoal, createAttack, createGroup, createControl } from './model.js';
import { createGraph } from './graph.js';
import { findLowestCostPath, computeReachability } from './analysis.js';
import { exportGraph, importGraph } from './io.js';
import { initToolbar } from './ui/toolbar.js';
import { initPanel } from './ui/panels.js';
import { openDialog, confirm, showToast } from './ui/dialogs.js';
import { showContextMenu, hideContextMenu } from './ui/contextmenu.js';

/** @typedef {import('./model.js').Goal} Goal */
/** @typedef {import('./model.js').Attack} Attack */
/** @typedef {import('./model.js').Group} Group */
/** @typedef {import('./model.js').Control} Control */

/**
 * @typedef {Object} AppState
 * @property {Goal[]} goals
 * @property {Attack[]} attacks
 * @property {Group[]} groups
 * @property {Control[]} controls
 * @property {boolean} analysisMode
 * @property {string | null} analysisStartId
 */

async function boot() {
  const db = await openGraphDB();

  /** @type {AppState} */
  const state = {
    goals: [],
    attacks: [],
    groups: [],
    controls: [],
    analysisMode: false,
    analysisStartId: null,
  };

  // Initialize graph
  const canvasEl = /** @type {HTMLElement} */ (document.getElementById('cy'));
  const graph = createGraph(canvasEl);

  // Initialize panel
  const panelTitleEl = /** @type {HTMLElement} */ (document.getElementById('panel-title'));
  const panelContentEl = /** @type {HTMLElement} */ (document.getElementById('panel-content'));
  const panel = initPanel(panelTitleEl, panelContentEl, {
    updateGoal: async (id, updates) => {
      const goal = state.goals.find((g) => g.id === id);
      if (!goal) return;
      Object.assign(goal, updates);
      await putGoal(db, goal);
      await reload();
      showToast('Goal updated', 'success');
    },
    updateAttack: async (id, updates) => {
      const attack = state.attacks.find((a) => a.id === id);
      if (!attack) return;
      Object.assign(attack, updates);
      await putAttack(db, attack);
      await reload();
      showToast('Attack updated', 'success');
    },
    updateGroup: async (id, updates) => {
      const group = state.groups.find((g) => g.id === id);
      if (!group) return;
      Object.assign(group, updates);
      await putGroup(db, group);
      await reload();
      showToast('Group updated', 'success');
    },
    updateControl: async (id, updates) => {
      const control = state.controls.find((c) => c.id === id);
      if (!control) return;
      Object.assign(control, updates);
      await putControl(db, control);
      await reload();
      showToast('Control updated', 'success');
    },
    deleteEntity: async (type, id) => {
      const confirmed = await confirm(`Delete this ${type}? This cannot be undone.`);
      if (!confirmed) return;

      if (type === 'goal') {
        // Also delete associated attacks
        const attacks = state.attacks.filter((a) => a.sourceId === id || a.targetId === id);
        for (const a of attacks) {
          await deleteAttack(db, a.id);
        }
        await deleteGoal(db, id);
      } else if (type === 'attack') {
        await deleteAttack(db, id);
      } else if (type === 'group') {
        // Unset groupId for goals in this group
        const goals = state.goals.filter((g) => g.groupId === id);
        for (const g of goals) {
          g.groupId = null;
          await putGoal(db, g);
        }
        // Delete controls in this group
        const controls = state.controls.filter((c) => c.groupId === id);
        for (const c of controls) {
          await deleteControl(db, c.id);
        }
        await deleteGroup(db, id);
      } else if (type === 'control') {
        await deleteControl(db, id);
      }

      panel.showEmpty();
      await reload();
      showToast(`${type.charAt(0).toUpperCase() + type.slice(1)} deleted`, 'success');
    },
    getGoals: () => state.goals,
    getAttacks: () => state.attacks,
    getGroups: () => state.groups,
    getControls: () => state.controls,
  });

  // Initialize toolbar
  const toolbarEl = /** @type {HTMLElement} */ (document.getElementById('toolbar'));
  const toolbar = initToolbar(toolbarEl, {
    addGoal: () => {
      openDialog({
        title: 'Add Goal',
        fields: [
          { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Code exec as www-data' },
          { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Describe this goal...' },
          {
            name: 'groupId',
            label: 'Group',
            type: 'select',
            options: [
              { value: '', label: 'None (ungrouped)' },
              ...state.groups.map((g) => ({ value: g.id, label: g.name })),
            ],
          },
        ],
        onSubmit: async (values) => {
          const goal = createGoal({
            name: /** @type {string} */ (values.name),
            description: /** @type {string} */ (values.description),
            groupId: /** @type {string | null} */ (values.groupId) || null,
          });
          await putGoal(db, goal);
          await reload();
          showToast('Goal created', 'success');
        },
      });
    },

    addGroup: () => {
      openDialog({
        title: 'Add Group',
        fields: [
          { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Production VPC' },
          { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Describe this boundary...' },
          {
            name: 'parentId',
            label: 'Parent Group',
            type: 'select',
            options: [
              { value: '', label: 'None (top-level)' },
              ...state.groups.map((g) => ({ value: g.id, label: g.name })),
            ],
          },
          { name: 'tags', label: 'Tags', type: 'tags', placeholder: 'e.g. local, network' },
        ],
        onSubmit: async (values) => {
          const group = createGroup({
            name: /** @type {string} */ (values.name),
            description: /** @type {string} */ (values.description),
            parentId: /** @type {string | null} */ (values.parentId) || null,
            tags: /** @type {string[]} */ (values.tags) || [],
          });
          await putGroup(db, group);
          await reload();
          showToast('Group created', 'success');
        },
      });
    },

    addAttack: () => {
      if (state.goals.length < 2) {
        showToast('Create at least 2 goals first', 'error');
        return;
      }
      openDialog({
        title: 'Add Attack',
        fields: [
          { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. SQL injection' },
          { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Describe this attack...' },
          {
            name: 'sourceId',
            label: 'Source Goal',
            type: 'select',
            options: state.goals.map((g) => ({ value: g.id, label: g.name })),
          },
          {
            name: 'targetId',
            label: 'Target Goal',
            type: 'select',
            options: state.goals.map((g) => ({ value: g.id, label: g.name })),
          },
          { name: 'likelihood', label: 'Likelihood (0-1)', type: 'number', defaultValue: 0.5, min: 0, max: 1, step: 0.1 },
          { name: 'cost', label: 'Cost', type: 'number', defaultValue: 10, min: 0, step: 1 },
          { name: 'tags', label: 'Tags', type: 'tags', placeholder: 'e.g. local, network' },
        ],
        onSubmit: async (values) => {
          const attack = createAttack({
            name: /** @type {string} */ (values.name),
            description: /** @type {string} */ (values.description),
            sourceId: /** @type {string} */ (values.sourceId),
            targetId: /** @type {string} */ (values.targetId),
            likelihood: /** @type {number} */ (values.likelihood),
            cost: /** @type {number} */ (values.cost),
            tags: /** @type {string[]} */ (values.tags) || [],
          });
          await putAttack(db, attack);
          await reload();
          showToast('Attack created', 'success');
        },
      });
    },

    addControl: () => {
      if (state.groups.length === 0) {
        showToast('Create a group first', 'error');
        return;
      }
      openDialog({
        title: 'Add Control',
        fields: [
          { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Network firewall' },
          { name: 'description', label: 'Description', type: 'textarea', placeholder: 'How does this control work?' },
          {
            name: 'groupId',
            label: 'Applied to Group',
            type: 'select',
            options: state.groups.map((g) => ({ value: g.id, label: g.name })),
          },
          { name: 'affectedAttackTags', label: 'Affected Attack Tags', type: 'tags', placeholder: 'e.g. network, local' },
        ],
        onSubmit: async (values) => {
          const control = createControl({
            name: /** @type {string} */ (values.name),
            description: /** @type {string} */ (values.description),
            groupId: /** @type {string} */ (values.groupId),
            affectedAttackTags: /** @type {string[]} */ (values.affectedAttackTags) || [],
          });
          await putControl(db, control);
          await reload();
          showToast('Control created', 'success');
        },
      });
    },

    toggleAutoLayout: () => {
      graph.autoLayoutEnabled = !graph.autoLayoutEnabled;
      toolbar.setAutoLayoutActive(graph.autoLayoutEnabled);
      if (graph.autoLayoutEnabled) {
        graph.autoLayout();
      }
    },

    runAnalysis: () => {
      if (state.goals.length < 2) {
        showToast('Need at least 2 goals for analysis', 'error');
        return;
      }

      state.analysisMode = !state.analysisMode;
      toolbar.setAnalysisActive(state.analysisMode);

      if (!state.analysisMode) {
        graph.clearHighlights();
        graph.clearReachability();
        panel.showEmpty();
        return;
      }

      openDialog({
        title: 'Path Analysis',
        fields: [
          {
            name: 'startId',
            label: 'Start Goal (attacker entry)',
            type: 'select',
            options: state.goals.map((g) => ({ value: g.id, label: g.name })),
          },
          {
            name: 'targetId',
            label: 'Target Goal',
            type: 'select',
            options: [
              { value: '', label: 'All reachable (heatmap)' },
              ...state.goals.map((g) => ({ value: g.id, label: g.name })),
            ],
          },
        ],
        submitLabel: 'Analyze',
        onSubmit: (values) => {
          const startId = /** @type {string} */ (values.startId);
          const targetId = /** @type {string} */ (values.targetId);

          if (targetId) {
            // Specific path
            const result = findLowestCostPath(
              startId,
              targetId,
              state.goals,
              state.attacks,
              state.groups,
              state.controls,
            );
            graph.clearReachability();
            if (result) {
              graph.highlightPath(result.goalIds, result.attackIds);
            }
            const startName = state.goals.find((g) => g.id === startId)?.name || startId;
            const targetName = state.goals.find((g) => g.id === targetId)?.name || targetId;
            panel.showAnalysis(result, startName, targetName);
          } else {
            // Reachability heatmap
            const reachability = computeReachability(
              startId,
              state.goals,
              state.attacks,
              state.groups,
              state.controls,
            );
            graph.clearHighlights();
            graph.showReachability(reachability.costToReach);
            const startName = state.goals.find((g) => g.id === startId)?.name || startId;
            panel.showAnalysis(null, startName, 'all reachable goals');
          }
        },
      });
    },

    loadSample: async () => {
      const confirmed = state.goals.length > 0 || state.groups.length > 0
        ? await confirm('Loading the sample will replace all existing data. Continue?')
        : true;
      if (!confirmed) return;

      const resp = await fetch('data/sample-aws.json');
      const text = await resp.text();
      const result = await importGraph(text, db);
      if (result.success) {
        await reload();
        graph.autoLayoutEnabled = true;
        toolbar.setAutoLayoutActive(true);
        graph.autoLayout();
        showToast('Sample graph loaded', 'success');
      } else {
        showToast(`Failed to load sample: ${result.errors[0]}`, 'error', 5000);
      }
    },

    importData: () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;

        const confirmed = await confirm('Import will replace all existing data. Continue?');
        if (!confirmed) return;

        const text = await file.text();
        const result = await importGraph(text, db);
        if (result.success) {
          await reload();
          showToast('Data imported successfully', 'success');
        } else {
          showToast(`Import failed: ${result.errors[0]}`, 'error', 5000);
        }
      });
      input.click();
    },

    exportData: async () => {
      const json = await exportGraph(db);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `attack-graph-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Data exported', 'success');
    },

    togglePanel: () => {
      const app = document.getElementById('app');
      app?.classList.toggle('panel-collapsed');
    },
  });

  // Graph selection events → panel
  graph.cy.on('select', 'node, edge', (evt) => {
    const el = evt.target;
    const entityType = el.data('entityType');
    const entityId = el.data('entityId');

    if (entityType === 'goal') {
      const goal = state.goals.find((g) => g.id === entityId);
      if (goal) panel.showGoal(goal);
    } else if (entityType === 'attack') {
      const attack = state.attacks.find((a) => a.id === entityId);
      if (attack) panel.showAttack(attack);
    } else if (entityType === 'group') {
      const group = state.groups.find((g) => g.id === entityId);
      if (group) panel.showGroup(group);
    }
  });

  graph.cy.on('unselect', () => {
    panel.showEmpty();
  });

  // Save positions on drag end
  graph.cy.on('dragfree', 'node.goal-node', async (evt) => {
    const node = evt.target;
    const goalId = node.data('entityId');
    const pos = node.position();
    const goal = state.goals.find((g) => g.id === goalId);
    if (goal) {
      goal.position = { x: pos.x, y: pos.y };
      await putGoal(db, goal);
    }
  });

  // Context menu on right-click
  graph.cy.on('cxttap', 'node, edge', (evt) => {
    const el = evt.target;
    const entityType = el.data('entityType');
    const entityId = el.data('entityId');
    const renderedPos = evt.renderedPosition || { x: 100, y: 100 };

    /** @type {import('./ui/contextmenu.js').ContextMenuItem[]} */
    const items = [
      {
        label: `Edit ${entityType}`,
        action: () => {
          el.select();
        },
      },
    ];

    if (entityType === 'goal') {
      items.push({
        label: 'Analyze paths from here',
        action: () => {
          const reachability = computeReachability(
            entityId,
            state.goals,
            state.attacks,
            state.groups,
            state.controls,
          );
          graph.clearHighlights();
          graph.showReachability(reachability.costToReach);
          const goalName = state.goals.find((g) => g.id === entityId)?.name || entityId;
          panel.showAnalysis(null, goalName, 'all reachable goals');
        },
      });
    }

    items.push(
      { label: '', action: () => {}, separator: true },
      {
        label: `Delete ${entityType}`,
        danger: true,
        action: async () => {
          const confirmed = await confirm(`Delete this ${entityType}?`);
          if (!confirmed) return;
          if (entityType === 'goal') {
            const attacks = state.attacks.filter((a) => a.sourceId === entityId || a.targetId === entityId);
            for (const a of attacks) await deleteAttack(db, a.id);
            await deleteGoal(db, entityId);
          } else if (entityType === 'attack') {
            await deleteAttack(db, entityId);
          } else if (entityType === 'group') {
            const goals = state.goals.filter((g) => g.groupId === entityId);
            for (const g of goals) { g.groupId = null; await putGoal(db, g); }
            const controls = state.controls.filter((c) => c.groupId === entityId);
            for (const c of controls) await deleteControl(db, c.id);
            await deleteGroup(db, entityId);
          }
          panel.showEmpty();
          await reload();
          showToast(`${entityType.charAt(0).toUpperCase() + entityType.slice(1)} deleted`, 'success');
        },
      },
    );

    showContextMenu(renderedPos.x, renderedPos.y, items);
  });

  // Hide context menu on canvas click
  graph.cy.on('tap', () => {
    hideContextMenu();
  });

  // Panel close button
  document.getElementById('panel-close')?.addEventListener('click', () => {
    document.getElementById('app')?.classList.toggle('panel-collapsed');
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', async (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      const selected = graph.cy.$(':selected');
      if (selected.length > 0) {
        const el = selected[0];
        const entityType = el.data('entityType');
        const entityId = el.data('entityId');
        if (entityType && entityId) {
          const confirmed = await confirm(`Delete this ${entityType}?`);
          if (confirmed) {
            if (entityType === 'goal') {
              const attacks = state.attacks.filter((a) => a.sourceId === entityId || a.targetId === entityId);
              for (const a of attacks) await deleteAttack(db, a.id);
              await deleteGoal(db, entityId);
            } else if (entityType === 'attack') {
              await deleteAttack(db, entityId);
            } else if (entityType === 'group') {
              const goals = state.goals.filter((g) => g.groupId === entityId);
              for (const g of goals) { g.groupId = null; await putGoal(db, g); }
              const controls = state.controls.filter((c) => c.groupId === entityId);
              for (const c of controls) await deleteControl(db, c.id);
              await deleteGroup(db, entityId);
            }
            panel.showEmpty();
            await reload();
            showToast(`${entityType.charAt(0).toUpperCase() + entityType.slice(1)} deleted`, 'success');
          }
        }
      }
    }

    if (e.key === 'Escape') {
      graph.cy.elements().unselect();
      graph.clearHighlights();
      graph.clearReachability();
      panel.showEmpty();
    }
  });

  // Empty state quick-action buttons
  const emptyStateEl = document.getElementById('empty-state');
  document.getElementById('empty-add-group')?.addEventListener('click', () => toolbar.actions.addGroup());
  document.getElementById('empty-add-goal')?.addEventListener('click', () => toolbar.actions.addGoal());
  // Empty group overlay buttons
  graph.onEmptyGroupAction = (groupId, action) => {
    if (action === 'addGoal') {
      openDialog({
        title: 'Add Goal',
        fields: [
          { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Code exec as www-data' },
          { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Describe this goal...' },
          {
            name: 'groupId',
            label: 'Group',
            type: 'select',
            defaultValue: groupId,
            options: [
              { value: '', label: 'None (ungrouped)' },
              ...state.groups.map((g) => ({ value: g.id, label: g.name })),
            ],
          },
        ],
        onSubmit: async (values) => {
          const goal = createGoal({
            name: /** @type {string} */ (values.name),
            description: /** @type {string} */ (values.description),
            groupId: /** @type {string | null} */ (values.groupId) || null,
          });
          await putGoal(db, goal);
          await reload();
          showToast('Goal created', 'success');
        },
      });
    } else if (action === 'addGroup') {
      openDialog({
        title: 'Add Group',
        fields: [
          { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Production VPC' },
          { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Describe this boundary...' },
          {
            name: 'parentId',
            label: 'Parent Group',
            type: 'select',
            defaultValue: groupId,
            options: [
              { value: '', label: 'None (top-level)' },
              ...state.groups.map((g) => ({ value: g.id, label: g.name })),
            ],
          },
          { name: 'tags', label: 'Tags', type: 'tags', placeholder: 'e.g. local, network' },
        ],
        onSubmit: async (values) => {
          const group = createGroup({
            name: /** @type {string} */ (values.name),
            description: /** @type {string} */ (values.description),
            parentId: /** @type {string | null} */ (values.parentId) || null,
            tags: /** @type {string[]} */ (values.tags) || [],
          });
          await putGroup(db, group);
          await reload();
          showToast('Group created', 'success');
        },
      });
    }
  };

  // Load data and render
  async function reload() {
    [state.goals, state.attacks, state.groups, state.controls] = await Promise.all([
      getAllGoals(db),
      getAllAttacks(db),
      getAllGroups(db),
      getAllControls(db),
    ]);

    graph.loadElements(state.goals, state.attacks, state.groups, state.controls);
    updateStatusBar();

    // Show/hide empty state
    const hasData = state.goals.length > 0 || state.groups.length > 0;
    emptyStateEl?.classList.toggle('hidden', hasData);
  }

  function updateStatusBar() {
    const countsEl = document.getElementById('status-counts');
    if (countsEl) {
      countsEl.textContent = `${state.goals.length} goals, ${state.attacks.length} attacks, ${state.groups.length} groups, ${state.controls.length} controls`;
    }
  }

  // Boot
  await reload();
}

boot().catch((err) => {
  console.error('Failed to initialize:', err);
  const app = document.getElementById('app');
  if (app) {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'loading';
    errorDiv.style.color = 'var(--threat-red)';
    errorDiv.textContent = `Failed to initialize: ${String(err)}`;
    app.textContent = '';
    app.appendChild(errorDiv);
  }
});
