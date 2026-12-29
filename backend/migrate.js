'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createPool } = require('./database');

async function migrate() {
  const pool = createPool();
  try {
    const sql = await fs.readFile(path.join(__dirname, 'sql/001-calculation-history.sql'), 'utf8');
    await pool.query(sql);
    console.log('Calculation history schema is ready');
  } finally {
    await pool.end();
  }
}

migrate().catch((error) => {
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
});
