/** @typedef {import('./model.js').Goal} Goal */
/** @typedef {import('./model.js').Attack} Attack */
/** @typedef {import('./model.js').Group} Group */
/** @typedef {import('./model.js').Control} Control */

import cytoscape from 'cytoscape';
import {
  isAttackBlocked,
  buildGroupMap,
  computeRisk,
} from './model.js';

/**
 * @typedef {Object} GraphManager
 * @property {cytoscape.Core} cy - Cytoscape instance
 * @property {(goals: Goal[], attacks: Attack[], groups: Group[], controls: Control[]) => void} loadElements
 * @property {(pathGoalIds: string[], pathAttackIds: string[]) => void} highlightPath
 * @property {() => void} clearHighlights
 * @property {() => void} autoLayout
 * @property {(reachability: Map<string, number>) => void} showReachability
 * @property {() => void} clearReachability
 * @property {() => Map<string, {x: number, y: number}>} getPositions
 * @property {boolean} autoLayoutEnabled
 * @property {(groupId: string, action: 'addGoal' | 'addGroup') => void} onEmptyGroupAction
 */

/**
 * Create and initialize a Cytoscape graph in the given container.
 * @param {HTMLElement} container
 * @returns {GraphManager}
 */
export function createGraph(container) {
  const cy = cytoscape({
    container,
    style: getCytoscapeStyle(),
    layout: { name: 'preset' },
    minZoom: 0.2,
    maxZoom: 4,
    wheelSensitivity: 0.3,
  });

  let autoLayoutEnabled = false;

  /** @type {((groupId: string, action: 'addGoal' | 'addGroup') => void) | null} */
  let emptyGroupActionHandler = null;

  /** @type {Map<HTMLElement, cytoscape.NodeSingular>} */
  let emptyGroupOverlays = new Map();

  const overlayContainer = /** @type {HTMLElement} */ (container.parentElement);

  /** Remove all existing empty-group overlays. */
  function clearEmptyGroupOverlays() {
    for (const el of emptyGroupOverlays.keys()) el.remove();
    emptyGroupOverlays = new Map();
  }

  /** Create overlays for empty group nodes. */
  function updateEmptyGroupOverlays() {
    clearEmptyGroupOverlays();

    cy.nodes('.group-node').forEach((/** @type {cytoscape.NodeSingular} */ groupNode) => {
      if (groupNode.children().length > 0) return;

      const groupId = groupNode.data('entityId');
      const overlay = document.createElement('div');
      overlay.className = 'empty-group-actions';

      const addGroupBtn = document.createElement('button');
      addGroupBtn.className = 'btn btn--ghost btn--sm';
      addGroupBtn.textContent = '+ Group';
      addGroupBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        emptyGroupActionHandler?.(groupId, 'addGroup');
      });

      const addGoalBtn = document.createElement('button');
      addGoalBtn.className = 'btn btn--ghost btn--sm';
      addGoalBtn.textContent = '+ Goal';
      addGoalBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        emptyGroupActionHandler?.(groupId, 'addGoal');
      });

      overlay.append(addGroupBtn, addGoalBtn);
      overlayContainer.appendChild(overlay);
      emptyGroupOverlays.set(overlay, groupNode);
    });

    repositionOverlays();
  }

  /** Reposition all empty-group overlays to match their nodes. */
  function repositionOverlays() {
    for (const [overlay, node] of emptyGroupOverlays) {
      if (node.removed()) {
        overlay.style.display = 'none';
        continue;
      }
      const bb = node.renderedBoundingBox();
      overlay.style.left = `${(bb.x1 + bb.x2) / 2}px`;
      overlay.style.top = `${(bb.y1 + bb.y2) / 2}px`;
      overlay.style.display = '';
    }
  }

  cy.on('pan zoom resize', repositionOverlays);

  /**
   * Convert domain data to Cytoscape elements and load them.
   * @param {Goal[]} goals
   * @param {Attack[]} attacks
   * @param {Group[]} groups
   * @param {Control[]} controls
   */
  function loadElements(goals, attacks, groups, controls) {
    const groupMap = buildGroupMap(groups);
    /** @type {cytoscape.ElementDefinition[]} */
    const elements = [];

    // Add groups as compound parent nodes (add parents before children)
    // Sort: top-level groups first, then nested
    const sortedGroups = [...groups].sort((a, b) => {
      if (!a.parentId && b.parentId) return -1;
      if (a.parentId && !b.parentId) return 1;
      return 0;
    });

    // Compute nesting depth for each group
    /** @param {string | null | undefined} parentId */
    function groupDepth(parentId) {
      let depth = 0;
      let pid = parentId;
      while (pid) {
        depth++;
        const parent = groups.find(g => g.id === pid);
        pid = parent?.parentId;
      }
      return depth;
    }

    for (const group of sortedGroups) {
      const depth = groupDepth(group.parentId);
      elements.push({
        group: 'nodes',
        data: {
          id: `group-${group.id}`,
          label: group.name,
          entityType: 'group',
          entityId: group.id,
          parent: group.parentId ? `group-${group.parentId}` : undefined,
          tags: group.tags,
          depth,
        },
        classes: `group-node group-depth-${depth % 3}`,
      });
    }

    // Add goals as nodes
    for (const goal of goals) {
      elements.push({
        group: 'nodes',
        data: {
          id: `goal-${goal.id}`,
          label: goal.name,
          entityType: 'goal',
          entityId: goal.id,
          parent: goal.groupId ? `group-${goal.groupId}` : undefined,
        },
        position: goal.position || undefined,
        classes: 'goal-node',
      });
    }

    // Add attacks as edges
    for (const attack of attacks) {
      const source = goals.find((g) => g.id === attack.sourceId);
      const target = goals.find((g) => g.id === attack.targetId);
      const blocked =
        source && target
          ? isAttackBlocked(attack, source, target, controls, groupMap)
          : { blocked: false, reason: null };

      elements.push({
        group: 'edges',
        data: {
          id: `attack-${attack.id}`,
          source: `goal-${attack.sourceId}`,
          target: `goal-${attack.targetId}`,
          label: attack.name,
          entityType: 'attack',
          entityId: attack.id,
          risk: computeRisk(attack),
          likelihood: attack.likelihood,
          cost: attack.cost,
          blocked: blocked.blocked,
          blockedReason: blocked.reason,
          tags: attack.tags,
        },
        classes: blocked.blocked ? 'attack-edge blocked' : 'attack-edge',
      });
    }

    cy.elements().remove();
    cy.add(elements);

    if (autoLayoutEnabled) {
      runLayout();
    } else {
      // Only layout nodes without positions
      const nodesWithoutPos = cy.nodes('.goal-node').filter(
        (/** @type {cytoscape.NodeSingular} */ node) => !node.position().x && !node.position().y,
      );
      if (nodesWithoutPos.length > 0) {
        runLayout();
      } else {
        cy.fit(undefined, 50);
      }
    }

    updateEmptyGroupOverlays();
  }

  /** Run the layout algorithm. */
  function runLayout() {
    cy.layout({
      name: 'cose',
      animate: true,
      animationDuration: 500,
      nodeRepulsion: () => 8000,
      idealEdgeLength: () => 150,
      gravity: 0.3,
      padding: 50,
      fit: true,
      nodeDimensionsIncludeLabels: true,
    }).run();
  }

  /**
   * Highlight a path on the graph.
   * @param {string[]} pathGoalIds
   * @param {string[]} pathAttackIds
   */
  function highlightPath(pathGoalIds, pathAttackIds) {
    clearHighlights();
    for (const id of pathGoalIds) {
      cy.getElementById(`goal-${id}`).addClass('path-highlight');
    }
    for (const id of pathAttackIds) {
      cy.getElementById(`attack-${id}`).addClass('path-highlight');
    }
  }

  /** Clear all path highlights. */
  function clearHighlights() {
    cy.elements().removeClass('path-highlight');
  }

  /**
   * Show reachability coloring on nodes.
   * @param {Map<string, number>} reachability - Goal ID → cost to reach
   */
  function showReachability(reachability) {
    clearReachability();
    const maxCost = Math.max(...reachability.values(), 1);
    for (const [goalId, cost] of reachability) {
      const node = cy.getElementById(`goal-${goalId}`);
      const intensity = 1 - cost / maxCost;
      node.addClass('reachable');
      node.data('reachIntensity', intensity);
      node.data('reachCost', cost);
    }
    // Mark unreachable nodes
    cy.nodes('.goal-node').forEach((/** @type {cytoscape.NodeSingular} */ node) => {
      const goalId = node.data('entityId');
      if (!reachability.has(goalId)) {
        node.addClass('unreachable');
      }
    });
  }

  /** Clear reachability coloring. */
  function clearReachability() {
    cy.elements().removeClass('reachable unreachable');
  }

  /** Trigger auto-layout. */
  function autoLayout() {
    runLayout();
  }

  /**
   * Get current positions of all goal nodes.
   * @returns {Map<string, {x: number, y: number}>}
   */
  function getPositions() {
    /** @type {Map<string, {x: number, y: number}>} */
    const positions = new Map();
    cy.nodes('.goal-node').forEach((/** @type {cytoscape.NodeSingular} */ node) => {
      const goalId = node.data('entityId');
      const pos = node.position();
      positions.set(goalId, { x: pos.x, y: pos.y });
    });
    return positions;
  }

  return {
    cy,
    loadElements,
    highlightPath,
    clearHighlights,
    autoLayout,
    showReachability,
    clearReachability,
    getPositions,
    get autoLayoutEnabled() {
      return autoLayoutEnabled;
    },
    set autoLayoutEnabled(val) {
      autoLayoutEnabled = val;
    },
    /** @param {(groupId: string, action: 'addGoal' | 'addGroup') => void} handler */
    set onEmptyGroupAction(handler) {
      emptyGroupActionHandler = handler;
    },
  };
}

/**
 * Get the Cytoscape stylesheet.
 * @returns {cytoscape.StylesheetStyle[]}
 */
function getCytoscapeStyle() {
  return [
    // Goal nodes
    {
      selector: 'node.goal-node',
      style: {
        label: 'data(label)',
        'text-valign': 'center',
        'text-halign': 'center',
        'background-color': '#1a2540',
        color: '#e2e8f0',
        'border-width': 2,
        'border-color': '#00d4ff',
        'font-size': '12px',
        'font-family': 'Inter, sans-serif',
        'text-wrap': 'wrap',
        'text-max-width': '100px',
        width: 120,
        height: 50,
        shape: 'round-rectangle',
        'padding': '10px',
      },
    },
    // Group (compound) nodes – base style
    {
      selector: 'node.group-node',
      style: {
        label: 'data(label)',
        'text-valign': 'top',
        'text-halign': 'center',
        'background-opacity': 1,
        'border-width': 1,
        'border-style': 'solid',
        'font-size': '12px',
        'font-weight': 'bold',
        'font-family': 'Inter, sans-serif',
        color: '#c8d3e0',
        shape: 'round-rectangle',
        'padding': '30px',
        'text-margin-y': 2,
        'text-background-opacity': 1,
        'text-background-padding': '6px',
        'text-background-shape': 'roundrectangle',
      },
    },
    // Depth 0 – slate blue
    {
      selector: 'node.group-depth-0',
      style: {
        'background-color': '#0f1623',
        'border-color': '#1a2538',
        'text-background-color': '#141d2e',
      },
    },
    // Depth 1 – muted indigo
    {
      selector: 'node.group-depth-1',
      style: {
        'background-color': '#121728',
        'border-color': '#1e2740',
        'text-background-color': '#171e32',
      },
    },
    // Depth 2 – muted teal
    {
      selector: 'node.group-depth-2',
      style: {
        'background-color': '#0f1a22',
        'border-color': '#192a35',
        'text-background-color': '#14212c',
      },
    },
    // Attack edges (active)
    {
      selector: 'edge.attack-edge',
      style: {
        label: 'data(label)',
        'curve-style': 'bezier',
        'target-arrow-shape': 'triangle',
        'target-arrow-color': '#ff3b5c',
        'line-color': '#ff3b5c',
        width: 2,
        'font-size': '10px',
        'font-family': 'Inter, sans-serif',
        color: '#c8d3e0',
        'text-rotation': 'autorotate',
        'text-margin-y': -10,
        'text-background-opacity': 0.85,
        'text-background-color': '#0a0e17',
        'text-background-padding': '2px',
        'text-background-shape': 'roundrectangle',
        'arrow-scale': 1.2,
      },
    },
    // Blocked attacks
    {
      selector: 'edge.blocked',
      style: {
        'line-color': '#4a5a78',
        'target-arrow-color': '#4a5a78',
        'line-style': 'dashed',
        opacity: 0.5,
      },
    },
    // Path highlight
    {
      selector: '.path-highlight',
      style: {
        'line-color': '#ffd166',
        'target-arrow-color': '#ffd166',
        'border-color': '#ffd166',
        'border-width': 3,
        'z-index': 10,
      },
    },
    // Reachable
    {
      selector: 'node.reachable',
      style: {
        'border-color': '#ff8c42',
        'border-width': 3,
      },
    },
    // Unreachable
    {
      selector: 'node.unreachable',
      style: {
        opacity: 0.3,
      },
    },
    // Selected
    {
      selector: ':selected',
      style: {
        'border-color': '#00d4ff',
        'border-width': 3,
        'line-color': '#00d4ff',
        'target-arrow-color': '#00d4ff',
      },
    },
  ];
}
