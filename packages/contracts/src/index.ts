import { z } from 'zod';

/**
 * Versioned client-side ciphertext envelope stored in PostgreSQL JSONB columns.
 * Strict validation rejects accidental plaintext keys before persistence.
 */
export const ciphertextEnvelopeV1Schema = z
  .object({
    v: z.literal(1),
    alg: z.literal('A256GCM'),
    kdf: z.literal('HKDF-SHA256'),
    kv: z.number().int().positive(),
    salt: z.string().min(16).max(128),
    iv: z.string().min(12).max(64),
    ct: z.string().min(16),
  })
  .strict();

export type CiphertextEnvelopeV1 = z.infer<typeof ciphertextEnvelopeV1Schema>;

/**
 * Safe bounds for Argon2id parameters stored per user in `user_key_envelopes`.
 * Protects clients against server-supplied DoS (excessive memory) or downgrade.
 */
export const argon2idParamsSchema = z
  .object({
    m: z.number().int().min(8192).max(262144),
    t: z.number().int().min(1).max(10),
    p: z.number().int().min(1).max(4),
    outLen: z.literal(32),
  })
  .strict();

export type Argon2idParams = z.infer<typeof argon2idParamsSchema>;

export const datePrecisionSchema = z.enum([
  'EXACT',
  'MONTH',
  'YEAR',
  'DECADE',
  'UNKNOWN',
]);
export type DatePrecision = z.infer<typeof datePrecisionSchema>;

export const journalPeriodTypeSchema = z.enum(['WEEKLY', 'DAILY', 'AD_HOC']);
export type JournalPeriodType = z.infer<typeof journalPeriodTypeSchema>;

export const goalGranularitySchema = z.enum([
  'YEARLY',
  'MONTHLY',
  'WEEKLY',
  'DAILY',
]);
export type GoalGranularity = z.infer<typeof goalGranularitySchema>;

export const retrospectivePeriodTypeSchema = z.enum(['MONTHLY', 'YEARLY']);
export type RetrospectivePeriodType = z.infer<
  typeof retrospectivePeriodTypeSchema
>;

export const gridModeSchema = z.enum(['birthday_52', 'iso_calendar']);
export type GridMode = z.infer<typeof gridModeSchema>;

export const unitSystemSchema = z.enum(['metric', 'imperial']);
export type UnitSystem = z.infer<typeof unitSystemSchema>;

export const weekStartDaySchema = z.enum(['mon', 'sun']);
export type WeekStartDay = z.infer<typeof weekStartDaySchema>;

export const auditEventTypeSchema = z.enum([
  'VAULT_CREATED',
  'PASSPHRASE_ROTATED',
  'RECOVERY_KEY_ROTATED',
  'RECOVERY_USED',
  'VMK_REKEY_COMPLETED',
  'ENCRYPTED_EXPORT_CREATED',
  'PLAINTEXT_EXPORT_CONFIRMED',
  'ACCOUNT_DELETE_REQUESTED',
]);
export type AuditEventType = z.infer<typeof auditEventTypeSchema>;

export const PERIOD_KEY_PATTERNS = {
  year: /^\d{4}$/,
  month: /^\d{4}-(0[1-9]|1[0-2])$/,
  isoWeek: /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/,
  day: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
} as const;

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,31}$/;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    USERNAME_PATTERN,
    'Username must be 3-32 characters (letters, numbers, _ or -)',
  );

export const signupPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters');

export const DEFAULT_USER_PREFERENCES = {
  currency: 'INR',
  units: 'metric' as UnitSystem,
  gridMode: 'birthday_52' as GridMode,
  weekStartDay: 'mon' as WeekStartDay,
  horizonYears: 85,
  autoLockMinutes: 15,
} as const;

/**
 * Decrypted shape of `user_profiles.encrypted_profile`. Never sent plaintext to API.
 */
export const profilePayloadSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  birthDate: z
    .string()
    .regex(PERIOD_KEY_PATTERNS.day, 'Use YYYY-MM-DD format')
    .nullable(),
  horizonYears: z.number().int().min(10).max(120),
  timezone: z.string().min(1).max(64),
  weekStartDay: weekStartDaySchema,
  gridMode: gridModeSchema,
  baseCurrency: z.string().trim().length(3).toUpperCase(),
  units: unitSystemSchema,
  autoLockMinutes: z.number().int().min(1).max(120),
});
export type ProfilePayload = z.infer<typeof profilePayloadSchema>;

export const authSessionResponseSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number().int().positive(),
});
export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;

export const refreshResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number().int().positive(),
});
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;

export const meResponseSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  encryptedProfile: ciphertextEnvelopeV1Schema.nullable(),
  profileVersion: z.number().int().positive(),
  keyVersion: z.number().int().positive(),
  vaultConfigured: z.boolean(),
  linkedProviders: z.array(z.string()),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const vaultEnvelopeResponseSchema = z.object({
  keyVersion: z.number().int().positive(),
  kdfAlgorithm: z.literal('ARGON2ID'),
  kdfParams: argon2idParamsSchema,
  kdfSalt: z.string().min(16).max(128),
  encryptedVmk: ciphertextEnvelopeV1Schema,
  recoveryKdfSalt: z.string().min(16).max(128).nullable(),
  recoveryEncryptedVmk: ciphertextEnvelopeV1Schema.nullable(),
  recoveryEnabled: z.boolean(),
});
export type VaultEnvelopeResponse = z.infer<typeof vaultEnvelopeResponseSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  db: z.enum(['ok', 'unavailable', 'unconfigured']),
  service: z.string(),
  version: z.string(),
  timestamp: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: Record<string, unknown>;
  };
}

// ---------------------------------------------------------------------------
// Milestone M2: Life Eras, Milestones & Delta Sync
// ---------------------------------------------------------------------------

export const lifeEraPayloadSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().max(1000).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use #RRGGBB hex color'),
  startDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, 'Use YYYY, YYYY-MM, or YYYY-MM-DD'),
  endDate: z
    .string()
    .regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, 'Use YYYY, YYYY-MM, or YYYY-MM-DD')
    .nullable()
    .optional(),
  location: z.string().max(120).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
});
export type LifeEraPayload = z.infer<typeof lifeEraPayloadSchema>;

export const lifeMilestonePayloadSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional(),
  exactDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).nullable().optional(),
  category: z.string().trim().min(1).max(40),
  importance: z.number().int().min(1).max(5),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use #RRGGBB hex color'),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
  links: z.array(z.string().max(120)).max(20).optional(),
});
export type LifeMilestonePayload = z.infer<typeof lifeMilestonePayloadSchema>;

export const lifeEraRecordSchema = z.object({
  id: z.string().uuid(),
  startYear: z.number().int(),
  endYear: z.number().int().nullable(),
  datePrecision: datePrecisionSchema,
  sortOrder: z.number().int(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type LifeEraRecord = z.infer<typeof lifeEraRecordSchema>;

export const lifeMilestoneRecordSchema = z.object({
  id: z.string().uuid(),
  periodKey: z.string().min(4).max(16),
  occurredYear: z.number().int(),
  datePrecision: datePrecisionSchema,
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type LifeMilestoneRecord = z.infer<typeof lifeMilestoneRecordSchema>;

export const SYNCABLE_ENTITIES = [
  'life_eras',
  'life_milestones',
  'journal_entries',
  'goals',
  'goal_check_ins',
  'habits',
  'habit_logs',
  'health_records',
  'finance_accounts',
  'finance_categories',
  'finance_transactions',
  'finance_budgets',
  'finance_net_worth_snapshots',
  'trips',
  'trip_stops',
  'media_items',
  'media_sessions',
  'retrospectives',
] as const;
export type SyncableEntity = (typeof SYNCABLE_ENTITIES)[number];

// ---------------------------------------------------------------------------
// Milestone M3: Historical Weekly Journal
// ---------------------------------------------------------------------------

export const journalEntryPayloadSchema = z.object({
  title: z.string().trim().max(160),
  bodyMarkdown: z.string().max(100_000),
  moodScore: z.number().int().min(1).max(5).nullable(),
  energyScore: z.number().int().min(1).max(5).nullable(),
  highlights: z.array(z.string().trim().min(1).max(300)).max(20),
  lowlights: z.array(z.string().trim().min(1).max(300)).max(20),
  gratitude: z.array(z.string().trim().min(1).max(300)).max(20),
  location: z.string().trim().max(120).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(20),
  weekStartDate: z.string().regex(PERIOD_KEY_PATTERNS.day).optional(),
  weekEndDate: z.string().regex(PERIOD_KEY_PATTERNS.day).optional(),
  wordCount: z.number().int().min(0),
  links: z.array(z.string().max(120)).max(20).optional(),
});
export type JournalEntryPayload = z.infer<typeof journalEntryPayloadSchema>;

export const journalEntryRecordSchema = z.object({
  id: z.string().uuid(),
  periodType: journalPeriodTypeSchema,
  periodKey: z.string().min(4).max(16),
  occurredYear: z.number().int(),
  datePrecision: datePrecisionSchema,
  isBackfilled: z.boolean(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type JournalEntryRecord = z.infer<typeof journalEntryRecordSchema>;

// ---------------------------------------------------------------------------
// Milestone M4: Cascading Goals & Habit Tracker
// ---------------------------------------------------------------------------

export const goalStatusSchema = z.enum([
  'ACTIVE',
  'COMPLETED',
  'ARCHIVED',
  'DROPPED',
]);
export type GoalStatus = z.infer<typeof goalStatusSchema>;

export const goalPayloadSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().max(2000).optional(),
  status: goalStatusSchema,
  progressPct: z.number().min(0).max(100),
  targetValue: z.number().finite().positive().nullable().optional(),
  currentValue: z.number().finite().min(0).nullable().optional(),
  unit: z.string().trim().max(24).optional(),
  lifeArea: z.string().trim().max(40).optional(),
  priority: z.number().int().min(1).max(5),
  dueDate: z.string().regex(PERIOD_KEY_PATTERNS.day).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
});
export type GoalPayload = z.infer<typeof goalPayloadSchema>;

export const goalRecordSchema = z.object({
  id: z.string().uuid(),
  parentGoalId: z.string().uuid().nullable(),
  granularity: goalGranularitySchema,
  periodKey: z.string().min(4).max(16),
  occurredYear: z.number().int(),
  sortOrder: z.number().int(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type GoalRecord = z.infer<typeof goalRecordSchema>;

export const goalCheckInPayloadSchema = z.object({
  value: z.number().finite().nullable().optional(),
  progressPct: z.number().min(0).max(100).optional(),
  note: z.string().max(1000).optional(),
  recordedAt: z.string().min(4).max(40).optional(),
});
export type GoalCheckInPayload = z.infer<typeof goalCheckInPayloadSchema>;

export const goalCheckInRecordSchema = z.object({
  id: z.string().uuid(),
  goalId: z.string().uuid(),
  periodKey: z.string().min(4).max(16),
  occurredYear: z.number().int(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type GoalCheckInRecord = z.infer<typeof goalCheckInRecordSchema>;

export const habitFrequencyTypeSchema = z.enum([
  'daily',
  'weekly_count',
  'specific_days',
]);
export type HabitFrequencyType = z.infer<typeof habitFrequencyTypeSchema>;

export const habitPayloadSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).optional(),
  frequencyType: habitFrequencyTypeSchema,
  targetCount: z.number().int().min(1).max(100),
  targetDays: z.array(z.number().int().min(0).max(6)).max(7).optional(), // 0=Sun..6=Sat
  unit: z.string().trim().max(24).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  lifeArea: z.string().trim().max(40).optional(),
  startDate: z.string().regex(PERIOD_KEY_PATTERNS.day).optional(),
});
export type HabitPayload = z.infer<typeof habitPayloadSchema>;

export const habitRecordSchema = z.object({
  id: z.string().uuid(),
  sortOrder: z.number().int(),
  isArchived: z.boolean(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type HabitRecord = z.infer<typeof habitRecordSchema>;

export const habitLogStatusSchema = z.enum([
  'done',
  'partial',
  'skipped',
  'missed',
]);
export type HabitLogStatus = z.infer<typeof habitLogStatusSchema>;

export const habitLogPayloadSchema = z.object({
  status: habitLogStatusSchema,
  value: z.number().finite().min(0).nullable().optional(),
  note: z.string().max(500).optional(),
});
export type HabitLogPayload = z.infer<typeof habitLogPayloadSchema>;

export const habitLogRecordSchema = z.object({
  id: z.string().uuid(),
  habitId: z.string().uuid(),
  periodKey: z.string().regex(PERIOD_KEY_PATTERNS.day),
  occurredYear: z.number().int(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type HabitLogRecord = z.infer<typeof habitLogRecordSchema>;

// ---------------------------------------------------------------------------
// Milestone M5: Health Records & Measurements
// ---------------------------------------------------------------------------

export const healthRecordKindSchema = z.enum([
  'vital',
  'body',
  'lab',
  'workout',
  'sleep',
  'medical_event',
  'medication',
  'appointment',
]);
export type HealthRecordKind = z.infer<typeof healthRecordKindSchema>;

export const healthRecordPayloadSchema = z.object({
  kind: healthRecordKindSchema,
  label: z.string().trim().min(1).max(120),
  metricCode: z.string().trim().max(40).optional(),
  value: z.number().finite().nullable().optional(),
  unit: z.string().trim().max(24).optional(),
  systolic: z.number().int().min(40).max(300).nullable().optional(),
  diastolic: z.number().int().min(20).max(200).nullable().optional(),
  refRange: z.string().trim().max(60).optional(),
  provider: z.string().trim().max(120).optional(),
  notes: z.string().max(2000).optional(),
  exactDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
});
export type HealthRecordPayload = z.infer<typeof healthRecordPayloadSchema>;

export const healthRecordSchema = z.object({
  id: z.string().uuid(),
  periodKey: z.string().min(4).max(16),
  occurredYear: z.number().int(),
  datePrecision: datePrecisionSchema,
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type HealthRecordItem = z.infer<typeof healthRecordSchema>;

// ---------------------------------------------------------------------------
// Milestone M6: Personal Finance Tracking (integer minor units)
// ---------------------------------------------------------------------------

export const financeAccountTypeSchema = z.enum([
  'checking',
  'savings',
  'credit',
  'cash',
  'investment',
  'loan',
]);
export type FinanceAccountType = z.infer<typeof financeAccountTypeSchema>;

export const financeAccountPayloadSchema = z.object({
  name: z.string().trim().min(1).max(80),
  institution: z.string().trim().max(80).optional(),
  type: financeAccountTypeSchema,
  currency: z.string().trim().length(3).toUpperCase(),
  openingBalanceMinor: z.number().int(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  notes: z.string().max(500).optional(),
});
export type FinanceAccountPayload = z.infer<typeof financeAccountPayloadSchema>;

export const financeAccountRecordSchema = z.object({
  id: z.string().uuid(),
  isArchived: z.boolean(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type FinanceAccountRecord = z.infer<typeof financeAccountRecordSchema>;

export const financeCategoryKindSchema = z.enum(['income', 'expense', 'transfer']);
export const financeCategoryPayloadSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: financeCategoryKindSchema,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export type FinanceCategoryPayload = z.infer<typeof financeCategoryPayloadSchema>;

export const financeCategoryRecordSchema = financeAccountRecordSchema;
export type FinanceCategoryRecord = z.infer<typeof financeCategoryRecordSchema>;

export const financeTransactionPayloadSchema = z.object({
  accountId: z.string().uuid().nullable().optional(),
  toAccountId: z.string().uuid().nullable().optional(),
  type: financeCategoryKindSchema,
  amountMinor: z.number().int().positive(),
  currency: z.string().trim().length(3).toUpperCase(),
  categoryId: z.string().uuid().nullable().optional(),
  merchant: z.string().trim().max(120).optional(),
  description: z.string().max(500).optional(),
  exactDate: z.string().regex(PERIOD_KEY_PATTERNS.day).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
});
export type FinanceTransactionPayload = z.infer<typeof financeTransactionPayloadSchema>;

export const financeTransactionRecordSchema = z.object({
  id: z.string().uuid(),
  periodKey: z.string().regex(PERIOD_KEY_PATTERNS.month),
  occurredYear: z.number().int(),
  datePrecision: datePrecisionSchema,
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type FinanceTransactionRecord = z.infer<typeof financeTransactionRecordSchema>;

export const financeBudgetPayloadSchema = z.object({
  categoryId: z.string().uuid().nullable().optional(),
  label: z.string().trim().min(1).max(80),
  limitMinor: z.number().int().positive(),
  currency: z.string().trim().length(3).toUpperCase(),
  notes: z.string().max(300).optional(),
});
export type FinanceBudgetPayload = z.infer<typeof financeBudgetPayloadSchema>;

export const financeBudgetRecordSchema = z.object({
  id: z.string().uuid(),
  periodKey: z.string().min(4).max(7),
  occurredYear: z.number().int(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type FinanceBudgetRecord = z.infer<typeof financeBudgetRecordSchema>;

export const financeNetWorthPayloadSchema = z.object({
  totalAssetsMinor: z.number().int().min(0),
  totalLiabilitiesMinor: z.number().int().min(0),
  netWorthMinor: z.number().int(),
  currency: z.string().trim().length(3).toUpperCase(),
  notes: z.string().max(500).optional(),
});
export type FinanceNetWorthPayload = z.infer<typeof financeNetWorthPayloadSchema>;

export const financeNetWorthRecordSchema = financeBudgetRecordSchema;
export type FinanceNetWorthRecord = z.infer<typeof financeNetWorthRecordSchema>;

// ---------------------------------------------------------------------------
// Milestone M7: Travel History & Interactive Maps
// ---------------------------------------------------------------------------

export const transportModeSchema = z.enum([
  'flight',
  'train',
  'car',
  'bus',
  'ship',
  'bike',
  'walk',
  'other',
]);
export type TransportMode = z.infer<typeof transportModeSchema>;

export const tripPayloadSchema = z.object({
  title: z.string().trim().min(1).max(120),
  startDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/),
  endDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).nullable(),
  summary: z.string().max(4000).optional(),
  companions: z.string().max(240).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#10b981'),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
  budgetMinor: z.number().int().min(0).nullable().optional(),
  currency: z.string().trim().length(3).toUpperCase().optional(),
});
export type TripPayload = z.infer<typeof tripPayloadSchema>;

export const tripRecordSchema = z.object({
  id: z.string().uuid(),
  periodKey: z.string().min(4).max(7),
  occurredYear: z.number().int(),
  datePrecision: datePrecisionSchema,
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type TripRecord = z.infer<typeof tripRecordSchema>;

export const tripStopPayloadSchema = z.object({
  placeName: z.string().trim().min(1).max(120),
  city: z.string().trim().max(120).optional(),
  region: z.string().trim().max(120).optional(),
  countryCode: z.string().trim().length(2).toUpperCase(),
  countryName: z.string().trim().min(1).max(100),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  arrivalDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).nullable().optional(),
  departureDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).nullable().optional(),
  transportMode: transportModeSchema.default('flight'),
  notes: z.string().max(2000).optional(),
});
export type TripStopPayload = z.infer<typeof tripStopPayloadSchema>;

export const tripStopRecordSchema = z.object({
  id: z.string().uuid(),
  tripId: z.string().uuid(),
  stopOrder: z.number().int().min(0),
  occurredYear: z.number().int(),
  datePrecision: datePrecisionSchema,
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type TripStopRecord = z.infer<typeof tripStopRecordSchema>;

// ---------------------------------------------------------------------------
// Milestone M8: Books, Movies, Learning & Personal Experiences
// ---------------------------------------------------------------------------

export const mediaKindSchema = z.enum([
  'book',
  'movie',
  'show',
  'course',
  'podcast',
  'article',
  'experience',
  'other',
]);
export type MediaKind = z.infer<typeof mediaKindSchema>;

export const mediaStatusSchema = z.enum([
  'planned',
  'in_progress',
  'completed',
  'paused',
  'dropped',
]);
export type MediaStatus = z.infer<typeof mediaStatusSchema>;

export const mediaItemPayloadSchema = z.object({
  kind: mediaKindSchema,
  title: z.string().trim().min(1).max(160),
  creator: z.string().trim().max(120).optional(),
  status: mediaStatusSchema.default('planned'),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  progressCurrent: z.number().finite().min(0).nullable().optional(),
  progressTotal: z.number().finite().min(0).nullable().optional(),
  progressUnit: z.string().trim().max(24).optional(),
  startedDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).nullable().optional(),
  finishedDate: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).nullable().optional(),
  url: z.string().trim().max(500).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
  takeaways: z.string().max(4000).optional(),
  quotes: z.string().max(4000).optional(),
  notes: z.string().max(4000).optional(),
});
export type MediaItemPayload = z.infer<typeof mediaItemPayloadSchema>;

export const mediaItemRecordSchema = z.object({
  id: z.string().uuid(),
  occurredYear: z.number().int().nullable(),
  datePrecision: datePrecisionSchema,
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type MediaItemRecord = z.infer<typeof mediaItemRecordSchema>;

export const mediaSessionPayloadSchema = z.object({
  date: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).optional(),
  durationMinutes: z.number().int().min(0).max(2400).nullable().optional(),
  progressDelta: z.number().finite().min(0).nullable().optional(),
  note: z.string().max(1000).optional(),
});
export type MediaSessionPayload = z.infer<typeof mediaSessionPayloadSchema>;

export const mediaSessionRecordSchema = z.object({
  id: z.string().uuid(),
  mediaItemId: z.string().uuid(),
  periodKey: z.string().min(4).max(10),
  occurredYear: z.number().int(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type MediaSessionRecord = z.infer<typeof mediaSessionRecordSchema>;

// ---------------------------------------------------------------------------
// Milestone M9: Monthly & Yearly Retrospectives
// ---------------------------------------------------------------------------

export const retrospectivePayloadSchema = z.object({
  title: z.string().trim().max(160),
  summaryMarkdown: z.string().max(100_000),
  rating: z.number().int().min(1).max(5).nullable(),
  wins: z.array(z.string().trim().min(1).max(300)).max(30),
  challenges: z.array(z.string().trim().min(1).max(300)).max(30),
  lessons: z.array(z.string().trim().min(1).max(300)).max(30),
  gratitude: z.array(z.string().trim().min(1).max(300)).max(30),
  topMemories: z.array(z.string().trim().min(1).max(300)).max(30),
  intentions: z.array(z.string().trim().min(1).max(300)).max(30),
  statsSnapshot: z
    .object({
      journalWeeks: z.number().int().min(0),
      avgMood: z.number().nullable(),
      habitsDone: z.number().int().min(0),
      goalsCompleted: z.number().int().min(0),
      goalsTotal: z.number().int().min(0),
      incomeMinor: z.number().int(),
      expenseMinor: z.number().int(),
      netMinor: z.number().int(),
      tripsCount: z.number().int().min(0),
      countriesVisited: z.number().int().min(0),
      mediaCompleted: z.number().int().min(0),
    })
    .optional(),
});
export type RetrospectivePayload = z.infer<typeof retrospectivePayloadSchema>;

export const retrospectiveRecordSchema = z.object({
  id: z.string().uuid(),
  periodType: retrospectivePeriodTypeSchema,
  periodKey: z.string().min(4).max(7),
  occurredYear: z.number().int(),
  encryptedPayload: ciphertextEnvelopeV1Schema,
  keyVersion: z.number().int().positive(),
  version: z.number().int().positive(),
  syncSeq: z.string(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type RetrospectiveRecord = z.infer<typeof retrospectiveRecordSchema>;

export const syncResponseSchema = z.object({
  changes: z.object({
    life_eras: z.array(lifeEraRecordSchema).optional(),
    life_milestones: z.array(lifeMilestoneRecordSchema).optional(),
    journal_entries: z.array(journalEntryRecordSchema).optional(),
    goals: z.array(goalRecordSchema).optional(),
    goal_check_ins: z.array(goalCheckInRecordSchema).optional(),
    habits: z.array(habitRecordSchema).optional(),
    habit_logs: z.array(habitLogRecordSchema).optional(),
    health_records: z.array(healthRecordSchema).optional(),
    finance_accounts: z.array(financeAccountRecordSchema).optional(),
    finance_categories: z.array(financeCategoryRecordSchema).optional(),
    finance_transactions: z.array(financeTransactionRecordSchema).optional(),
    finance_budgets: z.array(financeBudgetRecordSchema).optional(),
    finance_net_worth_snapshots: z.array(financeNetWorthRecordSchema).optional(),
    trips: z.array(tripRecordSchema).optional(),
    trip_stops: z.array(tripStopRecordSchema).optional(),
    media_items: z.array(mediaItemRecordSchema).optional(),
    media_sessions: z.array(mediaSessionRecordSchema).optional(),
    retrospectives: z.array(retrospectiveRecordSchema).optional(),
  }),
  nextCursor: z.string(),
  hasMore: z.boolean(),
});
export type SyncResponse = z.infer<typeof syncResponseSchema>;

export * from './life-grid.js';
export * from './finance.js';
export * from './travel.js';
