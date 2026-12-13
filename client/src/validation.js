import { todayString } from './api.js';
import { duplicateSlotMessage } from './slots.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const INTEGER_RE = /^-?\d+$/;
const VALID_SLOTS = new Set(['fasting', 'after_breakfast', 'after_lunch', 'after_dinner']);

function isRealCalendarDate(text) {
  if (!DATE_RE.test(text)) return false;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export function validateReadingInput(
  { reading_date, slot, value },
  today = todayString(),
  { taken = null, editingId = null } = {},
) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return 'Please enter a glucose value.';
  }

  const valueText = String(value).trim();
  const numericValue = Number(valueText);
  if (!INTEGER_RE.test(valueText) || numericValue < 40 || numericValue > 600) {
    return 'Value must be between 40 and 600 mg/dl.';
  }

  const date = typeof reading_date === 'string' ? reading_date.trim() : '';
  if (!date) return 'Please choose a date.';
  if (!isRealCalendarDate(date)) return 'Please enter a valid date (YYYY-MM-DD).';
  if (date > today) return 'Date cannot be in the future.';
  if (!VALID_SLOTS.has(slot)) return 'Please choose a time slot.';

  if (taken && taken[slot] && taken[slot].id !== editingId) {
    return duplicateSlotMessage(slot);
  }
  return null;
}
