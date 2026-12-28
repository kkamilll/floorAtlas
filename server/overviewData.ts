import { IT_ASSET_TYPES } from './assetTypes.js';

// Bez zależności od bazy i Expressa: korzysta z tego także demo działające w przeglądarce.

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

export interface StoredElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  props?: Record<string, unknown>;
}

export interface BuildingData {
  id: string;
  name: string;
  address: string;
  description: string;
}

export interface FloorData {
  id: string;
  buildingId: string;
  name: string;
  floorNumber: number;
  description: string;
  updatedAt: string;
  elements: StoredElement[];
  cableCount: number;
}

export function buildOverview(buildings: BuildingData[], floorData: FloorData[]) {
  const floors = floorData.map(({ elements, cableCount, ...floor }) => {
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
  return {
    summary: {
      buildings: buildings.length,
      floors: floors.length,
      itAssets: sum('itAssets'),
      repair: sum('repair'),
      cables: sum('cables')
    },
    buildings: buildings.map((b) => ({ ...b, floors: floors.filter((f) => f.buildingId === b.id) }))
  };
}

/** Cały sprzęt IT ze wszystkich budynków, razem z położeniem. */
export function buildInventory(buildings: BuildingData[], floors: FloorData[]) {
  return buildings.flatMap((building) =>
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
  );
}

/** Nazwy typów zna tylko frontend, więc sam podaje w `types` typy pasujące do zapytania. */
export function searchFloors(
  buildings: BuildingData[],
  floors: FloorData[],
  text: string,
  types: ReadonlySet<string>
) {
  const query = text.trim().toLowerCase();
  const results: unknown[] = [];
  if (query.length < 2) return results;
  const buildingNames = new Map(buildings.map((b) => [b.id, b.name]));

  for (const floor of floors) {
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
        return results;
      }
    }
  }
  return results;
}
