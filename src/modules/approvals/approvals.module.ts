import { Module } from '@nestjs/common';
import { DatabaseModule } from '@/db/database.module';
import { LeaveRequestsModule } from '@/modules/leave-requests/leave-requests.module';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';
import { ApprovalsRepository } from './approvals.repository';
@Module({
  imports: [DatabaseModule, LeaveRequestsModule],
  controllers: [ApprovalsController],
  providers: [ApprovalsService, ApprovalsRepository],
})
export class ApprovalsModule {}
