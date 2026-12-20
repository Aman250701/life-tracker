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
import type { LifeEraRecord, LifeMilestoneRecord } from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateLifeEraDto,
  CreateMilestoneDto,
  UpdateLifeEraDto,
  UpdateMilestoneDto,
} from './dto/life-grid.dto';
import { LifeGridService } from './life-grid.service';

function parseExpectedVersion(raw?: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new BadRequestException('expectedVersion query param must be a positive integer');
  }
  return n;
}

function parseOptionalYear(raw?: string): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1900 || n > 2200) {
    throw new BadRequestException('Year query param must be between 1900 and 2200');
  }
  return n;
}

@Controller()
@UseGuards(JwtAuthGuard)
export class LifeGridController {
  constructor(private readonly lifeGridService: LifeGridService) {}

  @Get('eras')
  listEras(
    @CurrentUser() user: AuthenticatedUser,
    @Query('includeDeleted') includeDeleted?: string,
  ): Promise<LifeEraRecord[]> {
    return this.lifeGridService.listEras(user.userId, includeDeleted === 'true');
  }

  @Post('eras')
  @HttpCode(HttpStatus.CREATED)
  createEra(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateLifeEraDto,
  ): Promise<LifeEraRecord> {
    return this.lifeGridService.createEra(user.userId, dto);
  }

  @Put('eras/:id')
  updateEra(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLifeEraDto,
  ): Promise<LifeEraRecord> {
    return this.lifeGridService.updateEra(user.userId, id, dto);
  }

  @Delete('eras/:id')
  deleteEra(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<LifeEraRecord> {
    return this.lifeGridService.deleteEra(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }

  @Get('milestones')
  listMilestones(
    @CurrentUser() user: AuthenticatedUser,
    @Query('fromYear') fromYear?: string,
    @Query('toYear') toYear?: string,
    @Query('includeDeleted') includeDeleted?: string,
  ): Promise<LifeMilestoneRecord[]> {
    return this.lifeGridService.listMilestones(user.userId, {
      fromYear: parseOptionalYear(fromYear),
      toYear: parseOptionalYear(toYear),
      includeDeleted: includeDeleted === 'true',
    });
  }

  @Post('milestones')
  @HttpCode(HttpStatus.CREATED)
  createMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateMilestoneDto,
  ): Promise<LifeMilestoneRecord> {
    return this.lifeGridService.createMilestone(user.userId, dto);
  }

  @Put('milestones/:id')
  updateMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMilestoneDto,
  ): Promise<LifeMilestoneRecord> {
    return this.lifeGridService.updateMilestone(user.userId, id, dto);
  }

  @Delete('milestones/:id')
  deleteMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<LifeMilestoneRecord> {
    return this.lifeGridService.deleteMilestone(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }
}
