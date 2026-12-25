import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type MediaItem, type MediaSession } from '@prisma/client';
import type {
  CiphertextEnvelopeV1,
  MediaItemRecord,
  MediaSessionRecord,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateMediaItemDto,
  CreateMediaSessionDto,
  UpdateMediaItemDto,
} from './dto/library.dto';

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function serializeMediaItem(row: MediaItem): MediaItemRecord {
  return {
    id: row.id,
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

export function serializeMediaSession(row: MediaSession): MediaSessionRecord {
  return {
    id: row.id,
    mediaItemId: row.mediaItemId,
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
export class LibraryService {
  constructor(private readonly prisma: PrismaService) {}

  async listItems(userId: string, year?: number): Promise<MediaItemRecord[]> {
    const rows = await this.prisma.mediaItem.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(year !== undefined ? { occurredYear: year } : {}),
      },
      orderBy: [{ updatedAt: 'desc' }],
    });
    return rows.map(serializeMediaItem);
  }

  async createItem(
    userId: string,
    dto: CreateMediaItemDto,
  ): Promise<MediaItemRecord> {
    try {
      const created = await this.prisma.mediaItem.create({
        data: {
          id: dto.id,
          userId,
          occurredYear: dto.occurredYear ?? null,
          datePrecision: dto.datePrecision,
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
        },
      });
      return serializeMediaItem(created);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Media item ID already exists');
      }
      throw err;
    }
  }

  async updateItem(
    userId: string,
    id: string,
    dto: UpdateMediaItemDto,
  ): Promise<MediaItemRecord> {
    const existing = await this.prisma.mediaItem.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Media item not found');

    const result = await this.prisma.mediaItem.updateMany({
      where: { id, userId, deletedAt: null, version: dto.expectedVersion },
      data: {
        occurredYear: dto.occurredYear ?? null,
        datePrecision: dto.datePrecision,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
        version: { increment: 1 },
      },
    });
    if (result.count === 0) {
      throw new ConflictException('Media item was modified elsewhere; sync and retry');
    }
    const updated = await this.prisma.mediaItem.findFirstOrThrow({
      where: { id, userId },
    });
    return serializeMediaItem(updated);
  }

  async deleteItem(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<MediaItemRecord> {
    const existing = await this.prisma.mediaItem.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Media item not found');

    const now = new Date();
    const deleted = await this.prisma.$transaction(async (tx) => {
      const result = await tx.mediaItem.updateMany({
        where: { id, userId, deletedAt: null, version: expectedVersion },
        data: { deletedAt: now, version: { increment: 1 } },
      });
      if (result.count === 0) {
        throw new ConflictException('Media item was modified elsewhere; sync and retry');
      }
      await tx.mediaSession.updateMany({
        where: { mediaItemId: id, userId, deletedAt: null },
        data: { deletedAt: now, version: { increment: 1 } },
      });
      return tx.mediaItem.findFirstOrThrow({ where: { id, userId } });
    });
    return serializeMediaItem(deleted);
  }

  async listSessions(
    userId: string,
    mediaItemId: string,
  ): Promise<MediaSessionRecord[]> {
    await this.assertItemOwnership(userId, mediaItemId);
    const rows = await this.prisma.mediaSession.findMany({
      where: { userId, mediaItemId, deletedAt: null },
      orderBy: [{ periodKey: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(serializeMediaSession);
  }

  async createSession(
    userId: string,
    mediaItemId: string,
    dto: CreateMediaSessionDto,
  ): Promise<MediaSessionRecord> {
    await this.assertItemOwnership(userId, mediaItemId);
    try {
      const created = await this.prisma.mediaSession.create({
        data: {
          id: dto.id,
          userId,
          mediaItemId,
          periodKey: dto.periodKey,
          occurredYear: dto.occurredYear,
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
        },
      });
      return serializeMediaSession(created);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Media session ID already exists');
      }
      throw err;
    }
  }

  async deleteSession(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<MediaSessionRecord> {
    const existing = await this.prisma.mediaSession.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Media session not found');

    const result = await this.prisma.mediaSession.updateMany({
      where: { id, userId, deletedAt: null, version: expectedVersion },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count === 0) {
      throw new ConflictException('Media session was modified elsewhere; sync and retry');
    }
    const deleted = await this.prisma.mediaSession.findFirstOrThrow({
      where: { id, userId },
    });
    return serializeMediaSession(deleted);
  }

  private async assertItemOwnership(
    userId: string,
    mediaItemId: string,
  ): Promise<void> {
    const item = await this.prisma.mediaItem.findFirst({
      where: { id: mediaItemId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!item) throw new NotFoundException('Media item not found');
  }
}
