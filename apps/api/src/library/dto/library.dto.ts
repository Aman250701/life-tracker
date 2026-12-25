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

const PRECISIONS: DatePrecision[] = ['EXACT', 'MONTH', 'YEAR', 'DECADE', 'UNKNOWN'];
const SESSION_PERIOD_REGEX = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

export class CreateMediaItemDto {
  @IsUUID()
  id: string;

  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear?: number | null;

  @IsIn(PRECISIONS)
  datePrecision: DatePrecision;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpdateMediaItemDto {
  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear?: number | null;

  @IsIn(PRECISIONS)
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

export class CreateMediaSessionDto {
  @IsUUID()
  id: string;

  @IsString()
  @Matches(SESSION_PERIOD_REGEX, {
    message: 'periodKey must be YYYY, YYYY-MM, or YYYY-MM-DD',
  })
  periodKey: string;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}
