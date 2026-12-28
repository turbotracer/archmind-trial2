import express from 'express';
import { createPool } from './db.js';

const app = express();
app.use(express.json());
const pool = createPool();
app.post('/api/calculate', (req, res) => {
  const { operand1, operand2, operation } = req.body ?? {};
  const operations = {
    add: (a, b) => a + b,
    subtract: (a, b) => a - b,
    multiply: (a, b) => a * b,
    divide: (a, b) => a / b
  };
  if (typeof operand1 !== 'number' || !Number.isFinite(operand1) ||
      typeof operand2 !== 'number' || !Number.isFinite(operand2) ||
      !Object.hasOwn(operations, operation)) {
    return res.status(400).json({ error: 'Provide two finite numbers and a supported operation.' });
  }
  if (operation === 'divide' && operand2 === 0) {
    return res.status(400).json({ error: 'Cannot divide by zero.' });
  }
  res.json({ result: operations[operation](operand1, operand2) });
});
app.get('/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok' }); }
  catch { res.status(503).json({ status: 'unavailable' }); }
});
const port = Number(process.env.PORT ?? 3000);
if (process.env.NODE_ENV !== 'test') app.listen(port, () => console.log(`Calculator API listening on ${port}`));
export { app, pool };
