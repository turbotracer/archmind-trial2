'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { createPool, databaseConfig } = require('../database');
const { createServer } = require('../server');

test('backend package start command launches its service entrypoint', () => {
  const packageJson = JSON.parse(readFileSync(path.join(__dirname, '../package.json'), 'utf8'));

  assert.equal(packageJson.scripts.start, 'node index.js');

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

test('calculation API returns results for each basic arithmetic operation', async () => {
  const base = Date.now() * 1000;
  const cases = [
    { left: base + 8, operator: '+', right: 3, result: base + 11 },
    { left: base + 8, operator: '-', right: 3, result: base + 5 },
    { left: base + 8, operator: '*', right: 3, result: (base + 8) * 3 },
    { left: base + 8, operator: '/', right: 2, result: (base + 8) / 2 },
  ];
  try {
    for (const { left, operator, right, result } of cases) {
      const response = await fetch(`${address}/api/calculate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ left, operator, right }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { result });
    }
  } finally {
    await pool.query(
      'DELETE FROM calculation_history WHERE expression = ANY($1::text[])',
      [cases.map(({ left, operator, right }) => `${left} ${operator} ${right}`)],
    );
  }
});

test('calculation API persists successful calculations and history retrieval returns the stored record', async () => {
  const left = Date.now() * 1000 + 29;
  const expression = `${left} + 13`;
  let insertedId;
  try {
    const calculationResponse = await fetch(`${address}/api/calculate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ left, operator: '+', right: 13 }),
    });
    assert.equal(calculationResponse.status, 200);
    assert.deepEqual(await calculationResponse.json(), { result: left + 13 });

    const stored = await pool.query(
      'SELECT id, expression, result FROM calculation_history WHERE expression = $1 ORDER BY id DESC LIMIT 1',
      [expression],
    );
    assert.equal(stored.rows.length, 1);
    insertedId = stored.rows[0].id;
    assert.equal(stored.rows[0].result, String(left + 13));

    const historyResponse = await fetch(`${address}/api/history`);
    assert.equal(historyResponse.status, 200);
    const { history } = await historyResponse.json();
    assert.ok(history.some((row) => row.id === insertedId && row.expression === expression
      && row.result === String(left + 13)));
  } finally {
    if (insertedId !== undefined) {
      await pool.query('DELETE FROM calculation_history WHERE id = $1', [insertedId]);
    }
  }
});

test('calculation API rejects invalid operands, operators, and division by zero', async () => {
  for (const input of [
    { left: '8', operator: '+', right: 3 },
    { left: 8, operator: '%', right: 3 },
    { left: 8, operator: '/', right: 0 },
  ]) {
    const response = await fetch(`${address}/api/calculate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    });
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error);
  }
});
