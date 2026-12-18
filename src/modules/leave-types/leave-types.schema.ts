import { z } from 'zod';
import { days } from '../../common/validation';
export const leaveType = z.strictObject({
  code: z.string().trim().min(1).max(50).toUpperCase(),
  name: z.string().trim().min(1).max(150),
  default_days: days,
  is_paid: z.boolean(),
});
export const patchType = leaveType.partial().refine((v) => Object.keys(v).length > 0);
export type LeaveType = z.infer<typeof leaveType>;
