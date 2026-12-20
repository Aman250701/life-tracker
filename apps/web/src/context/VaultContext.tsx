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
  profilePayloadSchema,
  type ProfilePayload,
} from '@life-tracker/contracts';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  decryptJson,
  DEFAULT_ARGON2ID_PARAMS,
  deriveKekFromPassphrase,
  deriveRecoveryKek,
  encryptJson,
  generateRecoveryKey,
  generateVaultMasterKeyBytes,
  importVmkKey,
  randomBytes,
  unwrapVmkBytes,
  unwrapVmkToKey,
  wrapVmk,
  type AadContext,
} from '@life-tracker/crypto';
import {
  apiGetVaultEnvelope,
  apiRecordAudit,
  apiRotatePassphrase,
  apiRotateRecoveryKey,
  apiSetupVault,
  apiUpdateProfile,
} from '../lib/api';
import { useAuth } from './AuthContext';

interface VaultContextValue {
  isUnlocked: boolean;
  vmkKey: CryptoKey | null;
  profile: ProfilePayload | null;
  keyVersion: number;
  autoLockSecondsLeft: number | null;
  lockVault: () => void;
  setupVault: (input: {
    passphrase: string;
    recoveryKey: string;
    profile: ProfilePayload;
  }) => Promise<void>;
  unlockWithPassphrase: (passphrase: string) => Promise<void>;
  unlockWithRecoveryKey: (
    recoveryKey: string,
    newPassphrase: string,
  ) => Promise<void>;
  rotatePassphrase: (
    currentPassphrase: string,
    newPassphrase: string,
  ) => Promise<void>;
  rotateRecoveryKey: (currentPassphrase: string) => Promise<string>;
  updateProfile: (nextProfile: ProfilePayload) => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

function vmkAad(userId: string, keyVersion: number): AadContext {
  return {
    userId,
    tableName: 'user_key_envelopes',
    recordId: userId,
    fieldName: 'encrypted_vmk',
    keyVersion,
  };
}

function recoveryAad(userId: string, keyVersion: number): AadContext {
  return {
    userId,
    tableName: 'user_key_envelopes',
    recordId: userId,
    fieldName: 'recovery_encrypted_vmk',
    keyVersion,
  };
}

function profileAad(userId: string, keyVersion: number): AadContext {
  return {
    userId,
    tableName: 'user_profiles',
    recordId: userId,
    fieldName: 'encrypted_profile',
    keyVersion,
  };
}

export function VaultProvider({ children }: { children: ReactNode }) {
  const { status, me, refreshMe, setMe } = useAuth();
  const [vmkKey, setVmkKey] = useState<CryptoKey | null>(null);
  const [profile, setProfile] = useState<ProfilePayload | null>(null);
  const [keyVersion, setKeyVersion] = useState<number>(1);
  const [autoLockSecondsLeft, setAutoLockSecondsLeft] = useState<number | null>(null);
  const lockDeadlineRef = useRef<number | null>(null);

  const lockVault = useCallback(() => {
    setVmkKey(null);
    setProfile(null);
    setAutoLockSecondsLeft(null);
    lockDeadlineRef.current = null;
  }, []);

  // Wipe vault keys from memory immediately when logged out.
  useEffect(() => {
    if (status !== 'authenticated') {
      lockVault();
    }
  }, [status, lockVault]);

  // Inactivity auto-lock timer while vault is unlocked.
  useEffect(() => {
    if (!vmkKey) return;

    const timeoutMs = (profile?.autoLockMinutes ?? 15) * 60_000;
    const resetDeadline = () => {
      lockDeadlineRef.current = Date.now() + timeoutMs;
    };
    resetDeadline();
    setAutoLockSecondsLeft(Math.ceil(timeoutMs / 1000));

    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    for (const evt of events) {
      window.addEventListener(evt, resetDeadline, { passive: true });
    }

    const interval = window.setInterval(() => {
      const deadline = lockDeadlineRef.current;
      if (!deadline) return;
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setAutoLockSecondsLeft(remaining);
      if (remaining <= 0) {
        lockVault();
      }
    }, 1000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, resetDeadline);
      }
      window.clearInterval(interval);
    };
  }, [vmkKey, profile?.autoLockMinutes, lockVault]);

  const setupVault = useCallback(
    async (input: {
      passphrase: string;
      recoveryKey: string;
      profile: ProfilePayload;
    }) => {
      if (!me) throw new Error('Must be logged in before setting up vault');
      const validatedProfile = profilePayloadSchema.parse(input.profile);
      const kv = 1;

      const kdfSalt = randomBytes(32);
      const recoverySalt = randomBytes(32);
      const vmkBytes = generateVaultMasterKeyBytes();

      try {
        const kek = await deriveKekFromPassphrase(
          input.passphrase,
          kdfSalt,
          DEFAULT_ARGON2ID_PARAMS,
        );
        const rkek = await deriveRecoveryKek(input.recoveryKey, recoverySalt);

        const encryptedVmk = await wrapVmk(
          vmkBytes,
          kek,
          vmkAad(me.userId, kv),
        );
        const recoveryEncryptedVmk = await wrapVmk(
          vmkBytes,
          rkek,
          recoveryAad(me.userId, kv),
        );
        const nonExtractableVmk = await importVmkKey(vmkBytes);
        const encryptedProfile = await encryptJson(
          nonExtractableVmk,
          validatedProfile,
          profileAad(me.userId, kv),
        );

        await apiSetupVault({
          kdfParams: DEFAULT_ARGON2ID_PARAMS,
          kdfSalt: bytesToBase64Url(kdfSalt),
          encryptedVmk,
          recoveryKdfSalt: bytesToBase64Url(recoverySalt),
          recoveryEncryptedVmk,
          encryptedProfile,
        });

        await refreshMe();
        setKeyVersion(kv);
        setProfile(validatedProfile);
        setVmkKey(nonExtractableVmk);
      } finally {
        vmkBytes.fill(0);
      }
    },
    [me, refreshMe],
  );

  const decryptProfileIfPresent = useCallback(
    async (
      key: CryptoKey,
      userId: string,
      kv: number,
      encryptedProfile: NonNullable<typeof me>['encryptedProfile'],
    ): Promise<ProfilePayload | null> => {
      if (!encryptedProfile) return null;
      const decrypted = await decryptJson<unknown>(
        key,
        encryptedProfile,
        profileAad(userId, kv),
      );
      return profilePayloadSchema.parse(decrypted);
    },
    [],
  );

  const unlockWithPassphrase = useCallback(
    async (passphrase: string) => {
      const currentMe = me ?? (await refreshMe());
      const envelope = await apiGetVaultEnvelope();
      const saltBytes = base64UrlToBytes(envelope.kdfSalt);
      const kek = await deriveKekFromPassphrase(
        passphrase,
        saltBytes,
        envelope.kdfParams,
      );
      const unlockedKey = await unwrapVmkToKey(
        envelope.encryptedVmk,
        kek,
        vmkAad(currentMe.userId, envelope.keyVersion),
      );
      const decryptedProfile = await decryptProfileIfPresent(
        unlockedKey,
        currentMe.userId,
        envelope.keyVersion,
        currentMe.encryptedProfile,
      );

      setKeyVersion(envelope.keyVersion);
      setProfile(decryptedProfile);
      setVmkKey(unlockedKey);
    },
    [me, refreshMe, decryptProfileIfPresent],
  );

  const unlockWithRecoveryKey = useCallback(
    async (recoveryKey: string, newPassphrase: string) => {
      const currentMe = me ?? (await refreshMe());
      const envelope = await apiGetVaultEnvelope();
      if (!envelope.recoveryKdfSalt || !envelope.recoveryEncryptedVmk) {
        throw new Error('Recovery key is not configured for this vault');
      }

      const rkek = await deriveRecoveryKek(
        recoveryKey,
        base64UrlToBytes(envelope.recoveryKdfSalt),
      );
      const vmkBytes = await unwrapVmkBytes(
        envelope.recoveryEncryptedVmk,
        rkek,
        recoveryAad(currentMe.userId, envelope.keyVersion),
      );

      try {
        const newSalt = randomBytes(32);
        const newKek = await deriveKekFromPassphrase(
          newPassphrase,
          newSalt,
          DEFAULT_ARGON2ID_PARAMS,
        );
        const rewrapped = await wrapVmk(
          vmkBytes,
          newKek,
          vmkAad(currentMe.userId, envelope.keyVersion),
        );
        await apiRotatePassphrase({
          kdfParams: DEFAULT_ARGON2ID_PARAMS,
          kdfSalt: bytesToBase64Url(newSalt),
          encryptedVmk: rewrapped,
        });
        await apiRecordAudit('RECOVERY_USED');

        const unlockedKey = await importVmkKey(vmkBytes);
        const decryptedProfile = await decryptProfileIfPresent(
          unlockedKey,
          currentMe.userId,
          envelope.keyVersion,
          currentMe.encryptedProfile,
        );

        setKeyVersion(envelope.keyVersion);
        setProfile(decryptedProfile);
        setVmkKey(unlockedKey);
      } finally {
        vmkBytes.fill(0);
      }
    },
    [me, refreshMe, decryptProfileIfPresent],
  );

  const rotatePassphrase = useCallback(
    async (currentPassphrase: string, newPassphrase: string) => {
      if (!me) throw new Error('Not signed in');
      const envelope = await apiGetVaultEnvelope();
      const oldKek = await deriveKekFromPassphrase(
        currentPassphrase,
        base64UrlToBytes(envelope.kdfSalt),
        envelope.kdfParams,
      );
      const vmkBytes = await unwrapVmkBytes(
        envelope.encryptedVmk,
        oldKek,
        vmkAad(me.userId, envelope.keyVersion),
      );

      try {
        const newSalt = randomBytes(32);
        const newKek = await deriveKekFromPassphrase(
          newPassphrase,
          newSalt,
          DEFAULT_ARGON2ID_PARAMS,
        );
        const rewrapped = await wrapVmk(
          vmkBytes,
          newKek,
          vmkAad(me.userId, envelope.keyVersion),
        );
        await apiRotatePassphrase({
          kdfParams: DEFAULT_ARGON2ID_PARAMS,
          kdfSalt: bytesToBase64Url(newSalt),
          encryptedVmk: rewrapped,
        });
      } finally {
        vmkBytes.fill(0);
      }
    },
    [me],
  );

  const rotateRecoveryKey = useCallback(
    async (currentPassphrase: string): Promise<string> => {
      if (!me) throw new Error('Not signed in');
      const envelope = await apiGetVaultEnvelope();
      const kek = await deriveKekFromPassphrase(
        currentPassphrase,
        base64UrlToBytes(envelope.kdfSalt),
        envelope.kdfParams,
      );
      const vmkBytes = await unwrapVmkBytes(
        envelope.encryptedVmk,
        kek,
        vmkAad(me.userId, envelope.keyVersion),
      );

      try {
        const nextRecoveryKey = generateRecoveryKey();
        const nextSalt = randomBytes(32);
        const nextRkek = await deriveRecoveryKek(nextRecoveryKey, nextSalt);
        const rewrapped = await wrapVmk(
          vmkBytes,
          nextRkek,
          recoveryAad(me.userId, envelope.keyVersion),
        );
        await apiRotateRecoveryKey({
          recoveryKdfSalt: bytesToBase64Url(nextSalt),
          recoveryEncryptedVmk: rewrapped,
        });
        return nextRecoveryKey;
      } finally {
        vmkBytes.fill(0);
      }
    },
    [me],
  );

  const updateProfile = useCallback(
    async (nextProfile: ProfilePayload) => {
      if (!me || !vmkKey) throw new Error('Vault is locked');
      const validated = profilePayloadSchema.parse(nextProfile);
      const encryptedProfile = await encryptJson(
        vmkKey,
        validated,
        profileAad(me.userId, keyVersion),
      );
      const updated = await apiUpdateProfile({
        encryptedProfile,
        expectedVersion: me.profileVersion,
        keyVersion,
      });
      setMe(updated);
      setProfile(validated);
    },
    [me, vmkKey, keyVersion, setMe],
  );

  const value = useMemo<VaultContextValue>(
    () => ({
      isUnlocked: vmkKey !== null,
      vmkKey,
      profile,
      keyVersion,
      autoLockSecondsLeft,
      lockVault,
      setupVault,
      unlockWithPassphrase,
      unlockWithRecoveryKey,
      rotatePassphrase,
      rotateRecoveryKey,
      updateProfile,
    }),
    [
      vmkKey,
      profile,
      keyVersion,
      autoLockSecondsLeft,
      lockVault,
      setupVault,
      unlockWithPassphrase,
      unlockWithRecoveryKey,
      rotatePassphrase,
      rotateRecoveryKey,
      updateProfile,
    ],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVault must be used inside VaultProvider');
  }
  return ctx;
}
