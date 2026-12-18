import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AppExceptionFilter } from './common/app-exception.filter';
import { AuthModule } from './modules/auth/auth.module';
import { LeaveTypesModule } from './modules/leave-types/leave-types.module';
import { BalancesModule } from './modules/balances/balances.module';
import { LeaveRequestsModule } from './modules/leave-requests/leave-requests.module';
import { ApprovalsModule } from './modules/approvals/approvals.module';
import { ReportsModule } from './modules/reports/reports.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    AuthModule,
    LeaveTypesModule,
    BalancesModule,
    LeaveRequestsModule,
    ApprovalsModule,
    ReportsModule,
    UsersModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: AppExceptionFilter }],
})
export class AppModule {}
