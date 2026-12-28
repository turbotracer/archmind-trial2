import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const chromiumPath = process.env.CHROMIUM_PATH || [
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].find(path => existsSync(path));

test('frontend entry mounts the React application', async () => {
  const source = await readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.match(source, /import React from 'react'/);
  assert.match(source, /import \{ createRoot \} from 'react-dom\/client'/);
  assert.match(source, /from '\.\/CalculatorApp\.jsx'/);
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

test('browser renders history, calculator, and visible scratchpad in three desktop columns', async () => {
  const vite = await createServer({
    configFile: false,
    root: new URL('..', import.meta.url).pathname,
    server: { host: '127.0.0.1', port: 0, strictPort: true }
  });
  let browser;
  try {
    await vite.listen();
    const address = vite.httpServer.address();
    browser = await chromium.launch({
      headless: true,
      ...(chromiumPath ? { executablePath: chromiumPath } : {}),
      args: ['--no-sandbox']
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto(`http://127.0.0.1:${address.port}`, { waitUntil: 'networkidle' });

    const layout = await page.locator('.panels').evaluate(element => {
      const panels = [...element.querySelectorAll(':scope > .panel')];
      return {
        display: getComputedStyle(element).display,
        columns: getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length,
        panels: panels.map(panel => {
          const rect = panel.getBoundingClientRect();
          const headingId = panel.getAttribute('aria-labelledby');
          return {
            label: headingId ? document.getElementById(headingId)?.textContent.trim() : null,
            x: rect.x,
            right: rect.right,
            y: rect.y,
            width: rect.width,
            height: rect.height
          };
        }),
        scratchVisible: (() => {
          const area = element.querySelector('.scratch-area');
          const rect = area.getBoundingClientRect();
          const style = getComputedStyle(area);
          return rect.width > 0 && rect.height > 0 && area.getClientRects().length > 0 &&
            style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
        })(),
        scratchContained: (() => {
          const scratch = element.querySelector('.scratch-panel').getBoundingClientRect();
          const area = element.querySelector('.scratch-area').getBoundingClientRect();
          return area.left >= scratch.left && area.right <= scratch.right &&
            area.top >= scratch.top && area.bottom <= scratch.bottom;
        })(),
        hasCanvas: Boolean(element.querySelector('canvas')),
        scratchHasControls: Boolean(element.querySelector('.scratch-area button, .scratch-area input, .scratch-area textarea'))
      };
    });
    assert.equal(layout.display, 'grid');
    assert.equal(layout.columns, 3);
    assert.deepEqual(layout.panels.map(panel => panel.label), ['History', 'Calculator', 'Scratchpad']);
    assert.ok(layout.panels.every(panel => panel.width > 0));
    assert.ok(layout.panels.every(panel => panel.height > 0));
    assert.ok(layout.panels.every(panel => Math.abs(panel.y - layout.panels[0].y) < 1));
    assert.ok(layout.panels[0].right < layout.panels[1].x);
    assert.ok(layout.panels[1].right < layout.panels[2].x);
    assert.equal(layout.scratchVisible, true);
    assert.equal(layout.scratchContained, true);
    assert.equal(layout.hasCanvas, false);
    assert.equal(layout.scratchHasControls, false);
    for (const name of ['History', 'Calculator', 'Scratchpad']) {
      assert.equal(await page.getByRole('region', { name }).isVisible(), true);
    }
    const scratchpad = page.locator('.scratch-area');
    assert.equal(await scratchpad.isVisible(), true);
    assert.equal(await scratchpad.getByText('Canvas tools coming soon', { exact: true }).isVisible(), true);

    await page.setViewportSize({ width: 600, height: 900 });
    const narrowLayout = await page.locator('.panels').evaluate(element => {
      const panels = [...element.querySelectorAll(':scope > .panel')];
      const scratch = element.querySelector('.scratch-area');
      const scratchRect = scratch.getBoundingClientRect();
      const scratchStyle = getComputedStyle(scratch);
      return {
        columns: getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length,
        panels: panels.map(panel => {
          const rect = panel.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        }),
        scratchVisible: scratchRect.width > 0 && scratchRect.height > 0 &&
          scratch.getClientRects().length > 0 && scratchStyle.display !== 'none' &&
          scratchStyle.visibility !== 'hidden' && Number(scratchStyle.opacity) > 0,
        scratchContained: (() => {
          const panel = element.querySelector('.scratch-panel').getBoundingClientRect();
          return scratchRect.left >= panel.left && scratchRect.right <= panel.right &&
            scratchRect.top >= panel.top && scratchRect.bottom <= panel.bottom;
        })()
      };
    });
    assert.equal(narrowLayout.columns, 1);
    assert.ok(narrowLayout.panels.every(panel => panel.width > 0 && panel.height > 0));
    assert.ok(narrowLayout.panels[0].y < narrowLayout.panels[1].y);
    assert.ok(narrowLayout.panels[1].y < narrowLayout.panels[2].y);
    assert.equal(narrowLayout.scratchVisible, true);
    assert.equal(narrowLayout.scratchContained, true);

    const calculator = page.getByRole('region', { name: 'Calculator' });
    assert.equal(await calculator.getByRole('button').count(), 17);
    for (const name of ['add', 'subtract', 'multiply', 'divide', 'equals']) {
      assert.equal(await calculator.getByRole('button', { name, exact: true }).isVisible(), true);
    }
    let calculationRequest;
    await page.route('**/api/calculate', async route => {
      calculationRequest = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: 5 }) });
    });
    await calculator.getByRole('button', { name: '2', exact: true }).click();
    await calculator.getByRole('button', { name: 'add', exact: true }).click();
    await calculator.getByRole('button', { name: '3', exact: true }).click();
    await calculator.getByRole('button', { name: 'equals', exact: true }).click();
    assert.deepEqual(calculationRequest, { operand1: 2, operand2: 3, operation: 'add' });
    assert.equal(await calculator.locator('output').textContent(), '5');
  } finally {
    await browser?.close();
    await vite.close();
  }
});
