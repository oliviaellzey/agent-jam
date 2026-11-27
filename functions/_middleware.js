// Runs before every request on Cloudflare Pages. Does nothing unless SITE_PASSWORD is set.
import { handle } from '../lib/password-gate.mjs';

export const onRequest = (context) => handle(context.request, { next: () => context.next() }, {
  password: context.env.SITE_PASSWORD,
  secure: new URL(context.request.url).protocol === 'https:',
});
