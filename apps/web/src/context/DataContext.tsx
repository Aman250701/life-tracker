import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  journalEntryPayloadSchema,
  lifeEraPayloadSchema,
  lifeMilestonePayloadSchema,
  type DatePrecision,
  type JournalEntryPayload,
  type JournalEntryRecord,
  type JournalPeriodType,
  type LifeEraPayload,
  type LifeEraRecord,
  type LifeMilestonePayload,
  type LifeMilestoneRecord,
} from '@life-tracker/contracts';
import { decryptJson, encryptJson, type AadContext } from '@life-tracker/crypto';
import {
  apiCreateEra,
  apiCreateMilestone,
  apiDeleteEra,
  apiDeleteJournalEntry,
  apiDeleteMilestone,
  apiDeltaSync,
  apiUpdateEra,
  apiUpdateMilestone,
  apiUpsertWeeklyJournal,
} from '../lib/api';
import { loadCachedSnapshot, saveCachedDelta } from '../lib/encrypted-cache';
import { useAuth } from './AuthContext';
import { useVault } from './VaultContext';

export interface DecryptedLifeEra {
  id: string;
  startYear: number;
  endYear: number | null;
  datePrecision: DatePrecision;
  sortOrder: number;
  version: number;
  keyVersion: number;
  payload: LifeEraPayload;
}

export interface DecryptedLifeMilestone {
  id: string;
  periodKey: string;
  occurredYear: number;
  datePrecision: DatePrecision;
  version: number;
  keyVersion: number;
  payload: LifeMilestonePayload;
}

export interface DecryptedJournalEntry {
  id: string;
  periodType: JournalPeriodType;
  periodKey: string;
  occurredYear: number;
  datePrecision: DatePrecision;
  isBackfilled: boolean;
  version: number;
  keyVersion: number;
  payload: JournalEntryPayload;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline';

interface DataContextValue {
  eras: DecryptedLifeEra[];
  milestones: DecryptedLifeMilestone[];
  journalEntries: DecryptedJournalEntry[];
  syncState: SyncState;
  lastSyncedAt: Date | null;
  syncError: string | null;
  syncNow: () => Promise<void>;
  saveEra: (input: {
    id?: string;
    expectedVersion?: number;
    sortOrder: number;
    datePrecision: DatePrecision;
    payload: LifeEraPayload;
  }) => Promise<DecryptedLifeEra>;
  deleteEra: (era: DecryptedLifeEra) => Promise<void>;
  saveMilestone: (input: {
    id?: string;
    expectedVersion?: number;
    periodKey: string;
    occurredYear: number;
    datePrecision: DatePrecision;
    payload: LifeMilestonePayload;
  }) => Promise<DecryptedLifeMilestone>;
  deleteMilestone: (milestone: DecryptedLifeMilestone) => Promise<void>;
  saveWeeklyJournal: (input: {
    id?: string;
    periodKey: string;
    expectedVersion?: number;
    datePrecision: DatePrecision;
    isBackfilled: boolean;
    payload: JournalEntryPayload;
  }) => Promise<DecryptedJournalEntry>;
  deleteJournalEntry: (entry: DecryptedJournalEntry) => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

function recordAad(
  userId: string,
  tableName: string,
  recordId: string,
  keyVersion: number,
): AadContext {
  return {
    userId,
    tableName,
    recordId,
    fieldName: 'encrypted_payload',
    keyVersion,
  };
}

function extractYear(dateStr: string): number {
  return Number(dateStr.slice(0, 4));
}

async function decryptEraMap(
  key: CryptoKey,
  userId: string,
  records: LifeEraRecord[],
  target: Map<string, DecryptedLifeEra>,
): Promise<void> {
  for (const row of records) {
    if (row.deletedAt !== null) {
      target.delete(row.id);
      continue;
    }
    const raw = await decryptJson<unknown>(
      key,
      row.encryptedPayload,
      recordAad(userId, 'life_eras', row.id, row.keyVersion),
    );
    const payload = lifeEraPayloadSchema.parse(raw);
    target.set(row.id, {
      id: row.id,
      startYear: row.startYear,
      endYear: row.endYear,
      datePrecision: row.datePrecision,
      sortOrder: row.sortOrder,
      version: row.version,
      keyVersion: row.keyVersion,
      payload,
    });
  }
}

async function decryptMilestoneMap(
  key: CryptoKey,
  userId: string,
  records: LifeMilestoneRecord[],
  target: Map<string, DecryptedLifeMilestone>,
): Promise<void> {
  for (const row of records) {
    if (row.deletedAt !== null) {
      target.delete(row.id);
      continue;
    }
    const raw = await decryptJson<unknown>(
      key,
      row.encryptedPayload,
      recordAad(userId, 'life_milestones', row.id, row.keyVersion),
    );
    const payload = lifeMilestonePayloadSchema.parse(raw);
    target.set(row.id, {
      id: row.id,
      periodKey: row.periodKey,
      occurredYear: row.occurredYear,
      datePrecision: row.datePrecision,
      version: row.version,
      keyVersion: row.keyVersion,
      payload,
    });
  }
}

async function decryptJournalMap(
  key: CryptoKey,
  userId: string,
  records: JournalEntryRecord[],
  target: Map<string, DecryptedJournalEntry>,
): Promise<void> {
  for (const row of records) {
    if (row.deletedAt !== null) {
      target.delete(row.id);
      continue;
    }
    const raw = await decryptJson<unknown>(
      key,
      row.encryptedPayload,
      recordAad(userId, 'journal_entries', row.id, row.keyVersion),
    );
    const payload = journalEntryPayloadSchema.parse(raw);
    target.set(row.id, {
      id: row.id,
      periodType: row.periodType,
      periodKey: row.periodKey,
      occurredYear: row.occurredYear,
      datePrecision: row.datePrecision,
      isBackfilled: row.isBackfilled,
      version: row.version,
      keyVersion: row.keyVersion,
      payload,
    });
  }
}

function sortEras(map: Map<string, DecryptedLifeEra>): DecryptedLifeEra[] {
  return Array.from(map.values()).sort(
    (a, b) => a.sortOrder - b.sortOrder || a.startYear - b.startYear,
  );
}

function sortMilestones(
  map: Map<string, DecryptedLifeMilestone>,
): DecryptedLifeMilestone[] {
  return Array.from(map.values()).sort(
    (a, b) =>
      a.occurredYear - b.occurredYear || a.periodKey.localeCompare(b.periodKey),
  );
}

function sortJournal(
  map: Map<string, DecryptedJournalEntry>,
): DecryptedJournalEntry[] {
  return Array.from(map.values()).sort((a, b) =>
    b.periodKey.localeCompare(a.periodKey),
  );
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const { vmkKey, keyVersion } = useVault();

  const [eras, setEras] = useState<DecryptedLifeEra[]>([]);
  const [milestones, setMilestones] = useState<DecryptedLifeMilestone[]>([]);
  const [journalEntries, setJournalEntries] = useState<DecryptedJournalEntry[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const eraMapRef = useRef<Map<string, DecryptedLifeEra>>(new Map());
  const milestoneMapRef = useRef<Map<string, DecryptedLifeMilestone>>(new Map());
  const journalMapRef = useRef<Map<string, DecryptedJournalEntry>>(new Map());
  const cursorRef = useRef<string>('0');
  const syncingRef = useRef(false);

  const syncNow = useCallback(async () => {
    if (!me || !vmkKey || syncingRef.current) return;
    syncingRef.current = true;
    setSyncState('syncing');
    setSyncError(null);

    try {
      let cursor = cursorRef.current;
      let hasMore = true;
      let loops = 0;

      while (hasMore && loops < 20) {
        loops += 1;
        const page = await apiDeltaSync(cursor, 500);
        const eraBatch = page.changes.life_eras ?? [];
        const milestoneBatch = page.changes.life_milestones ?? [];
        const journalBatch = page.changes.journal_entries ?? [];

        if (eraBatch.length > 0) {
          await decryptEraMap(vmkKey, me.userId, eraBatch, eraMapRef.current);
        }
        if (milestoneBatch.length > 0) {
          await decryptMilestoneMap(
            vmkKey,
            me.userId,
            milestoneBatch,
            milestoneMapRef.current,
          );
        }
        if (journalBatch.length > 0) {
          await decryptJournalMap(
            vmkKey,
            me.userId,
            journalBatch,
            journalMapRef.current,
          );
        }

        cursor = page.nextCursor;
        cursorRef.current = cursor;
        hasMore = page.hasMore;

        await saveCachedDelta(
          me.userId,
          cursor,
          eraBatch,
          milestoneBatch,
          journalBatch,
        );
      }

      setEras(sortEras(eraMapRef.current));
      setMilestones(sortMilestones(milestoneMapRef.current));
      setJournalEntries(sortJournal(journalMapRef.current));
      setLastSyncedAt(new Date());
      setSyncState('synced');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
      setSyncState('offline');
    } finally {
      syncingRef.current = false;
    }
  }, [me, vmkKey]);

  useEffect(() => {
    if (!me || !vmkKey) {
      eraMapRef.current = new Map();
      milestoneMapRef.current = new Map();
      journalMapRef.current = new Map();
      cursorRef.current = '0';
      setEras([]);
      setMilestones([]);
      setJournalEntries([]);
      setSyncState('idle');
      setLastSyncedAt(null);
      setSyncError(null);
      return;
    }

    let cancelled = false;
    async function hydrateAndSync() {
      const snapshot = await loadCachedSnapshot(me!.userId);
      if (cancelled) return;

      const localEras = new Map<string, DecryptedLifeEra>();
      const localMilestones = new Map<string, DecryptedLifeMilestone>();
      const localJournal = new Map<string, DecryptedJournalEntry>();
      try {
        await decryptEraMap(vmkKey!, me!.userId, snapshot.eras, localEras);
        await decryptMilestoneMap(
          vmkKey!,
          me!.userId,
          snapshot.milestones,
          localMilestones,
        );
        await decryptJournalMap(
          vmkKey!,
          me!.userId,
          snapshot.journalEntries,
          localJournal,
        );
        if (!cancelled) {
          eraMapRef.current = localEras;
          milestoneMapRef.current = localMilestones;
          journalMapRef.current = localJournal;
          cursorRef.current = snapshot.cursor;
          setEras(sortEras(localEras));
          setMilestones(sortMilestones(localMilestones));
          setJournalEntries(sortJournal(localJournal));
        }
      } catch {
        cursorRef.current = '0';
      }

      if (!cancelled) {
        await syncNow();
      }
    }

    void hydrateAndSync();
    return () => {
      cancelled = true;
    };
  }, [me, vmkKey, syncNow]);

  const saveEra = useCallback(
    async (input: {
      id?: string;
      expectedVersion?: number;
      sortOrder: number;
      datePrecision: DatePrecision;
      payload: LifeEraPayload;
    }): Promise<DecryptedLifeEra> => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = lifeEraPayloadSchema.parse(input.payload);
      const id = input.id ?? crypto.randomUUID();
      const startYear = extractYear(payload.startDate);
      const endYear = payload.endDate ? extractYear(payload.endDate) : null;
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'life_eras', id, keyVersion),
      );

      const saved =
        input.id && input.expectedVersion
          ? await apiUpdateEra(id, {
              startYear,
              endYear,
              datePrecision: input.datePrecision,
              sortOrder: input.sortOrder,
              keyVersion,
              expectedVersion: input.expectedVersion,
              encryptedPayload,
            })
          : await apiCreateEra({
              id,
              startYear,
              endYear,
              datePrecision: input.datePrecision,
              sortOrder: input.sortOrder,
              keyVersion,
              encryptedPayload,
            });

      const next: DecryptedLifeEra = {
        id: saved.id,
        startYear: saved.startYear,
        endYear: saved.endYear,
        datePrecision: saved.datePrecision,
        sortOrder: saved.sortOrder,
        version: saved.version,
        keyVersion: saved.keyVersion,
        payload,
      };
      eraMapRef.current.set(next.id, next);
      setEras(sortEras(eraMapRef.current));
      await saveCachedDelta(me.userId, cursorRef.current, [saved], [], []);
      return next;
    },
    [me, vmkKey, keyVersion],
  );

  const deleteEra = useCallback(
    async (era: DecryptedLifeEra) => {
      if (!me) throw new Error('Not signed in');
      const tombstone = await apiDeleteEra(era.id, era.version);
      eraMapRef.current.delete(era.id);
      setEras(sortEras(eraMapRef.current));
      await saveCachedDelta(me.userId, cursorRef.current, [tombstone], [], []);
    },
    [me],
  );

  const saveMilestone = useCallback(
    async (input: {
      id?: string;
      expectedVersion?: number;
      periodKey: string;
      occurredYear: number;
      datePrecision: DatePrecision;
      payload: LifeMilestonePayload;
    }): Promise<DecryptedLifeMilestone> => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = lifeMilestonePayloadSchema.parse(input.payload);
      const id = input.id ?? crypto.randomUUID();
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'life_milestones', id, keyVersion),
      );

      const saved =
        input.id && input.expectedVersion
          ? await apiUpdateMilestone(id, {
              periodKey: input.periodKey,
              occurredYear: input.occurredYear,
              datePrecision: input.datePrecision,
              keyVersion,
              expectedVersion: input.expectedVersion,
              encryptedPayload,
            })
          : await apiCreateMilestone({
              id,
              periodKey: input.periodKey,
              occurredYear: input.occurredYear,
              datePrecision: input.datePrecision,
              keyVersion,
              encryptedPayload,
            });

      const next: DecryptedLifeMilestone = {
        id: saved.id,
        periodKey: saved.periodKey,
        occurredYear: saved.occurredYear,
        datePrecision: saved.datePrecision,
        version: saved.version,
        keyVersion: saved.keyVersion,
        payload,
      };
      milestoneMapRef.current.set(next.id, next);
      setMilestones(sortMilestones(milestoneMapRef.current));
      await saveCachedDelta(me.userId, cursorRef.current, [], [saved], []);
      return next;
    },
    [me, vmkKey, keyVersion],
  );

  const deleteMilestone = useCallback(
    async (milestone: DecryptedLifeMilestone) => {
      if (!me) throw new Error('Not signed in');
      const tombstone = await apiDeleteMilestone(milestone.id, milestone.version);
      milestoneMapRef.current.delete(milestone.id);
      setMilestones(sortMilestones(milestoneMapRef.current));
      await saveCachedDelta(me.userId, cursorRef.current, [], [tombstone], []);
    },
    [me],
  );

  const saveWeeklyJournal = useCallback(
    async (input: {
      id?: string;
      periodKey: string;
      expectedVersion?: number;
      datePrecision: DatePrecision;
      isBackfilled: boolean;
      payload: JournalEntryPayload;
    }): Promise<DecryptedJournalEntry> => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = journalEntryPayloadSchema.parse(input.payload);
      const id = input.id ?? crypto.randomUUID();
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'journal_entries', id, keyVersion),
      );

      const saved = await apiUpsertWeeklyJournal(input.periodKey, {
        id,
        datePrecision: input.datePrecision,
        isBackfilled: input.isBackfilled,
        keyVersion,
        ...(input.expectedVersion !== undefined
          ? { expectedVersion: input.expectedVersion }
          : {}),
        encryptedPayload,
      });

      const next: DecryptedJournalEntry = {
        id: saved.id,
        periodType: saved.periodType,
        periodKey: saved.periodKey,
        occurredYear: saved.occurredYear,
        datePrecision: saved.datePrecision,
        isBackfilled: saved.isBackfilled,
        version: saved.version,
        keyVersion: saved.keyVersion,
        payload,
      };
      journalMapRef.current.set(next.id, next);
      setJournalEntries(sortJournal(journalMapRef.current));
      await saveCachedDelta(me.userId, cursorRef.current, [], [], [saved]);
      return next;
    },
    [me, vmkKey, keyVersion],
  );

  const deleteJournalEntry = useCallback(
    async (entry: DecryptedJournalEntry) => {
      if (!me) throw new Error('Not signed in');
      const tombstone = await apiDeleteJournalEntry(entry.id, entry.version);
      journalMapRef.current.delete(entry.id);
      setJournalEntries(sortJournal(journalMapRef.current));
      await saveCachedDelta(me.userId, cursorRef.current, [], [], [tombstone]);
    },
    [me],
  );

  const value = useMemo<DataContextValue>(
    () => ({
      eras,
      milestones,
      journalEntries,
      syncState,
      lastSyncedAt,
      syncError,
      syncNow,
      saveEra,
      deleteEra,
      saveMilestone,
      deleteMilestone,
      saveWeeklyJournal,
      deleteJournalEntry,
    }),
    [
      eras,
      milestones,
      journalEntries,
      syncState,
      lastSyncedAt,
      syncError,
      syncNow,
      saveEra,
      deleteEra,
      saveMilestone,
      deleteMilestone,
      saveWeeklyJournal,
      deleteJournalEntry,
    ],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) {
    throw new Error('useData must be used inside DataProvider');
  }
  return ctx;
}
