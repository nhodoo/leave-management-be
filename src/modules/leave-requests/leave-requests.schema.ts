import { z } from 'zod';
import { id, pagination, year } from '../../common/validation';
const date = z.iso.date().refine((v) => v >= '1900-01-01' && v <= '9998-12-31');
export const createRequest = z.strictObject({
  leave_type_id: id,
  start_date: date,
  end_date: date,
  reason: z.string().trim().min(1).max(2000),
});
export const editRequest = createRequest
  .omit({ leave_type_id: true })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const history = z.strictObject({
  status: z.enum(['pending', 'approved', 'cancelled', 'rejected']).optional(),
  year: year.optional(),
  ...pagination,
});
export type CreateRequest = z.infer<typeof createRequest>;
export type EditRequest = z.infer<typeof editRequest>;
export type History = z.infer<typeof history>;
export interface Leave extends CreateRequest {
  id: number;
  user_id: number;
  days: number;
  status: string;
}
export interface Part {
  year: number;
  days: number;
}
export type Action = 'approve' | 'reject' | 'cancel';
