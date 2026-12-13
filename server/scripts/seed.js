// Creates a demo user with about 45 days of sample readings.
// Run with: npm run seed   (safe to run again; existing readings are left alone)
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { runMigrations } from '../src/db/migrate.js';
import { todayString, SLOTS } from '../src/services/validation.js';

export const DEMO_EMAIL = 'demo@sweety.local';
export const DEMO_PASSWORD = 'demo1234'; // demo data only, never use this for a real account

// Typical ranges per slot in mg/dl: fasting readings run lower than after meals.
const RANGES = {
  fasting: [85, 125],
  after_breakfast: [110, 170],
  after_lunch: [115, 180],
  after_dinner: [100, 160],
};

const randomBetween = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

function dateDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return todayString(d);
}

async function main() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await runMigrations(pool);

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ('Demo Patient', $1, $2)
       ON CONFLICT (email) DO UPDATE SET name = users.name
       RETURNING id`,
      [DEMO_EMAIL, passwordHash],
    );
    const userId = rows[0].id;

    // Days 1 to 45 ago, so both the previous month and month-to-date have data.
    let inserted = 0;
    for (let days = 45; days >= 1; days--) {
      const date = dateDaysAgo(days);
      for (const slot of Object.keys(SLOTS)) {
        if (Math.random() < 0.15) continue; // skip some slots so the data looks realistic
        const [min, max] = RANGES[slot];
        const result = await pool.query(
          `INSERT INTO readings (user_id, reading_date, slot, value)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
          [userId, date, slot, randomBetween(min, max)],
        );
        inserted += result.rowCount;
      }
    }

    console.log(`Seed complete. Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
    console.log(`Inserted ${inserted} new readings.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exitCode = 1;
});
