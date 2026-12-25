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
  SYNCABLE_ENTITIES,
  financeAccountPayloadSchema,
  financeBudgetPayloadSchema,
  financeCategoryPayloadSchema,
  financeNetWorthPayloadSchema,
  financeTransactionPayloadSchema,
  goalCheckInPayloadSchema,
  goalPayloadSchema,
  habitLogPayloadSchema,
  habitPayloadSchema,
  healthRecordPayloadSchema,
  journalEntryPayloadSchema,
  lifeEraPayloadSchema,
  lifeMilestonePayloadSchema,
  mediaItemPayloadSchema,
  mediaSessionPayloadSchema,
  retrospectivePayloadSchema,
  tripPayloadSchema,
  tripStopPayloadSchema,
  type CiphertextEnvelopeV1,
  type DatePrecision,
  type FinanceAccountPayload,
  type FinanceAccountRecord,
  type FinanceBudgetPayload,
  type FinanceBudgetRecord,
  type FinanceCategoryPayload,
  type FinanceCategoryRecord,
  type FinanceNetWorthPayload,
  type FinanceNetWorthRecord,
  type FinanceTransactionPayload,
  type FinanceTransactionRecord,
  type GoalCheckInPayload,
  type GoalCheckInRecord,
  type GoalGranularity,
  type GoalPayload,
  type GoalRecord,
  type HabitLogPayload,
  type HabitLogRecord,
  type HabitPayload,
  type HabitRecord,
  type HealthRecordItem,
  type HealthRecordPayload,
  type JournalEntryPayload,
  type JournalEntryRecord,
  type JournalPeriodType,
  type LifeEraPayload,
  type LifeEraRecord,
  type LifeMilestonePayload,
  type LifeMilestoneRecord,
  type MediaItemPayload,
  type MediaItemRecord,
  type MediaSessionPayload,
  type MediaSessionRecord,
  type RetrospectivePayload,
  type RetrospectivePeriodType,
  type RetrospectiveRecord,
  type SyncableEntity,
  type TripPayload,
  type TripRecord,
  type TripStopPayload,
  type TripStopRecord,
} from '@life-tracker/contracts';
import { decryptJson, encryptJson, type AadContext } from '@life-tracker/crypto';
import {
  apiCreateEra,
  apiCreateFinanceAccount,
  apiCreateFinanceBudget,
  apiCreateFinanceCategory,
  apiCreateFinanceTransaction,
  apiCreateGoal,
  apiCreateGoalCheckIn,
  apiCreateHabit,
  apiCreateHealthRecord,
  apiCreateMediaItem,
  apiCreateMediaSession,
  apiCreateMilestone,
  apiCreateTrip,
  apiCreateTripStop,
  apiDeleteEra,
  apiDeleteFinanceAccount,
  apiDeleteFinanceBudget,
  apiDeleteFinanceCategory,
  apiDeleteFinanceNetWorth,
  apiDeleteFinanceTransaction,
  apiDeleteGoal,
  apiDeleteHabit,
  apiDeleteHealthRecord,
  apiDeleteJournalEntry,
  apiDeleteMediaItem,
  apiDeleteMediaSession,
  apiDeleteMilestone,
  apiDeleteRetrospective,
  apiDeleteTrip,
  apiDeleteTripStop,
  apiDeltaSync,
  apiReorderTripStops,
  apiUpdateEra,
  apiUpdateFinanceTransaction,
  apiUpdateGoal,
  apiUpdateHabit,
  apiUpdateHealthRecord,
  apiUpdateMediaItem,
  apiUpdateMilestone,
  apiUpdateTrip,
  apiUpdateTripStop,
  apiUpsertFinanceNetWorth,
  apiUpsertHabitLog,
  apiUpsertRetrospective,
  apiUpsertWeeklyJournal,
} from '../lib/api';
import { loadCachedEntities, saveCachedEntities } from '../lib/encrypted-cache';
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

export interface DecryptedGoal {
  id: string;
  parentGoalId: string | null;
  granularity: GoalGranularity;
  periodKey: string;
  occurredYear: number;
  sortOrder: number;
  version: number;
  keyVersion: number;
  payload: GoalPayload;
}

export interface DecryptedGoalCheckIn {
  id: string;
  goalId: string;
  periodKey: string;
  occurredYear: number;
  version: number;
  keyVersion: number;
  payload: GoalCheckInPayload;
}

export interface DecryptedHabit {
  id: string;
  sortOrder: number;
  isArchived: boolean;
  version: number;
  keyVersion: number;
  payload: HabitPayload;
}

export interface DecryptedHabitLog {
  id: string;
  habitId: string;
  periodKey: string;
  occurredYear: number;
  version: number;
  keyVersion: number;
  payload: HabitLogPayload;
}

export interface DecryptedHealthRecord {
  id: string;
  periodKey: string;
  occurredYear: number;
  datePrecision: DatePrecision;
  version: number;
  keyVersion: number;
  payload: HealthRecordPayload;
}

export interface DecryptedFinanceAccount {
  id: string; isArchived: boolean; version: number; keyVersion: number; payload: FinanceAccountPayload;
}
export interface DecryptedFinanceCategory {
  id: string; isArchived: boolean; version: number; keyVersion: number; payload: FinanceCategoryPayload;
}
export interface DecryptedFinanceTransaction {
  id: string; periodKey: string; occurredYear: number; datePrecision: DatePrecision; version: number; keyVersion: number; payload: FinanceTransactionPayload;
}
export interface DecryptedFinanceBudget {
  id: string; periodKey: string; occurredYear: number; version: number; keyVersion: number; payload: FinanceBudgetPayload;
}
export interface DecryptedFinanceNetWorth {
  id: string; periodKey: string; occurredYear: number; version: number; keyVersion: number; payload: FinanceNetWorthPayload;
}
export interface DecryptedTrip {
  id: string; periodKey: string; occurredYear: number; datePrecision: DatePrecision; version: number; keyVersion: number; payload: TripPayload;
}
export interface DecryptedTripStop {
  id: string; tripId: string; stopOrder: number; occurredYear: number; datePrecision: DatePrecision; version: number; keyVersion: number; payload: TripStopPayload;
}
export interface DecryptedMediaItem {
  id: string; occurredYear: number | null; datePrecision: DatePrecision; version: number; keyVersion: number; payload: MediaItemPayload;
}
export interface DecryptedMediaSession {
  id: string; mediaItemId: string; periodKey: string; occurredYear: number; version: number; keyVersion: number; payload: MediaSessionPayload;
}
export interface DecryptedRetrospective {
  id: string; periodType: RetrospectivePeriodType; periodKey: string; occurredYear: number; version: number; keyVersion: number; payload: RetrospectivePayload;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline';

interface BaseEncryptedRow {
  id: string;
  version: number;
  keyVersion: number;
  deletedAt: string | null;
  encryptedPayload: CiphertextEnvelopeV1;
}

function recordAad(
  userId: string,
  tableName: string,
  recordId: string,
  keyVersion: number,
): AadContext {
  return { userId, tableName, recordId, fieldName: 'encrypted_payload', keyVersion };
}

async function applyEncryptedBatch<TRow extends BaseEncryptedRow, TOut>(
  key: CryptoKey,
  userId: string,
  tableName: string,
  rows: TRow[],
  target: Map<string, TOut>,
  parsePayload: (input: { row: TRow; raw: unknown }) => TOut,
): Promise<void> {
  for (const row of rows) {
    if (row.deletedAt !== null) {
      target.delete(row.id);
      continue;
    }
    const raw = await decryptJson<unknown>(
      key,
      row.encryptedPayload,
      recordAad(userId, tableName, row.id, row.keyVersion),
    );
    target.set(row.id, parsePayload({ row, raw }));
  }
}

interface DataContextValue {
  eras: DecryptedLifeEra[];
  milestones: DecryptedLifeMilestone[];
  journalEntries: DecryptedJournalEntry[];
  goals: DecryptedGoal[];
  goalCheckIns: DecryptedGoalCheckIn[];
  habits: DecryptedHabit[];
  habitLogs: DecryptedHabitLog[];
  healthRecords: DecryptedHealthRecord[];
  financeAccounts: DecryptedFinanceAccount[];
  financeCategories: DecryptedFinanceCategory[];
  financeTransactions: DecryptedFinanceTransaction[];
  financeBudgets: DecryptedFinanceBudget[];
  financeNetWorth: DecryptedFinanceNetWorth[];
  trips: DecryptedTrip[];
  tripStops: DecryptedTripStop[];
  mediaItems: DecryptedMediaItem[];
  mediaSessions: DecryptedMediaSession[];
  retrospectives: DecryptedRetrospective[];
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
  saveGoal: (input: {
    id?: string;
    expectedVersion?: number;
    parentGoalId: string | null;
    granularity: GoalGranularity;
    periodKey: string;
    occurredYear: number;
    sortOrder: number;
    payload: GoalPayload;
  }) => Promise<DecryptedGoal>;
  deleteGoal: (goal: DecryptedGoal) => Promise<void>;
  addGoalCheckIn: (input: {
    goalId: string;
    periodKey: string;
    occurredYear: number;
    payload: GoalCheckInPayload;
  }) => Promise<DecryptedGoalCheckIn>;
  saveHabit: (input: {
    id?: string;
    expectedVersion?: number;
    sortOrder: number;
    isArchived: boolean;
    payload: HabitPayload;
  }) => Promise<DecryptedHabit>;
  deleteHabit: (habit: DecryptedHabit) => Promise<void>;
  setHabitLog: (input: {
    habitId: string;
    periodKey: string;
    existing?: DecryptedHabitLog | null;
    payload: HabitLogPayload;
  }) => Promise<DecryptedHabitLog>;
  saveHealthRecord: (input: {
    id?: string;
    expectedVersion?: number;
    periodKey: string;
    occurredYear: number;
    datePrecision: DatePrecision;
    payload: HealthRecordPayload;
  }) => Promise<DecryptedHealthRecord>;
  deleteHealthRecord: (record: DecryptedHealthRecord) => Promise<void>;
  createFinanceAccount: (payload: FinanceAccountPayload) => Promise<void>;
  deleteFinanceAccount: (account: DecryptedFinanceAccount) => Promise<void>;
  createFinanceCategory: (payload: FinanceCategoryPayload) => Promise<void>;
  deleteFinanceCategory: (category: DecryptedFinanceCategory) => Promise<void>;
  saveFinanceTransaction: (input: {
    id?: string;
    expectedVersion?: number;
    periodKey: string;
    occurredYear: number;
    datePrecision: DatePrecision;
    payload: FinanceTransactionPayload;
  }) => Promise<void>;
  deleteFinanceTransaction: (tx: DecryptedFinanceTransaction) => Promise<void>;
  createFinanceBudget: (input: { periodKey: string; occurredYear: number; payload: FinanceBudgetPayload }) => Promise<void>;
  deleteFinanceBudget: (b: DecryptedFinanceBudget) => Promise<void>;
  upsertFinanceNetWorth: (input: { periodKey: string; existing?: DecryptedFinanceNetWorth | null; payload: FinanceNetWorthPayload }) => Promise<void>;
  deleteFinanceNetWorth: (snapshot: DecryptedFinanceNetWorth) => Promise<void>;
  saveTrip: (input: {
    id?: string;
    expectedVersion?: number;
    periodKey: string;
    occurredYear: number;
    datePrecision: DatePrecision;
    payload: TripPayload;
  }) => Promise<DecryptedTrip>;
  deleteTrip: (trip: DecryptedTrip) => Promise<void>;
  saveTripStop: (input: {
    id?: string;
    expectedVersion?: number;
    tripId: string;
    stopOrder: number;
    occurredYear: number;
    datePrecision: DatePrecision;
    payload: TripStopPayload;
  }) => Promise<DecryptedTripStop>;
  deleteTripStop: (stop: DecryptedTripStop) => Promise<void>;
  reorderTripStops: (tripId: string, orderedStopIds: string[]) => Promise<void>;
  saveMediaItem: (input: {
    id?: string;
    expectedVersion?: number;
    occurredYear?: number | null;
    datePrecision: DatePrecision;
    payload: MediaItemPayload;
  }) => Promise<DecryptedMediaItem>;
  deleteMediaItem: (item: DecryptedMediaItem) => Promise<void>;
  addMediaSession: (input: {
    mediaItemId: string;
    periodKey: string;
    occurredYear: number;
    payload: MediaSessionPayload;
  }) => Promise<void>;
  deleteMediaSession: (session: DecryptedMediaSession) => Promise<void>;
  saveRetrospective: (input: {
    id?: string;
    expectedVersion?: number;
    periodType: RetrospectivePeriodType;
    periodKey: string;
    payload: RetrospectivePayload;
  }) => Promise<DecryptedRetrospective>;
  deleteRetrospective: (retro: DecryptedRetrospective) => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const { vmkKey, keyVersion } = useVault();

  const [eras, setEras] = useState<DecryptedLifeEra[]>([]);
  const [milestones, setMilestones] = useState<DecryptedLifeMilestone[]>([]);
  const [journalEntries, setJournalEntries] = useState<DecryptedJournalEntry[]>([]);
  const [goals, setGoals] = useState<DecryptedGoal[]>([]);
  const [goalCheckIns, setGoalCheckIns] = useState<DecryptedGoalCheckIn[]>([]);
  const [habits, setHabits] = useState<DecryptedHabit[]>([]);
  const [habitLogs, setHabitLogs] = useState<DecryptedHabitLog[]>([]);
  const [healthRecords, setHealthRecords] = useState<DecryptedHealthRecord[]>([]);
  const [financeAccounts, setFinanceAccounts] = useState<DecryptedFinanceAccount[]>([]);
  const [financeCategories, setFinanceCategories] = useState<DecryptedFinanceCategory[]>([]);
  const [financeTransactions, setFinanceTransactions] = useState<DecryptedFinanceTransaction[]>([]);
  const [financeBudgets, setFinanceBudgets] = useState<DecryptedFinanceBudget[]>([]);
  const [financeNetWorth, setFinanceNetWorth] = useState<DecryptedFinanceNetWorth[]>([]);
  const [trips, setTrips] = useState<DecryptedTrip[]>([]);
  const [tripStops, setTripStops] = useState<DecryptedTripStop[]>([]);
  const [mediaItems, setMediaItems] = useState<DecryptedMediaItem[]>([]);
  const [mediaSessions, setMediaSessions] = useState<DecryptedMediaSession[]>([]);
  const [retrospectives, setRetrospectives] = useState<DecryptedRetrospective[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const mapsRef = useRef({
    eras: new Map<string, DecryptedLifeEra>(),
    milestones: new Map<string, DecryptedLifeMilestone>(),
    journal: new Map<string, DecryptedJournalEntry>(),
    goals: new Map<string, DecryptedGoal>(),
    checkIns: new Map<string, DecryptedGoalCheckIn>(),
    habits: new Map<string, DecryptedHabit>(),
    habitLogs: new Map<string, DecryptedHabitLog>(),
    health: new Map<string, DecryptedHealthRecord>(),
    fAccounts: new Map<string, DecryptedFinanceAccount>(),
    fCategories: new Map<string, DecryptedFinanceCategory>(),
    fTransactions: new Map<string, DecryptedFinanceTransaction>(),
    fBudgets: new Map<string, DecryptedFinanceBudget>(),
    fNetWorth: new Map<string, DecryptedFinanceNetWorth>(),
    trips: new Map<string, DecryptedTrip>(),
    tripStops: new Map<string, DecryptedTripStop>(),
    mediaItems: new Map<string, DecryptedMediaItem>(),
    mediaSessions: new Map<string, DecryptedMediaSession>(),
    retrospectives: new Map<string, DecryptedRetrospective>(),
  });
  const cursorRef = useRef<string>('0');
  const syncingRef = useRef(false);

  const flushState = useCallback(() => {
    const m = mapsRef.current;
    setEras(
      Array.from(m.eras.values()).sort(
        (a, b) =>
          a.sortOrder - b.sortOrder ||
          a.startYear - b.startYear ||
          a.payload.startDate.localeCompare(b.payload.startDate),
      ),
    );
    setMilestones(
      Array.from(m.milestones.values()).sort(
        (a, b) =>
          a.occurredYear - b.occurredYear ||
          (a.payload.exactDate ?? a.periodKey).localeCompare(
            b.payload.exactDate ?? b.periodKey,
          ),
      ),
    );
    setJournalEntries(
      Array.from(m.journal.values()).sort((a, b) =>
        b.periodKey.localeCompare(a.periodKey),
      ),
    );
    setGoals(
      Array.from(m.goals.values()).sort(
        (a, b) => b.occurredYear - a.occurredYear || a.sortOrder - b.sortOrder,
      ),
    );
    setGoalCheckIns(
      Array.from(m.checkIns.values()).sort((a, b) =>
        b.periodKey.localeCompare(a.periodKey),
      ),
    );
    setHabits(Array.from(m.habits.values()).sort((a, b) => a.sortOrder - b.sortOrder));
    setHabitLogs(
      Array.from(m.habitLogs.values()).sort((a, b) =>
        b.periodKey.localeCompare(a.periodKey),
      ),
    );
    setHealthRecords(
      Array.from(m.health.values()).sort((a, b) => {
        const da = a.payload.exactDate ?? a.periodKey;
        const db = b.payload.exactDate ?? b.periodKey;
        return db.localeCompare(da);
      }),
    );
    setFinanceAccounts(Array.from(m.fAccounts.values()));
    setFinanceCategories(Array.from(m.fCategories.values()));
    setFinanceTransactions(
      Array.from(m.fTransactions.values()).sort((a, b) => {
        const da = a.payload.exactDate ?? a.periodKey;
        const db = b.payload.exactDate ?? b.periodKey;
        return db.localeCompare(da);
      }),
    );
    setFinanceBudgets(Array.from(m.fBudgets.values()));
    setFinanceNetWorth(
      Array.from(m.fNetWorth.values()).sort((a, b) =>
        a.periodKey.localeCompare(b.periodKey),
      ),
    );
    setTrips(
      Array.from(m.trips.values()).sort((a, b) =>
        b.payload.startDate.localeCompare(a.payload.startDate),
      ),
    );
    setTripStops(
      Array.from(m.tripStops.values()).sort(
        (a, b) =>
          a.tripId.localeCompare(b.tripId) || a.stopOrder - b.stopOrder,
      ),
    );
    setMediaItems(
      Array.from(m.mediaItems.values()).sort((a, b) => {
        const ya = a.occurredYear ?? 0;
        const yb = b.occurredYear ?? 0;
        return yb - ya || a.payload.title.localeCompare(b.payload.title);
      }),
    );
    setMediaSessions(
      Array.from(m.mediaSessions.values()).sort((a, b) =>
        b.periodKey.localeCompare(a.periodKey),
      ),
    );
    setRetrospectives(
      Array.from(m.retrospectives.values()).sort((a, b) =>
        b.periodKey.localeCompare(a.periodKey),
      ),
    );
  }, []);

  const applyChanges = useCallback(
    async (
      key: CryptoKey,
      userId: string,
      changes: Record<string, unknown[] | undefined>,
    ) => {
      const m = mapsRef.current;
      await applyEncryptedBatch<LifeEraRecord, DecryptedLifeEra>(
        key, userId, 'life_eras', (changes.life_eras ?? []) as LifeEraRecord[], m.eras,
        ({ row, raw }) => ({ id: row.id, startYear: row.startYear, endYear: row.endYear, datePrecision: row.datePrecision, sortOrder: row.sortOrder, version: row.version, keyVersion: row.keyVersion, payload: lifeEraPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<LifeMilestoneRecord, DecryptedLifeMilestone>(
        key, userId, 'life_milestones', (changes.life_milestones ?? []) as LifeMilestoneRecord[], m.milestones,
        ({ row, raw }) => ({ id: row.id, periodKey: row.periodKey, occurredYear: row.occurredYear, datePrecision: row.datePrecision, version: row.version, keyVersion: row.keyVersion, payload: lifeMilestonePayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<JournalEntryRecord, DecryptedJournalEntry>(
        key, userId, 'journal_entries', (changes.journal_entries ?? []) as JournalEntryRecord[], m.journal,
        ({ row, raw }) => ({ id: row.id, periodType: row.periodType, periodKey: row.periodKey, occurredYear: row.occurredYear, datePrecision: row.datePrecision, isBackfilled: row.isBackfilled, version: row.version, keyVersion: row.keyVersion, payload: journalEntryPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<GoalRecord, DecryptedGoal>(
        key, userId, 'goals', (changes.goals ?? []) as GoalRecord[], m.goals,
        ({ row, raw }) => ({ id: row.id, parentGoalId: row.parentGoalId, granularity: row.granularity, periodKey: row.periodKey, occurredYear: row.occurredYear, sortOrder: row.sortOrder, version: row.version, keyVersion: row.keyVersion, payload: goalPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<GoalCheckInRecord, DecryptedGoalCheckIn>(
        key, userId, 'goal_check_ins', (changes.goal_check_ins ?? []) as GoalCheckInRecord[], m.checkIns,
        ({ row, raw }) => ({ id: row.id, goalId: row.goalId, periodKey: row.periodKey, occurredYear: row.occurredYear, version: row.version, keyVersion: row.keyVersion, payload: goalCheckInPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<HabitRecord, DecryptedHabit>(
        key, userId, 'habits', (changes.habits ?? []) as HabitRecord[], m.habits,
        ({ row, raw }) => ({ id: row.id, sortOrder: row.sortOrder, isArchived: row.isArchived, version: row.version, keyVersion: row.keyVersion, payload: habitPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<HabitLogRecord, DecryptedHabitLog>(
        key, userId, 'habit_logs', (changes.habit_logs ?? []) as HabitLogRecord[], m.habitLogs,
        ({ row, raw }) => ({ id: row.id, habitId: row.habitId, periodKey: row.periodKey, occurredYear: row.occurredYear, version: row.version, keyVersion: row.keyVersion, payload: habitLogPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<HealthRecordItem, DecryptedHealthRecord>(
        key, userId, 'health_records', (changes.health_records ?? []) as HealthRecordItem[], m.health,
        ({ row, raw }) => ({ id: row.id, periodKey: row.periodKey, occurredYear: row.occurredYear, datePrecision: row.datePrecision, version: row.version, keyVersion: row.keyVersion, payload: healthRecordPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<FinanceAccountRecord, DecryptedFinanceAccount>(
        key, userId, 'finance_accounts', (changes.finance_accounts ?? []) as FinanceAccountRecord[], m.fAccounts,
        ({ row, raw }) => ({ id: row.id, isArchived: row.isArchived, version: row.version, keyVersion: row.keyVersion, payload: financeAccountPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<FinanceCategoryRecord, DecryptedFinanceCategory>(
        key, userId, 'finance_categories', (changes.finance_categories ?? []) as FinanceCategoryRecord[], m.fCategories,
        ({ row, raw }) => ({ id: row.id, isArchived: row.isArchived, version: row.version, keyVersion: row.keyVersion, payload: financeCategoryPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<FinanceTransactionRecord, DecryptedFinanceTransaction>(
        key, userId, 'finance_transactions', (changes.finance_transactions ?? []) as FinanceTransactionRecord[], m.fTransactions,
        ({ row, raw }) => ({ id: row.id, periodKey: row.periodKey, occurredYear: row.occurredYear, datePrecision: row.datePrecision, version: row.version, keyVersion: row.keyVersion, payload: financeTransactionPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<FinanceBudgetRecord, DecryptedFinanceBudget>(
        key, userId, 'finance_budgets', (changes.finance_budgets ?? []) as FinanceBudgetRecord[], m.fBudgets,
        ({ row, raw }) => ({ id: row.id, periodKey: row.periodKey, occurredYear: row.occurredYear, version: row.version, keyVersion: row.keyVersion, payload: financeBudgetPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<FinanceNetWorthRecord, DecryptedFinanceNetWorth>(
        key, userId, 'finance_net_worth_snapshots', (changes.finance_net_worth_snapshots ?? []) as FinanceNetWorthRecord[], m.fNetWorth,
        ({ row, raw }) => ({ id: row.id, periodKey: row.periodKey, occurredYear: row.occurredYear, version: row.version, keyVersion: row.keyVersion, payload: financeNetWorthPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<TripRecord, DecryptedTrip>(
        key, userId, 'trips', (changes.trips ?? []) as TripRecord[], m.trips,
        ({ row, raw }) => ({ id: row.id, periodKey: row.periodKey, occurredYear: row.occurredYear, datePrecision: row.datePrecision, version: row.version, keyVersion: row.keyVersion, payload: tripPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<TripStopRecord, DecryptedTripStop>(
        key, userId, 'trip_stops', (changes.trip_stops ?? []) as TripStopRecord[], m.tripStops,
        ({ row, raw }) => ({ id: row.id, tripId: row.tripId, stopOrder: row.stopOrder, occurredYear: row.occurredYear, datePrecision: row.datePrecision, version: row.version, keyVersion: row.keyVersion, payload: tripStopPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<MediaItemRecord, DecryptedMediaItem>(
        key, userId, 'media_items', (changes.media_items ?? []) as MediaItemRecord[], m.mediaItems,
        ({ row, raw }) => ({ id: row.id, occurredYear: row.occurredYear, datePrecision: row.datePrecision, version: row.version, keyVersion: row.keyVersion, payload: mediaItemPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<MediaSessionRecord, DecryptedMediaSession>(
        key, userId, 'media_sessions', (changes.media_sessions ?? []) as MediaSessionRecord[], m.mediaSessions,
        ({ row, raw }) => ({ id: row.id, mediaItemId: row.mediaItemId, periodKey: row.periodKey, occurredYear: row.occurredYear, version: row.version, keyVersion: row.keyVersion, payload: mediaSessionPayloadSchema.parse(raw) }),
      );
      await applyEncryptedBatch<RetrospectiveRecord, DecryptedRetrospective>(
        key, userId, 'retrospectives', (changes.retrospectives ?? []) as RetrospectiveRecord[], m.retrospectives,
        ({ row, raw }) => ({ id: row.id, periodType: row.periodType, periodKey: row.periodKey, occurredYear: row.occurredYear, version: row.version, keyVersion: row.keyVersion, payload: retrospectivePayloadSchema.parse(raw) }),
      );
    },
    [],
  );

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
        await applyChanges(vmkKey, me.userId, page.changes);
        cursor = page.nextCursor;
        cursorRef.current = cursor;
        hasMore = page.hasMore;
        await saveCachedEntities(
          me.userId,
          cursor,
          page.changes as Partial<Record<SyncableEntity, Array<{ id: string }>>>,
        );
      }
      flushState();
      setLastSyncedAt(new Date());
      setSyncState('synced');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
      setSyncState('offline');
    } finally {
      syncingRef.current = false;
    }
  }, [me, vmkKey, applyChanges, flushState]);

  useEffect(() => {
    if (!me || !vmkKey) {
      mapsRef.current = {
        eras: new Map(),
        milestones: new Map(),
        journal: new Map(),
        goals: new Map(),
        checkIns: new Map(),
        habits: new Map(),
        habitLogs: new Map(),
        health: new Map(),
        fAccounts: new Map(),
        fCategories: new Map(),
        fTransactions: new Map(),
        fBudgets: new Map(),
        fNetWorth: new Map(),
        trips: new Map(),
        tripStops: new Map(),
        mediaItems: new Map(),
        mediaSessions: new Map(),
        retrospectives: new Map(),
      };
      cursorRef.current = '0';
      flushState();
      setSyncState('idle');
      setLastSyncedAt(null);
      setSyncError(null);
      return;
    }
    let cancelled = false;
    async function hydrate() {
      const snap = await loadCachedEntities(me!.userId, SYNCABLE_ENTITIES);
      if (cancelled) return;
      try {
        await applyChanges(vmkKey!, me!.userId, snap.records);
        cursorRef.current = snap.cursor;
        if (!cancelled) flushState();
      } catch {
        cursorRef.current = '0';
      }
      if (!cancelled) await syncNow();
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [me, vmkKey, applyChanges, flushState, syncNow]);

  const persistSingle = useCallback(
    async (entity: SyncableEntity, row: { id: string }) => {
      if (!me) return;
      await saveCachedEntities(me.userId, cursorRef.current, { [entity]: [row] });
      flushState();
    },
    [me, flushState],
  );

  const saveEra = useCallback<DataContextValue['saveEra']>(
    async (input) => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = lifeEraPayloadSchema.parse(input.payload);
      const id = input.id ?? crypto.randomUUID();
      const startYear = Number(payload.startDate.slice(0, 4));
      const endYear = payload.endDate ? Number(payload.endDate.slice(0, 4)) : null;
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'life_eras', id, keyVersion),
      );
      const saved =
        input.id && input.expectedVersion
          ? await apiUpdateEra(id, { startYear, endYear, datePrecision: input.datePrecision, sortOrder: input.sortOrder, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
          : await apiCreateEra({ id, startYear, endYear, datePrecision: input.datePrecision, sortOrder: input.sortOrder, keyVersion, encryptedPayload });
      const next: DecryptedLifeEra = { id: saved.id, startYear: saved.startYear, endYear: saved.endYear, datePrecision: saved.datePrecision, sortOrder: saved.sortOrder, version: saved.version, keyVersion: saved.keyVersion, payload };
      mapsRef.current.eras.set(next.id, next);
      await persistSingle('life_eras', saved);
      return next;
    },
    [me, vmkKey, keyVersion, persistSingle],
  );

  const deleteEra = useCallback(async (era: DecryptedLifeEra) => {
    const tombstone = await apiDeleteEra(era.id, era.version);
    mapsRef.current.eras.delete(era.id);
    await persistSingle('life_eras', tombstone);
  }, [persistSingle]);

  const saveMilestone = useCallback<DataContextValue['saveMilestone']>(
    async (input) => {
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
          ? await apiUpdateMilestone(id, { periodKey: input.periodKey, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
          : await apiCreateMilestone({ id, periodKey: input.periodKey, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, encryptedPayload });
      const next: DecryptedLifeMilestone = { id: saved.id, periodKey: saved.periodKey, occurredYear: saved.occurredYear, datePrecision: saved.datePrecision, version: saved.version, keyVersion: saved.keyVersion, payload };
      mapsRef.current.milestones.set(next.id, next);
      await persistSingle('life_milestones', saved);
      return next;
    },
    [me, vmkKey, keyVersion, persistSingle],
  );

  const deleteMilestone = useCallback(async (milestone: DecryptedLifeMilestone) => {
    const tombstone = await apiDeleteMilestone(milestone.id, milestone.version);
    mapsRef.current.milestones.delete(milestone.id);
    await persistSingle('life_milestones', tombstone);
  }, [persistSingle]);

  const saveWeeklyJournal = useCallback<DataContextValue['saveWeeklyJournal']>(
    async (input) => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = journalEntryPayloadSchema.parse(input.payload);
      const id = input.id ?? crypto.randomUUID();
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'journal_entries', id, keyVersion),
      );
      const saved = await apiUpsertWeeklyJournal(input.periodKey, {
        id, datePrecision: input.datePrecision, isBackfilled: input.isBackfilled, keyVersion,
        ...(input.expectedVersion !== undefined ? { expectedVersion: input.expectedVersion } : {}),
        encryptedPayload,
      });
      const next: DecryptedJournalEntry = { id: saved.id, periodType: saved.periodType, periodKey: saved.periodKey, occurredYear: saved.occurredYear, datePrecision: saved.datePrecision, isBackfilled: saved.isBackfilled, version: saved.version, keyVersion: saved.keyVersion, payload };
      mapsRef.current.journal.set(next.id, next);
      await persistSingle('journal_entries', saved);
      return next;
    },
    [me, vmkKey, keyVersion, persistSingle],
  );

  const deleteJournalEntry = useCallback(async (entry: DecryptedJournalEntry) => {
    const tombstone = await apiDeleteJournalEntry(entry.id, entry.version);
    mapsRef.current.journal.delete(entry.id);
    await persistSingle('journal_entries', tombstone);
  }, [persistSingle]);

  const saveGoal = useCallback<DataContextValue['saveGoal']>(
    async (input) => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = goalPayloadSchema.parse(input.payload);
      const id = input.id ?? crypto.randomUUID();
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'goals', id, keyVersion),
      );
      const saved =
        input.id && input.expectedVersion
          ? await apiUpdateGoal(id, { parentGoalId: input.parentGoalId, granularity: input.granularity, periodKey: input.periodKey, occurredYear: input.occurredYear, sortOrder: input.sortOrder, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
          : await apiCreateGoal({ id, parentGoalId: input.parentGoalId, granularity: input.granularity, periodKey: input.periodKey, occurredYear: input.occurredYear, sortOrder: input.sortOrder, keyVersion, encryptedPayload });
      const next: DecryptedGoal = { id: saved.id, parentGoalId: saved.parentGoalId, granularity: saved.granularity, periodKey: saved.periodKey, occurredYear: saved.occurredYear, sortOrder: saved.sortOrder, version: saved.version, keyVersion: saved.keyVersion, payload };
      mapsRef.current.goals.set(next.id, next);
      await persistSingle('goals', saved);
      return next;
    },
    [me, vmkKey, keyVersion, persistSingle],
  );

  const deleteGoal = useCallback(async (goal: DecryptedGoal) => {
    const tombstone = await apiDeleteGoal(goal.id, goal.version);
    mapsRef.current.goals.delete(goal.id);
    await persistSingle('goals', tombstone);
  }, [persistSingle]);

  const addGoalCheckIn = useCallback<DataContextValue['addGoalCheckIn']>(
    async (input) => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = goalCheckInPayloadSchema.parse(input.payload);
      const id = crypto.randomUUID();
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'goal_check_ins', id, keyVersion),
      );
      const saved = await apiCreateGoalCheckIn(input.goalId, {
        id, periodKey: input.periodKey, occurredYear: input.occurredYear, keyVersion, encryptedPayload,
      });
      const next: DecryptedGoalCheckIn = { id: saved.id, goalId: saved.goalId, periodKey: saved.periodKey, occurredYear: saved.occurredYear, version: saved.version, keyVersion: saved.keyVersion, payload };
      mapsRef.current.checkIns.set(next.id, next);
      await persistSingle('goal_check_ins', saved);
      return next;
    },
    [me, vmkKey, keyVersion, persistSingle],
  );

  const saveHabit = useCallback<DataContextValue['saveHabit']>(
    async (input) => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = habitPayloadSchema.parse(input.payload);
      const id = input.id ?? crypto.randomUUID();
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'habits', id, keyVersion),
      );
      const saved =
        input.id && input.expectedVersion
          ? await apiUpdateHabit(id, { sortOrder: input.sortOrder, isArchived: input.isArchived, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
          : await apiCreateHabit({ id, sortOrder: input.sortOrder, isArchived: input.isArchived, keyVersion, encryptedPayload });
      const next: DecryptedHabit = { id: saved.id, sortOrder: saved.sortOrder, isArchived: saved.isArchived, version: saved.version, keyVersion: saved.keyVersion, payload };
      mapsRef.current.habits.set(next.id, next);
      await persistSingle('habits', saved);
      return next;
    },
    [me, vmkKey, keyVersion, persistSingle],
  );

  const deleteHabit = useCallback(async (habit: DecryptedHabit) => {
    const tombstone = await apiDeleteHabit(habit.id, habit.version);
    mapsRef.current.habits.delete(habit.id);
    await persistSingle('habits', tombstone);
  }, [persistSingle]);

  const setHabitLog = useCallback<DataContextValue['setHabitLog']>(
    async (input) => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = habitLogPayloadSchema.parse(input.payload);
      const id = input.existing?.id ?? crypto.randomUUID();
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'habit_logs', id, keyVersion),
      );
      const saved = await apiUpsertHabitLog(input.habitId, input.periodKey, {
        id,
        keyVersion,
        ...(input.existing ? { expectedVersion: input.existing.version } : {}),
        encryptedPayload,
      });
      const next: DecryptedHabitLog = { id: saved.id, habitId: saved.habitId, periodKey: saved.periodKey, occurredYear: saved.occurredYear, version: saved.version, keyVersion: saved.keyVersion, payload };
      mapsRef.current.habitLogs.set(next.id, next);
      await persistSingle('habit_logs', saved);
      return next;
    },
    [me, vmkKey, keyVersion, persistSingle],
  );

  const saveHealthRecord = useCallback<DataContextValue['saveHealthRecord']>(
    async (input) => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const payload = healthRecordPayloadSchema.parse(input.payload);
      const id = input.id ?? crypto.randomUUID();
      const encryptedPayload = await encryptJson(
        vmkKey,
        payload,
        recordAad(me.userId, 'health_records', id, keyVersion),
      );
      const saved =
        input.id && input.expectedVersion
          ? await apiUpdateHealthRecord(id, { periodKey: input.periodKey, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
          : await apiCreateHealthRecord({ id, periodKey: input.periodKey, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, encryptedPayload });
      const next: DecryptedHealthRecord = { id: saved.id, periodKey: saved.periodKey, occurredYear: saved.occurredYear, datePrecision: saved.datePrecision, version: saved.version, keyVersion: saved.keyVersion, payload };
      mapsRef.current.health.set(next.id, next);
      await persistSingle('health_records', saved);
      return next;
    },
    [me, vmkKey, keyVersion, persistSingle],
  );

  const deleteHealthRecord = useCallback(async (record: DecryptedHealthRecord) => {
    const tombstone = await apiDeleteHealthRecord(record.id, record.version);
    mapsRef.current.health.delete(record.id);
    await persistSingle('health_records', tombstone);
  }, [persistSingle]);

  const createFinanceAccount = useCallback(async (rawPayload: FinanceAccountPayload) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = financeAccountPayloadSchema.parse(rawPayload);
    const id = crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'finance_accounts', id, keyVersion));
    const saved = await apiCreateFinanceAccount({ id, isArchived: false, keyVersion, encryptedPayload });
    mapsRef.current.fAccounts.set(id, { id: saved.id, isArchived: saved.isArchived, version: saved.version, keyVersion: saved.keyVersion, payload });
    await persistSingle('finance_accounts', saved);
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteFinanceAccount = useCallback(async (account: DecryptedFinanceAccount) => {
    const tombstone = await apiDeleteFinanceAccount(account.id, account.version);
    mapsRef.current.fAccounts.delete(account.id);
    await persistSingle('finance_accounts', tombstone);
  }, [persistSingle]);

  const createFinanceCategory = useCallback(async (rawPayload: FinanceCategoryPayload) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = financeCategoryPayloadSchema.parse(rawPayload);
    const id = crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'finance_categories', id, keyVersion));
    const saved = await apiCreateFinanceCategory({ id, isArchived: false, keyVersion, encryptedPayload });
    mapsRef.current.fCategories.set(id, { id: saved.id, isArchived: saved.isArchived, version: saved.version, keyVersion: saved.keyVersion, payload });
    await persistSingle('finance_categories', saved);
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteFinanceCategory = useCallback(async (category: DecryptedFinanceCategory) => {
    const tombstone = await apiDeleteFinanceCategory(category.id, category.version);
    mapsRef.current.fCategories.delete(category.id);
    await persistSingle('finance_categories', tombstone);
  }, [persistSingle]);

  const saveFinanceTransaction = useCallback<DataContextValue['saveFinanceTransaction']>(async (input) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = financeTransactionPayloadSchema.parse(input.payload);
    const id = input.id ?? crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'finance_transactions', id, keyVersion));
    const saved = input.id && input.expectedVersion
      ? await apiUpdateFinanceTransaction(id, { periodKey: input.periodKey, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
      : await apiCreateFinanceTransaction({ id, periodKey: input.periodKey, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, encryptedPayload });
    mapsRef.current.fTransactions.set(saved.id, { id: saved.id, periodKey: saved.periodKey, occurredYear: saved.occurredYear, datePrecision: saved.datePrecision, version: saved.version, keyVersion: saved.keyVersion, payload });
    await persistSingle('finance_transactions', saved);
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteFinanceTransaction = useCallback(async (tx: DecryptedFinanceTransaction) => {
    const tombstone = await apiDeleteFinanceTransaction(tx.id, tx.version);
    mapsRef.current.fTransactions.delete(tx.id);
    await persistSingle('finance_transactions', tombstone);
  }, [persistSingle]);

  const createFinanceBudget = useCallback<DataContextValue['createFinanceBudget']>(async (input) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = financeBudgetPayloadSchema.parse(input.payload);
    const id = crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'finance_budgets', id, keyVersion));
    const saved = await apiCreateFinanceBudget({ id, periodKey: input.periodKey, occurredYear: input.occurredYear, keyVersion, encryptedPayload });
    mapsRef.current.fBudgets.set(saved.id, { id: saved.id, periodKey: saved.periodKey, occurredYear: saved.occurredYear, version: saved.version, keyVersion: saved.keyVersion, payload });
    await persistSingle('finance_budgets', saved);
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteFinanceBudget = useCallback(async (b: DecryptedFinanceBudget) => {
    const tombstone = await apiDeleteFinanceBudget(b.id, b.version);
    mapsRef.current.fBudgets.delete(b.id);
    await persistSingle('finance_budgets', tombstone);
  }, [persistSingle]);

  const upsertFinanceNetWorth = useCallback<DataContextValue['upsertFinanceNetWorth']>(async (input) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = financeNetWorthPayloadSchema.parse(input.payload);
    const id = input.existing?.id ?? crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'finance_net_worth_snapshots', id, keyVersion));
    const saved = await apiUpsertFinanceNetWorth(input.periodKey, { id, keyVersion, ...(input.existing ? { expectedVersion: input.existing.version } : {}), encryptedPayload });
    mapsRef.current.fNetWorth.set(saved.id, { id: saved.id, periodKey: saved.periodKey, occurredYear: saved.occurredYear, version: saved.version, keyVersion: saved.keyVersion, payload });
    await persistSingle('finance_net_worth_snapshots', saved);
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteFinanceNetWorth = useCallback(async (snapshot: DecryptedFinanceNetWorth) => {
    const tombstone = await apiDeleteFinanceNetWorth(snapshot.id, snapshot.version);
    mapsRef.current.fNetWorth.delete(snapshot.id);
    await persistSingle('finance_net_worth_snapshots', tombstone);
  }, [persistSingle]);

  const saveTrip = useCallback<DataContextValue['saveTrip']>(async (input) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = tripPayloadSchema.parse(input.payload);
    const id = input.id ?? crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'trips', id, keyVersion));
    const saved =
      input.id && input.expectedVersion
        ? await apiUpdateTrip(id, { periodKey: input.periodKey, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
        : await apiCreateTrip({ id, periodKey: input.periodKey, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, encryptedPayload });
    const next: DecryptedTrip = { id: saved.id, periodKey: saved.periodKey, occurredYear: saved.occurredYear, datePrecision: saved.datePrecision, version: saved.version, keyVersion: saved.keyVersion, payload };
    mapsRef.current.trips.set(next.id, next);
    await persistSingle('trips', saved);
    return next;
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteTrip = useCallback(async (trip: DecryptedTrip) => {
    const tombstone = await apiDeleteTrip(trip.id, trip.version);
    mapsRef.current.trips.delete(trip.id);
    for (const [stopId, stop] of mapsRef.current.tripStops.entries()) {
      if (stop.tripId === trip.id) {
        mapsRef.current.tripStops.delete(stopId);
      }
    }
    await persistSingle('trips', tombstone);
  }, [persistSingle]);

  const saveTripStop = useCallback<DataContextValue['saveTripStop']>(async (input) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = tripStopPayloadSchema.parse(input.payload);
    const id = input.id ?? crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'trip_stops', id, keyVersion));
    const saved =
      input.id && input.expectedVersion
        ? await apiUpdateTripStop(id, { stopOrder: input.stopOrder, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
        : await apiCreateTripStop(input.tripId, { id, stopOrder: input.stopOrder, occurredYear: input.occurredYear, datePrecision: input.datePrecision, keyVersion, encryptedPayload });
    const next: DecryptedTripStop = { id: saved.id, tripId: saved.tripId, stopOrder: saved.stopOrder, occurredYear: saved.occurredYear, datePrecision: saved.datePrecision, version: saved.version, keyVersion: saved.keyVersion, payload };
    mapsRef.current.tripStops.set(next.id, next);
    await persistSingle('trip_stops', saved);
    return next;
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteTripStop = useCallback(async (stop: DecryptedTripStop) => {
    const tombstone = await apiDeleteTripStop(stop.id, stop.version);
    mapsRef.current.tripStops.delete(stop.id);
    await persistSingle('trip_stops', tombstone);
  }, [persistSingle]);

  const reorderTripStops = useCallback(async (tripId: string, orderedStopIds: string[]) => {
    if (!me) throw new Error('Not signed in');
    const updatedRows = await apiReorderTripStops(tripId, orderedStopIds);
    for (const row of updatedRows) {
      const existing = mapsRef.current.tripStops.get(row.id);
      if (existing) {
        mapsRef.current.tripStops.set(row.id, {
          ...existing,
          stopOrder: row.stopOrder,
          version: row.version,
        });
      }
    }
    await saveCachedEntities(me.userId, cursorRef.current, { trip_stops: updatedRows });
    flushState();
  }, [me, flushState]);

  const saveMediaItem = useCallback<DataContextValue['saveMediaItem']>(async (input) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = mediaItemPayloadSchema.parse(input.payload);
    const id = input.id ?? crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'media_items', id, keyVersion));
    const saved =
      input.id && input.expectedVersion
        ? await apiUpdateMediaItem(id, { occurredYear: input.occurredYear ?? null, datePrecision: input.datePrecision, keyVersion, expectedVersion: input.expectedVersion, encryptedPayload })
        : await apiCreateMediaItem({ id, occurredYear: input.occurredYear ?? null, datePrecision: input.datePrecision, keyVersion, encryptedPayload });
    const next: DecryptedMediaItem = { id: saved.id, occurredYear: saved.occurredYear, datePrecision: saved.datePrecision, version: saved.version, keyVersion: saved.keyVersion, payload };
    mapsRef.current.mediaItems.set(next.id, next);
    await persistSingle('media_items', saved);
    return next;
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteMediaItem = useCallback(async (item: DecryptedMediaItem) => {
    const tombstone = await apiDeleteMediaItem(item.id, item.version);
    mapsRef.current.mediaItems.delete(item.id);
    for (const [sid, s] of mapsRef.current.mediaSessions.entries()) {
      if (s.mediaItemId === item.id) mapsRef.current.mediaSessions.delete(sid);
    }
    await persistSingle('media_items', tombstone);
  }, [persistSingle]);

  const addMediaSession = useCallback<DataContextValue['addMediaSession']>(async (input) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = mediaSessionPayloadSchema.parse(input.payload);
    const id = crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'media_sessions', id, keyVersion));
    const saved = await apiCreateMediaSession(input.mediaItemId, { id, periodKey: input.periodKey, occurredYear: input.occurredYear, keyVersion, encryptedPayload });
    mapsRef.current.mediaSessions.set(saved.id, { id: saved.id, mediaItemId: saved.mediaItemId, periodKey: saved.periodKey, occurredYear: saved.occurredYear, version: saved.version, keyVersion: saved.keyVersion, payload });
    await persistSingle('media_sessions', saved);
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteMediaSession = useCallback(async (session: DecryptedMediaSession) => {
    const tombstone = await apiDeleteMediaSession(session.id, session.version);
    mapsRef.current.mediaSessions.delete(session.id);
    await persistSingle('media_sessions', tombstone);
  }, [persistSingle]);

  const saveRetrospective = useCallback<DataContextValue['saveRetrospective']>(async (input) => {
    if (!me || !vmkKey) throw new Error('Vault is locked');
    const payload = retrospectivePayloadSchema.parse(input.payload);
    const id = input.id ?? crypto.randomUUID();
    const encryptedPayload = await encryptJson(vmkKey, payload, recordAad(me.userId, 'retrospectives', id, keyVersion));
    const saved = await apiUpsertRetrospective(input.periodType, input.periodKey, {
      id,
      keyVersion,
      ...(input.expectedVersion ? { expectedVersion: input.expectedVersion } : {}),
      encryptedPayload,
    });
    const next: DecryptedRetrospective = {
      id: saved.id,
      periodType: saved.periodType,
      periodKey: saved.periodKey,
      occurredYear: saved.occurredYear,
      version: saved.version,
      keyVersion: saved.keyVersion,
      payload,
    };
    mapsRef.current.retrospectives.set(next.id, next);
    await persistSingle('retrospectives', saved);
    return next;
  }, [me, vmkKey, keyVersion, persistSingle]);

  const deleteRetrospective = useCallback(async (retro: DecryptedRetrospective) => {
    const tombstone = await apiDeleteRetrospective(retro.id, retro.version);
    mapsRef.current.retrospectives.delete(retro.id);
    await persistSingle('retrospectives', tombstone);
  }, [persistSingle]);

  const value = useMemo<DataContextValue>(
    () => ({
      eras, milestones, journalEntries, goals, goalCheckIns, habits, habitLogs, healthRecords,
      financeAccounts, financeCategories, financeTransactions, financeBudgets, financeNetWorth,
      trips, tripStops, mediaItems, mediaSessions, retrospectives,
      syncState, lastSyncedAt, syncError, syncNow,
      saveEra, deleteEra, saveMilestone, deleteMilestone,
      saveWeeklyJournal, deleteJournalEntry,
      saveGoal, deleteGoal, addGoalCheckIn,
      saveHabit, deleteHabit, setHabitLog,
      saveHealthRecord, deleteHealthRecord,
      createFinanceAccount, deleteFinanceAccount, createFinanceCategory, deleteFinanceCategory,
      saveFinanceTransaction, deleteFinanceTransaction,
      createFinanceBudget, deleteFinanceBudget, upsertFinanceNetWorth, deleteFinanceNetWorth,
      saveTrip, deleteTrip, saveTripStop, deleteTripStop, reorderTripStops,
      saveMediaItem, deleteMediaItem, addMediaSession, deleteMediaSession,
      saveRetrospective, deleteRetrospective,
    }),
    [
      eras, milestones, journalEntries, goals, goalCheckIns, habits, habitLogs, healthRecords,
      financeAccounts, financeCategories, financeTransactions, financeBudgets, financeNetWorth,
      trips, tripStops, mediaItems, mediaSessions, retrospectives,
      syncState, lastSyncedAt, syncError, syncNow,
      saveEra, deleteEra, saveMilestone, deleteMilestone,
      saveWeeklyJournal, deleteJournalEntry,
      saveGoal, deleteGoal, addGoalCheckIn,
      saveHabit, deleteHabit, setHabitLog,
      saveHealthRecord, deleteHealthRecord,
      createFinanceAccount, deleteFinanceAccount, createFinanceCategory, deleteFinanceCategory,
      saveFinanceTransaction, deleteFinanceTransaction,
      createFinanceBudget, deleteFinanceBudget, upsertFinanceNetWorth, deleteFinanceNetWorth,
      saveTrip, deleteTrip, saveTripStop, deleteTripStop, reorderTripStops,
      saveMediaItem, deleteMediaItem, addMediaSession, deleteMediaSession,
      saveRetrospective, deleteRetrospective,
    ],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
