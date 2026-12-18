import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import type { NewUser, EditUser } from './users.schema';
import { dateOnly } from '../../db/date';
const profile = {
  id: true,
  email: true,
  full_name: true,
  role: true,
  department_id: true,
  manager_id: true,
  hired_at: true,
  is_active: true,
};
function toProfile<T extends { hired_at: Date }>(row: T) {
  const { hired_at, ...fields } = row;
  return { ...fields, hired_at: dateOnly(hired_at) };
}
@Injectable()
export class UsersRepository {
  constructor(private prisma: PrismaService) {}
  async list() {
    const users = await this.prisma.user.findMany({
      select: profile,
      orderBy: { id: 'asc' },
    });
    return users.map(toProfile);
  }
  isManager(id: number) {
    return this.prisma.user.count({ where: { id, role: 'manager', is_active: true } });
  }
  async create(user: Omit<NewUser, 'password'>, hash: string) {
    const row = await this.prisma.user.create({
      data: { ...user, hired_at: new Date(user.hired_at), password_hash: hash },
      select: profile,
    });
    return toProfile(row);
  }
  async update(id: number, input: EditUser) {
    const row = await this.prisma.user.update({
      where: { id },
      data: { ...input, hired_at: input.hired_at ? new Date(input.hired_at) : undefined },
      select: profile,
    });
    return toProfile(row);
  }
}
