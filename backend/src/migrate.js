import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createPool } from './db.js';

const pool = createPool();
try {
  const migration = await readFile(new URL('../db/migrations/001_calculation_history.sql', import.meta.url), 'utf8');
  await pool.query(migration);
} finally {
  await pool.end();
}
