import { z } from 'zod';
import { days } from '@/common/validation';

export const createLeaveTypeSchema = z.strictObject({
  code: z.string().trim().min(1).max(50).toUpperCase(),
  name: z.string().trim().min(1).max(150),
  default_days: days,
  is_paid: z.boolean(),
});

export type CreateLeaveTypeDto = z.infer<typeof createLeaveTypeSchema>;
