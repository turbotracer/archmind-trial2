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
