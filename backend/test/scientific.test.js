'use strict';

const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { createPool } = require('../database');
const { createServer } = require('../server');
const { evaluateExpression } = require('../scientific');

test('scientific evaluator supports agreed operations, constants, precedence, and grouping', () => {
  const cases = [
    ['sin(30)', 'DEG', 0.5], ['cos(60)', 'DEG', 0.5], ['tan(45)', 'DEG', 1],
    ['asin(0.5)', 'DEG', 30], ['acos(0.5)', 'DEG', 60], ['atan(1)', 'DEG', 45],
    ['sqrt(9)', 'DEG', 3], ['abs(-4)', 'DEG', 4], ['ln(e)', 'DEG', 1],
    ['log10(100)', 'DEG', 2], ['exp(0)', 'DEG', 1],
    ['2*pi', 'DEG', 2 * Math.PI], ['π', 'RAD', Math.PI],
    ['1e-3', 'DEG', 0.001], ['2+3*4', 'DEG', 14], ['(2+3)*4', 'DEG', 20],
    ['2^3^2', 'DEG', 512], ['-2^2', 'DEG', -4], ['2*(3+4)', 'DEG', 14],
    ['sin(pi/6)', 'RAD', 0.5], ['asin(0.5)', 'RAD', Math.PI / 6],
  ];
  for (const [expression, mode, expected] of cases) {
    assert.ok(Math.abs(evaluateExpression(expression, mode) - expected) < 1e-10, expression);
  }
});

test('scientific evaluator reports syntax, multiplication, operation, and numeric errors', () => {
  const cases = [
    ['2pi', /Add \* for multiplication/], ['2(3+4)', /Add \* for multiplication/],
    ['2+', /Invalid expression syntax/], ['mystery(2)', /Unsupported function/],
    ['sqrt(-1)', /Real-number domain error/], ['ln(0)', /Real-number domain error/],
    ['log10(-1)', /Real-number domain error/], ['asin(2)', /Real-number domain error/],
    ['tan(90)', /Real-number domain error/], ['1/0', /Cannot divide by zero/],
    ['exp(1000)', /not finite/],
  ];
  for (const [expression, message] of cases) {
    assert.throws(() => evaluateExpression(expression), message, expression);
  }
});

const pool = createPool();
const server = createServer(pool);
let address;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  await pool.end();
});

async function postCalculation(payload) {
  return fetch(`${address}/api/calculate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

test('scientific API persists finite successes with expression and mode and returns history', async () => {
  const marker = Date.now() + Math.random();
  const expression = `sin(30)+${marker}`;
  let id;
  let radId;
  try {
    const response = await postCalculation({ expression, angleMode: 'DEG' });
    assert.equal(response.status, 200);
    const { result } = await response.json();
    assert.ok(Math.abs(result - (marker + 0.5)) < 1e-8);

    const stored = await pool.query(
      'SELECT id, expression, result, angle_mode FROM calculation_history WHERE expression = $1 ORDER BY id DESC LIMIT 1',
      [expression],
    );
    assert.equal(stored.rows.length, 1);
    id = stored.rows[0].id;
    assert.equal(stored.rows[0].expression, expression);
    assert.equal(Number(stored.rows[0].result), result);
    assert.equal(stored.rows[0].angle_mode, 'DEG');

    const historyResponse = await fetch(`${address}/api/history`);
    assert.equal(historyResponse.status, 200);
    const { history } = await historyResponse.json();
    assert.ok(history.some((row) => row.id === id && row.expression === expression
      && Number(row.result) === result && row.angle_mode === 'DEG'));

    const radExpression = `sin(pi/6)+${marker}`;
    const radResponse = await postCalculation({ expression: radExpression, angleMode: 'RAD' });
    assert.equal(radResponse.status, 200);
    const radResult = (await radResponse.json()).result;
    assert.ok(Math.abs(radResult - (marker + 0.5)) < 1e-8);
    const radStored = await pool.query(
      'SELECT id, expression, result, angle_mode FROM calculation_history WHERE expression = $1 ORDER BY id DESC LIMIT 1',
      [radExpression],
    );
    assert.equal(radStored.rows.length, 1);
    radId = radStored.rows[0].id;
    assert.equal(radStored.rows[0].expression, radExpression);
    assert.equal(Number(radStored.rows[0].result), radResult);
    assert.equal(radStored.rows[0].angle_mode, 'RAD');

    const radHistoryResponse = await fetch(`${address}/api/history`);
    assert.equal(radHistoryResponse.status, 200);
    const { history: radHistory } = await radHistoryResponse.json();
    assert.ok(radHistory.some((row) => row.id === radId && row.expression === radExpression
      && Number(row.result) === radResult && row.angle_mode === 'RAD'));
  } finally {
    if (id !== undefined) await pool.query('DELETE FROM calculation_history WHERE id = $1', [id]);
    if (radId !== undefined) await pool.query('DELETE FROM calculation_history WHERE id = $1', [radId]);
  }
});

test('rejected scientific API requests return specific errors and do not create history', async () => {
  const marker = Date.now() + 1000000;
  const cases = [
    [`2pi+${marker}`, /Add \*/], [`unknown${marker}(2)`, /Unsupported function/],
    ['2+', /Invalid expression syntax/],
    [`1/(${marker}-${marker})`, /Cannot divide by zero/], [`sqrt(-${marker})`, /Real-number domain error/],
    [`ln(0*${marker})`, /Real-number domain error/], [`asin(2+${marker})`, /Real-number domain error/],
    [`tan(90+${marker}*0)`, /Real-number domain error/], [`exp(1000+${marker}*0)`, /not finite/],
  ];
  for (const [expression, message] of cases) {
    const response = await postCalculation({ expression });
    assert.equal(response.status, 400, expression);
    const payload = await response.json();
    assert.match(payload.error, message, expression);
    assert.equal('result' in payload, false, `${expression} must not return a result`);
  }
  const { rows } = await pool.query(
    'SELECT expression FROM calculation_history WHERE expression = ANY($1::text[])',
    [cases.map(([expression]) => expression)],
  );
  assert.deepEqual(rows, []);
});

