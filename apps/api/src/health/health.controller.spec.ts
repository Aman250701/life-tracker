import { HttpStatus } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  async function createController(
    pingResult: 'ok' | 'unavailable' | 'unconfigured',
  ): Promise<HealthController> {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: PrismaService,
          useValue: { ping: jest.fn().mockResolvedValue(pingResult) },
        },
      ],
    }).compile();

    return module.get<HealthController>(HealthController);
  }

  function createMockResponse(): Response {
    return { status: jest.fn() } as unknown as Response;
  }

  it('returns ok when database ping succeeds', async () => {
    const controller = await createController('ok');
    const res = createMockResponse();

    const result = await controller.check(res);

    expect(result.status).toBe('ok');
    expect(result.db).toBe('ok');
    expect(result.service).toBe('life-tracker-api');
    expect(res.status).not.toHaveBeenCalled();
  });

  it('returns 503 degraded when database is unavailable', async () => {
    const controller = await createController('unavailable');
    const res = createMockResponse();

    const result = await controller.check(res);

    expect(result.status).toBe('degraded');
    expect(result.db).toBe('unavailable');
    expect(res.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });

  it('reports unconfigured clearly without crashing when DATABASE_URL is absent', async () => {
    const controller = await createController('unconfigured');
    const res = createMockResponse();

    const result = await controller.check(res);

    expect(result.status).toBe('degraded');
    expect(result.db).toBe('unconfigured');
    expect(res.status).not.toHaveBeenCalled();
  });
});
