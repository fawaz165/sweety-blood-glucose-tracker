// Pure validation rules for glucose readings. No database access here,
// so these rules can be unit-tested directly.

export const SLOTS = {
  fasting: { label: 'Morning (fasting)', article: 'a' },
  after_breakfast: { label: 'After breakfast', article: 'a' },
  after_lunch: { label: 'After lunch', article: 'an' },
  after_dinner: { label: 'After dinner', article: 'an' },
};

export const MIN_VALUE = 40;
export const MAX_VALUE = 600;
export const MAX_READINGS_PER_DAY = 4;

export const MESSAGES = {
  valueRequired: 'Please enter a glucose value.',
  valueRange: `Value must be between ${MIN_VALUE} and ${MAX_VALUE} mg/dl.`,
  dateRequired: 'Please choose a date.',
  dateInvalid: 'Please enter a valid date (YYYY-MM-DD).',
  dateFuture: 'Date cannot be in the future.',
  slotInvalid: 'Please choose a time slot.',
  maxPerDay: `You can add only ${MAX_READINGS_PER_DAY} readings per day.`,
};

export function duplicateSlotMessage(slot) {
  const { article, label } = SLOTS[slot];
  return `You already have ${article} ${label} reading for this date.`;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const INTEGER_RE = /^-?\d+$/;

/** Today's date in the server's local time zone, as YYYY-MM-DD. */
export function todayString(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** True for strings like "2026-02-28" that are real calendar dates. */
export function isRealCalendarDate(text) {
  if (typeof text !== 'string' || !DATE_RE.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Validates the fields of one reading. Returns { ok: true, data } or { ok: false, error }.
 * Checks run in this order and the first failure is returned.
 */
export function validateReading(input = {}, { today = todayString() } = {}) {
  const fail = (error) => ({ ok: false, error });

  // Value: required, whole number, 40 to 600.
  const rawValue = input.value;
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return fail(MESSAGES.valueRequired);
  }
  const text = String(rawValue).trim();
  const value = Number(text);
  if (!INTEGER_RE.test(text) || value < MIN_VALUE || value > MAX_VALUE) {
    return fail(MESSAGES.valueRange);
  }

  // Date: required, real calendar date, not in the future.
  const date = typeof input.reading_date === 'string' ? input.reading_date.trim() : '';
  if (!date) return fail(MESSAGES.dateRequired);
  if (!isRealCalendarDate(date)) return fail(MESSAGES.dateInvalid);
  // Both strings are YYYY-MM-DD, so plain string comparison orders them correctly.
  if (date > today) return fail(MESSAGES.dateFuture);

  // Slot: must be one of the four known slots.
  if (!Object.hasOwn(SLOTS, input.slot)) return fail(MESSAGES.slotInvalid);

  return { ok: true, data: { reading_date: date, slot: input.slot, value } };
}
