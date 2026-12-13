// Integration tests: run the real API against a PostgreSQL database.
// They need TEST_DATABASE_URL. The tables in that database are wiped before the tests run.
import 'dotenv/config';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/db/migrate.js';
import { todayString } from '../src/services/validation.js';

const TEST_DB = process.env.TEST_DATABASE_URL;
const SKIP = TEST_DB ? false : 'Set TEST_DATABASE_URL to run database tests';

describe('API', { skip: SKIP }, () => {
  let pool;
  let server;
  let base;
  let counter = 0;

  before(async () => {
    pool = new pg.Pool({ connectionString: TEST_DB });
    await runMigrations(pool);
    await pool.query('TRUNCATE users, readings RESTART IDENTITY CASCADE');
    const app = createApp({ pool, jwtSecret: 'test-secret', clientOrigin: 'http://localhost' });
    server = app.listen(0);
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  async function call(method, path, { token, body } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = res.status === 204 ? null : await res.json();
    return { status: res.status, data };
  }

  /** Registers a fresh user and returns its token. */
  async function newUser(name = 'Test User') {
    counter += 1;
    const email = `user${counter}_${Date.now()}@example.com`;
    const { status, data } = await call('POST', '/auth/register', {
      body: { name, email, password: 'password123' },
    });
    assert.equal(status, 201);
    return data.token;
  }

  const yesterday = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return todayString(d);
  })();

  test('register, duplicate email, and login', async () => {
    const email = `login_${Date.now()}@example.com`;
    const first = await call('POST', '/auth/register', { body: { name: 'Asha', email, password: 'password123' } });
    assert.equal(first.status, 201);
    assert.ok(first.data.token);
    assert.equal(first.data.user.email, email);
    assert.equal(first.data.user.password_hash, undefined, 'password hash must never be returned');

    const dup = await call('POST', '/auth/register', { body: { name: 'Asha', email, password: 'password123' } });
    assert.equal(dup.status, 409);

    const bad = await call('POST', '/auth/login', { body: { email, password: 'wrong-password' } });
    assert.equal(bad.status, 401);
    assert.equal(bad.data.error, 'Invalid email or password.');

    const ok = await call('POST', '/auth/login', { body: { email, password: 'password123' } });
    assert.equal(ok.status, 200);
  });

  test('password is stored as a bcrypt hash, not plain text', async () => {
    const email = `hash_${Date.now()}@example.com`;
    await call('POST', '/auth/register', { body: { name: 'Hash Check', email, password: 'password123' } });
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE email = $1', [email]);
    assert.notEqual(rows[0].password_hash, 'password123');
    assert.match(rows[0].password_hash, /^\$2[aby]\$/);
  });

  test('reading validation errors match the spec', async () => {
    const token = await newUser();
    const add = (body) => call('POST', '/readings', { token, body });
    const slot = 'fasting';

    assert.equal((await add({ reading_date: yesterday, slot, value: '' })).data.error, 'Please enter a glucose value.');
    assert.equal((await add({ reading_date: yesterday, slot, value: 39 })).data.error, 'Value must be between 40 and 600 mg/dl.');
    assert.equal((await add({ reading_date: yesterday, slot, value: 601 })).data.error, 'Value must be between 40 and 600 mg/dl.');
    assert.equal((await add({ reading_date: yesterday, slot, value: 100.5 })).data.error, 'Value must be between 40 and 600 mg/dl.');
    assert.equal((await add({ reading_date: todayString(new Date(Date.now() + 2 * 86400000)), slot, value: 100 })).data.error, 'Date cannot be in the future.');
    assert.equal((await add({ reading_date: '2026-02-30', slot, value: 100 })).data.error, 'Please enter a valid date (YYYY-MM-DD).');
  });

  test('one reading per slot per day, and the slot message names the slot', async () => {
    const token = await newUser();
    const created = await call('POST', '/readings', {
      token,
      body: { reading_date: yesterday, slot: 'after_lunch', value: 150 },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.slot_label, 'After lunch');

    const dup = await call('POST', '/readings', {
      token,
      body: { reading_date: yesterday, slot: 'after_lunch', value: 160 },
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'You already have an After lunch reading for this date.');
  });

  test('the four distinct daily slots cap readings at four', async () => {
    const token = await newUser();
    const slots = ['fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];

    for (const [index, slot] of slots.entries()) {
      const result = await call('POST', '/readings', {
        token,
        body: { reading_date: yesterday, slot, value: 100 + index },
      });
      assert.equal(result.status, 201);
    }

    const fifth = await call('POST', '/readings', {
      token,
      body: { reading_date: yesterday, slot: 'fasting', value: 110 },
    });
    assert.equal(fifth.status, 409);

    const list = await call('GET', `/readings?date=${yesterday}`, { token });
    assert.equal(list.data.readings.length, 4);
  });

  test('users only see and change their own readings', async () => {
    const owner = await newUser('Owner');
    const other = await newUser('Other');
    const { data: reading } = await call('POST', '/readings', {
      token: owner,
      body: { reading_date: yesterday, slot: 'after_dinner', value: 130 },
    });

    const otherList = await call('GET', `/readings?date=${yesterday}`, { token: other });
    assert.deepEqual(otherList.data.readings, []);

    const stolenUpdate = await call('PUT', `/readings/${reading.id}`, {
      token: other,
      body: { reading_date: yesterday, slot: 'after_dinner', value: 99 },
    });
    assert.equal(stolenUpdate.status, 404);

    const stolenDelete = await call('DELETE', `/readings/${reading.id}`, { token: other });
    assert.equal(stolenDelete.status, 404);

    const noToken = await call('GET', '/readings');
    assert.equal(noToken.status, 401);
  });

  test('edit and delete work for the owner', async () => {
    const token = await newUser();
    const { data: reading } = await call('POST', '/readings', {
      token,
      body: { reading_date: yesterday, slot: 'after_breakfast', value: 140 },
    });

    const edited = await call('PUT', `/readings/${reading.id}`, {
      token,
      body: { reading_date: yesterday, slot: 'after_breakfast', value: 155 },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.value, 155);

    const deleted = await call('DELETE', `/readings/${reading.id}`, { token });
    assert.equal(deleted.status, 204);

    const list = await call('GET', `/readings?date=${yesterday}`, { token });
    assert.deepEqual(list.data.readings, []);

    const readded = await call('POST', '/readings', {
      token,
      body: { reading_date: yesterday, slot: 'after_breakfast', value: 132 },
    });
    assert.equal(readded.status, 201);
    assert.equal(readded.data.value, 132);
  });

  test('editing a reading validates duplicate slots against other readings', async () => {
    const token = await newUser();
    const first = await call('POST', '/readings', {
      token,
      body: { reading_date: yesterday, slot: 'fasting', value: 102 },
    });
    const second = await call('POST', '/readings', {
      token,
      body: { reading_date: yesterday, slot: 'after_lunch', value: 148 },
    });

    const conflict = await call('PUT', `/readings/${second.data.id}`, {
      token,
      body: { reading_date: yesterday, slot: 'fasting', value: 149 },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.data.error, 'You already have a Morning (fasting) reading for this date.');

    const movedToFree = await call('PUT', `/readings/${second.data.id}`, {
      token,
      body: { reading_date: yesterday, slot: 'after_dinner', value: 149 },
    });
    assert.equal(movedToFree.status, 200);
    assert.equal(movedToFree.data.slot, 'after_dinner');

    // Database uniqueness constraint also blocks duplicate (user_id, reading_date, slot) directly.
    const { rows: userRows } = await pool.query('SELECT user_id FROM readings WHERE id = $1', [first.data.id]);
    await assert.rejects(
      pool.query(
        'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
        [userRows[0].user_id, yesterday, 'fasting', 110],
      ),
      (err) => err.code === '23505',
    );
  });

  test('reading pagination validates parameters and returns user-scoped metadata', async () => {
    const owner = await newUser('Page owner');
    const other = await newUser('Page other');
    const today = new Date();

    for (let daysAgo = 1; daysAgo <= 25; daysAgo++) {
      const date = new Date(today);
      date.setDate(date.getDate() - daysAgo);
      await call('POST', '/readings', {
        token: owner,
        body: { reading_date: todayString(date), slot: 'fasting', value: 100 + daysAgo },
      });
    }
    await call('POST', '/readings', {
      token: other,
      body: { reading_date: yesterday, slot: 'fasting', value: 110 },
    });

    const first = await call('GET', '/readings', { token: owner });
    assert.equal(first.status, 200);
    assert.equal(first.data.total, 25);
    assert.equal(first.data.page, 1);
    assert.equal(first.data.limit, 20);
    assert.equal(first.data.total_pages, 2);
    assert.equal(first.data.readings.length, 20);

    const second = await call('GET', '/readings?page=2&limit=20', { token: owner });
    assert.equal(second.data.readings.length, 5);
    assert.ok(first.data.readings.every((reading) => !second.data.readings.some((item) => item.id === reading.id)));
    assert.ok(first.data.readings[0].reading_date > first.data.readings.at(-1).reading_date);

    const otherPage = await call('GET', '/readings?page=1&limit=5', { token: other });
    assert.equal(otherPage.data.total, 1);
    assert.equal(otherPage.data.readings.length, 1);

    for (const query of ['page=0', 'page=1.5', 'page=abc', 'limit=0', 'limit=101', 'limit=2.5']) {
      const invalid = await call('GET', `/readings?${query}`, { token: owner });
      assert.equal(invalid.status, 400, `${query} should be rejected`);
    }
  });

  test('reading range filters support monthly chart data and reject invalid ranges', async () => {
    const token = await newUser();
    const today = new Date();
    const inRange = new Date(today.getFullYear(), today.getMonth(), 1);
    const outOfRange = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const inRangeDate = todayString(inRange);
    const outOfRangeDate = todayString(outOfRange);

    await call('POST', '/readings', {
      token,
      body: { reading_date: inRangeDate, slot: 'fasting', value: 101 },
    });
    await call('POST', '/readings', {
      token,
      body: { reading_date: outOfRangeDate, slot: 'fasting', value: 102 },
    });

    const range = await call('GET', `/readings?from=${inRangeDate}&to=${todayString()}`, { token });
    assert.equal(range.status, 200);
    assert.equal(range.data.total, 1);
    assert.equal(range.data.readings[0].reading_date, inRangeDate);

    assert.equal((await call('GET', `/readings?from=${inRangeDate}`, { token })).status, 400);
    assert.equal((await call('GET', `/readings?from=${todayString()}&to=${inRangeDate}`, { token })).status, 400);
    assert.equal((await call('GET', `/readings?date=${inRangeDate}&from=${inRangeDate}&to=${todayString()}`, { token })).status, 400);
  });

  test('daily report gives highest, lowest, average and the list of readings', async () => {
    const token = await newUser();
    const values = { fasting: 100, after_breakfast: 120, after_lunch: 131 };
    for (const [slot, value] of Object.entries(values)) {
      await call('POST', '/readings', { token, body: { reading_date: yesterday, slot, value } });
    }

    const report = await call('GET', `/reports/daily?date=${yesterday}`, { token });
    assert.equal(report.status, 200);
    assert.equal(report.data.count, 3);
    assert.equal(report.data.highest, 131);
    assert.equal(report.data.lowest, 100);
    assert.equal(report.data.average, 117);
    assert.equal(report.data.readings.length, 3);
    assert.equal(report.data.readings[0].slot, 'fasting', 'readings are listed in slot order');
  });

  test('month-to-date and previous-month reports include the right readings and statistics', async () => {
    const token = await newUser();
    const now = new Date();
    const firstOfMonth = todayString(new Date(now.getFullYear(), now.getMonth(), 1));
    const previousMonthFirst = todayString(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const previousMonthFifteenth = todayString(new Date(now.getFullYear(), now.getMonth() - 1, 15));
    const today = todayString();
    const entries = [
      [previousMonthFirst, 'fasting', 100],
      [previousMonthFifteenth, 'after_lunch', 101],
      [firstOfMonth, 'after_breakfast', 140],
      [today, 'after_dinner', 160],
    ];

    for (const [reading_date, slot, value] of entries) {
      const created = await call('POST', '/readings', { token, body: { reading_date, slot, value } });
      assert.equal(created.status, 201);
    }

    const previousMonth = await call('GET', `/reports/monthly?date=${today}`, { token });
    assert.equal(previousMonth.status, 200);
    assert.equal(previousMonth.data.count, 2);
    assert.equal(previousMonth.data.highest, 101);
    assert.equal(previousMonth.data.lowest, 100);
    assert.equal(previousMonth.data.average, 100.5);

    const monthToDate = await call('GET', `/reports/month-to-date?date=${today}`, { token });
    assert.equal(monthToDate.status, 200);
    assert.equal(monthToDate.data.count, 2);
    assert.equal(monthToDate.data.highest, 160);
    assert.equal(monthToDate.data.lowest, 140);
    assert.equal(monthToDate.data.average, 150);
  });

  test('empty report returns count 0 and null statistics', async () => {
    const token = await newUser();
    const report = await call('GET', `/reports/monthly?date=${yesterday}`, { token });
    assert.equal(report.status, 200);
    assert.deepEqual(
      { count: report.data.count, highest: report.data.highest, average: report.data.average },
      { count: 0, highest: null, average: null },
    );
  });

  test('future report dates are rejected', async () => {
    const token = await newUser();
    const future = todayString(new Date(Date.now() + 5 * 86400000));
    const res = await call('GET', `/reports/daily?date=${future}`, { token });
    assert.equal(res.status, 400);
    assert.equal(res.data.error, 'Date cannot be in the future.');
  });
});
