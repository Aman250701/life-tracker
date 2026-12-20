import type {
  LifeEraRecord,
  LifeMilestoneRecord,
} from '@life-tracker/contracts';

/**
 * Ciphertext-only IndexedDB cache scoped by userId.
 * Zero decrypted plaintext is ever persisted to disk or browser storage.
 */
const DB_NAME = 'life-tracker-encrypted-cache';
const DB_VERSION = 1;
const STORE_RECORDS = 'records';
const STORE_META = 'meta';

interface CachedRow<T> {
  pk: string; // `${userId}:${entity}:${id}`
  userId: string;
  entity: 'life_eras' | 'life_milestones';
  record: T;
}

interface MetaRow {
  key: string;
  value: string;
}

function hasIndexedDb(): boolean {
  return typeof globalThis.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const store = db.createObjectStore(STORE_RECORDS, { keyPath: 'pk' });
        store.createIndex('by_user_entity', ['userId', 'entity'], {
          unique: false,
        });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

export async function loadCachedSnapshot(userId: string): Promise<{
  cursor: string;
  eras: LifeEraRecord[];
  milestones: LifeMilestoneRecord[];
}> {
  if (!hasIndexedDb()) {
    return { cursor: '0', eras: [], milestones: [] };
  }
  try {
    const db = await openDb();
    try {
      const tx = db.transaction([STORE_META, STORE_RECORDS], 'readonly');
      const metaStore = tx.objectStore(STORE_META);
      const recordStore = tx.objectStore(STORE_RECORDS);
      const index = recordStore.index('by_user_entity');

      const cursorPromise = new Promise<string>((resolve) => {
        const req = metaStore.get(`cursor:${userId}`);
        req.onsuccess = () => {
          const row = req.result as MetaRow | undefined;
          resolve(row?.value ?? '0');
        };
        req.onerror = () => resolve('0');
      });

      const erasPromise = new Promise<LifeEraRecord[]>((resolve) => {
        const req = index.getAll([userId, 'life_eras']);
        req.onsuccess = () => {
          const rows = (req.result as CachedRow<LifeEraRecord>[]) ?? [];
          resolve(rows.map((r) => r.record));
        };
        req.onerror = () => resolve([]);
      });

      const milestonesPromise = new Promise<LifeMilestoneRecord[]>((resolve) => {
        const req = index.getAll([userId, 'life_milestones']);
        req.onsuccess = () => {
          const rows = (req.result as CachedRow<LifeMilestoneRecord>[]) ?? [];
          resolve(rows.map((r) => r.record));
        };
        req.onerror = () => resolve([]);
      });

      const [cursor, eras, milestones] = await Promise.all([
        cursorPromise,
        erasPromise,
        milestonesPromise,
      ]);
      return { cursor, eras, milestones };
    } finally {
      db.close();
    }
  } catch {
    return { cursor: '0', eras: [], milestones: [] };
  }
}

export async function saveCachedDelta(
  userId: string,
  cursor: string,
  eras: LifeEraRecord[],
  milestones: LifeMilestoneRecord[],
): Promise<void> {
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_META, STORE_RECORDS], 'readwrite');
        const recordStore = tx.objectStore(STORE_RECORDS);
        const metaStore = tx.objectStore(STORE_META);

        for (const era of eras) {
          recordStore.put({
            pk: `${userId}:life_eras:${era.id}`,
            userId,
            entity: 'life_eras',
            record: era,
          } satisfies CachedRow<LifeEraRecord>);
        }
        for (const milestone of milestones) {
          recordStore.put({
            pk: `${userId}:life_milestones:${milestone.id}`,
            userId,
            entity: 'life_milestones',
            record: milestone,
          } satisfies CachedRow<LifeMilestoneRecord>);
        }

        metaStore.put({ key: `cursor:${userId}`, value: cursor } satisfies MetaRow);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Cache write failed'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Non-fatal: app operates normally without cache.
  }
}
