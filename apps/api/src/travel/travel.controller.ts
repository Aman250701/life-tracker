import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { TripRecord, TripStopRecord } from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateTripDto,
  CreateTripStopDto,
  ReorderTripStopsDto,
  UpdateTripDto,
  UpdateTripStopDto,
} from './dto/travel.dto';
import { TravelService } from './travel.service';

function parseExpectedVersion(raw?: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new BadRequestException('expectedVersion must be a positive integer');
  }
  return n;
}

function parseYear(raw?: string): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1900 || n > 2200) {
    throw new BadRequestException('year must be between 1900 and 2200');
  }
  return n;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class TravelController {
  constructor(private readonly travelService: TravelService) {}

  @Get('trips')
  listTrips(
    @CurrentUser() user: AuthenticatedUser,
    @Query('year') year?: string,
  ): Promise<TripRecord[]> {
    return this.travelService.listTrips(user.userId, parseYear(year));
  }

  @Post('trips')
  @HttpCode(HttpStatus.CREATED)
  createTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTripDto,
  ): Promise<TripRecord> {
    return this.travelService.createTrip(user.userId, dto);
  }

  @Put('trips/:id')
  updateTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTripDto,
  ): Promise<TripRecord> {
    return this.travelService.updateTrip(user.userId, id, dto);
  }

  @Delete('trips/:id')
  deleteTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<TripRecord> {
    return this.travelService.deleteTrip(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }

  @Get('trips/:id/stops')
  listStops(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TripStopRecord[]> {
    return this.travelService.listStops(user.userId, id);
  }

  @Post('trips/:id/stops')
  @HttpCode(HttpStatus.CREATED)
  createStop(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTripStopDto,
  ): Promise<TripStopRecord> {
    return this.travelService.createStop(user.userId, id, dto);
  }

  @Put('trips/:id/stops/reorder')
  reorderStops(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderTripStopsDto,
  ): Promise<TripStopRecord[]> {
    return this.travelService.reorderStops(user.userId, id, dto);
  }

  @Put('trip-stops/:id')
  updateStop(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTripStopDto,
  ): Promise<TripStopRecord> {
    return this.travelService.updateStop(user.userId, id, dto);
  }

  @Delete('trip-stops/:id')
  deleteStop(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<TripStopRecord> {
    return this.travelService.deleteStop(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }
}
