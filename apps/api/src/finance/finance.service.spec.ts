import { BadRequestException } from '@nestjs/common';
import { validate } from 'class-validator';
import { CreateTransactionDto } from './dto/finance.dto';
import { FinanceService } from './finance.service';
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

describe('FinanceService', () => {
  it('rejects exact-day periodKey and plaintext amountMinor fields', async () => {
    const dto = new CreateTransactionDto();
    dto.id = '11111111-1111-4111-8111-111111111111';
    dto.periodKey = '2026-12-20';
    dto.occurredYear = 2026;
    dto.datePrecision = 'EXACT';
    dto.keyVersion = 1;
    dto.encryptedPayload = { ...ENV, amountMinor: 50000 } as unknown as typeof ENV;

    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toEqual(
      expect.arrayContaining(['periodKey', 'encryptedPayload']),
    );
  });

  it('rejects malformed net-worth periodKey', async () => {
    const service = new FinanceService({} as unknown as PrismaService);
    await expect(
      service.upsertNetWorth('u1', '2026-13', {
        id: 'id-1',
        keyVersion: 1,
        encryptedPayload: ENV,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
