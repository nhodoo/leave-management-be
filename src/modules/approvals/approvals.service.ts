import { Injectable } from '@nestjs/common';
import { ApprovalsRepository } from './approvals.repository';
@Injectable()
export class ApprovalsService {
  constructor(private repo: ApprovalsRepository) {}
  pending(id: number) {
    return this.repo.pending(id);
  }
}
