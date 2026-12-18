import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { connect } from './database';
import { sql } from '../src/db/sql';

test('SQL 12: session B waits for A, then sees 12 days used', async () => {
  const a = await connect();
  const b = await connect();
  const schema = 'lab_' + randomUUID().replaceAll('-', '');
  const blocks = sql('12_concurrent_approve').split(/^-- \d\. .*$/m);
  try {
    await a.query('CREATE SCHEMA ' + schema);
    for (const db of [a, b]) {
      await db.query('SET search_path TO ' + schema);
      await db.query("SET lock_timeout='5s'");
    }
    await a.query(blocks[1]);
    await a.query(blocks[2]);
    const pid = (await b.query('SELECT pg_backend_pid() pid')).rows[0].pid;
    const waiting = b.query(blocks[3]);
    try {
      let blocked = false;
      for (let i = 0; i < 50 && !blocked; i++) {
        const result = await a.query(
          'SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS blocked',
          [pid],
        );
        blocked = result.rows[0].blocked;
        if (!blocked) await new Promise((r) => setTimeout(r, 20));
      }
      assert.ok(blocked);
    } finally {
      await a.query(blocks[4]);
      await waiting;
    }
    assert.equal((await b.query('SELECT used FROM lab12_balance')).rows[0].used, 12);
    await b.query(blocks[5]);
    const result = await b.query('SELECT status FROM lab12_requests ORDER BY id');
    assert.deepEqual(result.rows, [{ status: 'approved' }, { status: 'pending' }]);
  } finally {
    await b.end();
    await a.query('ROLLBACK');
    await a.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    await a.end();
  }
});
