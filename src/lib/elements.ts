import { ASSET_DEFINITIONS, DEVICE_STATUSES } from '../data/assets';
import type { DeviceStatus, MapElement } from '../types/map';

/** Nazwa rodzaju obiektu; własne rodzaje mają ją zapisaną w obiekcie. */
export function typeName(el: Pick<MapElement, 'type' | 'props'>): string {
  return el.props.kind || ASSET_DEFINITIONS[el.type]?.name || el.type;
}

/** Obiekty spoza ewidencji, które mają własne nazwy i da się je wyszukać. */
export function isNamed(type: string): boolean {
  return type === 'station' || type === 'custom_object';
}

export function elementName(el: MapElement | undefined): string {
  if (!el) return 'Usunięty obiekt';
  return (isNamed(el.type) && el.props.label) || el.props.employee || el.props.label || typeName(el);
}

export function elementStatus(el: MapElement): DeviceStatus {
  return DEVICE_STATUSES[el.props.status ?? 'active'] ?? DEVICE_STATUSES.active;
}

export function matchesQuery(el: MapElement, query: string): boolean {
  const q = query.trim().toLowerCase();
  const p = el.props;
  return [
    typeName(el),
    p.label,
    p.employee,
    p.department,
    p.model,
    p.serialNumber,
    p.ipAddress,
    p.macAddress,
    p.switchPort
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(q);
}

/** Odmiana rzeczownika po liczbie: 1 kabel, 2 kable, 5 kabli. */
export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (n === 1) return `${n} ${one}`;
  return `${n} ${mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many}`;
}
