import { Router } from 'express';
import { db } from '../db.js';
import { parse } from '../http.js';
import {
  buildInventory,
  buildOverview,
  searchFloors,
  type BuildingData,
  type FloorData
} from '../overviewData.js';
import { SearchTypesSchema } from '../schemas.js';
import { canRead } from '../security.js';

export const overviewRouter = Router();

type FloorRow = Omit<FloorData, 'elements' | 'cableCount'> & { json: string | null };

function readFloors(): FloorData[] {
  const rows = db
    .prepare(
      `SELECT r.id, r.building_id AS buildingId, r.name, r.floor_number AS floorNumber, r.description,
              r.updated_at AS updatedAt, s.state_json AS json
       FROM rooms r LEFT JOIN room_states s ON s.room_id = r.id
       ORDER BY r.floor_number, r.sort_order, r.id`
    )
    .all() as unknown as FloorRow[];

  return rows.map(({ json, ...floor }) => {
    try {
      const state = JSON.parse(json || '{}');
      return { ...floor, elements: state.elements ?? [], cableCount: state.cables?.length ?? 0 };
    } catch {
      console.error(`[Dane] Uszkodzony zapis piętra ${floor.id}`);
      return { ...floor, elements: [], cableCount: 0 };
    }
  });
}

function readBuildings() {
  return db
    .prepare('SELECT id, name, address, description FROM buildings ORDER BY created_at')
    .all() as unknown as BuildingData[];
}

overviewRouter.get('/overview', ...canRead, (_req, res) => {
  res.json(buildOverview(readBuildings(), readFloors()));
});

overviewRouter.get('/inventory', ...canRead, (_req, res) => {
  res.json(buildInventory(readBuildings(), readFloors()));
});

overviewRouter.get('/search', ...canRead, (req, res) => {
  const types = new Set(parse(SearchTypesSchema, req.query.types));
  res.json(searchFloors(readBuildings(), readFloors(), String(req.query.q || ''), types));
});
