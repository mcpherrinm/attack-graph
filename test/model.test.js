import { describe, test, expect } from 'bun:test';
import {
  createGoal,
  createAttack,
  createGroup,
  createControl,
  computeRisk,
  buildGroupMap,
  getAncestorGroups,
  isAttackBlockedByBoundary,
  isAttackBlockedByControl,
  isAttackBlocked,
  validateGroupNesting,
} from '../src/model.js';

describe('createGoal', () => {
  test('creates a goal with defaults', () => {
    const goal = createGoal({ name: 'Root access' });
    expect(goal.id).toBeTruthy();
    expect(goal.name).toBe('Root access');
    expect(goal.description).toBe('');
    expect(goal.groupId).toBeNull();
    expect(goal.position).toBeNull();
  });

  test('trims whitespace', () => {
    const goal = createGoal({ name: '  Root access  ', description: '  desc  ' });
    expect(goal.name).toBe('Root access');
    expect(goal.description).toBe('desc');
  });

  test('throws on empty name', () => {
    expect(() => createGoal({ name: '' })).toThrow();
  });
});

describe('createAttack', () => {
  test('creates an attack with defaults', () => {
    const attack = createAttack({
      name: 'SQL injection',
      sourceId: 'a',
      targetId: 'b',
    });
    expect(attack.id).toBeTruthy();
    expect(attack.name).toBe('SQL injection');
    expect(attack.likelihood).toBe(0.5);
    expect(attack.cost).toBe(1);
    expect(attack.tags).toEqual([]);
  });

  test('throws on invalid likelihood', () => {
    expect(() =>
      createAttack({ name: 'x', sourceId: 'a', targetId: 'b', likelihood: 2 }),
    ).toThrow();
  });

  test('throws on negative cost', () => {
    expect(() =>
      createAttack({ name: 'x', sourceId: 'a', targetId: 'b', cost: -1 }),
    ).toThrow();
  });

  test('throws without sourceId/targetId', () => {
    // @ts-expect-error -- testing invalid input
    expect(() => createAttack({ name: 'x' })).toThrow();
  });
});

describe('createGroup', () => {
  test('creates a group with defaults', () => {
    const group = createGroup({ name: 'DMZ' });
    expect(group.name).toBe('DMZ');
    expect(group.parentId).toBeNull();
    expect(group.tags).toEqual([]);
  });

  test('accepts tags', () => {
    const group = createGroup({ name: 'Host', tags: ['local'] });
    expect(group.tags).toEqual(['local']);
  });
});

describe('createControl', () => {
  test('creates a control', () => {
    const ctrl = createControl({
      name: 'Firewall',
      groupId: 'g1',
      affectedAttackTags: ['network'],
    });
    expect(ctrl.name).toBe('Firewall');
    expect(ctrl.groupId).toBe('g1');
    expect(ctrl.affectedAttackTags).toEqual(['network']);
  });

  test('throws without groupId', () => {
    // @ts-expect-error -- testing invalid input
    expect(() => createControl({ name: 'x' })).toThrow();
  });
});

describe('computeRisk', () => {
  test('returns likelihood * cost', () => {
    const attack = createAttack({
      name: 'x',
      sourceId: 'a',
      targetId: 'b',
      likelihood: 0.3,
      cost: 100,
    });
    expect(computeRisk(attack)).toBeCloseTo(30);
  });
});

describe('boundary blocking', () => {
  // Setup: two groups, one tagged "local"
  const groupA = { id: 'g1', name: 'Host A', description: '', parentId: null, tags: ['local'] };
  const groupB = { id: 'g2', name: 'Host B', description: '', parentId: null, tags: ['local'] };
  const groupMap = buildGroupMap([groupA, groupB]);

  const goalInA = { id: 'goal1', name: 'A', description: '', groupId: 'g1', position: null };
  const goalInB = { id: 'goal2', name: 'B', description: '', groupId: 'g2', position: null };
  const goalInA2 = { id: 'goal3', name: 'A2', description: '', groupId: 'g1', position: null };

  test('blocks local attack across different groups', () => {
    const attack = createAttack({
      name: 'local exploit',
      sourceId: 'goal1',
      targetId: 'goal2',
      tags: ['local'],
    });
    expect(isAttackBlockedByBoundary(attack, goalInA, goalInB, groupMap)).toBe(true);
  });

  test('allows local attack within same group', () => {
    const attack = createAttack({
      name: 'local exploit',
      sourceId: 'goal1',
      targetId: 'goal3',
      tags: ['local'],
    });
    expect(isAttackBlockedByBoundary(attack, goalInA, goalInA2, groupMap)).toBe(false);
  });

  test('allows untagged attack across groups', () => {
    const attack = createAttack({
      name: 'network exploit',
      sourceId: 'goal1',
      targetId: 'goal2',
      tags: [],
    });
    expect(isAttackBlockedByBoundary(attack, goalInA, goalInB, groupMap)).toBe(false);
  });
});

describe('control blocking', () => {
  const group = { id: 'g1', name: 'VPC', description: '', parentId: null, tags: [] };
  const groupMap = buildGroupMap([group]);

  const goalA = { id: 'a', name: 'A', description: '', groupId: 'g1', position: null };
  const goalB = { id: 'b', name: 'B', description: '', groupId: 'g1', position: null };

  test('control blocks matching attack tags', () => {
    const control = {
      id: 'c1',
      name: 'Firewall',
      description: '',
      groupId: 'g1',
      affectedAttackTags: ['network'],
    };
    const attack = createAttack({
      name: 'network scan',
      sourceId: 'a',
      targetId: 'b',
      tags: ['network'],
    });
    expect(isAttackBlockedByControl(attack, goalA, goalB, [control], groupMap)).toBe(true);
  });

  test('control does not block unrelated tags', () => {
    const control = {
      id: 'c1',
      name: 'Firewall',
      description: '',
      groupId: 'g1',
      affectedAttackTags: ['network'],
    };
    const attack = createAttack({
      name: 'physical access',
      sourceId: 'a',
      targetId: 'b',
      tags: ['physical'],
    });
    expect(isAttackBlockedByControl(attack, goalA, goalB, [control], groupMap)).toBe(false);
  });

  test('control does not block tagless attacks', () => {
    const control = {
      id: 'c1',
      name: 'Firewall',
      description: '',
      groupId: 'g1',
      affectedAttackTags: ['network'],
    };
    const attack = createAttack({
      name: 'social engineering',
      sourceId: 'a',
      targetId: 'b',
      tags: [],
    });
    expect(isAttackBlockedByControl(attack, goalA, goalB, [control], groupMap)).toBe(false);
  });
});

describe('isAttackBlocked (combined)', () => {
  const group = { id: 'g1', name: 'Host', description: '', parentId: null, tags: ['local'] };
  const group2 = { id: 'g2', name: 'Host2', description: '', parentId: null, tags: ['local'] };
  const groupMap = buildGroupMap([group, group2]);

  const goalA = { id: 'a', name: 'A', description: '', groupId: 'g1', position: null };
  const goalB = { id: 'b', name: 'B', description: '', groupId: 'g2', position: null };

  test('reports boundary reason', () => {
    const attack = createAttack({
      name: 'local',
      sourceId: 'a',
      targetId: 'b',
      tags: ['local'],
    });
    const result = isAttackBlocked(attack, goalA, goalB, [], groupMap);
    expect(result.blocked).toBe(true);
    expect(result.reason).toBe('boundary');
  });

  test('reports control reason when not boundary-blocked', () => {
    // Both goals in same group so boundary doesn't trigger
    const sameGroup = { id: 'sg', name: 'SG', description: '', parentId: null, tags: ['network'] };
    const sgMap = buildGroupMap([sameGroup]);
    const gA = { id: 'a', name: 'A', description: '', groupId: 'sg', position: null };
    const gB = { id: 'b', name: 'B', description: '', groupId: 'sg', position: null };
    const attack = createAttack({
      name: 'net scan',
      sourceId: 'a',
      targetId: 'b',
      tags: ['network'],
    });
    const control = {
      id: 'c1',
      name: 'FW',
      description: '',
      groupId: 'sg',
      affectedAttackTags: ['network'],
    };
    const result = isAttackBlocked(attack, gA, gB, [control], sgMap);
    expect(result.blocked).toBe(true);
    expect(result.reason).toBe('control');
  });

  test('reports not blocked', () => {
    const attack = createAttack({
      name: 'generic',
      sourceId: 'a',
      targetId: 'b',
      tags: [],
    });
    const result = isAttackBlocked(attack, goalA, goalB, [], groupMap);
    expect(result.blocked).toBe(false);
    expect(result.reason).toBeNull();
  });
});

describe('getAncestorGroups', () => {
  test('returns ancestors from child to root', () => {
    const root = { id: 'root', name: 'Root', description: '', parentId: null, tags: [] };
    const mid = { id: 'mid', name: 'Mid', description: '', parentId: 'root', tags: [] };
    const leaf = { id: 'leaf', name: 'Leaf', description: '', parentId: 'mid', tags: [] };
    const groupMap = buildGroupMap([root, mid, leaf]);
    expect(getAncestorGroups('leaf', groupMap)).toEqual(['mid', 'root']);
  });

  test('returns empty for top-level group', () => {
    const root = { id: 'root', name: 'Root', description: '', parentId: null, tags: [] };
    const groupMap = buildGroupMap([root]);
    expect(getAncestorGroups('root', groupMap)).toEqual([]);
  });
});

describe('validateGroupNesting', () => {
  test('accepts valid tree', () => {
    const groups = [
      { id: 'a', name: 'A', description: '', parentId: null, tags: [] },
      { id: 'b', name: 'B', description: '', parentId: 'a', tags: [] },
      { id: 'c', name: 'C', description: '', parentId: 'b', tags: [] },
    ];
    expect(validateGroupNesting(groups)).toBe(true);
  });

  test('rejects cycle', () => {
    const groups = [
      { id: 'a', name: 'A', description: '', parentId: 'b', tags: [] },
      { id: 'b', name: 'B', description: '', parentId: 'a', tags: [] },
    ];
    expect(validateGroupNesting(groups)).toBe(false);
  });
});
