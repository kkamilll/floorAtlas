import { useState, type FormEvent } from 'react';
import { DEMO_OFFICE } from '../../data/demoOffice';
import { openFloor } from '../../hooks/useRoute';
import { api, errorMessage } from '../../services/api';
import type { BuildingWithFloors, FloorSummary } from '../../types/map';
import { Modal } from '../ui/Modal';

interface FloorDialogProps {
  buildings: BuildingWithFloors[];
  building: BuildingWithFloors;
  /** Brak oznacza tworzenie nowego piętra. */
  floor?: FloorSummary;
  onClose: () => void;
  onSaved: () => void;
}

export function FloorDialog({ buildings, building, floor, onClose, onSaved }: FloorDialogProps) {
  const nextNumber = building.floors.length ? Math.max(...building.floors.map((f) => f.floorNumber)) + 1 : 0;
  const [form, setForm] = useState({
    buildingId: building.id,
    name: floor?.name ?? (nextNumber === 0 ? 'Parter' : `Piętro ${nextNumber}`),
    description: floor?.description ?? ''
  });
  const [floorNumber, setFloorNumber] = useState(String(floor?.floorNumber ?? nextNumber));
  /** `empty`, `demo` albo id piętra do skopiowania. */
  const [template, setTemplate] = useState('empty');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const input = { ...form, floorNumber: Number(floorNumber) };
    try {
      if (floor) {
        await api.updateFloor(floor.id, input);
        onSaved();
        return;
      }
      const cloneFromId = template === 'empty' || template === 'demo' ? undefined : template;
      const { id } = await api.createFloor({ ...input, cloneFromId });
      if (template === 'demo') await api.saveFloorState(id, DEMO_OFFICE, null);
      openFloor(id);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal title={floor ? 'Edycja piętra' : 'Nowe piętro'} size="small" onClose={onClose}>
      <form className="modal-body" onSubmit={handleSubmit}>
        <label className="field">
          Nazwa
          <input
            className="input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            maxLength={100}
            autoFocus
            required
          />
        </label>
        <div className="field-row">
          <label className="field">
            Budynek
            <select
              className="input"
              value={form.buildingId}
              onChange={(e) => setForm({ ...form, buildingId: e.target.value })}
            >
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Poziom
            <input
              type="number"
              className="input"
              value={floorNumber}
              onChange={(e) => setFloorNumber(e.target.value)}
              min={-10}
              max={200}
              step={1}
              required
            />
          </label>
        </div>
        <label className="field">
          Opis
          <input
            className="input"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="opcjonalnie"
            maxLength={240}
          />
        </label>
        {!floor && (
          <label className="field">
            Zacznij od
            <select className="input" value={template} onChange={(e) => setTemplate(e.target.value)}>
              <option value="empty">Pusty plan</option>
              <option value="demo">Przykładowe biuro</option>
              {buildings.map(
                (b) =>
                  b.floors.length > 0 && (
                    <optgroup key={b.id} label={`Kopia: ${b.name}`}>
                      {b.floors.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </optgroup>
                  )
              )}
            </select>
          </label>
        )}
        {error && <div className="alert alert-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {floor ? 'Zapisz' : 'Utwórz'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
