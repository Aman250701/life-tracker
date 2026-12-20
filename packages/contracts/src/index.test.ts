import { describe, expect, it } from 'vitest';
import {
  argon2idParamsSchema,
  ciphertextEnvelopeV1Schema,
  DEFAULT_USER_PREFERENCES,
  PERIOD_KEY_PATTERNS,
  profilePayloadSchema,
  usernameSchema,
} from './index.js';

describe('@life-tracker/contracts', () => {
  it('accepts a valid v1 ciphertext envelope', () => {
    const parsed = ciphertextEnvelopeV1Schema.safeParse({
      v: 1,
      alg: 'A256GCM',
      kdf: 'HKDF-SHA256',
      kv: 1,
      salt: 'AAAAAAAAAAAAAAAAAAAAAA',
      iv: 'BBBBBBBBBBBBBBBB',
      ct: 'CCCCCCCCCCCCCCCCCCCCCCCC',
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects unknown plaintext keys inside an envelope', () => {
    const parsed = ciphertextEnvelopeV1Schema.safeParse({
      v: 1,
      alg: 'A256GCM',
      kdf: 'HKDF-SHA256',
      kv: 1,
      salt: 'AAAAAAAAAAAAAAAAAAAAAA',
      iv: 'BBBBBBBBBBBBBBBB',
      ct: 'CCCCCCCCCCCCCCCCCCCCCCCC',
      title: 'Accidental plaintext leak',
    });

    expect(parsed.success).toBe(false);
  });

  it('enforces safe Argon2id parameter bounds', () => {
    expect(
      argon2idParamsSchema.safeParse({ m: 65536, t: 3, p: 1, outLen: 32 }).success,
    ).toBe(true);
    expect(
      argon2idParamsSchema.safeParse({ m: 1024, t: 1, p: 1, outLen: 32 }).success,
    ).toBe(false);
    expect(
      argon2idParamsSchema.safeParse({ m: 9999999, t: 3, p: 1, outLen: 32 }).success,
    ).toBe(false);
  });

  it('normalizes and validates usernames', () => {
    expect(usernameSchema.parse('  Aman_25  ')).toBe('aman_25');
    expect(usernameSchema.safeParse('ab').success).toBe(false);
    expect(usernameSchema.safeParse('bad user!').success).toBe(false);
  });

  it('validates canonical period keys and profile payload', () => {
    expect(PERIOD_KEY_PATTERNS.year.test('2026')).toBe(true);
    expect(PERIOD_KEY_PATTERNS.month.test('2026-12')).toBe(true);
    expect(PERIOD_KEY_PATTERNS.month.test('2026-13')).toBe(false);
    expect(PERIOD_KEY_PATTERNS.isoWeek.test('2026-W51')).toBe(true);
    expect(PERIOD_KEY_PATTERNS.isoWeek.test('2026-W54')).toBe(false);
    expect(PERIOD_KEY_PATTERNS.day.test('2026-12-20')).toBe(true);

    expect(
      profilePayloadSchema.safeParse({
        displayName: 'Aman',
        birthDate: '2001-07-25',
        horizonYears: 85,
        timezone: 'Asia/Kolkata',
        weekStartDay: 'mon',
        gridMode: 'birthday_52',
        baseCurrency: 'inr',
        units: 'metric',
        autoLockMinutes: 15,
      }).success,
    ).toBe(true);
  });

  it('uses approved defaults', () => {
    expect(DEFAULT_USER_PREFERENCES.currency).toBe('INR');
    expect(DEFAULT_USER_PREFERENCES.units).toBe('metric');
    expect(DEFAULT_USER_PREFERENCES.gridMode).toBe('birthday_52');
  });
});
