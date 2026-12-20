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

export const PERIOD_KEY_PATTERNS = {
  year: /^\d{4}$/,
  month: /^\d{4}-(0[1-9]|1[0-2])$/,
  isoWeek: /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/,
  day: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
} as const;

export const DEFAULT_USER_PREFERENCES = {
  currency: 'INR',
  units: 'metric' as UnitSystem,
  gridMode: 'birthday_52' as GridMode,
  horizonYears: 85,
  autoLockMinutes: 15,
} as const;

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
