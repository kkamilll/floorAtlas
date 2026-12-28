import { ASSET_DEFINITIONS } from '../../data/assets';
import { displayColor } from '../../lib/colors';

interface AssetIconProps {
  type: string;
  /** Kolor własnego rodzaju obiektu. */
  color?: string;
  /** Emotka własnego rodzaju obiektu. */
  icon?: string;
}

/** Ikona obiektu z biblioteki; SVG pochodzi wyłącznie z kodu aplikacji. */
export function AssetIcon({ type, color, icon }: AssetIconProps) {
  const svg = ASSET_DEFINITIONS[type]?.svg;
  if (svg) return <span className="asset-icon" dangerouslySetInnerHTML={{ __html: svg }} />;
  const paint = displayColor(color);
  return (
    <span className="asset-icon">
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <rect x="4" y="7" width="28" height="22" rx="2" fill={paint} fillOpacity="0.2" stroke={paint} strokeWidth="2" />
        {icon && (
          <text x="18" y="18.5" fontSize="14" textAnchor="middle" dominantBaseline="central">
            {icon}
          </text>
        )}
      </svg>
    </span>
  );
}
