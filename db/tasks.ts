import { readFileSync } from 'node:fs';
import { Prisma, PrismaClient } from '@prisma/client';
import { databaseUrl } from '../src/config/database-url';
import { parseEnv } from '../src/config/env';
import { seedUsers } from './seed/002_users';

// The two trusted SQL files contain batches separated explicitly for PostgreSQL.
async function batch(
  tx: Prisma.TransactionClient,
  file: '001_reference.sql' | '003_requests.sql',
) {
  const sql = readFileSync('db/seed/' + file, 'utf8');
  for (const statement of sql.split(/^-- next statement\s*$/m)) {
    await tx.$executeRaw(Prisma.raw(statement));
  }
}
export async function seed(prisma: PrismaClient) {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Demo seed disabled in production');
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('leave-management:db-tasks'))`;
      const name = 'seed:demo-v1';
      if (await tx.migrationRecord.findUnique({ where: { name } })) return false;
      if (
        (await tx.department.count()) ||
        (await tx.leaveType.count()) ||
        (await tx.holiday.count())
      )
        throw new Error('Demo seed requires empty tables');
      await batch(tx, '001_reference.sql');
      await seedUsers(tx);
      await batch(tx, '003_requests.sql');
      await tx.migrationRecord.create({ data: { name, checksum: 'v1' } });
      return true;
    },
    { timeout: 180000 },
  );
}
async function run() {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl(parseEnv(process.env)) });
  try {
    console.log((await seed(prisma)) ? 'Loaded demo data' : 'Already seeded');
  } finally {
    await prisma.$disconnect();
  }
}
if (require.main === module)
  void run().catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
