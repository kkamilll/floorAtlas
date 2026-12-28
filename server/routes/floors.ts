import express, { Router } from 'express';
import { db, transaction } from '../db.js';
import { HttpError, newId, parse } from '../http.js';
import {
  FloorCreateSchema,
  FloorStateSchema,
  FloorUpdateSchema,
  IdSchema,
  UnderlaySchema
} from '../schemas.js';
import { canRead, canWrite } from '../security.js';

export const floorsRouter = Router();

function assertBuildingExists(id: string) {
  if (!db.prepare('SELECT 1 FROM buildings WHERE id = ?').get(id)) {
    throw new HttpError(404, 'Wybrany budynek nie istnieje.');
  }
}

function assertFloorExists(id: string) {
  if (!db.prepare('SELECT 1 FROM rooms WHERE id = ?').get(id)) {
    throw new HttpError(404, 'To piętro nie istnieje lub zostało usunięte.');
  }
}

function getState(floorId: string) {
  return db
    .prepare('SELECT state_json AS json, updated_at AS savedAt FROM room_states WHERE room_id = ?')
    .get(floorId) as { json: string; savedAt: string } | undefined;
}

function getUnderlay(floorId: string) {
  const row = db
    .prepare('SELECT placement_json AS json, version FROM room_underlays WHERE room_id = ?')
    .get(floorId) as { json: string; version: string } | undefined;
  return row ? { ...JSON.parse(row.json), version: row.version } : null;
}

/** Rozpoznaje obraz po zawartości, bo nagłówek żądania może być dowolny. */
function imageType(data: Buffer): string | null {
  if (data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

floorsRouter.get('/', ...canRead, (_req, res) => {
  const floors = db
    .prepare(
      `SELECT r.id, r.name, r.building_id AS buildingId, b.name AS buildingName, r.floor_number AS floorNumber
       FROM rooms r JOIN buildings b ON b.id = r.building_id
       ORDER BY b.created_at, r.floor_number, r.sort_order, r.id`
    )
    .all();
  res.json(floors);
});

floorsRouter.post('/', ...canWrite, (req, res) => {
  const { buildingId, name, floorNumber, description, cloneFromId } = parse(FloorCreateSchema, req.body);
  const id = newId('floor');
  const now = new Date().toISOString();

  transaction(() => {
    assertBuildingExists(buildingId);
    if (cloneFromId) assertFloorExists(cloneFromId);
    db.prepare(
      'INSERT INTO rooms (id, building_id, name, floor_number, description, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, buildingId, name, floorNumber, description, now);
    if (cloneFromId) {
      db.prepare(
        'INSERT INTO room_states (room_id, state_json, updated_at) SELECT ?, state_json, ? FROM room_states WHERE room_id = ?'
      ).run(id, now, cloneFromId);
      db.prepare(
        `INSERT INTO room_underlays (room_id, mime, image, placement_json, version)
         SELECT ?, mime, image, placement_json, version FROM room_underlays WHERE room_id = ?`
      ).run(id, cloneFromId);
    }
  });
  res.status(201).json({ id });
});

floorsRouter.put('/:id', ...canWrite, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  const { buildingId, name, floorNumber, description } = parse(FloorUpdateSchema, req.body);
  assertFloorExists(id);
  if (buildingId) assertBuildingExists(buildingId);
  db.prepare(
    `UPDATE rooms SET
       building_id = COALESCE(?, building_id),
       name = COALESCE(?, name),
       floor_number = COALESCE(?, floor_number),
       description = COALESCE(?, description),
       updated_at = ?
     WHERE id = ?`
  ).run(
    buildingId ?? null,
    name ?? null,
    floorNumber ?? null,
    description ?? null,
    new Date().toISOString(),
    id
  );
  res.json({ success: true });
});

floorsRouter.delete('/:id', ...canWrite, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  assertFloorExists(id);
  db.prepare('DELETE FROM rooms WHERE id = ?').run(id);
  res.json({ success: true });
});

floorsRouter.get('/:id/state', ...canRead, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  assertFloorExists(id);
  const state = getState(id);
  if (!state) {
    res.json({ elements: [], cables: [], savedAt: null, underlay: getUnderlay(id) });
    return;
  }
  const { elements = [], cables = [] } = JSON.parse(state.json);
  res.json({ elements, cables, savedAt: state.savedAt, underlay: getUnderlay(id) });
});

floorsRouter.put('/:id/state', ...canWrite, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  const { baseVersion, ...map } = parse(FloorStateSchema, req.body);

  const savedAt = transaction(() => {
    assertFloorExists(id);
    const current = getState(id)?.savedAt ?? null;
    if (baseVersion !== undefined && baseVersion !== current) {
      throw new HttpError(409, 'Ten rzut został w międzyczasie zmieniony przez kogoś innego.');
    }
    // Znacznik musi rosnąć nawet przy dwóch zapisach w tej samej milisekundzie.
    const now = new Date(Math.max(Date.now(), current ? Date.parse(current) + 1 : 0)).toISOString();
    db.prepare(
      `INSERT INTO room_states (room_id, state_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(room_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`
    ).run(id, JSON.stringify(map), now);
    db.prepare('UPDATE rooms SET updated_at = ? WHERE id = ?').run(now, id);
    return now;
  });
  res.json({ savedAt });
});

// --- PODKŁAD ---

floorsRouter.get('/:id/underlay/image', ...canRead, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  const row = db.prepare('SELECT mime, image FROM room_underlays WHERE room_id = ?').get(id) as
    { mime: string; image: Uint8Array } | undefined;
  if (!row) throw new HttpError(404, 'To piętro nie ma podkładu.');
  // Adres zawiera wersję obrazu, więc przeglądarka może go zapamiętać.
  res.set('Cache-Control', 'private, max-age=31536000, immutable').type(row.mime).send(Buffer.from(row.image));
});

floorsRouter.put(
  '/:id/underlay/image',
  ...canWrite,
  express.raw({ type: 'image/*', limit: '16mb' }),
  (req, res) => {
    const id = parse(IdSchema, req.params.id);
    const placement = parse(UnderlaySchema, req.query);
    const mime = Buffer.isBuffer(req.body) ? imageType(req.body) : null;
    if (!mime) throw new HttpError(400, 'Podkład musi być obrazem PNG, JPG lub WebP.');
    assertFloorExists(id);
    const version = newId('img');
    db.prepare(
      `INSERT INTO room_underlays (room_id, mime, image, placement_json, version) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(room_id) DO UPDATE SET mime = excluded.mime, image = excluded.image,
         placement_json = excluded.placement_json, version = excluded.version`
    ).run(id, mime, req.body, JSON.stringify(placement), version);
    res.json({ ...placement, version });
  }
);

floorsRouter.put('/:id/underlay', ...canWrite, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  const placement = parse(UnderlaySchema, req.body);
  const { changes } = db
    .prepare('UPDATE room_underlays SET placement_json = ? WHERE room_id = ?')
    .run(JSON.stringify(placement), id);
  if (!changes) throw new HttpError(404, 'Podkład został w międzyczasie usunięty.');
  res.json({ success: true });
});

floorsRouter.delete('/:id/underlay', ...canWrite, (req, res) => {
  db.prepare('DELETE FROM room_underlays WHERE room_id = ?').run(parse(IdSchema, req.params.id));
  res.json({ success: true });
});
