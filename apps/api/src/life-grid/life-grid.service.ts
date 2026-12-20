import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type LifeEra, type LifeMilestone } from '@prisma/client';
import type {
  CiphertextEnvelopeV1,
  LifeEraRecord,
  LifeMilestoneRecord,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateLifeEraDto,
  CreateMilestoneDto,
  UpdateLifeEraDto,
  UpdateMilestoneDto,
} from './dto/life-grid.dto';

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function serializeLifeEra(row: LifeEra): LifeEraRecord {
  return {
    id: row.id,
    startYear: row.startYear,
    endYear: row.endYear,
    datePrecision: row.datePrecision,
    sortOrder: row.sortOrder,
    encryptedPayload: row.encryptedPayload as unknown as CiphertextEnvelopeV1,
    keyVersion: row.keyVersion,
    version: row.version,
    syncSeq: row.syncSeq.toString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeMilestone(row: LifeMilestone): LifeMilestoneRecord {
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
export class LifeGridService {
  constructor(private readonly prisma: PrismaService) {}

  async listEras(userId: string, includeDeleted = false): Promise<LifeEraRecord[]> {
    const rows = await this.prisma.lifeEra.findMany({
      where: {
        userId,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      orderBy: [{ sortOrder: 'asc' }, { startYear: 'asc' }],
    });
    return rows.map(serializeLifeEra);
  }

  async createEra(userId: string, dto: CreateLifeEraDto): Promise<LifeEraRecord> {
    try {
      const created = await this.prisma.lifeEra.create({
        data: {
          id: dto.id,
          userId,
          startYear: dto.startYear,
          endYear: dto.endYear ?? null,
          datePrecision: dto.datePrecision,
          sortOrder: dto.sortOrder,
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
        },
      });
      return serializeLifeEra(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Life era with this ID already exists');
      }
      throw err;
    }
  }

  async updateEra(
    userId: string,
    id: string,
    dto: UpdateLifeEraDto,
  ): Promise<LifeEraRecord> {
    const result = await this.prisma.lifeEra.updateMany({
      where: { id, userId, version: dto.expectedVersion, deletedAt: null },
      data: {
        startYear: dto.startYear,
        endYear: dto.endYear ?? null,
        datePrecision: dto.datePrecision,
        sortOrder: dto.sortOrder,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
        version: { increment: 1 },
      },
    });

    if (result.count !== 1) {
      const existing = await this.prisma.lifeEra.findFirst({
        where: { id, userId },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Life era not found');
      }
      throw new ConflictException({
        message: 'Life era was modified in another session',
        currentVersion: existing.version,
      });
    }

    const updated = await this.prisma.lifeEra.findFirst({
      where: { id, userId },
    });
    if (!updated) throw new NotFoundException('Life era not found');
    return serializeLifeEra(updated);
  }

  async deleteEra(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<LifeEraRecord> {
    const result = await this.prisma.lifeEra.updateMany({
      where: { id, userId, version: expectedVersion, deletedAt: null },
      data: {
        deletedAt: new Date(),
        version: { increment: 1 },
      },
    });

    if (result.count !== 1) {
      const existing = await this.prisma.lifeEra.findFirst({
        where: { id, userId },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Life era not found');
      }
      throw new ConflictException({
        message: 'Life era was modified in another session',
        currentVersion: existing.version,
      });
    }

    const deleted = await this.prisma.lifeEra.findFirst({
      where: { id, userId },
    });
    if (!deleted) throw new NotFoundException('Life era not found');
    return serializeLifeEra(deleted);
  }

  async listMilestones(
    userId: string,
    opts: { fromYear?: number; toYear?: number; includeDeleted?: boolean },
  ): Promise<LifeMilestoneRecord[]> {
    const rows = await this.prisma.lifeMilestone.findMany({
      where: {
        userId,
        ...(opts.includeDeleted ? {} : { deletedAt: null }),
        ...(opts.fromYear !== undefined || opts.toYear !== undefined
          ? {
              occurredYear: {
                ...(opts.fromYear !== undefined ? { gte: opts.fromYear } : {}),
                ...(opts.toYear !== undefined ? { lte: opts.toYear } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ occurredYear: 'asc' }, { periodKey: 'asc' }],
    });
    return rows.map(serializeMilestone);
  }

  async createMilestone(
    userId: string,
    dto: CreateMilestoneDto,
  ): Promise<LifeMilestoneRecord> {
    try {
      const created = await this.prisma.lifeMilestone.create({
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
      return serializeMilestone(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Milestone with this ID already exists');
      }
      throw err;
    }
  }

  async updateMilestone(
    userId: string,
    id: string,
    dto: UpdateMilestoneDto,
  ): Promise<LifeMilestoneRecord> {
    const result = await this.prisma.lifeMilestone.updateMany({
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
      const existing = await this.prisma.lifeMilestone.findFirst({
        where: { id, userId },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Milestone not found');
      }
      throw new ConflictException({
        message: 'Milestone was modified in another session',
        currentVersion: existing.version,
      });
    }

    const updated = await this.prisma.lifeMilestone.findFirst({
      where: { id, userId },
    });
    if (!updated) throw new NotFoundException('Milestone not found');
    return serializeMilestone(updated);
  }

  async deleteMilestone(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<LifeMilestoneRecord> {
    const result = await this.prisma.lifeMilestone.updateMany({
      where: { id, userId, version: expectedVersion, deletedAt: null },
      data: {
        deletedAt: new Date(),
        version: { increment: 1 },
      },
    });

    if (result.count !== 1) {
      const existing = await this.prisma.lifeMilestone.findFirst({
        where: { id, userId },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Milestone not found');
      }
      throw new ConflictException({
        message: 'Milestone was modified in another session',
        currentVersion: existing.version,
      });
    }

    const deleted = await this.prisma.lifeMilestone.findFirst({
      where: { id, userId },
    });
    if (!deleted) throw new NotFoundException('Milestone not found');
    return serializeMilestone(deleted);
  }
}
