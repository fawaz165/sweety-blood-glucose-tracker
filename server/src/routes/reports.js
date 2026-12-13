import { Router } from 'express';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { isRealCalendarDate, todayString, MESSAGES } from '../services/validation.js';
import { reportRange } from '../services/reportRanges.js';
import { summarizeValues } from '../services/summary.js';
import { listReadingsBetween } from '../services/readings.js';

const REPORT_TYPES = ['daily', 'month-to-date', 'monthly'];

export function createReportsRouter({ pool, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  // GET /api/reports/:type?date=YYYY-MM-DD
  //   type: daily | month-to-date | monthly   (date defaults to today)
  router.get('/:type', asyncHandler(async (req, res) => {
    const { type } = req.params;
    if (!REPORT_TYPES.includes(type)) throw new HttpError(404, 'Report not found.');

    const date = req.query.date ?? todayString();
    if (!isRealCalendarDate(date)) throw new HttpError(400, MESSAGES.dateInvalid);
    if (date > todayString()) throw new HttpError(400, MESSAGES.dateFuture);

    const { from, to } = reportRange(type, date);
    const readings = await listReadingsBetween(pool, req.user.id, from, to);
    const summary = summarizeValues(readings.map((r) => r.value));

    res.json({
      type,
      from,
      to,
      ...summary,
      // The daily report also lists each reading with its slot.
      ...(type === 'daily' ? { readings } : {}),
    });
  }));

  return router;
}
