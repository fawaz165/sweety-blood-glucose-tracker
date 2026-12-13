import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { reportRange } from '../src/services/reportRanges.js';
import { summarizeValues } from '../src/services/summary.js';

describe('reportRange', () => {
  test('daily is the selected date only', () => {
    assert.deepEqual(reportRange('daily', '2026-10-15'), { from: '2026-10-15', to: '2026-10-15' });
  });

  test('month-to-date runs from the 1st to the selected date', () => {
    assert.deepEqual(reportRange('month-to-date', '2026-10-15'), { from: '2026-10-01', to: '2026-10-15' });
  });

  test('monthly is the whole previous month', () => {
    assert.deepEqual(reportRange('monthly', '2026-10-15'), { from: '2026-09-01', to: '2026-09-30' });
  });

  test('monthly rolls back into the previous year from January', () => {
    assert.deepEqual(reportRange('monthly', '2026-01-10'), { from: '2025-12-01', to: '2025-12-31' });
  });

  test('monthly handles a leap-year February', () => {
    assert.deepEqual(reportRange('monthly', '2028-03-05'), { from: '2028-02-01', to: '2028-02-29' });
  });

  test('rejects unknown report types', () => {
    assert.throws(() => reportRange('weekly', '2026-10-15'));
  });
});

describe('summarizeValues', () => {
  test('empty list gives count 0 and nulls', () => {
    assert.deepEqual(summarizeValues([]), { count: 0, highest: null, lowest: null, average: null });
  });

  test('computes highest, lowest and average rounded to 1 decimal', () => {
    // (100 + 120 + 131) / 3 = 117.0 exactly
    assert.deepEqual(summarizeValues([100, 120, 131]), { count: 3, highest: 131, lowest: 100, average: 117 });
    // (100 + 101) / 2 = 100.5
    assert.equal(summarizeValues([100, 101]).average, 100.5);
    // (100 + 100 + 101) / 3 = 100.333... -> 100.3
    assert.equal(summarizeValues([100, 100, 101]).average, 100.3);
  });
});
