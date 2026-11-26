import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, cleanEstimate } from '../netlify/functions/meal-estimate.mjs';

const post = (body) => new Request('https://pulse.example/api/meal-estimate', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
const answer = { name: 'Chicken rice bowl', items: [{ name: 'Rice', portion: '1 cup', kcal: 205, protein_g: 4.3, carbs_g: 45, fat_g: 0.4, fiber_g: 0.6 }, { name: 'Chicken', portion: '120 g', kcal: 198, protein_g: 37, carbs_g: 0, fat_g: 4.3, fiber_g: 0 }], kcal: 403, protein_g: 41.3, carbs_g: 45, fat_g: 4.7, fiber_g: 0.6, confidence: 'medium', notes: 'Assumed white rice.' };
const fakeClient = (reply, calls = []) => ({ beta: { messages: { create: async (params) => { calls.push(params); return reply; } } } });
const ok = { stop_reason: 'end_turn', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(answer) }] };

test('reports whether it is set up', async () => {
  assert.deepEqual(await (await handle(new Request('https://x/api/meal-estimate'), { env: {} })).json(), { configured: false });
  assert.deepEqual(await (await handle(new Request('https://x/api/meal-estimate'), { env: { ANTHROPIC_API_KEY: 'k' } })).json(), { configured: true });
  const r = await handle(post({ description: 'eggs' }), { env: {} });
  assert.equal(r.status, 503);
});

test('photo + description → request shape and cleaned estimate', async () => {
  const calls = [];
  const r = await handle(post({ description: 'chicken and rice', image: { media_type: 'image/jpeg', data: 'aGVsbG8=' } }), { env: { ANTHROPIC_API_KEY: 'k' }, client: fakeClient(ok, calls) });
  assert.equal(r.status, 200);
  const { estimate } = await r.json();
  assert.equal(estimate.kcal, 403);
  assert.equal(estimate.items.length, 2);
  const p = calls[0];
  assert.equal(p.model, 'claude-opus-5-5');
  assert.deepEqual(p.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(p.fallbacks, 'default');
  assert.equal(p.output_config.format.type, 'json_schema');
  assert.equal(p.output_config.format.schema.additionalProperties, false);
  assert.equal(p.messages[0].content[0].type, 'image');
  assert.match(p.messages[0].content[1].text, /chicken and rice/);
  assert.equal(p.thinking, undefined); // never send disabled thinking on Opus 5.5
});

test('input checks', async () => {
  const env = { ANTHROPIC_API_KEY: 'k' };
  const c = fakeClient(ok);
  assert.equal((await handle(post({}), { env, client: c })).status, 400);
  assert.equal((await handle(post({ description: 'x'.repeat(1001) }), { env, client: c })).status, 400);
  assert.equal((await handle(post({ image: { media_type: 'image/svg+xml', data: 'aGk=' } }), { env, client: c })).status, 400);
  assert.equal((await handle(post({ image: { media_type: 'image/png', data: 'not base64!' } }), { env, client: c })).status, 400);
  assert.equal((await handle(post({ image: { media_type: 'image/png', data: 'A'.repeat(4_600_000) } }), { env, client: c })).status, 413);
});

test('refusal, truncation and garbled replies give friendly errors', async () => {
  const env = { ANTHROPIC_API_KEY: 'k' };
  assert.equal((await handle(post({ description: 'x' }), { env, client: fakeClient({ stop_reason: 'refusal', content: [] }) })).status, 422);
  assert.equal((await handle(post({ description: 'x' }), { env, client: fakeClient({ stop_reason: 'max_tokens', content: [] }) })).status, 502);
  const bad = await handle(post({ description: 'x' }), { env, client: fakeClient({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{oops' }] }) });
  assert.equal(bad.status, 502);
  assert.match((await bad.json()).error, /garbled/);
});

test('cleanEstimate clamps and rounds', () => {
  const e = cleanEstimate({ name: 'X', items: [{ name: 'a', portion: '1', kcal: 10.6, protein_g: -3, carbs_g: 'x', fat_g: 1.234, fiber_g: 2 }], kcal: 10.6, protein_g: -1, carbs_g: 0, fat_g: 1.234, fiber_g: 2, confidence: 'certain', notes: '' });
  assert.deepEqual([e.kcal, e.protein_g, e.fat_g, e.confidence, e.items[0].protein_g, e.items[0].carbs_g], [11, 0, 1.2, 'low', 0, 0]);
});
