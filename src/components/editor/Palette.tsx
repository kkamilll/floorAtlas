import { Pencil, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { ASSET_CATEGORIES, ASSET_DEFINITIONS } from '../../data/assets';
import { toMeters } from '../../engine/geometry';
import type { AssetCategoryId, CustomAsset } from '../../types/map';
import { AssetIcon } from '../ui/AssetIcon';
import { CustomAssetDialog } from './CustomAssetDialog';

interface PaletteProps {
  customAssets: CustomAsset[];
  onCustomAssetsChange: () => void;
  onAdd: (type: string) => void;
  onClose: () => void;
}

interface PaletteItem {
  type: string;
  category: AssetCategoryId;
  name: string;
  width: number;
  height: number;
  /** Tylko własne rodzaje. */
  custom?: CustomAsset;
}

const ASSETS: PaletteItem[] = Object.values(ASSET_DEFINITIONS).filter((def) => def.category !== 'custom');

/** Lewy panel z obiektami do kliknięcia lub przeciągnięcia na mapę. */
export function Palette({ customAssets, onCustomAssetsChange, onAdd, onClose }: PaletteProps) {
  const [dialog, setDialog] = useState<{ asset?: CustomAsset } | null>(null);
  const [category, setCategory] = useState<AssetCategoryId>('it_workstation');
  const [filter, setFilter] = useState('');

  const q = filter.trim().toLowerCase();
  const own = customAssets.map(
    (custom): PaletteItem => ({ ...custom, type: `custom:${custom.id}`, category: 'custom', custom })
  );
  const items = [...ASSETS, ...own].filter((def) => (q ? def.name.toLowerCase().includes(q) : def.category === category));

  return (
    <aside className="panel panel-left" aria-label="Obiekty">
      <header className="panel-header">
        <h2>Obiekty</h2>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Zamknij panel obiektów">
          <X size={16} />
        </button>
      </header>
      <div className="palette-filters">
        <input
          type="search"
          className="input"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Szukaj obiektu…"
          aria-label="Szukaj obiektu"
        />
        {!q && (
          <div className="tabs">
            {ASSET_CATEGORIES.map(({ id, name }) => (
              <button
                key={id}
                type="button"
                className={category === id ? 'active' : ''}
                aria-pressed={category === id}
                onClick={() => setCategory(id)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="palette-items">
        {items.length === 0 && (
          <p className="muted">
            {q ? `Brak obiektów „${filter}”.` : 'Tu pojawią się obiekty dodane przyciskiem „Nowy obiekt”.'}
          </p>
        )}
        {items.map(({ type, name, width, height, custom }) => (
          <div key={type} className="palette-row">
            <button
              type="button"
              className="palette-item"
              draggable
              onDragStart={(e) => e.dataTransfer.setData('application/asset-type', type)}
              onClick={() => onAdd(type)}
            >
              <AssetIcon type={type} color={custom?.color} icon={custom?.icon} />
              <span>
                {name}
                <small>
                  {toMeters(width)} × {toMeters(height)} m
                </small>
              </span>
            </button>
            {custom && (
              <button
                type="button"
                className="btn-icon"
                title="Zmień lub usuń"
                aria-label={`Zmień obiekt ${name}`}
                onClick={() => setDialog({ asset: custom })}
              >
                <Pencil size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      <footer className="palette-footer">
        <button type="button" className="btn" onClick={() => setDialog({})}>
          <Plus size={16} /> Nowy obiekt
        </button>
      </footer>
      {dialog && (
        <CustomAssetDialog
          asset={dialog.asset}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            setFilter('');
            setCategory('custom');
            onCustomAssetsChange();
          }}
        />
      )}
    </aside>
  );
}
