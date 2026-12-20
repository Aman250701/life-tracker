import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import type { AuthSessionResponse, RefreshResponse } from '@life-tracker/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordHashService } from './password-hash.service';

const GENERIC_LOGIN_ERROR = 'Invalid username or password';

function hashRefreshToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function generateOpaqueRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

@Injectable()
export class AuthService {
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly passwordHash: PasswordHashService,
    config: ConfigService,
  ) {
    this.accessTtlSeconds = Number(config.get('JWT_ACCESS_TTL_SECONDS') ?? 900);
    this.refreshTtlDays = Number(config.get('REFRESH_TOKEN_TTL_DAYS') ?? 30);
  }

  async signup(
    username: string,
    password: string,
    userAgent?: string,
  ): Promise<AuthSessionResponse> {
    const existing = await this.prisma.userProfile.findUnique({
      where: { username },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Username is already taken');
    }

    const passwordHash = await this.passwordHash.hash(password);
    const refreshToken = generateOpaqueRefreshToken();
    const refreshTokenHash = hashRefreshToken(refreshToken);
    const familyId = randomUUID();
    const expiresAt = this.computeRefreshExpiry();

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.userProfile.create({
          data: {
            username,
            passwordHash,
          },
          select: { id: true, username: true },
        });

        await tx.authSession.create({
          data: {
            userId: created.id,
            familyId,
            refreshTokenHash,
            expiresAt,
            userAgent: userAgent?.slice(0, 256) ?? null,
          },
        });

        return created;
      });

      const accessToken = await this.signAccessToken(user.id, user.username);
      return {
        userId: user.id,
        username: user.username,
        accessToken,
        refreshToken,
        expiresIn: this.accessTtlSeconds,
      };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Username is already taken');
      }
      throw err;
    }
  }

  async login(
    username: string,
    password: string,
    userAgent?: string,
  ): Promise<AuthSessionResponse> {
    const user = await this.prisma.userProfile.findUnique({
      where: { username },
      select: { id: true, username: true, passwordHash: true },
    });

    if (!user || !user.passwordHash) {
      await this.passwordHash.verifyDummy(password);
      throw new UnauthorizedException(GENERIC_LOGIN_ERROR);
    }

    const valid = await this.passwordHash.verify(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException(GENERIC_LOGIN_ERROR);
    }

    const refreshToken = generateOpaqueRefreshToken();
    const familyId = randomUUID();
    await this.prisma.authSession.create({
      data: {
        userId: user.id,
        familyId,
        refreshTokenHash: hashRefreshToken(refreshToken),
        expiresAt: this.computeRefreshExpiry(),
        userAgent: userAgent?.slice(0, 256) ?? null,
      },
    });

    const accessToken = await this.signAccessToken(user.id, user.username);
    return {
      userId: user.id,
      username: user.username,
      accessToken,
      refreshToken,
      expiresIn: this.accessTtlSeconds,
    };
  }

  async refresh(
    incomingToken: string,
    userAgent?: string,
  ): Promise<RefreshResponse> {
    const tokenHash = hashRefreshToken(incomingToken);
    const session = await this.prisma.authSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: {
        user: { select: { id: true, username: true } },
      },
    });

    if (!session) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const now = new Date();

    // Reuse detection: if a rotated or revoked token is presented, revoke the entire family.
    if (session.rotatedAt !== null || session.revokedAt !== null) {
      await this.prisma.authSession.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException('Session revoked due to token reuse');
    }

    if (session.expiresAt.getTime() <= now.getTime()) {
      await this.prisma.authSession.update({
        where: { id: session.id },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException('Refresh token expired');
    }

    const nextRefreshToken = generateOpaqueRefreshToken();
    const nextExpiresAt = this.computeRefreshExpiry();

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.authSession.updateMany({
        where: { id: session.id, rotatedAt: null, revokedAt: null },
        data: { rotatedAt: now },
      });
      if (updated.count !== 1) {
        await tx.authSession.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        throw new UnauthorizedException('Session revoked due to token reuse');
      }

      await tx.authSession.create({
        data: {
          userId: session.userId,
          familyId: session.familyId,
          refreshTokenHash: hashRefreshToken(nextRefreshToken),
          expiresAt: nextExpiresAt,
          userAgent: userAgent?.slice(0, 256) ?? null,
        },
      });
    });

    const accessToken = await this.signAccessToken(
      session.user.id,
      session.user.username,
    );
    return {
      accessToken,
      refreshToken: nextRefreshToken,
      expiresIn: this.accessTtlSeconds,
    };
  }

  async logout(incomingToken: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: {
        refreshTokenHash: hashRefreshToken(incomingToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async signAccessToken(
    userId: string,
    username: string,
  ): Promise<string> {
    return this.jwtService.signAsync(
      { sub: userId, username, typ: 'access' },
      { algorithm: 'HS256', expiresIn: this.accessTtlSeconds },
    );
  }

  private computeRefreshExpiry(): Date {
    return new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);
  }
}
