import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  HttpCode,
} from '@nestjs/common';
import { CurrentUser, Roles } from '@/modules/auth/auth.guard';
import type { Actor } from '@/modules/auth/auth.schema';
import { ZodPipe, idPipe } from '@/common/validation';
import { LeaveRequestsService } from './leave-requests.service';
import {
  createRequest,
  editRequest,
  history,
  type CreateRequest,
  type EditRequest,
  type History,
} from './leave-requests.schema';
@Controller('leave-requests')
export class LeaveRequestsController {
  constructor(private requests: LeaveRequestsService) {}
  @Post() create(
    @CurrentUser() user: Actor,
    @Body(new ZodPipe(createRequest)) data: CreateRequest,
  ) {
    return this.requests.create(user.id, data);
  }
  @Get('me') mine(
    @CurrentUser() user: Actor,
    @Query(new ZodPipe(history)) query: History,
  ) {
    return this.requests.list(user.id, query);
  }
  @Get() @Roles('hr_admin') all(@Query(new ZodPipe(history)) query: History) {
    return this.requests.list(null, query);
  }
  @Get(':id') detail(@CurrentUser() user: Actor, @Param('id', idPipe) id: number) {
    return this.requests.detail(user, id);
  }
  @Patch(':id') update(
    @CurrentUser() user: Actor,
    @Param('id', idPipe) id: number,
    @Body(new ZodPipe(editRequest)) input: EditRequest,
  ) {
    return this.requests.update(user.id, id, input);
  }
  @Post(':id/cancel') @HttpCode(200) cancel(
    @CurrentUser() user: Actor,
    @Param('id', idPipe) id: number,
  ) {
    return this.requests.change(user, id, 'cancel');
  }
}
