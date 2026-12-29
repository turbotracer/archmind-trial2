import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('React view requests the backend health API and presents its state', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /fetch\('\/api\/health'/);
  assert.match(app, /setApiStatus\(`Backend \$\{result\.status\}; database \$\{result\.database\}`\)/);
});
