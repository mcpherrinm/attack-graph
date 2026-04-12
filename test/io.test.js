import { describe, test, expect, beforeEach } from 'bun:test';
import 'fake-indexeddb/auto';
import { openGraphDB, getAllGoals, getAllAttacks, getAllGroups, getAllControls, putGoal, putGroup } from '../src/db.js';
import { exportGraph, importGraph, validateImportData } from '../src/io.js';

/** @type {import('idb').IDBPDatabase} */
let db;

beforeEach(async () => {
  indexedDB = new IDBFactory();
  db = await openGraphDB();
});

describe('exportGraph', () => {
  test('exports empty graph', async () => {
    const json = await exportGraph(db);
    const data = JSON.parse(json);
    expect(data.version).toBe(1);
    expect(data.exportedAt).toBeTruthy();
    expect(data.goals).toEqual([]);
    expect(data.attacks).toEqual([]);
    expect(data.groups).toEqual([]);
    expect(data.controls).toEqual([]);
  });

  test('exports populated graph', async () => {
    await putGroup(db, { id: 'g1', name: 'Net', description: '', parentId: null, tags: [] });
    await putGoal(db, { id: 'goal1', name: 'Root', description: '', groupId: 'g1', position: null });

    const json = await exportGraph(db);
    const data = JSON.parse(json);
    expect(data.goals).toHaveLength(1);
    expect(data.groups).toHaveLength(1);
  });
});

describe('validateImportData', () => {
  test('rejects non-object', () => {
    const result = validateImportData('not an object');
    expect(result.valid).toBe(false);
  });

  test('rejects wrong version', () => {
    const result = validateImportData({
      version: 99,
      goals: [],
      attacks: [],
      groups: [],
      controls: [],
    });
    expect(result.valid).toBe(false);
  });

  test('rejects missing arrays', () => {
    const result = validateImportData({ version: 1 });
    expect(result.valid).toBe(false);
  });

  test('accepts valid empty data', () => {
    const result = validateImportData({
      version: 1,
      goals: [],
      attacks: [],
      groups: [],
      controls: [],
    });
    expect(result.valid).toBe(true);
  });

  test('rejects goal with bad groupId reference', () => {
    const result = validateImportData({
      version: 1,
      goals: [{ id: 'g1', name: 'X', description: '', groupId: 'nonexistent', position: null }],
      attacks: [],
      groups: [],
      controls: [],
    });
    expect(result.valid).toBe(false);
  });

  test('rejects attack with bad sourceId', () => {
    const result = validateImportData({
      version: 1,
      goals: [{ id: 'g1', name: 'X', description: '', groupId: null, position: null }],
      attacks: [{ id: 'a1', name: 'Y', description: '', sourceId: 'nonexistent', targetId: 'g1', likelihood: 0.5, cost: 1, tags: [] }],
      groups: [],
      controls: [],
    });
    expect(result.valid).toBe(false);
  });

  test('rejects circular group nesting', () => {
    const result = validateImportData({
      version: 1,
      goals: [],
      attacks: [],
      groups: [
        { id: 'a', name: 'A', description: '', parentId: 'b', tags: [] },
        { id: 'b', name: 'B', description: '', parentId: 'a', tags: [] },
      ],
      controls: [],
    });
    expect(result.valid).toBe(false);
  });

  test('rejects control with bad groupId', () => {
    const result = validateImportData({
      version: 1,
      goals: [],
      attacks: [],
      groups: [],
      controls: [{ id: 'c1', name: 'FW', description: '', groupId: 'nonexistent', affectedAttackTags: [] }],
    });
    expect(result.valid).toBe(false);
  });

  test('accepts valid populated data', () => {
    const result = validateImportData({
      version: 1,
      goals: [
        { id: 'g1', name: 'A', description: '', groupId: 'grp1', position: null },
        { id: 'g2', name: 'B', description: '', groupId: 'grp1', position: null },
      ],
      attacks: [
        { id: 'a1', name: 'SQLi', description: '', sourceId: 'g1', targetId: 'g2', likelihood: 0.5, cost: 10, tags: ['network'] },
      ],
      groups: [
        { id: 'grp1', name: 'VPC', description: '', parentId: null, tags: ['network'] },
      ],
      controls: [
        { id: 'c1', name: 'FW', description: '', groupId: 'grp1', affectedAttackTags: ['network'] },
      ],
    });
    expect(result.valid).toBe(true);
  });
});

describe('importGraph', () => {
  test('round-trip export then import', async () => {
    // Populate
    await putGroup(db, { id: 'grp1', name: 'Net', description: '', parentId: null, tags: [] });
    await putGoal(db, { id: 'g1', name: 'Root', description: '', groupId: 'grp1', position: null });

    // Export
    const json = await exportGraph(db);

    // Clear and reimport into fresh DB
    indexedDB = new IDBFactory();
    const db2 = await openGraphDB();
    const result = await importGraph(json, db2);

    expect(result.success).toBe(true);
    expect(await getAllGoals(db2)).toHaveLength(1);
    expect(await getAllGroups(db2)).toHaveLength(1);
  });

  test('rejects invalid JSON', async () => {
    const result = await importGraph('not json{{{', db);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors).toContain('Invalid JSON');
    }
  });

  test('rejects invalid data', async () => {
    const result = await importGraph('{"version": 99}', db);
    expect(result.success).toBe(false);
  });
});
