import type { FundingBand, Role, StageGroup } from './config.ts';

export interface Representative {
  name: string;
  title: string;
  pastRoles: string;
  linkedinUrl: string;
}

export interface Company {
  id: string;
  name: string;
  hqCity: string;
  hqState: string;
  yearFounded: number | null;
  fundingRaw: string;
  fundingUsdM: number | null;
  fundingBand: FundingBand;
  /** e.g. "Market cap $2.5B" for public companies, "$5.8M" otherwise, '' when undisclosed. */
  fundingDisplay: string;
  stageRaw: string;
  stageGroup: StageGroup;
  roles: Role[];
  description: string;
  blurb: string;
  focusAreas: string[];
  kelloggAlumFounder: boolean | null;
  kelloggFounderNote: string;
  boothNumber: string | null;
  websiteUrl: string;
  linkedinCompanyUrl: string;
  logoUrl: string;
  reps: Representative[];
}

export interface Booth {
  boothNumber: string;
  companyId: string | null;
}

export interface Directory {
  companies: Company[];
  booths: Booth[];
  updatedAt: string | null;
}

export interface FavoriteRow {
  companyId: string;
  starred: boolean;
  starredAt: string | null;
  visited: boolean;
  visitedAt: string | null;
  updatedAt: string;
}
