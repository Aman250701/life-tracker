import { randomBytes } from 'node:crypto';
import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PasswordHashService } from './password-hash.service';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const configured = config.get<string>('JWT_ACCESS_SECRET')?.trim();
        const isProd = config.get<string>('NODE_ENV') === 'production';

        if (!configured || configured.length < 32) {
          if (isProd) {
            throw new Error(
              'JWT_ACCESS_SECRET must be set to at least 32 characters in production',
            );
          }
          new Logger('AuthModule').warn(
            'JWT_ACCESS_SECRET missing or short; using ephemeral dev secret',
          );
          return {
            secret: randomBytes(32).toString('hex'),
            signOptions: { algorithm: 'HS256' },
          };
        }

        return {
          secret: configured,
          signOptions: { algorithm: 'HS256' },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordHashService, JwtAuthGuard],
  exports: [AuthService, JwtAuthGuard, JwtModule],
})
export class AuthModule {}
