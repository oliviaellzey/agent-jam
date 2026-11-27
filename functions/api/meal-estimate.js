// Cloudflare Pages Function for /api/meal-estimate — same code as the Netlify function.
// Set ANTHROPIC_API_KEY in Cloudflare (Settings → Variables and Secrets).
import { handle } from '../../netlify/functions/meal-estimate.mjs';

export const onRequest = (context) => handle(context.request, { env: context.env });
