import { Body, Controller, Get, Post, Patch, Delete, Param } from '@nestjs/common';
import { Roles } from '@/modules/auth/auth.guard';
import { ZodPipe, idPipe } from '@/common/validation';
import { LeaveTypesService } from './leave-types.service';
import {
  createLeaveTypeSchema,
  type CreateLeaveTypeDto,
} from './dto/create-leave-type.dto';
import {
  updateLeaveTypeSchema,
  type UpdateLeaveTypeDto,
} from './dto/update-leave-type.dto';
@Controller('leave-types')
export class LeaveTypesController {
  constructor(private types: LeaveTypesService) {}
  @Get() list() {
    return this.types.list();
  }
  @Roles('hr_admin')
  @Post()
  create(@Body(new ZodPipe(createLeaveTypeSchema)) body: CreateLeaveTypeDto) {
    return this.types.create(body);
  }
  @Roles('hr_admin') @Patch(':id') update(
    @Param('id', idPipe) id: number,
    @Body(new ZodPipe(updateLeaveTypeSchema)) body: UpdateLeaveTypeDto,
  ) {
    return this.types.update(id, body);
  }
  @Roles('hr_admin') @Delete(':id') delete(@Param('id', idPipe) id: number) {
    return this.types.remove(id);
  }
}
