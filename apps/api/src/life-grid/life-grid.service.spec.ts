import { ConflictException, NotFoundException } from '@nestjs/common';
import { validate } from 'class-validator';
import { CreateLifeEraDto } from './dto/life-grid.dto';
import { LifeGridService } from './life-grid.service';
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

describe('LifeGridService', () => {
  function mockPrisma() {
    return {
      lifeEra: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      lifeMilestone: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
    };
  }

  it('rejects plaintext keys inside encryptedPayload on CreateLifeEraDto', async () => {
    const dto = new CreateLifeEraDto();
    dto.id = '11111111-1111-4111-8111-111111111111';
    dto.startYear = 2019;
    dto.endYear = 2023;
    dto.datePrecision = 'MONTH';
    dto.sortOrder = 0;
    dto.keyVersion = 1;
    dto.encryptedPayload = { ...ENVELOPE, title: 'Leak' } as unknown as typeof ENVELOPE;

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.property).toBe('encryptedPayload');
  });

  it('serializes BigInt syncSeq as string when creating an era', async () => {
    const prisma = mockPrisma();
    const now = new Date();
    prisma.lifeEra.create.mockResolvedValueOnce({
      id: '11111111-1111-4111-8111-111111111111',
      userId: 'user-1',
      startYear: 2019,
      endYear: 2023,
      datePrecision: 'MONTH',
      sortOrder: 0,
      encryptedPayload: ENVELOPE,
      keyVersion: 1,
      version: 1,
      syncSeq: 42n,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    const service = new LifeGridService(prisma as unknown as PrismaService);

    const created = await service.createEra('user-1', {
      id: '11111111-1111-4111-8111-111111111111',
      startYear: 2019,
      endYear: 2023,
      datePrecision: 'MONTH',
      sortOrder: 0,
      keyVersion: 1,
      encryptedPayload: ENVELOPE,
    });
    expect(created.syncSeq).toBe('42');
    expect(created.deletedAt).toBeNull();
  });

  it('returns 409 on stale version update and 404 on cross-user delete', async () => {
    const prisma = mockPrisma();
    prisma.lifeEra.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.lifeEra.findFirst.mockResolvedValueOnce({ id: 'era-1', version: 3, deletedAt: null });
    const service = new LifeGridService(prisma as unknown as PrismaService);

    await expect(
      service.updateEra('user-1', 'era-1', {
        startYear: 2019,
        endYear: 2023,
        datePrecision: 'MONTH',
        sortOrder: 0,
        keyVersion: 1,
        expectedVersion: 1,
        encryptedPayload: ENVELOPE,
      }),
    ).rejects.toThrow(ConflictException);

    prisma.lifeMilestone.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.lifeMilestone.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.deleteMilestone('user-2', 'ms-1', 1),
    ).rejects.toThrow(NotFoundException);
  });
});
