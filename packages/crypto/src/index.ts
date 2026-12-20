/**
 * @life-tracker/crypto
 *
 * M0 foundation module defining canonical zero-knowledge envelope constants
 * and AAD construction. Full Argon2id WASM KDF, HKDF subkey derivation, VMK
 * wrapping, Recovery Key generation, and AES-256-GCM encryption/decryption
 * are implemented and verified with known-answer vectors in Milestone M1.
 */

export const ENVELOPE_VERSION = 1 as const;
export const AEAD_ALGORITHM = 'A256GCM' as const;
export const RECORD_KDF_ALGORITHM = 'HKDF-SHA256' as const;
export const PASSWORD_KDF_ALGORITHM = 'ARGON2ID' as const;

export const DEFAULT_ARGON2ID_PARAMS = {
  m: 65536, // 64 MiB
  t: 3,
  p: 1,
  outLen: 32,
} as const;

export interface AadContext {
  userId: string;
  tableName: string;
  recordId: string;
  fieldName: string;
  keyVersion: number;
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
  return `lt-aad-v1|${ctx.userId}|${ctx.tableName}|${ctx.recordId}|${ctx.fieldName}|kv=${ctx.keyVersion}`;
}
