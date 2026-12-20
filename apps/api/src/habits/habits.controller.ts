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
import type { HabitLogRecord, HabitRecord } from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  BatchHabitLogsDto,
  CreateHabitDto,
  UpdateHabitDto,
  UpsertHabitLogDto,
} from './dto/habits.dto';
import { HabitsService } from './habits.service';

function parseExpectedVersion(raw?: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new BadRequestException('expectedVersion must be a positive integer');
  }
  return n;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class HabitsController {
  constructor(private readonly habitsService: HabitsService) {}

  @Get('habits')
  listHabits(@CurrentUser() user: AuthenticatedUser): Promise<HabitRecord[]> {
    return this.habitsService.listHabits(user.userId);
  }

  @Post('habits')
  @HttpCode(HttpStatus.CREATED)
  createHabit(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateHabitDto,
  ): Promise<HabitRecord> {
    return this.habitsService.createHabit(user.userId, dto);
  }

  @Put('habits/:id')
  updateHabit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHabitDto,
  ): Promise<HabitRecord> {
    return this.habitsService.updateHabit(user.userId, id, dto);
  }

  @Delete('habits/:id')
  deleteHabit(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<HabitRecord> {
    return this.habitsService.deleteHabit(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }

  @Get('habit-logs')
  listLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('fromPeriod') fromPeriod?: string,
    @Query('toPeriod') toPeriod?: string,
    @Query('habitId') habitId?: string,
  ): Promise<HabitLogRecord[]> {
    return this.habitsService.listLogs(user.userId, {
      fromPeriod,
      toPeriod,
      habitId,
    });
  }

  @Put('habits/:id/logs/:periodKey')
  upsertLog(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) habitId: string,
    @Param('periodKey') periodKey: string,
    @Body() dto: UpsertHabitLogDto,
  ): Promise<HabitLogRecord> {
    return this.habitsService.upsertLog(user.userId, habitId, periodKey, dto);
  }

  @Post('habit-logs/batch')
  @HttpCode(HttpStatus.OK)
  batchUpsertLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BatchHabitLogsDto,
  ): Promise<HabitLogRecord[]> {
    return this.habitsService.batchUpsertLogs(user.userId, dto.items);
  }

  @Delete('habit-logs/:id')
  deleteLog(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<HabitLogRecord> {
    return this.habitsService.deleteLog(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }
}
