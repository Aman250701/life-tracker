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
import type { MediaItemRecord, MediaSessionRecord } from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateMediaItemDto,
  CreateMediaSessionDto,
  UpdateMediaItemDto,
} from './dto/library.dto';
import { LibraryService } from './library.service';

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
export class LibraryController {
  constructor(private readonly libraryService: LibraryService) {}

  @Get('media')
  listItems(
    @CurrentUser() user: AuthenticatedUser,
    @Query('year') year?: string,
  ): Promise<MediaItemRecord[]> {
    return this.libraryService.listItems(user.userId, parseYear(year));
  }

  @Post('media')
  @HttpCode(HttpStatus.CREATED)
  createItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateMediaItemDto,
  ): Promise<MediaItemRecord> {
    return this.libraryService.createItem(user.userId, dto);
  }

  @Put('media/:id')
  updateItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMediaItemDto,
  ): Promise<MediaItemRecord> {
    return this.libraryService.updateItem(user.userId, id, dto);
  }

  @Delete('media/:id')
  deleteItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<MediaItemRecord> {
    return this.libraryService.deleteItem(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }

  @Get('media/:id/sessions')
  listSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MediaSessionRecord[]> {
    return this.libraryService.listSessions(user.userId, id);
  }

  @Post('media/:id/sessions')
  @HttpCode(HttpStatus.CREATED)
  createSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMediaSessionDto,
  ): Promise<MediaSessionRecord> {
    return this.libraryService.createSession(user.userId, id, dto);
  }

  @Delete('media-sessions/:id')
  deleteSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('expectedVersion') expectedVersion?: string,
  ): Promise<MediaSessionRecord> {
    return this.libraryService.deleteSession(
      user.userId,
      id,
      parseExpectedVersion(expectedVersion),
    );
  }
}
