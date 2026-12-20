import { BadRequestException, Injectable } from '@nestjs/common';
import {
  SYNCABLE_ENTITIES,
  type SyncResponse,
  type SyncableEntity,
} from '@life-tracker/contracts';
import { serializeJournalEntry } from '../journal/journal.service';
import {
  serializeLifeEra,
  serializeMilestone,
} from '../life-grid/life-grid.service';
import { PrismaService } from '../prisma/prisma.service';

const ALLOWED_SET = new Set<string>(SYNCABLE_ENTITIES);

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

    const wantEras = entities.includes('life_eras');
    const wantMilestones = entities.includes('life_milestones');
    const wantJournal = entities.includes('journal_entries');

    const [rawEras, rawMilestones, rawJournal] = await Promise.all([
      wantEras
        ? this.prisma.lifeEra.findMany({
            where: { userId, syncSeq: { gt: cursor } },
            orderBy: { syncSeq: 'asc' },
            take: limit + 1,
          })
        : Promise.resolve([]),
      wantMilestones
        ? this.prisma.lifeMilestone.findMany({
            where: { userId, syncSeq: { gt: cursor } },
            orderBy: { syncSeq: 'asc' },
            take: limit + 1,
          })
        : Promise.resolve([]),
      wantJournal
        ? this.prisma.journalEntry.findMany({
            where: { userId, syncSeq: { gt: cursor } },
            orderBy: { syncSeq: 'asc' },
            take: limit + 1,
          })
        : Promise.resolve([]),
    ]);

    let minTruncatedSeq: bigint | null = null;
    let hasMore = false;

    const recordCutoff = <T extends { syncSeq: bigint }>(rows: T[]): T[] => {
      if (rows.length <= limit) return rows;
      hasMore = true;
      const trimmed = rows.slice(0, limit);
      const last = trimmed[trimmed.length - 1]?.syncSeq;
      if (last !== undefined && (minTruncatedSeq === null || last < minTruncatedSeq)) {
        minTruncatedSeq = last;
      }
      return trimmed;
    };

    const trimmedEras = recordCutoff(rawEras);
    const trimmedMilestones = recordCutoff(rawMilestones);
    const trimmedJournal = recordCutoff(rawJournal);

    const cutoff = minTruncatedSeq;
    let maxReturned = cursor;
    const clamp = <T extends { syncSeq: bigint }>(rows: T[]): T[] => {
      const kept = cutoff === null ? rows : rows.filter((r) => r.syncSeq <= cutoff);
      for (const r of kept) {
        if (r.syncSeq > maxReturned) maxReturned = r.syncSeq;
      }
      return kept;
    };

    const changes: SyncResponse['changes'] = {};
    if (wantEras) {
      changes.life_eras = clamp(trimmedEras).map(serializeLifeEra);
    }
    if (wantMilestones) {
      changes.life_milestones = clamp(trimmedMilestones).map(serializeMilestone);
    }
    if (wantJournal) {
      changes.journal_entries = clamp(trimmedJournal).map(serializeJournalEntry);
    }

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
