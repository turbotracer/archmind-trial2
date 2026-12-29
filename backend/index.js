'use strict';

const { createPool } = require('./database');
const { createServer } = require('./server');

const pool = createPool();
const server = createServer(pool);
const port = Number(process.env.PORT || 3000);

server.listen(port, '0.0.0.0', () => {
  console.log(`Backend listening on ${port}`);
});

function shutdown() {
  server.close(() => pool.end().finally(() => process.exit(0)));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
