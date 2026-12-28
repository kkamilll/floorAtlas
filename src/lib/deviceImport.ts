import { ASSET_DEFINITIONS, DEVICE_STATUSES } from '../data/assets';
import type { DeviceStatusId, ElementProps, InventoryDevice, MapElement } from '../types/map';
import { isAutoSerial, normalizeMac } from './duplicates';

type ImportField =
  | 'type'
  | 'employee'
  | 'department'
  | 'model'
  | 'cpuRam'
  | 'serialNumber'
  | 'ipAddress'
  | 'macAddress'
  | 'switchPort'
  | 'status'
  | 'floor'
  | 'building';

/** Numer kolumny w pliku dla każdego rozpoznanego pola. */
export type ColumnMap = Partial<Record<ImportField, number>>;

/** Pola w kolejności rozpoznawania; `names` to początki nagłówków bez polskich znaków. */
export const IMPORT_FIELDS: Array<{ id: ImportField; label: string; names: string[] }> = [
  { id: 'macAddress', label: 'Adres MAC', names: ['adres mac', 'mac'] },
  { id: 'ipAddress', label: 'Adres IP', names: ['adres ip', 'ip'] },
  {
    id: 'serialNumber',
    label: 'Numer seryjny',
    names: ['numer seryjny', 'nr seryjny', 'nr ser', 's/n', 'sn', 'serial', 'numer inwentarzowy', 'nr inwentarzowy']
  },
  { id: 'switchPort', label: 'Port switcha', names: ['port', 'gniazdo', 'switch port'] },
  { id: 'cpuRam', label: 'Specyfikacja', names: ['specyfikacja', 'parametry', 'konfiguracja', 'cpu', 'spec'] },
  { id: 'status', label: 'Status', names: ['status', 'stan'] },
  { id: 'floor', label: 'Piętro', names: ['pietro', 'kondygnacja', 'poziom', 'floor'] },
  { id: 'building', label: 'Budynek', names: ['budynek', 'building'] },
  { id: 'department', label: 'Dział', names: ['dzial', 'departament', 'zespol', 'department'] },
  {
    id: 'employee',
    label: 'Pracownik',
    names: ['pracownik', 'uzytkownik', 'imie i nazwisko', 'nazwisko', 'osoba', 'wlasciciel', 'employee', 'user']
  },
  { id: 'type', label: 'Typ', names: ['typ', 'rodzaj', 'kategoria', 'urzadzenie', 'sprzet', 'type', 'device'] },
  { id: 'model', label: 'Model', names: ['model', 'producent', 'nazwa', 'marka'] }
];

/** Słowa w kolumnie „Typ”, od najbardziej szczegółowych. */
const TYPE_KEYWORDS: Array<[pattern: RegExp, type: string]> = [
  [/all.?in.?one|imac|\baio\b/, 'all_in_one'],
  [/laptop|notebook|macbook/, 'laptop'],
  [/patch/, 'patch_panel'],
  [/switch|przelacznik/, 'network_switch'],
  [/router|firewall|utm/, 'router_firewall'],
  [/access point|punkt dostep|wi-?fi|\bap\b/, 'wifi_ap'],
  [/\bnas\b|macierz/, 'nas_storage'],
  [/serwer|server|rack/, 'server_rack'],
  [/etykiet|label printer|zebra/, 'label_printer'],
  [/kolektor|(skaner|czytnik) kod|barcode/, 'barcode_scanner'],
  [/\bhmi\b|panel operat/, 'hmi_panel'],
  [/ploter|plotter/, 'plotter'],
  [/drukark|printer|kserokopiark|\bmfp\b/, 'printer'],
  [/telefon|voip|phone/, 'voip_phone'],
  [/\bups\b|zasilacz awar/, 'ups_battery'],
  [/kamer|cctv|camera/, 'cctv_camera'],
  [/czytnik|rfid/, 'access_reader'],
  [/klimatyzator/, 'ac_unit'],
  [/kiosk|terminal|\bpos\b/, 'pos_terminal'],
  [/ultrawide/, 'ultrawide_setup'],
  [/telewizor|\btv\b|projektor|ekran/, 'tv_display'],
  [/monitor/, 'dual_monitor'],
  [/komputer|\bpc\b|desktop|stacja|stacjonarn/, 'pc_workstation']
];

const STATUS_KEYWORDS: Array<[pattern: RegExp, status: DeviceStatusId]> = [
  [/napraw|serwis|uszkodz|repair/, 'repair'],
  [/zapas|magazyn|wolny|spare/, 'spare'],
  [/wycof|zlikwid|likwidac|utyliz|decom/, 'decommissioned'],
  [/aktyw|uzyci|uzywan|sprawn|active/, 'active']
];

const IMPORTED_PROPS = [
  'employee',
  'department',
  'model',
  'cpuRam',
  'serialNumber',
  'ipAddress',
  'macAddress',
  'switchPort'
] as const;

export const IT_TYPES = Object.values(ASSET_DEFINITIONS).filter((def) => def.isITAsset);

function plain(text: string): string {
  return text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Dopasowuje nagłówki do pól; dokładna nazwa wygrywa z nazwą, która się tylko tak zaczyna. */
export function detectColumns(headers: string[]): ColumnMap {
  const columns: ColumnMap = {};
  const names = headers.map(plain);
  const taken = new Set<number>();
  for (const matches of [
    (header: string, name: string) => header === name,
    (header: string, name: string) => header.startsWith(`${name} `) || (name.length > 3 && header.startsWith(name))
  ]) {
    for (const field of IMPORT_FIELDS) {
      if (columns[field.id] !== undefined) continue;
      const index = names.findIndex((h, i) => !taken.has(i) && field.names.some((name) => matches(h, name)));
      if (index < 0) continue;
      columns[field.id] = index;
      taken.add(index);
    }
  }
  return columns;
}

export function detectType(text: string): string | null {
  const value = plain(text);
  if (!value) return null;
  const exact = IT_TYPES.find((def) => plain(def.name) === value || def.type === value);
  return exact?.type ?? TYPE_KEYWORDS.find(([pattern]) => pattern.test(value))?.[1] ?? null;
}

function detectStatus(text: string): DeviceStatusId | undefined {
  const value = plain(text);
  if (!value) return undefined;
  const exact = Object.values(DEVICE_STATUSES).find((s) => plain(s.name) === value);
  // „nieaktywny” i „niesprawny” zawierają słowa oznaczające coś odwrotnego.
  if (!exact && /nieaktyw|nieuzyw/.test(value)) return 'spare';
  if (!exact && /niespraw/.test(value)) return 'repair';
  return exact?.id ?? STATUS_KEYWORDS.find(([pattern]) => pattern.test(value))?.[1];
}

export interface ImportOptions {
  columns: ColumnMap;
  /** Typ dla wierszy, w których nie udało się go rozpoznać. */
  defaultType: string;
  /** Sprzęt na otwartym piętrze. */
  current: MapElement[];
  /** Sprzęt na pozostałych piętrach. */
  elsewhere: InventoryDevice[];
  /** Pomija wiersze, które w pliku mają inne piętro lub budynek. */
  onlyPlace?: { floorName: string; buildingName: string };
}

interface NewDevice {
  type: string;
  props: ElementProps;
}

export interface ImportPlan {
  added: NewDevice[];
  updated: Array<{ id: string; props: ElementProps }>;
  /** Wiersze już zgodne z planem. */
  unchanged: number;
  /** Wiersze ze sprzętem, który jest na innym piętrze. */
  elsewhere: number;
  /** Wiersze z innego piętra według pliku. */
  otherPlace: number;
  /** Wiersze bez danych urządzenia lub powtórzone w pliku. */
  skipped: number;
  /** Wiersze, które dostały typ domyślny. */
  unknownType: number;
}

/** Klucze, po których rozpoznajemy to samo urządzenie: numer seryjny i MAC. */
function keysOf(device: { type: string; props: ElementProps }, withAutoSerial: boolean): string[] {
  const serial = String(device.props.serialNumber ?? '').trim();
  const mac = normalizeMac(device.props.macAddress);
  const keys: string[] = [];
  if (serial && (withAutoSerial || !isAutoSerial(device.type, serial))) keys.push(`sn:${serial.toLowerCase()}`);
  if (mac) keys.push(`mac:${mac}`);
  return keys;
}

function indexDevices<T extends MapElement>(devices: T[], withAutoSerial: boolean): Map<string, T> {
  return new Map(devices.flatMap((el) => keysOf(el, withAutoSerial).map((key) => [key, el] as const)));
}

/** Ustala, co zrobić z każdym wierszem pliku, niczego jeszcze nie zmieniając. */
export function planImport(rows: string[][], options: ImportOptions): ImportPlan {
  const { columns, defaultType, onlyPlace } = options;
  const current = indexDevices(options.current, true);
  const elsewhere = indexDevices(options.elsewhere, false);
  const seen = new Set<string>();
  const plan: ImportPlan = {
    added: [],
    updated: [],
    unchanged: 0,
    elsewhere: 0,
    otherPlace: 0,
    skipped: 0,
    unknownType: 0
  };

  for (const row of rows) {
    const value = (field: ImportField) => {
      const index = columns[field];
      return index === undefined ? '' : (row[index] ?? '').trim();
    };
    const differs = (field: ImportField, expected: string) =>
      Boolean(value(field)) && plain(value(field)) !== plain(expected);
    if (onlyPlace && (differs('floor', onlyPlace.floorName) || differs('building', onlyPlace.buildingName))) {
      plan.otherPlace++;
      continue;
    }

    const props: ElementProps = {};
    for (const field of IMPORTED_PROPS) if (value(field)) props[field] = value(field).slice(0, 200);
    const knownType = detectType(value('type')) ?? detectType(value('model'));
    if (Object.keys(props).length === 0 && !knownType) {
      plan.skipped++;
      continue;
    }

    const type = knownType ?? defaultType;
    const keys = keysOf({ type, props }, true);
    if (keys.some((key) => seen.has(key))) {
      plan.skipped++;
      continue;
    }
    keys.forEach((key) => seen.add(key));

    const status = detectStatus(value('status'));
    if (status) props.status = status;

    const existing = keys.map((key) => current.get(key)).find(Boolean);
    if (existing) {
      const changed = Object.entries(props).filter(([key, v]) => existing.props[key] !== v);
      if (changed.length === 0) plan.unchanged++;
      else plan.updated.push({ id: existing.id, props: Object.fromEntries(changed) });
      continue;
    }
    if (keysOf({ type, props }, false).some((key) => elsewhere.has(key))) {
      plan.elsewhere++;
      continue;
    }
    if (!knownType) plan.unknownType++;
    plan.added.push({ type, props: { status: 'active', ...props } });
  }
  return plan;
}
