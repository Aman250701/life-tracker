import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { RetrospectivesService } from './retrospectives.service';

const ENVELOPE = {
  v: 1 as const,
  alg: 'A256GCM' as const,
  kdf: 'HKDF-SHA256' as const,
  kv: 1,
  salt: 'a'.repeat(24),
  iv: 'b'.repeat(16),
  ct: 'c'.repeat(24),
};

describe('RetrospectivesService', () => {
  it('rejects mismatched periodKey format for MONTHLY vs YEARLY', async () => {
    const prisma = { retrospective: { findFirst: jest.fn() } } as unknown as PrismaService;
    const svc = new RetrospectivesService(prisma);

    await expect(
      svc.upsert('user-a', 'MONTHLY', '2026', {
        id: '11111111-1111-4111-8111-111111111111',
        keyVersion: 1,
        encryptedPayload: ENVELOPE,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.upsert('user-a', 'YEARLY', '2026-12', {
        id: '11111111-1111-4111-8111-111111111111',
        keyVersion: 1,
        encryptedPayload: ENVELOPE,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects stale expectedVersion on upsert', async () => {
    const prisma = {
      retrospective: {
        findFirst: jest.fn().mockResolvedValue({
          id: '11111111-1111-4111-8111-111111111111',
          version: 3,
        }),
      },
    } as unknown as PrismaService;
    const svc = new RetrospectivesService(prisma);

    await expect(
      svc.upsert('user-a', 'YEARLY', '2026', {
        id: '11111111-1111-4111-8111-111111111111',
        keyVersion: 1,
        expectedVersion: 1,
        encryptedPayload: ENVELOPE,
      }),
    ).rejects.toThrow(ConflictException);
  });
});
