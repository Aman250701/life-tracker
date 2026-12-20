import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { GoalsService } from './goals.service';
import type { PrismaService } from '../prisma/prisma.service';

const ENV = {
  v: 1 as const,
  alg: 'A256GCM' as const,
  kdf: 'HKDF-SHA256' as const,
  kv: 1,
  salt: 'AAAAAAAAAAAAAAAAAAAAAA',
  iv: 'BBBBBBBBBBBBBBBB',
  ct: 'CCCCCCCCCCCCCCCCCCCCCCCC',
};

describe('GoalsService', () => {
  function mockPrisma() {
    return {
      goal: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      goalCheckIn: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
    };
  }

  it('prevents a goal from referencing itself as parent', async () => {
    const service = new GoalsService(mockPrisma() as unknown as PrismaService);
    await expect(
      service.createGoal('u1', {
        id: 'g1',
        parentGoalId: 'g1',
        granularity: 'MONTHLY',
        periodKey: '2026-12',
        occurredYear: 2026,
        sortOrder: 0,
        keyVersion: 1,
        encryptedPayload: ENV,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects cross-user parentGoalId references with 404', async () => {
    const prisma = mockPrisma();
    prisma.goal.findFirst.mockResolvedValueOnce(null);
    const service = new GoalsService(prisma as unknown as PrismaService);

    await expect(
      service.createGoal('u2', {
        id: 'g2',
        parentGoalId: 'g1-owned-by-u1',
        granularity: 'WEEKLY',
        periodKey: '2026-W51',
        occurredYear: 2026,
        sortOrder: 0,
        keyVersion: 1,
        encryptedPayload: ENV,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('returns 409 on stale version update', async () => {
    const prisma = mockPrisma();
    prisma.goal.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.goal.findFirst.mockResolvedValueOnce({ id: 'g1', version: 2, deletedAt: null });
    const service = new GoalsService(prisma as unknown as PrismaService);

    await expect(
      service.updateGoal('u1', 'g1', {
        granularity: 'YEARLY',
        periodKey: '2026',
        occurredYear: 2026,
        sortOrder: 0,
        keyVersion: 1,
        expectedVersion: 1,
        encryptedPayload: ENV,
      }),
    ).rejects.toThrow(ConflictException);
  });
});
