import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  RetrospectivePeriodType,
  RetrospectiveRecord,
} from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UpsertRetrospectiveDto } from './dto/retrospectives.dto';
import { RetrospectivesService } from './retrospectives.service';

function parsePeriodType(raw: string): RetrospectivePeriodType {
  if (raw === 'MONTHLY' || raw === 'YEARLY') return raw;
  throw new BadRequestException('periodType must be MONTHLY or YEARLY');
}

function parseVersion(raw?: string): number {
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

@Controller('retrospectives')
@UseGuards(JwtAuthGuard)
export class RetrospectivesController {
  constructor(private readonly service: RetrospectivesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('periodType') periodType?: string,
    @Query('year') year?: string,
  ): Promise<RetrospectiveRecord[]> {
    return this.service.list(user.userId, {
      periodType: periodType ? parsePeriodType(periodType) : undefined,
      year: parseYear(year),
    });
  }

  @Put(':periodType/:periodKey')
  upsert(
    @CurrentUser() user: AuthenticatedUser,
    @Param('periodType') periodType: string,
    @Param('periodKey') periodKey: string,
    @Body() dto: UpsertRetrospectiveDto,
  ): Promise<RetrospectiveRecord> {
    return this.service.upsert(
      user.userId,
      parsePeriodType(periodType),
      periodKey,
      dto,
    );
  }

  @Delete(':id')
  delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<RetrospectiveRecord> {
    return this.service.delete(user.userId, id, parseVersion(expectedVersion));
  }
}
