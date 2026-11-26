/**
 * Checks the organizers' sheet before anything is imported, and returns a
 * readable list of problems keyed to sheet rows.
 */
import { FOCUS_AREAS, FUNDING_BANDS, STAGE_GROUPS } from './config.ts';
import { isBlank, isFundingBand, isStageGroup, sheetToRows, splitList, stageGroupFor, type SheetCompany } from './normalize.ts';

export const REQUIRED_COLUMNS = [
  'id',
  'name',
  'hq_city',
  'hq_state',
  'year_founded',
  'total_funding_raw',
  'stage_raw',
  'hiring_full_time',
  'hiring_summer_internship',
  'hiring_in_quarter_paid',
  'hiring_in_quarter_unpaid',
  'contact_name_title',
  'description',
] as const;

export const OPTIONAL_COLUMNS = [
  'total_funding_usd_m',
  'funding_band',
  'stage_group',
  'hiring_raw',
  'blurb',
  'focus_areas',
  'kellogg_alum_founder',
  'kellogg_founder_note',
  'booth_number',
  'website_url',
  'linkedin_company_url',
  'rep_linkedin_urls',
  'rep_past_roles',
  'logo_path',
] as const;

export interface Issue {
  /** Sheet line number (header is line 1), or 0 for whole-file problems. */
  line: number;
  id: string;
  field: string;
  message: string;
}

export interface ValidationResult {
  errors: Issue[];
  warnings: Issue[];
  companies: SheetCompany[];
}

export interface ValidateOptions {
  /** Booth numbers that exist on the map SVG. When given, every booth_number must be one of them. */
  mapBooths?: Set<string>;
  /** Launch mode: missing booth numbers, roles and links become errors instead of warnings. */
  strict?: boolean;
}

const LINKEDIN_PROFILE = 'https://www.linkedin.com/in/';
const LINKEDIN_COMPANY = 'https://www.linkedin.com/company/';
const YES_NO_BLANK = /^(|y|yes|n|no|true|false)$/i;

export function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

export function validateSheet(headers: string[], records: Record<string, string>[], opts: ValidateOptions = {}): ValidationResult {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const companies: SheetCompany[] = [];

  const missingCols = REQUIRED_COLUMNS.filter((c) => !headers.includes(c));
  for (const col of missingCols) errors.push({ line: 1, id: '', field: col, message: `Missing required column "${col}".` });
  const known = new Set<string>([...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS]);
  for (const h of headers)
    if (h && !known.has(h)) warnings.push({ line: 1, id: '', field: h, message: `Unknown column "${h}" will be ignored.` });
  if (missingCols.length) return { errors, warnings, companies };

  const seenIds = new Map<string, number>();
  const seenBooths = new Map<string, number>();

  records.forEach((rec, i) => {
    const line = i + 2;
    const id = rec.id?.trim() ?? '';
    const err = (field: string, message: string) => errors.push({ line, id, field, message });
    const warnOrErr = (field: string, message: string) =>
      (opts.strict ? errors : warnings).push({ line, id, field, message });

    if (!id) err('id', 'id is required (a lowercase slug of the name, e.g. "cardiosense").');
    else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) err('id', `id "${id}" must be lowercase letters, numbers and hyphens.`);
    else if (seenIds.has(id)) err('id', `Duplicate id "${id}" (also on line ${seenIds.get(id)}).`);
    else seenIds.set(id, line);

    if (!rec.name?.trim()) err('name', 'name is required.');
    if (!rec.hq_city?.trim()) err('hq_city', 'hq_city is required.');
    if (!/^[A-Za-z]{2}$/.test(rec.hq_state?.trim() ?? '')) err('hq_state', `hq_state "${rec.hq_state ?? ''}" must be a two-letter state code like IL.`);

    const yf = rec.year_founded?.trim() ?? '';
    if (yf && (!/^\d{4}$/.test(yf) || +yf < 1850 || +yf > new Date().getFullYear() + 1))
      err('year_founded', `year_founded "${yf}" must be a four-digit year.`);

    if (!isBlank(rec.total_funding_usd_m) && !Number.isFinite(Number(rec.total_funding_usd_m)))
      err('total_funding_usd_m', `total_funding_usd_m "${rec.total_funding_usd_m}" must be a number (USD millions) or blank.`);
    if (rec.funding_band && !isFundingBand(rec.funding_band))
      err('funding_band', `funding_band "${rec.funding_band}" must be one of: ${FUNDING_BANDS.join(', ')} (or blank to derive it).`);

    if (rec.stage_group && !isStageGroup(rec.stage_group))
      err('stage_group', `stage_group "${rec.stage_group}" must be one of: ${STAGE_GROUPS.join(', ')}.`);
    if (!rec.stage_group && !stageGroupFor(rec.stage_raw))
      err('stage_raw', `Can't work out a stage from "${rec.stage_raw ?? ''}". Fill stage_group with one of: ${STAGE_GROUPS.join(', ')}.`);

    for (const f of ['hiring_full_time', 'hiring_summer_internship', 'hiring_in_quarter_paid', 'hiring_in_quarter_unpaid'])
      if (!YES_NO_BLANK.test(rec[f]?.trim() ?? '')) err(f, `${f} must be Y or blank (got "${rec[f]}").`);
    if (rec.kellogg_alum_founder && !YES_NO_BLANK.test(rec.kellogg_alum_founder.trim()))
      err('kellogg_alum_founder', `kellogg_alum_founder must be Yes, No or blank (got "${rec.kellogg_alum_founder}").`);

    for (const tag of splitList(rec.focus_areas))
      if (!(FOCUS_AREAS as readonly string[]).includes(tag))
        err('focus_areas', `Focus area "${tag}" isn't on the approved list: ${FOCUS_AREAS.join('; ')}.`);

    if ((rec.blurb ?? '').length > 140) err('blurb', `blurb is ${rec.blurb.length} characters; keep it to 140 or fewer.`);

    if (rec.website_url && !isHttpUrl(rec.website_url)) err('website_url', `website_url "${rec.website_url}" isn't a valid web address.`);
    if (rec.linkedin_company_url && !rec.linkedin_company_url.startsWith(LINKEDIN_COMPANY))
      err('linkedin_company_url', `linkedin_company_url must start with ${LINKEDIN_COMPANY}`);

    const reps = splitList(rec.contact_name_title);
    const repUrls = splitList(rec.rep_linkedin_urls);
    if (!reps.length) warnOrErr('contact_name_title', 'No attending representative listed.');
    if (repUrls.length > reps.length)
      err('rep_linkedin_urls', `${repUrls.length} LinkedIn links but only ${reps.length} representative(s); list them in the same order, separated by ";".`);
    for (const u of repUrls)
      if (!u.startsWith(LINKEDIN_PROFILE)) err('rep_linkedin_urls', `Representative link "${u}" must start with ${LINKEDIN_PROFILE}`);

    const booth = rec.booth_number?.trim() ?? '';
    if (booth) {
      if (opts.mapBooths && !opts.mapBooths.has(booth)) err('booth_number', `Booth ${booth} isn't on the map (no shape with id "booth-${booth}").`);
      if (seenBooths.has(booth)) err('booth_number', `Booth ${booth} is also assigned on line ${seenBooths.get(booth)}.`);
      else seenBooths.set(booth, line);
    } else warnOrErr('booth_number', 'No booth number yet.');

    const hasRoles = ['hiring_full_time', 'hiring_summer_internship', 'hiring_in_quarter_paid', 'hiring_in_quarter_unpaid'].some((f) =>
      /^(y|yes|true)$/i.test(rec[f]?.trim() ?? ''),
    );
    if (!hasRoles) warnings.push({ line, id, field: 'hiring', message: 'No roles listed; the site will show "Roles not yet listed".' });
    if (!rec.website_url) warnOrErr('website_url', 'No website link.');
    if (!rec.linkedin_company_url) warnOrErr('linkedin_company_url', 'No company LinkedIn link.');
    if (!rec.description?.trim()) warnings.push({ line, id, field: 'description', message: 'No description.' });

    companies.push(sheetToRows(rec));
  });

  return { errors, warnings, companies };
}

export function formatIssues(issues: Issue[]): string {
  return issues
    .map((i) => `  ${i.line ? `line ${i.line}` : 'file'}${i.id ? ` (${i.id})` : ''} · ${i.field}: ${i.message}`)
    .join('\n');
}

/** Booth numbers from the map SVG: every element id of the form booth-<number>. */
export function boothsInSvg(svg: string): string[] {
  const ids = [...svg.matchAll(/\bid\s*=\s*["']booth-([A-Za-z0-9]+)["']/g)].map((m) => m[1]);
  return Array.from(new Set(ids));
}

/** Warnings grouped by message, e.g. "No website link. (33): articulate-labs, asp-health, …". */
export function summarizeWarnings(issues: Issue[]): string {
  const groups = new Map<string, string[]>();
  for (const i of issues) {
    const k = `${i.field}: ${i.message}`;
    groups.set(k, [...(groups.get(k) ?? []), i.id || `line ${i.line}`]);
  }
  return [...groups]
    .map(([k, ids]) => `  ${k} (${ids.length}) ${ids.length > 6 ? `${ids.slice(0, 6).join(', ')}, …` : ids.join(', ')}`)
    .join('\n');
}
