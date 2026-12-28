import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { config } from './config.js';
import { db } from './db.js';
import { HttpError, safeEqual } from './http.js';

const SESSION_COOKIE_NAME = 'flooratlas_sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dni od ostatniej aktywności

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  csrfToken?: string;
  sessionTokenHash?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

// Stały hash pomocniczy zapobiegający enumeracji loginów przez pomiar czasu odpowiedzi (timing attack)
export const DUMMY_PASSWORD_HASH = hashPassword('dummy-anti-timing-enumeration-secret');

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: number): { token: string; csrfToken: string; expiresAt: number } {
  // Oczyść wygasłe sesje
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());

  const token = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const now = new Date().toISOString();

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(tokenHash, userId, csrfToken, expiresAt, now);

  return { token, csrfToken, expiresAt };
}

function cookieOptions(req: Request) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || config.forceSecureCookie,
    path: '/'
  } as const;
}

export function setSessionCookie(req: Request, res: Response, token: string, expiresAt: number) {
  res.cookie(SESSION_COOKIE_NAME, token, { ...cookieOptions(req), expires: new Date(expiresAt) });
}

export function clearSessionCookie(req: Request, res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, cookieOptions(req));
}

export function getSessionFromRequest(
  req: Request
): { user: AuthUser; csrfToken: string; tokenHash: string; expiresAt: number } | null {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (!token || typeof token !== 'string' || token.length < 32) return null;

  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(
      `
    SELECT s.token_hash, s.csrf_token, s.expires_at, u.id, u.username, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `
    )
    .get(tokenHash) as
    | {
        token_hash: string;
        csrf_token: string;
        expires_at: number;
        id: number;
        username: string;
        role: UserRole;
      }
    | undefined;

  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    user: { id: row.id, username: row.username, role: row.role },
    csrfToken: row.csrf_token,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at
  };
}

/** Przedłuża używaną sesję, żeby nie wygasła w trakcie pracy. Zapis najwyżej raz na kilka dni. */
function extendSession(req: Request, res: Response, tokenHash: string, expiresAt: number) {
  if (expiresAt - Date.now() > SESSION_TTL_MS / 2) return;
  const renewed = Date.now() + SESSION_TTL_MS;
  db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(renewed, tokenHash);
  setSessionCookie(req, res, req.cookies[SESSION_COOKIE_NAME], renewed);
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const session = getSessionFromRequest(req);
  if (!session) throw new HttpError(401, 'Sesja wygasła. Zaloguj się ponownie.');
  req.user = session.user;
  req.csrfToken = session.csrfToken;
  req.sessionTokenHash = session.tokenHash;
  extendSession(req, res, session.tokenHash, session.expiresAt);
  next();
}

export function requireCsrf(req: AuthedRequest, _res: Response, next: NextFunction) {
  if (!req.csrfToken || !safeEqual(req.get('x-csrf-token') || '', req.csrfToken)) {
    throw new HttpError(403, 'Nieprawidłowy token CSRF. Odśwież stronę.');
  }
  next();
}

function requireRole(roles: UserRole[], message: string) {
  return (req: AuthedRequest, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) throw new HttpError(403, message);
    next();
  };
}

/** Zestawy middleware dla tras: odczyt, edycja map, zarządzanie kontami. */
export const canRead: RequestHandler[] = [requireAuth];
export const canWrite: RequestHandler[] = [
  requireAuth,
  requireRole(['admin', 'editor'], 'Twoje konto ma uprawnienia tylko do podglądu.'),
  requireCsrf
];
export const adminRead: RequestHandler[] = [
  requireAuth,
  requireRole(['admin'], 'Wymagane uprawnienia administratora.')
];
export const adminWrite: RequestHandler[] = [...adminRead, requireCsrf];
