import type { SyncableEntity } from '@life-tracker/contracts';

/**
 * Ciphertext-only IndexedDB cache scoped by userId.
 * Generic across all SyncableEntity tables — zero plaintext ever touches disk.
 */
const DB_NAME = 'life-tracker-encrypted-cache';
const DB_VERSION = 1;
const STORE_RECORDS = 'records';
const STORE_META = 'meta';

interface CachedRow {
  pk: string; // `${userId}:${entity}:${id}`
  userId: string;
  entity: SyncableEntity;
  record: { id: string };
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

export async function loadCachedEntities(
  userId: string,
  entities: readonly SyncableEntity[],
): Promise<{ cursor: string; records: Record<string, unknown[]> }> {
  const empty: Record<string, unknown[]> = {};
  for (const e of entities) empty[e] = [];
  if (!hasIndexedDb()) return { cursor: '0', records: empty };

  try {
    const db = await openDb();
    try {
      const tx = db.transaction([STORE_META, STORE_RECORDS], 'readonly');
      const metaStore = tx.objectStore(STORE_META);
      const index = tx.objectStore(STORE_RECORDS).index('by_user_entity');

      const cursorPromise = new Promise<string>((resolve) => {
        const req = metaStore.get(`cursor:${userId}`);
        req.onsuccess = () => resolve((req.result as MetaRow | undefined)?.value ?? '0');
        req.onerror = () => resolve('0');
      });

      const entries = await Promise.all(
        entities.map(
          (entity) =>
            new Promise<[string, unknown[]]>((resolve) => {
              const req = index.getAll([userId, entity]);
              req.onsuccess = () => {
                const rows = (req.result as CachedRow[]) ?? [];
                resolve([entity, rows.map((r) => r.record)]);
              };
              req.onerror = () => resolve([entity, []]);
            }),
        ),
      );

      const records: Record<string, unknown[]> = {};
      for (const [k, v] of entries) records[k] = v;
      return { cursor: await cursorPromise, records };
    } finally {
      db.close();
    }
  } catch {
    return { cursor: '0', records: empty };
  }
}

export async function saveCachedEntities(
  userId: string,
  cursor: string,
  changes: Partial<Record<SyncableEntity, Array<{ id: string }>>>,
): Promise<void> {
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_META, STORE_RECORDS], 'readwrite');
        const recordStore = tx.objectStore(STORE_RECORDS);
        const metaStore = tx.objectStore(STORE_META);

        for (const [entity, rows] of Object.entries(changes)) {
          if (!rows) continue;
          for (const row of rows) {
            recordStore.put({
              pk: `${userId}:${entity}:${row.id}`,
              userId,
              entity: entity as SyncableEntity,
              record: row,
            } satisfies CachedRow);
          }
        }
        metaStore.put({ key: `cursor:${userId}`, value: cursor } satisfies MetaRow);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Cache write failed'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Non-fatal
  }
}
