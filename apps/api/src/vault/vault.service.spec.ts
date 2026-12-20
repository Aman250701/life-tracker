import { ConflictException, NotFoundException } from '@nestjs/common';
import { validate } from 'class-validator';
import { UpdateProfileDto } from './dto/vault.dto';
import { VaultService } from './vault.service';
import type { PrismaService } from '../prisma/prisma.service';

const VALID_ENVELOPE = {
  v: 1 as const,
  alg: 'A256GCM' as const,
  kdf: 'HKDF-SHA256' as const,
  kv: 1,
  salt: 'AAAAAAAAAAAAAAAAAAAAAA',
  iv: 'BBBBBBBBBBBBBBBB',
  ct: 'CCCCCCCCCCCCCCCCCCCCCCCC',
};

describe('VaultService & strict ciphertext DTO validation', () => {
  function createPrismaMock() {
    const mock = {
      userProfile: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      userKeyEnvelope: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      encryptionAuditEvent: {
        create: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    mock.$transaction.mockImplementation(async (fn: (tx: typeof mock) => unknown) =>
      fn(mock),
    );
    return mock;
  }

  it('rejects envelope containing extra plaintext keys via DTO validator', async () => {
    const dto = new UpdateProfileDto();
    dto.expectedVersion = 1;
    dto.encryptedProfile = {
      ...VALID_ENVELOPE,
      displayName: 'Plaintext leak',
    } as unknown as typeof VALID_ENVELOPE;

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.property).toBe('encryptedProfile');
  });

  it('returns 404 when vault envelope is not configured yet', async () => {
    const prisma = createPrismaMock();
    prisma.userKeyEnvelope.findUnique.mockResolvedValueOnce(null);
    const service = new VaultService(prisma as unknown as PrismaService);

    await expect(service.getEnvelope('user-1')).rejects.toThrow(NotFoundException);
  });

  it('prevents duplicate vault setup with 409', async () => {
    const prisma = createPrismaMock();
    prisma.userKeyEnvelope.findUnique.mockResolvedValueOnce({ id: 'env-1' });
    const service = new VaultService(prisma as unknown as PrismaService);

    await expect(
      service.setupVault('user-1', {
        kdfParams: { m: 65536, t: 3, p: 1, outLen: 32 },
        kdfSalt: 'SSSSSSSSSSSSSSSSSSSSSS',
        encryptedVmk: VALID_ENVELOPE,
        recoveryKdfSalt: 'RRRRRRRRRRRRRRRRRRRRRR',
        recoveryEncryptedVmk: VALID_ENVELOPE,
        encryptedProfile: VALID_ENVELOPE,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('returns 409 on stale profile expectedVersion', async () => {
    const prisma = createPrismaMock();
    prisma.userProfile.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.userProfile.findUnique.mockResolvedValueOnce({ version: 3 });
    const service = new VaultService(prisma as unknown as PrismaService);

    await expect(
      service.updateProfile('user-1', {
        expectedVersion: 1,
        encryptedProfile: VALID_ENVELOPE,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('never leaks passwordHash from getMe', async () => {
    const prisma = createPrismaMock();
    prisma.userProfile.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      username: 'aman',
      encryptedProfile: VALID_ENVELOPE,
      version: 2,
      keyVersion: 1,
      keyEnvelope: { id: 'env-1' },
      oauthAccounts: [],
    });
    const service = new VaultService(prisma as unknown as PrismaService);

    const me = await service.getMe('user-1');
    expect(me.vaultConfigured).toBe(true);
    expect(me.profileVersion).toBe(2);
    expect(me).not.toHaveProperty('passwordHash');
  });
});
