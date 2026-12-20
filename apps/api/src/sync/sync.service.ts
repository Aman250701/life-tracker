import { BadRequestException, Injectable } from '@nestjs/common';
import {
  SYNCABLE_ENTITIES,
  type SyncResponse,
  type SyncableEntity,
} from '@life-tracker/contracts';
import { serializeGoal, serializeGoalCheckIn } from '../goals/goals.service';
import { serializeHabit, serializeHabitLog } from '../habits/habits.service';
import { serializeHealthRecord } from '../health-records/health-records.service';
import { serializeJournalEntry } from '../journal/journal.service';
import {
  serializeLifeEra,
  serializeMilestone,
} from '../life-grid/life-grid.service';
import { PrismaService } from '../prisma/prisma.service';

const ALLOWED_SET = new Set<string>(SYNCABLE_ENTITIES);

interface SyncableRow {
  syncSeq: bigint;
}

@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService) {}

  async deltaSync(
    userId: string,
    opts: { cursorRaw?: string; limitRaw?: string; entitiesRaw?: string },
  ): Promise<SyncResponse> {
    const cursor = this.parseCursor(opts.cursorRaw);
    const limit = this.parseLimit(opts.limitRaw);
    const entities = this.parseEntities(opts.entitiesRaw);

    const fetchTable = async <T extends SyncableRow>(
      entity: SyncableEntity,
      loader: () => Promise<T[]>,
    ): Promise<T[]> => (entities.includes(entity) ? loader() : []);

    const [
      rawEras,
      rawMilestones,
      rawJournal,
      rawGoals,
      rawCheckIns,
      rawHabits,
      rawHabitLogs,
      rawHealth,
    ] = await Promise.all([
      fetchTable('life_eras', () =>
        this.prisma.lifeEra.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        }),
      ),
      fetchTable('life_milestones', () =>
        this.prisma.lifeMilestone.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        }),
      ),
      fetchTable('journal_entries', () =>
        this.prisma.journalEntry.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        }),
      ),
      fetchTable('goals', () =>
        this.prisma.goal.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        }),
      ),
      fetchTable('goal_check_ins', () =>
        this.prisma.goalCheckIn.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        }),
      ),
      fetchTable('habits', () =>
        this.prisma.habit.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        }),
      ),
      fetchTable('habit_logs', () =>
        this.prisma.habitLog.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        }),
      ),
      fetchTable('health_records', () =>
        this.prisma.healthRecord.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        }),
      ),
    ]);

    let minTruncatedSeq: bigint | null = null;
    let hasMore = false;
    const recordCutoff = <T extends SyncableRow>(rows: T[]): T[] => {
      if (rows.length <= limit) return rows;
      hasMore = true;
      const trimmed = rows.slice(0, limit);
      const last = trimmed[trimmed.length - 1]?.syncSeq;
      if (last !== undefined && (minTruncatedSeq === null || last < minTruncatedSeq)) {
        minTruncatedSeq = last;
      }
      return trimmed;
    };

    const eras = recordCutoff(rawEras);
    const milestones = recordCutoff(rawMilestones);
    const journal = recordCutoff(rawJournal);
    const goals = recordCutoff(rawGoals);
    const checkIns = recordCutoff(rawCheckIns);
    const habits = recordCutoff(rawHabits);
    const habitLogs = recordCutoff(rawHabitLogs);
    const health = recordCutoff(rawHealth);

    const cutoff = minTruncatedSeq;
    let maxReturned = cursor;
    const clamp = <T extends SyncableRow>(rows: T[]): T[] => {
      const kept = cutoff === null ? rows : rows.filter((r) => r.syncSeq <= cutoff);
      for (const r of kept) {
        if (r.syncSeq > maxReturned) maxReturned = r.syncSeq;
      }
      return kept;
    };

    const changes: SyncResponse['changes'] = {};
    if (entities.includes('life_eras')) changes.life_eras = clamp(eras).map(serializeLifeEra);
    if (entities.includes('life_milestones')) changes.life_milestones = clamp(milestones).map(serializeMilestone);
    if (entities.includes('journal_entries')) changes.journal_entries = clamp(journal).map(serializeJournalEntry);
    if (entities.includes('goals')) changes.goals = clamp(goals).map(serializeGoal);
    if (entities.includes('goal_check_ins')) changes.goal_check_ins = clamp(checkIns).map(serializeGoalCheckIn);
    if (entities.includes('habits')) changes.habits = clamp(habits).map(serializeHabit);
    if (entities.includes('habit_logs')) changes.habit_logs = clamp(habitLogs).map(serializeHabitLog);
    if (entities.includes('health_records')) changes.health_records = clamp(health).map(serializeHealthRecord);

    return {
      changes,
      nextCursor: (cutoff !== null ? cutoff : maxReturned).toString(),
      hasMore,
    };
  }

  private parseCursor(raw?: string): bigint {
    if (!raw || raw.trim().length === 0) return 0n;
    if (!/^\d+$/.test(raw.trim())) {
      throw new BadRequestException('cursor must be a non-negative integer string');
    }
    return BigInt(raw.trim());
  }

  private parseLimit(raw?: string): number {
    if (!raw || raw.trim().length === 0) return 500;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 1000) {
      throw new BadRequestException('limit must be an integer between 1 and 1000');
    }
    return n;
  }

  private parseEntities(raw?: string): SyncableEntity[] {
    if (!raw || raw.trim().length === 0) {
      return [...SYNCABLE_ENTITIES];
    }
    const list = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const item of list) {
      if (!ALLOWED_SET.has(item)) {
        throw new BadRequestException(`Unknown sync entity "${item}"`);
      }
    }
    return Array.from(new Set(list)) as SyncableEntity[];
  }
}
