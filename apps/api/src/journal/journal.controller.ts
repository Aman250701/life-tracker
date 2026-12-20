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
import type { JournalEntryRecord, JournalPeriodType } from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UpsertWeeklyJournalDto } from './dto/journal.dto';
import { JournalService } from './journal.service';

function parseExpectedVersion(raw?: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new BadRequestException(
      'expectedVersion query param must be a positive integer',
    );
  }
  return n;
}

function parseOptionalYear(raw?: string): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1900 || n > 2200) {
    throw new BadRequestException('year must be between 1900 and 2200');
  }
  return n;
}

function parseOptionalPeriodType(raw?: string): JournalPeriodType | undefined {
  if (!raw) return undefined;
  if (raw === 'WEEKLY' || raw === 'DAILY' || raw === 'AD_HOC') return raw;
  throw new BadRequestException('periodType must be WEEKLY, DAILY, or AD_HOC');
}

@Controller('journal')
@UseGuards(JwtAuthGuard)
export class JournalController {
  constructor(private readonly journalService: JournalService) {}

  @Get()
  listEntries(
    @CurrentUser() user: AuthenticatedUser,
    @Query('fromPeriod') fromPeriod?: string,
    @Query('toPeriod') toPeriod?: string,
    @Query('year') year?: string,
    @Query('periodType') periodType?: string,
    @Query('includeDeleted') includeDeleted?: string,
  ): Promise<JournalEntryRecord[]> {
    return this.journalService.listEntries(user.userId, {
      fromPeriod,
      toPeriod,
      year: parseOptionalYear(year),
      periodType: parseOptionalPeriodType(periodType),
      includeDeleted: includeDeleted === 'true',
    });
  }

  @Get('period/:periodKey')
  getWeekly(
    @CurrentUser() user: AuthenticatedUser,
    @Param('periodKey') periodKey: string,
  ): Promise<JournalEntryRecord> {
    return this.journalService.getWeeklyByPeriod(user.userId, periodKey);
  }

  @Put('period/:periodKey')
  upsertWeekly(
    @CurrentUser() user: AuthenticatedUser,
    @Param('periodKey') periodKey: string,
    @Body() dto: UpsertWeeklyJournalDto,
  ): Promise<JournalEntryRecord> {
    return this.journalService.upsertWeekly(user.userId, periodKey, dto);
  }

  @Delete(':id')
  deleteEntry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<JournalEntryRecord> {
    return this.journalService.deleteEntry(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }
}
