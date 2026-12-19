import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Roles, CurrentUser } from '@/modules/auth/auth.guard';
import type { Actor } from '@/modules/auth/auth.schema';
import { idPipe, ZodPipe } from '@/common/validation';
import { reject } from './approvals.schema';
import { ApprovalsService } from './approvals.service';
import { LeaveRequestsService } from '@/modules/leave-requests/leave-requests.service';
@Controller()
@Roles('manager')
export class ApprovalsController {
  constructor(
    private approvals: ApprovalsService,
    private requests: LeaveRequestsService,
  ) {}
  @Get('approvals/pending') pending(@CurrentUser() user: Actor) {
    return this.approvals.pending(user.id);
  }
  @Post('leave-requests/:id/approve') @HttpCode(200) approve(
    @CurrentUser() user: Actor,
    @Param('id', idPipe) id: number,
  ) {
    return this.requests.change(user, id, 'approve');
  }
  @Post('leave-requests/:id/reject') @HttpCode(200) reject(
    @CurrentUser() user: Actor,
    @Param('id', idPipe) id: number,
    @Body(new ZodPipe(reject)) body: { reason: string },
  ) {
    return this.requests.change(user, id, 'reject', body.reason);
  }
}
