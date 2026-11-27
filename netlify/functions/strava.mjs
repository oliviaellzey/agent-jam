// The only server-side code in the site. It handles Strava sign-in and fetching
// activities, because Strava requires a secret key that must never be in a web page.
//
// Routes (all under /api/strava/):
//   GET  login       → sends you to Strava to approve access
//   GET  callback    → Strava sends you back here; we save your tokens
//   GET  status      → { connected, athlete }
//   GET  activities  → your activities, ?after=<unix seconds>
//   POST logout      → revoke access and forget the tokens
//
// Tokens are kept in an encrypted, HttpOnly cookie (AES-256-GCM), so there is
// no database and the page's JavaScript can never read them.

const STRAVA = 'https://www.strava.com';
const COOKIE = 'pulse_strava';
const STATE_COOKIE = 'pulse_strava_state';
const MAX_PAGES = 5; // 5 × 200 activities per sync

// Web Crypto (standard in browsers, Node 20+, Netlify and Cloudflare): no Node-only APIs,
// so the same file runs on any of those hosts.
const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

const toB64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const randomHex = (n) => [...globalThis.crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function keyFrom(secret) {
  const hash = await subtle.digest('SHA-256', enc.encode(secret));
  return subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Encrypt data for the cookie: base64url(iv ‖ ciphertext+tag), AES-256-GCM. */
export async function seal(data, secret) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(secret), enc.encode(JSON.stringify(data))));
  const out = new Uint8Array(12 + body.length);
  out.set(iv); out.set(body, 12);
  return toB64url(out);
}

/** Decrypt a cookie; null if it was tampered with, made with another key, or is garbage. */
export async function unseal(token, secret) {
  try {
    const raw = fromB64url(token);
    if (raw.length < 29) return null;
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, await keyFrom(secret), raw.subarray(12));
    return JSON.parse(dec.decode(plain));
  } catch {
    return null;
  }
}

function readCookie(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function cookie(name, value, url, maxAge) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/api/strava; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
});

// ---- Strava helpers -------------------------------------------------------
const TYPE_MAP = {
  Run: 'run', TrailRun: 'run', VirtualRun: 'run',
  Ride: 'ride', VirtualRide: 'ride', MountainBikeRide: 'ride', GravelRide: 'ride', EBikeRide: 'ride',
  Swim: 'swim', Walk: 'walk', Hike: 'hike',
  WeightTraining: 'strength', Crossfit: 'hiit', HighIntensityIntervalTraining: 'hiit',
  Yoga: 'mobility', Pilates: 'mobility', Rowing: 'row', VirtualRow: 'row',
};

/** Strava activity → the website's workout shape (only what the site needs). */
export function mapActivity(a) {
  return {
    stravaId: String(a.id),
    date: String(a.start_date_local || a.start_date).slice(0, 10),
    type: TYPE_MAP[a.sport_type] || TYPE_MAP[a.type] || 'other',
    title: a.name || 'Strava activity',
    durationMin: Math.round((a.moving_time ?? a.elapsed_time ?? 0) / 60),
    distanceKm: a.distance ? Math.round(a.distance / 10) / 100 : null,
    avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
  };
}

async function tokenRequest(params, env, fetchImpl) {
  const res = await fetchImpl(`${STRAVA}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, ...params }),
  });
  if (!res.ok) throw new Error(`Strava sign-in failed (${res.status})`);
  return res.json();
}

// ---- request handler --------------------------------------------------------
/**
 * @param {Request} req
 * @param {{ env?: object, fetchImpl?: typeof fetch }} [deps] injectable for tests
 */
export async function handle(req, { env = globalThis.process?.env ?? {}, fetchImpl = fetch } = {}) {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/strava\/?/, '');
  const configured = Boolean(env.STRAVA_CLIENT_ID && env.STRAVA_CLIENT_SECRET && env.SESSION_SECRET);
  const redirectUri = `${url.origin}/api/strava/callback`;
  const backToSite = (query) => new Response(null, {
    status: 302,
    headers: [['Location', `/?${new URLSearchParams(query)}#today`], ['Set-Cookie', cookie(STATE_COOKIE, '', url, 0)]],
  });

  if (route === 'status') {
    if (!configured) return json({ configured: false, connected: false });
    const s = await unseal(readCookie(req, COOKIE) || '', env.SESSION_SECRET);
    return json({ configured: true, connected: Boolean(s), athlete: s?.athlete ?? null });
  }

  if (!configured) {
    return json({ error: 'Strava is not set up on this site yet. Add STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET and SESSION_SECRET in your hosting settings (Cloudflare Pages or Netlify).' }, 503);
  }

  if (route === 'login' && req.method === 'GET') {
    const state = randomHex(16);
    const p = new URLSearchParams({
      client_id: env.STRAVA_CLIENT_ID, redirect_uri: redirectUri, response_type: 'code',
      approval_prompt: 'auto', scope: 'read,activity:read_all', state,
    });
    return new Response(null, {
      status: 302,
      headers: [['Location', `${STRAVA}/oauth/authorize?${p}`], ['Set-Cookie', cookie(STATE_COOKIE, state, url, 600)]],
    });
  }

  if (route === 'callback' && req.method === 'GET') {
    const expected = readCookie(req, STATE_COOKIE);
    if (url.searchParams.get('error')) return backToSite({ strava_error: 'You cancelled the Strava connection.' });
    if (!expected || url.searchParams.get('state') !== expected) {
      return backToSite({ strava_error: 'The Strava sign-in expired. Please try again.' });
    }
    if (!(url.searchParams.get('scope') || '').includes('activity:read')) {
      return backToSite({ strava_error: 'Please allow access to your activities so they can be imported.' });
    }
    try {
      const t = await tokenRequest({ code: url.searchParams.get('code'), grant_type: 'authorization_code' }, env, fetchImpl);
      const session = {
        access: t.access_token, refresh: t.refresh_token, exp: t.expires_at,
        athlete: t.athlete ? { name: [t.athlete.firstname, t.athlete.lastname].filter(Boolean).join(' ') } : null,
      };
      return new Response(null, {
        status: 302,
        headers: [
          ['Location', '/?strava=connected#today'],
          ['Set-Cookie', cookie(COOKIE, await seal(session, env.SESSION_SECRET), url, 60 * 60 * 24 * 180)],
          ['Set-Cookie', cookie(STATE_COOKIE, '', url, 0)],
        ],
      });
    } catch (e) {
      return backToSite({ strava_error: e.message });
    }
  }

  // Everything below needs a signed-in session.
  let session = await unseal(readCookie(req, COOKIE) || '', env.SESSION_SECRET);
  if (!session) return json({ error: 'Not connected to Strava' }, 401);
  const setCookies = [];
  if (session.exp - 60 < Date.now() / 1000) {
    try {
      const t = await tokenRequest({ refresh_token: session.refresh, grant_type: 'refresh_token' }, env, fetchImpl);
      session = { ...session, access: t.access_token, refresh: t.refresh_token, exp: t.expires_at };
      setCookies.push(['Set-Cookie', cookie(COOKIE, await seal(session, env.SESSION_SECRET), url, 60 * 60 * 24 * 180)]);
    } catch {
      return json({ error: 'Strava access expired. Please connect again.' }, 401, { 'Set-Cookie': cookie(COOKIE, '', url, 0) });
    }
  }

  if (route === 'activities' && req.method === 'GET') {
    const after = Math.max(0, Number(url.searchParams.get('after')) || 0);
    const activities = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await fetchImpl(`${STRAVA}/api/v3/athlete/activities?after=${after}&per_page=200&page=${page}`, {
        headers: { Authorization: `Bearer ${session.access}` },
      });
      if (res.status === 429) return json({ error: 'Strava is busy (rate limit). Try again in 15 minutes.' }, 429, Object.fromEntries(setCookies));
      if (!res.ok) return json({ error: `Strava error (${res.status})` }, 502, Object.fromEntries(setCookies));
      const batch = await res.json();
      activities.push(...batch.map(mapActivity));
      if (batch.length < 200) break;
    }
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    for (const [k, v] of setCookies) headers.append(k, v);
    return new Response(JSON.stringify({ activities }), { headers });
  }

  if (route === 'logout' && req.method === 'POST') {
    await fetchImpl(`${STRAVA}/oauth/deauthorize`, { method: 'POST', headers: { Authorization: `Bearer ${session.access}` } }).catch(() => {});
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(COOKIE, '', url, 0) });
  }

  return json({ error: 'Not found' }, 404);
}

export default (req) => handle(req); // Netlify (Cloudflare uses functions/api/strava/[[path]].js)

export const config = { path: '/api/strava/*' };
