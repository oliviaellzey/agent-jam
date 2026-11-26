import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.mjs';

// Accessibility guard: every visible control has a name, every field a label, and
// text meets WCAG AA contrast against its background, on every screen, in both themes.
let t;
before(async () => {
  t = await setup();
  await t.page.goto(`${t.url}/#today`);
  await t.page.waitForSelector('[data-dashboard]');
  await t.page.evaluate(async () => { const { store } = await import('/js/data.js'); const { loadDemoData } = await import('/js/demo.js'); loadDemoData(store, { weeks: 6 }); await store.flush(); });
});
after(() => t.close());

const routes = ['#today', '#summary', '#train', '#log', '#history', '#exercise', '#exercise/15', '#templates', '#templates/1', '#fuel', '#recover/sleep', '#recover/weight', '#recover/measure', '#settings', '#settings/exercises'];

for (const theme of ['dark', 'light']) {
  test(`labels and contrast: ${theme} theme`, async () => {
    const p = t.page;
    const issues = [];
    for (const r of routes) {
      await p.goto(`${t.url}/${r}`);
      await p.waitForTimeout(100);
      await p.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
      await p.waitForTimeout(450); // let background transitions finish
      const found = await p.evaluate(() => {
      const out = [];
      const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.title || el.value || '').trim();
      document.querySelectorAll('button, a[href], [role=button]').forEach((el) => { if (el.offsetParent && !name(el)) out.push(`unnamed ${el.tagName} ${el.outerHTML.slice(0, 80)}`); });
      document.querySelectorAll('input:not([type=hidden]), select, textarea').forEach((el) => {
        if (!el.offsetParent && el.type !== 'radio' && el.type !== 'checkbox') return;
        const labelled = el.getAttribute('aria-label') || el.closest('label') || (el.id && document.querySelector(`label[for="${el.id}"]`));
        if (!labelled) out.push(`unlabelled ${el.tagName} ${el.outerHTML.slice(0, 80)}`);
      });
      // contrast of visible text vs its card/page background
      const parse = (c) => { const m = c.match(/[\d.]+/g); return m ? m.slice(0, 4).map(Number) : null; };
      const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const bgOf = (el) => { while (el) { const c = parse(getComputedStyle(el).backgroundColor); if (c && (c[3] === undefined || c[3] > 0.9)) return c; el = el.parentElement; } return [0, 0, 0]; };
      const seen = new Set();
      document.querySelectorAll('#view *, .tabs a, .top *').forEach((el) => {
        if (!el.offsetParent || !el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.6 || el.closest('[disabled],[aria-disabled=true]') || el.matches('::placeholder')) return;
        const fg = parse(cs.color); const bg = bgOf(el);
        const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
        const ratio = (a + 0.05) / (b + 0.05);
        const size = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight, 10) >= 600;
        const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
        const key = `${cs.color}|${cs.backgroundColor}|${el.className}`;
        if (ratio < need && !seen.has(key)) { seen.add(key); out.push(`contrast ${ratio.toFixed(2)} < ${need}: "${el.textContent.trim().slice(0, 30)}" (${el.tagName}.${el.className})`); }
      });
      return out;
    });
      for (const f of found) issues.push(`${r}: ${f}`);
    }
    assert.deepEqual([...new Set(issues)], []);
  });
}
