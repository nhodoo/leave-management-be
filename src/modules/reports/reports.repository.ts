import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
@Injectable()
export class ReportsRepository {
  constructor(private prisma: PrismaService) {}
  departmentUsage(year: number) {
    return this.prisma
      .$queryRaw`SELECT * FROM v_department_leave_usage WHERE year=${year} ORDER BY department_id`;
  }
  highUsage(year: number) {
    return this.prisma.$queryRaw`
 SELECT u.id,u.full_name,sum(b.used_days)::int AS used,sum(b.entitled_days)::int AS entitled
 FROM leave_balances b JOIN users u ON u.id=b.user_id JOIN leave_types t ON t.id=b.leave_type_id
 WHERE t.code='ANNUAL' AND b.year=${year} AND u.role='employee'
 GROUP BY u.id HAVING sum(b.used_days)>0.8*sum(b.entitled_days)
 ORDER BY u.id`;
  }
}
