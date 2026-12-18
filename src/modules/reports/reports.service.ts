import { Injectable } from '@nestjs/common';
import { ReportsRepository } from './reports.repository';
@Injectable()
export class ReportsService {
  constructor(private repo: ReportsRepository) {}
  departments(year: number) {
    return this.repo.departmentUsage(year);
  }
  high(year: number) {
    return this.repo.highUsage(year);
  }
}
