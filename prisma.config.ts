import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';
import { databaseUrl } from './src/config/database-url';
import { parseEnv } from './src/config/env';

if (existsSync('.env')) process.loadEnvFile('.env');
if (process.env.DB_HOST) process.env.DATABASE_URL = databaseUrl(parseEnv(process.env));
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
});
