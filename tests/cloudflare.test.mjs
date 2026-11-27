import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as strava } from '../functions/api/strava/[[path]].js';
import { onRequest as meal } from '../functions/api/meal-estimate.js';

// Cloudflare passes { request, env }; the adapters must use env from there (no process.env).
test('Cloudflare adapters pass the request and env through', async () => {
  const s = await strava({ request: new Request('https://pulse.pages.dev/api/strava/status'), env: { STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 'x', SESSION_SECRET: 'y' } });
  assert.deepEqual(await s.json(), { configured: true, connected: false, athlete: null });
  const s2 = await strava({ request: new Request('https://pulse.pages.dev/api/strava/status'), env: {} });
  assert.deepEqual(await s2.json(), { configured: false, connected: false });
  const login = await strava({ request: new Request('https://pulse.pages.dev/api/strava/login'), env: { STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 'x', SESSION_SECRET: 'y' } });
  assert.match(login.headers.get('location'), /redirect_uri=https%3A%2F%2Fpulse\.pages\.dev%2Fapi%2Fstrava%2Fcallback/);
  const m = await meal({ request: new Request('https://pulse.pages.dev/api/meal-estimate'), env: { ANTHROPIC_API_KEY: 'k' } });
  assert.deepEqual(await m.json(), { configured: true });
});
