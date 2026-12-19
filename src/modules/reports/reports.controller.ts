import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '@/modules/auth/auth.guard';
import { yearPipe } from '@/common/validation';
import { ReportsService } from './reports.service';
@Controller('reports')
@Roles('hr_admin')
export class ReportsController {
  constructor(private reports: ReportsService) {}
  @Get('department-usage') departments(@Query('year', yearPipe) year: number) {
    return this.reports.departments(year);
  }
  @Get('high-usage') high(@Query('year', yearPipe) year: number) {
    return this.reports.high(year);
  }
}
