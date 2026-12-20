import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly configured: boolean;

  constructor() {
    const dbUrl = process.env.DATABASE_URL?.trim();
    super(
      dbUrl
        ? { datasources: { db: { url: dbUrl } } }
        : undefined,
    );
    this.configured = Boolean(dbUrl);
  }

  isConfigured(): boolean {
    return this.configured;
  }

  async ping(): Promise<'ok' | 'unavailable' | 'unconfigured'> {
    if (!this.configured) {
      return 'unconfigured';
    }
    try {
      await this.$queryRaw`SELECT 1`;
      return 'ok';
    } catch (err) {
      const reason = err instanceof Error ? err.name : 'UnknownError';
      this.logger.warn(`Database health ping failed (${reason})`);
      return 'unavailable';
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.configured) {
      await this.$disconnect();
    }
  }
}
