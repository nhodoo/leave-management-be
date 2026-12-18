import { readFileSync, readdirSync } from 'node:fs';
import { Client } from 'pg';
import { parseEnv } from '../src/config/env';

export async function connect() {
  const env = parseEnv(process.env);
  const db = new Client({
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    connectionTimeoutMillis: 5000,
  });
  await db.connect();
  return db;
}

// Apply the same SQL as Prisma Migrate inside a disposable schema for tests.
export async function migrate(db: Client) {
  const schema = (await db.query('SELECT current_schema() AS name')).rows[0].name;
  if (!/^(workflow|test)_[a-f0-9]{32}$/.test(schema))
    throw new Error('Expected isolated test schema');
  for (const entry of readdirSync('prisma/migrations', { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()) {
    await db.query(readFileSync('prisma/migrations/' + entry + '/migration.sql', 'utf8'));
  }
}
