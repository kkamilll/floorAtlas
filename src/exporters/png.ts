import { isITAsset } from '../engine/MapModel';
import type { OfficeCanvas } from '../engine/OfficeCanvas';
import { boundsOf } from '../engine/geometry';
import { downloadBlob, fileName } from './files';

const PADDING = 64;
const HEADER = 70;
const MAX_SIDE = 12_000; // powyżej tego przeglądarki odmawiają utworzenia canvasa

export async function exportPNG(engine: OfficeCanvas, floorName: string, isLight: boolean) {
  const bounds = boundsOf(engine.elements);
  if (!bounds) throw new Error('Plan jest pusty, nie ma czego eksportować.');

  const width = Math.max(800, bounds.maxX - bounds.minX + PADDING * 2);
  const height = Math.max(600, bounds.maxY - bounds.minY + PADDING * 2) + HEADER;
  const ratio = Math.min(2, MAX_SIDE / Math.max(width, height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(ratio, ratio);

  ctx.fillStyle = isLight ? '#ffffff' : '#1d1f22';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = isLight ? '#14181f' : '#f3f5f8';
  ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(floorName, 30, 36);
  ctx.fillStyle = isLight ? '#4b5563' : '#9ba3b4';
  ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
  const devices = engine.elements.filter((el) => isITAsset(el.type)).length;
  ctx.fillText(
    `${new Date().toLocaleDateString('pl-PL')}  ·  Sprzęt IT: ${devices}  ·  Kable: ${engine.cables.length}`,
    30,
    56
  );

  ctx.translate(PADDING - bounds.minX, PADDING - bounds.minY + HEADER);
  engine.renderForExport(ctx, isLight, Math.min(1, ratio));

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Nie udało się utworzyć obrazu.');
  downloadBlob(blob, fileName(floorName, 'png'));
}
