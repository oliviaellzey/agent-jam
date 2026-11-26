import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); });
after(() => t.close());

test('every route renders without errors and highlights the right tab', async () => {
  const routes = [
    ['#today', 'today'], ['#summary', 'today'], ['#train', 'train'], ['#log', 'train'], ['#history', 'train'],
    ['#exercise/1', 'train'], ['#templates', 'train'], ['#fuel', 'fuel'], ['#recover', 'recover'], ['#settings', null],
  ];
  await t.page.goto(`${t.url}/`);
  for (const [hash, tab] of routes) {
    await t.page.goto(`${t.url}/${hash}`);
    await t.page.waitForFunction(() => !document.querySelector('#view [aria-busy]'));
    const html = await t.page.innerHTML('#view');
    assert.ok(html.trim().length > 20, `${hash} rendered something`);
    const current = await t.page.getAttribute('.tabs a[aria-current]', 'data-tab').catch(() => null);
    assert.equal(current, tab, `${hash} highlights ${tab}`);
  }
  assert.deepEqual(t.errors, []);
});
