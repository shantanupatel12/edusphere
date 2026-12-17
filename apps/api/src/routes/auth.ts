import { Router } from 'express';
import { z } from 'zod';
import { q, h, body, sha, rateLimit, AppError, audit } from '../lib/core.js';
import { authenticate, checkPassword, hashPassword, startSession, readRefresh } from '../lib/auth.js';

export const DEMO_EMAILS = { learner: 'learner@demo.test', instructor: 'instructor@demo.test', author: 'author@demo.test', assessor: 'assessor@demo.test', admin: 'admin@demo.test' } as const;
export const auth = Router();
auth.use(rateLimit(Number(process.env.AUTH_RATE_LIMIT ?? 60), 60_000));

auth.post('/login', h(async (req, res) => {
  const b = body(z.object({ email: z.email(), password: z.string().min(1).max(200) }), req);
  const [u] = await q('SELECT id,password_hash FROM users WHERE email=$1', [b.email.toLowerCase()]);
  if (!u || !checkPassword(b.password, u.password_hash)) throw new AppError(401, 'BAD_CREDENTIALS', 'Wrong email or password');
  res.json(await startSession(res, u.id));
}));
auth.post('/register', h(async (req, res) => {
  const b = body(z.object({ name: z.string().trim().min(2).max(80), email: z.email(), password: z.string().min(10).max(200) }), req);
  const [org] = await q('SELECT id FROM organizations ORDER BY name LIMIT 1');
  const [u] = await q(`INSERT INTO users(org_id,email,name,role,password_hash) VALUES ($1,$2,$3,'learner',$4) ON CONFLICT (email) DO NOTHING RETURNING id`,
    [org!.id, b.email.toLowerCase(), b.name, hashPassword(b.password)]);
  if (!u) throw new AppError(409, 'EMAIL_TAKEN', 'This email is already registered');
  res.status(201).json(await startSession(res, u.id));
}));
auth.get('/config', (_req, res) => { res.json({ demo: process.env.DEMO_MODE === 'true' }); });
auth.post('/demo', h(async (req, res) => {
  if (process.env.DEMO_MODE !== 'true') throw new AppError(404, 'NOT_FOUND', 'Demo login is disabled');
  const b = body(z.object({ role: z.enum(['learner', 'instructor', 'author', 'assessor', 'admin']) }), req);
  const [u] = await q('SELECT id FROM users WHERE email=$1', [DEMO_EMAILS[b.role]]);
  if (!u) throw new AppError(503, 'NOT_SEEDED', 'Run the seed script first');
  res.json(await startSession(res, u.id));
}));
auth.post('/refresh', h(async (req, res) => {
  const token = readRefresh(req);
  const [row] = token ? await q('SELECT *, expires_at > now() AS live FROM refresh_tokens WHERE token_hash=$1', [sha(token)]) : [];
  if (!row || !row.live) throw new AppError(401, 'UNAUTHORIZED', 'Please sign in');
  const claimed = await q('UPDATE refresh_tokens SET used_at=now() WHERE token_hash=$1 AND used_at IS NULL RETURNING 1', [row.token_hash]);
  if (!claimed.length) { // reuse of a rotated token: revoke the whole family
    await q('DELETE FROM refresh_tokens WHERE family=$1', [row.family]);
    throw new AppError(401, 'TOKEN_REUSED', 'Please sign in again');
  }
  res.json(await startSession(res, row.user_id, row.family));
}));
auth.post('/logout', h(async (req, res) => {
  const token = readRefresh(req);
  if (token) await q('DELETE FROM refresh_tokens WHERE family IN (SELECT family FROM refresh_tokens WHERE token_hash=$1)', [sha(token)]);
  res.clearCookie('rt', { path: '/api/v1/auth' }).status(204).end();
}));
auth.get('/me', authenticate, h(async (req, res) => { const { id, name, email, role } = req.user; res.json({ id, name, email, role }); }));
