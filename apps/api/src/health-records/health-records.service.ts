import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type HealthRecord } from '@prisma/client';
import type {
  CiphertextEnvelopeV1,
  HealthRecordItem,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateHealthRecordDto,
  UpdateHealthRecordDto,
} from './dto/health-records.dto';

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function serializeHealthRecord(row: HealthRecord): HealthRecordItem {
  return {
    id: row.id,
    periodKey: row.periodKey,
    occurredYear: row.occurredYear,
    datePrecision: row.datePrecision,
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
export class HealthRecordsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    opts: { fromPeriod?: string; toPeriod?: string; year?: number },
  ): Promise<HealthRecordItem[]> {
    const rows = await this.prisma.healthRecord.findMany({
      where: {
        userId,
        deletedAt: null,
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
      orderBy: [{ occurredYear: 'desc' }, { periodKey: 'desc' }],
    });
    return rows.map(serializeHealthRecord);
  }

  async create(userId: string, dto: CreateHealthRecordDto): Promise<HealthRecordItem> {
    try {
      const created = await this.prisma.healthRecord.create({
        data: {
          id: dto.id,
          userId,
          periodKey: dto.periodKey,
          occurredYear: dto.occurredYear,
          datePrecision: dto.datePrecision,
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
        },
      });
      return serializeHealthRecord(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Health record with this ID already exists');
      }
      throw err;
    }
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateHealthRecordDto,
  ): Promise<HealthRecordItem> {
    const result = await this.prisma.healthRecord.updateMany({
      where: { id, userId, version: dto.expectedVersion, deletedAt: null },
      data: {
        periodKey: dto.periodKey,
        occurredYear: dto.occurredYear,
        datePrecision: dto.datePrecision,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) {
      const existing = await this.prisma.healthRecord.findFirst({ where: { id, userId } });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Health record not found');
      }
      throw new ConflictException({
        message: 'Health record was modified in another session',
        currentVersion: existing.version,
      });
    }
    const updated = await this.prisma.healthRecord.findFirst({ where: { id, userId } });
    if (!updated) throw new NotFoundException('Health record not found');
    return serializeHealthRecord(updated);
  }

  async remove(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<HealthRecordItem> {
    const result = await this.prisma.healthRecord.updateMany({
      where: { id, userId, version: expectedVersion, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count !== 1) {
      const existing = await this.prisma.healthRecord.findFirst({ where: { id, userId } });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Health record not found');
      }
      throw new ConflictException({
        message: 'Health record was modified in another session',
        currentVersion: existing.version,
      });
    }
    const deleted = await this.prisma.healthRecord.findFirst({ where: { id, userId } });
    if (!deleted) throw new NotFoundException('Health record not found');
    return serializeHealthRecord(deleted);
  }
}
