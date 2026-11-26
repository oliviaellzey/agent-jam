import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
before(async () => { t = await setup(); await t.page.goto(`${t.url}/#recover`); await t.page.waitForSelector('[data-inline-form=recovery]'); });
after(() => t.close());
const rows = () => t.page.evaluate(async () => (await import('/js/data.js')).store.t.recovery_logs);

test('Recover opens on Sleep & recovery; log sleep, feel, RHR, HRV; charts show raw trends', async () => {
  const p = t.page;
  assert.equal(await p.getAttribute('.subtabs a[aria-selected=true]', 'href'), '#recover/sleep');
  for (const [n, h, mm, feel, rhr, hrv] of [[3, 7, 30, 4, 55, 62], [2, 6, 15, 2, 59, 48], [0, 8, 0, 5, '', '']]) {
    await p.fill('[data-inline-form=recovery] input[name=date]', day(n));
    await p.fill('[data-inline-form=recovery] input[name=h]', String(h));
    await p.fill('[data-inline-form=recovery] input[name=m]', String(mm));
    await p.click(`[data-inline-form=recovery] label.seg:has(input[value="${feel}"])`);
    if (rhr) {
      if (!(await p.isVisible('[data-inline-form=recovery] input[name=resting_hr]'))) await p.click('[data-inline-form=recovery] details summary');
      await p.fill('[data-inline-form=recovery] input[name=resting_hr]', String(rhr));
      await p.fill('[data-inline-form=recovery] input[name=hrv_ms]', String(hrv));
    }
    await p.click('[data-inline-form=recovery] button:has-text("Save")');
  }
  const r = await rows();
  assert.equal(r.length, 3);
  assert.equal(r.find((x) => x.date === day(2)).sleep_hours, 6.25);
  assert.equal(r.find((x) => x.date === day(3)).hrv_ms, 62);
  for (const id of ['chart-sleep', 'chart-feel', 'chart-rhr', 'chart-hrv']) assert.ok(await p.isVisible(`#${id} svg`), id);
  assert.equal(await p.locator('text=/readiness|recovery score/i').count(), 0);
  await p.click('[data-action=sleep-range][data-weeks="12"]');
  assert.ok(await p.isVisible('#chart-sleep svg'));
});

test('validation and edit', async () => {
  const p = t.page;
  await p.fill('[data-inline-form=recovery] input[name=date]', day(5));
  await p.fill('[data-inline-form=recovery] input[name=h]', '');
  await p.fill('[data-inline-form=recovery] input[name=m]', '');
  await p.evaluate(() => document.querySelectorAll('[data-inline-form=recovery] input[name=feel_score]').forEach((i) => { i.checked = false; }));
  await p.click('[data-inline-form=recovery] button:has-text("Save")');
  assert.match(await p.textContent('.card .form-error'), /at least/);
  await p.click('[data-action=recovery-edit] >> nth=0');
  await p.fill('#sheet input[name=h]', '9');
  await p.click('#sheet button:has-text("Save")');
  assert.equal((await rows()).find((x) => x.date === day(0)).sleep_hours, 9);
  // Today shows last night's sleep
  await p.goto(`${t.url}/#today`);
  await p.waitForSelector('[data-dashboard]');
  assert.match(await p.textContent('[data-row=sleep] .val'), /9h 00/);
  assert.deepEqual(t.errors, []);
});
