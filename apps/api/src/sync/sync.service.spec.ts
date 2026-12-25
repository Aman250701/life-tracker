import { BadRequestException } from '@nestjs/common';
import { SyncService } from './sync.service';
import type { PrismaService } from '../prisma/prisma.service';

const ENVELOPE = {
  v: 1 as const,
  alg: 'A256GCM' as const,
  kdf: 'HKDF-SHA256' as const,
  kv: 1,
  salt: 'AAAAAAAAAAAAAAAAAAAAAA',
  iv: 'BBBBBBBBBBBBBBBB',
  ct: 'CCCCCCCCCCCCCCCCCCCCCCCC',
};

function makeEra(id: string, syncSeq: bigint) {
  const now = new Date();
  return {
    id,
    userId: 'user-1',
    startYear: 2020,
    endYear: 2021,
    datePrecision: 'YEAR' as const,
    sortOrder: 0,
    encryptedPayload: ENVELOPE,
    keyVersion: 1,
    version: 1,
    syncSeq,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

function makeMilestone(id: string, syncSeq: bigint) {
  const now = new Date();
  return {
    id,
    userId: 'user-1',
    periodKey: '2020-W10',
    occurredYear: 2020,
    datePrecision: 'EXACT' as const,
    encryptedPayload: ENVELOPE,
    keyVersion: 1,
    version: 1,
    syncSeq,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

describe('SyncService', () => {
  it('clamps cross-table cursor at safe cutoff when one entity truncates', async () => {
    const prisma = {
      lifeEra: {
        findMany: jest.fn().mockResolvedValueOnce([
          makeEra('e1', 1n),
          makeEra('e2', 2n),
          makeEra('e3', 3n), // triggers truncation for limit=2
        ]),
      },
      lifeMilestone: {
        findMany: jest.fn().mockResolvedValueOnce([
          makeMilestone('m1', 10n), // beyond truncated era cutoff 2n -> deferred!
        ]),
      },
      journalEntry: {
        findMany: jest.fn().mockResolvedValueOnce([]),
      },
      goal: { findMany: jest.fn().mockResolvedValueOnce([]) },
      goalCheckIn: { findMany: jest.fn().mockResolvedValueOnce([]) },
      habit: { findMany: jest.fn().mockResolvedValueOnce([]) },
      habitLog: { findMany: jest.fn().mockResolvedValueOnce([]) },
      healthRecord: { findMany: jest.fn().mockResolvedValueOnce([]) },
      financeAccount: { findMany: jest.fn().mockResolvedValueOnce([]) },
      financeCategory: { findMany: jest.fn().mockResolvedValueOnce([]) },
      financeTransaction: { findMany: jest.fn().mockResolvedValueOnce([]) },
      financeBudget: { findMany: jest.fn().mockResolvedValueOnce([]) },
      financeNetWorthSnapshot: { findMany: jest.fn().mockResolvedValueOnce([]) },
      trip: { findMany: jest.fn().mockResolvedValueOnce([]) },
      tripStop: { findMany: jest.fn().mockResolvedValueOnce([]) },
      mediaItem: { findMany: jest.fn().mockResolvedValueOnce([]) },
      mediaSession: { findMany: jest.fn().mockResolvedValueOnce([]) },
      retrospective: { findMany: jest.fn().mockResolvedValueOnce([]) },
    };
    const service = new SyncService(prisma as unknown as PrismaService);

    const page = await service.deltaSync('user-1', { cursorRaw: '0', limitRaw: '2' });

    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toBe('2');
    expect(page.changes.life_eras).toHaveLength(2);
    expect(page.changes.life_milestones).toHaveLength(0); // safely deferred to next page
  });

  it('rejects unknown entity names and invalid cursors', async () => {
    const prisma = {
      lifeEra: { findMany: jest.fn() },
      lifeMilestone: { findMany: jest.fn() },
      journalEntry: { findMany: jest.fn() },
      goal: { findMany: jest.fn() },
      goalCheckIn: { findMany: jest.fn() },
      habit: { findMany: jest.fn() },
      habitLog: { findMany: jest.fn() },
      healthRecord: { findMany: jest.fn() },
      financeAccount: { findMany: jest.fn() },
      financeCategory: { findMany: jest.fn() },
      financeTransaction: { findMany: jest.fn() },
      financeBudget: { findMany: jest.fn() },
      financeNetWorthSnapshot: { findMany: jest.fn() },
      trip: { findMany: jest.fn() },
      tripStop: { findMany: jest.fn() },
      mediaItem: { findMany: jest.fn() },
      mediaSession: { findMany: jest.fn() },
      retrospective: { findMany: jest.fn() },
    };
    const service = new SyncService(prisma as unknown as PrismaService);

    await expect(
      service.deltaSync('user-1', { entitiesRaw: 'secret_table' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.deltaSync('user-1', { cursorRaw: '-5' }),
    ).rejects.toThrow(BadRequestException);
  });
});
