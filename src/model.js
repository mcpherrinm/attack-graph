/**
 * @typedef {Object} Goal
 * @property {string} id - UUID
 * @property {string} name - Short label
 * @property {string} description - Longer explanation
 * @property {string | null} groupId - Group this goal belongs to, or null
 * @property {{ x: number, y: number } | null} position - Manual canvas position, or null for auto-layout
 */

/**
 * @typedef {Object} Attack
 * @property {string} id - UUID
 * @property {string} name - Short label
 * @property {string} description - Details of the attack
 * @property {string} sourceId - Source goal ID
 * @property {string} targetId - Target goal ID
 * @property {number} likelihood - 0.0–1.0, probability of success
 * @property {number} cost - Impact cost if exploited
 * @property {string[]} tags - Tags like "local", "network", "physical"
 */

/**
 * @typedef {Object} Group
 * @property {string} id - UUID
 * @property {string} name - Short label
 * @property {string} description - Boundary details
 * @property {string | null} parentId - Parent group ID, or null for top-level
 * @property {string[]} tags - Tags like "local", "network-segment"
 */

/**
 * @typedef {Object} Control
 * @property {string} id - UUID
 * @property {string} name - Short label
 * @property {string} description - How the control works
 * @property {string} groupId - Group this control is applied to
 * @property {string[]} affectedAttackTags - Attacks with these tags are blocked
 */

/**
 * @typedef {Object} ExportData
 * @property {number} version - Schema version
 * @property {string} exportedAt - ISO timestamp
 * @property {Goal[]} goals
 * @property {Attack[]} attacks
 * @property {Group[]} groups
 * @property {Control[]} controls
 */

/**
 * Generate a new UUID v4.
 * @returns {string}
 */
function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback for non-secure contexts (e.g. plain HTTP)
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
    (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)
  );
}

/**
 * Create a new Goal with defaults.
 * @param {Object} params
 * @param {string} params.name
 * @param {string} [params.description]
 * @param {string | null} [params.groupId]
 * @returns {Goal}
 */
export function createGoal({ name, description = '', groupId = null }) {
  if (!name || typeof name !== 'string') {
    throw new Error('Goal name is required and must be a string');
  }
  return {
    id: generateId(),
    name: name.trim(),
    description: description.trim(),
    groupId,
    position: null,
  };
}

/**
 * Create a new Attack with defaults.
 * @param {Object} params
 * @param {string} params.name
 * @param {string} params.sourceId
 * @param {string} params.targetId
 * @param {string} [params.description]
 * @param {number} [params.likelihood]
 * @param {number} [params.cost]
 * @param {string[]} [params.tags]
 * @returns {Attack}
 */
export function createAttack({
  name,
  sourceId,
  targetId,
  description = '',
  likelihood = 0.5,
  cost = 1,
  tags = [],
}) {
  if (!name || typeof name !== 'string') {
    throw new Error('Attack name is required and must be a string');
  }
  if (!sourceId || !targetId) {
    throw new Error('Attack requires sourceId and targetId');
  }
  if (likelihood < 0 || likelihood > 1) {
    throw new Error('Likelihood must be between 0 and 1');
  }
  if (cost < 0) {
    throw new Error('Cost must be non-negative');
  }
  return {
    id: generateId(),
    name: name.trim(),
    description: description.trim(),
    sourceId,
    targetId,
    likelihood,
    cost,
    tags: [...tags],
  };
}

/**
 * Create a new Group with defaults.
 * @param {Object} params
 * @param {string} params.name
 * @param {string} [params.description]
 * @param {string | null} [params.parentId]
 * @param {string[]} [params.tags]
 * @returns {Group}
 */
export function createGroup({
  name,
  description = '',
  parentId = null,
  tags = [],
}) {
  if (!name || typeof name !== 'string') {
    throw new Error('Group name is required and must be a string');
  }
  return {
    id: generateId(),
    name: name.trim(),
    description: description.trim(),
    parentId,
    tags: [...tags],
  };
}

/**
 * Create a new Control with defaults.
 * @param {Object} params
 * @param {string} params.name
 * @param {string} params.groupId
 * @param {string} [params.description]
 * @param {string[]} [params.affectedAttackTags]
 * @returns {Control}
 */
export function createControl({
  name,
  groupId,
  description = '',
  affectedAttackTags = [],
}) {
  if (!name || typeof name !== 'string') {
    throw new Error('Control name is required and must be a string');
  }
  if (!groupId) {
    throw new Error('Control requires a groupId');
  }
  return {
    id: generateId(),
    name: name.trim(),
    description: description.trim(),
    groupId,
    affectedAttackTags: [...affectedAttackTags],
  };
}

/**
 * Compute the risk score for an attack.
 * @param {Attack} attack
 * @returns {number}
 */
export function computeRisk(attack) {
  return attack.likelihood * attack.cost;
}

/**
 * Get the chain of ancestor group IDs for a group, from immediate parent to root.
 * @param {string | null} groupId
 * @param {Map<string, Group>} groupMap - Map of group ID to Group
 * @returns {string[]} - Ancestor group IDs, nearest first
 */
export function getAncestorGroups(groupId, groupMap) {
  /** @type {string[]} */
  const ancestors = [];
  /** @type {Set<string>} */
  const visited = new Set();
  let currentId = groupId;

  while (currentId) {
    const group = groupMap.get(currentId);
    if (!group || !group.parentId || visited.has(group.parentId)) {
      break;
    }
    ancestors.push(group.parentId);
    visited.add(group.parentId);
    currentId = group.parentId;
  }

  return ancestors;
}

/**
 * Get all group IDs that a goal belongs to (its direct group + all ancestors).
 * @param {Goal} goal
 * @param {Map<string, Group>} groupMap
 * @returns {string[]}
 */
export function getGoalGroupChain(goal, groupMap) {
  if (!goal.groupId) return [];
  return [goal.groupId, ...getAncestorGroups(goal.groupId, groupMap)];
}

/**
 * Check if two goals share a common group (or ancestor group) that carries a specific tag.
 * @param {Goal} goalA
 * @param {Goal} goalB
 * @param {string} tag
 * @param {Map<string, Group>} groupMap
 * @returns {boolean}
 */
export function goalsShareTaggedGroup(goalA, goalB, tag, groupMap) {
  const chainA = getGoalGroupChain(goalA, groupMap);
  const chainB = new Set(getGoalGroupChain(goalB, groupMap));

  for (const gId of chainA) {
    if (!chainB.has(gId)) continue;
    const group = groupMap.get(gId);
    if (group && group.tags.includes(tag)) {
      return true;
    }
  }
  return false;
}

/**
 * Check if an attack is blocked by boundary rules.
 * An attack with tag T is blocked if source and target are not in the same group tagged T.
 * @param {Attack} attack
 * @param {Goal} sourceGoal
 * @param {Goal} targetGoal
 * @param {Map<string, Group>} groupMap
 * @returns {boolean}
 */
export function isAttackBlockedByBoundary(
  attack,
  sourceGoal,
  targetGoal,
  groupMap,
) {
  for (const tag of attack.tags) {
    if (!goalsShareTaggedGroup(sourceGoal, targetGoal, tag, groupMap)) {
      return true;
    }
  }
  return false;
}

/**
 * Get all group IDs that are descendants of (or equal to) a given group.
 * @param {string} groupId
 * @param {Map<string, Group>} groupMap
 * @returns {Set<string>}
 */
export function getDescendantGroups(groupId, groupMap) {
  /** @type {Set<string>} */
  const descendants = new Set([groupId]);
  for (const [id, group] of groupMap) {
    if (descendants.has(id)) continue;
    // Walk up from this group to see if it's under groupId
    let current = group;
    /** @type {string[]} */
    const chain = [id];
    const visited = new Set([id]);
    while (current.parentId && !visited.has(current.parentId)) {
      if (descendants.has(current.parentId)) {
        for (const cId of chain) descendants.add(cId);
        break;
      }
      visited.add(current.parentId);
      chain.push(current.parentId);
      const parent = groupMap.get(current.parentId);
      if (!parent) break;
      current = parent;
    }
  }
  return descendants;
}

/**
 * Check if an attack is blocked by any control.
 * A control blocks attacks whose tags intersect with the control's affectedAttackTags,
 * if either endpoint goal is in the control's group or a descendant.
 * @param {Attack} attack
 * @param {Goal} sourceGoal
 * @param {Goal} targetGoal
 * @param {Control[]} controls
 * @param {Map<string, Group>} groupMap
 * @returns {boolean}
 */
export function isAttackBlockedByControl(
  attack,
  sourceGoal,
  targetGoal,
  controls,
  groupMap,
) {
  if (attack.tags.length === 0) return false;

  const sourceChain = new Set(getGoalGroupChain(sourceGoal, groupMap));
  const targetChain = new Set(getGoalGroupChain(targetGoal, groupMap));

  for (const control of controls) {
    // Check if either endpoint is in the control's group scope
    const scopeGroups = getDescendantGroups(control.groupId, groupMap);
    const sourceInScope = [...sourceChain].some((g) => scopeGroups.has(g));
    const targetInScope = [...targetChain].some((g) => scopeGroups.has(g));

    if (!sourceInScope && !targetInScope) continue;

    // Check tag intersection
    const hasMatchingTag = attack.tags.some((t) =>
      control.affectedAttackTags.includes(t),
    );
    if (hasMatchingTag) return true;
  }
  return false;
}

/**
 * Check if an attack is blocked (by boundary or control).
 * @param {Attack} attack
 * @param {Goal} sourceGoal
 * @param {Goal} targetGoal
 * @param {Control[]} controls
 * @param {Map<string, Group>} groupMap
 * @returns {{ blocked: boolean, reason: 'boundary' | 'control' | null }}
 */
export function isAttackBlocked(
  attack,
  sourceGoal,
  targetGoal,
  controls,
  groupMap,
) {
  if (isAttackBlockedByBoundary(attack, sourceGoal, targetGoal, groupMap)) {
    return { blocked: true, reason: 'boundary' };
  }
  if (
    isAttackBlockedByControl(
      attack,
      sourceGoal,
      targetGoal,
      controls,
      groupMap,
    )
  ) {
    return { blocked: true, reason: 'control' };
  }
  return { blocked: false, reason: null };
}

/**
 * Build a Map from group ID to Group for efficient lookups.
 * @param {Group[]} groups
 * @returns {Map<string, Group>}
 */
export function buildGroupMap(groups) {
  return new Map(groups.map((g) => [g.id, g]));
}

/**
 * Validate that a group nesting has no cycles.
 * @param {Group[]} groups
 * @returns {boolean} true if valid (no cycles)
 */
export function validateGroupNesting(groups) {
  const groupMap = buildGroupMap(groups);

  for (const group of groups) {
    const visited = new Set([group.id]);
    let currentId = group.parentId;
    while (currentId) {
      if (visited.has(currentId)) return false;
      visited.add(currentId);
      const parent = groupMap.get(currentId);
      if (!parent) break;
      currentId = parent.parentId;
    }
  }
  return true;
}
