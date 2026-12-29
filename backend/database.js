'use strict';

const { Pool } = require('pg');

function databaseConfig(env = process.env) {
  const connectionString = env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL');
  }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL must use postgres:// or postgresql://');
  }
  return { connectionString };
}

function createPool(env = process.env) {
  return new Pool(databaseConfig(env));
}

module.exports = { createPool, databaseConfig };
