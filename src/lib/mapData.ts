import { ASSET_DEFINITIONS, CABLE_TYPES, DEVICE_STATUSES } from '../data/assets';
import type { Cable, CableTypeId, DeviceStatusId, ElementProps, MapData, MapElement } from '../types/map';

const MAX_COORDINATE = 50000;
const MAX_SIZE = 20000;
const MAX_ELEMENTS = 2500;
const MAX_CABLES = 5000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function number(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanProps(value: unknown): ElementProps {
  const props: ElementProps = {};
  if (!isRecord(value)) return props;
  for (const [key, v] of Object.entries(value)) {
    if (key.length > 64) continue;
    if (typeof v === 'string') props[key] = v.slice(0, 500);
    else if (typeof v === 'number' || typeof v === 'boolean') props[key] = v;
  }
  if (props.status && !(props.status in DEVICE_STATUSES)) props.status = 'active' satisfies DeviceStatusId;
  return props;
}

/**
 * Oczyszcza dane z importowanego pliku: pomija nieznane obiekty i kable bez końców,
 * a liczby sprowadza do zakresu przyjmowanego przez serwer.
 */
export function normalizeMapData(input: unknown): MapData & { skipped: number } {
  if (!isRecord(input) || !Array.isArray(input.elements)) {
    throw new Error('To nie jest plik z planem piętra.');
  }
  let skipped = 0;
  const elements = new Map<string, MapElement>();

  for (const raw of input.elements) {
    const def = isRecord(raw) && typeof raw.type === 'string' ? ASSET_DEFINITIONS[raw.type] : undefined;
    if (!def || typeof raw.id !== 'string' || !raw.id || raw.id.length > 80 || elements.has(raw.id)) {
      skipped++;
      continue;
    }
    elements.set(raw.id, {
      id: raw.id,
      type: def.type,
      x: number(raw.x, 0, -MAX_COORDINATE, MAX_COORDINATE),
      y: number(raw.y, 0, -MAX_COORDINATE, MAX_COORDINATE),
      width: number(raw.width, def.width, 4, MAX_SIZE),
      height: number(raw.height, def.height, 4, MAX_SIZE),
      rotation: number(raw.rotation, 0, -360, 360),
      locked: raw.locked === true,
      props: cleanProps(raw.props)
    });
  }

  const cables = new Map<string, Cable>();
  for (const raw of Array.isArray(input.cables) ? input.cables : []) {
    if (
      !isRecord(raw) ||
      typeof raw.id !== 'string' ||
      !raw.id ||
      raw.id.length > 80 ||
      cables.has(raw.id) ||
      !elements.has(String(raw.fromId)) ||
      !elements.has(String(raw.toId)) ||
      raw.fromId === raw.toId
    ) {
      skipped++;
      continue;
    }
    const type = (String(raw.type) in CABLE_TYPES ? raw.type : 'lan') as CableTypeId;
    cables.set(raw.id, {
      id: raw.id,
      fromId: String(raw.fromId),
      toId: String(raw.toId),
      type,
      color: CABLE_TYPES[type].color,
      label: typeof raw.label === 'string' ? raw.label.slice(0, 120) : ''
    });
  }

  if (elements.size > MAX_ELEMENTS || cables.size > MAX_CABLES) {
    throw new Error(`Plan jest za duży (limit: ${MAX_ELEMENTS} obiektów i ${MAX_CABLES} kabli).`);
  }
  return { elements: [...elements.values()], cables: [...cables.values()], skipped };
}
