import {
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import type {
  CiphertextEnvelopeV1,
  DatePrecision,
} from '@life-tracker/contracts';
import { IsCiphertextEnvelopeV1 } from '../../common/validators/ciphertext.validator';

const DATE_PRECISIONS: DatePrecision[] = ['EXACT', 'MONTH', 'YEAR', 'DECADE', 'UNKNOWN'];
const PERIOD_REGEX = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

export class CreateHealthRecordDto {
  @IsUUID()
  id: string;

  // Coarse YYYY-MM or YYYY bucket to minimize exact-day metadata inference
  @IsString()
  @Matches(PERIOD_REGEX, { message: 'periodKey must be YYYY-MM or YYYY' })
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

export class UpdateHealthRecordDto {
  @IsString()
  @Matches(PERIOD_REGEX, { message: 'periodKey must be YYYY-MM or YYYY' })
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
