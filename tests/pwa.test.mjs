import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const site = path.resolve('site');

test('the service worker caches every script and the manifest is complete', () => {
  const sw = fs.readFileSync(path.join(site, 'sw.js'), 'utf8');
  const files = ['js', 'js/views'].flatMap((d) => fs.readdirSync(path.join(site, d)).filter((f) => f.endsWith('.js')).map((f) => `/${d}/${f}`));
  const missing = files.filter((f) => !sw.includes(`'${f}'`));
  assert.deepEqual(missing, [], 'add these to ASSETS in site/sw.js (and bump CACHE)');
  const m = JSON.parse(fs.readFileSync(path.join(site, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.display, 'standalone');
  assert.ok(m.icons.some((i) => i.sizes === '512x512'));
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(site, i.src)), i.src);
});
