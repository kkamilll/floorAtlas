import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PIXELS_PER_METER } from '../../engine/geometry';
import { SWATCHES } from '../../lib/colors';
import { api, errorMessage } from '../../services/api';
import type { CustomAsset } from '../../types/map';
import { ColorPicker } from '../ui/ColorPicker';
import { EmojiPicker } from '../ui/EmojiPicker';
import { useFeedback } from '../ui/Feedback';
import { Modal } from '../ui/Modal';

interface CustomAssetDialogProps {
  /** Brak oznacza tworzenie nowego rodzaju. */
  asset?: CustomAsset;
  onClose: () => void;
  onSaved: () => void;
}

const inMeters = (units: number) => String(Number((units / PIXELS_PER_METER).toFixed(2)));

/** Własny rodzaj obiektu na liście: nazwa, wymiary, kolor. */
export function CustomAssetDialog({ asset, onClose, onSaved }: CustomAssetDialogProps) {
  const { confirm } = useFeedback();
  const [name, setName] = useState(asset?.name ?? '');
  const [width, setWidth] = useState(asset ? inMeters(asset.width) : '2');
  const [height, setHeight] = useState(asset ? inMeters(asset.height) : '1');
  const [color, setColor] = useState(asset?.color ?? SWATCHES[1]);
  const [icon, setIcon] = useState(asset?.icon ?? '');
  const [isDevice, setIsDevice] = useState(asset?.isDevice ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setSaving(true);
    setError(null);
    try {
      await action();
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const input = {
      name,
      width: Number(width) * PIXELS_PER_METER,
      height: Number(height) * PIXELS_PER_METER,
      color,
      isDevice,
      icon
    };
    void run(() => (asset ? api.updateCustomAsset(asset.id, input) : api.createCustomAsset(input)));
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Usunąć „${asset!.name}” z listy?`,
      message: 'Obiekty, które już stoją na planach, zostaną bez zmian.',
      confirmLabel: 'Usuń z listy',
      danger: true
    });
    if (ok) void run(() => api.deleteCustomAsset(asset!.id));
  };

  const size = (label: string, value: string, onChange: (value: string) => void) => (
    <label className="field">
      {label}
      <input
        type="number"
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        min={0.1}
        max={500}
        step="any"
        required
      />
    </label>
  );

  return (
    <Modal title={asset ? 'Edycja obiektu' : 'Nowy obiekt'} size="small" onClose={onClose}>
      <form className="modal-body" onSubmit={submit}>
        <label className="field">
          Nazwa
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="np. Wózek widłowy"
            maxLength={60}
            autoFocus
            required
          />
        </label>
        <div className="field-row">
          {size('Szerokość (m)', width, setWidth)}
          {size('Wysokość na planie (m)', height, setHeight)}
        </div>
        <ColorPicker value={color} onChange={setColor} />
        <EmojiPicker value={icon} onChange={setIcon} />
        <label className="check">
          <input type="checkbox" checked={isDevice} onChange={(e) => setIsDevice(e.target.checked)} />
          To sprzęt: pokazuj w ewidencji (IP, numer seryjny, status)
        </label>
        {asset && <p className="muted">Zmiany obejmą nowo wstawiane obiekty. Te na planach zostaną takie, jak są.</p>}
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          {asset && (
            <button type="button" className="btn danger" disabled={saving} onClick={remove}>
              <Trash2 size={16} /> Usuń z listy
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {asset ? 'Zapisz' : 'Dodaj do listy'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
