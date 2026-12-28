import { Maximize, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CABLE_TYPES } from '../../data/assets';
import { isITAsset } from '../../engine/MapModel';
import type { OfficeCanvas } from '../../engine/OfficeCanvas';
import { PIXELS_PER_METER, toMeters, type Point } from '../../engine/geometry';
import { elementName, elementStatus, typeName } from '../../lib/elements';
import type { Cable, ContextMenuPayload, MapElement, MapToolId, ViewState } from '../../types/map';
import { MenuItem } from '../ui/Menu';

const TOOL_HINTS: Partial<Record<MapToolId, string>> = {
  wall: 'Przeciągnij, aby narysować ścianę',
  room: 'Przeciągnij prostokąt pokoju',
  cable: 'Kliknij kolejno dwa urządzenia'
};

export function ToolHint({ tool }: { tool: MapToolId }) {
  const hint = TOOL_HINTS[tool];
  return hint ? (
    <div className="tool-hint">
      {hint} · <kbd>Esc</kbd> kończy
    </div>
  ) : null;
}

/** Podziałka: największa „okrągła” długość, która mieści się w 110 px. */
function scaleBar(scale: number) {
  const fits = [0.5, 1, 2, 5, 10, 20, 50, 100].filter((m) => m * PIXELS_PER_METER * scale <= 110);
  const meters = fits.at(-1) ?? 0.5;
  return { label: `${String(meters).replace('.', ',')} m`, width: meters * PIXELS_PER_METER * scale };
}

/** Współrzędne, podziałka i powiększenie. Osobny stan, by ruch myszy nie odświeżał całego edytora. */
export function MapHud({ engine }: { engine: OfficeCanvas }) {
  const [view, setView] = useState<ViewState | null>(null);

  useEffect(() => {
    engine.onViewChange = setView;
    engine.notifyViewChange();
    return () => {
      engine.onViewChange = null;
    };
  }, [engine]);

  if (!view) return null;
  const bar = scaleBar(view.scale);
  return (
    <>
      <div className="hud hud-left mono" aria-hidden="true">
        <span className="hud-coords">
          {toMeters(view.mouseX)}, {toMeters(view.mouseY)} m
        </span>
        <span className="scale-bar" style={{ width: bar.width }} />
        {bar.label}
      </div>
      <div className="hud hud-right">
        <button
          type="button"
          className="btn-icon"
          onClick={() => engine.zoomOut()}
          title="Pomniejsz"
          aria-label="Pomniejsz"
        >
          <Minus size={16} />
        </button>
        <button
          type="button"
          className="zoom-value mono"
          onClick={() => engine.resetZoom()}
          title="Ustaw 100%"
        >
          {Math.round(view.scale * 100)}%
        </button>
        <button
          type="button"
          className="btn-icon"
          onClick={() => engine.zoomIn()}
          title="Powiększ"
          aria-label="Powiększ"
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          className="btn-icon"
          onClick={() => engine.fitToContent(true)}
          title="Pokaż cały plan (F)"
          aria-label="Pokaż cały plan"
        >
          <Maximize size={16} />
        </button>
      </div>
    </>
  );
}

function clampToMap(engine: OfficeCanvas, clientX: number, clientY: number, width: number, height: number) {
  const rect = engine.canvas.getBoundingClientRect();
  return {
    left: Math.max(8, Math.min(rect.width - width - 8, clientX - rect.left)),
    top: Math.max(8, Math.min(rect.height - height - 8, clientY - rect.top))
  };
}

export function MapTooltip({ engine }: { engine: OfficeCanvas }) {
  const [hover, setHover] = useState<{ el: MapElement | null; cable: Cable | null; pos: Point } | null>(null);

  useEffect(() => {
    engine.onHoverChange = (el, cable, pos) => {
      const visible = !engine.isBusy && (cable || (el && isITAsset(el.type)));
      setHover(visible ? { el, cable, pos } : null);
    };
    return () => {
      engine.onHoverChange = null;
    };
  }, [engine]);

  // Obiekt mógł zniknąć (np. po Delete), zanim mysz się poruszyła.
  if (!hover || (hover.cable ? !engine.cables.includes(hover.cable) : !engine.elements.includes(hover.el!)))
    return null;

  const { el, cable, pos } = hover;
  const rows: Array<[string, string | undefined]> = cable
    ? [
        ['Od', elementName(engine.getElement(cable.fromId))],
        ['Do', elementName(engine.getElement(cable.toId))],
        ['Etykieta', cable.label]
      ]
    : [
        ['Status', elementStatus(el!).name],
        ['Model', el!.props.model],
        ['IP', el!.props.ipAddress],
        ['Port', el!.props.switchPort],
        ['S/N', el!.props.serialNumber]
      ];

  return (
    <div className="map-tooltip" style={clampToMap(engine, pos.x + 16, pos.y + 16, 260, 150)}>
      <strong>
        {cable ? CABLE_TYPES[cable.type].name : el!.props.employee || typeName(el!)}
      </strong>
      <dl>
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

export function MapContextMenu({ engine, readOnly }: { engine: OfficeCanvas; readOnly: boolean }) {
  const [menu, setMenu] = useState<ContextMenuPayload | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    engine.onContextMenu = setMenu;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node))
        setMenu(null);
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('wheel', close, true);
    window.addEventListener('keydown', close, true);
    return () => {
      engine.onContextMenu = null;
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('wheel', close, true);
      window.removeEventListener('keydown', close, true);
    };
  }, [engine]);

  if (!menu) return null;
  const { element, cable } = menu;
  const canEdit = !readOnly && !engine.isLocked;

  return (
    <div
      ref={ref}
      className="menu-list context-menu"
      style={clampToMap(engine, menu.clientX, menu.clientY, 210, element && canEdit ? 320 : 180)}
      onClick={() => setMenu(null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {canEdit && element && (
        <>
          <MenuItem hint="C" onClick={() => engine.startCableFrom(element.id)}>
            Połącz kablem
          </MenuItem>
          <MenuItem hint="R" onClick={() => engine.rotateSelected(45)}>
            Obróć o 45°
          </MenuItem>
          <MenuItem hint="Ctrl+C" onClick={() => engine.copySelected()}>
            Kopiuj
          </MenuItem>
          <MenuItem hint="Ctrl+D" onClick={() => engine.duplicateSelected()}>
            Duplikuj
          </MenuItem>
          <MenuItem hint="L" onClick={() => engine.toggleLockSelected()}>
            {element.locked ? 'Odblokuj' : 'Zablokuj'}
          </MenuItem>
          <hr />
          <MenuItem onClick={() => engine.bringToFront(element.id)}>Na wierzch</MenuItem>
          <MenuItem onClick={() => engine.sendToBack(element.id)}>Pod spód</MenuItem>
          <hr />
          <MenuItem hint="Del" danger onClick={() => engine.removeSelected()}>
            Usuń
          </MenuItem>
        </>
      )}
      {canEdit && cable && (
        <MenuItem hint="Del" danger onClick={() => engine.removeCable(cable.id)}>
          Usuń kabel
        </MenuItem>
      )}
      {canEdit && !element && !cable && (
        <>
          <MenuItem hint="W" onClick={() => engine.setTool('wall')}>
            Rysuj ścianę
          </MenuItem>
          <MenuItem hint="B" onClick={() => engine.setTool('room')}>
            Rysuj pokój
          </MenuItem>
          <MenuItem hint="Ctrl+V" onClick={() => engine.pasteClipboard(engine.screenToWorld(menu.clientX, menu.clientY))}>
            Wklej
          </MenuItem>
          <MenuItem hint="Ctrl+A" onClick={() => engine.selectAll()}>
            Zaznacz wszystko
          </MenuItem>
          <hr />
        </>
      )}
      {(!canEdit || (!element && !cable)) && (
        <MenuItem hint="F" onClick={() => engine.fitToContent(true)}>
          Pokaż cały plan
        </MenuItem>
      )}
    </div>
  );
}
