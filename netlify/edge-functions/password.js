// Password gate for the whole site, run by Netlify before any page is served.
// Set the password in Netlify: Site configuration → Environment variables → SITE_PASSWORD.
// After signing in once, a cookie keeps this browser signed in for 180 days.
// Changing SITE_PASSWORD signs every device out.

const COOKIE = 'pulse_site';
const MAX_AGE = 60 * 60 * 24 * 180;
const LOGIN = '/__login';
const LOGOUT = '/__logout';

const enc = new TextEncoder();

/** Token stored in the cookie: an HMAC of a fixed label, keyed by the password. */
export async function tokenFor(password) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('pulse-site-access-v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Compare without leaking how many characters matched. */
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readCookie(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? m[1] : null;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Only allow returning to a #fragment on this site (e.g. a Shortcut's #import=… link). */
const safeNext = (next) => (typeof next === 'string' && next.startsWith('#') ? next.replace(/[\r\n]/g, '').slice(0, 60000) : '');

function page(message, { status = 200, error = false, form = true } = {}) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#000000"><meta name="robots" content="noindex">
<title>Pulse Fitness Tracker</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%2322d47b'/><path d='M18 4 8 18h7l-2 10 11-15h-7z' fill='%23000'/></svg>">
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Barlow:wght@400;600&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box} html,body{margin:0;background:#000;color:#fff;font:16px/1.4 Barlow,system-ui,sans-serif}
  main{max-width:400px;margin:0 auto;padding:18vh 20px 40px}
  .brand{display:flex;align-items:center;gap:10px;font:700 34px/1 "Barlow Condensed","Arial Narrow",sans-serif;margin-bottom:28px}
  .mark{width:36px;height:36px;border-radius:10px;background:#22d47b;display:grid;place-items:center;color:#000;font-size:20px}
  p{color:#a1a1a8;margin:0 0 18px} .err{color:#ff5c5c;font-weight:600}
  label{display:block;font-size:13px;font-weight:600;color:#a1a1a8;margin-bottom:6px}
  input{width:100%;min-height:50px;padding:12px 14px;border-radius:12px;border:1px solid #2a2a2f;background:#1f1f23;color:#fff;font-size:17px}
  input:focus{outline:2px solid #22d47b;outline-offset:1px}
  button{margin-top:14px;width:100%;min-height:50px;border:0;border-radius:999px;background:#22d47b;color:#000;font:600 17px Barlow,system-ui,sans-serif;cursor:pointer}
</style></head>
<body><main>
  <div class="brand"><span class="mark" aria-hidden="true">⚡</span>PULSE</div>
  <p class="${error ? 'err' : ''}" role="${error ? 'alert' : 'status'}">${esc(message)}</p>
  ${form ? `<form method="post" action="${LOGIN}">
    <label for="pw">Password</label>
    <input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
    <input type="hidden" name="next" id="next">
    <button>Unlock</button>
  </form>
  <script>document.getElementById('next').value = location.hash;</script>` : ''}
</main></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

/**
 * @param {Request} req
 * @param {{ next: () => Promise<Response> }} context Netlify context (next() serves the real page)
 * @param {{ password?: string, secure?: boolean }} opts
 */
export async function handle(req, context, { password, secure = true } = {}) {
  const url = new URL(req.url);
  if (!password) {
    return page('This site is locked, but no password has been set yet. In Netlify, add an environment variable called SITE_PASSWORD, then redeploy.', { status: 503, form: false });
  }
  const token = await tokenFor(password);
  const cookieBase = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;

  if (url.pathname === LOGOUT) {
    return new Response(null, { status: 303, headers: { Location: '/', 'Set-Cookie': `${cookieBase}; Max-Age=0` } });
  }

  if (url.pathname === LOGIN && req.method === 'POST') {
    const form = await req.formData().catch(() => null);
    const tried = String(form?.get('password') ?? '');
    if (same(await tokenFor(tried), token)) {
      return new Response(null, {
        status: 303,
        headers: { Location: `/${safeNext(form.get('next'))}`, 'Set-Cookie': cookieBase.replace(`${COOKIE}=;`, `${COOKIE}=${token};`) + `; Max-Age=${MAX_AGE}` },
      });
    }
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return page('Wrong password. Try again.', { status: 401, error: true });
  }

  if (same(readCookie(req, COOKIE), token)) return context.next();
  return page('Enter the password to open your fitness tracker.', { status: 401 });
}

export default (req, context) => handle(req, context, {
  password: globalThis.Netlify?.env.get('SITE_PASSWORD'),
  secure: new URL(req.url).protocol === 'https:',
});

export const config = { path: '/*' };
