import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  type Retrospective,
  type RetrospectivePeriodType,
} from '@prisma/client';
import type {
  CiphertextEnvelopeV1,
  RetrospectiveRecord,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type { UpsertRetrospectiveDto } from './dto/retrospectives.dto';

const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const YEAR_KEY_REGEX = /^\d{4}$/;

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function serializeRetrospective(row: Retrospective): RetrospectiveRecord {
  return {
    id: row.id,
    periodType: row.periodType,
    periodKey: row.periodKey,
    occurredYear: row.occurredYear,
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
export class RetrospectivesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    opts: { periodType?: RetrospectivePeriodType; year?: number },
  ): Promise<RetrospectiveRecord[]> {
    const rows = await this.prisma.retrospective.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(opts.periodType ? { periodType: opts.periodType } : {}),
        ...(opts.year !== undefined ? { occurredYear: opts.year } : {}),
      },
      orderBy: [{ periodKey: 'desc' }],
    });
    return rows.map(serializeRetrospective);
  }

  async upsert(
    userId: string,
    periodType: RetrospectivePeriodType,
    periodKey: string,
    dto: UpsertRetrospectiveDto,
  ): Promise<RetrospectiveRecord> {
    if (periodType === 'MONTHLY' && !MONTH_KEY_REGEX.test(periodKey)) {
      throw new BadRequestException('Monthly periodKey must use YYYY-MM format');
    }
    if (periodType === 'YEARLY' && !YEAR_KEY_REGEX.test(periodKey)) {
      throw new BadRequestException('Yearly periodKey must use YYYY format');
    }
    const occurredYear = Number(periodKey.slice(0, 4));
    if (occurredYear < 1900 || occurredYear > 2200) {
      throw new BadRequestException('periodKey year must be between 1900 and 2200');
    }

    const existing = await this.prisma.retrospective.findFirst({
      where: { userId, periodType, periodKey, deletedAt: null },
    });

    if (existing) {
      if (
        dto.expectedVersion !== undefined &&
        existing.version !== dto.expectedVersion
      ) {
        throw new ConflictException(
          'Retrospective was modified elsewhere; sync and retry',
        );
      }
      const updatedCount = await this.prisma.retrospective.updateMany({
        where: {
          id: existing.id,
          userId,
          deletedAt: null,
          version: existing.version,
        },
        data: {
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
          version: { increment: 1 },
        },
      });
      if (updatedCount.count === 0) {
        throw new ConflictException(
          'Retrospective was modified elsewhere; sync and retry',
        );
      }
      const updated = await this.prisma.retrospective.findFirstOrThrow({
        where: { id: existing.id, userId },
      });
      return serializeRetrospective(updated);
    }

    try {
      const created = await this.prisma.retrospective.create({
        data: {
          id: dto.id,
          userId,
          periodType,
          periodKey,
          occurredYear,
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
        },
      });
      return serializeRetrospective(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'A retrospective for this period already exists; sync and retry',
        );
      }
      throw err;
    }
  }

  async delete(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<RetrospectiveRecord> {
    const existing = await this.prisma.retrospective.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Retrospective not found');

    const result = await this.prisma.retrospective.updateMany({
      where: { id, userId, deletedAt: null, version: expectedVersion },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count === 0) {
      throw new ConflictException(
        'Retrospective was modified elsewhere; sync and retry',
      );
    }
    const deleted = await this.prisma.retrospective.findFirstOrThrow({
      where: { id, userId },
    });
    return serializeRetrospective(deleted);
  }
}
