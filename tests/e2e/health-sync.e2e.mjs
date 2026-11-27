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

test('steps live on Today: weekly card, manual entry, and points; Recover keeps heart data only', async () => {
  const p = t.page;
  await p.goto(`${t.url}/#today`);
  await p.waitForSelector('[data-stat=steps]');
  assert.match(await p.textContent('[data-stat=steps]'), /8,432/);
  // enter steps by hand from the Today row
  await p.click('[data-row=steps] [data-action=steps-edit]');
  await p.fill('#sheet input[name=steps]', '10500');
  await p.click('#sheet button:has-text("Save")');
  assert.equal((await todayRow()).steps, 10500);
  assert.ok(await p.isVisible('[data-row=steps] .won'));
  assert.match(await p.textContent('[data-stat=steps] .right-num'), /^1/);
  // points explanation includes steps
  await p.click('[data-action=how-points]');
  assert.ok(await p.isVisible('#sheet >> text=steps'));
  await p.click('#sheet [data-action=close-sheet] >> nth=0');
  // Recover: Apple Health box and heart charts, but no steps chart or field
  await p.goto(`${t.url}/#recover/sleep`);
  await p.waitForSelector('#chart-hrv svg');
  assert.ok(await p.isVisible('.card h3:text-is("Apple Health")'));
  assert.equal(await p.locator('#chart-steps').count(), 0);
  assert.equal(await p.locator('[data-inline-form=recovery] input[name=steps]').count(), 0);
  await p.click('[data-action=health-setup]');
  assert.match(await p.textContent('#health-link'), /\/#health\?steps=$/);
  assert.deepEqual(t.errors, []);
});
