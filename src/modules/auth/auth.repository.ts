import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import { role } from './auth.schema';
@Injectable()
export class AuthRepository {
  constructor(private prisma: PrismaService) {}
  credentials(email: string) {
    return this.prisma.user.findUnique({
      where: { email, is_active: true },
      select: { id: true, role: true, password_hash: true },
    });
  }
  async active(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id, is_active: true },
      select: {
        id: true,
        email: true,
        role: true,
        full_name: true,
        department_id: true,
        manager_id: true,
      },
    });
    return user && { ...user, role: role.parse(user.role) };
  }
}
