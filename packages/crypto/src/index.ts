import { argon2id } from 'hash-wasm';

/**
 * @life-tracker/crypto
 *
 * Client-side zero-knowledge cryptography core (Envelope v1).
 * Works identically in browsers (Web Crypto API + WASM) and Node.js 22+.
 *
 * Key Hierarchy:
 *   Passphrase  --Argon2id-->  KEK (AES-256-GCM, non-extractable)
 *   RecoveryKey --HKDF------>  Recovery KEK (AES-256-GCM, non-extractable)
 *   VMK (random 32B) wrapped by both KEK and Recovery KEK.
 *   After unlock, VMK is imported as a non-extractable HKDF CryptoKey in RAM.
 *   Every record write derives a unique AES-256-GCM subkey via HKDF-SHA256
 *   with a fresh 16B salt, 12B IV, and canonical AAD binding.
 */

export const ENVELOPE_VERSION = 1 as const;
export const AEAD_ALGORITHM = 'A256GCM' as const;
export const RECORD_KDF_ALGORITHM = 'HKDF-SHA256' as const;
export const PASSWORD_KDF_ALGORITHM = 'ARGON2ID' as const;

export interface Argon2idParams {
  m: number;
  t: number;
  p: number;
  outLen: 32;
}

export const DEFAULT_ARGON2ID_PARAMS: Argon2idParams = {
  m: 65536, // 64 MiB
  t: 3,
  p: 1,
  outLen: 32,
};

export interface CiphertextEnvelopeV1 {
  v: 1;
  alg: 'A256GCM';
  kdf: 'HKDF-SHA256';
  kv: number;
  salt: string;
  iv: string;
  ct: string;
}

export interface AadContext {
  userId: string;
  tableName: string;
  recordId: string;
  fieldName: string;
  keyVersion: number;
}

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_KEY_BYTES = 32;
const RECOVERY_KEY_CHARS = Math.ceil((RECOVERY_KEY_BYTES * 8) / 5); // 52

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is unavailable in this environment');
  }
  return subtle;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function randomBytes(length: number): Uint8Array {
  if (!Number.isInteger(length) || length <= 0 || length > 65536) {
    throw new Error('Invalid random byte length');
  }
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  if (typeof input !== 'string' || !/^[A-Za-z0-9_-]*$/.test(input)) {
    throw new Error('Invalid base64url string');
  }
  const padded = input.replaceAll('-', '+').replaceAll('_', '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function assertValidArgon2idParams(params: Argon2idParams): void {
  if (
    !Number.isInteger(params.m) ||
    params.m < 8192 ||
    params.m > 262144 ||
    !Number.isInteger(params.t) ||
    params.t < 1 ||
    params.t > 10 ||
    !Number.isInteger(params.p) ||
    params.p < 1 ||
    params.p > 4 ||
    params.outLen !== 32
  ) {
    throw new Error('Argon2id parameters are outside safe bounds');
  }
}

/**
 * Builds canonical Additional Authenticated Data (AAD) bound to each AES-256-GCM
 * tag to prevent cross-user, cross-table, cross-field, or cross-record swapping.
 */
export function buildAadString(ctx: AadContext): string {
  if (
    ctx.userId.includes('|') ||
    ctx.tableName.includes('|') ||
    ctx.recordId.includes('|') ||
    ctx.fieldName.includes('|')
  ) {
    throw new Error('AAD context segments must not contain delimiter "|"');
  }
  if (!Number.isInteger(ctx.keyVersion) || ctx.keyVersion <= 0) {
    throw new Error('AAD keyVersion must be a positive integer');
  }
  return `lt-aad-v1|${ctx.userId}|${ctx.tableName}|${ctx.recordId}|${ctx.fieldName}|kv=${ctx.keyVersion}`;
}

function buildRecordHkdfInfo(ctx: AadContext): Uint8Array {
  return encoder.encode(
    `lt-enc-v1:${ctx.tableName}:${ctx.fieldName}:${ctx.userId}:kv=${ctx.keyVersion}`,
  );
}

/**
 * Derives a non-extractable 256-bit AES-GCM KEK from the user's Vault Passphrase
 * using Argon2id (WASM). Raw derived key material is wiped in `finally`.
 */
export async function deriveKekFromPassphrase(
  passphrase: string,
  salt: Uint8Array,
  params: Argon2idParams = DEFAULT_ARGON2ID_PARAMS,
): Promise<CryptoKey> {
  if (passphrase.length === 0) {
    throw new Error('Passphrase must not be empty');
  }
  if (salt.byteLength < 16) {
    throw new Error('KDF salt must be at least 16 bytes');
  }
  assertValidArgon2idParams(params);

  const derived = await argon2id({
    password: passphrase,
    salt,
    parallelism: params.p,
    iterations: params.t,
    memorySize: params.m,
    hashLength: params.outLen,
    outputType: 'binary',
  });

  try {
    return await getSubtle().importKey(
      'raw',
      toArrayBuffer(derived),
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  } finally {
    derived.fill(0);
  }
}

/**
 * Generates a 256-bit CSPRNG Recovery Key formatted in readable Crockford Base32
 * groups (XXXX-XXXX-...), avoiding ambiguous characters (I, L, O, U).
 */
export function generateRecoveryKey(): string {
  const raw = randomBytes(RECOVERY_KEY_BYTES);
  try {
    let bits = 0;
    let value = 0;
    let chars = '';

    for (let i = 0; i < raw.length; i++) {
      value = (value << 8) | (raw[i] ?? 0);
      bits += 8;
      while (bits >= 5) {
        const index = (value >>> (bits - 5)) & 31;
        chars += CROCKFORD_ALPHABET[index] ?? '';
        bits -= 5;
      }
    }
    if (bits > 0) {
      const index = (value << (5 - bits)) & 31;
      chars += CROCKFORD_ALPHABET[index] ?? '';
    }

    const groups: string[] = [];
    for (let i = 0; i < chars.length; i += 4) {
      groups.push(chars.slice(i, i + 4));
    }
    return groups.join('-');
  } finally {
    raw.fill(0);
  }
}

export function decodeRecoveryKey(formatted: string): Uint8Array {
  const normalized = formatted
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .replaceAll('O', '0')
    .replaceAll('I', '1')
    .replaceAll('L', '1');

  if (normalized.length !== RECOVERY_KEY_CHARS) {
    throw new Error('Recovery key length is invalid');
  }

  let bits = 0;
  let value = 0;
  const out = new Uint8Array(RECOVERY_KEY_BYTES);
  let pos = 0;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i] ?? '';
    const idx = CROCKFORD_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error('Recovery key contains invalid characters');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      if (pos < RECOVERY_KEY_BYTES) {
        out[pos++] = (value >>> (bits - 8)) & 0xff;
      }
      bits -= 8;
    }
  }

  const remainingMask = (1 << bits) - 1;
  if (pos !== RECOVERY_KEY_BYTES || (value & remainingMask) !== 0) {
    out.fill(0);
    throw new Error('Recovery key checksum padding is invalid');
  }

  return out;
}

/**
 * Derives a non-extractable AES-256-GCM Recovery KEK from a 256-bit Recovery Key.
 */
export async function deriveRecoveryKek(
  recoveryKey: string,
  salt: Uint8Array,
): Promise<CryptoKey> {
  if (salt.byteLength < 16) {
    throw new Error('Recovery KDF salt must be at least 16 bytes');
  }
  const raw = decodeRecoveryKey(recoveryKey);
  try {
    const baseKey = await getSubtle().importKey(
      'raw',
      toArrayBuffer(raw),
      'HKDF',
      false,
      ['deriveKey'],
    );
    return await getSubtle().deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(encoder.encode('lt-recovery-kek-v1')),
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  } finally {
    raw.fill(0);
  }
}

export function generateVaultMasterKeyBytes(): Uint8Array {
  return randomBytes(32);
}

/**
 * Imports raw VMK bytes as a non-extractable HKDF CryptoKey held in RAM only.
 * The caller should zero `vmkBytes` after wrapping and importing (e.g. finally).
 */
export async function importVmkKey(vmkBytes: Uint8Array): Promise<CryptoKey> {
  if (vmkBytes.byteLength !== 32) {
    throw new Error('VMK must be exactly 32 bytes');
  }
  return getSubtle().importKey(
    'raw',
    toArrayBuffer(vmkBytes),
    'HKDF',
    false,
    ['deriveKey'],
  );
}

async function deriveSubkeyFromBase(
  baseKey: CryptoKey,
  salt: Uint8Array,
  info: Uint8Array,
): Promise<CryptoKey> {
  return getSubtle().deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(salt),
      info: toArrayBuffer(info),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Wraps the 32-byte VMK using an AES-256-GCM KEK (or Recovery KEK).
 */
export async function wrapVmk(
  vmkBytes: Uint8Array,
  kek: CryptoKey,
  aadContext: AadContext,
): Promise<CiphertextEnvelopeV1> {
  if (vmkBytes.byteLength !== 32) {
    throw new Error('VMK must be exactly 32 bytes');
  }
  const salt = randomBytes(16); // Kept for uniform v1 envelope structure
  const iv = randomBytes(12);
  const aad = encoder.encode(buildAadString(aadContext));

  const ciphertext = await getSubtle().encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: toArrayBuffer(aad) },
    kek,
    toArrayBuffer(vmkBytes),
  );

  return {
    v: ENVELOPE_VERSION,
    alg: AEAD_ALGORITHM,
    kdf: RECORD_KDF_ALGORITHM,
    kv: aadContext.keyVersion,
    salt: bytesToBase64Url(salt),
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(ciphertext)),
  };
}

/**
 * Unwraps the VMK bytes transiently (for passphrase/recovery-key rotation).
 * Always zero the returned Uint8Array in a `finally` block!
 */
export async function unwrapVmkBytes(
  envelope: CiphertextEnvelopeV1,
  kek: CryptoKey,
  aadContext: AadContext,
): Promise<Uint8Array> {
  if (envelope.v !== ENVELOPE_VERSION || envelope.alg !== AEAD_ALGORITHM) {
    throw new Error('Unsupported key envelope format');
  }
  const iv = base64UrlToBytes(envelope.iv);
  const ct = base64UrlToBytes(envelope.ct);
  const aad = encoder.encode(buildAadString(aadContext));

  const plain = await getSubtle().decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: toArrayBuffer(aad) },
    kek,
    toArrayBuffer(ct),
  );

  const bytes = new Uint8Array(plain);
  if (bytes.byteLength !== 32) {
    bytes.fill(0);
    throw new Error('Unwrapped VMK length is invalid');
  }
  return bytes;
}

/**
 * Unwraps the VMK directly into a non-extractable HKDF CryptoKey and wipes
 * intermediate plaintext bytes immediately.
 */
export async function unwrapVmkToKey(
  envelope: CiphertextEnvelopeV1,
  kek: CryptoKey,
  aadContext: AadContext,
): Promise<CryptoKey> {
  const vmkBytes = await unwrapVmkBytes(envelope, kek, aadContext);
  try {
    return await importVmkKey(vmkBytes);
  } finally {
    vmkBytes.fill(0);
  }
}

/**
 * Encrypts a JSON-serializable payload with a per-write HKDF-derived AES-256-GCM
 * subkey, fresh 16B salt, fresh 12B IV, and canonical AAD binding.
 */
export async function encryptJson<T>(
  vmkKey: CryptoKey,
  value: T,
  aadContext: AadContext,
): Promise<CiphertextEnvelopeV1> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const subkey = await deriveSubkeyFromBase(
    vmkKey,
    salt,
    buildRecordHkdfInfo(aadContext),
  );
  const plaintext = encoder.encode(JSON.stringify(value));
  const aad = encoder.encode(buildAadString(aadContext));

  try {
    const ciphertext = await getSubtle().encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: toArrayBuffer(aad) },
      subkey,
      toArrayBuffer(plaintext),
    );

    return {
      v: ENVELOPE_VERSION,
      alg: AEAD_ALGORITHM,
      kdf: RECORD_KDF_ALGORITHM,
      kv: aadContext.keyVersion,
      salt: bytesToBase64Url(salt),
      iv: bytesToBase64Url(iv),
      ct: bytesToBase64Url(new Uint8Array(ciphertext)),
    };
  } finally {
    plaintext.fill(0);
  }
}

/**
 * Decrypts and parses a JSON payload envelope, verifying GCM auth tag and AAD.
 */
export async function decryptJson<T>(
  vmkKey: CryptoKey,
  envelope: CiphertextEnvelopeV1,
  aadContext: AadContext,
): Promise<T> {
  if (
    envelope.v !== ENVELOPE_VERSION ||
    envelope.alg !== AEAD_ALGORITHM ||
    envelope.kdf !== RECORD_KDF_ALGORITHM
  ) {
    throw new Error('Unsupported ciphertext envelope version or algorithm');
  }
  if (envelope.kv !== aadContext.keyVersion) {
    throw new Error('Envelope key version does not match AAD context');
  }

  const salt = base64UrlToBytes(envelope.salt);
  const iv = base64UrlToBytes(envelope.iv);
  if (salt.byteLength !== 16 || iv.byteLength !== 12) {
    throw new Error('Invalid envelope salt or IV length');
  }

  const subkey = await deriveSubkeyFromBase(
    vmkKey,
    salt,
    buildRecordHkdfInfo(aadContext),
  );
  const ct = base64UrlToBytes(envelope.ct);
  const aad = encoder.encode(buildAadString(aadContext));

  const plainBuffer = await getSubtle().decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: toArrayBuffer(aad) },
    subkey,
    toArrayBuffer(ct),
  );
  const plainBytes = new Uint8Array(plainBuffer);
  try {
    return JSON.parse(decoder.decode(plainBytes)) as T;
  } finally {
    plainBytes.fill(0);
  }
}

export interface PassphraseStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  feedback: string[];
}

export function estimatePassphraseStrength(passphrase: string): PassphraseStrength {
  const feedback: string[] = [];
  if (passphrase.length < 12) {
    feedback.push('Use at least 12 characters (a 4-5 word passphrase works great).');
  }
  const hasLower = /[a-z]/.test(passphrase);
  const hasUpper = /[A-Z]/.test(passphrase);
  const hasDigit = /\d/.test(passphrase);
  const hasSymbol = /[^A-Za-z0-9]/.test(passphrase);
  const variety = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;

  let score = 0;
  if (passphrase.length >= 12) score += 1;
  if (passphrase.length >= 18) score += 1;
  if (variety >= 3 || passphrase.length >= 24) score += 1;
  if (variety === 4 || passphrase.length >= 30) score += 1;

  if (/(.)\1{3,}/.test(passphrase)) {
    score = Math.max(0, score - 1);
    feedback.push('Avoid repeating the same character many times.');
  }
  if (variety < 2 && passphrase.length < 20) {
    feedback.push('Mix words with numbers, uppercase letters, or symbols.');
  }

  const clamped = Math.min(4, Math.max(0, score)) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, PassphraseStrength['label']> = {
    0: 'Too weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very strong',
  };

  return { score: clamped, label: labels[clamped], feedback };
}
