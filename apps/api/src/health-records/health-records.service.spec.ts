import { ConflictException } from '@nestjs/common';
import { validate } from 'class-validator';
import { CreateHealthRecordDto } from './dto/health-records.dto';
import { HealthRecordsService } from './health-records.service';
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

describe('HealthRecordsService', () => {
  it('rejects exact-day periodKey and plaintext payload fields via DTO validation', async () => {
    const dto = new CreateHealthRecordDto();
    dto.id = '11111111-1111-4111-8111-111111111111';
    dto.periodKey = '2026-12-20'; // must be coarse YYYY-MM or YYYY!
    dto.occurredYear = 2026;
    dto.datePrecision = 'EXACT';
    dto.keyVersion = 1;
    dto.encryptedPayload = { ...ENV, notes: 'Sensitive' } as unknown as typeof ENV;

    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toEqual(
      expect.arrayContaining(['periodKey', 'encryptedPayload']),
    );
  });

  it('returns 409 on stale version update', async () => {
    const prisma = {
      healthRecord: {
        updateMany: jest.fn().mockResolvedValueOnce({ count: 0 }),
        findFirst: jest.fn().mockResolvedValueOnce({ id: 'hr-1', version: 2, deletedAt: null }),
      },
    };
    const service = new HealthRecordsService(prisma as unknown as PrismaService);

    await expect(
      service.update('u1', 'hr-1', {
        periodKey: '2026-12',
        occurredYear: 2026,
        datePrecision: 'EXACT',
        keyVersion: 1,
        expectedVersion: 1,
        encryptedPayload: ENV,
      }),
    ).rejects.toThrow(ConflictException);
  });
});
