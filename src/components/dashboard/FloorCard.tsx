import { Copy, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { openFloor } from '../../hooks/useRoute';
import { plural } from '../../lib/elements';
import type { FloorSummary } from '../../types/map';
import { Menu, MenuItem } from '../ui/Menu';
import { FloorThumbnail } from './FloorThumbnail';

function levelName(n: number): string {
  if (n === 0) return 'Parter';
  return n < 0 ? `Poziom ${n}` : `Piętro ${n}`;
}

interface FloorCardProps {
  floor: FloorSummary;
  canEdit: boolean;
  onDuplicate: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function FloorCard({ floor, canEdit, onDuplicate, onEdit, onDelete }: FloorCardProps) {
  const { itAssets, cables, repair } = floor.stats;
  return (
    <article className="floor-card">
      <button
        type="button"
        className="floor-open"
        onClick={() => openFloor(floor.id)}
        aria-label={`Otwórz: ${floor.name}`}
      >
        <span className="floor-thumb">
          <FloorThumbnail items={floor.preview} />
        </span>
      </button>
      <div className="floor-info">
        <div>
          <h3>{floor.name}</h3>
          <p className="muted">
            {[levelName(floor.floorNumber), floor.description]
              .filter((v) => v && v !== floor.name)
              .join(' · ')}
          </p>
          <p className="floor-stats">
            {plural(itAssets, 'urządzenie', 'urządzenia', 'urządzeń')} ·{' '}
            {plural(cables, 'kabel', 'kable', 'kabli')}
            {repair > 0 && <span className="warn"> · {repair} w naprawie</span>}
          </p>
        </div>
        {canEdit && (
          <Menu label={<Ellipsis size={18} />} title={`Opcje: ${floor.name}`} buttonClass="btn-icon">
            <MenuItem icon={<Pencil size={16} />} onClick={onEdit}>
              Edytuj
            </MenuItem>
            <MenuItem icon={<Copy size={16} />} onClick={onDuplicate}>
              Duplikuj
            </MenuItem>
            <MenuItem icon={<Trash2 size={16} />} danger onClick={onDelete}>
              Usuń
            </MenuItem>
          </Menu>
        )}
      </div>
    </article>
  );
}
