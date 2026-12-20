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
import type { HealthRecordItem } from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateHealthRecordDto,
  UpdateHealthRecordDto,
} from './dto/health-records.dto';
import { HealthRecordsService } from './health-records.service';

@Controller('health-records')
@UseGuards(JwtAuthGuard)
export class HealthRecordsController {
  constructor(private readonly service: HealthRecordsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('fromPeriod') fromPeriod?: string,
    @Query('toPeriod') toPeriod?: string,
    @Query('year') yearRaw?: string,
  ): Promise<HealthRecordItem[]> {
    const year = yearRaw ? Number(yearRaw) : undefined;
    if (year !== undefined && (!Number.isInteger(year) || year < 1900 || year > 2200)) {
      throw new BadRequestException('Invalid year');
    }
    return this.service.list(user.userId, { fromPeriod, toPeriod, year });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateHealthRecordDto,
  ): Promise<HealthRecordItem> {
    return this.service.create(user.userId, dto);
  }

  @Put(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHealthRecordDto,
  ): Promise<HealthRecordItem> {
    return this.service.update(user.userId, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersionRaw?: string,
  ): Promise<HealthRecordItem> {
    const expectedVersion = Number(expectedVersionRaw);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      throw new BadRequestException('expectedVersion must be a positive integer');
    }
    return this.service.remove(user.userId, id, expectedVersion);
  }
}
