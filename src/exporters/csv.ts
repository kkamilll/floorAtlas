import { elementStatus, typeName } from '../lib/elements';
import type { InventoryDevice } from '../types/map';
import { downloadBlob, fileName } from './files';

type Column = [header: string, value: (el: InventoryDevice) => unknown];

const LOCATION_COLUMNS: Column[] = [
  ['Budynek', (el) => el.buildingName],
  ['Piętro', (el) => el.floorName]
];

const COLUMNS: Column[] = [
  ['Typ', typeName],
  ['Pracownik', (el) => el.props.employee],
  ['Dział', (el) => el.props.department],
  ['Model', (el) => el.props.model],
  ['Specyfikacja', (el) => el.props.cpuRam],
  ['Numer seryjny', (el) => el.props.serialNumber],
  ['Adres IP', (el) => el.props.ipAddress],
  ['Adres MAC', (el) => el.props.macAddress],
  ['Port switcha', (el) => el.props.switchPort],
  ['Status', (el) => elementStatus(el).name]
];

function cell(value: unknown): string {
  let text = String(value ?? '');
  // Apostrof chroni przed uruchomieniem treści komórki jako formuły w Excelu.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function inventoryToCSV(devices: InventoryDevice[]): string {
  const columns = devices.some((el) => el.floorId) ? [...LOCATION_COLUMNS, ...COLUMNS] : COLUMNS;
  const rows = devices.map((el) => columns.map(([, value]) => cell(value(el))));
  // BOM i średniki: polski Excel otwiera wtedy plik od razu z podziałem na kolumny.
  return (
    '\uFEFF' + [columns.map(([header]) => cell(header)), ...rows].map((row) => row.join(';')).join('\r\n')
  );
}

/** Pusty arkusz z nagłówkami, które rozpoznaje import. */
export function downloadImportTemplate() {
  const content = '\uFEFF' + COLUMNS.map(([header]) => cell(header)).join(';') + '\r\n';
  downloadBlob(new Blob([content], { type: 'text/csv;charset=utf-8' }), 'wzor-importu-sprzetu.csv');
}

export function exportCSV(name: string, devices: InventoryDevice[]) {
  if (devices.length === 0) throw new Error('Nie ma jeszcze sprzętu IT do wyeksportowania.');
  downloadBlob(
    new Blob([inventoryToCSV(devices)], { type: 'text/csv;charset=utf-8' }),
    fileName(`ewidencja-${name}`, 'csv')
  );
}
