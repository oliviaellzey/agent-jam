import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); await t.page.goto(`${t.url}/#today`); await t.page.waitForSelector('[data-dashboard]'); });
after(() => t.close());
const todayRow = () => t.page.evaluate(async () => {
  const { store } = await import('/js/data.js'); const { today } = await import('/js/dates.js');
  await store.flush(); return store.t.recovery_logs.find((r) => r.date === today()) || null;
});
// What the Shortcut opens (values as iOS might format them; the browser encodes spaces)
const open = (q) => t.page.goto(`${t.url}/#health?${q}`);

test('the Shortcut link saves steps, resting HR and HRV to today and lands on Today', async () => {
  const p = t.page;
  await open(`steps=${encodeURIComponent('8,432')}&rhr=${encodeURIComponent('55 count/min')}&hrv=${encodeURIComponent('48.2 ms')}`);
  await p.waitForSelector('.notice.ok');
  assert.match(await p.textContent('.notice.ok'), /8,432 steps · resting HR 55 · HRV 48\.2 ms/);
  assert.match(p.url(), /#today$/);
  const r = await todayRow();
  assert.deepEqual([r.steps, r.resting_hr, r.hrv_ms], [8432, 55, 48.2]);
  assert.match(await p.textContent('[data-row=steps] .val'), /8,432/);
});

test('running it again updates today; undo restores the previous numbers', async () => {
  const p = t.page;
  await open('steps=11050&rhr=54&hrv=51');
  await p.waitForSelector('.notice.ok >> text=11,050 steps');
  let r = await todayRow();
  assert.equal(r.steps, 11050);
  assert.ok(await p.isVisible('[data-row=steps] .won'), 'goal hit shows');
  await p.click('[data-action=health-undo]');
  r = await todayRow();
  assert.deepEqual([r.steps, r.resting_hr, r.hrv_ms], [8432, 55, 48.2]);
  assert.equal(await p.locator('.notice.ok').count(), 0);
});

test('a broken link explains itself and changes nothing', async () => {
  const p = t.page;
  await open('steps=&rhr=abc&hrv=');
  await p.waitForSelector('.notice.err');
  assert.match(await p.textContent('.notice.err'), /no readable numbers.*resting HR/);
  assert.equal((await todayRow()).steps, 8432);
});

test('Recover shows the Apple Health box, a steps chart, and the setup steps with a copyable link', async () => {
  const p = t.page;
  await p.goto(`${t.url}/#recover/sleep`);
  await p.waitForSelector('#chart-steps svg');
  assert.ok(await p.isVisible('.card h3:text-is("Apple Health")'));
  await p.click('[data-action=health-setup]');
  assert.match(await p.textContent('#health-link'), /\/#health\?steps=$/);
  assert.ok(await p.isVisible('#sheet >> text=Heart Rate Variability'));
  await p.click('#sheet [data-action=close-sheet] >> nth=0');
  // manual steps entry also works
  if (!(await p.isVisible('[data-inline-form=recovery] input[name=steps]'))) await p.click('[data-inline-form=recovery] details summary');
  await p.fill('[data-inline-form=recovery] input[name=steps]', '9100');
  await p.click('[data-inline-form=recovery] button:has-text("Save")');
  assert.equal((await todayRow()).steps, 9100);
  assert.deepEqual(t.errors, []);
});
