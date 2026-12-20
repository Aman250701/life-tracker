import {
  registerDecorator,
  type ValidationOptions,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  argon2idParamsSchema,
  ciphertextEnvelopeV1Schema,
  type Argon2idParams,
  type CiphertextEnvelopeV1,
} from '@life-tracker/contracts';

const CLIENT_AUDIT_EVENTS = [
  'RECOVERY_USED',
  'ENCRYPTED_EXPORT_CREATED',
  'PLAINTEXT_EXPORT_CONFIRMED',
] as const;

export type ClientAuditEventType = (typeof CLIENT_AUDIT_EVENTS)[number];

/**
 * Strictly validates that JSON payload conforms to CiphertextEnvelopeV1 with zero
 * unexpected/plaintext keys.
 */
export function IsCiphertextEnvelopeV1(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      name: 'isCiphertextEnvelopeV1',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          return ciphertextEnvelopeV1Schema.safeParse(value).success;
        },
        defaultMessage(): string {
          return `${propertyName} must be a valid v1 ciphertext envelope without plaintext fields`;
        },
      },
    });
  };
}

export function IsArgon2idParams(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string): void {
    registerDecorator({
      name: 'isArgon2idParams',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          return argon2idParamsSchema.safeParse(value).success;
        },
        defaultMessage(): string {
          return `${propertyName} must contain valid bounded Argon2id parameters`;
        },
      },
    });
  };
}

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
