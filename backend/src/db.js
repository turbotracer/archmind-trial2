import pg from 'pg';

const { Pool } = pg;
export function createPool(env = process.env) {
  if (env.DATABASE_URL) return new Pool({ connectionString: env.DATABASE_URL });
  return new Pool({
    host: env.PGHOST ?? 'localhost',
    port: Number(env.PGPORT ?? 5432),
    database: env.PGDATABASE ?? 'calculator',
    user: env.PGUSER ?? 'calculator',
    password: env.PGPASSWORD ?? 'calculator'
  });
}
