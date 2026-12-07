import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const url = 'http://127.0.0.1:4183/';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4183', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let attempt = 0; ; attempt++) {
    if (server.exitCode !== null) throw new Error('Preview process exited');
    const ready = await fetch(url).then(response => response.ok).catch(() => false);
    if (ready) break;
    if (attempt === 40) throw new Error('Preview did not start');
    await setTimeout(100);
  }
  browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge' } : {});
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.getByRole('heading', { name: 'CENTRAL VASCO' }).waitFor();
  const live = page.getByRole('button', { name: 'Modo Live' });
  await live.click();
  assert.equal(await live.getAttribute('aria-pressed'), 'true');
  assert.equal(new URL(page.url()).searchParams.get('live'), '1');
  await page.reload();
  assert.equal(await live.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('navigation').isVisible(), false);
  await live.click();
  assert.equal(await page.getByRole('navigation').isVisible(), true);
  for (const width of [390, 768, 1920]) {
    await page.setViewportSize({ width, height: 1080 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow at ' + width);
  }
  assert.deepEqual(errors, []);
  console.log('Modo Live, recarga e larguras de 390, 768 e 1920 px verificados.');
} finally {
  await browser?.close();
  server.kill();
}
