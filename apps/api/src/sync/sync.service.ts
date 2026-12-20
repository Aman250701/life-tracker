import { BadRequestException, Injectable } from '@nestjs/common';
import {
  SYNCABLE_ENTITIES,
  type SyncResponse,
  type SyncableEntity,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import {
  serializeLifeEra,
  serializeMilestone,
} from '../life-grid/life-grid.service';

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

    const changes: SyncResponse['changes'] = {};
    let maxReturned = cursor;
    let minTruncatedSeq: bigint | null = null;
    let hasMore = false;

    const rawEras = entities.includes('life_eras')
      ? await this.prisma.lifeEra.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        })
      : [];

    const rawMilestones = entities.includes('life_milestones')
      ? await this.prisma.lifeMilestone.findMany({
          where: { userId, syncSeq: { gt: cursor } },
          orderBy: { syncSeq: 'asc' },
          take: limit + 1,
        })
      : [];

    const eraTruncated = rawEras.length > limit;
    const milestoneTruncated = rawMilestones.length > limit;
    const trimmedEras = eraTruncated ? rawEras.slice(0, limit) : rawEras;
    const trimmedMilestones = milestoneTruncated
      ? rawMilestones.slice(0, limit)
      : rawMilestones;

    if (eraTruncated && trimmedEras.length > 0) {
      hasMore = true;
      const last = trimmedEras[trimmedEras.length - 1]!.syncSeq;
      minTruncatedSeq = minTruncatedSeq === null || last < minTruncatedSeq ? last : minTruncatedSeq;
    }
    if (milestoneTruncated && trimmedMilestones.length > 0) {
      hasMore = true;
      const last = trimmedMilestones[trimmedMilestones.length - 1]!.syncSeq;
      minTruncatedSeq = minTruncatedSeq === null || last < minTruncatedSeq ? last : minTruncatedSeq;
    }

    // Clamp cross-table results to safe water mark when any table is truncated
    // so subsequent delta sync never skips rows from a truncated table.
    const safeCutoff = minTruncatedSeq;

    if (entities.includes('life_eras')) {
      const kept =
        safeCutoff === null
          ? trimmedEras
          : trimmedEras.filter((r) => r.syncSeq <= safeCutoff);
      for (const r of kept) {
        if (r.syncSeq > maxReturned) maxReturned = r.syncSeq;
      }
      changes.life_eras = kept.map(serializeLifeEra);
    }

    if (entities.includes('life_milestones')) {
      const kept =
        safeCutoff === null
          ? trimmedMilestones
          : trimmedMilestones.filter((r) => r.syncSeq <= safeCutoff);
      for (const r of kept) {
        if (r.syncSeq > maxReturned) maxReturned = r.syncSeq;
      }
      changes.life_milestones = kept.map(serializeMilestone);
    }

    const nextCursor = safeCutoff !== null ? safeCutoff : maxReturned;

    return {
      changes,
      nextCursor: nextCursor.toString(),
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
