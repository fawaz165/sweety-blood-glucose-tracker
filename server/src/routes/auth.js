import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { asyncHandler, HttpError } from '../middleware/errors.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SALT_ROUNDS = 10;
const TOKEN_TTL = '7d';

const signToken = (user, secret) => jwt.sign({ sub: String(user.id) }, secret, { expiresIn: TOKEN_TTL });
const publicUser = (row) => ({ id: row.id, name: row.name, email: row.email });
const textField = (value) => (typeof value === 'string' ? value.trim() : '');

export function createAuthRouter({ pool, jwtSecret, requireAuth }) {
  const router = Router();

  // POST /api/auth/register  { name, email, password }
  router.post('/register', asyncHandler(async (req, res) => {
    const name = textField(req.body?.name);
    const email = textField(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name) throw new HttpError(400, 'Please enter your name.');
    if (name.length > 100) throw new HttpError(400, 'Name must be 100 characters or fewer.');
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
    if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');
    // bcrypt only uses the first 72 bytes, so longer passwords would be silently truncated.
    if (Buffer.byteLength(password, 'utf8') > 72) throw new HttpError(400, 'Password must be 72 bytes or fewer.');

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    try {
      const { rows } = await pool.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
        [name, email, passwordHash],
      );
      res.status(201).json({ token: signToken(rows[0], jwtSecret), user: publicUser(rows[0]) });
    } catch (err) {
      if (err.code === '23505') throw new HttpError(409, 'An account with this email already exists.');
      throw err;
    }
  }));

  // POST /api/auth/login  { email, password }
  router.post('/login', asyncHandler(async (req, res) => {
    const email = textField(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) throw new HttpError(400, 'Please enter your email and password.');

    const { rows } = await pool.query(
      'SELECT id, name, email, password_hash FROM users WHERE email = $1',
      [email],
    );
    const user = rows[0];
    const passwordOk = user ? await bcrypt.compare(password, user.password_hash) : false;
    // Same message for "no such user" and "wrong password", so the form does not reveal which emails exist.
    if (!passwordOk) throw new HttpError(401, 'Invalid email or password.');

    res.json({ token: signToken(user, jwtSecret), user: publicUser(user) });
  }));

  // GET /api/auth/me  (used by the client to check a saved token is still valid)
  router.get('/me', requireAuth, asyncHandler(async (req, res) => {
    const { rows } = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [req.user.id]);
    if (!rows[0]) throw new HttpError(401, 'Please log in first.');
    res.json({ user: publicUser(rows[0]) });
  }));

  return router;
}
