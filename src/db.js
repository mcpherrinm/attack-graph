/** @typedef {import('./model.js').Goal} Goal */
/** @typedef {import('./model.js').Attack} Attack */
/** @typedef {import('./model.js').Group} Group */
/** @typedef {import('./model.js').Control} Control */

import { openDB } from 'idb';

const DB_NAME = 'attack-graph-db';
const DB_VERSION = 1;

/**
 * @typedef {import('idb').IDBPDatabase} IDBPDatabase
 */

/**
 * Open the attack graph database, creating/upgrading stores as needed.
 * Uses the global indexedDB — in tests, set globalThis.indexedDB to a fake.
 * @returns {Promise<import('idb').IDBPDatabase>}
 */
export async function openGraphDB() {
  /** @type {import('idb').OpenDBCallbacks<unknown>} */
  const callbacks = {
    upgrade(db) {
      if (!db.objectStoreNames.contains('goals')) {
        const goals = db.createObjectStore('goals', { keyPath: 'id' });
        goals.createIndex('groupId', 'groupId');
      }
      if (!db.objectStoreNames.contains('attacks')) {
        const attacks = db.createObjectStore('attacks', { keyPath: 'id' });
        attacks.createIndex('sourceId', 'sourceId');
        attacks.createIndex('targetId', 'targetId');
      }
      if (!db.objectStoreNames.contains('groups')) {
        const groups = db.createObjectStore('groups', { keyPath: 'id' });
        groups.createIndex('parentId', 'parentId');
      }
      if (!db.objectStoreNames.contains('controls')) {
        const controls = db.createObjectStore('controls', { keyPath: 'id' });
        controls.createIndex('groupId', 'groupId');
      }
      if (!db.objectStoreNames.contains('metadata')) {
        db.createObjectStore('metadata', { keyPath: 'key' });
      }
    },
  };

  return openDB(DB_NAME, DB_VERSION, callbacks);
}

/**
 * Generic: get all records from a store.
 * @template T
 * @param {import('idb').IDBPDatabase} db
 * @param {string} storeName
 * @returns {Promise<T[]>}
 */
async function getAll(db, storeName) {
  return /** @type {T[]} */ (await db.getAll(storeName));
}

/**
 * Generic: get a record by ID.
 * @template T
 * @param {import('idb').IDBPDatabase} db
 * @param {string} storeName
 * @param {string} id
 * @returns {Promise<T | undefined>}
 */
async function get(db, storeName, id) {
  return /** @type {T | undefined} */ (await db.get(storeName, id));
}

/**
 * Generic: put (insert or update) a record.
 * @template T
 * @param {import('idb').IDBPDatabase} db
 * @param {string} storeName
 * @param {T} record
 * @returns {Promise<void>}
 */
async function put(db, storeName, record) {
  await db.put(storeName, record);
}

/**
 * Generic: delete a record by ID.
 * @param {import('idb').IDBPDatabase} db
 * @param {string} storeName
 * @param {string} id
 * @returns {Promise<void>}
 */
async function del(db, storeName, id) {
  await db.delete(storeName, id);
}

// --- Goals ---

/** @param {import('idb').IDBPDatabase} db @returns {Promise<Goal[]>} */
export async function getAllGoals(db) {
  return getAll(db, 'goals');
}

/** @param {import('idb').IDBPDatabase} db @param {string} id @returns {Promise<Goal | undefined>} */
export async function getGoal(db, id) {
  return get(db, 'goals', id);
}

/** @param {import('idb').IDBPDatabase} db @param {Goal} goal @returns {Promise<void>} */
export async function putGoal(db, goal) {
  return put(db, 'goals', goal);
}

/** @param {import('idb').IDBPDatabase} db @param {string} id @returns {Promise<void>} */
export async function deleteGoal(db, id) {
  return del(db, 'goals', id);
}

// --- Attacks ---

/** @param {import('idb').IDBPDatabase} db @returns {Promise<Attack[]>} */
export async function getAllAttacks(db) {
  return getAll(db, 'attacks');
}

/** @param {import('idb').IDBPDatabase} db @param {string} id @returns {Promise<Attack | undefined>} */
export async function getAttack(db, id) {
  return get(db, 'attacks', id);
}

/** @param {import('idb').IDBPDatabase} db @param {Attack} attack @returns {Promise<void>} */
export async function putAttack(db, attack) {
  return put(db, 'attacks', attack);
}

/** @param {import('idb').IDBPDatabase} db @param {string} id @returns {Promise<void>} */
export async function deleteAttack(db, id) {
  return del(db, 'attacks', id);
}

// --- Groups ---

/** @param {import('idb').IDBPDatabase} db @returns {Promise<Group[]>} */
export async function getAllGroups(db) {
  return getAll(db, 'groups');
}

/** @param {import('idb').IDBPDatabase} db @param {string} id @returns {Promise<Group | undefined>} */
export async function getGroup(db, id) {
  return get(db, 'groups', id);
}

/** @param {import('idb').IDBPDatabase} db @param {Group} group @returns {Promise<void>} */
export async function putGroup(db, group) {
  return put(db, 'groups', group);
}

/** @param {import('idb').IDBPDatabase} db @param {string} id @returns {Promise<void>} */
export async function deleteGroup(db, id) {
  return del(db, 'groups', id);
}

// --- Controls ---

/** @param {import('idb').IDBPDatabase} db @returns {Promise<Control[]>} */
export async function getAllControls(db) {
  return getAll(db, 'controls');
}

/** @param {import('idb').IDBPDatabase} db @param {string} id @returns {Promise<Control | undefined>} */
export async function getControl(db, id) {
  return get(db, 'controls', id);
}

/** @param {import('idb').IDBPDatabase} db @param {Control} control @returns {Promise<void>} */
export async function putControl(db, control) {
  return put(db, 'controls', control);
}

/** @param {import('idb').IDBPDatabase} db @param {string} id @returns {Promise<void>} */
export async function deleteControl(db, id) {
  return del(db, 'controls', id);
}

// --- Metadata ---

/**
 * @param {import('idb').IDBPDatabase} db
 * @param {string} key
 * @returns {Promise<unknown>}
 */
export async function getMetadata(db, key) {
  const record = await db.get('metadata', key);
  return record ? /** @type {{ key: string, value: unknown }} */ (record).value : undefined;
}

/**
 * @param {import('idb').IDBPDatabase} db
 * @param {string} key
 * @param {unknown} value
 * @returns {Promise<void>}
 */
export async function setMetadata(db, key, value) {
  await db.put('metadata', { key, value });
}

// --- Bulk operations ---

/**
 * Clear all entity stores (for import replacement).
 * @param {import('idb').IDBPDatabase} db
 * @returns {Promise<void>}
 */
export async function clearAll(db) {
  const tx = db.transaction(
    ['goals', 'attacks', 'groups', 'controls'],
    'readwrite',
  );
  await Promise.all([
    tx.objectStore('goals').clear(),
    tx.objectStore('attacks').clear(),
    tx.objectStore('groups').clear(),
    tx.objectStore('controls').clear(),
    tx.done,
  ]);
}

/**
 * Import all entities in a single transaction.
 * @param {import('idb').IDBPDatabase} db
 * @param {Object} data
 * @param {Goal[]} data.goals
 * @param {Attack[]} data.attacks
 * @param {Group[]} data.groups
 * @param {Control[]} data.controls
 * @returns {Promise<void>}
 */
export async function importAll(db, { goals, attacks, groups, controls }) {
  const tx = db.transaction(
    ['goals', 'attacks', 'groups', 'controls'],
    'readwrite',
  );

  // Clear existing
  await Promise.all([
    tx.objectStore('goals').clear(),
    tx.objectStore('attacks').clear(),
    tx.objectStore('groups').clear(),
    tx.objectStore('controls').clear(),
  ]);

  // Insert new
  const goalStore = tx.objectStore('goals');
  const attackStore = tx.objectStore('attacks');
  const groupStore = tx.objectStore('groups');
  const controlStore = tx.objectStore('controls');

  await Promise.all([
    ...goals.map((g) => goalStore.put(g)),
    ...attacks.map((a) => attackStore.put(a)),
    ...groups.map((g) => groupStore.put(g)),
    ...controls.map((c) => controlStore.put(c)),
    tx.done,
  ]);
}
