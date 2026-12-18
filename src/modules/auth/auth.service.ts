import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Unauthorized } from '../../errors/app-error';
import { matches } from '../../common/password';
import { AuthRepository } from './auth.repository';
import type { Login } from './auth.schema';
@Injectable()
export class AuthService {
  constructor(
    private users: AuthRepository,
    private jwt: JwtService,
  ) {}
  async login(input: Login) {
    const user = await this.users.credentials(input.email);
    if (!(await matches(input.password, user?.password_hash ?? '!')) || !user)
      throw new Unauthorized();
    return { access_token: this.jwt.sign({ sub: user.id, role: user.role }) };
  }
  async authenticate(header?: string) {
    const token = header?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw new Unauthorized();
    let id: number;
    try {
      id = this.jwt.verify(token, { algorithms: ['HS256'] }).sub;
    } catch {
      throw new Unauthorized();
    }
    if (!Number.isSafeInteger(id)) throw new Unauthorized();
    const user = await this.users.active(id);
    if (!user) throw new Unauthorized();
    return user;
  }
}
