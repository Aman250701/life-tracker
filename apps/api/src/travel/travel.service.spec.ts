import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { TravelService } from './travel.service';

const makeTripRow = (overrides: Record<string, unknown> = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  userId: 'user-a',
  periodKey: '2026-08',
  occurredYear: 2026,
  datePrecision: 'EXACT',
  encryptedPayload: { v: 1 as const, alg: 'A256GCM' as const, kdf: 'HKDF-SHA256' as const, kv: 1, salt: 'a'.repeat(24), iv: 'b'.repeat(16), ct: 'c'.repeat(24) },
  keyVersion: 1,
  version: 1,
  syncSeq: 10n,
  deletedAt: null,
  createdAt: new Date('2026-08-01T00:00:00Z'),
  updatedAt: new Date('2026-08-01T00:00:00Z'),
  ...overrides,
});

const makeStopRow = (id: string, stopOrder: number) => ({
  id,
  userId: 'user-a',
  tripId: '11111111-1111-4111-8111-111111111111',
  stopOrder,
  occurredYear: 2026,
  datePrecision: 'EXACT',
  encryptedPayload: { v: 1 as const, alg: 'A256GCM' as const, kdf: 'HKDF-SHA256' as const, kv: 1, salt: 'a'.repeat(24), iv: 'b'.repeat(16), ct: 'c'.repeat(24) },
  keyVersion: 1,
  version: 1,
  syncSeq: 11n,
  deletedAt: null,
  createdAt: new Date('2026-08-01T00:00:00Z'),
  updatedAt: new Date('2026-08-01T00:00:00Z'),
});

describe('TravelService', () => {
  it('throws ConflictException on stale trip update version', async () => {
    const prisma = {
      trip: {
        findFirst: jest.fn().mockResolvedValue(makeTripRow()),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    } as unknown as PrismaService;

    const svc = new TravelService(prisma);
    await expect(
      svc.updateTrip('user-a', '11111111-1111-4111-8111-111111111111', {
        periodKey: '2026-08',
        occurredYear: 2026,
        datePrecision: 'EXACT',
        keyVersion: 1,
        expectedVersion: 1,
        encryptedPayload: makeTripRow().encryptedPayload,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects cross-user access when listing or creating stops', async () => {
    const prisma = {
      trip: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const svc = new TravelService(prisma);
    await expect(
      svc.listStops('user-b', '11111111-1111-4111-8111-111111111111'),
    ).rejects.toThrow(NotFoundException);
  });

  it('validates complete unique stop IDs on reorder and updates atomically', async () => {
    const id1 = '22222222-2222-4222-8222-222222222222';
    const id2 = '33333333-3333-4333-8333-333333333333';
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      tripStop: {
        updateMany,
        findMany: jest.fn().mockResolvedValue([makeStopRow(id2, 0), makeStopRow(id1, 1)]),
      },
    };
    const prisma = {
      trip: {
        findFirst: jest.fn().mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111' }),
      },
      tripStop: {
        findMany: jest.fn().mockResolvedValue([{ id: id1 }, { id: id2 }]),
      },
      $transaction: jest.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as unknown as PrismaService;

    const svc = new TravelService(prisma);
    await expect(
      svc.reorderStops('user-a', '11111111-1111-4111-8111-111111111111', {
        orderedStopIds: [id1, id1],
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      svc.reorderStops('user-a', '11111111-1111-4111-8111-111111111111', {
        orderedStopIds: [id1],
      }),
    ).rejects.toThrow(BadRequestException);

    const reordered = await svc.reorderStops(
      'user-a',
      '11111111-1111-4111-8111-111111111111',
      { orderedStopIds: [id2, id1] },
    );
    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(reordered[0]?.id).toBe(id2);
    expect(reordered[1]?.id).toBe(id1);
  });

  it('soft-deletes child stops when soft-deleting a trip', async () => {
    const tripUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const stopUpdateMany = jest.fn().mockResolvedValue({ count: 2 });
    const tx = {
      trip: {
        updateMany: tripUpdateMany,
        findFirstOrThrow: jest.fn().mockResolvedValue(makeTripRow({ version: 2, deletedAt: new Date() })),
      },
      tripStop: {
        updateMany: stopUpdateMany,
      },
    };
    const prisma = {
      trip: {
        findFirst: jest.fn().mockResolvedValue(makeTripRow()),
      },
      $transaction: jest.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    } as unknown as PrismaService;

    const svc = new TravelService(prisma);
    const res = await svc.deleteTrip('user-a', '11111111-1111-4111-8111-111111111111', 1);
    expect(res.deletedAt).not.toBeNull();
    expect(stopUpdateMany).toHaveBeenCalledTimes(1);
  });
});
