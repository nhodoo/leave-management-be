import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { connect } from './database';
import { AppModule } from '../src/app.module';
import { parseEnv } from '../src/config/env';
import { PrismaService } from '../src/db/prisma.service';

test('invalid configuration stops Nest initialization', async () => {
  const password = process.env.DB_PASSWORD;
  try {
    delete process.env.DB_PASSWORD;
    await assert.rejects(
      Test.createTestingModule({ imports: [AppModule] }).compile(),
      /DB_PASSWORD/,
    );
  } finally {
    if (password !== undefined) process.env.DB_PASSWORD = password;
  }
});

test('ports must be valid TCP port numbers', () => {
  for (const value of ['0', '65536', '3.5', 'abc']) {
    assert.throws(() => parseEnv({ ...process.env, DB_PORT: value }), /DB_PORT/);
  }
});

test('Nest connects to PostgreSQL and closes its pool on shutdown', async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  const prisma = app.get(PrismaService);
  let pid: number;
  try {
    await app.init();
    const [result] = await prisma.$queryRaw<
      { value: number; pid: number }[]
    >`SELECT 1 AS value, pg_backend_pid() AS pid`;
    assert.equal(result.value, 1);
    pid = result.pid;
  } finally {
    await app.close();
  }
  const observer = await connect();
  try {
    const result = await observer.query('SELECT 1 FROM pg_stat_activity WHERE pid=$1', [
      pid,
    ]);
    assert.equal(result.rowCount, 0);
  } finally {
    await observer.end();
  }
});
