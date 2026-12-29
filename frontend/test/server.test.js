'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { createServer } = require('../server');

test('frontend package start command launches its service entrypoint', () => {
  const packageJson = JSON.parse(readFileSync(path.join(__dirname, '../package.json'), 'utf8'));

  assert.equal(packageJson.scripts.start, 'node server.js');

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

test('serves the React entry point', async () => {
  const response = await fetch(baseUrl);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /react@18\.3\.1/);
  assert.match(html, /<script type="module" src="\/src\/app\.js"><\/script>/);
  const appResponse = await fetch(`${baseUrl}/src/app.js`);
  const app = await appResponse.text();
  assert.equal(appResponse.status, 200);
  assert.match(app, /import React from 'react'/);
  assert.match(app, /import \{ createRoot \} from 'react-dom\/client'/);
});

test('renders three ordered vertical panels with their assigned roles', async () => {
  const appResponse = await fetch(`${baseUrl}/src/app.js`);
  const app = await appResponse.text();
  const panels = [
    "className: 'panel history'",
    "className: 'panel calculator'",
    "className: 'panel scratch'",
  ];
  const positions = panels.map((panel) => app.indexOf(panel));

  assert.ok(positions.every((position) => position >= 0), 'all three panel roles are present');
  assert.ok(positions[0] < positions[1] && positions[1] < positions[2], 'panels are ordered left to right');
  assert.match(app, /'aria-label': 'Calculation history'/);
  assert.match(app, /'aria-label': 'Basic arithmetic options'/);
  assert.match(app, /\.map\(\(label\) =>\s*h\('button'/);
  assert.match(app, /'aria-label': 'Scratch pad'/);

  const stylesResponse = await fetch(`${baseUrl}/src/styles.css`);
  const styles = await stylesResponse.text();
  assert.equal(stylesResponse.status, 200);
  const workspaceRule = styles.match(/\.workspace\s*\{([^}]*)\}/);
  assert.ok(workspaceRule, 'workspace layout rule is present');
  const gridColumns = workspaceRule[1].match(/grid-template-columns:\s*([^;]+);/);
  assert.ok(gridColumns, 'workspace defines grid columns');
  assert.equal((gridColumns[1].match(/minmax\(/g) || []).length, 3, 'desktop layout defines three columns');
});

test('keeps the scratch pad reserved without canvas or handwriting interaction', async () => {
  const appResponse = await fetch(`${baseUrl}/src/app.js`);
  const app = await appResponse.text();
  const scratchStart = app.indexOf("className: 'panel scratch'");
  assert.ok(scratchStart >= 0, 'scratch-pad panel is present');
  const scratchPanel = app.slice(scratchStart);

  assert.match(scratchPanel, /Canvas input is not enabled yet\./);
  assert.doesNotMatch(scratchPanel, /h\(\s*['"]canvas['"]|<canvas\b/i);
  assert.doesNotMatch(scratchPanel, /\b(?:on(?:Pointer|Mouse|Touch)\w*|getContext|toDataURL|handwriting|recognition|recognize)\b/i);
});

test('provides a frontend health response and rejects unknown paths', async () => {
  assert.equal((await fetch(`${baseUrl}/healthz`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/missing`)).status, 404);
});
