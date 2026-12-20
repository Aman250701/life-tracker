import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import type { Argon2idParams, CiphertextEnvelopeV1 } from '@life-tracker/contracts';
import {
  IsArgon2idParams,
  IsCiphertextEnvelopeV1,
} from '../../common/validators/ciphertext.validator';

const CLIENT_AUDIT_EVENTS = [
  'RECOVERY_USED',
  'ENCRYPTED_EXPORT_CREATED',
  'PLAINTEXT_EXPORT_CONFIRMED',
] as const;

export type ClientAuditEventType = (typeof CLIENT_AUDIT_EVENTS)[number];

export { IsCiphertextEnvelopeV1, IsArgon2idParams };

export class VaultSetupDto {
  @IsArgon2idParams()
  kdfParams: Argon2idParams;

  @IsString()
  @MinLength(16)
  @MaxLength(128)
  kdfSalt: string;

  @IsCiphertextEnvelopeV1()
  encryptedVmk: CiphertextEnvelopeV1;

  @IsString()
  @MinLength(16)
  @MaxLength(128)
  recoveryKdfSalt: string;

  @IsCiphertextEnvelopeV1()
  recoveryEncryptedVmk: CiphertextEnvelopeV1;

  @IsCiphertextEnvelopeV1()
  encryptedProfile: CiphertextEnvelopeV1;
}

export class RotatePassphraseDto {
  @IsArgon2idParams()
  kdfParams: Argon2idParams;

  @IsString()
  @MinLength(16)
  @MaxLength(128)
  kdfSalt: string;

  @IsCiphertextEnvelopeV1()
  encryptedVmk: CiphertextEnvelopeV1;
}

export class RotateRecoveryKeyDto {
  @IsString()
  @MinLength(16)
  @MaxLength(128)
  recoveryKdfSalt: string;

  @IsCiphertextEnvelopeV1()
  recoveryEncryptedVmk: CiphertextEnvelopeV1;
}

export class UpdateProfileDto {
  @IsCiphertextEnvelopeV1()
  encryptedProfile: CiphertextEnvelopeV1;

  @IsInt()
  @Min(1)
  expectedVersion: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  keyVersion?: number;
}

export class VaultAuditDto {
  @IsIn(CLIENT_AUDIT_EVENTS)
  eventType: ClientAuditEventType;
}
