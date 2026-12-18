import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import type { Prisma } from '@prisma/client';
import type { Grant } from './balances.schema';
import { lockType, lockBalance, pending } from './balance-queries';
type BalanceRow = {
  leave_type_id: number;
  code: string;
  is_paid: boolean;
  entitled: number;
  used: number;
  pending: number;
};
@Injectable()
export class BalancesRepository {
  constructor(private prisma: PrismaService) {}
  run<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(work);
  }
  list(user: number, year: number) {
    return this.prisma.$queryRaw<BalanceRow[]>`
 SELECT t.id AS leave_type_id,t.code,t.is_paid,
 coalesce(b.entitled_days,0) AS entitled,coalesce(b.used_days,0) AS used,coalesce(p.days,0)::int AS pending
 FROM leave_types t LEFT JOIN leave_balances b ON t.id=b.leave_type_id AND b.user_id=${user} AND b.year=${year}
 LEFT JOIN (SELECT leave_type_id,sum(days) AS days FROM v_request_years
 WHERE user_id=${user} AND year=${year} AND status='pending' GROUP BY leave_type_id) p ON t.id=p.leave_type_id
 ORDER BY t.id`;
  }
  async ensureBalance(tx: Prisma.TransactionClient, g: Grant) {
    const { user_id, leave_type_id, year } = g;
    const type = await lockType(tx, leave_type_id);
    if (!type?.is_paid) return;
    await tx.leaveBalance.createMany({
      data: [{ user_id, leave_type_id, year, entitled_days: 0 }],
      skipDuplicates: true,
    });
    const balance = await lockBalance(tx, user_id, leave_type_id, year);
    return balance.used_days + (await pending(tx, user_id, leave_type_id, year));
  }
  grant(tx: Prisma.TransactionClient, g: Grant) {
    const { entitled_days, ...key } = g;
    return tx.leaveBalance.update({
      where: { user_id_leave_type_id_year: key },
      data: { entitled_days },
    });
  }
}
