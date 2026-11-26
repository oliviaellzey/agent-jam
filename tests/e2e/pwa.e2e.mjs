import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

let t;
before(async () => { t = await setup(); });
after(() => t.close());

test('installable: manifest, icons and an active service worker; opens offline with data', async () => {
  const p = t.page;
  await p.goto(`${t.url}/#today`);
  await p.waitForSelector('[data-dashboard]');
  const manifest = await p.evaluate(async () => { const href = document.querySelector('link[rel=manifest]').href; return (await fetch(href)).json(); });
  assert.equal(manifest.short_name, 'Pulse');
  const icon = await p.evaluate(async () => (await fetch('/icons/icon-512.png')).headers.get('content-type'));
  assert.equal(icon, 'image/png');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); // page now controlled by the service worker
  await p.waitForSelector('[data-dashboard]');
  assert.ok(await p.evaluate(() => Boolean(navigator.serviceWorker.controller)));
  // log something, then go offline and reload
  await p.evaluate(async () => { const { store } = await import('/js/data.js'); store.upsertByDate('water', (await import('/js/dates.js')).today(), { oz: 40 }); await store.flush(); });
  await p.context().setOffline(true);
  await p.reload();
  await p.waitForSelector('[data-dashboard]');
  assert.match(await p.textContent('[data-row=water] .val'), /40/);
  await p.click('.tabs a[data-tab=train]');
  await p.waitForSelector('[data-action=cardio-new]');
  await p.context().setOffline(false);
  assert.deepEqual(t.errors.filter((e) => !/Strava|fetch|net::/i.test(e)), []);
});
