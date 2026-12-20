import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  PERIOD_KEY_PATTERNS,
  type CiphertextEnvelopeV1,
  type DatePrecision,
} from '@life-tracker/contracts';
import { IsCiphertextEnvelopeV1 } from '../../common/validators/ciphertext.validator';

const DATE_PRECISIONS: DatePrecision[] = ['EXACT', 'MONTH', 'YEAR', 'DECADE', 'UNKNOWN'];
const BUDGET_PERIOD_REGEX = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

export class CreateFinanceNamedDto {
  @IsUUID()
  id: string;

  @IsBoolean()
  isArchived: boolean;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpdateFinanceNamedDto {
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

export class CreateTransactionDto {
  @IsUUID()
  id: string;

  @IsString()
  @Matches(PERIOD_KEY_PATTERNS.month, {
    message: 'periodKey must be YYYY-MM (exact day stays encrypted)',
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

export class UpdateTransactionDto {
  @IsString()
  @Matches(PERIOD_KEY_PATTERNS.month, {
    message: 'periodKey must be YYYY-MM',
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

export class CreateBudgetDto {
  @IsUUID()
  id: string;

  @IsString()
  @Matches(BUDGET_PERIOD_REGEX, { message: 'periodKey must be YYYY-MM or YYYY' })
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

export class UpdateBudgetDto {
  @IsString()
  @Matches(BUDGET_PERIOD_REGEX, { message: 'periodKey must be YYYY-MM or YYYY' })
  periodKey: string;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

  @IsInt()
  @Min(1)
  keyVersion: number;

  @IsInt()
  @Min(1)
  expectedVersion: number;

  @IsCiphertextEnvelopeV1()
  encryptedPayload: CiphertextEnvelopeV1;
}

export class UpsertNetWorthDto {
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
