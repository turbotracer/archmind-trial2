const { createApp } = require('./app');
const { loadConfig } = require('./config');
const { createPool } = require('./db');

const config = loadConfig();
const pool = createPool(config);
const server = createApp(pool).listen(config.port, '0.0.0.0', () => {
  console.log(`Backend listening on port ${config.port}`);
});

async function shutdown() {
  server.close();
  await pool.end();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
