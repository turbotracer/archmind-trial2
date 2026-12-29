'use strict';

const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { createServer } = require('../server');

const server = createServer();
let baseUrl;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

test('serves the React entry point with the three calculator panels', async () => {
  const response = await fetch(baseUrl);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /react@18\.3\.1/);
  const app = await (await fetch(`${baseUrl}/src/app.js`)).text();
  assert.match(app, /Calculation history/);
  assert.match(app, /Basic arithmetic options/);
  assert.match(app, /Scratch pad/);
});

test('provides a frontend health response and rejects unknown paths', async () => {
  assert.equal((await fetch(`${baseUrl}/healthz`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/missing`)).status, 404);
});
