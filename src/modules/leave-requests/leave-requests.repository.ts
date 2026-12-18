import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import type { Prisma } from '@prisma/client';
import { requestDates } from '../../db/date';
import { lockBalance, lockType, pending } from '../balances/balance-queries';
import type { CreateRequest, Leave, Part, History } from './leave-requests.schema';
type Tx = Prisma.TransactionClient;
function fields(data: CreateRequest, days: number) {
  return {
    start_date: new Date(data.start_date),
    end_date: new Date(data.end_date),
    reason: data.reason,
    days,
  };
}

@Injectable()
export class LeaveRequestsRepository {
  constructor(private prisma: PrismaService) {}
  type = lockType;
  lockBalance = lockBalance;
  pending = pending;
  run<T>(work: (tx: Tx) => Promise<T>) {
    return this.prisma.$transaction(work);
  }

  async history(userId: number | null, q: History) {
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        user_id: userId ?? undefined,
        status: q.status,
        start_date: q.year ? { lt: new Date(Date.UTC(q.year + 1, 0, 1)) } : undefined,
        end_date: q.year ? { gte: new Date(Date.UTC(q.year, 0, 1)) } : undefined,
      },
      orderBy: [{ start_date: 'desc' }, { id: 'desc' }],
      take: q.limit,
      skip: (q.page - 1) * q.limit,
    });
    return requests.map(requestDates);
  }
  async find(id: number, tx?: Tx) {
    if (tx) await tx.$queryRaw`SELECT id FROM leave_requests WHERE id=${id} FOR UPDATE`;
    const result = await (tx ?? this.prisma).leaveRequest.findUnique({
      where: { id },
      include: { owner: { select: { manager_id: true } } },
    });
    if (!result) return null;
    const { owner, ...r } = result;
    return { ...requestDates(r), manager_id: owner.manager_id };
  }
  workingDays(tx: Tx, start: string, end: string) {
    return tx.$queryRaw<Part[]>`
 SELECT extract(year FROM d)::int AS year,count(*)::int AS days
 FROM generate_series(${start}::date::timestamp,${end}::date::timestamp,interval '1 day') d
 WHERE extract(isodow FROM d)<=5 AND NOT EXISTS (SELECT 1 FROM holidays h WHERE h.date=d::date)
 GROUP BY 1 ORDER BY 1`;
  }
  async create(tx: Tx, user: number, data: CreateRequest, days: number) {
    const row = await tx.leaveRequest.create({
      data: { user_id: user, leave_type_id: data.leave_type_id, ...fields(data, days) },
    });
    return requestDates(row);
  }
  async update(tx: Tx, id: number, data: CreateRequest, days: number) {
    const row = await tx.leaveRequest.update({
      where: { id },
      data: { ...fields(data, days), updated_at: new Date() },
    });
    return requestDates(row);
  }
  async charge(tx: Tx, r: Leave, part: Part, sign: number) {
    const delta = sign * part.days;
    const balance = await lockBalance(tx, r.user_id, r.leave_type_id, part.year);
    if (!balance) return false;
    const next = balance.used_days + delta;
    if (next < 0 || next > balance.entitled_days) return false;
    await tx.leaveBalance.update({
      where: {
        user_id_leave_type_id_year: {
          user_id: r.user_id,
          leave_type_id: r.leave_type_id,
          year: part.year,
        },
      },
      data: { used_days: next },
    });
    return true;
  }
  async decide(
    tx: Tx,
    id: number,
    status: string,
    manager: number | null,
    reason?: string,
  ) {
    const now = new Date();
    const row = await tx.leaveRequest.update({
      where: { id },
      data: {
        status,
        updated_at: now,
        approver_id: manager ?? undefined,
        decided_at: manager ? now : undefined,
        reject_reason: reason ?? null,
      },
    });
    return requestDates(row);
  }
  log(
    tx: Tx,
    r: Leave,
    actor: number,
    action: string,
    from: string | null,
    note?: string,
  ) {
    return tx.leaveRequestLog.create({
      data: {
        request_id: r.id,
        actor_id: actor,
        action,
        from_status: from,
        to_status: r.status,
        note,
      },
    });
  }
}
