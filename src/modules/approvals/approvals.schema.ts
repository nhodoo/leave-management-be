import { z } from 'zod';
export const reject = z.strictObject({ reason: z.string().trim().min(1).max(2000) });
