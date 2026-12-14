import { DB_NAME, DB_VERSION, APP_VERSION } from './constants.js';

const STORES = ['funds', 'categories', 'transactions', 'budgets', 'settings', 'snapshots'];

let dbPromise = null;

export function openDatabase(dbName = DB_NAME) {
  if (dbPromise && dbName === DB_NAME) return dbPromise;

  const p = new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      // Non-destructive creation: never deletes existing user stores on upgrade
      if (!db.objectStoreNames.contains('funds')) {
        db.createObjectStore('funds', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('categories')) {
        const catStore = db.createObjectStore('categories', { keyPath: 'id' });
        catStore.createIndex('type', 'type', { unique: false });
      }
      if (!db.objectStoreNames.contains('transactions')) {
        const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
        txStore.createIndex('date', 'date', { unique: false });
        txStore.createIndex('type', 'type', { unique: false });
        txStore.createIndex('fundId', 'fundId', { unique: false });
      }
      if (!db.objectStoreNames.contains('budgets')) {
        const bStore = db.createObjectStore('budgets', { keyPath: 'id' });
        bStore.createIndex('month', 'month', { unique: false });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('snapshots')) {
        db.createObjectStore('snapshots', { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Không thể mở cơ sở dữ liệu cục bộ.'));
  });

  if (dbName === DB_NAME) dbPromise = p;
  return p;
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txComplete(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Giao dịch cơ sở dữ liệu bị hủy.'));
  });
}

export async function getAll(storeName) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  return reqToPromise(tx.objectStore(storeName).getAll());
}

export async function getOne(storeName, key) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  return reqToPromise(tx.objectStore(storeName).get(key));
}

export async function putOne(storeName, record) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(record);
  await txComplete(tx);
  return record;
}

export async function putMany(storeName, records) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  for (const r of records) {
    store.put(r);
  }
  await txComplete(tx);
}

export async function deleteOne(storeName, key) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(key);
  await txComplete(tx);
}

export async function getSetting(key, fallback = null) {
  const rec = await getOne('settings', key);
  return rec ? rec.value : fallback;
}

export async function setSetting(key, value) {
  return putOne('settings', { key, value, updatedAt: new Date().toISOString() });
}

export async function exportFullData() {
  const [funds, categories, transactions, budgets, settings] = await Promise.all([
    getAll('funds'),
    getAll('categories'),
    getAll('transactions'),
    getAll('budgets'),
    getAll('settings')
  ]);
  // Do not export sensitive local-only lock salt/hash unless user explicitly wants; keep theme/prefs
  const safeSettings = settings.filter((s) => s.key !== 'pinLock');
  return {
    app: 'SoTaiChinh-QLCT',
    appVersion: APP_VERSION,
    schemaVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      funds,
      categories,
      transactions,
      budgets,
      settings: safeSettings
    }
  };
}

/**
 * Create an automatic internal recovery snapshot before destructive operations
 * (like replacing data on restore/import or app update).
 */
export async function createSafetySnapshot(reason = 'auto') {
  const payload = await exportFullData();
  const snapshot = {
    id: `snap_${Date.now()}`,
    reason,
    createdAt: new Date().toISOString(),
    summary: {
      funds: payload.data.funds.length,
      transactions: payload.data.transactions.length,
      budgets: payload.data.budgets.length
    },
    payload
  };
  await putOne('snapshots', snapshot);

  // Keep only latest 5 safety snapshots
  const all = await getAll('snapshots');
  if (all.length > 5) {
    all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    for (const old of all.slice(5)) {
      await deleteOne('snapshots', old.id);
    }
  }
  return snapshot;
}

/**
 * Atomically replace all core financial tables inside one IndexedDB transaction.
 */
export async function replaceAllData({ funds, categories, transactions, budgets }) {
  const db = await openDatabase();
  const tx = db.transaction(['funds', 'categories', 'transactions', 'budgets'], 'readwrite');
  for (const name of ['funds', 'categories', 'transactions', 'budgets']) {
    tx.objectStore(name).clear();
  }
  for (const item of funds || []) tx.objectStore('funds').put(item);
  for (const item of categories || []) tx.objectStore('categories').put(item);
  for (const item of transactions || []) tx.objectStore('transactions').put(item);
  for (const item of budgets || []) tx.objectStore('budgets').put(item);
  await txComplete(tx);
}

/**
 * Request persistent storage from browser so OS does not evict IndexedDB data.
 */
export async function requestPersistentStorage() {
  if (navigator.storage && navigator.storage.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}
