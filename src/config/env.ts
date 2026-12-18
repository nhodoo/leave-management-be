import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);
const required = z.string().trim().min(1);

const envSchema = z.object({
  PORT: port,
  JWT_SECRET: z.string().trim().min(32),
  DB_HOST: required,
  DB_PORT: port,
  DB_NAME: required,
  DB_USER: required,
  DB_PASSWORD: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;
export const ENV = Symbol('ENV');

export function parseEnv(input: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(input);
  if (!result.success) {
    const keys = result.error.issues.map((issue) => issue.path.join('.'));
    throw new Error('Invalid environment variables: ' + keys.join(', '));
  }
  return result.data;
}
