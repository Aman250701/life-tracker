import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { MeResponse, VaultEnvelopeResponse } from '@life-tracker/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  RotatePassphraseDto,
  RotateRecoveryKeyDto,
  UpdateProfileDto,
  VaultAuditDto,
  VaultSetupDto,
} from './dto/vault.dto';
import { VaultService } from './vault.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class VaultController {
  constructor(private readonly vaultService: VaultService) {}

  @Get('me')
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<MeResponse> {
    return this.vaultService.getMe(user.userId);
  }

  @Put('me/profile')
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<MeResponse> {
    return this.vaultService.updateProfile(user.userId, dto);
  }

  @Get('vault/envelope')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  getEnvelope(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VaultEnvelopeResponse> {
    return this.vaultService.getEnvelope(user.userId);
  }

  @Post('vault/setup')
  @HttpCode(HttpStatus.CREATED)
  setupVault(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VaultSetupDto,
  ): Promise<VaultEnvelopeResponse> {
    return this.vaultService.setupVault(user.userId, dto);
  }

  @Put('vault/rotate-passphrase')
  rotatePassphrase(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RotatePassphraseDto,
  ): Promise<VaultEnvelopeResponse> {
    return this.vaultService.rotatePassphrase(user.userId, dto);
  }

  @Put('vault/rotate-recovery-key')
  rotateRecoveryKey(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RotateRecoveryKeyDto,
  ): Promise<VaultEnvelopeResponse> {
    return this.vaultService.rotateRecoveryKey(user.userId, dto);
  }

  @Post('vault/audit')
  @HttpCode(HttpStatus.CREATED)
  async recordAudit(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VaultAuditDto,
  ): Promise<{ ok: true }> {
    await this.vaultService.recordAuditEvent(user.userId, dto.eventType);
    return { ok: true };
  }
}
