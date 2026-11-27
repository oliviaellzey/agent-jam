import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, seal, unseal, mapActivity } from '../netlify/functions/strava.mjs';

const env = { STRAVA_CLIENT_ID: '123', STRAVA_CLIENT_SECRET: 'shh', SESSION_SECRET: 'test-secret' };
const BASE = 'https://pulse.example';
const req = (path, { method = 'GET', cookie } = {}) => new Request(`${BASE}${path}`, { method, headers: cookie ? { cookie } : {} });
const cookiesOf = (res) => res.headers.getSetCookie();
const cookieValue = (res, name) => {
  const c = cookiesOf(res).find((x) => x.startsWith(`${name}=`));
  return c ? decodeURIComponent(c.split(';')[0].slice(name.length + 1)) : null;
};

test('cookie encryption round-trips and rejects tampering or the wrong key', async () => {
  const t = await seal({ a: 1 }, 'k');
  assert.deepEqual(await unseal(t, 'k'), { a: 1 });
  assert.equal(await unseal(t, 'other'), null);
  assert.equal(await unseal(`${t.slice(0, -2)}xx`, 'k'), null);
  assert.equal(await unseal('', 'k'), null);
  assert.equal(await unseal('!!!not base64', 'k'), null);
});

test('status reports when Strava is not configured', async () => {
  const res = await handle(req('/api/strava/status'), { env: {} });
  assert.deepEqual(await res.json(), { configured: false, connected: false });
  const login = await handle(req('/api/strava/login'), { env: {} });
  assert.equal(login.status, 503);
});

test('full sign-in flow: login → callback → status → activities → logout', async () => {
  // 1. login redirects to Strava with a state, saved in a cookie
  const login = await handle(req('/api/strava/login'), { env });
  assert.equal(login.status, 302);
  const to = new URL(login.headers.get('location'));
  assert.equal(to.origin + to.pathname, 'https://www.strava.com/oauth/authorize');
  assert.equal(to.searchParams.get('redirect_uri'), `${BASE}/api/strava/callback`);
  assert.equal(to.searchParams.get('scope'), 'read,activity:read_all');
  const state = to.searchParams.get('state');
  assert.equal(cookieValue(login, 'pulse_strava_state'), state);
  assert.match(cookiesOf(login)[0], /HttpOnly; SameSite=Lax; Max-Age=600; Secure/);

  // 2. callback exchanges the code and sets the encrypted session cookie
  const calls = [];
  const fakeStrava = async (url, opts = {}) => {
    calls.push([url, opts]);
    if (url.endsWith('/oauth/token')) {
      const body = new URLSearchParams(opts.body);
      assert.equal(body.get('client_secret'), 'shh');
      return Response.json({ access_token: 'access-token-abc123', refresh_token: 'refresh-token-xyz789', expires_at: Date.now() / 1000 + 3600, athlete: { firstname: 'Sam', lastname: 'Lee' } });
    }
    if (url.includes('/athlete/activities')) {
      const page = Number(new URL(url).searchParams.get('page'));
      const n = page === 1 ? 200 : 3;
      return Response.json(Array.from({ length: n }, (_, i) => ({
        id: page * 1000 + i, name: 'Run', sport_type: 'Run', start_date_local: '2026-11-18T07:00:00Z', moving_time: 1800, distance: 5000,
      })));
    }
    return new Response(null, { status: 200 });
  };
  const cb = await handle(req(`/api/strava/callback?code=abc&state=${state}&scope=read,activity:read_all`, { cookie: `pulse_strava_state=${state}` }), { env, fetchImpl: fakeStrava });
  assert.equal(cb.status, 302);
  assert.equal(cb.headers.get('location'), '/?strava=connected#today');
  const sealed = cookieValue(cb, 'pulse_strava');
  assert.ok(sealed && !sealed.includes('access-token') && !sealed.includes('abc123'), 'tokens are not readable in the cookie');
  const cookie = `pulse_strava=${encodeURIComponent(sealed)}`;

  // 3. status
  const st = await (await handle(req('/api/strava/status', { cookie }), { env })).json();
  assert.deepEqual(st, { configured: true, connected: true, athlete: { name: 'Sam Lee' } });

  // 4. activities, paged
  const acts = await handle(req('/api/strava/activities?after=0', { cookie }), { env, fetchImpl: fakeStrava });
  const { activities } = await acts.json();
  assert.equal(activities.length, 203);
  assert.deepEqual(activities[0], { stravaId: '1000', date: '2026-11-18', type: 'run', title: 'Run', durationMin: 30, distanceKm: 5, avgHr: null });

  // 5. logout clears the cookie
  const out = await handle(req('/api/strava/logout', { method: 'POST', cookie }), { env, fetchImpl: fakeStrava });
  assert.match(cookiesOf(out)[0], /^pulse_strava=; .*Max-Age=0/);
});

test('callback rejects a wrong state, cancelled access and missing activity permission', async () => {
  const bad = await handle(req('/api/strava/callback?code=x&state=evil&scope=activity:read', { cookie: 'pulse_strava_state=good' }), { env });
  assert.match(bad.headers.get('location'), /strava_error=/);
  const cancelled = await handle(req('/api/strava/callback?error=access_denied&state=good', { cookie: 'pulse_strava_state=good' }), { env });
  assert.match(cancelled.headers.get('location'), /cancelled/);
  const noScope = await handle(req('/api/strava/callback?code=x&state=good&scope=read', { cookie: 'pulse_strava_state=good' }), { env });
  assert.match(new URL(noScope.headers.get('location'), BASE).searchParams.get('strava_error'), /allow access to your activities/);
});

test('expired tokens are refreshed and the new cookie is sent back', async () => {
  const old = await seal({ access: 'OLD', refresh: 'R0', exp: 1, athlete: null }, env.SESSION_SECRET);
  let usedToken;
  const fakeStrava = async (url, opts = {}) => {
    if (url.endsWith('/oauth/token')) return Response.json({ access_token: 'NEW', refresh_token: 'R2', expires_at: Date.now() / 1000 + 3600 });
    usedToken = opts.headers.Authorization;
    return Response.json([]);
  };
  const res = await handle(req('/api/strava/activities', { cookie: `pulse_strava=${old}` }), { env, fetchImpl: fakeStrava });
  assert.equal(res.status, 200);
  assert.equal(usedToken, 'Bearer NEW');
  assert.equal((await unseal(cookieValue(res, 'pulse_strava'), env.SESSION_SECRET)).refresh, 'R2');
});

test('activities without a session is refused', async () => {
  const res = await handle(req('/api/strava/activities'), { env });
  assert.equal(res.status, 401);
});

test('activity mapping', () => {
  assert.equal(mapActivity({ id: 1, sport_type: 'Yoga', start_date_local: '2026-01-02T05:00:00Z', elapsed_time: 600 }).type, 'mobility');
  assert.equal(mapActivity({ id: 1, sport_type: 'Kitesurf', start_date: '2026-01-02T05:00:00Z' }).type, 'other');
});
