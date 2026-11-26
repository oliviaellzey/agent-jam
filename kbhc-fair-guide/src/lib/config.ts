// Settings the KBHC team may want to change. Everything here is plain data.

export const FAIR = {
  name: 'KBHC Startup & Growth Fair',
  year: 2027,
  // Friday, January 22, 2027. Start time is still to be confirmed with the KBHC team.
  dateISO: '2027-01-22',
  dateLabel: 'Friday, January 22, 2027',
  timeLabel: 'Afternoon (exact times to be confirmed)',
  venue: 'White Auditorium',
  building: 'Kellogg Global Hub',
  address: '2211 Campus Drive, Evanston, IL',
} as const;

export type Role = 'full_time' | 'summer' | 'iq_paid' | 'iq_unpaid';

export const ROLES: { id: Role; label: string; short: string; icon: string }[] = [
  { id: 'full_time', label: 'Full-time', short: 'Full-time', icon: 'briefcase' },
  { id: 'summer', label: 'Summer internship', short: 'Summer', icon: 'sun' },
  { id: 'iq_paid', label: 'In-quarter internship, paid', short: 'In-quarter paid', icon: 'coin' },
  { id: 'iq_unpaid', label: 'In-quarter internship, unpaid', short: 'In-quarter unpaid', icon: 'book' },
];

/** Pseudo-role used by the Roles filter for companies with no roles listed. */
export const ROLE_NOT_LISTED = 'not_listed';

export const STAGE_GROUPS = [
  'Pre-Seed',
  'Seed',
  'Series A',
  'Series B+',
  'Growth',
  'Early Stage (unspecified)',
  'Accelerator / Incubator',
  'Public',
  'Privately Held (unspecified)',
] as const;
export type StageGroup = (typeof STAGE_GROUPS)[number];

export const STAGE_LABELS: Record<StageGroup, string> = {
  'Pre-Seed': 'Pre-Seed',
  Seed: 'Seed',
  'Series A': 'Series A',
  'Series B+': 'Series B+',
  Growth: 'Growth',
  'Early Stage (unspecified)': 'Early stage, unspecified',
  'Accelerator / Incubator': 'Accelerator / Incubator',
  Public: 'Public',
  'Privately Held (unspecified)': 'Privately held, unspecified',
};

export const FUNDING_BANDS = ['<$1M', '$1M-$10M', '$10M-$50M', '$50M+', 'Undisclosed'] as const;
export type FundingBand = (typeof FUNDING_BANDS)[number];

export const FUNDING_LABELS: Record<FundingBand, string> = {
  '<$1M': 'Under $1M',
  '$1M-$10M': '$1M to $10M',
  '$10M-$50M': '$10M to $50M',
  '$50M+': '$50M+',
  Undisclosed: 'Undisclosed',
};

/** Starter focus-area tags (organizers approve the list and each company's tags). */
export const FOCUS_AREAS = [
  'Wearables & devices',
  'Diagnostics',
  'Digital health & AI',
  'Biotech & therapeutics',
  "Women's health",
  'Surgery & procedures',
  'Cardiology',
  'Neurology',
  'Chronic care',
  'Payers & value-based care',
  'Care delivery',
] as const;

/** Soft pastel tile colour per focus area (logo tiles are tinted by the first tag). */
export const FOCUS_TINTS: Record<string, string> = {
  'Wearables & devices': 'sky',
  Diagnostics: 'mint',
  'Digital health & AI': 'lavender',
  'Biotech & therapeutics': 'peach',
  "Women's health": 'rose',
  'Surgery & procedures': 'teal',
  Cardiology: 'coral',
  Neurology: 'lilac',
  'Chronic care': 'lemon',
  'Payers & value-based care': 'sage',
  'Care delivery': 'sand',
};

/**
 * Location filter groups. City and state stay separate fields in the data, so
 * these groups can change without touching the sheet.
 */
export const CHICAGO_AREA_CITIES = ['Chicago', 'Northbrook', 'Skokie', 'Evanston', 'Oak Brook', 'Deerfield'];

export const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'Washington, DC', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii',
  ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

/** "Last 3 years" chip on the Year founded filter: founded in or after this year. */
export const RECENT_YEARS = 3;
