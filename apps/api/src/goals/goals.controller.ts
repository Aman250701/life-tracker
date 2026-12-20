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
import type {
  GoalCheckInRecord,
  GoalGranularity,
  GoalRecord,
} from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateGoalCheckInDto,
  CreateGoalDto,
  UpdateGoalDto,
} from './dto/goals.dto';
import { GoalsService } from './goals.service';

function parseExpectedVersion(raw?: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new BadRequestException('expectedVersion must be a positive integer');
  }
  return n;
}

function parseGranularity(raw?: string): GoalGranularity | undefined {
  if (!raw) return undefined;
  if (raw === 'YEARLY' || raw === 'MONTHLY' || raw === 'WEEKLY' || raw === 'DAILY') {
    return raw;
  }
  throw new BadRequestException('Invalid granularity');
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
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Get('goals')
  listGoals(
    @CurrentUser() user: AuthenticatedUser,
    @Query('granularity') granularity?: string,
    @Query('periodKey') periodKey?: string,
    @Query('year') year?: string,
    @Query('parentGoalId') parentGoalId?: string,
  ): Promise<GoalRecord[]> {
    return this.goalsService.listGoals(user.userId, {
      granularity: parseGranularity(granularity),
      periodKey,
      year: parseYear(year),
      parentGoalId,
    });
  }

  @Post('goals')
  @HttpCode(HttpStatus.CREATED)
  createGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateGoalDto,
  ): Promise<GoalRecord> {
    return this.goalsService.createGoal(user.userId, dto);
  }

  @Put('goals/:id')
  updateGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGoalDto,
  ): Promise<GoalRecord> {
    return this.goalsService.updateGoal(user.userId, id, dto);
  }

  @Delete('goals/:id')
  deleteGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<GoalRecord> {
    return this.goalsService.deleteGoal(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }

  @Get('goals/:id/check-ins')
  listCheckIns(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GoalCheckInRecord[]> {
    return this.goalsService.listCheckIns(user.userId, id);
  }

  @Post('goals/:id/check-ins')
  @HttpCode(HttpStatus.CREATED)
  createCheckIn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateGoalCheckInDto,
  ): Promise<GoalCheckInRecord> {
    return this.goalsService.createCheckIn(user.userId, id, dto);
  }

  @Delete('goal-check-ins/:id')
  deleteCheckIn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<GoalCheckInRecord> {
    return this.goalsService.deleteCheckIn(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }
}
