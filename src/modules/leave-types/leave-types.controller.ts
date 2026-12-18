import { Body, Controller, Get, Post, Patch, Delete, Param } from '@nestjs/common';
import { Roles } from '../auth/auth.guard';
import { ZodPipe, idPipe } from '../../common/validation';
import { LeaveTypesService } from './leave-types.service';
import { leaveType, patchType, type LeaveType } from './leave-types.schema';
@Controller('leave-types')
export class LeaveTypesController {
  constructor(private types: LeaveTypesService) {}
  @Get() list() {
    return this.types.list();
  }
  @Roles('hr_admin') @Post() create(@Body(new ZodPipe(leaveType)) body: LeaveType) {
    return this.types.create(body);
  }
  @Roles('hr_admin') @Patch(':id') update(
    @Param('id', idPipe) id: number,
    @Body(new ZodPipe(patchType)) body: Partial<LeaveType>,
  ) {
    return this.types.update(id, body);
  }
  @Roles('hr_admin') @Delete(':id') delete(@Param('id', idPipe) id: number) {
    return this.types.remove(id);
  }
}
