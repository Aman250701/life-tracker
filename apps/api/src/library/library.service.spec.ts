import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { LibraryService } from './library.service';

const ENVELOPE = {
  v: 1 as const,
  alg: 'A256GCM' as const,
  kdf: 'HKDF-SHA256' as const,
  kv: 1,
  salt: 'a'.repeat(24),
  iv: 'b'.repeat(16),
  ct: 'c'.repeat(24),
};

const makeItem = (overrides: Record<string, unknown> = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  userId: 'user-a',
  occurredYear: 2026,
  datePrecision: 'MONTH',
  encryptedPayload: ENVELOPE,
  keyVersion: 1,
  version: 1,
  syncSeq: 5n,
  deletedAt: null,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-01T00:00:00Z'),
  ...overrides,
});

describe('LibraryService', () => {
  it('throws ConflictException on stale update version', async () => {
    const prisma = {
      mediaItem: {
        findFirst: jest.fn().mockResolvedValue(makeItem()),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    } as unknown as PrismaService;
    const svc = new LibraryService(prisma);
    await expect(
      svc.updateItem('user-a', '11111111-1111-4111-8111-111111111111', {
        occurredYear: 2026,
        datePrecision: 'MONTH',
        keyVersion: 1,
        expectedVersion: 1,
        encryptedPayload: ENVELOPE,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects cross-user session listing', async () => {
    const prisma = {
      mediaItem: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const svc = new LibraryService(prisma);
    await expect(
      svc.listSessions('user-b', '11111111-1111-4111-8111-111111111111'),
    ).rejects.toThrow(NotFoundException);
  });

  it('cascades soft-delete to child media sessions', async () => {
    const sessionUpdateMany = jest.fn().mockResolvedValue({ count: 2 });
    const tx = {
      mediaItem: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirstOrThrow: jest.fn().mockResolvedValue(makeItem({ version: 2, deletedAt: new Date() })),
      },
      mediaSession: { updateMany: sessionUpdateMany },
    };
    const prisma = {
      mediaItem: { findFirst: jest.fn().mockResolvedValue(makeItem()) },
      $transaction: jest.fn((cb: (c: typeof tx) => unknown) => cb(tx)),
    } as unknown as PrismaService;
    const svc = new LibraryService(prisma);
    const res = await svc.deleteItem('user-a', '11111111-1111-4111-8111-111111111111', 1);
    expect(res.deletedAt).not.toBeNull();
    expect(sessionUpdateMany).toHaveBeenCalledTimes(1);
  });
});
