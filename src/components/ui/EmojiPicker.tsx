import { PLANT_EMOJI, lastEmoji } from '../../lib/emoji';

/** Emotka obiektu: jedna z gotowych, własna albo żadna. */
export function EmojiPicker({ value = '', onChange }: { value?: string; onChange: (icon: string) => void }) {
  return (
    <div className="field">
      Emotka (opcjonalnie)
      <div className="emoji-grid">
        {PLANT_EMOJI.map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-label={`Emotka ${emoji}`}
            aria-pressed={value === emoji}
            onClick={() => onChange(value === emoji ? '' : emoji)}
          >
            {emoji}
          </button>
        ))}
      </div>
      <div className="field-row">
        <input
          className="input"
          aria-label="Inna emotka"
          placeholder="Inna: Win + kropka"
          value={value}
          onChange={(e) => onChange(lastEmoji(e.target.value))}
        />
        <button type="button" className="btn" disabled={!value} onClick={() => onChange('')}>
          Bez emotki
        </button>
      </div>
    </div>
  );
}
