import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvRecords, toCsv } from '../../src/lib/csv.ts';

describe('csv', () => {
  it('handles quotes, commas and newlines inside fields', () => {
    expect(parseCsv('a,b\n"x, y","he said ""hi""\nthere"\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'he said "hi"\nthere'],
    ]);
  });
  it('handles CRLF, BOM and blank lines', () => {
    expect(parseCsvRecords('﻿id,name\r\n\r\nx,X\r\n').records).toEqual([{ id: 'x', name: 'X' }]);
  });
  it('round-trips', () => {
    const recs = [{ a: 'one, two', b: 'say "x"' }];
    expect(parseCsvRecords(toCsv(['a', 'b'], recs)).records).toEqual(recs);
  });
});
