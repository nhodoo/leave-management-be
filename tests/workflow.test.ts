import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { sql } from '@/db/sql';
import { AppModule } from '@/app.module';
import { connect, migrate } from './database';
import { hashPassword } from '@/common/password';
import { today } from '@/modules/leave-requests/leave-requests.service';
import { PrismaService, DB_SCHEMA } from '@/db/prisma.service';

test('HTTP workflow in an isolated PostgreSQL schema', async (t) => {
  const db = await connect();
  const schema = 'workflow_' + randomUUID().replaceAll('-', '');
  const year = Number(today().slice(0, 4)) + 1;
  await db.query('CREATE SCHEMA ' + schema);
  t.after(async () => {
    try {
      await db.query('DROP SCHEMA ' + schema + ' CASCADE');
    } finally {
      await db.end();
    }
  });
  await db.query('SET search_path TO ' + schema + ', public');
  await migrate(db);
  await db.query("INSERT INTO departments(name) VALUES ('engineering'),('empty')");
  await db.query(
    `INSERT INTO users(email,password_hash,full_name,role,department_id,manager_id,hired_at) VALUES
 ('hr@test.org',$1,'HR','hr_admin',1,NULL,current_date),
 ('manager@test.org',$1,'Manager','manager',1,NULL,current_date),
 ('employee@test.org',$1,'Employee','employee',1,2,current_date),
 ('other@test.org',$1,'Other','manager',1,NULL,current_date)`,
    [await hashPassword('Example123!')],
  );
  await db.query(
    "INSERT INTO leave_types(code,name,default_days,is_paid) VALUES ('ANNUAL','Annual',2,true),('UNPAID','Unpaid',0,false)",
  );
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DB_SCHEMA)
    .useValue(schema)
    .compile();
  const app = module.createNestApplication();
  try {
    await app.listen(0, '127.0.0.1');
    assert.equal(
      (
        await app.get(PrismaService).$queryRaw<
          { s: string }[]
        >`SELECT current_schema()::text s`
      )[0].s,
      schema,
    );
    const url = await app.getUrl();
    async function call(
      method: string,
      path: string,
      token = '',
      body?: unknown,
      expected?: number,
    ) {
      const response = await fetch(url + path, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const result = await response.json();
      if (expected !== undefined)
        assert.equal(
          response.status,
          expected,
          method + ' ' + path + ' ' + JSON.stringify(result).slice(0, 180),
        );
      else assert.ok(response.ok, path + ' ' + JSON.stringify(result).slice(0, 180));
      if (!response.ok)
        assert.ok(result.error.code && Array.isArray(result.error.details));
      return result;
    }
    const login = async (name: string) =>
      (
        await call('POST', '/auth/login', '', {
          email: name + '@test.org',
          password: 'Example123!',
        })
      ).access_token;
    const hr = await login('hr'),
      employee = await login('employee'),
      manager = await login('manager'),
      other = await login('other');
    const requests = '/leave-requests';
    const date = (n: number) => new Date(Date.UTC(year, 0, n)).toISOString().slice(0, 10);
    let monday = 1;
    while (new Date(date(monday)).getUTCDay() !== 1) monday++;
    const data = (offset: number, length = 1, type = 1) => ({
      start_date: date(monday + offset),
      end_date: date(monday + offset + length - 1),
      leave_type_id: type,
      reason: 'Visit family',
    });
    const grant = (n: number, y = year, expected = 200) =>
      call(
        'PUT',
        '/balances',
        hr,
        { user_id: 3, year: y, leave_type_id: 1, entitled_days: n },
        expected,
      );
    const annual = async (y = year) =>
      (await call('GET', '/balances/me?year=' + y, employee))[0];
    await t.test('login, role checks, user administration and CRUD', async () => {
      await call('GET', '/me', 'bad', undefined, 401);
      assert.equal((await fetch(url + '/me')).status, 401);
      const expired = app
        .get(JwtService)
        .sign({ sub: 3, role: 'employee' }, { expiresIn: -10 });
      await call('GET', '/me', expired, undefined, 401);
      await call(
        'POST',
        '/auth/login',
        '',
        { email: 'employee@test.org', password: 'wrong' },
        401,
      );
      assert.ok(!('password_hash' in (await call('GET', '/me', employee))));
      await call('GET', '/users', employee, undefined, 403);
      const user = await call('POST', '/users', hr, {
        email: 'new@test.org',
        password: 'Example123!',
        full_name: 'New',
        role: 'employee',
        department_id: 1,
        manager_id: 2,
        hired_at: '2025-01-01',
      });
      assert.equal(user.manager_id, 2);
      const token = await login('new');
      await call('PATCH', '/users/' + user.id, hr, { is_active: false });
      await call('GET', '/me', token, undefined, 401);
      const type = { name: 'Study', code: 'STUDY', default_days: 2, is_paid: true };
      await call('POST', '/leave-types', employee, type, 403);
      await call('POST', '/leave-types', hr, { ...type, default_days: -1 }, 400);
      await call('POST', '/leave-types', hr, { ...type, id: 999 }, 400);
      await call('POST', '/leave-types', hr, { code: 'STUDY' }, 400);
      const saved = await call(
        'POST',
        '/leave-types',
        hr,
        { ...type, code: ' study ', name: ' Study ' },
        201,
      );
      assert.deepEqual(saved, { ...type, id: saved.id });
      await call('POST', '/leave-types', hr, type, 409);
      const path = '/leave-types/' + saved.id;
      await call('PATCH', path, hr, {}, 400);
      await call('PATCH', path, hr, { id: 999 }, 400);
      await call('PATCH', path, hr, { default_days: -1 }, 400);
      const updated = await call('PATCH', path, hr, { name: 'Training' });
      assert.deepEqual(updated, { ...saved, name: 'Training' });
      assert.equal((await call('GET', '/leave-types', employee)).length, 3);
      await call('DELETE', '/leave-types/' + saved.id, hr);
      await call('DELETE', '/leave-types/' + saved.id, hr, undefined, 404);
    });
    await t.test('working days, privacy, pending and edit', async () => {
      await grant(2);
      await grant(2);
      await db.query("INSERT INTO holidays VALUES ($1,'closed'),($2,'weekend')", [
        date(monday + 4),
        date(monday + 5),
      ]);
      await call('POST', requests, employee, data(4, 3), 400);
      await call(
        'POST',
        requests,
        employee,
        { ...data(0), start_date: '2020-01-01' },
        400,
      );
      await call('POST', requests, employee, { ...data(1), end_date: date(monday) }, 400);
      const r = await call('POST', requests, employee, data(3, 5), 201);
      assert.equal(r.days, 2);
      assert.equal(r.start_date, data(3, 5).start_date);
      assert.equal(r.end_date, data(3, 5).end_date);
      const queue = await call('GET', '/approvals/pending', manager);
      assert.equal(queue[0].start_date, r.start_date);
      assert.equal(queue[0].full_name, 'Employee');
      assert.equal(queue[0].department, 'engineering');
      assert.equal(queue[0].leave_type, 'Annual');
      const p = requests + '/' + r.id;
      assert.equal((await annual()).remaining, 0);
      await grant(1, year, 409);
      await call('PATCH', p, employee, { reason: 'change' });
      await call('GET', p, other, undefined, 404);
      await call('GET', p, manager);
      await call('GET', p, hr);
      await call('PATCH', p, other, { reason: 'change' }, 403);
      await call('POST', p + '/approve', other, undefined, 403);
      assert.equal((await call('GET', '/approvals/pending', manager)).length, 1);
      assert.equal((await call('GET', '/approvals/pending', other)).length, 0);
      assert.equal(
        (
          await call(
            'GET',
            requests + '/me?status=pending&limit=1&year=' + year,
            employee,
          )
        )[0].id,
        r.id,
      );
      await call('GET', requests, hr);
      await call('GET', requests, employee, undefined, 403);
      assert.equal(
        (await call('POST', requests, employee, data(3, 1, 2), 409)).error.code,
        'LEAVE_OVERLAP',
      );
      await call('POST', p + '/reject', manager, { reason: '  ' }, 400);
      await call('POST', p + '/reject', manager, { reason: 'busy' });
      assert.equal((await annual()).remaining, 2);
      await call('POST', p + '/approve', manager, undefined, 409);
      const unpaid = await call('POST', requests, employee, data(3, 1, 2));
      await call('POST', requests + '/' + unpaid.id + '/approve', manager);
      await call('POST', requests + '/' + unpaid.id + '/cancel', employee);
      const own = await call('POST', requests, manager, data(0, 1, 2));
      await call('POST', requests + '/' + own.id + '/approve', manager, undefined, 403);
      await call('POST', requests + '/' + own.id + '/cancel', manager);
    });
    await t.test('concurrent reservation, approval, reports and refund', async () => {
      const race = async (path: string, token: string, bodies: unknown[]) => {
        const results = await Promise.all(
          bodies.map(async (body) => {
            const res = await fetch(url + path, {
              method: 'POST',
              headers: {
                Authorization: 'Bearer ' + token,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(body),
            });
            return { ok: res.ok, status: res.status, data: await res.json() };
          }),
        );
        assert.equal(results.filter((r) => r.ok).length, 1);
        const failed = results.find((r) => !r.ok)!;
        assert.equal(failed.status, 409);
        return { saved: results.find((r) => r.ok)!.data, code: failed.data.error.code };
      };
      const { saved, code } = await race(requests, employee, [data(7, 2), data(14, 2)]);
      assert.equal(code, 'INSUFFICIENT_BALANCE');
      const p = requests + '/' + saved.id;
      assert.equal(
        (await race(p + '/approve', manager, [{}, {}])).code,
        'INVALID_STATUS_TRANSITION',
      );
      assert.equal((await annual()).used, 2);
      await call('DELETE', '/leave-types/1', hr, undefined, 409);
      await call('PATCH', '/leave-types/1', hr, { is_paid: false }, 409);
      await call(
        'GET',
        '/reports/department-usage?year=' + year,
        employee,
        undefined,
        403,
      );
      const report = await call('GET', '/reports/department-usage?year=' + year, hr);
      assert.equal(report[0].total_days, 2);
      assert.equal(report[0].average_days, 0.4);
      assert.equal(report[1].total_days, 0);
      assert.equal((await call('GET', '/reports/high-usage?year=' + year, hr)).length, 1);
      await race(p + '/cancel', employee, [{}, {}]);
      assert.equal((await annual()).used, 0);
      assert.equal(
        (
          await db.query('SELECT * FROM leave_request_logs WHERE request_id=$1', [
            saved.id,
          ])
        ).rowCount,
        3,
      );
    });
    await t.test('two different pending requests with only one day left', async () => {
      await grant(2);
      const a = await call('POST', requests, employee, data(21));
      const b = await call('POST', requests, employee, data(28));
      // Simulate an old import with inconsistent pending data, only in this test schema.
      await db.query(
        'UPDATE leave_balances SET entitled_days=1 WHERE user_id=3 AND year=$1',
        [year],
      );
      const decide = async (id: number) =>
        fetch(url + requests + '/' + id + '/approve', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + manager },
        });
      const pair = await Promise.all([decide(a.id), decide(b.id)]);
      assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await annual()).used, 1);
      await call('POST', requests + '/' + a.id + '/cancel', employee);
      await call('POST', requests + '/' + b.id + '/cancel', employee);
      assert.equal((await annual()).used, 0);
    });
    await t.test(
      'approval racing cancellation, stable page 2 and start date boundary',
      async () => {
        const r = await call('POST', requests, employee, data(35));
        const p = requests + '/' + r.id;
        const action = (path: string, token: string) =>
          fetch(url + p + path, {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + token },
          });
        const [approve, cancel] = await Promise.all([
          action('/approve', manager),
          action('/cancel', employee),
        ]);
        assert.ok([200, 409].includes(approve.status));
        assert.equal(cancel.status, 200);
        assert.equal((await annual()).used, 0);
        const cancelled = requests + '/me?status=cancelled&year=' + year;
        const rows = await call('GET', cancelled, employee);
        const page = await call('GET', cancelled + '&page=2&limit=1', employee);
        assert.equal(rows[1].id, page[0].id);
        const start = await db.query(
          "INSERT INTO leave_requests(user_id,leave_type_id,start_date,end_date,days,reason,status) VALUES(3,2,$1,$1,1,'boundary','approved') RETURNING id",
          [today()],
        );
        await call(
          'POST',
          requests + '/' + start.rows[0].id + '/cancel',
          employee,
          undefined,
          409,
        );
      },
    );
    await t.test(
      'SQL examples: zero counts, 80 percent, shared calendar and view',
      async () => {
        await db.query(
          "INSERT INTO leave_types(code,name,default_days,is_paid) VALUES ('ZERO','Zero',0,false)",
        );
        const types = await db.query(sql('07_types_usage'));
        assert.equal(types.rows.find((r) => r.code === 'ZERO').requests, '0');
        assert.ok(
          (await db.query(sql('06_no_leave_this_year'))).rows.some(
            (u) => u.full_name === 'New',
          ),
        );
        await db.query(
          'UPDATE leave_balances SET entitled_days=5,used_days=4 WHERE user_id=3 AND year=$1',
          [year],
        );
        assert.equal((await db.query(sql('08_high_usage'), [year])).rowCount, 0);
        await db.query(
          'UPDATE leave_balances SET used_days=0 WHERE user_id=3 AND year=$1',
          [year],
        );
        await db.query(
          "INSERT INTO holidays VALUES ('2027-01-01','New Year') ON CONFLICT DO NOTHING",
        );
        const parts = await db.query(sql('13_working_days'), [
          '2026-12-24',
          '2027-01-02',
        ]);
        assert.equal(
          parts.rows.reduce((sum, r) => sum + r.days, 0),
          6,
        );
        const before = await db.query(
          'SELECT * FROM v_department_leave_usage ORDER BY year,department_id',
        );
        await db.query(sql('11_department_usage_view'));
        assert.deepEqual(
          (
            await db.query(
              'SELECT * FROM v_department_leave_usage ORDER BY year,department_id',
            )
          ).rows,
          before.rows,
        );
      },
    );
    await t.test('cross-year request and rollback when log insert fails', async () => {
      await grant(20);
      await grant(20, year + 1);
      const r = await call('POST', requests, employee, {
        ...data(0),
        start_date: year + '-12-27',
        end_date: year + 1 + '-01-06',
      });
      const p = requests + '/' + r.id;
      const a = (await annual()).pending,
        b = (await annual(year + 1)).pending;
      assert.ok(a > 0 && b > 0 && a + b === r.days);
      await db.query(
        "ALTER TABLE leave_request_logs ADD CONSTRAINT test_failure CHECK(action<>'approve') NOT VALID",
      );
      await call('POST', p + '/approve', manager, undefined, 400);
      await db.query('ALTER TABLE leave_request_logs DROP CONSTRAINT test_failure');
      assert.equal((await annual()).used, 0);
      assert.equal((await call('GET', p, employee)).status, 'pending');
      await call('POST', p + '/approve', manager);
      assert.equal((await annual()).used, a);
      assert.equal((await annual(year + 1)).used, b);
      await call('POST', p + '/cancel', employee);
      assert.equal((await annual(year + 1)).used, 0);
    });
  } finally {
    await app.close();
  }
});
