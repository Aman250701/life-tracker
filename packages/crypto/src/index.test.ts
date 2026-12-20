import { describe, expect, it } from 'vitest';
import {
  AEAD_ALGORITHM,
  type AadContext,
  type Argon2idParams,
  base64UrlToBytes,
  buildAadString,
  bytesToBase64Url,
  decodeRecoveryKey,
  decryptJson,
  DEFAULT_ARGON2ID_PARAMS,
  deriveKekFromPassphrase,
  deriveRecoveryKek,
  encryptJson,
  ENVELOPE_VERSION,
  estimatePassphraseStrength,
  generateRecoveryKey,
  generateVaultMasterKeyBytes,
  importVmkKey,
  PASSWORD_KDF_ALGORITHM,
  randomBytes,
  RECORD_KDF_ALGORITHM,
  unwrapVmkBytes,
  unwrapVmkToKey,
  wrapVmk,
} from './index.js';

// Fast parameters solely to keep unit test runtime snappy; production uses DEFAULT_ARGON2ID_PARAMS.
const FAST_PARAMS: Argon2idParams = { m: 8192, t: 1, p: 1, outLen: 32 };

const USER_ID = '11111111-1111-4111-8111-111111111111';
const VMK_AAD: AadContext = {
  userId: USER_ID,
  tableName: 'user_key_envelopes',
  recordId: USER_ID,
  fieldName: 'encrypted_vmk',
  keyVersion: 1,
};
const RECOVERY_AAD: AadContext = {
  userId: USER_ID,
  tableName: 'user_key_envelopes',
  recordId: USER_ID,
  fieldName: 'recovery_encrypted_vmk',
  keyVersion: 1,
};
const RECORD_AAD: AadContext = {
  userId: USER_ID,
  tableName: 'journal_entries',
  recordId: '22222222-2222-4222-8222-222222222222',
  fieldName: 'encrypted_payload',
  keyVersion: 1,
};

describe('@life-tracker/crypto', () => {
  it('exposes expected protocol constants', () => {
    expect(ENVELOPE_VERSION).toBe(1);
    expect(AEAD_ALGORITHM).toBe('A256GCM');
    expect(RECORD_KDF_ALGORITHM).toBe('HKDF-SHA256');
    expect(PASSWORD_KDF_ALGORITHM).toBe('ARGON2ID');
    expect(DEFAULT_ARGON2ID_PARAMS).toEqual({
      m: 65536,
      t: 3,
      p: 1,
      outLen: 32,
    });
  });

  it('builds deterministic AAD strings and blocks delimiter injection', () => {
    expect(buildAadString(RECORD_AAD)).toBe(
      `lt-aad-v1|${USER_ID}|journal_entries|22222222-2222-4222-8222-222222222222|encrypted_payload|kv=1`,
    );
    expect(() =>
      buildAadString({ ...RECORD_AAD, userId: 'bad|id' }),
    ).toThrow('delimiter');
  });

  it('round-trips base64url including large buffers', () => {
    const empty = new Uint8Array(0);
    expect(base64UrlToBytes(bytesToBase64Url(empty))).toEqual(empty);

    const large = new Uint8Array(128 * 1024);
    for (let i = 0; i < large.length; i++) {
      large[i] = i % 251;
    }
    expect(base64UrlToBytes(bytesToBase64Url(large))).toEqual(large);
  });

  it('generates and decodes Crockford Base32 recovery keys tolerating formatting', () => {
    const rk = generateRecoveryKey();
    const raw = decodeRecoveryKey(rk);
    expect(raw.byteLength).toBe(32);

    const messy = rk.toLowerCase().replaceAll('-', ' ');
    expect(decodeRecoveryKey(messy)).toEqual(raw);

    expect(() => decodeRecoveryKey('SHORT-KEY')).toThrow();
    expect(() => decodeRecoveryKey(rk.slice(0, -1) + 'U')).toThrow();
  });

  it('rejects unsafe Argon2id KDF parameters (downgrade and DoS guards)', async () => {
    const salt = randomBytes(16);
    await expect(
      deriveKekFromPassphrase('strong passphrase test', salt, {
        m: 1024,
        t: 1,
        p: 1,
        outLen: 32,
      }),
    ).rejects.toThrow('bounds');
    await expect(
      deriveKekFromPassphrase('strong passphrase test', salt, {
        m: 512000,
        t: 1,
        p: 1,
        outLen: 32,
      }),
    ).rejects.toThrow('bounds');
  });

  it('performs full vault setup, unlock, encrypt/decrypt, and non-extractable VMK', async () => {
    const kdfSalt = randomBytes(32);
    const recoverySalt = randomBytes(32);
    const vmkBytes = generateVaultMasterKeyBytes();
    const recoveryKey = generateRecoveryKey();

    const kek = await deriveKekFromPassphrase('correct horse battery staple', kdfSalt, FAST_PARAMS);
    const rkek = await deriveRecoveryKek(recoveryKey, recoverySalt);

    const encryptedVmk = await wrapVmk(vmkBytes, kek, VMK_AAD);
    const recoveryEncryptedVmk = await wrapVmk(vmkBytes, rkek, RECOVERY_AAD);
    vmkBytes.fill(0);

    // Unlock via passphrase -> non-extractable HKDF CryptoKey
    const unlockedVmk = await unwrapVmkToKey(encryptedVmk, kek, VMK_AAD);
    expect(unlockedVmk.extractable).toBe(false);

    const payload = { title: 'Week 1', mood: 4, notes: 'Sensitive life note' };
    const env = await encryptJson(unlockedVmk, payload, RECORD_AAD);

    // Ciphertext must not contain plaintext substrings
    expect(JSON.stringify(env)).not.toContain('Sensitive life note');

    // Decrypt with passphrase-unwrapped VMK
    expect(await decryptJson(unlockedVmk, env, RECORD_AAD)).toEqual(payload);

    // Decrypt with recovery-key-unwrapped VMK
    const recoveredVmk = await unwrapVmkToKey(recoveryEncryptedVmk, rkek, RECOVERY_AAD);
    expect(await decryptJson(recoveredVmk, env, RECORD_AAD)).toEqual(payload);
  });

  it('supports passphrase and recovery-key rotation without re-encrypting records', async () => {
    const salt1 = randomBytes(32);
    const salt2 = randomBytes(32);
    const rSalt1 = randomBytes(32);
    const rSalt2 = randomBytes(32);

    const vmkBytes = generateVaultMasterKeyBytes();
    const oldKek = await deriveKekFromPassphrase('old-vault-passphrase-123', salt1, FAST_PARAMS);
    const oldRk = generateRecoveryKey();
    const oldRkek = await deriveRecoveryKek(oldRk, rSalt1);

    const envVmk1 = await wrapVmk(vmkBytes, oldKek, VMK_AAD);
    const vmkKey = await importVmkKey(vmkBytes);
    vmkBytes.fill(0);

    const recordEnv = await encryptJson(vmkKey, { secret: 'stays readable' }, RECORD_AAD);

    // Rotate passphrase
    const unwrapped = await unwrapVmkBytes(envVmk1, oldKek, VMK_AAD);
    const newKek = await deriveKekFromPassphrase('new-vault-passphrase-456', salt2, FAST_PARAMS);
    const envVmk2 = await wrapVmk(unwrapped, newKek, VMK_AAD);

    // Rotate recovery key
    const newRk = generateRecoveryKey();
    const newRkek = await deriveRecoveryKek(newRk, rSalt2);
    const envRec2 = await wrapVmk(unwrapped, newRkek, RECOVERY_AAD);
    unwrapped.fill(0);

    // Old passphrase cannot unwrap new envelope
    await expect(unwrapVmkToKey(envVmk2, oldKek, VMK_AAD)).rejects.toThrow();
    // Old recovery key cannot unwrap new recovery envelope
    await expect(unwrapVmkToKey(envRec2, oldRkek, RECOVERY_AAD)).rejects.toThrow();

    // Both new passphrase and new recovery key decrypt original record
    const fromNewPw = await unwrapVmkToKey(envVmk2, newKek, VMK_AAD);
    const fromNewRk = await unwrapVmkToKey(envRec2, newRkek, RECOVERY_AAD);
    expect(await decryptJson(fromNewPw, recordEnv, RECORD_AAD)).toEqual({
      secret: 'stays readable',
    });
    expect(await decryptJson(fromNewRk, recordEnv, RECORD_AAD)).toEqual({
      secret: 'stays readable',
    });
  });

  it('rejects tampered ciphertext, wrong passphrase, and swapped AAD contexts', async () => {
    const salt = randomBytes(32);
    const vmkBytes = generateVaultMasterKeyBytes();
    const vmkKey = await importVmkKey(vmkBytes);
    const kek = await deriveKekFromPassphrase('right-passphrase-abc', salt, FAST_PARAMS);
    const wrongKek = await deriveKekFromPassphrase('wrong-passphrase-xyz', salt, FAST_PARAMS);
    const envVmk = await wrapVmk(vmkBytes, kek, VMK_AAD);
    vmkBytes.fill(0);

    await expect(unwrapVmkToKey(envVmk, wrongKek, VMK_AAD)).rejects.toThrow();

    const env = await encryptJson(vmkKey, { amountMinor: 50000 }, RECORD_AAD);

    // Flip 1 byte in ciphertext
    const ctBytes = base64UrlToBytes(env.ct);
    ctBytes[0] = (ctBytes[0] ?? 0) ^ 0xff;
    await expect(
      decryptJson(vmkKey, { ...env, ct: bytesToBase64Url(ctBytes) }, RECORD_AAD),
    ).rejects.toThrow();

    // Swap userId / tableName / recordId / fieldName / keyVersion
    await expect(
      decryptJson(vmkKey, env, { ...RECORD_AAD, userId: 'other-user' }),
    ).rejects.toThrow();
    await expect(
      decryptJson(vmkKey, env, { ...RECORD_AAD, tableName: 'health_records' }),
    ).rejects.toThrow();
    await expect(
      decryptJson(vmkKey, env, { ...RECORD_AAD, recordId: 'other-record' }),
    ).rejects.toThrow();
    await expect(
      decryptJson(vmkKey, env, { ...RECORD_AAD, fieldName: 'other_field' }),
    ).rejects.toThrow();
    await expect(
      decryptJson(vmkKey, env, { ...RECORD_AAD, keyVersion: 2 }),
    ).rejects.toThrow();
  });

  it('scores passphrase strength accurately', () => {
    expect(estimatePassphraseStrength('short').score).toBe(0);
    expect(estimatePassphraseStrength('My-Secure-Life-Vault-2026!').score).toBeGreaterThanOrEqual(3);
  });
});
