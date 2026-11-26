import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { root } from './helpers.ts';

const css = readFileSync(resolve(root, 'src/index.css'), 'utf8');
function tokens(block: string) {
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
}
const light = tokens(css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-color-scheme: dark)')));
const dark = { ...light, ...tokens(css.slice(css.indexOf('@media (prefers-color-scheme: dark)'), css.indexOf('@theme inline'))) };

function lum(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// [text, background] pairs used for normal-size text across the site.
const PAIRS = [
  ['ink', 'bg'], ['ink', 'surface'], ['muted', 'bg'], ['muted', 'surface'], ['muted', 'surface-2'],
  ['brand-ink', 'surface'], ['brand-ink', 'bg'], ['brand-ink', 'brand-soft'], ['brand-ink', 'tint-lavender'], ['on-brand', 'brand'], ['on-banner', 'banner'],
  ['role-ft-ink', 'role-ft-bg'], ['role-su-ink', 'role-su-bg'], ['role-ip-ink', 'role-ip-bg'], ['role-iu-ink', 'role-iu-bg'],
];

describe('WCAG AA text contrast (4.5:1)', () => {
  for (const [name, t] of [['light', light], ['dark', dark]] as const)
    it(`${name} theme`, () => {
      const fails = PAIRS.filter(([fg, bg]) => ratio(t[fg], t[bg]) < 4.5).map(([fg, bg]) => `${fg} on ${bg}: ${ratio(t[fg], t[bg]).toFixed(2)}`);
      expect(fails).toEqual([]);
    });
});
