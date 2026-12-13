// The four time slots, in display order. Keys must match the server's slot names.
export const SLOTS = [
  { key: 'fasting', label: 'Morning (fasting)', article: 'a' },
  { key: 'after_breakfast', label: 'After breakfast', article: 'a' },
  { key: 'after_lunch', label: 'After lunch', article: 'an' },
  { key: 'after_dinner', label: 'After dinner', article: 'an' },
];

export function duplicateSlotMessage(slotKey) {
  const slot = SLOTS.find((item) => item.key === slotKey);
  if (!slot) return 'A reading for this time slot already exists for this date.';
  return `You already have ${slot.article} ${slot.label} reading for this date.`;
}
