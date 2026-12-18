import { z } from 'zod';
export const role = z.enum(['employee', 'manager', 'hr_admin']);
export type Role = z.infer<typeof role>;
export interface Actor {
  id: number;
  role: Role;
  email: string;
  full_name: string;
  department_id: number;
  manager_id: number | null;
}
export const login = z.strictObject({
  email: z.email().toLowerCase(),
  password: z.string().min(1).max(256),
});
export type Login = z.infer<typeof login>;
