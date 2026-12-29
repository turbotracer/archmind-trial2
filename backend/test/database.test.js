const { after, test } = require('node:test');
const assert = require('node:assert/strict');
const { createPool } = require('../src/db');

const pool = createPool();
after(() => pool.end());

test('configured PostgreSQL service accepts a query', async () => {
  const result = await pool.query('SELECT 1 AS connected');
  assert.equal(result.rows[0].connected, 1);
});
