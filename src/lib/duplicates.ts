import { ASSET_DEFINITIONS } from '../data/assets';
import type { InventoryDevice } from '../types/map';

export type UniqueField = 'serialNumber' | 'ipAddress' | 'macAddress';

export const UNIQUE_FIELD_NAMES: Record<UniqueField, string> = {
  serialNumber: 'numer seryjny',
  ipAddress: 'adres IP',
  macAddress: 'adres MAC'
};

/** Numer nadany przez aplikację (np. `PC-01`) powtarza się między piętrami i nie świadczy o błędzie. */
export function isAutoSerial(type: string, serial: string): boolean {
  const prefix = ASSET_DEFINITIONS[type]?.serialPrefix;
  return Boolean(prefix && serial.startsWith(`${prefix}-`) && /^\d+$/.test(serial.slice(prefix.length + 1)));
}

/** MAC bez separatorów, żeby `AA:BB…` i `aa-bb…` znaczyły to samo. */
export function normalizeMac(mac: unknown): string {
  return String(mac ?? '')
    .replace(/[^0-9a-f]/gi, '')
    .toLowerCase();
}

function identity(device: InventoryDevice, field: UniqueField): string {
  const value = String(device.props[field] ?? '').trim();
  if (!value) return '';
  if (field === 'macAddress') return normalizeMac(value);
  if (field === 'serialNumber') return isAutoSerial(device.type, value) ? '' : value.toLowerCase();
  // Ta sama adresacja prywatna w dwóch budynkach jest normalna.
  return `${device.buildingId ?? ''}/${value.toLowerCase()}`;
}

/** Urządzenia, których numer seryjny, IP lub MAC występuje więcej niż raz. */
export function findDuplicates(devices: InventoryDevice[]): Map<InventoryDevice, UniqueField[]> {
  const duplicates = new Map<InventoryDevice, UniqueField[]>();
  for (const field of Object.keys(UNIQUE_FIELD_NAMES) as UniqueField[]) {
    const groups = new Map<string, InventoryDevice[]>();
    for (const device of devices) {
      const key = identity(device, field);
      if (key) groups.set(key, [...(groups.get(key) ?? []), device]);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      for (const device of group) duplicates.set(device, [...(duplicates.get(device) ?? []), field]);
    }
  }
  return duplicates;
}
