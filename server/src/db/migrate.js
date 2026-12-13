// Creates the tables. Run with: npm run db:migrate
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));

export async function runMigrations(pool) {
  await pool.query(readFileSync(schemaPath, 'utf8'));
}

// Run directly (not imported by a test or the seed script): create a pool, migrate, close.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  runMigrations(pool)
    .then(() => console.log('Database schema is up to date.'))
    .catch((err) => {
      console.error('Migration failed:', err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
