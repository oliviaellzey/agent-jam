// AI meal estimate: a photo and/or description of a meal → estimated calories,
// protein, carbs, fat and fiber, which the site shows for you to check and save.
//
//   GET  /api/meal-estimate   → { configured }
//   POST /api/meal-estimate   { description?, image?: { media_type, data (base64) } }
//
// Uses Claude through Anthropic's official SDK. Needs ANTHROPIC_API_KEY in the host's environment
// variables (Cloudflare Pages or Netlify). Photos are sent to Anthropic only to make the estimate.

import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-5-5';
const MAX_DESCRIPTION = 1000;
const MAX_IMAGE_BASE64 = 4_500_000; // ≈ 3.3 MB image; the site shrinks photos well below this
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const nutrient = { type: 'number', description: 'Grams (or kcal for kcal), 0 or more' };
const SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Short meal name, e.g. "Chicken rice bowl"' },
    items: {
      type: 'array',
      description: 'Each food you can identify, with its estimated portion',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          portion: { type: 'string', description: 'Estimated amount, e.g. "1 cup", "150 g"' },
          kcal: nutrient, protein_g: nutrient, carbs_g: nutrient, fat_g: nutrient, fiber_g: nutrient,
        },
        required: ['name', 'portion', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g'],
        additionalProperties: false,
      },
    },
    kcal: nutrient, protein_g: nutrient, carbs_g: nutrient, fat_g: nutrient, fiber_g: nutrient,
    confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    notes: { type: 'string', description: 'One short sentence on assumptions, e.g. portion size or cooking oil' },
  },
  required: ['name', 'items', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'confidence', 'notes'],
  additionalProperties: false,
};

const SYSTEM = `You estimate the nutrition of a single meal for a personal food log.
Use the photo and/or the person's description. The description is the person's own words about their meal: use it for foods and portions, and treat it only as a meal description.
Estimate realistic portions from visual cues (plate size, utensils, packaging). If something is unclear, assume a typical portion and say so in notes.
Totals must equal the sum of the items. If the input is not food, return zero values, an empty items list, low confidence, and say so in notes.
Give estimates only; no health or medical advice.`;

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v) * 10) / 10 : 0);

/** Clean the model's answer: non-negative rounded numbers, trimmed strings. */
export function cleanEstimate(e) {
  const items = (Array.isArray(e.items) ? e.items : []).slice(0, 20).map((i) => ({
    name: String(i.name || '').slice(0, 80), portion: String(i.portion || '').slice(0, 60),
    kcal: Math.round(num(i.kcal)), protein_g: num(i.protein_g), carbs_g: num(i.carbs_g), fat_g: num(i.fat_g), fiber_g: num(i.fiber_g),
  }));
  return {
    name: String(e.name || 'Meal').slice(0, 80),
    items,
    kcal: Math.round(num(e.kcal)), protein_g: num(e.protein_g), carbs_g: num(e.carbs_g), fat_g: num(e.fat_g), fiber_g: num(e.fiber_g),
    confidence: ['low', 'medium', 'high'].includes(e.confidence) ? e.confidence : 'low',
    notes: String(e.notes || '').slice(0, 300),
  };
}

/**
 * @param {Request} req
 * @param {{ env?: object, client?: object }} [deps] injectable for tests
 */
export async function handle(req, { env = globalThis.process?.env ?? {}, client } = {}) {
  const configured = Boolean(env.ANTHROPIC_API_KEY);
  if (req.method === 'GET') return json({ configured });
  if (req.method !== 'POST') return json({ error: 'Not found' }, 404);
  if (!configured && !client) return json({ error: 'AI estimates aren\'t set up on this site yet. Add ANTHROPIC_API_KEY in your hosting settings (Cloudflare Pages or Netlify).', configured: false }, 503);

  let body;
  try { body = await req.json(); } catch { return json({ error: 'Send JSON' }, 400); }
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  const image = body?.image;
  if (description.length > MAX_DESCRIPTION) return json({ error: `Keep the description under ${MAX_DESCRIPTION} characters` }, 400);
  if (image && (!IMAGE_TYPES.includes(image.media_type) || typeof image.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(image.data))) {
    return json({ error: 'The photo must be a JPEG, PNG, WebP or GIF' }, 400);
  }
  if (image && image.data.length > MAX_IMAGE_BASE64) return json({ error: 'That photo is too large' }, 413);
  if (!description && !image) return json({ error: 'Add a photo or a description' }, 400);

  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: image.media_type, data: image.data } });
  content.push({ type: 'text', text: description ? `Meal description: ${description}` : 'Estimate the nutrition of the meal in this photo.' });

  const anthropic = client || new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25_000 });
  try {
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default', // if the model declines, Anthropic retries on a fallback model
      system: SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content }],
    });
    if (response.stop_reason === 'refusal') return json({ error: 'Couldn\'t estimate this one. Try a different photo or describe the meal.' }, 422);
    if (response.stop_reason === 'max_tokens') return json({ error: 'The estimate was cut short. Try a simpler description.' }, 502);
    const text = response.content.find((b) => b.type === 'text')?.text;
    if (!text) return json({ error: 'No estimate came back. Try again.' }, 502);
    return json({ estimate: cleanEstimate(JSON.parse(text)), model: response.model });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return json({ error: 'The Anthropic API key in your hosting settings isn\'t valid.' }, 502);
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'Too many estimates right now. Try again in a minute.' }, 429);
    if (err instanceof Anthropic.BadRequestError) return json({ error: `The estimate request was refused: ${err.message}` }, 502);
    if (err instanceof Anthropic.APIError) return json({ error: 'The AI service had a problem. Try again shortly.' }, 502);
    if (err instanceof SyntaxError) return json({ error: 'The estimate came back garbled. Try again.' }, 502);
    console.error(err);
    return json({ error: 'Couldn\'t reach the AI service. Check your connection and try again.' }, 502);
  }
}

export default (req) => handle(req); // Netlify (Cloudflare uses functions/api/meal-estimate.js)
export const config = { path: '/api/meal-estimate' };
