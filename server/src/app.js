import express from 'express';
import cors from 'cors';
import { createRequireAuth } from './middleware/auth.js';
import { notFound, errorHandler } from './middleware/errors.js';
import { createAuthRouter } from './routes/auth.js';
import { createReadingsRouter } from './routes/readings.js';
import { createReportsRouter } from './routes/reports.js';

/** Builds the Express app. The pool and secrets are passed in so tests can use their own database. */
export function createApp({ pool, jwtSecret, clientOrigin }) {
  const requireAuth = createRequireAuth(jwtSecret);
  const app = express();

  app.use(cors({ origin: clientOrigin }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', createAuthRouter({ pool, jwtSecret, requireAuth }));
  app.use('/api/readings', createReadingsRouter({ pool, requireAuth }));
  app.use('/api/reports', createReportsRouter({ pool, requireAuth }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
