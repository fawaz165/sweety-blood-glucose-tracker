import { Router } from 'express';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { validateReading, isRealCalendarDate, MESSAGES } from '../services/validation.js';
import { listReadings, createReading, updateReading, deleteReading } from '../services/readings.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** Parses :id, returning null for anything that is not a positive integer. */
function parseId(text) {
  const id = Number(text);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parsePositiveInteger(value, name, defaultValue, maxValue = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new HttpError(400, `${name} must be a positive integer.`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maxValue) {
    throw new HttpError(400, `${name} must be a positive integer no greater than ${maxValue}.`);
  }
  return parsed;
}

export function createReadingsRouter({ pool, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  // GET /api/readings?page=1&limit=20&date=YYYY-MM-DD
  // Optional from/to filters are used to fetch a complete month for the chart.
  router.get('/', asyncHandler(async (req, res) => {
    const { date, from, to } = req.query;
    const hasRange = from !== undefined || to !== undefined;
    if (date !== undefined && hasRange) {
      throw new HttpError(400, 'Use either date or from/to filters, not both.');
    }

    let filter = {};
    if (date !== undefined) {
      if (!isRealCalendarDate(date)) throw new HttpError(400, MESSAGES.dateInvalid);
      filter = { date };
    } else if (hasRange) {
      if (from === undefined || to === undefined) {
        throw new HttpError(400, 'Please provide both from and to dates.');
      }
      if (!isRealCalendarDate(from) || !isRealCalendarDate(to)) {
        throw new HttpError(400, MESSAGES.dateInvalid);
      }
      if (from > to) throw new HttpError(400, 'The from date must be on or before the to date.');
      filter = { from, to };
    }

    const page = parsePositiveInteger(req.query.page, 'Page', DEFAULT_PAGE);
    const limit = parsePositiveInteger(req.query.limit, 'Limit', DEFAULT_LIMIT, MAX_LIMIT);
    const offset = (page - 1) * limit;
    if (!Number.isSafeInteger(offset)) throw new HttpError(400, 'Page is too large.');

    res.json(await listReadings(pool, req.user.id, { ...filter, page, limit }));
  }));

  // POST /api/readings  { reading_date, slot, value }
  router.post('/', asyncHandler(async (req, res) => {
    const result = validateReading(req.body);
    if (!result.ok) throw new HttpError(400, result.error);
    const reading = await createReading(pool, req.user.id, result.data);
    res.status(201).json(reading);
  }));

  // PUT /api/readings/:id  { reading_date, slot, value }
  router.put('/:id', asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Reading not found.');
    const result = validateReading(req.body);
    if (!result.ok) throw new HttpError(400, result.error);
    res.json(await updateReading(pool, req.user.id, id, result.data));
  }));

  // DELETE /api/readings/:id
  router.delete('/:id', asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) throw new HttpError(404, 'Reading not found.');
    await deleteReading(pool, req.user.id, id);
    res.status(204).end();
  }));

  return router;
}
