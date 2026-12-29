function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT || 3000),
    database: {
      host: env.PGHOST || 'localhost',
      port: Number(env.PGPORT || 5432),
      user: env.PGUSER || 'postgres',
      password: env.PGPASSWORD || undefined,
      database: env.PGDATABASE || 'calculator',
      connectionTimeoutMillis: 3000
    }
  };
}

module.exports = { loadConfig };
