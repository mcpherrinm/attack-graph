import { describe, test, expect } from 'bun:test';
import { findLowestCostPath, computeReachability, getActiveAttacks } from '../src/analysis.js';
import { buildGroupMap } from '../src/model.js';

/** @typedef {import('../src/model.js').Goal} Goal */
/** @typedef {import('../src/model.js').Attack} Attack */
/** @typedef {import('../src/model.js').Group} Group */
/** @typedef {import('../src/model.js').Control} Control */

// Test fixtures
/** @type {Group} */
const group1 = { id: 'grp1', name: 'Network', description: '', parentId: null, tags: ['network'] };
/** @type {Group} */
const group2 = { id: 'grp2', name: 'Host', description: '', parentId: null, tags: ['local'] };

/** @type {Goal} */
const goalA = { id: 'a', name: 'Entry', description: '', groupId: 'grp1', position: null };
/** @type {Goal} */
const goalB = { id: 'b', name: 'Webserver', description: '', groupId: 'grp1', position: null };
/** @type {Goal} */
const goalC = { id: 'c', name: 'Database', description: '', groupId: 'grp1', position: null };
/** @type {Goal} */
const goalD = { id: 'd', name: 'Root', description: '', groupId: 'grp2', position: null };

/** @type {Attack} */
const attackAB = { id: 'ab', name: 'SQLi', description: '', sourceId: 'a', targetId: 'b', likelihood: 0.8, cost: 5, tags: [] };
/** @type {Attack} */
const attackBC = { id: 'bc', name: 'Pivot', description: '', sourceId: 'b', targetId: 'c', likelihood: 0.5, cost: 3, tags: [] };
/** @type {Attack} */
const attackAC = { id: 'ac', name: 'Direct', description: '', sourceId: 'a', targetId: 'c', likelihood: 0.3, cost: 20, tags: [] };

const goals = [goalA, goalB, goalC, goalD];
const groups = [group1, group2];

describe('getActiveAttacks', () => {
  test('returns unblocked attacks', () => {
    const attacks = [attackAB, attackBC, attackAC];
    const goalMap = new Map(goals.map((g) => [g.id, g]));
    const groupMap = buildGroupMap(groups);
    const active = getActiveAttacks(attacks, goalMap, groupMap, []);
    expect(active).toHaveLength(3);
  });

  test('filters blocked attacks', () => {
    // Attack with "local" tag between goals in different "local" groups
    /** @type {Attack} */
    const localAttack = {
      id: 'local1',
      name: 'Local exploit',
      description: '',
      sourceId: 'a', // in grp1 (network)
      targetId: 'd', // in grp2 (local)
      likelihood: 0.9,
      cost: 2,
      tags: ['local'],
    };
    const attacks = [attackAB, localAttack];
    const goalMap = new Map(goals.map((g) => [g.id, g]));
    const groupMap = buildGroupMap(groups);
    const active = getActiveAttacks(attacks, goalMap, groupMap, []);
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe('ab');
  });

  test('filters control-blocked attacks', () => {
    /** @type {Control} */
    const firewall = {
      id: 'fw1',
      name: 'Firewall',
      description: '',
      groupId: 'grp1',
      affectedAttackTags: ['network'],
    };
    /** @type {Attack} */
    const networkAttack = {
      id: 'net1',
      name: 'Network scan',
      description: '',
      sourceId: 'a',
      targetId: 'b',
      likelihood: 0.7,
      cost: 5,
      tags: ['network'],
    };
    const attacks = [attackAB, networkAttack];
    const goalMap = new Map(goals.map((g) => [g.id, g]));
    const groupMap = buildGroupMap(groups);
    const active = getActiveAttacks(attacks, goalMap, groupMap, [firewall]);
    // attackAB has no tags, so not blocked. networkAttack has "network" tag and is blocked by firewall
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe('ab');
  });
});

describe('findLowestCostPath', () => {
  test('finds direct path', () => {
    const result = findLowestCostPath('a', 'b', goals, [attackAB], groups, []);
    expect(result).not.toBeNull();
    expect(result?.goalIds).toEqual(['a', 'b']);
    expect(result?.attackIds).toEqual(['ab']);
    expect(result?.totalCost).toBe(5);
  });

  test('finds lowest cost through multiple hops', () => {
    const attacks = [attackAB, attackBC, attackAC];
    const result = findLowestCostPath('a', 'c', goals, attacks, groups, []);
    expect(result).not.toBeNull();
    // Path a→b→c costs 5+3=8, path a→c costs 20
    expect(result?.goalIds).toEqual(['a', 'b', 'c']);
    expect(result?.totalCost).toBe(8);
  });

  test('returns null for unreachable goal', () => {
    const result = findLowestCostPath('a', 'd', goals, [attackAB, attackBC], groups, []);
    expect(result).toBeNull();
  });

  test('handles same start and target', () => {
    const result = findLowestCostPath('a', 'a', goals, [attackAB], groups, []);
    expect(result).not.toBeNull();
    expect(result?.goalIds).toEqual(['a']);
    expect(result?.attackIds).toEqual([]);
    expect(result?.totalCost).toBe(0);
  });

  test('respects blocked attacks', () => {
    // Only path is through a blocked attack
    /** @type {Attack} */
    const blockedAttack = {
      id: 'blocked1',
      name: 'Local',
      description: '',
      sourceId: 'a',
      targetId: 'd',
      likelihood: 0.9,
      cost: 1,
      tags: ['local'],
    };
    const result = findLowestCostPath('a', 'd', goals, [blockedAttack], groups, []);
    expect(result).toBeNull();
  });
});

describe('computeReachability', () => {
  test('computes costs from start', () => {
    const attacks = [attackAB, attackBC, attackAC];
    const result = computeReachability('a', goals, attacks, groups, []);
    expect(result.costToReach.get('a')).toBe(0);
    expect(result.costToReach.get('b')).toBe(5);
    expect(result.costToReach.get('c')).toBe(8); // via b
    expect(result.costToReach.has('d')).toBe(false); // unreachable
  });

  test('empty graph has only start', () => {
    const result = computeReachability('a', goals, [], groups, []);
    expect(result.costToReach.size).toBe(1);
    expect(result.costToReach.get('a')).toBe(0);
  });
});
