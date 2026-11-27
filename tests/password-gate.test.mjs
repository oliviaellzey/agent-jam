import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/_middleware.js';

const real = () => new Response('REAL SITE');
const run = (url, init = {}, env = {}) => onRequest({ request: new Request(url, init), env, next: async () => real() });

test('no SITE_PASSWORD: the gate is off', async () => {
  assert.equal(await (await run('https://p.pages.dev/')).text(), 'REAL SITE');
});

test('with SITE_PASSWORD: asks, accepts the right password, remembers, keeps the #fragment', async () => {
  const env = { SITE_PASSWORD: 'open sesame' };
  const ask = await run('https://p.pages.dev/', {}, env);
  assert.equal(ask.status, 401);
  assert.match(await ask.text(), /Enter the password/);
  const api = await run('https://p.pages.dev/api/meal-estimate', {}, env);
  assert.equal(api.status, 401, 'API calls are protected too');
  const bad = new FormData(); bad.set('password', 'nope');
  assert.equal((await run('https://p.pages.dev/__login', { method: 'POST', body: bad }, env)).status, 401);
  const good = new FormData(); good.set('password', 'open sesame'); good.set('next', '#health?steps=100');
  const ok = await run('https://p.pages.dev/__login', { method: 'POST', body: good }, env);
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get('location'), '/#health?steps=100');
  const cookie = ok.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; SameSite=Lax; Secure; Max-Age=15552000/);
  const after = await run('https://p.pages.dev/', { headers: { cookie: cookie.split(';')[0] } }, env);
  assert.equal(await after.text(), 'REAL SITE');
  // changing the password signs devices out
  const changed = await run('https://p.pages.dev/', { headers: { cookie: cookie.split(';')[0] } }, { SITE_PASSWORD: 'new one' });
  assert.equal(changed.status, 401);
});
