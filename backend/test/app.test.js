const { after, test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

let server;

after(() => new Promise((resolve, reject) => {
  if (!server) return resolve();
  server.close((error) => error ? reject(error) : resolve());
}));

test('health endpoint reports a successful database check', async () => {
  const app = createApp({ query: async () => ({ rows: [{ '?column?': 1 }] }) });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', database: 'connected' });
});

test('health endpoint reports a database failure as unavailable', async () => {
  const failedApp = createApp({ query: async () => { throw new Error('database unavailable'); } });
  const failedServer = failedApp.listen(0, '127.0.0.1');
  await new Promise((resolve) => failedServer.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${failedServer.address().port}/api/health`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: 'unavailable', database: 'disconnected' });
  await new Promise((resolve, reject) => failedServer.close((error) => error ? reject(error) : resolve()));
});
