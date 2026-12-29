'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { createServer } = require('../server');

test('documented frontend start command launches its service entrypoint', () => {
  const packageJson = JSON.parse(readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  const readme = readFileSync(path.join(__dirname, '../../README.md'), 'utf8');

  assert.equal(packageJson.scripts.start, 'node server.js');
  assert.match(readme, /Frontend: `npm --prefix frontend start`/);

  const entrypoint = readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.match(entrypoint, /createServer\(\)\.listen\(/);
});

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
  assert.match(html, /<script type="module" src="\/src\/app\.js"><\/script>/);
  const app = await (await fetch(`${baseUrl}/src/app.js`)).text();
  assert.match(app, /import React from 'react'/);
  assert.match(app, /import \{ createRoot \} from 'react-dom\/client'/);
  assert.match(app, /Calculation history/);
  assert.match(app, /Basic arithmetic options/);
  assert.match(app, /Scratch pad/);
});

test('provides a frontend health response and rejects unknown paths', async () => {
  assert.equal((await fetch(`${baseUrl}/healthz`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/missing`)).status, 404);
});
