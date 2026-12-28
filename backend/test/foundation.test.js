import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createPool } from '../src/db.js';
import { app } from '../src/server.js';

test('backend manifest provides a runnable Node.js service and migration command', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.type, 'module');
  assert.equal(manifest.scripts.start, 'node src/server.js');
  assert.equal(manifest.scripts.migrate, 'node src/migrate.js');
  assert.ok(manifest.dependencies.express);
  assert.ok(manifest.dependencies.pg);
});

test('database pool accepts a PostgreSQL connection URL', () => {
  const pool = createPool({ DATABASE_URL: 'postgres://tester:secret@db:5432/calculator' });
  assert.equal(pool.options.connectionString, 'postgres://tester:secret@db:5432/calculator');
  void pool.end();
});

test('initial migration creates user-scoped calculation history', async () => {
  const sql = await readFile(new URL('../db/migrations/001_calculation_history.sql', import.meta.url), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS calculation_history/i);
  assert.match(sql, /user_id TEXT NOT NULL/i);
  assert.match(sql, /expression TEXT NOT NULL/i);
  assert.match(sql, /result TEXT NOT NULL/i);
  assert.match(sql, /created_at TIMESTAMPTZ NOT NULL/i);
});

test('calculation endpoint evaluates the four basic operations', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/calculate`;
  for (const [operation, expected] of [['add', 7], ['subtract', 3], ['multiply', 10], ['divide', 2.5]]) {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operand1: 5, operand2: 2, operation })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { result: expected });
  }
});

test('calculation endpoint rejects invalid operands, operations, and division by zero', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/calculate`;
  for (const body of [
    { operand1: '5', operand2: 2, operation: 'add' },
    { operand1: 5, operand2: 2, operation: 'power' },
    { operand1: 5, operand2: 0, operation: 'divide' }
  ]) {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, 'string');
  }
});
