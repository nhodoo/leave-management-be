import { z } from 'zod';
import { role } from '@/modules/auth/auth.schema';
import { id } from '@/common/validation';
export const newUser = z.strictObject({
  email: z.email().toLowerCase(),
  password: z.string().min(8).max(256),
  full_name: z.string().trim().min(1).max(150),
  department_id: id,
  role,
  manager_id: id.nullable().default(null),
  hired_at: z.iso.date(),
});
export const editUser = newUser
  .omit({ password: true, email: true, manager_id: true })
  .extend({ manager_id: id.nullable(), is_active: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export type NewUser = z.infer<typeof newUser>;
export type EditUser = z.infer<typeof editUser>;
