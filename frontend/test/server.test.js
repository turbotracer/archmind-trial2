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
  const panelRule = styles.match(/\.panel\s*\{([^}]*)\}/);
  assert.ok(panelRule, 'all three panels share a panel styling rule');
  assert.match(panelRule[1], /padding:\s*24px;/, 'panels share consistent interior padding');
  assert.match(panelRule[1], /border-radius:\s*16px;/, 'panels share consistent corners');
  assert.match(workspaceRule[1], /gap:\s*20px;/, 'panels have consistent separation');
  assert.match(workspaceRule[1], /padding:\s*28px;/, 'workspace has outer spacing');
  assert.match(styles, /\.calculator\s*\{[^}]*gap:\s*18px;/, 'calculator controls have consistent spacing');
  assert.match(styles, /\.history-list\s*\{[^}]*gap:\s*12px;/, 'history entries have consistent spacing');
});

test('offers Day, Night, and System themes with visibly selected modes', async () => {
  const calculator = await mountCalculator(async () => ({ ok: true, json: async () => ({ history: [] }) }));
  const themeSelect = () => calculator.find(calculator.tree, (node) => node.type === 'select');
  const workspace = () => calculator.find(calculator.tree, (node) => node.type === 'main');

  assert.equal(themeSelect().props['aria-label'], 'Color theme');
  assert.deepEqual(themeSelect().children.map((option) => option.props.value), ['day', 'night', 'system']);
  assert.equal(themeSelect().props.value, 'system');
  assert.equal(workspace().props['data-theme'], 'day');
  themeSelect().props.onChange({ target: { value: 'day' } });
  assert.equal(workspace().props['data-theme'], 'day');
  themeSelect().props.onChange({ target: { value: 'night' } });
  assert.equal(themeSelect().props.value, 'night');
  assert.equal(workspace().props['data-theme'], 'night');
  themeSelect().props.onChange({ target: { value: 'system' } });
  assert.equal(workspace().props['data-theme'], 'day');

  const styles = await (await fetch(`${baseUrl}/src/styles.css`)).text();
  assert.match(styles, /\.workspace\[data-theme="night"\]/);
  assert.match(styles, /@media \(max-width: 900px\)/);
  assert.match(styles, /@media \(max-width: 640px\)/);
});

test('System theme follows operating-system preference changes', async () => {
  const calculator = await mountCalculator(async () => ({ ok: true, json: async () => ({ history: [] }) }));
  const themeSelect = () => calculator.find(calculator.tree, (node) => node.type === 'select');
  const workspace = () => calculator.find(calculator.tree, (node) => node.type === 'main');

  assert.equal(workspace().props['data-theme'], 'day');
  calculator.setSystemDark(true);
  assert.equal(workspace().props['data-theme'], 'night');
  themeSelect().props.onChange({ target: { value: 'day' } });
  calculator.setSystemDark(false);
  assert.equal(workspace().props['data-theme'], 'day', 'explicit Day is not overridden by system changes');
  themeSelect().props.onChange({ target: { value: 'system' } });
  calculator.setSystemDark(true);
  assert.equal(workspace().props['data-theme'], 'night');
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

async function mountCalculator(fetchImpl, systemDark = false) {
  const source = readFileSync(path.join(__dirname, '../src/app.js'), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace('createRoot(document.getElementById(\'root\')).render(h(CalculatorShell));',
      'globalThis.CalculatorShell = CalculatorShell;');
  const state = [];
  const effects = [];
  let cursor = 0;
  let tree;
  let component;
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
    useRef(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
    useEffect(effect) {
      effects.push(effect);
    },
  };
  const listeners = new Set();
  const media = {
    matches: Boolean(systemDark),
    addEventListener: (eventName, listener) => listeners.add(listener),
    removeEventListener: (eventName, listener) => listeners.delete(listener),
  };
  const context = { React, fetch: fetchImpl, window: { matchMedia: () => media } };
  runInNewContext(source, context);
  component = context.CalculatorShell;
  render();
  effects.forEach((effect) => effect());
  await new Promise((resolve) => setImmediate(resolve));
  const setSystemDark = (dark) => {
    media.matches = dark;
    for (const listener of listeners) listener({ matches: dark });
  };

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
  return { click, find, setSystemDark, get tree() { return tree; } };
}

function renderedText(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (!node || typeof node !== 'object') return '';
  return (node.children || []).map(renderedText).join(' ');
}

test('provides a frontend health response and rejects unknown paths', async () => {
  assert.equal((await fetch(`${baseUrl}/healthz`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/missing`)).status, 404);
});

test('calculator controls submit operands and display the backend response', async () => {
  const requests = [];
  const storedHistory = [{ id: '41', expression: '8 + 3', result: '11' }];
  const calculator = await mountCalculator(async (url, options) => {
    requests.push({ url, options });
    return {
      ok: true,
      json: async () => (url === '/api/history'
        ? { history: requests.some((request) => request.url === '/api/calculate') ? storedHistory : [] }
        : { result: 11 }),
    };
  });

  calculator.click('8');
  calculator.click('+');
  calculator.click('4');
  calculator.click('Backspace');
  calculator.click('3');
  await calculator.click('=');

  const calculationRequest = requests.find((request) => request.url === '/api/calculate');
  assert.ok(calculationRequest);
  assert.equal(calculationRequest.options.method, 'POST');
  assert.deepEqual(JSON.parse(calculationRequest.options.body), { left: 8, operator: '+', right: 3 });
  assert.ok(requests.some((request) => request.url === '/api/history'), 'history is fetched when the calculator mounts');
  const output = calculator.find(calculator.tree, (node) => node.type === 'output');
  assert.equal(output.children[0], '11');
  const historyList = calculator.find(calculator.tree, (node) => node.type === 'ol');
  assert.ok(historyList, 'the stored calculation is shown in history');
  assert.match(renderedText(historyList), /8 \+ 3/);
  assert.match(renderedText(historyList), /11/);
});

test('scientific controls display a successful result and clear it after a rejected calculation', async () => {
  const requests = [];
  const calculator = await mountCalculator(async (url, options) => {
    requests.push({ url, options });
    if (url === '/api/history') return { ok: true, json: async () => ({ history: [] }) };
    const { expression } = JSON.parse(options.body);
    if (expression === 'sqrt(-1)') {
      return { ok: false, json: async () => ({ error: 'Real-number domain error' }) };
    }
    return { ok: true, json: async () => ({ result: 0.5 }) };
  });
  const expressionInput = () => calculator.find(calculator.tree, (node) =>
    node.type === 'input' && node.props['aria-label'] === 'Scientific expression');
  const angleMode = () => calculator.find(calculator.tree, (node) =>
    node.type === 'select' && node.props['aria-label'] === 'Scientific angle mode');

  assert.ok(expressionInput(), 'an editable scientific expression field is available');
  calculator.click('Insert sin');
  assert.equal(expressionInput().props.value, 'sin(');
  expressionInput().props.onChange({ target: { value: 'sin(pi/6)' } });
  angleMode().props.onChange({ target: { value: 'RAD' } });
  assert.equal(angleMode().props.value, 'RAD');
  await calculator.click('Calculate scientific');

  const request = requests.find((entry) => entry.url === '/api/calculate');
  assert.equal(request.options.method, 'POST');
  assert.deepEqual(JSON.parse(request.options.body), { expression: 'sin(pi/6)', angleMode: 'RAD' });
  const result = () => calculator.find(calculator.tree, (node) => node.props['aria-label'] === 'Scientific result');
  assert.equal(result().children[0], '0.5', 'a successful scientific calculation displays its result');

  expressionInput().props.onChange({ target: { value: 'sqrt(-1)' } });
  await calculator.click('Calculate scientific');

  const calculationRequests = requests.filter((entry) => entry.url === '/api/calculate');
  assert.equal(calculationRequests.length, 2, 'both scientific submissions use the calculate endpoint');
  assert.deepEqual(JSON.parse(calculationRequests[1].options.body), { expression: 'sqrt(-1)', angleMode: 'RAD' });
  assert.equal(result().children[0], '', 'the rejected calculation does not leave a stale successful result');
  const error = calculator.find(calculator.tree, (node) => node.props.role === 'status');
  assert.match(renderedText(error), /Real-number domain error/);
  assert.equal(requests.filter((entry) => entry.url === '/api/history').length, 2, 'history refreshes after success but not rejection');
});

test('reusing scientific history restores its expression and saved angle mode', async () => {
  const requests = [];
  const saved = { id: '92', expression: 'sin(pi/6)', result: '0.5', angle_mode: 'RAD' };
  const calculator = await mountCalculator(async (url, options) => {
    requests.push({ url, options });
    return url === '/api/history'
      ? { ok: true, json: async () => ({ history: [saved] }) }
      : { ok: true, json: async () => ({ result: 0.5 }) };
  });
  const expressionInput = () => calculator.find(calculator.tree, (node) =>
    node.type === 'input' && node.props['aria-label'] === 'Scientific expression');
  const angleMode = () => calculator.find(calculator.tree, (node) =>
    node.type === 'select' && node.props['aria-label'] === 'Scientific angle mode');

  calculator.click('Reuse sin(pi/6)');
  assert.equal(expressionInput().props.value, saved.expression);
  assert.equal(angleMode().props.value, 'RAD');
  await calculator.click('Calculate scientific');
  const request = requests.find((entry) => entry.url === '/api/calculate');
  assert.deepEqual(JSON.parse(request.options.body), { expression: saved.expression, angleMode: 'RAD' });
});

test('rejected scientific calculations clear stale results and leave history unchanged', async () => {
  const requests = [];
  const storedHistory = [];
  const errors = new Map([
    ['2+', 'Invalid expression syntax'],
    ['mystery(2)', 'Unsupported function'],
    ['1/0', 'Cannot divide by zero'],
    ['sqrt(-1)', 'Real-number domain error'],
    ['exp(1000)', 'Calculation result is not finite'],
  ]);
  const calculator = await mountCalculator(async (url, options) => {
    requests.push({ url, options });
    if (url === '/api/history') return { ok: true, json: async () => ({ history: storedHistory }) };
    const { expression } = JSON.parse(options.body);
    if (errors.has(expression)) {
      return { ok: false, json: async () => ({ error: errors.get(expression) }) };
    }
    storedHistory.push({ id: 'success', expression, result: '0.5', angle_mode: 'DEG' });
    return { ok: true, json: async () => ({ result: 0.5 }) };
  });
  const expressionInput = () => calculator.find(calculator.tree, (node) =>
    node.type === 'input' && node.props['aria-label'] === 'Scientific expression');
  const result = () => calculator.find(calculator.tree, (node) => node.props['aria-label'] === 'Scientific result');

  expressionInput().props.onChange({ target: { value: 'sin(30)' } });
  await calculator.click('Calculate scientific');
  assert.equal(result().children[0], '0.5', 'a successful calculation displays its result');

  for (const [expression, expectedError] of errors) {
    expressionInput().props.onChange({ target: { value: expression } });
    await calculator.click('Calculate scientific');

    const error = calculator.find(calculator.tree, (node) => node.props.role === 'status');
    assert.equal(result().children[0], '', `${expression} does not leave a stale result`);
    assert.match(renderedText(error), new RegExp(expectedError));
    const historyList = calculator.find(calculator.tree, (node) => node.type === 'ol');
    assert.match(renderedText(historyList), /sin\(30\)/);
    assert.doesNotMatch(renderedText(historyList), new RegExp(expression.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }

  assert.equal(requests.filter((request) => request.url === '/api/history').length, 2,
    'rejected calculations do not refresh or create history entries');
});

test('ignores delayed scientific responses after expression or angle mode changes', async () => {
  const pendingResponses = [];
  const calculator = await mountCalculator(async (url) => {
    if (url === '/api/history') return { ok: true, json: async () => ({ history: [] }) };
    return new Promise((resolve) => pendingResponses.push(resolve));
  });
  const expressionInput = () => calculator.find(calculator.tree, (node) =>
    node.type === 'input' && node.props['aria-label'] === 'Scientific expression');
  const angleMode = () => calculator.find(calculator.tree, (node) =>
    node.type === 'select' && node.props['aria-label'] === 'Scientific angle mode');
  const result = () => calculator.find(calculator.tree, (node) =>
    node.type === 'output' && node.props['aria-label'] === 'Scientific result');
  const resolveCalculation = (value) => pendingResponses.shift()({
    ok: true,
    json: async () => ({ result: value }),
  });

  expressionInput().props.onChange({ target: { value: 'sin(30)' } });
  const modeRequest = calculator.click('Calculate scientific');
  angleMode().props.onChange({ target: { value: 'RAD' } });
  resolveCalculation(0.5);
  await modeRequest;
  assert.equal(result().children[0], '', 'a response for the previous angle mode is discarded');

  const expressionRequest = calculator.click('Calculate scientific');
  expressionInput().props.onChange({ target: { value: 'sqrt(16)' } });
  resolveCalculation(4);
  await expressionRequest;
  assert.equal(result().children[0], '', 'a response for the previous expression is discarded');
});

test('Backspace control removes characters and is a no-op for empty input', async () => {
  const requests = [];
  const calculator = await mountCalculator(async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => ({ history: [] }) };
  });
  const backspace = calculator.find(calculator.tree, (node) =>
    node.type === 'button' && node.props['aria-label'] === 'Backspace');
  const display = () => calculator.find(calculator.tree, (node) => node.type === 'output');

  assert.ok(backspace, 'a visible Backspace control is available');
  assert.equal(renderedText(backspace), 'Backspace');
  calculator.click('1');
  calculator.click('2');
  calculator.click('3');
  assert.equal(display().children[0], '123');
  calculator.click('Backspace');
  assert.equal(display().children[0], '12');
  calculator.click('Backspace');
  assert.equal(display().children[0], '1');
  calculator.click('Backspace');
  assert.equal(display().children[0], '');
  calculator.click('Backspace');
  assert.equal(display().children[0], '', 'Backspace leaves empty input empty');
  assert.equal(requests.filter((request) => request.url === '/api/calculate').length, 0,
    'Backspace does not submit a calculation');
});

test('Clear resets input and result while preserving history and allowing a fresh calculation', async () => {
  const requests = [];
  const storedHistory = [{ id: '41', expression: '8 + 3', result: '11' }];
  const calculator = await mountCalculator(async (url, options) => {
    requests.push({ url, options });
    if (url === '/api/calculate') {
      const { left, operator, right } = JSON.parse(options.body);
      return { ok: true, json: async () => ({ result: left + right }) };
    }
    return { ok: true, json: async () => ({ history: requests.some((request) => request.url === '/api/calculate') ? storedHistory : [] }) };
  });
  const display = () => calculator.find(calculator.tree, (node) => node.type === 'output');
  const history = () => calculator.find(calculator.tree, (node) => node.type === 'ol');
  const clear = calculator.find(calculator.tree, (node) =>
    node.type === 'button' && node.props['aria-label'] === 'Clear');

  assert.ok(clear, 'a visible Clear control is available');
  assert.equal(renderedText(clear), 'Clear');
  calculator.click('1');
  calculator.click('2');
  calculator.click('3');
  calculator.click('Clear');
  assert.equal(display().children[0], '0', 'Clear resets entered input');
  assert.equal(requests.filter((request) => request.url === '/api/calculate').length, 0,
    'clearing input does not submit a calculation');

  calculator.click('8');
  calculator.click('+');
  calculator.click('3');
  await calculator.click('=');
  assert.equal(display().children[0], '11');
  assert.equal(requests.filter((request) => request.url === '/api/calculate').length, 1,
    'the displayed result exists after exactly one calculation');
  assert.ok(history(), 'successful calculation history is displayed');

  calculator.click('Clear');
  assert.equal(display().children[0], '0', 'Clear resets a displayed result');
  assert.equal(requests.filter((request) => request.url === '/api/calculate').length, 1,
    'clearing a displayed result does not submit a calculation');
  assert.match(renderedText(history()), /8 \+ 3/);
  assert.match(renderedText(history()), /11/);

  calculator.click('6');
  calculator.click('+');
  calculator.click('7');
  await calculator.click('=');

  const calculations = requests.filter((request) => request.url === '/api/calculate');
  assert.equal(calculations.length, 2);
  assert.equal(calculations[1].options.method, 'POST');
  assert.deepEqual(JSON.parse(calculations[1].options.body), { left: 6, operator: '+', right: 7 });
  assert.equal(display().children[0], '13', 'the fresh calculation response is displayed');
  assert.match(renderedText(history()), /8 \+ 3/, 'clearing did not remove prior history');
});

test('history fetched on mount renders stored calculations after a page reload', async () => {
  const storedHistory = [{ id: '42', expression: '8 + 3', result: '11', created_at: '2025-01-01T00:00:00.000Z' }];
  const requests = [];
  const createPage = () => mountCalculator(async (url) => {
    requests.push(url);
    return { ok: true, json: async () => ({ history: storedHistory }) };
  });

  const firstPage = await createPage();
  const firstList = firstPage.find(firstPage.tree, (node) => node.type === 'ol');
  assert.ok(firstList);
  assert.match(renderedText(firstList), /8 \+ 3/);
  assert.match(renderedText(firstList), /11/);

  // A new component mount models reloading the page: history is requested again from storage.
  const reloadedPage = await createPage();
  const reloadedList = reloadedPage.find(reloadedPage.tree, (node) => node.type === 'ol');
  assert.ok(reloadedList);
  assert.match(renderedText(reloadedList), /8 \+ 3/);
  assert.match(renderedText(reloadedList), /11/);
  assert.deepEqual(requests, ['/api/history', '/api/history']);
});

test('a late mount history response cannot replace newer post-calculation history', async () => {
  const pendingHistory = [];
  const calculator = await mountCalculator(async (url) => {
    if (url === '/api/history') {
      return new Promise((resolve) => pendingHistory.push(resolve));
    }
    return { ok: true, json: async () => ({ result: 11 }) };
  });
  assert.equal(pendingHistory.length, 1, 'the mount history request is still pending');

  calculator.click('8');
  calculator.click('+');
  calculator.click('3');
  const calculation = calculator.click('=');
  for (let attempt = 0; pendingHistory.length < 2 && attempt < 10; attempt += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(pendingHistory.length, 2, 'calculation starts a second history request');

  pendingHistory[1]({ ok: true, json: async () => ({ history: [
    { id: 'new', expression: '8 + 3', result: '11' },
  ] }) });
  await calculation;
  pendingHistory[0]({ ok: true, json: async () => ({ history: [
    { id: 'old', expression: '2 + 2', result: '4' },
  ] }) });
  await new Promise((resolve) => setImmediate(resolve));

  const historyList = calculator.find(calculator.tree, (node) => node.type === 'ol');
  assert.ok(historyList);
  assert.match(renderedText(historyList), /8 \+ 3/);
  assert.match(renderedText(historyList), /11/);
  assert.doesNotMatch(renderedText(historyList), /2 \+ 2|4/);
});

test('frontend forwards calculator API requests to the configured backend', async () => {
  let receivedBody = '';
  const receivedMethods = [];
  const backend = http.createServer((request, response) => {
    receivedMethods.push(`${request.method} ${request.url}`);
    request.setEncoding('utf8');
    request.on('data', (chunk) => { receivedBody += chunk; });
    request.on('end', () => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(request.url === '/api/history'
        ? { history: [{ id: '42', expression: '8 + 3', result: '11' }] }
        : { result: 11 }));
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
    const historyResponse = await fetch(`${baseUrl}/api/history`);
    assert.equal(historyResponse.status, 200);
    assert.deepEqual(await historyResponse.json(), {
      history: [{ id: '42', expression: '8 + 3', result: '11' }],
    });
    assert.deepEqual(JSON.parse(receivedBody), { left: 8, operator: '+', right: 3 });
    assert.deepEqual(receivedMethods, ['POST /api/calculate', 'GET /api/history']);
  } finally {
    if (previousBackendUrl === undefined) delete process.env.BACKEND_URL;
    else process.env.BACKEND_URL = previousBackendUrl;
    await new Promise((resolve, reject) => backend.close((error) => error ? reject(error) : resolve()));
  }
});
