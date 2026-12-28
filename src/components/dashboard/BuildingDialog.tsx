import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../../services/api';
import type { BuildingWithFloors } from '../../types/map';
import { Modal } from '../ui/Modal';

interface BuildingDialogProps {
  /** Brak oznacza tworzenie nowego budynku. */
  building?: BuildingWithFloors;
  onClose: () => void;
  onSaved: () => void;
}

export function BuildingDialog({ building, onClose, onSaved }: BuildingDialogProps) {
  const [form, setForm] = useState({
    name: building?.name ?? '',
    address: building?.address ?? '',
    description: building?.description ?? ''
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (building) await api.updateBuilding(building.id, form);
      else await api.createBuilding(form);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal title={building ? 'Edycja budynku' : 'Nowy budynek'} size="small" onClose={onClose}>
      <form className="modal-body" onSubmit={handleSubmit}>
        <label className="field">
          Nazwa
          <input
            className="input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="np. Biurowiec A"
            maxLength={100}
            autoFocus
            required
          />
        </label>
        <label className="field">
          Adres
          <input
            className="input"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="opcjonalnie"
            maxLength={180}
          />
        </label>
        <label className="field">
          Opis
          <input
            className="input"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="opcjonalnie"
            maxLength={300}
          />
        </label>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Zapisz
          </button>
        </div>
      </form>
    </Modal>
  );
}
