import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import { requestDates } from '../../db/date';
@Injectable()
export class ApprovalsRepository {
  constructor(private prisma: PrismaService) {}
  async pending(manager: number) {
    const requests = await this.prisma.leaveRequest.findMany({
      where: { status: 'pending', owner: { manager_id: manager } },
      include: {
        owner: { select: { full_name: true, department: { select: { name: true } } } },
        type: { select: { name: true } },
      },
      orderBy: [{ start_date: 'asc' }, { id: 'asc' }],
    });
    return requests.map(({ owner, type, ...r }) => ({
      ...requestDates(r),
      full_name: owner.full_name,
      department: owner.department.name,
      leave_type: type.name,
    }));
  }
}
