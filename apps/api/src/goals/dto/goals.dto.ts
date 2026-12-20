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
import type {
  CiphertextEnvelopeV1,
  GoalGranularity,
} from '@life-tracker/contracts';
import { IsCiphertextEnvelopeV1 } from '../../common/validators/ciphertext.validator';

const GRANULARITIES: GoalGranularity[] = ['YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY'];
const GOAL_PERIOD_REGEX = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?|-W(0[1-9]|[1-4]\d|5[0-3]))?$/;

export class CreateGoalDto {
  @IsUUID()
  id: string;

  @IsOptional()
  @IsUUID()
  parentGoalId?: string | null;

  @IsIn(GRANULARITIES)
  granularity: GoalGranularity;

  @IsString()
  @Matches(GOAL_PERIOD_REGEX, {
    message: 'periodKey must be YYYY, YYYY-MM, YYYY-Www, or YYYY-MM-DD',
  })
  periodKey: string;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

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

export class UpdateGoalDto {
  @IsOptional()
  @IsUUID()
  parentGoalId?: string | null;

  @IsIn(GRANULARITIES)
  granularity: GoalGranularity;

  @IsString()
  @Matches(GOAL_PERIOD_REGEX, {
    message: 'periodKey must be YYYY, YYYY-MM, YYYY-Www, or YYYY-MM-DD',
  })
  periodKey: string;

  @IsInt()
  @Min(1900)
  @Max(2200)
  occurredYear: number;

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

export class CreateGoalCheckInDto {
  @IsUUID()
  id: string;

  @IsString()
  @Matches(GOAL_PERIOD_REGEX)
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
