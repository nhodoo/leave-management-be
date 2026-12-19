import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Conflict, Forbidden, NotFound, Validation } from '@/errors/app-error';
import type { Actor } from '@/modules/auth/auth.schema';
import { LeaveRequestsRepository } from './leave-requests.repository';
import type {
  Action,
  CreateRequest,
  EditRequest,
  History,
  Leave,
} from './leave-requests.schema';

export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(),
  );
}
function invalidStatus() {
  return new Conflict('Invalid status transition', 'INVALID_STATUS_TRANSITION');
}
function insufficient() {
  return new Conflict('Not enough leave days', 'INSUFFICIENT_BALANCE');
}

@Injectable()
export class LeaveRequestsService {
  constructor(private repo: LeaveRequestsRepository) {}
  list(user: number | null, q: History) {
    return this.repo.history(user, q);
  }
  async detail(user: Actor, id: number) {
    const r = await this.repo.find(id);
    if (
      !r ||
      !(
        r.user_id === user.id ||
        user.role === 'hr_admin' ||
        (user.role === 'manager' && r.manager_id === user.id)
      )
    )
      throw new NotFound();
    return r;
  }

  private async validate(
    db: Prisma.TransactionClient,
    user: number,
    data: CreateRequest,
    skip?: number,
  ) {
    const { start_date: start, end_date: end, leave_type_id: typeId } = data;
    if (start < today() || end < start) throw new Validation('Invalid leave dates');
    const type = await this.repo.type(db, typeId);
    if (!type) throw new NotFound();
    const parts = await this.repo.workingDays(db, start, end);
    if (!parts.length) throw new Validation('No working days');
    let total = 0;
    for (const { year, days } of parts) {
      total += days;
      if (!type.is_paid) continue;
      // Read pending in a fresh statement after obtaining the balance lock.
      const balance = await this.repo.lockBalance(db, user, typeId, year);
      if (!balance) throw insufficient();
      const pending = await this.repo.pending(db, user, typeId, year, skip);
      if (balance.entitled_days - balance.used_days - pending < days)
        throw insufficient();
    }
    return total;
  }
  create(user: number, data: CreateRequest) {
    return this.repo.run(async (db) => {
      const days = await this.validate(db, user, data);
      const r = await this.repo.create(db, user, data, days);
      await this.repo.log(db, r, user, 'create', null);
      return r;
    });
  }
  update(user: number, id: number, patch: EditRequest) {
    return this.repo.run(async (db) => {
      const r = await this.repo.find(id, db);
      if (!r) throw new NotFound();
      if (r.user_id !== user) throw new Forbidden();
      if (r.status !== 'pending') throw invalidStatus();
      const data = { ...r, ...patch };
      const days = await this.validate(db, user, data, id);
      return this.repo.update(db, id, data, days);
    });
  }

  private async adjust(db: Prisma.TransactionClient, r: Leave, sign: 1 | -1) {
    const type = await this.repo.type(db, r.leave_type_id);
    if (!type.is_paid) return;
    const parts = await this.repo.workingDays(db, r.start_date, r.end_date);
    if (parts.reduce((n, p) => n + p.days, 0) !== r.days)
      throw new Conflict('Working calendar changed');
    for (const part of parts) {
      if (!(await this.repo.charge(db, r, part, sign))) throw insufficient();
    }
  }
  change(user: Actor, id: number, action: Action, reason?: string) {
    return this.repo.run(async (db) => {
      const r = await this.repo.find(id, db);
      if (!r) throw new NotFound();
      if (action === 'cancel') {
        if (user.id !== r.user_id) throw new Forbidden();
        if (r.status === 'approved' && today() < r.start_date)
          await this.adjust(db, r, -1);
        else if (r.status !== 'pending') throw invalidStatus();
      } else {
        if (user.role !== 'manager' || r.manager_id !== user.id || r.user_id === user.id)
          throw new Forbidden();
        if (r.status !== 'pending') throw invalidStatus();
        if (action === 'approve') await this.adjust(db, r, 1);
        if (action === 'reject' && !reason) throw new Validation('Reason required');
      }
      const next = { approve: 'approved', reject: 'rejected', cancel: 'cancelled' }[
        action
      ];
      const saved = await this.repo.decide(
        db,
        id,
        next,
        action === 'cancel' ? null : user.id,
        reason,
      );
      await this.repo.log(db, saved, user.id, action, r.status, reason);
      return saved;
    });
  }
}
