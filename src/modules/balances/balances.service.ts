import { Injectable } from '@nestjs/common';
import { Conflict, Validation } from '../../errors/app-error';
import { BalancesRepository } from './balances.repository';
import type { Grant } from './balances.schema';
@Injectable()
export class BalancesService {
  constructor(private repo: BalancesRepository) {}
  async list(user: number, year: number) {
    const rows = await this.repo.list(user, year);
    return rows.map((b) => ({
      ...b,
      remaining: b.is_paid ? b.entitled - b.used - b.pending : null,
    }));
  }
  grant(g: Grant) {
    return this.repo.run(async (db) => {
      const reserved = await this.repo.ensureBalance(db, g);
      if (reserved === undefined) throw new Validation('Select a paid leave type');
      if (g.entitled_days < reserved)
        throw new Conflict('Limit below used and pending days');
      return this.repo.grant(db, g);
    });
  }
}
