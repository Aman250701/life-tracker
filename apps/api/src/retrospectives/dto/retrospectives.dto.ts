import { IsInt, IsOptional, IsUUID, Min } from 'class-validator';
import type { CiphertextEnvelopeV1 } from '@life-tracker/contracts';
import { IsCiphertextEnvelopeV1 } from '../../common/validators/ciphertext.validator';

export class UpsertRetrospectiveDto {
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
