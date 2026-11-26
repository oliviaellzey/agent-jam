import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setup } from './helpers.mjs';

// A stand-in for Claude: records what it was asked and returns a fixed estimate.
const calls = [];
const estimate = { name: 'Chicken rice bowl', items: [{ name: 'White rice', portion: '1 cup', kcal: 205, protein_g: 4.3, carbs_g: 45, fat_g: 0.4, fiber_g: 0.6 }, { name: 'Grilled chicken', portion: '120 g', kcal: 198, protein_g: 37, carbs_g: 0, fat_g: 4.3, fiber_g: 0 }, { name: 'Broccoli', portion: '1 cup', kcal: 55, protein_g: 3.7, carbs_g: 11, fat_g: 0.6, fiber_g: 5.1 }], kcal: 458, protein_g: 45, carbs_g: 56, fat_g: 5.3, fiber_g: 5.7, confidence: 'medium', notes: 'Assumed no added oil.' };
const mealClient = { beta: { messages: { create: async (p) => { calls.push(p); return { stop_reason: 'end_turn', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(estimate) }] }; } } } };

let t;
before(async () => { t = await setup({ mealClient }); await t.page.goto(`${t.url}/#fuel`); await t.page.waitForSelector('[data-nutrient=kcal]'); });
after(() => t.close());
const meals = () => t.page.evaluate(async () => { const { store } = await import('/js/data.js'); await store.flush(); return store.t.meals; });

test('nutrition goals: calories 2200, protein 110, carbs 275, fat 73, fiber 25, hydration 84 oz', async () => {
  const p = t.page;
  for (const [k, goal] of [['kcal', '2200'], ['protein_g', '110 g'], ['carbs_g', '275 g'], ['fat_g', '73 g'], ['fiber_g', '25 g']]) {
    assert.match(await p.textContent(`[data-nutrient=${k}] .of`), new RegExp(`/ ${goal}`));
  }
  assert.match(await p.textContent('.metric'), /\/ 84 oz/);
});

test('snap a meal: photo + description → AI estimate fills the form → save', async () => {
  const p = t.page;
  await p.click('[data-action=meal-snap]');
  // a tiny real image; the site shrinks it to a JPEG before sending
  const img = '/tmp/claude-0/pulse-meal.png';
  fs.writeFileSync(img, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  await p.setInputFiles('[data-meal-photo]', img);
  await p.waitForSelector('#photo-preview img');
  await p.fill('#sheet textarea[name=description]', 'grilled chicken, a cup of rice, broccoli');
  await p.click('[data-action=meal-estimate]');
  await p.waitForSelector('#ai-result .ai-items');
  assert.equal(await p.inputValue('#sheet input[name=name]'), 'Chicken rice bowl');
  assert.equal(await p.inputValue('#sheet input[name=kcal]'), '458');
  assert.equal(await p.inputValue('#sheet input[name=fiber_g]'), '5.7');
  assert.match(await p.textContent('#ai-result'), /Confidence: medium/);
  // what was sent: a JPEG photo and the description
  assert.equal(calls[0].messages[0].content[0].source.media_type, 'image/jpeg');
  assert.match(calls[0].messages[0].content[1].text, /grilled chicken/);
  // adjust one number, then save
  await p.fill('#sheet input[name=protein_g]', '47');
  await p.click('#sheet button:has-text("Add meal")');
  const m = (await meals()).at(-1);
  assert.deepEqual([m.name, m.kcal, m.protein_g, m.carbs_g, m.fat_g, m.fiber_g, m.source], ['Chicken rice bowl', 458, 47, 56, 5.3, 5.7, 'ai']);
  assert.match(m.description, /broccoli/);
  assert.match(await p.textContent('[data-nutrient=fiber_g] .val'), /5\.7/);
  assert.ok(await p.isVisible('.list >> text=✨'));
});

test('manual meal with macros, then edit and add again', async () => {
  const p = t.page;
  await p.click('[data-action=meal-new]');
  await p.fill('#sheet input[name=name]', 'Greek yogurt');
  await p.fill('#sheet input[name=kcal]', '150');
  await p.fill('#sheet input[name=protein_g]', '15');
  await p.fill('#sheet input[name=carbs_g]', '8');
  await p.fill('#sheet input[name=fat_g]', '4');
  await p.fill('#sheet input[name=fiber_g]', '0');
  await p.click('#sheet button:has-text("Add meal")');
  assert.match(await p.textContent('[data-nutrient=protein_g] .val'), /^62/);
  await p.click('.chips [data-action=meal-repeat]:has-text("Greek yogurt")');
  assert.equal((await meals()).filter((x) => x.name === 'Greek yogurt').length, 2);
  await p.click('.list button:has-text("Greek yogurt") >> nth=0');
  await p.fill('#sheet input[name=carbs_g]', '10');
  await p.click('#sheet button:has-text("Save")');
  assert.equal((await meals()).find((x) => x.name === 'Greek yogurt').carbs_g, 10);
});

test('without an API key the sheet explains AI isn\'t set up yet', async () => {
  const t2 = await setup();
  await t2.page.goto(`${t2.url}/#fuel`);
  await t2.page.waitForSelector('[data-nutrient=kcal]');
  await t2.page.waitForTimeout(200);
  await t2.page.click('[data-action=meal-snap]');
  assert.ok(await t2.page.isVisible("#sheet >> text=AI estimates aren't set up"));
  await t2.close();
  assert.deepEqual(t.errors, []);
});
