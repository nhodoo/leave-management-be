import { Body, Controller, Get, Post, Patch, Param } from '@nestjs/common';
import { Roles, CurrentUser } from '@/modules/auth/auth.guard';
import type { Actor } from '@/modules/auth/auth.schema';
import { idPipe, ZodPipe } from '@/common/validation';
import { newUser, editUser, type NewUser, type EditUser } from './users.schema';
import { UsersService } from './users.service';
@Controller('users')
@Roles('hr_admin')
export class UsersController {
  constructor(private users: UsersService) {}
  @Get() list() {
    return this.users.list();
  }
  @Post() create(@Body(new ZodPipe(newUser)) input: NewUser) {
    return this.users.create(input);
  }
  @Patch(':id') update(
    @CurrentUser() actor: Actor,
    @Param('id', idPipe) id: number,
    @Body(new ZodPipe(editUser)) input: EditUser,
  ) {
    return this.users.update(actor.id, id, input);
  }
}
