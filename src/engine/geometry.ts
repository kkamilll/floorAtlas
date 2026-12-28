import type { CableRoutingMode, MapElement } from '../types/map';

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type Box = Pick<MapElement, 'x' | 'y' | 'width' | 'height' | 'rotation'>;

/** 40 jednostek mapy = 1 metr. */
export const PIXELS_PER_METER = 40;

export function toMeters(units: number, digits = 1): string {
  return (units / PIXELS_PER_METER).toFixed(digits);
}

export function centerOf(el: Box): Point {
  return { x: el.x + el.width / 2, y: el.y + el.height / 2 };
}

/** Prostokąt otaczający element z uwzględnieniem obrotu. */
export function elementBounds(el: Box): Bounds {
  const { x: cx, y: cy } = centerOf(el);
  const rad = ((el.rotation || 0) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const hw = (el.width * cos + el.height * sin) / 2;
  const hh = (el.width * sin + el.height * cos) / 2;
  return { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh };
}

export function boundsOf(elements: Box[]): Bounds | null {
  if (elements.length === 0) return null;
  const total: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const el of elements) {
    const b = elementBounds(el);
    total.minX = Math.min(total.minX, b.minX);
    total.minY = Math.min(total.minY, b.minY);
    total.maxX = Math.max(total.maxX, b.maxX);
    total.maxY = Math.max(total.maxY, b.maxY);
  }
  return total;
}

/** Punkt mapy w układzie elementu: środek w (0, 0), bez obrotu. */
export function toElementLocal(point: Point, el: Box): Point {
  const center = centerOf(el);
  const rad = (-(el.rotation || 0) * Math.PI) / 180;
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return { x: dx * Math.cos(rad) - dy * Math.sin(rad), y: dx * Math.sin(rad) + dy * Math.cos(rad) };
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const lengthSq = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (lengthSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / lengthSq));
  return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
}

/** Punkt kontrolny krzywej dla kabla w trybie „łuk”. */
export function curveControl(a: Point, b: Point): Point {
  const midX = (a.x + b.x) / 2;
  return { x: midX, y: (a.y + b.y) / 2 + (midX - a.x) * 0.15 };
}

/** Łamana, po której biegnie kabel (krzywa jest przybliżana odcinkami). */
export function cablePath(from: MapElement, to: MapElement, routing: CableRoutingMode): Point[] {
  const a = centerOf(from);
  const b = centerOf(to);

  if (routing === 'curved') {
    const c = curveControl(a, b);
    return Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const u = 1 - t;
      return {
        x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
        y: u * u * a.y + 2 * u * t * c.y + t * t * b.y
      };
    });
  }

  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  if (dx < 8 || dy < 8) return [a, b];
  if (dx >= dy) {
    const midX = (a.x + b.x) / 2;
    return [a, { x: midX, y: a.y }, { x: midX, y: b.y }, b];
  }
  const midY = (a.y + b.y) / 2;
  return [a, { x: a.x, y: midY }, { x: b.x, y: midY }, b];
}
