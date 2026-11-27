// Fuel tab: hydration (oz), daily nutrition goals (calories, protein, carbs, fat,
// fiber), and meals: logged by hand or estimated by AI from a photo and/or description.
import { store } from '../data.js';
import { esc, bar, openSheet, closeSheet, toast, num, fmtDate, DAYS, $ } from '../ui.js';
import { today, weekStart, weekday } from '../dates.js';
import { waterOn, nutritionOn, weekPoints, POINTS } from '../points.js';
import { render as rerender } from '../app.js';

export const GLASS_OZ = 8;
export const glassesToGo = (oz) => { const n = Math.ceil(Math.max(0, oz) / GLASS_OZ); return `${n} glass${n === 1 ? '' : 'es'} to go`; };

// [key, label, unit, colour, profile goal key]
export const NUTRIENTS = [
  ['kcal', 'Calories', 'kcal', 'var(--text-2)', 'calories_kcal'],
  ['protein_g', 'Protein', 'g', 'var(--food)', 'protein_g'],
  ['carbs_g', 'Carbs', 'g', 'var(--c-weight)', 'carbs_g'],
  ['fat_g', 'Fat', 'g', 'var(--c-feel)', 'fat_g'],
  ['fiber_g', 'Fiber', 'g', 'var(--c-hrv)', 'fiber_g'],
];

const ai = { configured: null };
export function init() {
  // Checked in the background so start-up never waits on the network.
  fetch('/api/meal-estimate', { cache: 'no-store' }).then((r) => r.json()).then((d) => { ai.configured = d.configured === true; })
    .catch(() => { ai.configured = false; });
}

export function addWater(oz) {
  const t = today();
  const next = Math.max(0, waterOn(store.t, t) + oz);
  store.upsertByDate('water', t, { oz: next });
  const goal = store.profile().water_oz;
  if (oz > 0 && next >= goal && next - oz < goal) toast('💧 Hydration goal hit · +20 pts'); else if (oz > 0) toast(`+${oz} oz water`);
}

const r1 = (x) => Math.round(x * 10) / 10;
const macroLine = (m) => `${Math.round(m.kcal || 0)} kcal · P ${r1(m.protein_g || 0)} · C ${r1(m.carbs_g || 0)} · F ${r1(m.fat_g || 0)} · Fiber ${r1(m.fiber_g || 0)} g`;

export function render() {
  const t = today();
  const p = store.profile();
  const water = waterOn(store.t, t);
  const totals = nutritionOn(store.t, t);
  const meals = store.t.meals.filter((m) => m.date === t).sort((a, b) => a.id - b.id);
  const glasses = Math.ceil(p.water_oz / GLASS_OZ);
  const recent = [...new Map([...store.t.meals].sort((a, b) => a.id - b.id).map((m) => [m.name.toLowerCase(), m])).values()].reverse().slice(0, 6);
  const w = weekPoints(store.t, p, weekStart(t), t);
  return `
  <h2 class="section-title">Hydration <small>today</small></h2>
  <div class="card">
    <div class="metric"><span class="big num">${Math.round(water)}</span><span class="of">/ ${p.water_oz} oz</span>${water >= p.water_oz ? '<span class="won" style="margin-left:auto">✓ Goal hit</span>' : ''}</div>
    <div style="margin-top:12px">${bar(water, p.water_oz, 'var(--water)', 'Hydration today')}</div>
    <div class="glasses" aria-hidden="true">${Array.from({ length: glasses }, (_, i) => `<i class="${i < Math.floor(water / GLASS_OZ) ? 'on' : ''}"></i>`).join('')}</div>
    <div class="small muted" style="margin-top:6px">Each glass is ${GLASS_OZ} oz${water < p.water_oz ? ` · ${glassesToGo(p.water_oz - water)}` : ''}</div>
    <div class="btn-row">
      <button class="btn" data-action="water" data-oz="-8" ${water ? '' : 'disabled'} aria-label="Remove 8 oz">−</button>
      <button class="btn" data-action="water" data-oz="8">+8 oz</button>
      <button class="btn" data-action="water" data-oz="16">+16 oz</button>
    </div>
  </div>

  <h2 class="section-title">Nutrition <small>today</small></h2>
  <div class="card">
    ${NUTRIENTS.map(([k, label, unit, color, goalKey]) => {
      const v = totals[k];
      const goal = p[goalKey];
      const left = goal - v;
      return `<div class="goal-line" data-nutrient="${k}"><div class="head"><span class="name"><span class="dot" style="background:${color}"></span>${label}</span><span class="val num">${k === 'kcal' ? Math.round(v) : r1(v)} <span class="of">/ ${goal}${unit === 'g' ? ' g' : ''}</span></span></div>
        ${bar(v, goal, color, `${label} today`)}<div class="small muted">${left > 0 ? `${k === 'kcal' ? Math.round(left) : r1(left)} ${unit} left` : left === 0 ? 'Goal reached' : `${k === 'kcal' ? Math.round(-left) : r1(-left)} ${unit} over`}</div></div>`;
    }).join('')}
    <div class="btn-row">
      <button class="btn primary" data-action="meal-snap">📷 Snap a meal</button>
      <button class="btn" data-action="meal-new">+ Add manually</button>
    </div>
    ${recent.length ? `<div class="small muted" style="margin-top:12px">Add again:</div><div class="chips plain wrap">${recent.map((m) => `<button class="chip" data-action="meal-repeat" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div>` : ''}
  </div>
  ${meals.length ? `<ul class="list">${meals.map((m) => `<li><button class="item" data-action="meal-edit" data-id="${m.id}">
    <span class="ico" aria-hidden="true">${m.source === 'ai' ? '✨' : '🍽️'}</span><span class="grow"><div class="title">${esc(m.name)}</div><div class="sub">${esc(m.slot)} · ${macroLine(m)}</div></span></button></li>`).join('')}</ul>`
    : '<div class="empty">No meals logged today. Tap <b>Snap a meal</b> to estimate one from a photo, or add it manually.</div>'}

  <h2 class="section-title">This week</h2>
  <div class="card">
    <div class="checks">
      <span></span>${w.days.map((d) => `<span class="h">${DAYS[weekday(d.date)][0]}</span>`).join('')}
      <span class="k">Water</span>${w.days.map((d) => `<span class="c${d.waterHit ? ' on' : ''}" style="${d.waterHit ? 'background:var(--water)' : ''}" title="${fmtDate(d.date)}: ${Math.round(d.water)} oz">${d.waterHit ? '✓' : ''}<span class="sr-only">${fmtDate(d.date)} hydration ${d.waterHit ? 'goal hit' : 'not hit'}</span></span>`).join('')}
      <span class="k">Protein</span>${w.days.map((d) => `<span class="c${d.proteinHit ? ' on' : ''}" style="${d.proteinHit ? 'background:var(--food)' : ''}" title="${fmtDate(d.date)}: ${Math.round(d.protein)} g">${d.proteinHit ? '✓' : ''}<span class="sr-only">${fmtDate(d.date)} protein ${d.proteinHit ? 'goal hit' : 'not hit'}</span></span>`).join('')}
    </div>
    <p class="small muted" style="margin:12px 0 0">Each day you hit your hydration or protein goal earns ${POINTS.dailyGoal} points.</p>
  </div>`;
}

// ---- photo → small JPEG (keeps uploads quick and well under size limits) ----
export function shrinkImage(file, maxSide = 1024, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const dataUrl = c.toDataURL('image/jpeg', quality);
      resolve({ dataUrl, media_type: 'image/jpeg', data: dataUrl.split(',')[1] });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Couldn\'t read that photo. Try a JPEG or PNG.')); };
    img.src = url;
  });
}

let photo = null; // { dataUrl, media_type, data } for the open sheet

function mealSheet(m = null, { snap = false } = {}) {
  photo = null;
  const hour = new Date().getHours();
  const slot = m?.slot || (hour < 11 ? 'Breakfast' : hour < 15 ? 'Lunch' : hour < 21 ? 'Dinner' : 'Snack');
  const showAi = !m;
  const aiBlock = !showAi ? '' : ai.configured === false
    ? `<div class="panel small muted">✨ AI estimates aren't set up on this site yet. Once an Anthropic API key is added in your site's hosting settings (see the README), you can snap a photo here and the numbers fill in automatically.</div>`
    : `<div class="panel ai-box">
        <div class="k-label">✨ Estimate with AI</div>
        <label class="photo-pick${snap ? ' big' : ''}"><input type="file" accept="image/*" data-meal-photo hidden><span id="photo-preview">📷 Add a photo</span></label>
        <label>Describe it (optional, helps accuracy)<textarea name="description" maxlength="1000" placeholder="e.g. grilled chicken, 1 cup rice, broccoli with olive oil">${esc(m?.description || '')}</textarea></label>
        <button type="button" class="btn block" data-action="meal-estimate">Estimate nutrition</button>
        <div id="ai-result" class="small" role="status" aria-live="polite"></div>
      </div>`;
  openSheet(m ? 'Edit meal' : snap ? 'Snap a meal' : 'Add meal', `<form class="form" data-form="meal">
    ${aiBlock}
    <label>What did you eat?<input name="name" required maxlength="80" value="${esc(m?.name || '')}" placeholder="e.g. Chicken rice bowl" autocomplete="off"></label>
    <div class="macro-grid">
      <label>Calories<input type="number" name="kcal" min="0" max="10000" inputmode="numeric" value="${esc(m?.kcal ?? '')}"></label>
      <label>Protein (g)<input type="number" name="protein_g" min="0" max="500" step="0.1" inputmode="decimal" value="${esc(m?.protein_g ?? '')}"></label>
      <label>Carbs (g)<input type="number" name="carbs_g" min="0" max="1500" step="0.1" inputmode="decimal" value="${esc(m?.carbs_g ?? '')}"></label>
      <label>Fat (g)<input type="number" name="fat_g" min="0" max="500" step="0.1" inputmode="decimal" value="${esc(m?.fat_g ?? '')}"></label>
      <label>Fiber (g)<input type="number" name="fiber_g" min="0" max="200" step="0.1" inputmode="decimal" value="${esc(m?.fiber_g ?? '')}"></label>
      <label>Meal<select name="slot">${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((s) => `<option ${s === slot ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    </div>
    <input type="hidden" name="source" value="${m?.source || 'manual'}">
    ${m?.description ? `<p class="small muted" style="margin:0">Description: ${esc(m.description)}</p>` : ''}
    <div class="form-error" role="alert"></div>
    <button class="btn primary block">${m ? 'Save' : 'Add meal'}</button>
    ${m ? `<button type="button" class="btn danger block" data-action="meal-delete" data-id="${m.id}">Delete meal</button>` : ''}
  </form>`, {
    meal: (f) => {
      const data = { name: f.name, kcal: num(f.kcal), protein_g: num(f.protein_g), carbs_g: num(f.carbs_g), fat_g: num(f.fat_g), fiber_g: num(f.fiber_g), slot: f.slot, source: f.source };
      if (f.description != null && !m) data.description = f.description;
      if (m) store.update('meals', m.id, data); else store.insert('meals', { date: today(), ...data });
      photo = null;
      toast(m ? 'Meal saved' : 'Meal added');
      rerender();
      return null;
    },
  });
}

document.addEventListener('change', async (e) => {
  if (!e.target.matches('[data-meal-photo]')) return;
  const file = e.target.files[0];
  if (!file) return;
  try {
    photo = await shrinkImage(file);
    $('#photo-preview').innerHTML = `<img src="${photo.dataUrl}" alt="Your meal photo"><span class="small">Tap to change</span>`;
  } catch (err) { toast(err.message); }
});

async function estimate(btn) {
  const form = btn.closest('form');
  const description = form.elements.description.value.trim();
  const out = $('#ai-result');
  if (!photo && !description) { out.textContent = 'Add a photo or a description first.'; return; }
  btn.disabled = true;
  btn.textContent = 'Estimating…';
  out.textContent = '';
  try {
    const r = await fetch('/api/meal-estimate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description, image: photo ? { media_type: photo.media_type, data: photo.data } : undefined }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'The estimate failed. Try again.');
    const e = data.estimate;
    const set = (k, v) => { form.elements[k].value = v; };
    if (!form.elements.name.value) set('name', e.name);
    for (const k of ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g']) set(k, e[k]);
    set('source', 'ai');
    out.innerHTML = `<div class="ai-items">${e.items.map((i) => `<div><b>${esc(i.name)}</b> <span class="muted">${esc(i.portion)}</span><span class="num">${Math.round(i.kcal)} kcal</span></div>`).join('')}</div>
      <p class="muted" style="margin:6px 0 0">Confidence: <b>${esc(e.confidence)}</b>${e.notes ? ` · ${esc(e.notes.replace(/[.\s]+$/, ''))}` : ''}. These are estimates: adjust any number before saving.</p>`;
  } catch (err) {
    out.innerHTML = `<span class="form-error">${esc(err.message)}</span>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Estimate again';
  }
}

export const actions = {
  water: (el) => { addWater(Number(el.dataset.oz)); rerender(); },
  'meal-new': () => mealSheet(),
  'meal-snap': () => mealSheet(null, { snap: true }),
  'meal-estimate': (el) => estimate(el),
  'meal-edit': (el) => mealSheet(store.get('meals', el.dataset.id)),
  'meal-repeat': (el) => {
    const m = store.get('meals', el.dataset.id);
    store.insert('meals', { date: today(), name: m.name, kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, fiber_g: m.fiber_g, slot: m.slot, source: m.source, description: m.description });
    toast(`Added ${m.name}`); rerender();
  },
  'meal-delete': (el) => { store.remove('meals', Number(el.dataset.id)); closeSheet(); toast('Meal deleted'); rerender(); },
};
