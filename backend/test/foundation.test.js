import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createPool } from '../src/db.js';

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
