'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { runInNewContext } = require('node:vm');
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

test('calculator controls submit operands and display the backend response', async () => {
  const source = readFileSync(path.join(__dirname, '../src/app.js'), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace('createRoot(document.getElementById(\'root\')).render(h(CalculatorShell));',
      'globalThis.CalculatorShell = CalculatorShell;');
  const state = [];
  let cursor = 0;
  let tree;
  let component;
  const requests = [];
  const render = () => {
    cursor = 0;
    tree = component();
  };
  const React = {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (next) => {
        state[index] = typeof next === 'function' ? next(state[index]) : next;
        render();
      }];
    },
  };
  const context = {
    React,
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ result: 11 }) };
    },
  };
  runInNewContext(source, context);
  component = context.CalculatorShell;
  render();

  const find = (node, predicate) => {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    for (const child of node.children || []) {
      const found = find(child, predicate);
      if (found) return found;
    }
    return null;
  };
  const click = (label) => {
    const button = find(tree, (node) => node.type === 'button' && node.props['aria-label'] === label);
    assert.ok(button, `button ${label} is present`);
    return button.props.onClick();
  };

  click('8');
  click('+');
  click('3');
  await click('=');

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/api/calculate');
  assert.deepEqual(JSON.parse(requests[0].options.body), { left: 8, operator: '+', right: 3 });
  const output = find(tree, (node) => node.type === 'output');
  assert.equal(output.children[0], '11');
});

test('frontend forwards calculator API requests to the configured backend', async () => {
  let receivedBody = '';
  const backend = http.createServer((request, response) => {
    request.setEncoding('utf8');
    request.on('data', (chunk) => { receivedBody += chunk; });
    request.on('end', () => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ result: 11 }));
    });
  });
  await new Promise((resolve) => backend.listen(0, '127.0.0.1', resolve));
  const previousBackendUrl = process.env.BACKEND_URL;
  process.env.BACKEND_URL = `http://127.0.0.1:${backend.address().port}`;
  try {
    const response = await fetch(`${baseUrl}/api/calculate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ left: 8, operator: '+', right: 3 }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { result: 11 });
    assert.deepEqual(JSON.parse(receivedBody), { left: 8, operator: '+', right: 3 });
  } finally {
    if (previousBackendUrl === undefined) delete process.env.BACKEND_URL;
    else process.env.BACKEND_URL = previousBackendUrl;
    await new Promise((resolve, reject) => backend.close((error) => error ? reject(error) : resolve()));
  }
});
