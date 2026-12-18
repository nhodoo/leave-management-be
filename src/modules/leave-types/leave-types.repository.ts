import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import type { Prisma } from '@prisma/client';
import type { LeaveType } from './leave-types.schema';
@Injectable()
export class LeaveTypesRepository {
  constructor(private prisma: PrismaService) {}
  list() {
    return this.prisma.leaveType.findMany({ orderBy: { id: 'asc' } });
  }
  create(data: LeaveType) {
    return this.prisma.leaveType.create({ data });
  }
  run<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(work);
  }
  async lock(tx: Prisma.TransactionClient, id: number) {
    const [row] = await tx.$queryRaw<
      LeaveType[]
    >`SELECT * FROM leave_types WHERE id=${id} FOR UPDATE`;
    return row;
  }
  async hasRequests(tx: Prisma.TransactionClient, id: number) {
    const request = await tx.leaveRequest.findFirst({
      where: { leave_type_id: id },
      select: { id: true },
    });
    return request !== null;
  }
  update(tx: Prisma.TransactionClient, id: number, data: LeaveType) {
    const { code, name, default_days, is_paid } = data;
    return tx.leaveType.update({
      where: { id },
      data: { code, name, default_days, is_paid },
    });
  }
  remove(id: number) {
    return this.prisma.leaveType.delete({ where: { id } });
  }
}
