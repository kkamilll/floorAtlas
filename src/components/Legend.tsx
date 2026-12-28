import { CABLE_TYPES, DEVICE_STATUSES } from '../data/assets';

export function CableLegend() {
  return Object.values(CABLE_TYPES).map((cable) => (
    <div key={cable.id} className="legend-row">
      <span
        className="legend-line"
        style={{ borderColor: cable.color, borderStyle: cable.dash.length ? 'dashed' : 'solid' }}
      />
      {cable.name}
    </div>
  ));
}

export function StatusLegend() {
  return Object.values(DEVICE_STATUSES).map((status) => (
    <div key={status.id} className="legend-row">
      <span className="dot" style={{ background: status.color }} />
      {status.name}
    </div>
  ));
}
