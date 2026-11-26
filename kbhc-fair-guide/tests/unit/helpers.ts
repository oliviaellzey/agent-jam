import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseCsvRecords } from '../../src/lib/csv.ts';
import { rowsToCompany, sheetToRows } from '../../src/lib/normalize.ts';
import type { Company } from '../../src/lib/types.ts';

export const root = resolve(import.meta.dirname, '../..');
export const readSheet = (file = 'data/companies.csv') => parseCsvRecords(readFileSync(resolve(root, file), 'utf8'));
export function loadCompanies(file?: string): Company[] {
  return readSheet(file).records.map((r) => {
    const s = sheetToRows(r);
    return rowsToCompany(s.company, s.reps, s.boothNumber);
  });
}
