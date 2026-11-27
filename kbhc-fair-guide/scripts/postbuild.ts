/**
 * After `vite build`: (1) fail the build if any company data leaked into the
 * public files, and (2) only when SPA_404=1 (GitHub Pages), copy index.html to
 * 404.html so deep links work there. Cloudflare Pages and Netlify route every
 * path to index.html themselves; on Cloudflare a 404.html would turn that off.
 */
import { copyFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseCsvRecords } from '../src/lib/csv.ts';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
if (process.env.SPA_404 === '1') copyFileSync(join(dist, 'index.html'), join(dist, '404.html'));

const files: string[] = [];
const walk = (d: string) => readdirSync(d).forEach((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : files.push(join(d, f))));
walk(dist);
const text = files.filter((f) => /\.(js|html|css|json|txt|csv|webmanifest)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');

const { records } = parseCsvRecords(readFileSync(join(root, 'data/companies.csv'), 'utf8'));
const needles = records.flatMap((r) => [r.description?.slice(0, 60), r.contact_name_title?.split(',')[0]]).filter((s): s is string => !!s && s.length > 8);
const leaks = needles.filter((n) => text.includes(n));
if (leaks.length) {
  console.error(`✖ Company data found in the public build (${leaks.length} matches), e.g. "${leaks[0]}". Do not bundle data/.`);
  process.exit(1);
}
console.log(`✔ Build checked: no company data in ${files.length} public files.${process.env.SPA_404 === '1' ? ' 404.html written.' : ''}`);
