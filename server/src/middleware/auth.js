import jwt from 'jsonwebtoken';

/** Builds middleware that requires a valid "Authorization: Bearer <token>" header and sets req.user.id. */
export function createRequireAuth(jwtSecret) {
  return function requireAuth(req, res, next) {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Please log in first.' });
    }
    try {
      const payload = jwt.verify(token, jwtSecret);
      req.user = { id: Number(payload.sub) };
      return next();
    } catch {
      return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
    }
  };
}
