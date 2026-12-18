import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../db/database.module';
import { BalancesController } from './balances.controller';
import { BalancesService } from './balances.service';
import { BalancesRepository } from './balances.repository';
@Module({
  imports: [DatabaseModule],
  controllers: [BalancesController],
  providers: [BalancesService, BalancesRepository],
  exports: [BalancesService],
})
export class BalancesModule {}
