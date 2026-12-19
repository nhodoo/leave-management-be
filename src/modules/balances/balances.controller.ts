import { Controller, Get, Query, Body, Put } from '@nestjs/common';
import { Roles, CurrentUser } from '@/modules/auth/auth.guard';
import type { Actor } from '@/modules/auth/auth.schema';
import { yearPipe, ZodPipe } from '@/common/validation';
import { grant, type Grant } from './balances.schema';
import { BalancesService } from './balances.service';
@Controller('balances')
export class BalancesController {
  constructor(private balances: BalancesService) {}
  @Get('me') mine(@CurrentUser() user: Actor, @Query('year', yearPipe) year: number) {
    return this.balances.list(user.id, year);
  }
  @Roles('hr_admin') @Put() grant(@Body(new ZodPipe(grant)) body: Grant) {
    return this.balances.grant(body);
  }
}
