import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
} from 'class-validator';
import {
  PERIOD_KEY_PATTERNS,
  type CiphertextEnvelopeV1,
  type DatePrecision,
} from '@life-tracker/contracts';
import { IsCiphertextEnvelopeV1 } from '../../common/validators/ciphertext.validator';

const DATE_PRECISIONS: DatePrecision[] = ['EXACT', 'MONTH', 'YEAR', 'DECADE', 'UNKNOWN'];

export class UpsertWeeklyJournalDto {
  @IsUUID()
  id: string; // Client-generated UUID used when creating a new row (binds AAD on first write)

  @IsIn(DATE_PRECISIONS)
  datePrecision: DatePrecision;

  @IsBoolean()
  isBackfilled: boolean;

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

export class PeriodKeyParamDto {
  @IsString()
  @Matches(PERIOD_KEY_PATTERNS.isoWeek, {
    message: 'periodKey must be a canonical ISO week (YYYY-Www)',
  })
  periodKey: string;
}

export function extractIsoWeekYear(periodKey: string): number {
  const match = /^(\d{4})-W(0[1-9]|[1-4]\d|5[0-3])$/.exec(periodKey);
  if (!match) {
    throw new Error('Invalid ISO week key');
  }
  const year = Number(match[1]);
  if (year < 1900 || year > 2200) {
    throw new Error('ISO week year out of supported range');
  }
  return year;
}
