import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { PasswordHashService } from './password-hash.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  const jwtService = new JwtService({
    secret: 'test-secret-key-at-least-32-characters-long',
    signOptions: { algorithm: 'HS256' },
  });
  const config = new ConfigService({
    JWT_ACCESS_TTL_SECONDS: 900,
    REFRESH_TOKEN_TTL_DAYS: 30,
  });

  function createPasswordHashMock() {
    return {
      hash: jest.fn().mockResolvedValue('$argon2id$mock-hash'),
      verify: jest.fn().mockResolvedValue(true),
      verifyDummy: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<PasswordHashService>;
  }

  function createPrismaMock() {
    const mock = {
      userProfile: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      authSession: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    mock.$transaction.mockImplementation(async (fn: (tx: typeof mock) => unknown) =>
      fn(mock),
    );
    return mock;
  }

  it('hashes login password on signup and never returns passwordHash', async () => {
    const prisma = createPrismaMock();
    const passwordHash = createPasswordHashMock();
    prisma.userProfile.findUnique.mockResolvedValueOnce(null);
    prisma.userProfile.create.mockResolvedValueOnce({
      id: '11111111-1111-4111-8111-111111111111',
      username: 'aman',
    });
    prisma.authSession.create.mockResolvedValueOnce({});

    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      passwordHash,
      config,
    );

    const res = await service.signup('aman', 'super-secure-login-pw');
    expect(passwordHash.hash).toHaveBeenCalledWith('super-secure-login-pw');
    expect(res.username).toBe('aman');
    expect(res.accessToken).toBeTruthy();
    expect(res.refreshToken).toBeTruthy();
    expect(res).not.toHaveProperty('passwordHash');
    // Refresh token stored as SHA-256 hex digest, never raw
    const storedHash = prisma.authSession.create.mock.calls[0][0].data.refreshTokenHash as string;
    expect(storedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedHash).not.toBe(res.refreshToken);
  });

  it('rejects duplicate username with 409', async () => {
    const prisma = createPrismaMock();
    prisma.userProfile.findUnique.mockResolvedValueOnce({ id: 'existing' });
    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      createPasswordHashMock(),
      config,
    );
    await expect(service.signup('aman', 'super-secure-login-pw')).rejects.toThrow(
      ConflictException,
    );
  });

  it('returns identical generic 401 and runs dummy verify when username is missing', async () => {
    const prisma = createPrismaMock();
    const passwordHash = createPasswordHashMock();
    prisma.userProfile.findUnique.mockResolvedValueOnce(null);
    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      passwordHash,
      config,
    );

    await expect(service.login('nobody', 'wrong')).rejects.toThrow(
      new UnauthorizedException('Invalid username or password'),
    );
    expect(passwordHash.verifyDummy).toHaveBeenCalledWith('wrong');
  });

  it('returns identical generic 401 on wrong password', async () => {
    const prisma = createPrismaMock();
    const passwordHash = createPasswordHashMock();
    prisma.userProfile.findUnique.mockResolvedValueOnce({
      id: '11111111-1111-4111-8111-111111111111',
      username: 'aman',
      passwordHash: '$argon2id$mock-hash',
    });
    passwordHash.verify.mockResolvedValueOnce(false);
    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      passwordHash,
      config,
    );

    await expect(service.login('aman', 'wrong')).rejects.toThrow(
      new UnauthorizedException('Invalid username or password'),
    );
  });

  it('rotates valid refresh token and stores new hashed token in same family', async () => {
    const prisma = createPrismaMock();
    prisma.authSession.findUnique.mockResolvedValueOnce({
      id: 'sess-1',
      userId: '11111111-1111-4111-8111-111111111111',
      familyId: 'fam-1',
      rotatedAt: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: '11111111-1111-4111-8111-111111111111', username: 'aman' },
    });
    prisma.authSession.updateMany.mockResolvedValueOnce({ count: 1 });
    prisma.authSession.create.mockResolvedValueOnce({});

    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      createPasswordHashMock(),
      config,
    );
    const rotated = await service.refresh('a'.repeat(40));

    expect(rotated.accessToken).toBeTruthy();
    expect(rotated.refreshToken).not.toBe('a'.repeat(40));
    expect(prisma.authSession.create.mock.calls[0][0].data.familyId).toBe('fam-1');
  });

  it('revokes entire session family when a rotated refresh token is replayed', async () => {
    const prisma = createPrismaMock();
    prisma.authSession.findUnique.mockResolvedValueOnce({
      id: 'sess-1',
      userId: '11111111-1111-4111-8111-111111111111',
      familyId: 'fam-compromised',
      rotatedAt: new Date(Date.now() - 5000),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: '11111111-1111-4111-8111-111111111111', username: 'aman' },
    });
    prisma.authSession.updateMany.mockResolvedValueOnce({ count: 2 });

    const service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      createPasswordHashMock(),
      config,
    );

    await expect(service.refresh('a'.repeat(40))).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.authSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId: 'fam-compromised', revokedAt: null },
      }),
    );
  });
});
