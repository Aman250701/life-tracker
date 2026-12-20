import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type Goal, type GoalCheckIn } from '@prisma/client';
import type {
  CiphertextEnvelopeV1,
  GoalCheckInRecord,
  GoalGranularity,
  GoalRecord,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateGoalCheckInDto,
  CreateGoalDto,
  UpdateGoalDto,
} from './dto/goals.dto';

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function serializeGoal(row: Goal): GoalRecord {
  return {
    id: row.id,
    parentGoalId: row.parentGoalId,
    granularity: row.granularity,
    periodKey: row.periodKey,
    occurredYear: row.occurredYear,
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

export function serializeGoalCheckIn(row: GoalCheckIn): GoalCheckInRecord {
  return {
    id: row.id,
    goalId: row.goalId,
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
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  async listGoals(
    userId: string,
    opts: {
      granularity?: GoalGranularity;
      periodKey?: string;
      year?: number;
      parentGoalId?: string;
    },
  ): Promise<GoalRecord[]> {
    const rows = await this.prisma.goal.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(opts.granularity ? { granularity: opts.granularity } : {}),
        ...(opts.periodKey ? { periodKey: opts.periodKey } : {}),
        ...(opts.year !== undefined ? { occurredYear: opts.year } : {}),
        ...(opts.parentGoalId ? { parentGoalId: opts.parentGoalId } : {}),
      },
      orderBy: [{ occurredYear: 'desc' }, { sortOrder: 'asc' }],
    });
    return rows.map(serializeGoal);
  }

  async createGoal(userId: string, dto: CreateGoalDto): Promise<GoalRecord> {
    if (dto.parentGoalId) {
      if (dto.parentGoalId === dto.id) {
        throw new BadRequestException('A goal cannot be its own parent');
      }
      await this.assertGoalOwnership(userId, dto.parentGoalId);
    }

    try {
      const created = await this.prisma.goal.create({
        data: {
          id: dto.id,
          userId,
          parentGoalId: dto.parentGoalId ?? null,
          granularity: dto.granularity,
          periodKey: dto.periodKey,
          occurredYear: dto.occurredYear,
          sortOrder: dto.sortOrder,
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
        },
      });
      return serializeGoal(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Goal with this ID already exists');
      }
      throw err;
    }
  }

  async updateGoal(
    userId: string,
    id: string,
    dto: UpdateGoalDto,
  ): Promise<GoalRecord> {
    if (dto.parentGoalId) {
      if (dto.parentGoalId === id) {
        throw new BadRequestException('A goal cannot be its own parent');
      }
      await this.assertGoalOwnership(userId, dto.parentGoalId);
    }

    const result = await this.prisma.goal.updateMany({
      where: { id, userId, version: dto.expectedVersion, deletedAt: null },
      data: {
        parentGoalId: dto.parentGoalId ?? null,
        granularity: dto.granularity,
        periodKey: dto.periodKey,
        occurredYear: dto.occurredYear,
        sortOrder: dto.sortOrder,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
        version: { increment: 1 },
      },
    });

    if (result.count !== 1) {
      const existing = await this.prisma.goal.findFirst({
        where: { id, userId },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Goal not found');
      }
      throw new ConflictException({
        message: 'Goal was modified in another session',
        currentVersion: existing.version,
      });
    }

    const updated = await this.prisma.goal.findFirst({ where: { id, userId } });
    if (!updated) throw new NotFoundException('Goal not found');
    return serializeGoal(updated);
  }

  async deleteGoal(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<GoalRecord> {
    const result = await this.prisma.goal.updateMany({
      where: { id, userId, version: expectedVersion, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });

    if (result.count !== 1) {
      const existing = await this.prisma.goal.findFirst({ where: { id, userId } });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Goal not found');
      }
      throw new ConflictException({
        message: 'Goal was modified in another session',
        currentVersion: existing.version,
      });
    }

    const deleted = await this.prisma.goal.findFirst({ where: { id, userId } });
    if (!deleted) throw new NotFoundException('Goal not found');
    return serializeGoal(deleted);
  }

  async listCheckIns(userId: string, goalId: string): Promise<GoalCheckInRecord[]> {
    await this.assertGoalOwnership(userId, goalId);
    const rows = await this.prisma.goalCheckIn.findMany({
      where: { userId, goalId, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }],
    });
    return rows.map(serializeGoalCheckIn);
  }

  async createCheckIn(
    userId: string,
    goalId: string,
    dto: CreateGoalCheckInDto,
  ): Promise<GoalCheckInRecord> {
    await this.assertGoalOwnership(userId, goalId);
    const created = await this.prisma.goalCheckIn.create({
      data: {
        id: dto.id,
        userId,
        goalId,
        periodKey: dto.periodKey,
        occurredYear: dto.occurredYear,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
      },
    });
    return serializeGoalCheckIn(created);
  }

  async deleteCheckIn(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<GoalCheckInRecord> {
    const result = await this.prisma.goalCheckIn.updateMany({
      where: { id, userId, version: expectedVersion, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count !== 1) {
      const existing = await this.prisma.goalCheckIn.findFirst({
        where: { id, userId },
      });
      if (!existing || existing.deletedAt !== null) {
        throw new NotFoundException('Goal check-in not found');
      }
      throw new ConflictException({
        message: 'Goal check-in was modified in another session',
        currentVersion: existing.version,
      });
    }
    const deleted = await this.prisma.goalCheckIn.findFirst({ where: { id, userId } });
    if (!deleted) throw new NotFoundException('Goal check-in not found');
    return serializeGoalCheckIn(deleted);
  }

  private async assertGoalOwnership(userId: string, goalId: string): Promise<void> {
    const found = await this.prisma.goal.findFirst({
      where: { id: goalId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!found) {
      throw new NotFoundException('Goal not found');
    }
  }
}
