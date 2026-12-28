import { normalizeMapData } from '../lib/mapData';
import type { MapData } from '../types/map';
import { downloadBlob, fileName } from './files';

export function exportJSON(floorName: string, { elements, cables }: MapData) {
  const content = JSON.stringify(
    { version: '3', floorName, exportedAt: new Date().toISOString(), elements, cables },
    null,
    2
  );
  downloadBlob(new Blob([content], { type: 'application/json' }), fileName(floorName, 'json'));
}

export async function importJSON(file: File) {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Plik nie zawiera poprawnego JSON.');
  }
  return normalizeMapData(data);
}
