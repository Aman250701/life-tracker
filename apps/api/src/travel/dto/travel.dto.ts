import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import type { CiphertextEnvelopeV1, DatePrecision } from '@life-tracker/contracts';
import { IsCiphertextEnvelopeV1 } from '../../common/validators/ciphertext.validator';

const PRECISIONS: DatePrecision[] = ['EXACT', 'MONTH', 'YEAR', 'DECADE', 'UNKNOWN'];
const TRIP_PERIOD_REGEX = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

export class CreateTripDto {
  @IsUUID()
  id: string;

  @IsString()
  @Matches(TRIP_PERIOD_REGEX, {
    message: 'periodKey must be YYYY or YYYY-MM',
  })
  periodKey: string;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

  @IsIn(PRECISIONS)
  datePrecision: DatePrecision;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpdateTripDto {
  @IsString()
  @Matches(TRIP_PERIOD_REGEX, {
    message: 'periodKey must be YYYY or YYYY-MM',
  })
  periodKey: string;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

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

export class CreateTripStopDto {
  @IsUUID()
  id: string;

  @IsInt()
  @Min(0)
  @Max(1000)
  stopOrder: number;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

  @IsIn(PRECISIONS)
  datePrecision: DatePrecision;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpdateTripStopDto {
  @IsInt()
  @Min(0)
  @Max(1000)
  stopOrder: number;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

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

export class ReorderTripStopsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true })
  orderedStopIds: string[];
}
