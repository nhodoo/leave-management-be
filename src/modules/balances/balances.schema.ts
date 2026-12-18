import { z } from 'zod';
import { days, id, year } from '../../common/validation';
export const grant = z.strictObject({
  user_id: id,
  leave_type_id: id,
  year,
  entitled_days: days,
});
export type Grant = z.infer<typeof grant>;
