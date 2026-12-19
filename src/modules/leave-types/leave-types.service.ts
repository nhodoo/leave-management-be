import { Injectable } from '@nestjs/common';
import { NotFound, Conflict } from '@/errors/app-error';
import { LeaveTypesRepository } from './leave-types.repository';
import type { CreateLeaveTypeDto } from './dto/create-leave-type.dto';
import type { UpdateLeaveTypeDto } from './dto/update-leave-type.dto';
@Injectable()
export class LeaveTypesService {
  constructor(private types: LeaveTypesRepository) {}
  list() {
    return this.types.list();
  }
  create(data: CreateLeaveTypeDto) {
    return this.types.create(data);
  }
  async update(id: number, data: UpdateLeaveTypeDto) {
    return this.types.run(async (db) => {
      const current = await this.types.lock(db, id);
      if (!current) throw new NotFound();
      if (
        data.is_paid !== undefined &&
        current.is_paid !== data.is_paid &&
        (await this.types.hasRequests(db, id))
      )
        throw new Conflict('Cannot change payment policy after use');
      return this.types.update(db, id, data);
    });
  }
  async remove(id: number) {
    const result = await this.types.remove(id);
    if (!result) throw new NotFound();
    return result;
  }
}
