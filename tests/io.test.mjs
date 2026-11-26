import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, memoryAdapter } from '../site/js/store.js';
import { seedAll } from '../site/js/seed.js';
import { loadDemoData } from '../site/js/demo.js';
import { csvCell, toCsv, buildCsvs } from '../site/js/io.js';

test('CSV cells are quoted and formula-safe', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a, b'), '"a, b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line\nbreak'), '"line\nbreak"');
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell(-5), '-5');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell({ hips: 90 }), '"{""hips"":90}"');
  assert.equal(toCsv(['a', 'b'], [[1, 'x'], [2, null]]), 'a,b\r\n1,x\r\n2,\r\n');
});

test('CSV export covers every set, cardio entry and log', async () => {
  const s = createStore(memoryAdapter()); await s.load(); seedAll(s);
  loadDemoData(s, { weeks: 4, end: '2026-11-20' });
  const files = buildCsvs(s);
  const lines = (f) => files[f].trim().split('\r\n').length - 1;
  assert.equal(lines('pulse-strength-sets.csv'), s.t.sets.length);
  assert.equal(lines('pulse-cardio.csv'), s.t.cardio.length);
  assert.equal(lines('pulse-body.csv'), s.t.body_metrics.length);
  assert.equal(lines('pulse-recovery.csv'), s.t.recovery_logs.length);
  assert.ok(files['pulse-strength-sets.csv'].startsWith('date,workout_id,workout,exercise,muscle_group,set,weight_kg,weight_lb,'));
});
