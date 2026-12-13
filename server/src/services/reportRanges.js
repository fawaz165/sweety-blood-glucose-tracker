// Date ranges for the three reports. Pure functions, no database access.
import { isRealCalendarDate } from './validation.js';

const pad = (n) => String(n).padStart(2, '0');
const format = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

/**
 * Returns { from, to } (both YYYY-MM-DD, inclusive) for a report type.
 *  - daily:          the selected date only
 *  - month-to-date:  1st of the selected month up to the selected date
 *  - monthly:        the whole calendar month before the selected date's month
 * `date` must already be a valid calendar date.
 */
export function reportRange(type, date) {
  if (!isRealCalendarDate(date)) throw new Error(`Invalid date: ${date}`);
  const [y, m] = date.split('-').map(Number);

  switch (type) {
    case 'daily':
      return { from: date, to: date };
    case 'month-to-date':
      return { from: format(y, m, 1), to: date };
    case 'monthly': {
      const prevYear = m === 1 ? y - 1 : y;
      const prevMonth = m === 1 ? 12 : m - 1;
      // Day 0 of the following month is the last day of the previous month.
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      return { from: format(prevYear, prevMonth, 1), to: format(prevYear, prevMonth, lastDay) };
    }
    default:
      throw new Error(`Unknown report type: ${type}`);
  }
}
