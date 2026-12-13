import { Router } from 'express';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { validateReading, isRealCalendarDate, MESSAGES } from '../services/validation.js';
import { listReadings, createReading, updateReading, deleteReading } from '../services/readings.js';

/** Parses :id, returning null for anything that is not a positive integer. */
function parseId(text) {
  const id = Number(text);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function createReadingsRouter({ pool, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  // GET /api/readings?date=YYYY-MM-DD  (date is optional)
  router.get('/', asyncHandler(async (req, res) => {
    const { date } = req.query;
    if (date !== undefined && !isRealCalendarDate(date)) throw new HttpError(400, MESSAGES.dateInvalid);
    res.json(await listReadings(pool, req.user.id, date));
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
