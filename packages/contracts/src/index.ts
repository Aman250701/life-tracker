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

export const syncResponseSchema = z.object({
  changes: z.object({
    life_eras: z.array(lifeEraRecordSchema).optional(),
    life_milestones: z.array(lifeMilestoneRecordSchema).optional(),
    journal_entries: z.array(journalEntryRecordSchema).optional(),
  }),
  nextCursor: z.string(),
  hasMore: z.boolean(),
});
export type SyncResponse = z.infer<typeof syncResponseSchema>;

export * from './life-grid.js';
