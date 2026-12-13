import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateReadingInput } from '../src/validation.js';

const TODAY = '2026-10-15';
const valid = { reading_date: '2026-10-10', slot: 'after_lunch', value: '120' };
const check = (overrides) => validateReadingInput({ ...valid, ...overrides }, TODAY);

test('requires a whole glucose value in the accepted range', () => {
  assert.equal(check({ value: '' }), 'Please enter a glucose value.');
  for (const value of ['39', '601', '120.5', '1e2', 'abc']) {
    assert.equal(check({ value }), 'Value must be between 40 and 600 mg/dl.');
  }
  assert.equal(check({ value: '40' }), null);
  assert.equal(check({ value: '600' }), null);
});

test('requires a real, non-future date and a supported slot', () => {
  assert.equal(check({ reading_date: '' }), 'Please choose a date.');
  assert.equal(check({ reading_date: '2026-02-30' }), 'Please enter a valid date (YYYY-MM-DD).');
  assert.equal(check({ reading_date: '2026-10-16' }), 'Date cannot be in the future.');
  assert.equal(check({ slot: 'bedtime' }), 'Please choose a time slot.');
  assert.equal(check({}), null);
});
