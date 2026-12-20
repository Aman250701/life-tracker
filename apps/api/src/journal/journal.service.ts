import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  type JournalEntry,
  type JournalPeriodType,
} from '@prisma/client';
import {
  PERIOD_KEY_PATTERNS,
  type CiphertextEnvelopeV1,
  type JournalEntryRecord,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type { UpsertWeeklyJournalDto } from './dto/journal.dto';

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function serializeJournalEntry(row: JournalEntry): JournalEntryRecord {
  return {
    id: row.id,
    periodType: row.periodType,
    periodKey: row.periodKey,
    occurredYear: row.occurredYear,
    datePrecision: row.datePrecision,
    isBackfilled: row.isBackfilled,
    encryptedPayload: row.encryptedPayload as unknown as CiphertextEnvelopeV1,
    keyVersion: row.keyVersion,
    version: row.version,
    syncSeq: row.syncSeq.toString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class JournalService {
  constructor(private readonly prisma: PrismaService) {}

  async listEntries(
    userId: string,
    opts: {
      fromPeriod?: string;
      toPeriod?: string;
      year?: number;
      periodType?: JournalPeriodType;
      includeDeleted?: boolean;
    },
  ): Promise<JournalEntryRecord[]> {
    const rows = await this.prisma.journalEntry.findMany({
      where: {
        userId,
        ...(opts.includeDeleted ? {} : { deletedAt: null }),
        ...(opts.periodType ? { periodType: opts.periodType } : {}),
        ...(opts.year !== undefined ? { occurredYear: opts.year } : {}),
        ...(opts.fromPeriod || opts.toPeriod
          ? {
              periodKey: {
                ...(opts.fromPeriod ? { gte: opts.fromPeriod } : {}),
                ...(opts.toPeriod ? { lte: opts.toPeriod } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ periodKey: 'desc' }],
    });
    return rows.map(serializeJournalEntry);
  }

  async getWeeklyByPeriod(
    userId: string,
    periodKey: string,
  ): Promise<JournalEntryRecord> {
    this.assertIsoWeek(periodKey);
    const row = await this.prisma.journalEntry.findFirst({
      where: {
        userId,
        periodType: 'WEEKLY',
        periodKey,
        deletedAt: null,
      },
    });
    if (!row) {
      throw new NotFoundException('Weekly journal entry not found');
    }
    return serializeJournalEntry(row);
  }

  async upsertWeekly(
    userId: string,
    periodKey: string,
    dto: UpsertWeeklyJournalDto,
  ): Promise<JournalEntryRecord> {
    this.assertIsoWeek(periodKey);
    const occurredYear = Number(periodKey.slice(0, 4));

    const existing = await this.prisma.journalEntry.findFirst({
      where: {
        userId,
        periodType: 'WEEKLY',
        periodKey,
        deletedAt: null,
      },
    });

    if (!existing) {
      if (dto.expectedVersion !== undefined) {
        throw new ConflictException({
          message: 'Journal entry was deleted or changed in another session',
        });
      }
      try {
        const created = await this.prisma.journalEntry.create({
          data: {
            id: dto.id,
            userId,
            periodType: 'WEEKLY',
            periodKey,
            occurredYear,
            datePrecision: dto.datePrecision,
            isBackfilled: dto.isBackfilled,
            keyVersion: dto.keyVersion,
            encryptedPayload: toInputJson(dto.encryptedPayload),
          },
        });
        return serializeJournalEntry(created);
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          throw new ConflictException(
            'Weekly journal entry already exists for this period',
          );
        }
        throw err;
      }
    }

    if (dto.expectedVersion === undefined || dto.expectedVersion !== existing.version) {
      throw new ConflictException({
        message: 'Journal entry was modified in another session',
        currentVersion: existing.version,
        currentId: existing.id,
      });
    }

    const updated = await this.prisma.journalEntry.updateMany({
      where: {
        id: existing.id,
        userId,
        version: dto.expectedVersion,
        deletedAt: null,
      },
      data: {
        datePrecision: dto.datePrecision,
        isBackfilled: dto.isBackfilled,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
        version: { increment: 1 },
      },
    });

    if (updated.count !== 1) {
      throw new ConflictException('Journal entry was modified in another session');
    }

    const reloaded = await this.prisma.journalEntry.findFirst({
      where: { id: existing.id, userId },
    });
    if (!reloaded) {
      throw new NotFoundException('Weekly journal entry not found');
    }
    return serializeJournalEntry(reloaded);
  }

  async deleteEntry(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<JournalEntryRecord> {
    const result = await this.prisma.journalEntry.updateMany({
      where: { id, userId, version: expectedVersion, deletedAt: null },
      data: {
        deletedAt: new Date(),
        version: { increment: 1 },
      },
    });

    if (result.count !== 1) {
      const existing = await this.prisma.journalEntry.findFirst({
        where: { id, userId },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Journal entry not found');
      }
      throw new ConflictException({
        message: 'Journal entry was modified in another session',
        currentVersion: existing.version,
      });
    }

    const deleted = await this.prisma.journalEntry.findFirst({
      where: { id, userId },
    });
    if (!deleted) {
      throw new NotFoundException('Journal entry not found');
    }
    return serializeJournalEntry(deleted);
  }

  private assertIsoWeek(periodKey: string): void {
    if (!PERIOD_KEY_PATTERNS.isoWeek.test(periodKey)) {
      throw new BadRequestException(
        'periodKey must be a canonical ISO week (YYYY-Www)',
      );
    }
    const year = Number(periodKey.slice(0, 4));
    if (year < 1900 || year > 2200) {
      throw new BadRequestException('ISO week year must be between 1900 and 2200');
    }
  }
}
