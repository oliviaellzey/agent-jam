// Fuel tab: water (oz) and meals with calories and protein.
import { store } from '../data.js';
import { esc, bar, openSheet, closeSheet, toast, num, fmtDate, DAYS } from '../ui.js';
import { today, weekStart, weekday } from '../dates.js';
import { waterOn, proteinOn, kcalOn, weekPoints, POINTS } from '../points.js';
import { render as rerender } from '../app.js';

export const GLASS_OZ = 8;
const glassesToGo = (oz) => { const n = Math.ceil(Math.max(0, oz) / GLASS_OZ); return `${n} glass${n === 1 ? '' : 'es'} to go`; };
export { glassesToGo };

export function addWater(oz) {
  const t = today();
  const next = Math.max(0, waterOn(store.t, t) + oz);
  store.upsertByDate('water', t, { oz: next });
  const goal = store.profile().water_oz;
  if (oz > 0 && next >= goal && next - oz < goal) toast('💧 Water goal hit · +20 pts'); else if (oz > 0) toast(`+${oz} oz water`);
}

export function render() {
  const t = today();
  const p = store.profile();
  const water = waterOn(store.t, t);
  const protein = proteinOn(store.t, t);
  const kcal = kcalOn(store.t, t);
  const meals = store.t.meals.filter((m) => m.date === t).sort((a, b) => a.id - b.id);
  const glasses = Math.ceil(p.water_oz / GLASS_OZ);
  const recent = [...new Map([...store.t.meals].sort((a, b) => a.id - b.id).map((m) => [m.name.toLowerCase(), m])).values()].reverse().slice(0, 6);
  const w = weekPoints(store.t, p, weekStart(t), t);
  return `
  <h2 class="section-title">Water <small>today</small></h2>
  <div class="card">
    <div class="metric"><span class="big num">${Math.round(water)}</span><span class="of">/ ${p.water_oz} oz</span>${water >= p.water_oz ? '<span class="won" style="margin-left:auto">✓ Goal hit</span>' : ''}</div>
    <div style="margin-top:12px">${bar(water, p.water_oz, 'var(--water)', 'Water today')}</div>
    <div class="glasses" aria-hidden="true">${Array.from({ length: glasses }, (_, i) => `<i class="${i < Math.floor(water / GLASS_OZ) ? 'on' : ''}"></i>`).join('')}</div>
    <div class="small muted" style="margin-top:6px">Each glass is ${GLASS_OZ} oz${water < p.water_oz ? ` · ${glassesToGo(p.water_oz - water)}` : ''}</div>
    <div class="btn-row">
      <button class="btn" data-action="water" data-oz="-8" ${water ? '' : 'disabled'} aria-label="Remove 8 oz">−</button>
      <button class="btn" data-action="water" data-oz="8">+8 oz</button>
      <button class="btn" data-action="water" data-oz="16">+16 oz</button>
    </div>
  </div>
  <h2 class="section-title">Food <small>today</small></h2>
  <div class="card">
    <div class="goal-line"><div class="head"><span class="name"><span class="dot" style="background:var(--food)"></span>Protein</span><span class="val num">${Math.round(protein)} <span class="of">/ ${p.protein_g} g</span></span></div>${bar(protein, p.protein_g, 'var(--food)', 'Protein today')}</div>
    <div class="goal-line"><div class="head"><span class="name"><span class="dot" style="background:var(--text-2)"></span>Calories</span><span class="val num">${Math.round(kcal)} <span class="of">/ ${p.calories_kcal}</span></span></div>${bar(kcal, p.calories_kcal, 'var(--text-2)', 'Calories today')}</div>
    <div class="btn-row"><button class="btn primary" data-action="meal-new">+ Add meal</button></div>
    ${recent.length ? `<div class="small muted" style="margin-top:12px">Add again:</div><div class="chips plain wrap">${recent.map((m) => `<button class="chip" data-action="meal-repeat" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</div>` : ''}
  </div>
  ${meals.length ? `<ul class="list">${meals.map((m) => `<li><button class="item" data-action="meal-edit" data-id="${m.id}">
    <span class="ico" aria-hidden="true">🍽️</span><span class="grow"><div class="title">${esc(m.name)}</div><div class="sub">${esc(m.slot)} · ${Math.round(m.kcal)} kcal · ${Math.round(m.protein_g)} g protein</div></span></button></li>`).join('')}</ul>`
    : '<div class="empty">No meals logged today. Tap <b>Add meal</b> to log one.</div>'}
  <h2 class="section-title">This week</h2>
  <div class="card">
    <div class="checks">
      <span></span>${w.days.map((d) => `<span class="h">${DAYS[weekday(d.date)][0]}</span>`).join('')}
      <span class="k">Water</span>${w.days.map((d) => `<span class="c${d.waterHit ? ' on' : ''}" style="${d.waterHit ? 'background:var(--water)' : ''}" title="${fmtDate(d.date)}: ${Math.round(d.water)} oz">${d.waterHit ? '✓' : ''}<span class="sr-only">${fmtDate(d.date)} water ${d.waterHit ? 'goal hit' : 'not hit'}</span></span>`).join('')}
      <span class="k">Protein</span>${w.days.map((d) => `<span class="c${d.proteinHit ? ' on' : ''}" style="${d.proteinHit ? 'background:var(--food)' : ''}" title="${fmtDate(d.date)}: ${Math.round(d.protein)} g">${d.proteinHit ? '✓' : ''}<span class="sr-only">${fmtDate(d.date)} protein ${d.proteinHit ? 'goal hit' : 'not hit'}</span></span>`).join('')}
    </div>
    <p class="small muted" style="margin:12px 0 0">Each day you hit a goal earns ${POINTS.dailyGoal} points.</p>
  </div>`;
}

function mealSheet(m = null) {
  const hour = new Date().getHours();
  const slot = m?.slot || (hour < 11 ? 'Breakfast' : hour < 15 ? 'Lunch' : hour < 21 ? 'Dinner' : 'Snack');
  openSheet(m ? 'Edit meal' : 'Add meal', `<form class="form" data-form="meal">
    <label>What did you eat?<input name="name" required maxlength="80" value="${esc(m?.name || '')}" placeholder="e.g. Chicken rice bowl" autocomplete="off"></label>
    <div class="two">
      <label>Calories<input type="number" name="kcal" min="0" max="10000" inputmode="numeric" value="${esc(m?.kcal ?? '')}"></label>
      <label>Protein (g)<input type="number" name="protein_g" min="0" max="500" inputmode="numeric" value="${esc(m?.protein_g ?? '')}"></label>
    </div>
    <label>Meal<select name="slot">${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((s) => `<option ${s === slot ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <div class="form-error" role="alert"></div>
    <button class="btn primary block">${m ? 'Save' : 'Add meal'}</button>
    ${m ? `<button type="button" class="btn danger block" data-action="meal-delete" data-id="${m.id}">Delete meal</button>` : ''}
  </form>`, {
    meal: (f) => {
      const data = { name: f.name, kcal: num(f.kcal), protein_g: num(f.protein_g), slot: f.slot };
      if (m) store.update('meals', m.id, data); else store.insert('meals', { date: today(), ...data });
      toast(m ? 'Meal saved' : 'Meal added');
      rerender();
      return null;
    },
  });
}

export const actions = {
  water: (el) => { addWater(Number(el.dataset.oz)); rerender(); },
  'meal-new': () => mealSheet(),
  'meal-edit': (el) => mealSheet(store.get('meals', el.dataset.id)),
  'meal-repeat': (el) => {
    const m = store.get('meals', el.dataset.id);
    store.insert('meals', { date: today(), name: m.name, kcal: m.kcal, protein_g: m.protein_g, slot: m.slot });
    toast(`Added ${m.name}`); rerender();
  },
  'meal-delete': (el) => { store.remove('meals', Number(el.dataset.id)); closeSheet(); toast('Meal deleted'); rerender(); },
};
