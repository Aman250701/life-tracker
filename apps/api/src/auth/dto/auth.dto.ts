import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { USERNAME_PATTERN } from '@life-tracker/contracts';

function normalizeUsername(value: unknown): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

export class SignupDto {
  @Transform(({ value }: { value: unknown }) => normalizeUsername(value))
  @IsString()
  @Matches(USERNAME_PATTERN, {
    message: 'Username must be 3-32 characters (letters, numbers, _ or -)',
  })
  username: string;

  @IsString()
  @MinLength(10, { message: 'Password must be at least 10 characters' })
  @MaxLength(128, { message: 'Password must be at most 128 characters' })
  password: string;
}

export class LoginDto {
  @Transform(({ value }: { value: unknown }) => normalizeUsername(value))
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  username: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}

export class RefreshDto {
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  refreshToken: string;
}

export class LogoutDto {
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  refreshToken: string;
}
