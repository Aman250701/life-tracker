import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { validate } from 'class-validator';
import { UpsertWeeklyJournalDto } from './dto/journal.dto';
import { JournalService } from './journal.service';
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

describe('JournalService', () => {
  function mockPrisma() {
    return {
      journalEntry: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
    };
  }

  it('rejects plaintext keys inside encryptedPayload on UpsertWeeklyJournalDto', async () => {
    const dto = new UpsertWeeklyJournalDto();
    dto.id = '11111111-1111-4111-8111-111111111111';
    dto.datePrecision = 'EXACT';
    dto.isBackfilled = false;
    dto.keyVersion = 1;
    dto.encryptedPayload = {
      ...ENVELOPE,
      bodyMarkdown: 'Plaintext journal leak',
    } as unknown as typeof ENVELOPE;

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.property).toBe('encryptedPayload');
  });

  it('validates canonical ISO week period keys', async () => {
    const service = new JournalService(mockPrisma() as unknown as PrismaService);
    await expect(
      service.getWeeklyByPeriod('user-1', '2026-W99'),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a new weekly entry when none exists and serializes syncSeq as string', async () => {
    const prisma = mockPrisma();
    const now = new Date();
    prisma.journalEntry.findFirst.mockResolvedValueOnce(null);
    prisma.journalEntry.create.mockResolvedValueOnce({
      id: '11111111-1111-4111-8111-111111111111',
      userId: 'user-1',
      periodType: 'WEEKLY',
      periodKey: '2026-W51',
      occurredYear: 2026,
      datePrecision: 'EXACT',
      isBackfilled: false,
      encryptedPayload: ENVELOPE,
      keyVersion: 1,
      version: 1,
      syncSeq: 7n,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    const service = new JournalService(prisma as unknown as PrismaService);

    const created = await service.upsertWeekly('user-1', '2026-W51', {
      id: '11111111-1111-4111-8111-111111111111',
      datePrecision: 'EXACT',
      isBackfilled: false,
      keyVersion: 1,
      encryptedPayload: ENVELOPE,
    });
    expect(created.syncSeq).toBe('7');
    expect(created.periodKey).toBe('2026-W51');
  });

  it('returns 409 on stale version upsert and 404 on cross-user delete', async () => {
    const prisma = mockPrisma();
    prisma.journalEntry.findFirst.mockResolvedValueOnce({
      id: 'j-1',
      version: 4,
      deletedAt: null,
    });
    const service = new JournalService(prisma as unknown as PrismaService);

    await expect(
      service.upsertWeekly('user-1', '2026-W51', {
        id: 'j-1',
        datePrecision: 'EXACT',
        isBackfilled: false,
        keyVersion: 1,
        expectedVersion: 2,
        encryptedPayload: ENVELOPE,
      }),
    ).rejects.toThrow(ConflictException);

    prisma.journalEntry.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.journalEntry.findFirst.mockResolvedValueOnce(null);
    await expect(service.deleteEntry('user-2', 'j-1', 1)).rejects.toThrow(
      NotFoundException,
    );
  });
});
