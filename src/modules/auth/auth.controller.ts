import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public, CurrentUser } from './auth.guard';
import { login, type Login, type Actor } from './auth.schema';
import { ZodPipe } from '../../common/validation';

@Controller()
export class AuthController {
  constructor(private auth: AuthService) {}
  @Public()
  @HttpCode(200)
  @Post('auth/login')
  login(@Body(new ZodPipe(login)) body: Login) {
    return this.auth.login(body);
  }
  @Get('me') me(@CurrentUser() user: Actor) {
    return user;
  }
}
