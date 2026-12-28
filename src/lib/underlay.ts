import { PIXELS_PER_METER, centerOf, type Bounds, type Point } from '../engine/geometry';
import type { Underlay } from '../types/map';

export type UnderlayPlacement = Omit<Underlay, 'version'>;

const MIN_SIZE = 10;
const MAX_SIZE = 40000;
const DEFAULT_WIDTH = 50 * PIXELS_PER_METER;

function resize(underlay: Underlay, factor: number, anchor: Point): Underlay {
  const width = underlay.width * factor;
  const height = underlay.height * factor;
  if (!(Math.min(width, height) >= MIN_SIZE && Math.max(width, height) <= MAX_SIZE)) {
    throw new Error(`Rzut może mieć najwyżej ${MAX_SIZE / PIXELS_PER_METER} m. Sprawdź podaną długość.`);
  }
  const center = centerOf(underlay);
  return {
    ...underlay,
    width,
    height,
    x: anchor.x + (center.x - anchor.x) * factor - width / 2,
    y: anchor.y + (center.y - anchor.y) * factor - height / 2
  };
}

/** Skaluje rzut tak, by odcinek `from`–`to` miał podaną długość. Punkt `from` zostaje na miejscu. */
export function scaleBySegment(underlay: Underlay, from: Point, to: Point, meters: number): Underlay {
  return resize(underlay, (meters * PIXELS_PER_METER) / Math.hypot(to.x - from.x, to.y - from.y), from);
}

export function scaleToWidth(underlay: Underlay, meters: number): Underlay {
  return resize(underlay, (meters * PIXELS_PER_METER) / underlay.width, { x: underlay.x, y: underlay.y });
}

/**
 * Położenie nowego obrazu. Nowsza wersja rysunku trafia w miejsce poprzedniej,
 * a pierwszy obraz dostaje przybliżoną wielkość do czasu ustawienia skali.
 */
export function placeUnderlay(aspect: number, previous: Underlay | null, plan: Bounds | null): UnderlayPlacement {
  const width = previous?.width ?? (plan ? Math.max(400, plan.maxX - plan.minX) : DEFAULT_WIDTH);
  // Bardzo wydłużony obraz nie może wyjść poza limit wysokości.
  const fitted = Math.min(width, MAX_SIZE * aspect);
  return {
    x: previous?.x ?? plan?.minX ?? 0,
    y: previous?.y ?? plan?.minY ?? 0,
    width: fitted,
    height: Math.max(MIN_SIZE, fitted / aspect),
    rotation: previous?.rotation ?? 0,
    opacity: previous?.opacity ?? 0.6
  };
}
