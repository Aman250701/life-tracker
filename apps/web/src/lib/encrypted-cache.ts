import type {
  JournalEntryRecord,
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

type CachedEntity = 'life_eras' | 'life_milestones' | 'journal_entries';

interface CachedRow<T> {
  pk: string; // `${userId}:${entity}:${id}`
  userId: string;
  entity: CachedEntity;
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
  journalEntries: JournalEntryRecord[];
}> {
  if (!hasIndexedDb()) {
    return { cursor: '0', eras: [], milestones: [], journalEntries: [] };
  }
  try {
    const db = await openDb();
    try {
      const tx = db.transaction([STORE_META, STORE_RECORDS], 'readonly');
      const metaStore = tx.objectStore(STORE_META);
      const recordStore = tx.objectStore(STORE_RECORDS);
      const index = recordStore.index('by_user_entity');

      const readAll = <T>(entity: CachedEntity) =>
        new Promise<T[]>((resolve) => {
          const req = index.getAll([userId, entity]);
          req.onsuccess = () => {
            const rows = (req.result as CachedRow<T>[]) ?? [];
            resolve(rows.map((r) => r.record));
          };
          req.onerror = () => resolve([]);
        });

      const cursorPromise = new Promise<string>((resolve) => {
        const req = metaStore.get(`cursor:${userId}`);
        req.onsuccess = () => {
          const row = req.result as MetaRow | undefined;
          resolve(row?.value ?? '0');
        };
        req.onerror = () => resolve('0');
      });

      const [cursor, eras, milestones, journalEntries] = await Promise.all([
        cursorPromise,
        readAll<LifeEraRecord>('life_eras'),
        readAll<LifeMilestoneRecord>('life_milestones'),
        readAll<JournalEntryRecord>('journal_entries'),
      ]);
      return { cursor, eras, milestones, journalEntries };
    } finally {
      db.close();
    }
  } catch {
    return { cursor: '0', eras: [], milestones: [], journalEntries: [] };
  }
}

export async function saveCachedDelta(
  userId: string,
  cursor: string,
  eras: LifeEraRecord[],
  milestones: LifeMilestoneRecord[],
  journalEntries: JournalEntryRecord[] = [],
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
        for (const entry of journalEntries) {
          recordStore.put({
            pk: `${userId}:journal_entries:${entry.id}`,
            userId,
            entity: 'journal_entries',
            record: entry,
          } satisfies CachedRow<JournalEntryRecord>);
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
