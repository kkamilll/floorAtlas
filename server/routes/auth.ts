import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { db } from '../db.js';
import { HttpError, parse, safeEqual } from '../http.js';
import { AuthLoginSchema, AuthSetupSchema, ChangeOwnPasswordSchema } from '../schemas.js';
import {
  DUMMY_PASSWORD_HASH,
  clearSessionCookie,
  createSession,
  getSessionFromRequest,
  hashPassword,
  requireAuth,
  requireCsrf,
  setSessionCookie,
  verifyPassword,
  type AuthUser,
  type AuthedRequest
} from '../security.js';

export const authRouter = Router();

// Liczone są tylko nieudane próby, żeby nie blokować zwykłego logowania.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Zbyt wiele prób. Spróbuj ponownie za kilka minut.' }
});

function hasAnyUsers(): boolean {
  return db.prepare('SELECT 1 FROM users LIMIT 1').get() !== undefined;
}

authRouter.get('/me', (req, res) => {
  const session = getSessionFromRequest(req);
  const needsSetup = !session && !hasAnyUsers();
  res.json({
    authenticated: Boolean(session),
    needsSetup,
    setupTokenRequired: needsSetup && Boolean(config.setupToken),
    user: session?.user ?? null,
    csrfToken: session?.csrfToken ?? null
  });
});

authRouter.post('/setup', authLimiter, (req, res) => {
  if (hasAnyUsers()) throw new HttpError(403, 'Konto administratora już istnieje.');
  const { username, password, setupToken } = parse(AuthSetupSchema, req.body);
  if (config.setupToken && !safeEqual(setupToken, config.setupToken)) {
    throw new HttpError(403, 'Nieprawidłowy token instalacyjny.');
  }

  const result = db
    .prepare('INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)')
    .run(username, hashPassword(password), 'admin', new Date().toISOString());
  const user: AuthUser = { id: Number(result.lastInsertRowid), username, role: 'admin' };

  const session = createSession(user.id);
  setSessionCookie(req, res, session.token, session.expiresAt);
  res.status(201).json({ authenticated: true, needsSetup: false, user, csrfToken: session.csrfToken });
});

authRouter.post('/login', authLimiter, (req, res) => {
  const { username, password } = parse(AuthLoginSchema, req.body);
  const row = db
    .prepare(
      // Wielkość liter nie ma znaczenia; dokładne trafienie wygrywa w bazach ze starszych wersji.
      `SELECT id, username, password_hash, role FROM users
       WHERE username = ? COLLATE NOCASE ORDER BY username = ? DESC LIMIT 1`
    )
    .get(username, username) as (AuthUser & { password_hash: string }) | undefined;

  // Hasło jest sprawdzane także dla nieistniejącego loginu, by czas odpowiedzi go nie zdradzał.
  const passwordValid = verifyPassword(password, row?.password_hash ?? DUMMY_PASSWORD_HASH);
  if (!row || !passwordValid) throw new HttpError(401, 'Nieprawidłowy login lub hasło.');

  const session = createSession(row.id);
  setSessionCookie(req, res, session.token, session.expiresAt);
  res.json({
    authenticated: true,
    needsSetup: false,
    user: { id: row.id, username: row.username, role: row.role },
    csrfToken: session.csrfToken
  });
});

authRouter.post('/logout', requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash!);
  clearSessionCookie(req, res);
  res.json({ success: true });
});

authRouter.post('/change-password', authLimiter, requireAuth, requireCsrf, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = parse(ChangeOwnPasswordSchema, req.body);
  const userId = req.user!.id;
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId) as {
    password_hash: string;
  };
  if (!verifyPassword(currentPassword, row.password_hash)) {
    throw new HttpError(400, 'Obecne hasło jest nieprawidłowe.');
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), userId);
  // Pozostałe urządzenia zostają wylogowane.
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(userId, req.sessionTokenHash!);
  res.json({ success: true });
});
