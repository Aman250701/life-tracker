import { describe, expect, it } from 'vitest';
import {
  AEAD_ALGORITHM,
  buildAadString,
  DEFAULT_ARGON2ID_PARAMS,
  ENVELOPE_VERSION,
  PASSWORD_KDF_ALGORITHM,
  RECORD_KDF_ALGORITHM,
} from './index.js';

describe('@life-tracker/crypto constants & AAD', () => {
  it('exposes expected protocol constants', () => {
    expect(ENVELOPE_VERSION).toBe(1);
    expect(AEAD_ALGORITHM).toBe('A256GCM');
    expect(RECORD_KDF_ALGORITHM).toBe('HKDF-SHA256');
    expect(PASSWORD_KDF_ALGORITHM).toBe('ARGON2ID');
    expect(DEFAULT_ARGON2ID_PARAMS.outLen).toBe(32);
  });

  it('builds deterministic AAD strings', () => {
    expect(
      buildAadString({
        userId: 'user-1',
        tableName: 'journal_entries',
        recordId: 'rec-99',
        fieldName: 'encrypted_payload',
        keyVersion: 1,
      }),
    ).toBe('lt-aad-v1|user-1|journal_entries|rec-99|encrypted_payload|kv=1');
  });

  it('rejects delimiter injection inside AAD segments', () => {
    expect(() =>
      buildAadString({
        userId: 'user-1|evil',
        tableName: 'journal_entries',
        recordId: 'rec-99',
        fieldName: 'encrypted_payload',
        keyVersion: 1,
      }),
    ).toThrow('delimiter');
  });
});
