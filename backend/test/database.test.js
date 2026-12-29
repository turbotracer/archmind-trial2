'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { createPool, databaseConfig } = require('../database');
const { createServer } = require('../server');

test('documented backend start command launches its service entrypoint', () => {
  const packageJson = JSON.parse(readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  const readme = readFileSync(path.join(__dirname, '../../README.md'), 'utf8');

  assert.equal(packageJson.scripts.start, 'node index.js');
  assert.match(readme, /Backend: `npm --prefix backend start`/);

  const entrypoint = readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  assert.match(entrypoint, /require\(['"]\.\/server['"]\)/);
  assert.match(entrypoint, /server\.listen\(/);
});

test('database configuration requires a PostgreSQL URL', () => {
  assert.throws(() => databaseConfig({}), /DATABASE_URL is required/);
  assert.throws(() => databaseConfig({ DATABASE_URL: 'https://example.test/db' }), /postgres/);
  assert.equal(databaseConfig({ DATABASE_URL: 'postgres://user:pass@localhost/db' }).connectionString,
    'postgres://user:pass@localhost/db');
});

const pool = createPool();
const server = createServer(pool);
let address;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await pool.end();
});

test('health route checks the configured PostgreSQL service', async () => {
  const response = await fetch(`${address}/healthz`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', database: 'connected' });
});

test('calculation history schema accepts and cleans up an isolated row', async () => {
  const marker = `qa-${Date.now()}-${Math.random()}`;
  const inserted = await pool.query(
    'INSERT INTO calculation_history (expression, result) VALUES ($1, $2) RETURNING id',
    [marker, 'verified'],
  );
  try {
    const found = await pool.query('SELECT expression, result FROM calculation_history WHERE id = $1',
      [inserted.rows[0].id]);
    assert.deepEqual(found.rows[0], { expression: marker, result: 'verified' });
  } finally {
    await pool.query('DELETE FROM calculation_history WHERE id = $1', [inserted.rows[0].id]);
  }
});
