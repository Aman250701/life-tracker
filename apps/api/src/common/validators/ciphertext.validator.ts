import { registerDecorator, type ValidationOptions } from 'class-validator';
import {
  argon2idParamsSchema,
  ciphertextEnvelopeV1Schema,
} from '@life-tracker/contracts';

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
