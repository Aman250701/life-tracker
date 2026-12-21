import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type Trip, type TripStop } from '@prisma/client';
import type {
  CiphertextEnvelopeV1,
  TripRecord,
  TripStopRecord,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateTripDto,
  CreateTripStopDto,
  ReorderTripStopsDto,
  UpdateTripDto,
  UpdateTripStopDto,
} from './dto/travel.dto';

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export function serializeTrip(row: Trip): TripRecord {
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

export function serializeTripStop(row: TripStop): TripStopRecord {
  return {
    id: row.id,
    tripId: row.tripId,
    stopOrder: row.stopOrder,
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
export class TravelService {
  constructor(private readonly prisma: PrismaService) {}

  async listTrips(userId: string, year?: number): Promise<TripRecord[]> {
    const rows = await this.prisma.trip.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(year !== undefined ? { occurredYear: year } : {}),
      },
      orderBy: [{ occurredYear: 'desc' }, { periodKey: 'desc' }],
    });
    return rows.map(serializeTrip);
  }

  async createTrip(userId: string, dto: CreateTripDto): Promise<TripRecord> {
    try {
      const created = await this.prisma.trip.create({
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
      return serializeTrip(created);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Trip ID already exists');
      }
      throw err;
    }
  }

  async updateTrip(
    userId: string,
    id: string,
    dto: UpdateTripDto,
  ): Promise<TripRecord> {
    const existing = await this.prisma.trip.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Trip not found');

    const result = await this.prisma.trip.updateMany({
      where: { id, userId, deletedAt: null, version: dto.expectedVersion },
      data: {
        periodKey: dto.periodKey,
        occurredYear: dto.occurredYear,
        datePrecision: dto.datePrecision,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
        version: { increment: 1 },
      },
    });
    if (result.count === 0) {
      throw new ConflictException('Trip was modified elsewhere; sync and retry');
    }
    const updated = await this.prisma.trip.findFirstOrThrow({
      where: { id, userId },
    });
    return serializeTrip(updated);
  }

  async deleteTrip(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<TripRecord> {
    const existing = await this.prisma.trip.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Trip not found');

    const now = new Date();
    const deleted = await this.prisma.$transaction(async (tx) => {
      const result = await tx.trip.updateMany({
        where: { id, userId, deletedAt: null, version: expectedVersion },
        data: { deletedAt: now, version: { increment: 1 } },
      });
      if (result.count === 0) {
        throw new ConflictException('Trip was modified elsewhere; sync and retry');
      }
      await tx.tripStop.updateMany({
        where: { tripId: id, userId, deletedAt: null },
        data: { deletedAt: now, version: { increment: 1 } },
      });
      return tx.trip.findFirstOrThrow({ where: { id, userId } });
    });
    return serializeTrip(deleted);
  }

  async listStops(userId: string, tripId: string): Promise<TripStopRecord[]> {
    await this.assertTripOwnership(userId, tripId);
    const rows = await this.prisma.tripStop.findMany({
      where: { userId, tripId, deletedAt: null },
      orderBy: [{ stopOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(serializeTripStop);
  }

  async createStop(
    userId: string,
    tripId: string,
    dto: CreateTripStopDto,
  ): Promise<TripStopRecord> {
    await this.assertTripOwnership(userId, tripId);
    try {
      const created = await this.prisma.tripStop.create({
        data: {
          id: dto.id,
          userId,
          tripId,
          stopOrder: dto.stopOrder,
          occurredYear: dto.occurredYear,
          datePrecision: dto.datePrecision,
          keyVersion: dto.keyVersion,
          encryptedPayload: toInputJson(dto.encryptedPayload),
        },
      });
      return serializeTripStop(created);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Trip stop ID already exists');
      }
      throw err;
    }
  }

  async updateStop(
    userId: string,
    id: string,
    dto: UpdateTripStopDto,
  ): Promise<TripStopRecord> {
    const existing = await this.prisma.tripStop.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Trip stop not found');

    const result = await this.prisma.tripStop.updateMany({
      where: { id, userId, deletedAt: null, version: dto.expectedVersion },
      data: {
        stopOrder: dto.stopOrder,
        occurredYear: dto.occurredYear,
        datePrecision: dto.datePrecision,
        keyVersion: dto.keyVersion,
        encryptedPayload: toInputJson(dto.encryptedPayload),
        version: { increment: 1 },
      },
    });
    if (result.count === 0) {
      throw new ConflictException('Trip stop was modified elsewhere; sync and retry');
    }
    const updated = await this.prisma.tripStop.findFirstOrThrow({
      where: { id, userId },
    });
    return serializeTripStop(updated);
  }

  async deleteStop(
    userId: string,
    id: string,
    expectedVersion: number,
  ): Promise<TripStopRecord> {
    const existing = await this.prisma.tripStop.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Trip stop not found');

    const result = await this.prisma.tripStop.updateMany({
      where: { id, userId, deletedAt: null, version: expectedVersion },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count === 0) {
      throw new ConflictException('Trip stop was modified elsewhere; sync and retry');
    }
    const deleted = await this.prisma.tripStop.findFirstOrThrow({
      where: { id, userId },
    });
    return serializeTripStop(deleted);
  }

  async reorderStops(
    userId: string,
    tripId: string,
    dto: ReorderTripStopsDto,
  ): Promise<TripStopRecord[]> {
    await this.assertTripOwnership(userId, tripId);
    const uniqueIds = new Set(dto.orderedStopIds);
    if (uniqueIds.size !== dto.orderedStopIds.length) {
      throw new BadRequestException('orderedStopIds must not contain duplicates');
    }

    const activeStops = await this.prisma.tripStop.findMany({
      where: { userId, tripId, deletedAt: null },
      select: { id: true },
    });
    if (activeStops.length !== dto.orderedStopIds.length) {
      throw new BadRequestException(
        'orderedStopIds must include every active stop for this trip',
      );
    }
    const activeSet = new Set(activeStops.map((s) => s.id));
    for (const stopId of dto.orderedStopIds) {
      if (!activeSet.has(stopId)) {
        throw new NotFoundException(`Trip stop ${stopId} not found in trip`);
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await Promise.all(
        dto.orderedStopIds.map((stopId, idx) =>
          tx.tripStop.updateMany({
            where: { id: stopId, userId, tripId, deletedAt: null },
            data: { stopOrder: idx, version: { increment: 1 } },
          }),
        ),
      );
      return tx.tripStop.findMany({
        where: { userId, tripId, deletedAt: null },
        orderBy: [{ stopOrder: 'asc' }, { createdAt: 'asc' }],
      });
    });

    return updated.map(serializeTripStop);
  }

  private async assertTripOwnership(userId: string, tripId: string): Promise<void> {
    const trip = await this.prisma.trip.findFirst({
      where: { id: tripId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!trip) throw new NotFoundException('Trip not found');
  }
}
