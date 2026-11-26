/**
 * Admin data update (F9). Validates the organizers' sheet and, if it is clean,
 * upserts it into Supabase. Safe to re-run any time.
 *
 *   npm run data:check                      validate only (no network)
 *   npm run data:check -- --strict          launch check: missing booths/links are errors
 *   npm run data:import                     validate, then import
 *   npm run data:import -- --prune          also remove companies no longer in the sheet
 *   npm run data:import -- --file path.csv  use another CSV (default data/companies.csv)
 *
 * The import needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env (never commit it).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { parseCsvRecords } from '../src/lib/csv.ts';
import { boothsInSvg, formatIssues, summarizeWarnings, validateSheet } from '../src/lib/validate.ts';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const csvPath = resolve(root, opt('--file') ?? 'data/companies.csv');
const mapPath = join(root, 'public/map/white-auditorium.svg');
const logoDir = join(root, 'data/logos');
const allowPath = join(root, 'data/allowed_emails.csv');

function main(): Promise<void> | void {
  if (!existsSync(csvPath)) fail(`Can't find ${csvPath}. Export the Google Sheet as CSV and save it there.`);
  const { headers, records } = parseCsvRecords(readFileSync(csvPath, 'utf8'));
  const mapBooths = new Set(boothsInSvg(readFileSync(mapPath, 'utf8')));
  const result = validateSheet(headers, records, { mapBooths, strict: flag('--strict') });

  console.log(`Checked ${records.length} companies in ${rel(csvPath)} against ${mapBooths.size} booths on the map.`);
  if (result.warnings.length) console.log(`\n${result.warnings.length} warning(s):\n${summarizeWarnings(result.warnings)}`);
  if (result.errors.length) {
    console.error(`\n✖ ${result.errors.length} error(s). Nothing was imported. Fix these in the sheet and run again:\n${formatIssues(result.errors)}`);
    process.exit(1);
  }
  console.log('\n✔ The sheet is valid.');
  if (flag('--check')) return;
  return importToSupabase(result.companies, [...mapBooths]);
}

async function importToSupabase(companies: ReturnType<typeof validateSheet>['companies'], mapBooths: string[]) {
  try {
    process.loadEnvFile(join(root, '.env'));
  } catch {
    /* .env is optional when the variables are already set */
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) fail('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env to import (see .env.example).');

  const { createClient } = await import('@supabase/supabase-js');
  const db = createClient(url!, key!, { auth: { persistSession: false } });
  const check = (what: string, error: { message: string } | null) => {
    if (error) fail(`${what} failed: ${error.message}`);
  };

  // Logos: data/logos/<id>.png|jpg|webp|svg → private "logos" bucket.
  const logos = new Map<string, string>();
  if (existsSync(logoDir)) {
    for (const file of readdirSync(logoDir)) {
      const ext = extname(file).toLowerCase();
      const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' }[ext];
      if (!type) continue;
      const id = file.slice(0, -ext.length);
      if (!companies.some((c) => c.company.id === id)) {
        console.warn(`  Skipping logo ${file}: no company with id "${id}".`);
        continue;
      }
      const { error } = await db.storage.from('logos').upload(file, readFileSync(join(logoDir, file)), { contentType: type, upsert: true });
      check(`Uploading logo ${file}`, error);
      logos.set(id, file);
    }
  }

  const rows = companies.map((c) => ({ ...c.company, logo_path: logos.get(c.company.id) ?? c.company.logo_path, updated_at: new Date().toISOString() }));
  check('Saving companies', (await db.from('companies').upsert(rows, { onConflict: 'id' })).error);

  const ids = rows.map((r) => r.id);
  check('Clearing old representatives', (await db.from('representatives').delete().in('company_id', ids)).error);
  const reps = companies.flatMap((c) => c.reps);
  if (reps.length) check('Saving representatives', (await db.from('representatives').insert(reps)).error);

  // Booths: one row per shape on the map; assignments come from the sheet.
  const assigned = new Map(companies.filter((c) => c.boothNumber).map((c) => [c.boothNumber!, c.company.id]));
  check('Clearing booth assignments', (await db.from('booths').update({ company_id: null }).not('company_id', 'is', null)).error);
  const booths = mapBooths.map((b) => ({ booth_number: b, map_shape_id: `booth-${b}`, company_id: assigned.get(b) ?? null }));
  check('Saving booths', (await db.from('booths').upsert(booths, { onConflict: 'booth_number' })).error);
  const staleBooths = (await db.from('booths').select('booth_number')).data?.map((b) => b.booth_number).filter((b) => !mapBooths.includes(b)) ?? [];
  if (staleBooths.length) check('Removing booths no longer on the map', (await db.from('booths').delete().in('booth_number', staleBooths)).error);

  // Companies in the database but not in the sheet.
  const { data: existing } = await db.from('companies').select('id');
  const extra = (existing ?? []).map((r) => r.id as string).filter((id) => !ids.includes(id));
  if (extra.length && flag('--prune')) {
    check('Removing companies not in the sheet', (await db.from('companies').delete().in('id', extra)).error);
    console.log(`  Removed ${extra.length} companies no longer in the sheet: ${extra.join(', ')}`);
  } else if (extra.length) {
    console.warn(`  ${extra.length} companies are in the database but not in the sheet (${extra.join(', ')}). Re-run with --prune to remove them.`);
  }

  // Optional: sync the allow list from data/allowed_emails.csv (kind,value,note). Adds only.
  if (existsSync(allowPath)) {
    const { records } = parseCsvRecords(readFileSync(allowPath, 'utf8'));
    const allow = records
      .filter((r) => r.kind === 'domain' || r.kind === 'email')
      .map((r) => ({ kind: r.kind, value: r.value.toLowerCase().replace(/^@/, ''), note: r.note || null }));
    if (allow.length) check('Saving allow list', (await db.from('allowed_emails').upsert(allow, { onConflict: 'value' })).error);
    console.log(`  Allow list: ${allow.length} entries synced from ${rel(allowPath)}.`);
  }

  check('Recording import time', (await db.from('import_runs').insert({ company_count: rows.length })).error);
  console.log(`\n✔ Imported ${rows.length} companies, ${reps.length} representatives, ${booths.length} booths (${assigned.size} assigned), ${logos.size} logos.`);
}

function rel(p: string) {
  return p.startsWith(root) ? p.slice(root.length + 1) : p;
}

function fail(msg: string): never {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

await main();
