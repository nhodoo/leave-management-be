import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../db/database.module';
import { LeaveTypesController } from './leave-types.controller';
import { LeaveTypesService } from './leave-types.service';
import { LeaveTypesRepository } from './leave-types.repository';
@Module({
  imports: [DatabaseModule],
  controllers: [LeaveTypesController],
  providers: [LeaveTypesService, LeaveTypesRepository],
  exports: [LeaveTypesService],
})
export class LeaveTypesModule {}
