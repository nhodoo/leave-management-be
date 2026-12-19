import type { z } from 'zod';
import { createLeaveTypeSchema } from './create-leave-type.dto';

export const updateLeaveTypeSchema = createLeaveTypeSchema
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one field');

export type UpdateLeaveTypeDto = z.infer<typeof updateLeaveTypeSchema>;
