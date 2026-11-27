import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstNumber, parseHealthLink } from '../site/js/health.js';

test('numbers in the formats iOS uses', () => {
  assert.equal(firstNumber('8432'), 8432);
  assert.equal(firstNumber('8,432'), 8432);
  assert.equal(firstNumber('8.432'), 8432);
  assert.equal(firstNumber('12,345'), 12345);
  assert.equal(firstNumber('1,234,567'), 1234567);
  assert.equal(firstNumber('55 count/min'), 55);
  assert.equal(firstNumber('48.2 ms'), 48.2);
  assert.equal(firstNumber('48,2 ms'), 48.2);
  assert.equal(firstNumber('8 432'), 8432);
  assert.equal(firstNumber('n/a'), null);
  assert.equal(firstNumber(''), null);
});

test('link values become today\'s fields; bad ones are skipped', () => {
  assert.deepEqual(parseHealthLink('steps=8,432&rhr=55 count/min&hrv=48.27 ms'), { fields: { steps: 8432, resting_hr: 55, hrv_ms: 48.3 }, skipped: [] });
  assert.deepEqual(parseHealthLink('steps=&rhr=&hrv='), { fields: {}, skipped: [] });
  assert.deepEqual(parseHealthLink('steps=9000&rhr=7&hrv=abc'), { fields: { steps: 9000 }, skipped: ['resting HR', 'HRV'] });
  assert.deepEqual(parseHealthLink(new URLSearchParams('rhr=61.6')), { fields: { resting_hr: 62 }, skipped: [] });
});
