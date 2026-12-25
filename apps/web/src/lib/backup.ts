import {
  base64UrlToBytes,
  bytesToBase64Url,
  DEFAULT_ARGON2ID_PARAMS,
  decryptJson,
  deriveKekFromPassphrase,
  encryptJson,
  generateVaultMasterKeyBytes,
  importVmkKey,
  randomBytes,
  unwrapVmkBytes,
  unwrapVmkToKey,
  wrapVmk,
  type AadContext,
} from '@life-tracker/crypto';
import type {
  Argon2idParams,
  CiphertextEnvelopeV1,
  ProfilePayload,
} from '@life-tracker/contracts';
import { apiGetVaultEnvelope } from './api';

export interface PlaintextArchiveSnapshot {
  exportedAt: string;
  schemaVersion: 1;
  profile: ProfilePayload | null;
  eras: unknown[];
  milestones: unknown[];
  journalEntries: unknown[];
  goals: unknown[];
  goalCheckIns: unknown[];
  habits: unknown[];
  habitLogs: unknown[];
  healthRecords: unknown[];
  financeAccounts: unknown[];
  financeCategories: unknown[];
  financeTransactions: unknown[];
  financeBudgets: unknown[];
  financeNetWorth: unknown[];
  trips: unknown[];
  tripStops: unknown[];
  mediaItems: unknown[];
  mediaSessions: unknown[];
  retrospectives: unknown[];
}

export interface EncryptedBackupFileV1 {
  format: 'life-tracker-encrypted-backup';
  version: 1;
  kdfAlgorithm: 'ARGON2ID';
  kdfParams: Argon2idParams;
  kdfSalt: string;
  createdAt: string;
  wrappedKey: CiphertextEnvelopeV1;
  envelope: CiphertextEnvelopeV1;
}

const BACKUP_KEY_AAD: AadContext = {
  userId: 'portable-backup',
  tableName: 'life_tracker_backup',
  recordId: 'archive-v1',
  fieldName: 'wrapped_key',
  keyVersion: 1,
};

const BACKUP_DATA_AAD: AadContext = {
  userId: 'portable-backup',
  tableName: 'life_tracker_backup',
  recordId: 'archive-v1',
  fieldName: 'snapshot',
  keyVersion: 1,
};

/**
 * Encrypts the entire plaintext snapshot with a portable backup passphrase
 * using the exact Envelope v1 hierarchy (Argon2id KEK -> wrapped random 256-bit
 * archive key -> HKDF-SHA256 + AES-256-GCM snapshot).
 */
export async function createEncryptedBackupArchive(
  snapshot: PlaintextArchiveSnapshot,
  passphrase: string,
): Promise<EncryptedBackupFileV1> {
  if (passphrase.length < 12) {
    throw new Error('Backup passphrase must be at least 12 characters.');
  }
  const salt = randomBytes(32);
  const archiveKeyBytes = generateVaultMasterKeyBytes();
  try {
    const kek = await deriveKekFromPassphrase(
      passphrase,
      salt,
      DEFAULT_ARGON2ID_PARAMS,
    );
    const wrappedKey = await wrapVmk(archiveKeyBytes, kek, BACKUP_KEY_AAD);
    const archiveKey = await importVmkKey(archiveKeyBytes);
    const envelope = await encryptJson(archiveKey, snapshot, BACKUP_DATA_AAD);

    return {
      format: 'life-tracker-encrypted-backup',
      version: 1,
      kdfAlgorithm: 'ARGON2ID',
      kdfParams: DEFAULT_ARGON2ID_PARAMS,
      kdfSalt: bytesToBase64Url(salt),
      createdAt: new Date().toISOString(),
      wrappedKey,
      envelope,
    };
  } finally {
    archiveKeyBytes.fill(0);
  }
}

export async function decryptEncryptedBackupArchive(
  rawJson: string,
  passphrase: string,
): Promise<PlaintextArchiveSnapshot> {
  const parsed = JSON.parse(rawJson) as Partial<EncryptedBackupFileV1>;
  if (
    parsed.format !== 'life-tracker-encrypted-backup' ||
    parsed.version !== 1 ||
    parsed.kdfAlgorithm !== 'ARGON2ID' ||
    !parsed.kdfParams ||
    !parsed.kdfSalt ||
    !parsed.wrappedKey ||
    !parsed.envelope
  ) {
    throw new Error('Invalid Life Tracker encrypted backup file.');
  }
  const salt = base64UrlToBytes(parsed.kdfSalt);
  const kek = await deriveKekFromPassphrase(
    passphrase,
    salt,
    parsed.kdfParams,
  );
  const archiveKey = await unwrapVmkToKey(
    parsed.wrappedKey,
    kek,
    BACKUP_KEY_AAD,
  );

  const decrypted = await decryptJson<PlaintextArchiveSnapshot>(
    archiveKey,
    parsed.envelope,
    BACKUP_DATA_AAD,
  );
  if (!decrypted || decrypted.schemaVersion !== 1) {
    throw new Error('Unsupported backup archive schema version.');
  }
  return decrypted;
}

/**
 * Verifies the user's current Vault Passphrase directly against the server
 * wrapped VMK in RAM (used to gate plaintext exports).
 */
export async function verifyVaultPassphrase(
  userId: string,
  passphrase: string,
): Promise<boolean> {
  const env = await apiGetVaultEnvelope();
  const kek = await deriveKekFromPassphrase(
    passphrase,
    base64UrlToBytes(env.kdfSalt),
    env.kdfParams,
  );
  let vmkBytes: Uint8Array | null = null;
  try {
    vmkBytes = await unwrapVmkBytes(env.encryptedVmk, kek, {
      userId,
      tableName: 'user_key_envelopes',
      recordId: userId,
      fieldName: 'encrypted_vmk',
      keyVersion: env.keyVersion,
    });
    return true;
  } catch {
    return false;
  } finally {
    if (vmkBytes) vmkBytes.fill(0);
  }
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}
