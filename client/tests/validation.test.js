import { describe, expect, it } from 'vitest';
import { validateReadingInput } from '../src/validation.js';

const TODAY = '2026-10-15';
const valid = { reading_date: '2026-10-10', slot: 'after_lunch', value: '120' };
const check = (overrides) => validateReadingInput({ ...valid, ...overrides }, TODAY);

describe('validateReadingInput', () => {
  it('requires a whole glucose value in the accepted range', () => {
    expect(check({ value: '' })).toBe('Please enter a glucose value.');
    for (const value of ['39', '601', '120.5', '1e2', 'abc']) {
      expect(check({ value })).toBe('Value must be between 40 and 600 mg/dl.');
    }
    expect(check({ value: '40' })).toBeNull();
    expect(check({ value: '600' })).toBeNull();
  });

  it('requires a real, non-future date and a supported slot', () => {
    expect(check({ reading_date: '' })).toBe('Please choose a date.');
    expect(check({ reading_date: '2026-02-30' })).toBe('Please enter a valid date (YYYY-MM-DD).');
    expect(check({ reading_date: '2026-10-16' })).toBe('Date cannot be in the future.');
    expect(check({ slot: 'bedtime' })).toBe('Please choose a time slot.');
    expect(check({})).toBeNull();
  });
});
