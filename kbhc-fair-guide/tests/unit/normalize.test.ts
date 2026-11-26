import { describe, expect, it } from 'vitest';
import { fundingBandFor, fundingDisplay, parseFundingUsdM, shortBlurb, slugify, splitNameTitle, stageGroupFor } from '../../src/lib/normalize.ts';
import { loadCompanies } from './helpers.ts';

describe('cleaning rules', () => {
  it('parses funding text from the booklet', () => {
    expect(parseFundingUsdM('$5.8M')).toBe(5.8);
    expect(parseFundingUsdM('$15 M')).toBe(15);
    expect(parseFundingUsdM('$0.04M')).toBe(0.04);
    expect(parseFundingUsdM('$886M')).toBe(886);
    expect(parseFundingUsdM('$1.2B')).toBe(1200);
    expect(parseFundingUsdM('$400K')).toBe(0.4);
    for (const blank of ['N/A', 'Undisclosed', 'Unknown', '', '$2.5B Market Cap']) expect(parseFundingUsdM(blank)).toBeNull();
  });
  it('bands funding', () => {
    expect([0.2, 1, 9.9, 10, 49, 50, null].map(fundingBandFor)).toEqual(['<$1M', '$1M-$10M', '$1M-$10M', '$10M-$50M', '$10M-$50M', '$50M+', 'Undisclosed']);
  });
  it('shows market cap instead of funding for public companies', () => {
    expect(fundingDisplay('$2.5B Market Cap', null)).toBe('Market cap $2.5B');
    expect(fundingDisplay('$5.8M', 5.8)).toBe('$5.8M');
    expect(fundingDisplay('$0.04M', 0.04)).toBe('$40K');
    expect(fundingDisplay('N/A', null)).toBe('');
  });
  it('groups stage labels', () => {
    expect(stageGroupFor('Series D-2')).toBe('Series B+');
    expect(stageGroupFor('Pre-Seed')).toBe('Pre-Seed');
    expect(stageGroupFor('Growth Stage')).toBe('Growth');
    expect(stageGroupFor('Early Stage')).toBe('Early Stage (unspecified)');
    expect(stageGroupFor('Privately Held')).toBe('Privately Held (unspecified)');
    expect(stageGroupFor('Accelerator / Incubator')).toBe('Accelerator / Incubator');
  });
  it('splits contacts and slugs names', () => {
    expect(splitNameTitle('Sarah Porter, CEO & Founder')).toEqual({ name: 'Sarah Porter', title: 'CEO & Founder' });
    expect(slugify('COUR Pharmaceuticals')).toBe('cour-pharmaceuticals');
    expect(slugify('Hucu.ai')).toBe('hucu-ai');
  });
  it('keeps blurbs to 140 characters', () => {
    expect(shortBlurb('x '.repeat(200)).length).toBeLessThanOrEqual(140);
  });
});

describe('seed data', () => {
  const companies = loadCompanies();
  it('loads all 33 companies with HQ, stage and a booth', () => {
    expect(companies).toHaveLength(33);
    for (const c of companies) {
      expect(c.hqCity && c.hqState && c.stageGroup && c.boothNumber).toBeTruthy();
      expect(c.blurb.length).toBeLessThanOrEqual(140);
      expect(c.focusAreas.length).toBeGreaterThan(0);
    }
  });
  it('keeps the raw stage label and the first representative', () => {
    const cb = companies.find((c) => c.id === 'cityblock-health')!;
    expect(cb.stageRaw).toBe('Series D-2');
    expect(cb.stageGroup).toBe('Series B+');
    expect(cb.reps[0]).toMatchObject({ name: 'Chris Raccuia', title: 'Strategic Finance Manager' });
  });
  it('treats Heartflow as public with a market cap', () => {
    const hf = companies.find((c) => c.id === 'heartflow')!;
    expect(hf.fundingBand).toBe('Undisclosed');
    expect(hf.fundingDisplay).toBe('Market cap $2.5B');
    expect(hf.description).toBe('');
  });
});
