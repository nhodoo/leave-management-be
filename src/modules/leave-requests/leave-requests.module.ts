import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../db/database.module';
import { LeaveRequestsController } from './leave-requests.controller';
import { LeaveRequestsService } from './leave-requests.service';
import { LeaveRequestsRepository } from './leave-requests.repository';
@Module({
  imports: [DatabaseModule],
  controllers: [LeaveRequestsController],
  providers: [LeaveRequestsService, LeaveRequestsRepository],
  exports: [LeaveRequestsService],
})
export class LeaveRequestsModule {}
