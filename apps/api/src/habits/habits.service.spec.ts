import { NotFoundException } from '@nestjs/common';
import { HabitsService } from './habits.service';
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

describe('HabitsService', () => {
  function mockPrisma() {
    const mock = {
      habit: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      habitLog: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    mock.$transaction.mockImplementation(async (fn: (tx: typeof mock) => unknown) => fn(mock));
    return mock;
  }

  it('rejects batch logging for a habit not owned by the user', async () => {
    const prisma = mockPrisma();
    prisma.habit.findFirst.mockResolvedValueOnce(null);
    const service = new HabitsService(prisma as unknown as PrismaService);

    await expect(
      service.batchUpsertLogs('u2', [
        {
          id: 'log-1',
          habitId: 'h-owned-by-u1',
          periodKey: '2026-12-20',
          keyVersion: 1,
          encryptedPayload: ENV,
        },
      ]),
    ).rejects.toThrow(NotFoundException);
  });

  it('atomically creates multiple habit logs in batch', async () => {
    const prisma = mockPrisma();
    const now = new Date();
    prisma.habit.findFirst.mockResolvedValue({ id: 'h1' });
    prisma.habitLog.findFirst.mockResolvedValue(null);
    prisma.habitLog.create.mockImplementation(async ({ data }) => ({
      ...data,
      version: 1,
      syncSeq: 5n,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    }));
    const service = new HabitsService(prisma as unknown as PrismaService);

    const saved = await service.batchUpsertLogs('u1', [
      { id: 'l1', habitId: 'h1', periodKey: '2026-12-19', keyVersion: 1, encryptedPayload: ENV },
      { id: 'l2', habitId: 'h1', periodKey: '2026-12-20', keyVersion: 1, encryptedPayload: ENV },
    ]);
    expect(saved).toHaveLength(2);
    expect(saved[0]?.syncSeq).toBe('5');
  });
});
