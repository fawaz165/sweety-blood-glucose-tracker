import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { validateReading, isRealCalendarDate, todayString, duplicateSlotMessage } from '../src/services/validation.js';

const TODAY = '2026-10-15';
const base = { reading_date: '2026-10-10', slot: 'after_lunch', value: 120 };
const check = (overrides) => validateReading({ ...base, ...overrides }, { today: TODAY });

describe('validateReading', () => {
  test('accepts a valid reading and returns a number value', () => {
    const result = check({ value: '120' });
    assert.equal(result.ok, true);
    assert.deepEqual(result.data, { reading_date: '2026-10-10', slot: 'after_lunch', value: 120 });
  });

  test('value is required', () => {
    for (const value of [undefined, null, '', '   ']) {
      assert.equal(check({ value }).error, 'Please enter a glucose value.');
    }
  });

  test('value must be a whole number between 40 and 600', () => {
    const message = 'Value must be between 40 and 600 mg/dl.';
    for (const value of [39, 601, -5, 120.5, '12a', '1e3', 'abc']) {
      assert.equal(check({ value }).error, message, `value ${value} should be rejected`);
    }
    for (const value of [40, 600]) {
      assert.equal(check({ value }).ok, true, `value ${value} should be accepted`);
    }
  });

  test('date is required and must be a real calendar date', () => {
    assert.equal(check({ reading_date: '' }).error, 'Please choose a date.');
    assert.equal(check({ reading_date: undefined }).error, 'Please choose a date.');
    assert.equal(check({ reading_date: '15/10/2026' }).error, 'Please enter a valid date (YYYY-MM-DD).');
    assert.equal(check({ reading_date: '2026-02-30' }).error, 'Please enter a valid date (YYYY-MM-DD).');
  });

  test('date cannot be in the future, but today is allowed', () => {
    assert.equal(check({ reading_date: '2026-10-16' }).error, 'Date cannot be in the future.');
    assert.equal(check({ reading_date: TODAY }).ok, true);
  });

  test('slot must be one of the four known slots', () => {
    assert.equal(check({ slot: 'bedtime' }).error, 'Please choose a time slot.');
    assert.equal(check({ slot: undefined }).error, 'Please choose a time slot.');
  });

  test('reports the value error before the date error when both are wrong', () => {
    const result = validateReading({ reading_date: '', slot: 'x', value: 5 }, { today: TODAY });
    assert.equal(result.error, 'Value must be between 40 and 600 mg/dl.');
  });
});

describe('helpers', () => {
  test('isRealCalendarDate handles leap years', () => {
    assert.equal(isRealCalendarDate('2028-02-29'), true);
    assert.equal(isRealCalendarDate('2026-02-29'), false);
  });

  test('duplicateSlotMessage uses the spec wording', () => {
    assert.equal(duplicateSlotMessage('after_lunch'), 'You already have an After lunch reading for this date.');
  });

  test('todayString formats the local date as YYYY-MM-DD', () => {
    assert.equal(todayString(new Date(2026, 9, 5, 23, 59)), '2026-10-05');
  });
});
