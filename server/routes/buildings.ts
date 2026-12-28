import { Router } from 'express';
import { db, transaction } from '../db.js';
import { HttpError, newId, parse } from '../http.js';
import { BuildingCreateSchema, BuildingUpdateSchema, IdSchema } from '../schemas.js';
import { canWrite } from '../security.js';

export const buildingsRouter = Router();

buildingsRouter.post('/', ...canWrite, (req, res) => {
  const { name, address, description } = parse(BuildingCreateSchema, req.body);
  const id = newId('bld');
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO buildings (id, name, address, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, name, address, description, now, now);
  res.status(201).json({ id });
});

buildingsRouter.put('/:id', ...canWrite, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  const { name, address, description } = parse(BuildingUpdateSchema, req.body);
  const { changes } = db
    .prepare(
      `UPDATE buildings SET
         name = COALESCE(?, name),
         address = COALESCE(?, address),
         description = COALESCE(?, description),
         updated_at = ?
       WHERE id = ?`
    )
    .run(name ?? null, address ?? null, description ?? null, new Date().toISOString(), id);
  if (!changes) throw new HttpError(404, 'Nie znaleziono budynku.');
  res.json({ success: true });
});

buildingsRouter.delete('/:id', ...canWrite, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  transaction(() => {
    if (!db.prepare('SELECT 1 FROM buildings WHERE id = ?').get(id)) {
      throw new HttpError(404, 'Nie znaleziono budynku.');
    }
    const { cnt } = db.prepare('SELECT COUNT(*) AS cnt FROM buildings').get() as { cnt: number };
    if (cnt <= 1) throw new HttpError(400, 'Nie można usunąć ostatniego budynku.');
    db.prepare('DELETE FROM rooms WHERE building_id = ?').run(id);
    db.prepare('DELETE FROM buildings WHERE id = ?').run(id);
  });
  res.json({ success: true });
});
