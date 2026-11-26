import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boothsInSvg, validateSheet } from '../../src/lib/validate.ts';
import { readSheet, root } from './helpers.ts';

const mapBooths = new Set(boothsInSvg(readFileSync(resolve(root, 'public/map/white-auditorium.svg'), 'utf8')));

describe('sheet validation', () => {
  it('accepts the working sheet and the original seed', () => {
    for (const file of ['data/companies.csv', 'data/kbhc_2026_companies_seed.csv']) {
      const { headers, records } = readSheet(file);
      expect(validateSheet(headers, records, { mapBooths }).errors).toEqual([]);
    }
  });
  it('the map has 40 numbered booths', () => {
    expect(mapBooths.size).toBe(40);
    expect(mapBooths.has('1') && mapBooths.has('40')).toBe(true);
  });
  it('a bad row produces clear errors with line numbers', () => {
    const { headers, records } = readSheet();
    const bad = records.map((r) => ({ ...r }));
    bad[1] = { ...bad[1], id: bad[0].id, stage_group: 'Series Q', stage_raw: '???', booth_number: '99', focus_areas: 'Robots',
      rep_linkedin_urls: 'https://linkedin.com/someone', website_url: 'not a url', hq_state: 'Illinois', year_founded: '20xx', blurb: 'x'.repeat(141) };
    bad[2] = { ...bad[2], booth_number: bad[0].booth_number };
    const { errors } = validateSheet(headers, bad, { mapBooths });
    const fields = errors.map((e) => `${e.line}:${e.field}`);
    expect(fields).toEqual(expect.arrayContaining([
      '3:id', '3:stage_group', '3:booth_number', '3:focus_areas', '3:rep_linkedin_urls', '3:website_url', '3:hq_state', '3:year_founded', '3:blurb', '4:booth_number',
    ]));
    expect(errors.find((e) => e.field === 'id')!.message).toMatch(/Duplicate id "articulate-labs" \(also on line 2\)/);
    expect(errors.find((e) => e.line === 3 && e.field === 'booth_number')!.message).toMatch(/isn't on the map/);
  });
  it('reports missing columns', () => {
    const { errors } = validateSheet(['id', 'name'], [{ id: 'a', name: 'A' }]);
    expect(errors.map((e) => e.field)).toContain('hq_city');
  });
  it('strict launch mode turns missing booths and links into errors', () => {
    const { headers, records } = readSheet('data/kbhc_2026_companies_seed.csv');
    const { errors } = validateSheet(headers, records, { mapBooths, strict: true });
    expect(errors.some((e) => e.field === 'booth_number')).toBe(true);
    expect(errors.some((e) => e.field === 'website_url')).toBe(true);
  });
});
