import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } });
const address = server.httpServer.address();
const url = 'http://127.0.0.1:' + address.port + '/';
let browser;
try {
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
  if (process.env.CENTRAL_VASCO_CONNECTED_TEST === '1') {
    await page.getByRole('link', { name: 'Elencos', exact: true }).click();
    await page.getByText('Léo Jardim', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Escale seu time', exact: true }).first().click();
    const slots = page.getByRole('combobox', { name: /^Posição/ });
    assert.equal(await slots.count(), 11);
    await slots.nth(10).selectOption({ label: 'Léo Jardim' });
    await slots.first().selectOption({ label: 'Léo Jardim' });
    assert.equal(await slots.nth(10).inputValue(), '');
    await slots.nth(10).selectOption({ label: 'Léo Jardim' });
    await page.getByRole('link', { name: 'Planejamento', exact: true }).first().click();
    await page.getByLabel('Atleta do elenco').selectOption({ label: 'Léo Jardim' });
    await page.getByRole('button', { name: 'Aplicar decisão' }).click();
    await page.getByRole('region', { name: 'Fica' }).getByText('Léo Jardim').waitFor();
    const reinforcement = page.locator('.reinforcement');
    await reinforcement.getByLabel('Posição', { exact: true }).fill('zagueiro');
    await reinforcement.getByLabel('Clube de referência').fill('Flamengo');
    const suggestions = page.getByRole('list', { name: 'Sugestões de reforços' });
    await suggestions.waitFor();
    assert((await suggestions.getByRole('button').count()) <= 8);
    await page.getByLabel('Nome do reforço').fill('Léo Ortiz');
    await suggestions.getByRole('button', { name: /Leonardo Rech Ortiz/ }).click();
    assert.equal(await reinforcement.getByLabel('Posição', { exact: true }).inputValue(), 'Zagueiro');
    assert.equal(await reinforcement.getByLabel('Clube de referência').inputValue(), 'Flamengo');
    await page.getByRole('button', { name: 'Adicionar alvo' }).click();
    await page.getByRole('region', { name: 'Alvos de contratação' }).getByText('Leonardo Rech Ortiz').waitFor();
    await page.getByLabel('Nome do reforço').fill('Alvo para teste');
    await page.getByRole('button', { name: 'Adicionar alvo' }).click();
    await page.getByRole('region', { name: 'Alvos de contratação' }).getByText('Alvo para teste').waitFor();
    await page.getByRole('link', { name: 'Escale seu time', exact: true }).first().click();
    await slots.first().selectOption({ label: 'Alvo para teste' });
    await page.reload();
    await page.getByText('2 de 11 escalados').waitFor();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copiar escalação para live' }).click();
    await page.getByText('Link do cenário copiado.').waitFor();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    const stranger = await browser.newPage();
    await stranger.goto(shared);
    await stranger.getByText('2 de 11 escalados').waitFor();
    assert(await stranger.getByText('Alvo para teste', { exact: true }).isVisible());
    assert.equal(await stranger.getByRole('combobox', { name: /^Posição/ }).count(), 0);
    await stranger.close();
    await page.getByLabel('Categoria do elenco', { exact: true }).selectOption('feminino');
    await page.getByRole('link', { name: 'Elencos', exact: true }).click();
    await page.getByText('Esterfany Maria dos Santos', { exact: true }).waitFor();
    console.log('Elencos reais, troca de categoria, escalação única, planejamento, persistência e compartilhamento verificados.');
  }
  assert.deepEqual(errors, []);
  console.log('Modo Live, recarga e larguras de 390, 768 e 1920 px verificados.');
} finally {
  await browser?.close();
  await server.close();
}
