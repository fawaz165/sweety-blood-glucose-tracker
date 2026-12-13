// Database operations for readings. Every query is scoped to user_id so users only see their own data.
import { SLOTS, MAX_READINGS_PER_DAY, MESSAGES, duplicateSlotMessage } from './validation.js';
import { HttpError } from '../middleware/errors.js';

// dates are returned as text so no timezone conversion happens in Node.
const COLUMNS = `id, to_char(reading_date, 'YYYY-MM-DD') AS reading_date, slot, value`;
const SLOT_ORDER = `CASE slot WHEN 'fasting' THEN 1 WHEN 'after_breakfast' THEN 2
                          WHEN 'after_lunch' THEN 3 WHEN 'after_dinner' THEN 4 END`;

function toApiReading(row) {
  return {
    id: row.id,
    reading_date: row.reading_date,
    slot: row.slot,
    slot_label: SLOTS[row.slot].label,
    value: row.value,
  };
}

/** Maps a unique-constraint violation (two requests racing for the same slot) to a clear message. */
function translateError(err, slot) {
  if (err.code === '23505') return new HttpError(409, duplicateSlotMessage(slot));
  return err;
}

/** Throws if the user cannot store another reading for this slot on this date. */
async function assertSlotAvailable(pool, userId, date, slot, ignoreId = null) {
  const { rows } = await pool.query(
    `SELECT id, slot FROM readings
      WHERE user_id = $1 AND reading_date = $2 AND ($3::int IS NULL OR id <> $3)`,
    [userId, date, ignoreId],
  );
  if (rows.some((r) => r.slot === slot)) {
    throw new HttpError(409, duplicateSlotMessage(slot));
  }
  if (rows.length >= MAX_READINGS_PER_DAY) {
    throw new HttpError(400, MESSAGES.maxPerDay);
  }
}

export async function listReadings(pool, userId, { date, from, to, page, limit }) {
  const params = [userId];
  let where = 'user_id = $1';
  if (date) {
    params.push(date);
    where += ' AND reading_date = $2';
  } else if (from && to) {
    params.push(from, to);
    where += ' AND reading_date BETWEEN $2 AND $3';
  }

  const countResult = await pool.query(
    `SELECT COUNT(*) AS total FROM readings WHERE ${where}`,
    params,
  );
  const total = Number(countResult.rows[0].total);
  const limitParameter = params.length + 1;
  const offsetParameter = params.length + 2;
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM readings WHERE ${where}
      ORDER BY reading_date DESC, ${SLOT_ORDER}
      LIMIT $${limitParameter} OFFSET $${offsetParameter}`,
    [...params, limit, (page - 1) * limit],
  );
  return {
    readings: rows.map(toApiReading),
    total,
    page,
    limit,
    total_pages: Math.ceil(total / limit),
  };
}

/** All readings in an inclusive date range, oldest first (used by reports). */
export async function listReadingsBetween(pool, userId, from, to) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM readings
      WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3
      ORDER BY reading_date, ${SLOT_ORDER}`,
    [userId, from, to],
  );
  return rows.map(toApiReading);
}

export async function createReading(pool, userId, { reading_date, slot, value }) {
  await assertSlotAvailable(pool, userId, reading_date, slot);
  try {
    const { rows } = await pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
      [userId, reading_date, slot, value],
    );
    return toApiReading(rows[0]);
  } catch (err) {
    throw translateError(err, slot);
  }
}

export async function updateReading(pool, userId, id, { reading_date, slot, value }) {
  const existing = await pool.query('SELECT id FROM readings WHERE id = $1 AND user_id = $2', [id, userId]);
  if (existing.rows.length === 0) throw new HttpError(404, 'Reading not found.');

  await assertSlotAvailable(pool, userId, reading_date, slot, id);
  try {
    const { rows } = await pool.query(
      `UPDATE readings SET reading_date = $3, slot = $4, value = $5, updated_at = now()
        WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
      [id, userId, reading_date, slot, value],
    );
    return toApiReading(rows[0]);
  } catch (err) {
    throw translateError(err, slot);
  }
}

export async function deleteReading(pool, userId, id) {
  const { rowCount } = await pool.query('DELETE FROM readings WHERE id = $1 AND user_id = $2', [id, userId]);
  if (rowCount === 0) throw new HttpError(404, 'Reading not found.');
}
