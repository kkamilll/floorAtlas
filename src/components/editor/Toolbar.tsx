import {
  Cable as CableIcon,
  Copy,
  FileImage,
  Hand,
  Layers,
  Lock,
  type LucideIcon,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Redo2,
  RotateCcw,
  RotateCw,
  Slash,
  Square,
  Trash2,
  Undo2
} from 'lucide-react';
import { CABLE_TYPES } from '../../data/assets';
import type { OfficeCanvas } from '../../engine/OfficeCanvas';
import type { CableTypeId, MapToolId } from '../../types/map';
import { Menu } from '../ui/Menu';

export interface Panels {
  palette: boolean;
  inspector: boolean;
}

interface ToolbarProps {
  engine: OfficeCanvas;
  canEdit: boolean;
  readOnly: boolean;
  panels: Panels;
  onTogglePanel: (panel: keyof Panels) => void;
  underlayOpen: boolean;
  onToggleUnderlay: () => void;
  /** Wymusza odświeżenie interfejsu po zmianie ustawień silnika. */
  onChange: () => void;
}

const TOOLS: Array<{ id: MapToolId; name: string; key: string; Icon: LucideIcon; edit?: boolean }> = [
  { id: 'select', name: 'Wskaźnik', key: 'V', Icon: MousePointer2 },
  { id: 'pan', name: 'Przesuwanie', key: 'H', Icon: Hand },
  { id: 'wall', name: 'Ściana', key: 'W', Icon: Slash, edit: true },
  { id: 'room', name: 'Pokój', key: 'B', Icon: Square, edit: true },
  { id: 'cable', name: 'Kabel', key: 'C', Icon: CableIcon, edit: true }
];

const LAYERS = [
  ['showUnderlay', 'Podkład'],
  ['showGrid', 'Siatka'],
  ['snapToGrid', 'Przyciąganie'],
  ['showLabels', 'Podpisy'],
  ['showCables', 'Kable'],
  ['showDimensions', 'Wymiary'],
  ['showMinimap', 'Minimapa']
] as const;

export function Toolbar({
  engine,
  canEdit,
  readOnly,
  panels,
  onTogglePanel,
  underlayOpen,
  onToggleUnderlay,
  onChange
}: ToolbarProps) {
  const hasElements = engine.selectedIds.size > 0;
  const hasSelection = hasElements || engine.selectedCableId !== null;

  const apply = (change: () => void) => {
    change();
    engine.render();
    onChange();
  };

  const action = (title: string, Icon: LucideIcon, enabled: boolean, onClick: () => void) => (
    <button
      type="button"
      className="btn-icon"
      title={title}
      aria-label={title}
      disabled={!canEdit || !enabled}
      onClick={onClick}
    >
      <Icon size={17} />
    </button>
  );

  return (
    <div className="toolbar" role="toolbar" aria-label="Narzędzia">
      {!readOnly && (
        <button
          type="button"
          className={`btn-icon${panels.palette ? ' active' : ''}`}
          title="Obiekty"
          aria-label="Obiekty"
          aria-pressed={panels.palette}
          onClick={() => onTogglePanel('palette')}
        >
          <PanelLeft size={17} />
        </button>
      )}

      <div className="segmented">
        {TOOLS.filter((t) => !readOnly || !t.edit).map(({ id, name, key, Icon, edit }) => (
          <button
            key={id}
            type="button"
            className={engine.currentTool === id ? 'active' : ''}
            aria-pressed={engine.currentTool === id}
            aria-label={name}
            title={`${name} (${key})`}
            disabled={edit && !canEdit}
            onClick={() => engine.setTool(id)}
          >
            <Icon size={16} />
            <span>{name}</span>
          </button>
        ))}
      </div>

      {engine.currentTool === 'cable' && (
        <select
          className="input toolbar-select"
          aria-label="Typ kabla"
          value={engine.cableType}
          onChange={(e) => apply(() => (engine.cableType = e.target.value as CableTypeId))}
        >
          {Object.values(CABLE_TYPES).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}

      {!readOnly && (
        <>
          <span className="divider" />
          {action('Cofnij (Ctrl+Z)', Undo2, engine.canUndo, () => engine.undo())}
          {action('Ponów (Ctrl+Y)', Redo2, engine.canRedo, () => engine.redo())}
          <span className="divider" />
          {action('Obróć w lewo (Shift+R)', RotateCcw, hasElements, () => engine.rotateSelected(-45))}
          {action('Obróć w prawo (R)', RotateCw, hasElements, () => engine.rotateSelected(45))}
          {action('Duplikuj (Ctrl+D)', Copy, hasElements, () => engine.duplicateSelected())}
          {action('Zablokuj / odblokuj (L)', Lock, hasElements, () => engine.toggleLockSelected())}
          {action('Usuń (Delete)', Trash2, hasSelection, () => engine.removeSelected())}
        </>
      )}

      <span className="spacer" />
      {!readOnly && (
        <button
          type="button"
          className={`btn btn-quiet${underlayOpen ? ' active' : ''}`}
          title="Rzut z PDF lub obrazu pod planem"
          aria-label="Podkład"
          aria-pressed={underlayOpen}
          disabled={!canEdit}
          onClick={onToggleUnderlay}
        >
          <FileImage size={16} /> <span className="toolbar-label">Podkład</span>
        </button>
      )}
      <Menu
        keepOpen
        title="Warstwy"
        buttonClass="btn btn-quiet"
        label={
          <>
            <Layers size={16} /> <span className="toolbar-label">Warstwy</span>
          </>
        }
      >
        {LAYERS.map(([key, name]) => (
          <label key={key} className="menu-item">
            <input
              type="checkbox"
              checked={engine[key]}
              onChange={() => apply(() => (engine[key] = !engine[key]))}
            />
            <span>{name}</span>
          </label>
        ))}
        <hr />
        <label className="menu-item">
          <input
            type="checkbox"
            checked={engine.cableRouting === 'curved'}
            onChange={(e) => apply(() => (engine.cableRouting = e.target.checked ? 'curved' : 'orthogonal'))}
          />
          <span>Kable po łuku</span>
        </label>
      </Menu>
      <button
        type="button"
        className={`btn-icon${panels.inspector ? ' active' : ''}`}
        title="Właściwości"
        aria-label="Właściwości"
        aria-pressed={panels.inspector}
        onClick={() => onTogglePanel('inspector')}
      >
        <PanelRight size={17} />
      </button>
    </div>
  );
}
