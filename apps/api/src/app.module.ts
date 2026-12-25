import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { FinanceModule } from './finance/finance.module';
import { GoalsModule } from './goals/goals.module';
import { HabitsModule } from './habits/habits.module';
import { HealthModule } from './health/health.module';
import { HealthRecordsModule } from './health-records/health-records.module';
import { JournalModule } from './journal/journal.module';
import { LibraryModule } from './library/library.module';
import { LifeGridModule } from './life-grid/life-grid.module';
import { PrismaModule } from './prisma/prisma.module';
import { RetrospectivesModule } from './retrospectives/retrospectives.module';
import { SyncModule } from './sync/sync.module';
import { TravelModule } from './travel/travel.module';
import { VaultModule } from './vault/vault.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    VaultModule,
    LifeGridModule,
    JournalModule,
    GoalsModule,
    HabitsModule,
    HealthRecordsModule,
    FinanceModule,
    TravelModule,
    LibraryModule,
    RetrospectivesModule,
    SyncModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
