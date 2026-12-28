import express from 'express';
import { createPool } from './db.js';

const app = express();
app.use(express.json());
const pool = createPool();
app.get('/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok' }); }
  catch { res.status(503).json({ status: 'unavailable' }); }
});
const port = Number(process.env.PORT ?? 3000);
if (process.env.NODE_ENV !== 'test') app.listen(port, () => console.log(`Calculator API listening on ${port}`));
export { app, pool };
