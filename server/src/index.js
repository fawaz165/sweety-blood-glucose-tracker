import 'dotenv/config';
import pg from 'pg';
import { createApp } from './app.js';

const { DATABASE_URL, JWT_SECRET, PORT = 4000, CLIENT_ORIGIN = 'http://localhost:5173' } = process.env;

if (!DATABASE_URL) throw new Error('DATABASE_URL is missing. Copy .env.example to server/.env and fill it in.');
if (!JWT_SECRET) throw new Error('JWT_SECRET is missing. Copy .env.example to server/.env and fill it in.');

const pool = new pg.Pool({ connectionString: DATABASE_URL });
const app = createApp({ pool, jwtSecret: JWT_SECRET, clientOrigin: CLIENT_ORIGIN });

app.listen(Number(PORT), () => {
  console.log(`Sweety API listening on http://localhost:${PORT}`);
});
