const express = require('express');

function createApp(pool) {
  const app = express();
  app.use(express.json());

  app.get('/api/health', async (_request, response) => {
    try {
      await pool.query('SELECT 1');
      response.status(200).json({ status: 'ok', database: 'connected' });
    } catch (_error) {
      response.status(503).json({ status: 'unavailable', database: 'disconnected' });
    }
  });

  return app;
}

module.exports = { createApp };
