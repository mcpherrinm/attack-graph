/** @typedef {import('./model.js').Goal} Goal */
/** @typedef {import('./model.js').Attack} Attack */
/** @typedef {import('./model.js').Group} Group */
/** @typedef {import('./model.js').Control} Control */

import { isAttackBlocked, buildGroupMap } from './model.js';

/**
 * @typedef {Object} PathResult
 * @property {string[]} goalIds - Ordered goal IDs in the path
 * @property {string[]} attackIds - Ordered attack IDs used in the path
 * @property {number} totalCost - Sum of costs along the path
 */

/**
 * @typedef {Object} ReachabilityResult
 * @property {Map<string, number>} costToReach - Goal ID → minimum cost to reach from start
 * @property {Map<string, string>} previousGoal - Goal ID → previous goal ID in shortest path
 * @property {Map<string, string>} previousAttack - Goal ID → attack ID used to reach it
 */

/**
 * Get all attacks that are not blocked (by boundary or control).
 * @param {Attack[]} attacks
 * @param {Map<string, Goal>} goalMap
 * @param {Map<string, Group>} groupMap
 * @param {Control[]} controls
 * @returns {Attack[]}
 */
export function getActiveAttacks(attacks, goalMap, groupMap, controls) {
  return attacks.filter((attack) => {
    const source = goalMap.get(attack.sourceId);
    const target = goalMap.get(attack.targetId);
    if (!source || !target) return false;
    return !isAttackBlocked(attack, source, target, controls, groupMap).blocked;
  });
}

/**
 * Compute reachability from a start goal using Dijkstra's algorithm.
 * Uses attack cost as edge weight.
 * @param {string} startId - Starting goal ID
 * @param {Goal[]} goals
 * @param {Attack[]} attacks
 * @param {Group[]} groups
 * @param {Control[]} controls
 * @returns {ReachabilityResult}
 */
export function computeReachability(startId, goals, attacks, groups, controls) {
  const goalMap = new Map(goals.map((g) => [g.id, g]));
  const groupMap = buildGroupMap(groups);
  const activeAttacks = getActiveAttacks(attacks, goalMap, groupMap, controls);

  // Build adjacency list: sourceId → attacks from that source
  /** @type {Map<string, Attack[]>} */
  const adjacency = new Map();
  for (const attack of activeAttacks) {
    const existing = adjacency.get(attack.sourceId) || [];
    existing.push(attack);
    adjacency.set(attack.sourceId, existing);
  }

  /** @type {Map<string, number>} */
  const costToReach = new Map();
  /** @type {Map<string, string>} */
  const previousGoal = new Map();
  /** @type {Map<string, string>} */
  const previousAttack = new Map();
  /** @type {Set<string>} */
  const visited = new Set();

  costToReach.set(startId, 0);

  while (true) {
    // Find unvisited node with lowest cost
    let currentId = '';
    let currentCost = Infinity;
    for (const [goalId, cost] of costToReach) {
      if (!visited.has(goalId) && cost < currentCost) {
        currentId = goalId;
        currentCost = cost;
      }
    }

    if (currentCost === Infinity || !currentId) break;
    visited.add(currentId);

    const outgoing = adjacency.get(currentId) || [];
    for (const attack of outgoing) {
      const newCost = currentCost + attack.cost;
      const existingCost = costToReach.get(attack.targetId);

      if (existingCost === undefined || newCost < existingCost) {
        costToReach.set(attack.targetId, newCost);
        previousGoal.set(attack.targetId, currentId);
        previousAttack.set(attack.targetId, attack.id);
      }
    }
  }

  return { costToReach, previousGoal, previousAttack };
}

/**
 * Find the lowest-cost path from start to target.
 * @param {string} startId
 * @param {string} targetId
 * @param {Goal[]} goals
 * @param {Attack[]} attacks
 * @param {Group[]} groups
 * @param {Control[]} controls
 * @returns {PathResult | null} - null if no path exists
 */
export function findLowestCostPath(
  startId,
  targetId,
  goals,
  attacks,
  groups,
  controls,
) {
  if (startId === targetId) {
    return { goalIds: [startId], attackIds: [], totalCost: 0 };
  }

  const { costToReach, previousGoal, previousAttack } = computeReachability(
    startId,
    goals,
    attacks,
    groups,
    controls,
  );

  if (!costToReach.has(targetId)) return null;

  // Reconstruct path
  /** @type {string[]} */
  const goalIds = [];
  /** @type {string[]} */
  const attackIds = [];
  let currentId = targetId;

  while (currentId !== startId) {
    goalIds.unshift(currentId);
    const aId = previousAttack.get(currentId);
    if (aId) attackIds.unshift(aId);
    const prevId = previousGoal.get(currentId);
    if (!prevId) return null; // shouldn't happen
    currentId = prevId;
  }
  goalIds.unshift(startId);

  return {
    goalIds,
    attackIds,
    totalCost: /** @type {number} */ (costToReach.get(targetId)),
  };
}

/**
 * Build a goal map from an array.
 * @param {Goal[]} goals
 * @returns {Map<string, Goal>}
 */
export function buildGoalMap(goals) {
  return new Map(goals.map((g) => [g.id, g]));
}
