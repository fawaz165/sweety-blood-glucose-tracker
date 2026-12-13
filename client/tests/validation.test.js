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

  it('rejects duplicate time slots when adding or moving to an occupied slot', () => {
    const taken = {
      fasting: { id: 1, slot: 'fasting', value: 100 },
      after_lunch: { id: 2, slot: 'after_lunch', value: 140 },
    };

    expect(
      validateReadingInput({ ...valid, slot: 'after_lunch' }, TODAY, { taken }),
    ).toBe('You already have an After lunch reading for this date.');

    expect(
      validateReadingInput({ ...valid, slot: 'after_lunch' }, TODAY, { taken, editingId: 2 }),
    ).toBeNull();

    expect(
      validateReadingInput({ ...valid, slot: 'fasting' }, TODAY, { taken, editingId: 2 }),
    ).toBe('You already have a Morning (fasting) reading for this date.');
  });
});
