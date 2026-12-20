import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const jwtService = new JwtService({
    secret: 'test-secret-key-at-least-32-characters-long',
    signOptions: { algorithm: 'HS256' },
  });
  const guard = new JwtAuthGuard(jwtService);

  function createContext(authHeader?: string): {
    ctx: ExecutionContext;
    request: { headers: { authorization?: string }; user?: unknown };
  } {
    const request: { headers: { authorization?: string }; user?: unknown } = {
      headers: authHeader ? { authorization: authHeader } : {},
    };
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
    return { ctx, request };
  }

  it('allows valid access token and populates request.user', async () => {
    const token = await jwtService.signAsync({
      sub: 'user-1',
      username: 'aman',
      typ: 'access',
    });
    const { ctx, request } = createContext(`Bearer ${token}`);

    expect(await guard.canActivate(ctx)).toBe(true);
    expect(request.user).toEqual({ userId: 'user-1', username: 'aman' });
  });

  it('rejects missing header and non-access tokens', async () => {
    await expect(guard.canActivate(createContext().ctx)).rejects.toThrow(
      UnauthorizedException,
    );

    const wrongType = await jwtService.signAsync({
      sub: 'user-1',
      username: 'aman',
      typ: 'refresh',
    });
    await expect(
      guard.canActivate(createContext(`Bearer ${wrongType}`).ctx),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects tokens signed with a different secret', async () => {
    const other = new JwtService({
      secret: 'different-secret-key-at-least-32-characters',
      signOptions: { algorithm: 'HS256' },
    });
    const forged = await other.signAsync({
      sub: 'user-1',
      username: 'aman',
      typ: 'access',
    });
    await expect(
      guard.canActivate(createContext(`Bearer ${forged}`).ctx),
    ).rejects.toThrow(UnauthorizedException);
  });
});
