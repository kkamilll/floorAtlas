import { SWATCHES, displayColor } from '../../lib/colors';

/** Gotowe kolory i pole na własny. */
export function ColorPicker({ value, onChange }: { value?: string; onChange: (color: string) => void }) {
  return (
    <div className="field">
      Kolor
      <div className="swatches">
        {SWATCHES.map((color) => (
          <button
            key={color}
            type="button"
            style={{ background: color }}
            aria-label={`Kolor ${color}`}
            aria-pressed={displayColor(value) === color}
            onClick={() => onChange(color)}
          />
        ))}
        <input
          type="color"
          aria-label="Własny kolor"
          value={/^#[0-9a-f]{6}$/i.test(value ?? '') ? displayColor(value) : SWATCHES[0]}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}
