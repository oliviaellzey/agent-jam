// Cloudflare Pages Function for /api/strava/* — runs the same code as the Netlify function.
// Set STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET and SESSION_SECRET in Cloudflare (Settings → Variables and Secrets).
import { handle } from '../../../netlify/functions/strava.mjs';

export const onRequest = (context) => handle(context.request, { env: context.env });
