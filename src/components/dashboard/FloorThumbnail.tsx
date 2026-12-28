import { memo } from 'react';
import { ASSET_DEFINITIONS, DEVICE_STATUSES } from '../../data/assets';
import { isArchitectural } from '../../engine/MapModel';
import { boundsOf } from '../../engine/geometry';
import { displayColor } from '../../lib/colors';
import type { DeviceStatusId, FloorPreviewItem } from '../../types/map';

function shapeProps(item: FloorPreviewItem) {
  if (item.t === 'zone') {
    const color = displayColor(item.c);
    return { fill: color, fillOpacity: 0.1, stroke: color, strokeOpacity: 0.6, strokeWidth: 2 };
  }
  if (item.t === 'station' || item.t === 'custom_object') return { fill: displayColor(item.c), fillOpacity: 0.7 };
  if (item.t === 'window_elem' || item.t === 'glass_wall') return { fill: '#6f93ad' };
  if (item.t === 'door' || item.t === 'door_double') return { fill: 'var(--text-muted)', fillOpacity: 0.3 };
  if (isArchitectural(item.t)) return { fill: 'var(--text-muted)' };
  if (ASSET_DEFINITIONS[item.t]?.isITAsset) {
    return { fill: DEVICE_STATUSES[(item.s || 'active') as DeviceStatusId]?.color ?? DEVICE_STATUSES.active.color, rx: 6 };
  }
  return { fill: 'var(--text-muted)', fillOpacity: 0.25, rx: 4 };
}

/** Uproszczona miniatura planu piętra. */
export const FloorThumbnail = memo(function FloorThumbnail({ items }: { items: FloorPreviewItem[] }) {
  const bounds = boundsOf(
    items.map((i) => ({ x: i.x, y: i.y, width: i.w, height: i.h, rotation: i.r ?? 0 }))
  );
  if (!bounds) return <span className="muted">Pusty plan</span>;

  const pad = 40;
  const minX = bounds.minX - pad;
  const minY = bounds.minY - pad;
  const maxX = bounds.maxX + pad;
  const maxY = bounds.maxY + pad;

  return (
    <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} aria-hidden="true">
      {items.map((item, idx) => (
        <rect
          key={idx}
          x={item.x}
          y={item.y}
          width={Math.max(8, item.w)}
          height={Math.max(8, item.h)}
          transform={item.r ? `rotate(${item.r} ${item.x + item.w / 2} ${item.y + item.h / 2})` : undefined}
          {...shapeProps(item)}
        />
      ))}
    </svg>
  );
});
