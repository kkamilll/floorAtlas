import { Router } from 'express';
import { IT_ASSET_TYPES } from '../assetTypes.js';
import { db } from '../db.js';
import { SearchTypesSchema } from '../schemas.js';
import { parse } from '../http.js';
import { canRead } from '../security.js';

export const overviewRouter = Router();

const PREVIEW_LIMIT = 220;
const SEARCH_LIMIT = 25;
/** Obiekty spoza ewidencji, które też mają własne nazwy. */
const NAMED_TYPES = new Set(['station', 'custom_object']);
const SEARCH_FIELDS = [
  'kind',
  'label',
  'employee',
  'department',
  'model',
  'serialNumber',
  'ipAddress',
  'macAddress',
  'switchPort'
] as const;

interface StoredElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  props?: Record<string, unknown>;
}

interface FloorRow {
  id: string;
  buildingId: string;
  name: string;
  floorNumber: number;
  description: string;
  updatedAt: string;
  json: string | null;
}

function readFloors(): Array<Omit<FloorRow, 'json'> & { elements: StoredElement[]; cableCount: number }> {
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
    .all() as Array<{
    id: string;
    name: string;
    address: string;
    description: string;
  }>;
}

overviewRouter.get('/overview', ...canRead, (_req, res) => {
  const buildings = readBuildings();
  const floors = readFloors().map(({ elements, cableCount, ...floor }) => {
    const itAssets = elements.filter((e) => IT_ASSET_TYPES.has(e.type));
    return {
      ...floor,
      stats: {
        itAssets: itAssets.length,
        repair: itAssets.filter((e) => e.props?.status === 'repair').length,
        cables: cableCount
      },
      // Uproszczona geometria do miniatury na karcie piętra.
      preview: elements.slice(0, PREVIEW_LIMIT).map((e) => ({
        t: e.type,
        x: Math.round(e.x),
        y: Math.round(e.y),
        w: Math.round(e.width),
        h: Math.round(e.height),
        r: e.rotation || undefined,
        c: e.props?.borderColor,
        s: e.props?.status
      }))
    };
  });

  const sum = (key: 'itAssets' | 'repair' | 'cables') => floors.reduce((total, f) => total + f.stats[key], 0);
  res.json({
    summary: {
      buildings: buildings.length,
      floors: floors.length,
      itAssets: sum('itAssets'),
      repair: sum('repair'),
      cables: sum('cables')
    },
    buildings: buildings.map((b) => ({ ...b, floors: floors.filter((f) => f.buildingId === b.id) }))
  });
});

/** Cały sprzęt IT ze wszystkich budynków, razem z położeniem. */
overviewRouter.get('/inventory', ...canRead, (_req, res) => {
  const buildings = readBuildings();
  const floors = readFloors();
  res.json(
    buildings.flatMap((building) =>
      floors
        .filter((floor) => floor.buildingId === building.id)
        .flatMap((floor) =>
          floor.elements
            .filter((el) => IT_ASSET_TYPES.has(el.type))
            .map((el) => ({
              ...el,
              props: el.props ?? {},
              floorId: floor.id,
              floorName: floor.name,
              buildingId: building.id,
              buildingName: building.name
            }))
        )
    )
  );
});

overviewRouter.get('/search', ...canRead, (req, res) => {
  const query = String(req.query.q || '')
    .trim()
    .toLowerCase();
  // Nazwy typów zna tylko frontend, więc sam podaje typy pasujące do zapytania.
  const types = new Set(parse(SearchTypesSchema, req.query.types));
  if (query.length < 2) {
    res.json([]);
    return;
  }

  const buildingNames = new Map(readBuildings().map((b) => [b.id, b.name]));
  const results: unknown[] = [];

  for (const floor of readFloors()) {
    for (const el of floor.elements) {
      if (!IT_ASSET_TYPES.has(el.type) && !NAMED_TYPES.has(el.type)) continue;
      const props = el.props ?? {};
      const haystack = SEARCH_FIELDS.map((field) => props[field] || '')
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query) && !types.has(el.type)) continue;

      results.push({
        elementId: el.id,
        type: el.type,
        employee: props.employee || '',
        label: props.label || '',
        kind: props.kind || '',
        color: props.borderColor || '',
        icon: props.icon || '',
        model: props.model || '',
        ipAddress: props.ipAddress || '',
        serialNumber: props.serialNumber || '',
        floorId: floor.id,
        floorName: floor.name,
        buildingName: buildingNames.get(floor.buildingId) || ''
      });
      if (results.length >= SEARCH_LIMIT) {
        res.json(results);
        return;
      }
    }
  }
  res.json(results);
});
