import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type Habit, type HabitLog } from '@prisma/client';
import {
  PERIOD_KEY_PATTERNS,
  type CiphertextEnvelopeV1,
  type HabitLogRecord,
  type HabitRecord,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type {
  BatchHabitLogItemDto,
  CreateHabitDto,
  UpdateHabitDto,
  UpsertHabitLogDto,
} from './dto/habits.dto';

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function serializeHabit(row: Habit): HabitRecord {
  return {
    id: row.id,
    sortOrder: row.sortOrder,
    isArchived: row.isArchived,
    encryptedPayload: row.encryptedPayload as unknown as CiphertextEnvelopeV1,
    keyVersion: row.keyVersion,
    version: row.version,
    syncSeq: row.syncSeq.toString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function serializeHabitLog(row: HabitLog): HabitLogRecord {
  return {
    id: row.id,
    habitId: row.habitId,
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
export class HabitsService {
  constructor(private readonly prisma: PrismaService) {}

  async listHabits(userId: string): Promise<HabitRecord[]> {
    const rows = await this.prisma.habit.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(serializeHabit);
  }

  async createHabit(userId: string, dto: CreateHabitDto): Promise<HabitRecord> {
    try {
      const created = await this.prisma.habit.create({
        data: {
          id: dto.id,
          userId,
          sortOrder: dto.sortOrder,
          isArchived: dto.isArchived,
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
        },
      });
      return serializeHabit(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Habit with this ID already exists');
      }
      throw err;
    }
  }

  async updateHabit(
    userId: string,
    id: string,
    dto: UpdateHabitDto,
  ): Promise<HabitRecord> {
    const result = await this.prisma.habit.updateMany({
      where: { id, userId, version: dto.expectedVersion, deletedAt: null },
      data: {
        sortOrder: dto.sortOrder,
        isArchived: dto.isArchived,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) {
      const existing = await this.prisma.habit.findFirst({ where: { id, userId } });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Habit not found');
      }
      throw new ConflictException({
        message: 'Habit was modified in another session',
        currentVersion: existing.version,
      });
    }
    const updated = await this.prisma.habit.findFirst({ where: { id, userId } });
    if (!updated) throw new NotFoundException('Habit not found');
    return serializeHabit(updated);
  }

  async deleteHabit(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<HabitRecord> {
    const result = await this.prisma.habit.updateMany({
      where: { id, userId, version: expectedVersion, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count !== 1) {
      const existing = await this.prisma.habit.findFirst({ where: { id, userId } });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Habit not found');
      }
      throw new ConflictException({
        message: 'Habit was modified in another session',
        currentVersion: existing.version,
      });
    }
    const deleted = await this.prisma.habit.findFirst({ where: { id, userId } });
    if (!deleted) throw new NotFoundException('Habit not found');
    return serializeHabit(deleted);
  }

  async listLogs(
    userId: string,
    opts: { fromPeriod?: string; toPeriod?: string; habitId?: string },
  ): Promise<HabitLogRecord[]> {
    const rows = await this.prisma.habitLog.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(opts.habitId ? { habitId: opts.habitId } : {}),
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
    return rows.map(serializeHabitLog);
  }

  async upsertLog(
    userId: string,
    habitId: string,
    periodKey: string,
    dto: UpsertHabitLogDto,
  ): Promise<HabitLogRecord> {
    return this.prisma.$transaction((tx) =>
      this.upsertLogWithTx(tx, userId, {
        id: dto.id,
        habitId,
        periodKey,
        keyVersion: dto.keyVersion,
        expectedVersion: dto.expectedVersion,
        encryptedPayload: dto.encryptedPayload,
      }),
    );
  }

  async batchUpsertLogs(
    userId: string,
    items: BatchHabitLogItemDto[],
  ): Promise<HabitLogRecord[]> {
    return this.prisma.$transaction(async (tx) => {
      const results: HabitLogRecord[] = [];
      for (const item of items) {
        results.push(await this.upsertLogWithTx(tx, userId, item));
      }
      return results;
    });
  }

  async deleteLog(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<HabitLogRecord> {
    const result = await this.prisma.habitLog.updateMany({
      where: { id, userId, version: expectedVersion, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count !== 1) {
      const existing = await this.prisma.habitLog.findFirst({ where: { id, userId } });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Habit log not found');
      }
      throw new ConflictException({
        message: 'Habit log was modified in another session',
        currentVersion: existing.version,
      });
    }
    const deleted = await this.prisma.habitLog.findFirst({ where: { id, userId } });
    if (!deleted) throw new NotFoundException('Habit log not found');
    return serializeHabitLog(deleted);
  }

  private async upsertLogWithTx(
    tx: Prisma.TransactionClient,
    userId: string,
    item: BatchHabitLogItemDto,
  ): Promise<HabitLogRecord> {
    if (!PERIOD_KEY_PATTERNS.day.test(item.periodKey)) {
      throw new BadRequestException('periodKey must be YYYY-MM-DD');
    }

    const habit = await tx.habit.findFirst({
      where: { id: item.habitId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!habit) {
      throw new NotFoundException('Habit not found');
    }

    const existing = await tx.habitLog.findFirst({
      where: { userId, habitId: item.habitId, periodKey: item.periodKey, deletedAt: null },
    });

    if (!existing) {
      if (item.expectedVersion !== undefined) {
        throw new ConflictException('Habit log was deleted or modified in another session');
      }
      const created = await tx.habitLog.create({
        data: {
          id: item.id,
          userId,
          habitId: item.habitId,
          periodKey: item.periodKey,
          occurredYear: Number(item.periodKey.slice(0, 4)),
          keyVersion: item.keyVersion,
          encryptedPayload: toInputJson(item.encryptedPayload),
        },
      });
      return serializeHabitLog(created);
    }

    if (
      item.expectedVersion !== undefined &&
      item.expectedVersion !== existing.version
    ) {
      throw new ConflictException({
        message: 'Habit log was modified in another session',
        currentVersion: existing.version,
        currentId: existing.id,
      });
    }

    const updated = await tx.habitLog.updateMany({
      where: { id: existing.id, userId, version: existing.version, deletedAt: null },
      data: {
        keyVersion: item.keyVersion,
        encryptedPayload: toInputJson(item.encryptedPayload),
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      throw new ConflictException('Habit log was modified in another session');
    }
    const reloaded = await tx.habitLog.findFirst({
      where: { id: existing.id, userId },
    });
    if (!reloaded) throw new NotFoundException('Habit log not found');
    return serializeHabitLog(reloaded);
  }
}
