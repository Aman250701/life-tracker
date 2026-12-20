import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import type { SyncResponse } from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SyncService } from './sync.service';

@Controller('sync')
@UseGuards(JwtAuthGuard)
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Get()
  deltaSync(
    @CurrentUser() user: AuthenticatedUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('entities') entities?: string,
  ): Promise<SyncResponse> {
    return this.syncService.deltaSync(user.userId, {
      cursorRaw: cursor,
      limitRaw: limit,
      entitiesRaw: entities,
    });
  }
}
