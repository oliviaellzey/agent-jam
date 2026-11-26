/**
 * Link checker: every website and LinkedIn URL in the sheet.
 *   npm run data:links [-- --file path.csv]
 * LinkedIn blocks automated requests (status 999), so those links are checked
 * for the right format and reported as "needs a manual click" rather than broken.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsvRecords } from '../src/lib/csv.ts';
import { splitList } from '../src/lib/normalize.ts';

const root = resolve(import.meta.dirname, '..');
const i = process.argv.indexOf('--file');
const file = resolve(root, i > 0 ? process.argv[i + 1] : 'data/companies.csv');
const { records } = parseCsvRecords(readFileSync(file, 'utf8'));

interface Link {
  id: string;
  field: string;
  url: string;
}
const links: Link[] = records.flatMap((r) => [
  ...(r.website_url ? [{ id: r.id, field: 'website_url', url: r.website_url }] : []),
  ...(r.linkedin_company_url ? [{ id: r.id, field: 'linkedin_company_url', url: r.linkedin_company_url }] : []),
  ...splitList(r.rep_linkedin_urls).map((url) => ({ id: r.id, field: 'rep_linkedin_urls', url })),
]);

async function check(l: Link): Promise<{ ok: boolean; manual?: boolean; detail: string }> {
  try {
    const res = await fetch(l.url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (link check)' } });
    if (res.status === 999 || (new URL(l.url).hostname.endsWith('linkedin.com') && [403, 429].includes(res.status)))
      return { ok: true, manual: true, detail: 'LinkedIn blocks automated checks; click once by hand' };
    return { ok: res.ok, detail: `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, detail: (e as Error).message };
  }
}

const results = [];
for (let k = 0; k < links.length; k += 8) results.push(...(await Promise.all(links.slice(k, k + 8).map(async (l) => ({ ...l, ...(await check(l)) })))));

const broken = results.filter((r) => !r.ok);
const manual = results.filter((r) => r.manual);
console.log(`Checked ${results.length} links from ${records.length} companies.`);
if (manual.length) console.log(`\n${manual.length} LinkedIn link(s) to click by hand:\n` + manual.map((r) => `  ${r.id} · ${r.url}`).join('\n'));
if (broken.length) {
  console.error(`\n✖ ${broken.length} broken link(s):\n` + broken.map((r) => `  ${r.id} · ${r.field}: ${r.url} (${r.detail})`).join('\n'));
  process.exit(1);
}
console.log('\n✔ No broken links.');
