import { Injectable } from '@nestjs/common';
import { NotFound, Conflict } from '../../errors/app-error';
import { LeaveTypesRepository } from './leave-types.repository';
import type { LeaveType } from './leave-types.schema';
@Injectable()
export class LeaveTypesService {
  constructor(private types: LeaveTypesRepository) {}
  list() {
    return this.types.list();
  }
  create(data: LeaveType) {
    return this.types.create(data);
  }
  async update(id: number, data: Partial<LeaveType>) {
    return this.types.run(async (db) => {
      const current = await this.types.lock(db, id);
      if (!current) throw new NotFound();
      if (
        data.is_paid !== undefined &&
        current.is_paid !== data.is_paid &&
        (await this.types.hasRequests(db, id))
      )
        throw new Conflict('Cannot change payment policy after use');
      return this.types.update(db, id, { ...current, ...data });
    });
  }
  async remove(id: number) {
    const result = await this.types.remove(id);
    if (!result) throw new NotFound();
    return result;
  }
}
