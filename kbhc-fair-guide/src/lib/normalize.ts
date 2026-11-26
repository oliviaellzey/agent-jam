/**
 * Turn the organizers' sheet into clean records, and database rows into the
 * shape the UI uses. Shared by the import script, the demo backend and the
 * Supabase backend so there is one source of truth for cleaning rules.
 */
import {
  FUNDING_BANDS,
  ROLES,
  STAGE_GROUPS,
  type FundingBand,
  type Role,
  type StageGroup,
} from './config.ts';
import type { Company, Representative } from './types.ts';

/** Columns of the companies table in Supabase (snake_case, as stored). */
export interface CompanyRow {
  id: string;
  name: string;
  hq_city: string;
  hq_state: string;
  year_founded: number | null;
  total_funding_raw: string | null;
  total_funding_usd_m: number | null;
  funding_band: FundingBand;
  stage_raw: string | null;
  stage_group: StageGroup;
  hiring_full_time: boolean;
  hiring_summer_internship: boolean;
  hiring_in_quarter_paid: boolean;
  hiring_in_quarter_unpaid: boolean;
  description: string | null;
  blurb: string | null;
  focus_areas: string[];
  kellogg_alum_founder: boolean | null;
  kellogg_founder_note: string | null;
  website_url: string | null;
  linkedin_company_url: string | null;
  logo_path: string | null;
}

export interface RepRow {
  company_id: string;
  position: number;
  name: string;
  title: string | null;
  past_roles: string | null;
  linkedin_url: string | null;
}

export interface SheetCompany {
  company: CompanyRow;
  reps: RepRow[];
  boothNumber: string | null;
}

const EMPTY = new Set(['', 'n/a', 'na', 'undisclosed', 'unknown', 'tbd', 'none', '-']);
export const isBlank = (v: string | null | undefined) => v == null || EMPTY.has(v.trim().toLowerCase());

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** "$5.8M" → 5.8, "$15 M" → 15, "$2.5B" → 2500, "$400K" → 0.4. Market caps and blanks → null. */
export function parseFundingUsdM(raw: string | null | undefined): number | null {
  if (isBlank(raw) || /market\s*cap/i.test(raw!)) return null;
  const m = raw!.replace(/,/g, '').match(/\$?\s*(\d+(?:\.\d+)?)\s*([kmb])?/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const unit = (m[2] ?? 'm').toLowerCase();
  const value = unit === 'b' ? n * 1000 : unit === 'k' ? n / 1000 : n;
  return Math.round(value * 1000) / 1000;
}

export function fundingBandFor(usdM: number | null): FundingBand {
  if (usdM == null) return 'Undisclosed';
  if (usdM < 1) return '<$1M';
  if (usdM < 10) return '$1M-$10M';
  if (usdM < 50) return '$10M-$50M';
  return '$50M+';
}

export function formatUsdM(usdM: number): string {
  if (usdM >= 1000) return `$${trimNum(usdM / 1000)}B`;
  if (usdM < 1) return `$${trimNum(usdM * 1000)}K`;
  return `$${trimNum(usdM)}M`;
}
const trimNum = (n: number) => (Math.round(n * 10) / 10).toString();

export function fundingDisplay(raw: string | null, usdM: number | null): string {
  if (usdM != null) return formatUsdM(usdM);
  if (raw && /market\s*cap/i.test(raw)) {
    const m = raw.match(/\$\s*[\d.,]+\s*[kmb]?/i);
    return m ? `Market cap ${m[0].replace(/\s+/g, '')}` : raw;
  }
  return '';
}

export function stageGroupFor(raw: string | null | undefined): StageGroup | null {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s) return null;
  if (/pre[-\s]?seed/.test(s)) return 'Pre-Seed';
  if (/\bseed\b/.test(s)) return 'Seed';
  if (/series\s*a\b/.test(s)) return 'Series A';
  if (/series\s*[b-z]/.test(s)) return 'Series B+';
  if (/accelerator|incubator/.test(s)) return 'Accelerator / Incubator';
  if (/public|ipo|nasdaq|nyse/.test(s)) return 'Public';
  if (/growth/.test(s)) return 'Growth';
  if (/early/.test(s)) return 'Early Stage (unspecified)';
  if (/private/.test(s)) return 'Privately Held (unspecified)';
  return null;
}

export function isStageGroup(v: string): v is StageGroup {
  return (STAGE_GROUPS as readonly string[]).includes(v);
}
export function isFundingBand(v: string): v is FundingBand {
  return (FUNDING_BANDS as readonly string[]).includes(v);
}

export const yes = (v: string | null | undefined) => /^(y|yes|true|1|x)$/i.test((v ?? '').trim());
export const no = (v: string | null | undefined) => /^(n|no|false|0)$/i.test((v ?? '').trim());

export const splitList = (v: string | null | undefined) =>
  (v ?? '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

/** "Josh Rabinowitz, Co-Founder and CEO" → { name, title }. */
export function splitNameTitle(v: string): { name: string; title: string } {
  const i = v.indexOf(',');
  if (i === -1) return { name: v.trim(), title: '' };
  return { name: v.slice(0, i).trim(), title: v.slice(i + 1).trim() };
}

const nullIfBlank = (v: string | undefined) => (isBlank(v) ? null : v!.trim());

/**
 * One sheet record → database rows. Does not validate; see validate.ts.
 * Derived columns (funding number/band, stage group) are filled when blank.
 */
export function sheetToRows(rec: Record<string, string>): SheetCompany {
  const id = rec.id?.trim() || slugify(rec.name ?? '');
  const usdM = isBlank(rec.total_funding_usd_m) ? parseFundingUsdM(rec.total_funding_raw) : Number(rec.total_funding_usd_m);
  const band = rec.funding_band && isFundingBand(rec.funding_band) ? rec.funding_band : fundingBandFor(usdM);
  const stageGroup =
    (rec.stage_group && isStageGroup(rec.stage_group) ? rec.stage_group : stageGroupFor(rec.stage_group || rec.stage_raw)) ??
    ('Privately Held (unspecified)' as StageGroup);

  const names = splitList(rec.contact_name_title);
  const urls = splitList(rec.rep_linkedin_urls);
  const past = splitList(rec.rep_past_roles);
  const reps: RepRow[] = names.map((nt, i) => {
    const { name, title } = splitNameTitle(nt);
    return {
      company_id: id,
      position: i,
      name,
      title: title || null,
      past_roles: past[i] || null,
      linkedin_url: urls[i] || null,
    };
  });

  const year = parseInt(rec.year_founded ?? '', 10);
  const kf = rec.kellogg_alum_founder;
  return {
    company: {
      id,
      name: (rec.name ?? '').trim(),
      hq_city: (rec.hq_city ?? '').trim(),
      hq_state: (rec.hq_state ?? '').trim().toUpperCase(),
      year_founded: Number.isFinite(year) ? year : null,
      total_funding_raw: rec.total_funding_raw?.trim() || null,
      total_funding_usd_m: usdM != null && Number.isFinite(usdM) ? usdM : null,
      funding_band: band,
      stage_raw: nullIfBlank(rec.stage_raw),
      stage_group: stageGroup,
      hiring_full_time: yes(rec.hiring_full_time),
      hiring_summer_internship: yes(rec.hiring_summer_internship),
      hiring_in_quarter_paid: yes(rec.hiring_in_quarter_paid),
      hiring_in_quarter_unpaid: yes(rec.hiring_in_quarter_unpaid),
      description: nullIfBlank(rec.description),
      blurb: nullIfBlank(rec.blurb),
      focus_areas: splitList(rec.focus_areas),
      kellogg_alum_founder: yes(kf) ? true : no(kf) ? false : null,
      kellogg_founder_note: nullIfBlank(rec.kellogg_founder_note),
      website_url: nullIfBlank(rec.website_url),
      linkedin_company_url: nullIfBlank(rec.linkedin_company_url),
      logo_path: nullIfBlank(rec.logo_path),
    },
    reps,
    boothNumber: nullIfBlank(rec.booth_number),
  };
}

/** Database rows → UI model. */
export function rowsToCompany(row: CompanyRow, reps: RepRow[], boothNumber: string | null, logoUrl = ''): Company {
  const roles: Role[] = [];
  if (row.hiring_full_time) roles.push('full_time');
  if (row.hiring_summer_internship) roles.push('summer');
  if (row.hiring_in_quarter_paid) roles.push('iq_paid');
  if (row.hiring_in_quarter_unpaid) roles.push('iq_unpaid');
  roles.sort((a, b) => ROLES.findIndex((r) => r.id === a) - ROLES.findIndex((r) => r.id === b));

  const description = row.description ?? '';
  return {
    id: row.id,
    name: row.name,
    hqCity: row.hq_city,
    hqState: row.hq_state,
    yearFounded: row.year_founded,
    fundingRaw: row.total_funding_raw ?? '',
    fundingUsdM: row.total_funding_usd_m == null ? null : Number(row.total_funding_usd_m),
    fundingBand: row.funding_band,
    fundingDisplay: fundingDisplay(row.total_funding_raw, row.total_funding_usd_m == null ? null : Number(row.total_funding_usd_m)),
    stageRaw: row.stage_raw ?? '',
    stageGroup: row.stage_group,
    roles,
    description,
    blurb: row.blurb ?? shortBlurb(description),
    focusAreas: row.focus_areas ?? [],
    kelloggAlumFounder: row.kellogg_alum_founder,
    kelloggFounderNote: row.kellogg_founder_note ?? '',
    boothNumber,
    websiteUrl: row.website_url ?? '',
    linkedinCompanyUrl: row.linkedin_company_url ?? '',
    logoUrl,
    reps: reps
      .slice()
      .sort((a, b) => a.position - b.position)
      .map<Representative>((r) => ({
        name: r.name,
        title: r.title ?? '',
        pastRoles: r.past_roles ?? '',
        linkedinUrl: r.linkedin_url ?? '',
      })),
  };
}

/** Fallback card blurb: first sentence of the description, cut to 140 characters. */
export function shortBlurb(description: string, max = 140): string {
  const d = description.trim();
  if (!d) return '';
  const first = d.match(/^.*?[.!?](\s|$)/)?.[0]?.trim() ?? d;
  if (first.length <= max) return first;
  const cut = first.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '') + '…';
}
