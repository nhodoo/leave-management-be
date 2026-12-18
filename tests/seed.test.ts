import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { randomUUID, scryptSync } from 'node:crypto';
import { connect, migrate } from './database';
import { seed } from '../db/tasks';
import { PrismaClient } from '@prisma/client';
import { parseEnv } from '../src/config/env';
import { databaseUrl } from '../src/config/database-url';

test('fresh schema: constraints, demo users, balances, logs and reruns', async () => {
  const db = await connect();
  const schema = 'test_' + randomUUID().replaceAll('-', '');
  const prisma = new PrismaClient({
    datasourceUrl: databaseUrl(parseEnv(process.env), schema),
  });
  await db.query('CREATE SCHEMA ' + schema);
  try {
    await db.query('SET search_path TO ' + schema + ', public');
    await migrate(db);
    await db.query(readFileSync('sql/09_constraints_demo.sql', 'utf8'));
    assert.equal(await seed(prisma), true);
    assert.equal(await seed(prisma), false);
    const row = async (sql: string) => (await db.query(sql)).rows[0];
    assert.deepEqual(
      await row(`SELECT count(*)::int users, count(distinct department_id)::int departments,
 (count(*) filter(where role='manager'))::int managers,
 (count(*) filter(where role='hr_admin'))::int hr FROM users`),
      { users: 2000, departments: 6, managers: 18, hr: 1 },
    );
    const demos = await db.query(
      `SELECT u.email,u.password_hash,m.email manager FROM users u LEFT JOIN users m ON u.manager_id=m.id WHERE u.email LIKE '%@demo.com'`,
    );
    assert.equal(demos.rowCount, 3);
    assert.equal(
      demos.rows.find((u) => u.email === 'employee@demo.com').manager,
      'manager@demo.com',
    );
    for (const u of demos.rows) {
      const [algo, salt, key] = u.password_hash.split('$');
      assert.equal(algo, 'scrypt');
      assert.equal(scryptSync('Password123!', salt, 64).toString('hex'), key);
    }
    const counts = await db.query(
      'SELECT status,count(*)::int n FROM leave_requests GROUP BY status',
    );
    const total = counts.rows.reduce((a, r) => a + r.n, 0);
    assert.ok(total >= 98000 && total <= 102000);
    assert.equal(counts.rowCount, 4);
    for (const r of counts.rows)
      assert.ok(Math.abs(r.n / total - (r.status === 'approved' ? 0.7 : 0.1)) < 0.01);
    const empty = async (sql: string) =>
      assert.equal((await db.query(sql)).rowCount, 0, sql);
    await empty(`SELECT * FROM (SELECT *,lag(start_date) over(partition by user_id order by start_date) prev FROM leave_requests) r
 WHERE start_date-prev<>14 OR start_date<'2024-01-01' OR end_date>'2026-12-31' OR end_date-start_date>2
 OR days<>(SELECT count(*) FROM generate_series(0,end_date-start_date) i WHERE extract(isodow from start_date+i)<=5 AND NOT EXISTS(SELECT 1 FROM holidays WHERE date=start_date+i)) LIMIT 1`);
    assert.equal((await row('SELECT count(*)::int n FROM leave_balances')).n, 32000);
    await empty(`WITH totals AS (SELECT user_id, leave_type_id, extract(year from start_date)::int AS year,
 sum(days) filter(where status='approved') used,sum(days) filter(where status='pending') pending
 FROM leave_requests GROUP BY 1,2,3)
 SELECT 1 FROM leave_balances b JOIN leave_types t ON b.leave_type_id=t.id LEFT JOIN totals x USING(user_id,leave_type_id,year)
 WHERE entitled_days<>default_days OR used_days<>CASE WHEN is_paid THEN coalesce(used,0) ELSE 0 END
 OR (is_paid AND used_days+coalesce(pending,0)>entitled_days) LIMIT 1`);
    await empty(`SELECT r.id FROM leave_requests r JOIN users u ON r.user_id=u.id LEFT JOIN leave_request_logs l ON r.id=l.request_id
 GROUP BY r.id,u.manager_id HAVING count(l.id)<>CASE WHEN status='pending' THEN 1 ELSE 2 END
 OR count(*) filter(where l.to_status=r.status)<>1 OR (status IN ('approved','rejected') AND r.approver_id IS DISTINCT FROM u.manager_id) LIMIT 1`);
  } finally {
    await prisma.$disconnect();
    await db.query('DROP SCHEMA ' + schema + ' CASCADE');
    await db.end();
  }
});
