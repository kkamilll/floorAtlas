import { Router } from 'express';
import { db } from '../db.js';
import { HttpError, parse } from '../http.js';
import { UserCreateSchema, UserIdSchema, UserUpdateSchema } from '../schemas.js';
import { adminRead, adminWrite, hashPassword, type AuthedRequest } from '../security.js';

export const usersRouter = Router();

usersRouter.get('/', ...adminRead, (_req: AuthedRequest, res) => {
  res.json(db.prepare('SELECT id, username, role, created_at AS createdAt FROM users ORDER BY id').all());
});

usersRouter.post('/', ...adminWrite, (req: AuthedRequest, res) => {
  const { username, password, role } = parse(UserCreateSchema, req.body);
  if (db.prepare('SELECT 1 FROM users WHERE username = ? COLLATE NOCASE').get(username)) {
    throw new HttpError(409, 'Użytkownik o takim loginie już istnieje.');
  }
  const createdAt = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)')
    .run(username, hashPassword(password), role, createdAt);
  res.status(201).json({ id: Number(result.lastInsertRowid), username, role, createdAt });
});

usersRouter.put('/:id', ...adminWrite, (req: AuthedRequest, res) => {
  const id = parse(UserIdSchema, req.params.id);
  const { role, password } = parse(UserUpdateSchema, req.body);

  const target = db.prepare('SELECT role FROM users WHERE id = ?').get(id) as { role: string } | undefined;
  if (!target) throw new HttpError(404, 'Nie znaleziono użytkownika.');

  if (role && role !== 'admin' && target.role === 'admin') {
    const { cnt } = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get() as {
      cnt: number;
    };
    if (cnt <= 1) throw new HttpError(400, 'Nie można odebrać roli ostatniemu administratorowi.');
  }

  if (role) db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
  if (password) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), id);
    // Zmiana hasła wylogowuje użytkownika wszędzie, poza bieżącą sesją administratora.
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(id, req.sessionTokenHash!);
  }
  res.json({ success: true });
});

usersRouter.delete('/:id', ...adminWrite, (req: AuthedRequest, res) => {
  const id = parse(UserIdSchema, req.params.id);
  if (req.user!.id === id) throw new HttpError(400, 'Nie możesz usunąć własnego konta.');
  const { changes } = db.prepare('DELETE FROM users WHERE id = ?').run(id);
  if (!changes) throw new HttpError(404, 'Nie znaleziono użytkownika.');
  res.json({ success: true });
});
