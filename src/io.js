/** @typedef {import('./model.js').Goal} Goal */
/** @typedef {import('./model.js').Attack} Attack */
/** @typedef {import('./model.js').Group} Group */
/** @typedef {import('./model.js').Control} Control */
/** @typedef {import('./model.js').ExportData} ExportData */

import { validateGroupNesting } from './model.js';
import {
  getAllGoals,
  getAllAttacks,
  getAllGroups,
  getAllControls,
  importAll,
} from './db.js';

const CURRENT_VERSION = 1;

/**
 * Export all graph data to a JSON string.
 * @param {import('idb').IDBPDatabase} db
 * @returns {Promise<string>}
 */
export async function exportGraph(db) {
  const [goals, attacks, groups, controls] = await Promise.all([
    getAllGoals(db),
    getAllAttacks(db),
    getAllGroups(db),
    getAllControls(db),
  ]);

  /** @type {ExportData} */
  const data = {
    version: CURRENT_VERSION,
    exportedAt: new Date().toISOString(),
    goals,
    attacks,
    groups,
    controls,
  };

  return JSON.stringify(data, null, 2);
}

/**
 * @typedef {Object} ValidationError
 * @property {string} message
 */

/**
 * Validate import data structure and referential integrity.
 * @param {unknown} data
 * @returns {{ valid: true, data: ExportData } | { valid: false, errors: string[] }}
 */
export function validateImportData(data) {
  /** @type {string[]} */
  const errors = [];

  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Data must be a JSON object'] };
  }

  const obj = /** @type {Record<string, unknown>} */ (data);

  // Version check
  if (obj.version !== CURRENT_VERSION) {
    errors.push(
      `Unsupported version: ${String(obj.version)} (expected ${CURRENT_VERSION})`,
    );
  }

  // Required arrays
  if (!Array.isArray(obj.goals)) errors.push('Missing or invalid "goals" array');
  if (!Array.isArray(obj.attacks)) errors.push('Missing or invalid "attacks" array');
  if (!Array.isArray(obj.groups)) errors.push('Missing or invalid "groups" array');
  if (!Array.isArray(obj.controls)) errors.push('Missing or invalid "controls" array');

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const goals = /** @type {Goal[]} */ (obj.goals);
  const attacks = /** @type {Attack[]} */ (obj.attacks);
  const groups = /** @type {Group[]} */ (obj.groups);
  const controls = /** @type {Control[]} */ (obj.controls);

  // Validate individual entities have required fields
  const goalIds = new Set(goals.map((g) => g.id));
  const groupIds = new Set(groups.map((g) => g.id));

  for (const goal of goals) {
    if (!goal.id || !goal.name) {
      errors.push(`Goal missing id or name: ${JSON.stringify(goal)}`);
    }
    if (goal.groupId && !groupIds.has(goal.groupId)) {
      errors.push(
        `Goal "${goal.name}" references non-existent group: ${goal.groupId}`,
      );
    }
  }

  for (const attack of attacks) {
    if (!attack.id || !attack.name) {
      errors.push(`Attack missing id or name: ${JSON.stringify(attack)}`);
    }
    if (!goalIds.has(attack.sourceId)) {
      errors.push(
        `Attack "${attack.name}" references non-existent source goal: ${attack.sourceId}`,
      );
    }
    if (!goalIds.has(attack.targetId)) {
      errors.push(
        `Attack "${attack.name}" references non-existent target goal: ${attack.targetId}`,
      );
    }
  }

  for (const group of groups) {
    if (!group.id || !group.name) {
      errors.push(`Group missing id or name: ${JSON.stringify(group)}`);
    }
    if (group.parentId && !groupIds.has(group.parentId)) {
      errors.push(
        `Group "${group.name}" references non-existent parent: ${group.parentId}`,
      );
    }
  }

  // Check for circular group nesting
  if (!validateGroupNesting(groups)) {
    errors.push('Circular group nesting detected');
  }

  for (const control of controls) {
    if (!control.id || !control.name) {
      errors.push(`Control missing id or name: ${JSON.stringify(control)}`);
    }
    if (!groupIds.has(control.groupId)) {
      errors.push(
        `Control "${control.name}" references non-existent group: ${control.groupId}`,
      );
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: /** @type {ExportData} */ (data),
  };
}

/**
 * Import graph data from a JSON string, replacing all existing data.
 * @param {string} jsonString
 * @param {import('idb').IDBPDatabase} db
 * @returns {Promise<{ success: true } | { success: false, errors: string[] }>}
 */
export async function importGraph(jsonString, db) {
  /** @type {unknown} */
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { success: false, errors: ['Invalid JSON'] };
  }

  const result = validateImportData(parsed);
  if (!result.valid) {
    return { success: false, errors: result.errors };
  }

  await importAll(db, result.data);
  return { success: true };
}
