import { Injectable } from '@nestjs/common';
import { hashPassword } from '../../common/password';
import { Validation, NotFound, Forbidden } from '../../errors/app-error';
import { UsersRepository } from './users.repository';
import type { NewUser, EditUser } from './users.schema';
@Injectable()
export class UsersService {
  constructor(private repo: UsersRepository) {}
  list() {
    return this.repo.list();
  }
  private async checkManager(manager?: number | null) {
    if (manager && !(await this.repo.isManager(manager)))
      throw new Validation('Manager must be active');
  }
  async create(input: NewUser) {
    await this.checkManager(input.manager_id);
    const { password, ...profile } = input;
    return this.repo.create(profile, await hashPassword(password));
  }
  async update(actor: number, id: number, input: EditUser) {
    if (actor === id && (input.role || input.is_active === false)) throw new Forbidden();
    await this.checkManager(input.manager_id);
    const result = await this.repo.update(id, input);
    if (!result) throw new NotFound();
    return result;
  }
}
