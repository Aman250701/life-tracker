import { Module } from '@nestjs/common';
import { LifeGridController } from './life-grid.controller';
import { LifeGridService } from './life-grid.service';

@Module({
  controllers: [LifeGridController],
  providers: [LifeGridService],
})
export class LifeGridModule {}
