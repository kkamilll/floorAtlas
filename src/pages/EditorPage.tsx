import {
  ArrowLeft,
  Check,
  ClipboardList,
  CloudAlert,
  Download,
  Eraser,
  FileJson,
  FileSpreadsheet,
  FileText,
  Image,
  LoaderCircle,
  Upload
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppShell } from '../App';
import { InventoryModal } from '../components/InventoryModal';
import { UserMenu } from '../components/UserMenu';
import { ImportModal } from '../components/editor/ImportModal';
import { Inspector } from '../components/editor/Inspector';
import { MapContextMenu, MapHud, MapTooltip, ToolHint } from '../components/editor/MapOverlays';
import { Palette } from '../components/editor/Palette';
import { Toolbar, type Panels } from '../components/editor/Toolbar';
import { AssetIcon } from '../components/ui/AssetIcon';
import { useFeedback } from '../components/ui/Feedback';
import { Menu, MenuItem } from '../components/ui/Menu';
import { SearchBox } from '../components/ui/SearchBox';
import { UnderlayPanel } from '../components/editor/UnderlayPanel';
import { DEMO_OFFICE } from '../data/demoOffice';
import { isITAsset } from '../engine/MapModel';
import { OfficeCanvas } from '../engine/OfficeCanvas';
import { exportCSV } from '../exporters/csv';
import { exportJSON, importJSON } from '../exporters/json';
import { exportPDF } from '../exporters/pdf';
import { exportPNG } from '../exporters/png';
import { useFloorSync } from '../hooks/useFloorSync';
import { openDashboard, openFloor } from '../hooks/useRoute';
import { useUnderlay } from '../hooks/useUnderlay';
import type { ImportPlan } from '../lib/deviceImport';
import { isNamed, matchesQuery, typeName } from '../lib/elements';
import type { SaveStatus } from '../services/Autosaver';
import { api, errorMessage } from '../services/api';
import type { CustomAsset, FloorRef } from '../types/map';

/** Na wąskich ekranach panele zasłaniają mapę, więc otwarty może być tylko jeden. */
const isCompact = () => window.matchMedia('(max-width: 1024px)').matches;

const SAVE_LABELS: Record<SaveStatus, string> = {
  saved: 'Zapisano',
  saving: 'Zapisuję…',
  error: 'Nie zapisano',
  conflict: 'Konflikt zmian'
};

function SaveIndicator({ status }: { status: SaveStatus }) {
  return (
    <span className={`save-status save-${status}`} role="status" title={SAVE_LABELS[status]}>
      {status === 'saved' && <Check size={14} />}
      {status === 'saving' && <LoaderCircle size={14} className="spin" />}
      {(status === 'error' || status === 'conflict') && <CloudAlert size={14} />}
      <span>{SAVE_LABELS[status]}</span>
    </span>
  );
}

function FloorSelect({ floors, floorId }: { floors: FloorRef[]; floorId: string }) {
  const buildings = [...new Map(floors.map((f) => [f.buildingId, f.buildingName]))];
  return (
    <select
      className="input floor-select"
      aria-label="Piętro"
      value={floorId}
      onChange={(e) => openFloor(e.target.value)}
    >
      {buildings.map(([id, name]) => (
        <optgroup key={id} label={name}>
          {floors
            .filter((f) => f.buildingId === id)
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}

interface EditorPageProps {
  shell: AppShell;
  floorId: string;
  focusId?: string;
}

export function EditorPage({ shell, floorId, focusId }: EditorPageProps) {
  const { confirm, toast } = useFeedback();
  const readOnly = shell.user.role === 'viewer';

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [engine, setEngine] = useState<OfficeCanvas | null>(null);
  // Silnik trzyma dane poza Reactem; zmiana licznika odświeża interfejs.
  const [, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);

  const [floors, setFloors] = useState<FloorRef[]>([]);
  const [panels, setPanels] = useState<Panels>(() => ({ palette: !isCompact(), inspector: !isCompact() }));
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [underlayOpen, setUnderlayOpen] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const clearDroppedFile = useCallback(() => setDroppedFile(null), []);
  const [query, setQuery] = useState('');

  const showPanel = useCallback((panel: keyof Panels, open?: boolean) => {
    setPanels((current) => {
      const next = open ?? !current[panel];
      return next && isCompact()
        ? { palette: false, inspector: false, [panel]: true }
        : { ...current, [panel]: next };
    });
  }, []);

  useEffect(() => {
    const instance = new OfficeCanvas(canvasRef.current!, viewportRef.current!);
    instance.onSelectionChange = refresh;
    instance.onToolChange = refresh;
    instance.onDoubleClickElement = (el) => {
      instance.selectElement(el.id);
      showPanel('inspector', true);
      setTimeout(() => document.querySelector<HTMLInputElement>('#inspector input')?.select(), 60);
    };
    instance.onFileDrop = (file) => {
      setUnderlayOpen(true);
      setDroppedFile(file);
    };
    setEngine(instance);
    return () => {
      instance.destroy();
      setEngine(null);
    };
  }, [refresh, showPanel]);

  const { load, saveStatus, reload, overwrite } = useFloorSync(engine, floorId, readOnly, refresh);
  const ready = load.status === 'ready';
  const canEdit = ready && !readOnly;

  const [customAssets, setCustomAssets] = useState<CustomAsset[]>([]);
  const loadCustomAssets = useCallback(
    () => api.getCustomAssets().then(setCustomAssets, (err) => toast(errorMessage(err), 'error')),
    [toast]
  );
  useEffect(() => {
    if (!readOnly) void loadCustomAssets();
  }, [readOnly, loadCustomAssets]);
  useEffect(() => {
    if (engine) engine.customAssets = customAssets;
  }, [engine, customAssets]);

  const underlayActions = useUnderlay(engine, floorId, ready, readOnly, refresh);

  const toggleUnderlay = () => {
    if (underlayOpen && engine!.currentTool.startsWith('underlay')) engine!.setTool('select');
    setUnderlayOpen(!underlayOpen);
  };

  useEffect(() => {
    if (!engine) return;
    engine.readOnly = readOnly;
    engine.isLight = shell.isLight;
    engine.render();
  }, [engine, readOnly, shell.isLight]);

  // Dopiero gdy panele są już na ekranie, bo zmniejszają miejsce na mapę.
  useEffect(() => {
    if (!engine || !ready) return;
    engine.resizeCanvas();
    engine.fitToContent();
  }, [engine, ready]);

  useEffect(() => {
    if (ready && focusId) engine?.focusElement(focusId);
  }, [engine, ready, focusId]);

  useEffect(() => {
    api.getFloors().then(setFloors, (err) => toast(errorMessage(err), 'error'));
  }, [toast]);

  const floor = floors.find((f) => f.id === floorId);
  const floorName = floor?.name ?? 'Plan piętra';
  useEffect(() => {
    document.title = `${floorName} - floorAtlas`;
    return () => {
      document.title = 'floorAtlas';
    };
  }, [floorName]);

  const devices = engine?.elements.filter((el) => isITAsset(el.type)) ?? [];
  const searchable = [...(engine?.elements.filter((el) => isNamed(el.type)) ?? []), ...devices];

  const attempt = async (action: () => unknown) => {
    try {
      await action();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const importDevices = ({ added, updated }: ImportPlan) =>
    attempt(() => {
      engine!.importDevices(added, updated);
      engine!.fitToContent(true);
      setImportOpen(false);
      toast(`Import gotowy. Nowe: ${added.length}, zaktualizowane: ${updated.length}. Cofniesz go przez Ctrl+Z.`);
    });

  const importFile = (file: File) =>
    attempt(async () => {
      const { elements, cables, skipped } = await importJSON(file);
      engine!.replaceAll(elements, cables);
      engine!.fitToContent(true);
      toast(skipped ? `Wczytano plan. Pominięto nieprawidłowe pozycje: ${skipped}.` : 'Wczytano plan.');
    });

  const loadDemo = () => {
    engine!.replaceAll(DEMO_OFFICE.elements, DEMO_OFFICE.cables);
    engine!.fitToContent(true);
  };

  const clearPlan = async () => {
    const ok = await confirm({
      title: 'Wyczyścić plan?',
      message: 'Znikną wszystkie obiekty i kable z tego piętra. Możesz to jeszcze cofnąć skrótem Ctrl+Z.',
      confirmLabel: 'Wyczyść',
      danger: true
    });
    if (ok) engine!.replaceAll([], []);
  };

  const isEmpty =
    canEdit &&
    engine!.elements.length === 0 &&
    engine!.currentTool === 'select' &&
    !engine!.underlay &&
    !underlayOpen;

  return (
    <div className="page editor">
      <header className="topbar">
        <div className="topbar-start">
          <button
            type="button"
            className="btn-icon"
            onClick={openDashboard}
            title="Budynki"
            aria-label="Wróć do budynków"
          >
            <ArrowLeft size={18} />
          </button>
          <FloorSelect floors={floors} floorId={floorId} />
          {readOnly ? <span className="tag">Podgląd</span> : ready && <SaveIndicator status={saveStatus} />}
        </div>

        <SearchBox
          query={query}
          onQueryChange={setQuery}
          results={searchable
            .filter((el) => matchesQuery(el, query))
            .slice(0, 8)
            .map((el) => ({
              id: el.id,
              title: el.props.label || el.props.employee || typeName(el),
              subtitle: [el.props.department, el.props.model, el.props.ipAddress].filter(Boolean).join(' · '),
              badge: el.props.serialNumber,
              icon: <AssetIcon type={el.type} color={el.props.borderColor} icon={el.props.icon} />
            }))}
          onSelect={(id) => engine?.focusElement(id)}
        />

        <div className="topbar-actions">
          <button
            type="button"
            className="btn"
            disabled={!ready}
            onClick={() => setInventoryOpen(true)}
            aria-label="Ewidencja"
          >
            <ClipboardList size={16} /> <span className="btn-label">Ewidencja</span>
          </button>
          {ready && (
            <Menu
              title="Eksport"
              label={
                <>
                  <Download size={16} /> <span className="btn-label">Eksport</span>
                </>
              }
            >
              <MenuItem
                icon={<FileText size={16} />}
                hint="A4"
                onClick={() => attempt(() => exportPDF(engine!, floorName))}
              >
                Raport PDF
              </MenuItem>
              <MenuItem
                icon={<Image size={16} />}
                onClick={() => attempt(() => exportPNG(engine!, floorName, shell.isLight))}
              >
                Obraz PNG
              </MenuItem>
              <MenuItem
                icon={<FileSpreadsheet size={16} />}
                hint="Excel"
                onClick={() => attempt(() => exportCSV(floorName, devices))}
              >
                Ewidencja CSV
              </MenuItem>
              <MenuItem
                icon={<FileJson size={16} />}
                onClick={() => attempt(() => exportJSON(floorName, engine!))}
              >
                Plan JSON
              </MenuItem>
            </Menu>
          )}
          <UserMenu shell={shell}>
            {canEdit && (
              <>
                <MenuItem icon={<FileSpreadsheet size={16} />} onClick={() => setImportOpen(true)}>
                  Import sprzętu z Excela
                </MenuItem>
                <MenuItem icon={<Upload size={16} />} onClick={() => fileInputRef.current?.click()}>
                  Wczytaj plan JSON
                </MenuItem>
                <MenuItem icon={<Eraser size={16} />} onClick={clearPlan}>
                  Wyczyść plan
                </MenuItem>
                <hr />
              </>
            )}
          </UserMenu>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void importFile(file);
            }}
          />
        </div>
      </header>

      {engine && (
        <Toolbar
          engine={engine}
          canEdit={canEdit}
          readOnly={readOnly}
          panels={panels}
          onTogglePanel={showPanel}
          underlayOpen={underlayOpen}
          onToggleUnderlay={toggleUnderlay}
          onChange={refresh}
        />
      )}

      <main className="workspace">
        {canEdit && panels.palette && (
          <Palette
            customAssets={customAssets}
            onCustomAssetsChange={loadCustomAssets}
            onClose={() => showPanel('palette', false)}
            onAdd={(type) => {
              const { left, top, width, height } = engine!.canvas.getBoundingClientRect();
              const center = engine!.screenToWorld(left + width / 2, top + height / 2);
              engine!.addElement(type, center.x, center.y);
              if (isCompact()) showPanel('palette', false);
            }}
          />
        )}

        <div className="viewport" ref={viewportRef}>
          <canvas ref={canvasRef} aria-label="Mapa piętra" />
          {engine && ready && (
            <>
              <ToolHint tool={engine.currentTool} />
              <MapHud engine={engine} />
              <MapTooltip engine={engine} />
              <MapContextMenu engine={engine} readOnly={readOnly} />
            </>
          )}
          {engine && canEdit && underlayOpen && (
            <UnderlayPanel
              key={floorId}
              engine={engine}
              actions={underlayActions}
              droppedFile={droppedFile}
              onDropHandled={clearDroppedFile}
              onChange={refresh}
              onClose={toggleUnderlay}
            />
          )}
          {load.status === 'loading' && <div className="viewport-message">Ładowanie planu…</div>}
          {load.status === 'error' && (
            <div className="viewport-message">
              <p>{load.message}</p>
              <button type="button" className="btn btn-primary" onClick={reload}>
                Spróbuj ponownie
              </button>
            </div>
          )}
          {isEmpty && (
            <div className="viewport-message viewport-empty">
              <h2>Pusty plan</h2>
              <p>Narysuj pokój, przeciągnij obiekt z listy albo rysuj po gotowym rzucie.</p>
              <div className="button-row">
                <button type="button" className="btn btn-primary" onClick={() => engine!.setTool('room')}>
                  Narysuj pokój
                </button>
                <button type="button" className="btn" onClick={() => setUnderlayOpen(true)}>
                  Wczytaj rzut (PDF, obraz)
                </button>
                <button type="button" className="btn" onClick={loadDemo}>
                  Wczytaj przykład
                </button>
              </div>
            </div>
          )}
          {saveStatus === 'conflict' && (
            <div className="conflict alert alert-error" role="alert">
              <span>Ten plan zmienił w międzyczasie ktoś inny. Twoje ostatnie zmiany nie są zapisane.</span>
              <button type="button" className="btn" onClick={reload}>
                Wczytaj nową wersję
              </button>
              <button type="button" className="btn" onClick={overwrite}>
                Zostaw moją
              </button>
            </div>
          )}
        </div>

        {engine && panels.inspector && (
          <Inspector engine={engine} readOnly={!canEdit} onClose={() => showPanel('inspector', false)} />
        )}
      </main>

      {importOpen && canEdit && (
        <ImportModal
          devices={devices}
          floorId={floorId}
          floor={floor}
          onClose={() => setImportOpen(false)}
          onImport={importDevices}
        />
      )}
      {inventoryOpen && (
        <InventoryModal
          devices={devices}
          onClose={() => setInventoryOpen(false)}
          onFocus={({ id }) => {
            setInventoryOpen(false);
            engine?.focusElement(id);
          }}
          onImport={
            canEdit
              ? () => {
                  setInventoryOpen(false);
                  setImportOpen(true);
                }
              : undefined
          }
          onRemove={canEdit ? ({ id }) => engine?.removeElements([id]) : undefined}
          onExport={(list) => attempt(() => exportCSV(floorName, list))}
        />
      )}
    </div>
  );
}
