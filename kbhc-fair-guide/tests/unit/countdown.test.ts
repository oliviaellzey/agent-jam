import { describe, expect, it } from 'vitest';
import { countdownText, daysUntilFair } from '../../src/lib/countdown.ts';

describe('countdown', () => {
  it('counts calendar days in Chicago time', () => {
    expect(daysUntilFair(new Date('2027-01-10T18:00:00Z'))).toBe(12);
    // 11:30pm Jan 21 in Chicago is 05:30 UTC Jan 22: still "tomorrow" locally.
    expect(daysUntilFair(new Date('2027-01-22T05:30:00Z'))).toBe(1);
    expect(countdownText(new Date('2027-01-10T18:00:00Z')).headline).toBe('Fair day is Jan 22. 12 days to go.');
    expect(countdownText(new Date('2027-01-22T18:00:00Z')).phase).toBe('today');
    expect(countdownText(new Date('2027-01-25T18:00:00Z')).phase).toBe('after');
  });
});
