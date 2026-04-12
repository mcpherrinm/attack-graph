import { describe, test, expect, beforeEach } from 'bun:test';
import 'fake-indexeddb/auto';
import {
  openGraphDB,
  getAllGoals,
  getGoal,
  putGoal,
  deleteGoal,
  getAllAttacks,
  putAttack,
  deleteAttack,
  getAllGroups,
  putGroup,
  deleteGroup,
  getAllControls,
  putControl,
  deleteControl,
  getMetadata,
  setMetadata,
  clearAll,
  importAll,
} from '../src/db.js';

/** @type {import('idb').IDBPDatabase} */
let db;

beforeEach(async () => {
  // Delete existing DB before each test to get a fresh state
  indexedDB = new IDBFactory();
  db = await openGraphDB();
});

describe('goals CRUD', () => {
  /** @type {import('../src/model.js').Goal} */
  const goal = {
    id: 'g1',
    name: 'Root access',
    description: 'Get root',
    groupId: null,
    position: null,
  };

  test('put and get', async () => {
    await putGoal(db, goal);
    const result = await getGoal(db, 'g1');
    expect(result).toEqual(goal);
  });

  test('getAll', async () => {
    await putGoal(db, goal);
    await putGoal(db, { ...goal, id: 'g2', name: 'User access' });
    const all = await getAllGoals(db);
    expect(all).toHaveLength(2);
  });

  test('delete', async () => {
    await putGoal(db, goal);
    await deleteGoal(db, 'g1');
    const result = await getGoal(db, 'g1');
    expect(result).toBeUndefined();
  });

  test('update via put', async () => {
    await putGoal(db, goal);
    await putGoal(db, { ...goal, name: 'Updated' });
    const result = await getGoal(db, 'g1');
    expect(result?.name).toBe('Updated');
  });
});

describe('attacks CRUD', () => {
  /** @type {import('../src/model.js').Attack} */
  const attack = {
    id: 'a1',
    name: 'SQLi',
    description: '',
    sourceId: 's1',
    targetId: 't1',
    likelihood: 0.5,
    cost: 10,
    tags: ['network'],
  };

  test('put and get', async () => {
    await putAttack(db, attack);
    const all = await getAllAttacks(db);
    expect(all).toHaveLength(1);
    expect(all[0]).toEqual(attack);
  });

  test('delete', async () => {
    await putAttack(db, attack);
    await deleteAttack(db, 'a1');
    const all = await getAllAttacks(db);
    expect(all).toHaveLength(0);
  });
});

describe('groups CRUD', () => {
  /** @type {import('../src/model.js').Group} */
  const group = {
    id: 'grp1',
    name: 'DMZ',
    description: '',
    parentId: null,
    tags: ['network'],
  };

  test('put and get', async () => {
    await putGroup(db, group);
    const all = await getAllGroups(db);
    expect(all).toHaveLength(1);
    expect(all[0]).toEqual(group);
  });

  test('delete', async () => {
    await putGroup(db, group);
    await deleteGroup(db, 'grp1');
    const all = await getAllGroups(db);
    expect(all).toHaveLength(0);
  });
});

describe('controls CRUD', () => {
  /** @type {import('../src/model.js').Control} */
  const control = {
    id: 'ctrl1',
    name: 'Firewall',
    description: '',
    groupId: 'grp1',
    affectedAttackTags: ['network'],
  };

  test('put and get', async () => {
    await putControl(db, control);
    const all = await getAllControls(db);
    expect(all).toHaveLength(1);
    expect(all[0]).toEqual(control);
  });

  test('delete', async () => {
    await putControl(db, control);
    await deleteControl(db, 'ctrl1');
    const all = await getAllControls(db);
    expect(all).toHaveLength(0);
  });
});

describe('metadata', () => {
  test('set and get', async () => {
    await setMetadata(db, 'layoutMode', 'auto');
    const val = await getMetadata(db, 'layoutMode');
    expect(val).toBe('auto');
  });

  test('returns undefined for missing key', async () => {
    const val = await getMetadata(db, 'nonexistent');
    expect(val).toBeUndefined();
  });
});

describe('clearAll', () => {
  test('clears all entity stores', async () => {
    await putGoal(db, { id: 'g1', name: 'X', description: '', groupId: null, position: null });
    await putAttack(db, { id: 'a1', name: 'X', description: '', sourceId: 's', targetId: 't', likelihood: 0.5, cost: 1, tags: [] });
    await putGroup(db, { id: 'grp1', name: 'X', description: '', parentId: null, tags: [] });
    await putControl(db, { id: 'c1', name: 'X', description: '', groupId: 'grp1', affectedAttackTags: [] });

    await clearAll(db);

    expect(await getAllGoals(db)).toHaveLength(0);
    expect(await getAllAttacks(db)).toHaveLength(0);
    expect(await getAllGroups(db)).toHaveLength(0);
    expect(await getAllControls(db)).toHaveLength(0);
  });
});

describe('importAll', () => {
  test('replaces all data', async () => {
    // Seed existing data
    await putGoal(db, { id: 'old', name: 'Old', description: '', groupId: null, position: null });

    // Import new data
    await importAll(db, {
      goals: [
        { id: 'new1', name: 'New1', description: '', groupId: null, position: null },
        { id: 'new2', name: 'New2', description: '', groupId: null, position: null },
      ],
      attacks: [],
      groups: [],
      controls: [],
    });

    const goals = await getAllGoals(db);
    expect(goals).toHaveLength(2);
    expect(goals.map((g) => g.id).sort()).toEqual(['new1', 'new2']);
  });
});
