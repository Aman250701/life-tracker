import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  PERIOD_KEY_PATTERNS,
  type CiphertextEnvelopeV1,
} from '@life-tracker/contracts';
import { IsCiphertextEnvelopeV1 } from '../../common/validators/ciphertext.validator';

export class CreateHabitDto {
  @IsUUID()
  id: string;

  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder: number;

  @IsBoolean()
  isArchived: boolean;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpdateHabitDto {
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder: number;

  @IsBoolean()
  isArchived: boolean;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsInt()
  @Min(1)
  expectedVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpsertHabitLogDto {
  @IsUUID()
  id: string;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class BatchHabitLogItemDto {
  @IsUUID()
  id: string;

  @IsUUID()
  habitId: string;

  @IsString()
  @Matches(PERIOD_KEY_PATTERNS.day, { message: 'periodKey must be YYYY-MM-DD' })
  periodKey: string;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class BatchHabitLogsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => BatchHabitLogItemDto)
  items: BatchHabitLogItemDto[];
}
