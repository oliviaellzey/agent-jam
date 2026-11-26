import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); await t.page.goto(`${t.url}/#templates`); await t.page.waitForSelector('.wcards'); });
after(() => t.close());
const tpl = (name) => t.page.evaluate(async (n) => {
  const { store } = await import('/js/data.js'); const { templateDetail } = await import('/js/queries.js');
  const row = store.t.templates.find((x) => x.name === n); return row ? templateDetail(store, row.id) : null;
}, name);

test('create a template with targets, reorder, then start a session from it', async () => {
  const p = t.page;
  await p.click('a:has-text("+ New")');
  await p.click('[data-action=tpl-save]');
  assert.match(await p.textContent('#tpl-error'), /name/);
  await p.fill('[data-tpl=name]', 'Arms');
  for (const q of ['biceps curl', 'triceps pushdown']) {
    await p.click('[data-action=tpl-add]');
    await p.fill('#tpl-search', q);
    await p.click('#tpl-results [data-action=tpl-pick] >> nth=0');
  }
  await p.fill('[data-tpl-i="1"][data-tpl-k=target_reps]', '15');
  await p.click('[data-action=tpl-move][data-i="1"][data-dir="-1"]');
  await p.click('[data-action=tpl-save]');
  await p.waitForURL(/#templates$/);
  const d = await tpl('Arms');
  assert.deepEqual(d.items.map((i) => [i.exercise.name, i.target_sets, i.target_reps]), [['Triceps Pushdown', 3, 15], ['Biceps Curl', 3, 8]]);
  await p.click('a[aria-label="Start Arms"]');
  await p.waitForSelector('.ex-card');
  assert.equal(await p.locator('.ex-card').count(), 2);
  assert.equal(await p.locator('.ex-card').first().locator('.set-row').count(), 3);
  assert.equal(await p.locator('[data-log-k=reps]').first().inputValue(), '15');
  assert.equal(await p.inputValue('[data-log-meta=name]'), 'Arms');
});

test('save a logged workout as a template, edit and delete a template', async () => {
  const p = t.page;
  const w = p.locator('[data-log-k=weight]'); const n = await w.count();
  for (let i = 0; i < n; i++) await w.nth(i).fill('30');
  await p.click('[data-action=log-finish]');
  await p.click('#sheet button:has-text("Save workout")');
  await p.waitForURL(/#today/);
  const id = await p.evaluate(async () => (await import('/js/data.js')).store.t.workouts.at(-1).id);
  await p.goto(`${t.url}/#log/${id}`);
  await p.waitForSelector('.ex-card');
  await p.click('[data-action=log-finish]');
  p.removeAllListeners('dialog');
  p.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Arms (from log)' : undefined));
  await p.click('#sheet [data-action=log-save-template]');
  await p.waitForTimeout(100);
  assert.equal((await tpl('Arms (from log)')).items.length, 2);
  await p.goto(`${t.url}/#templates`);
  await p.click('a[aria-label="Edit Arms"]');
  await p.click('[data-action=tpl-remove][data-i="0"]');
  await p.click('[data-action=tpl-save]');
  await p.waitForURL(/#templates$/);
  assert.equal((await tpl('Arms')).items.length, 1);
  await p.click('a[aria-label="Edit Arms"]');
  await p.click('[data-action=tpl-delete]');
  await p.waitForURL(/#templates$/);
  assert.equal(await tpl('Arms'), null);
  assert.deepEqual(t.errors, []);
});
