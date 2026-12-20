import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  Argon2idParams,
  CiphertextEnvelopeV1,
  MeResponse,
  VaultEnvelopeResponse,
} from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ClientAuditEventType,
  RotatePassphraseDto,
  RotateRecoveryKeyDto,
  UpdateProfileDto,
  VaultSetupDto,
} from './dto/vault.dto';

function toInputJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

@Injectable()
export class VaultService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(userId: string): Promise<MeResponse> {
    const user = await this.prisma.userProfile.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        encryptedProfile: true,
        version: true,
        keyVersion: true,
        keyEnvelope: { select: { id: true } },
        oauthAccounts: { select: { provider: true } },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      userId: user.id,
      username: user.username,
      encryptedProfile:
        (user.encryptedProfile as unknown as CiphertextEnvelopeV1 | null) ?? null,
      profileVersion: user.version,
      keyVersion: user.keyVersion,
      vaultConfigured: user.keyEnvelope !== null,
      linkedProviders: user.oauthAccounts.map((a) => a.provider),
    };
  }

  async getEnvelope(userId: string): Promise<VaultEnvelopeResponse> {
    const env = await this.prisma.userKeyEnvelope.findUnique({
      where: { userId },
    });
    if (!env) {
      throw new NotFoundException('Vault is not configured yet');
    }

    return {
      keyVersion: env.keyVersion,
      kdfAlgorithm: 'ARGON2ID',
      kdfParams: env.kdfParams as unknown as Argon2idParams,
      kdfSalt: env.kdfSalt,
      encryptedVmk: env.encryptedVmk as unknown as CiphertextEnvelopeV1,
      recoveryKdfSalt: env.recoveryKdfSalt,
      recoveryEncryptedVmk:
        (env.recoveryEncryptedVmk as unknown as CiphertextEnvelopeV1 | null) ?? null,
      recoveryEnabled: env.recoveryEnabled,
    };
  }

  async setupVault(
    userId: string,
    dto: VaultSetupDto,
  ): Promise<VaultEnvelopeResponse> {
    const existing = await this.prisma.userKeyEnvelope.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Vault is already configured');
    }

    const now = new Date();
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const envelope = await tx.userKeyEnvelope.create({
          data: {
            userId,
            keyVersion: 1,
            kdfAlgorithm: 'ARGON2ID',
            kdfParams: toInputJson(dto.kdfParams),
            kdfSalt: dto.kdfSalt,
            encryptedVmk: toInputJson(dto.encryptedVmk),
            recoveryKdfSalt: dto.recoveryKdfSalt,
            recoveryEncryptedVmk: toInputJson(dto.recoveryEncryptedVmk),
            recoveryEnabled: true,
            recoveryVerifiedAt: now,
          },
        });

        await tx.userProfile.update({
          where: { id: userId },
          data: {
            encryptedProfile: toInputJson(dto.encryptedProfile),
            keyVersion: 1,
            version: { increment: 1 },
          },
        });

        await tx.encryptionAuditEvent.create({
          data: {
            userId,
            eventType: 'VAULT_CREATED',
            metadata: { keyVersion: 1 },
          },
        });

        return envelope;
      });

      return {
        keyVersion: created.keyVersion,
        kdfAlgorithm: 'ARGON2ID',
        kdfParams: created.kdfParams as unknown as Argon2idParams,
        kdfSalt: created.kdfSalt,
        encryptedVmk: created.encryptedVmk as unknown as CiphertextEnvelopeV1,
        recoveryKdfSalt: created.recoveryKdfSalt,
        recoveryEncryptedVmk:
          (created.recoveryEncryptedVmk as unknown as CiphertextEnvelopeV1 | null) ??
          null,
        recoveryEnabled: created.recoveryEnabled,
      };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Vault is already configured');
      }
      throw err;
    }
  }

  async rotatePassphrase(
    userId: string,
    dto: RotatePassphraseDto,
  ): Promise<VaultEnvelopeResponse> {
    const existing = await this.prisma.userKeyEnvelope.findUnique({
      where: { userId },
      select: { id: true, keyVersion: true },
    });
    if (!existing) {
      throw new NotFoundException('Vault is not configured yet');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const env = await tx.userKeyEnvelope.update({
        where: { userId },
        data: {
          kdfParams: toInputJson(dto.kdfParams),
          kdfSalt: dto.kdfSalt,
          encryptedVmk: toInputJson(dto.encryptedVmk),
          rotatedAt: new Date(),
        },
      });

      await tx.encryptionAuditEvent.create({
        data: {
          userId,
          eventType: 'PASSPHRASE_ROTATED',
          metadata: { keyVersion: existing.keyVersion },
        },
      });

      return env;
    });

    return {
      keyVersion: updated.keyVersion,
      kdfAlgorithm: 'ARGON2ID',
      kdfParams: updated.kdfParams as unknown as Argon2idParams,
      kdfSalt: updated.kdfSalt,
      encryptedVmk: updated.encryptedVmk as unknown as CiphertextEnvelopeV1,
      recoveryKdfSalt: updated.recoveryKdfSalt,
      recoveryEncryptedVmk:
        (updated.recoveryEncryptedVmk as unknown as CiphertextEnvelopeV1 | null) ??
        null,
      recoveryEnabled: updated.recoveryEnabled,
    };
  }

  async rotateRecoveryKey(
    userId: string,
    dto: RotateRecoveryKeyDto,
  ): Promise<VaultEnvelopeResponse> {
    const existing = await this.prisma.userKeyEnvelope.findUnique({
      where: { userId },
      select: { id: true, keyVersion: true },
    });
    if (!existing) {
      throw new NotFoundException('Vault is not configured yet');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const env = await tx.userKeyEnvelope.update({
        where: { userId },
        data: {
          recoveryKdfSalt: dto.recoveryKdfSalt,
          recoveryEncryptedVmk: toInputJson(dto.recoveryEncryptedVmk),
          recoveryEnabled: true,
          recoveryVerifiedAt: now,
          rotatedAt: now,
        },
      });

      await tx.encryptionAuditEvent.create({
        data: {
          userId,
          eventType: 'RECOVERY_KEY_ROTATED',
          metadata: { keyVersion: existing.keyVersion },
        },
      });

      return env;
    });

    return {
      keyVersion: updated.keyVersion,
      kdfAlgorithm: 'ARGON2ID',
      kdfParams: updated.kdfParams as unknown as Argon2idParams,
      kdfSalt: updated.kdfSalt,
      encryptedVmk: updated.encryptedVmk as unknown as CiphertextEnvelopeV1,
      recoveryKdfSalt: updated.recoveryKdfSalt,
      recoveryEncryptedVmk:
        (updated.recoveryEncryptedVmk as unknown as CiphertextEnvelopeV1 | null) ??
        null,
      recoveryEnabled: updated.recoveryEnabled,
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<MeResponse> {
    const result = await this.prisma.userProfile.updateMany({
      where: { id: userId, version: dto.expectedVersion },
      data: {
        encryptedProfile: toInputJson(dto.encryptedProfile),
        ...(dto.keyVersion !== undefined ? { keyVersion: dto.keyVersion } : {}),
        version: { increment: 1 },
      },
    });

    if (result.count !== 1) {
      const exists = await this.prisma.userProfile.findUnique({
        where: { id: userId },
        select: { version: true },
      });
      if (!exists) {
        throw new NotFoundException('User not found');
      }
      throw new ConflictException({
        message: 'Profile was updated in another session',
        currentVersion: exists.version,
      });
    }

    return this.getMe(userId);
  }

  async recordAuditEvent(
    userId: string,
    eventType: ClientAuditEventType,
  ): Promise<void> {
    await this.prisma.encryptionAuditEvent.create({
      data: { userId, eventType },
    });
  }
}
