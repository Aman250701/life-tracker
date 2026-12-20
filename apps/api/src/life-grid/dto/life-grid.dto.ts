import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import type { CiphertextEnvelopeV1, DatePrecision } from '@life-tracker/contracts';
import { IsCiphertextEnvelopeV1 } from '../../common/validators/ciphertext.validator';

const DATE_PRECISIONS: DatePrecision[] = ['EXACT', 'MONTH', 'YEAR', 'DECADE', 'UNKNOWN'];
const PERIOD_KEY_REGEX = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?|-W(0[1-9]|[1-4]\d|5[0-3]))?$/;

export class CreateLifeEraDto {
  @IsUUID()
  id: string; // Client-generated UUID so recordId is bound into AES-GCM AAD on first write

  @IsInt()
  @Min(1900)
  @Max(2200)
  startYear: number;

  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2200)
  endYear?: number | null;

  @IsIn(DATE_PRECISIONS)
  datePrecision: DatePrecision;

  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder: number;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpdateLifeEraDto {
  @IsInt()
  @Min(1900)
  @Max(2200)
  startYear: number;

  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2200)
  endYear?: number | null;

  @IsIn(DATE_PRECISIONS)
  datePrecision: DatePrecision;

  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder: number;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsInt()
  @Min(1)
  expectedVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class CreateMilestoneDto {
  @IsUUID()
  id: string;

  @IsString()
  @Matches(PERIOD_KEY_REGEX, {
    message: 'periodKey must be YYYY, YYYY-MM, YYYY-Www, or YYYY-MM-DD',
  })
  periodKey: string;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

  @IsIn(DATE_PRECISIONS)
  datePrecision: DatePrecision;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpdateMilestoneDto {
  @IsString()
  @Matches(PERIOD_KEY_REGEX, {
    message: 'periodKey must be YYYY, YYYY-MM, YYYY-Www, or YYYY-MM-DD',
  })
  periodKey: string;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

  @IsIn(DATE_PRECISIONS)
  datePrecision: DatePrecision;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsInt()
  @Min(1)
  expectedVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}
