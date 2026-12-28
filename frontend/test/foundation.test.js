import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('frontend entry mounts the React application', async () => {
  const source = await readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.match(source, /from 'react'/);
  assert.match(source, /createRoot\(document\.getElementById\('root'\)\)/);
});

test('frontend manifest provides runnable React development and build commands', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(manifest.scripts.dev, 'vite --host 0.0.0.0');
  assert.equal(manifest.scripts.build, 'vite build');
  assert.ok(manifest.dependencies.react);
  assert.ok(manifest.dependencies['react-dom']);
  assert.ok(manifest.dependencies.vite);
});

test('calculator screen presents history, arithmetic controls, and a scratchpad placeholder', async () => {
  const source = await readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.match(source, /aria-labelledby="history-title"[\s\S]*?id="history-title">History/);
  assert.match(source, /aria-labelledby="calculator-title"[\s\S]*?id="calculator-title">Calculator/);
  assert.match(source, /aria-labelledby="scratch-title"[\s\S]*?id="scratch-title">Scratchpad/);
  assert.match(source, /Canvas tools coming soon/);
  assert.match(source, /className="keypad"/);
  assert.doesNotMatch(source, /<canvas\b|onPointer(?:Down|Move)|onMouse(?:Down|Move)/i);
});
