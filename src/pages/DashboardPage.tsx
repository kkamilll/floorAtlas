import { ClipboardList, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AppShell } from '../App';
import { InventoryModal } from '../components/InventoryModal';
import { UserMenu } from '../components/UserMenu';
import { BuildingDialog } from '../components/dashboard/BuildingDialog';
import { FloorCard } from '../components/dashboard/FloorCard';
import { FloorDialog } from '../components/dashboard/FloorDialog';
import { AssetIcon } from '../components/ui/AssetIcon';
import { useFeedback } from '../components/ui/Feedback';
import { Logo } from '../components/ui/Logo';
import { SearchBox } from '../components/ui/SearchBox';
import { ASSET_DEFINITIONS } from '../data/assets';
import { IS_DEMO } from '../lib/demo';
import { exportCSV } from '../exporters/csv';
import { openFloor } from '../hooks/useRoute';
import { Autosaver } from '../services/Autosaver';
import { api, errorMessage } from '../services/api';
import type {
  BuildingWithFloors,
  FloorSummary,
  GlobalSearchResult,
  InventoryDevice,
  OverviewResponse
} from '../types/map';

type Dialog =
  | { kind: 'building'; building?: BuildingWithFloors }
  | { kind: 'floor'; building: BuildingWithFloors; floor?: FloorSummary };

const MIN_QUERY = 2;

function typesNamed(query: string): string[] {
  const q = query.toLowerCase();
  return Object.values(ASSET_DEFINITIONS)
    .filter((def) => (def.isITAsset || def.type === 'station') && def.name.toLowerCase().includes(q))
    .map((def) => def.type);
}

function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult[] | null>(null);

  useEffect(() => {
    setResults(null);
    if (query.trim().length < MIN_QUERY) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const found = await api.search(query.trim(), typesNamed(query.trim())).catch(() => []);
      if (!cancelled) setResults(found);
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <SearchBox
      query={query}
      onQueryChange={setQuery}
      minLength={MIN_QUERY}
      results={
        results &&
        results.map((r) => ({
          id: `${r.floorId}/${r.elementId}`,
          title: r.label || r.employee || r.kind || r.model || ASSET_DEFINITIONS[r.type]?.name || r.type,
          subtitle: [`${r.buildingName} › ${r.floorName}`, r.ipAddress].filter(Boolean).join(' · '),
          badge: r.serialNumber,
          icon: <AssetIcon type={r.type} color={r.color} icon={r.icon} />
        }))
      }
      onSelect={(id) => {
        const hit = results?.find((r) => `${r.floorId}/${r.elementId}` === id);
        if (hit) openFloor(hit.floorId, hit.elementId);
      }}
    />
  );
}

export function DashboardPage({ shell }: { shell: AppShell }) {
  const { confirm, toast } = useFeedback();
  const canEdit = shell.user.role !== 'viewer';
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [inventory, setInventory] = useState<InventoryDevice[] | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      // Po wyjściu z edytora ostatni zapis może jeszcze trwać.
      await Autosaver.whenIdle();
      setOverview(await api.getOverview());
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast(success);
      await loadOverview();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const deleteBuilding = async (b: BuildingWithFloors) => {
    const ok = await confirm({
      title: 'Usunąć budynek?',
      message: `Znikną też wszystkie piętra budynku „${b.name}” (${b.floors.length}). Tego nie da się cofnąć.`,
      confirmLabel: 'Usuń',
      danger: true
    });
    if (ok) await run(() => api.deleteBuilding(b.id), 'Budynek usunięty.');
  };

  const deleteFloor = async (f: FloorSummary) => {
    const ok = await confirm({
      title: 'Usunąć piętro?',
      message: `Plan „${f.name}” zniknie razem z ewidencją sprzętu. Tego nie da się cofnąć.`,
      confirmLabel: 'Usuń',
      danger: true
    });
    if (ok) await run(() => api.deleteFloor(f.id), 'Piętro usunięte.');
  };

  const duplicateFloor = (f: FloorSummary) =>
    run(
      () =>
        api.createFloor({
          buildingId: f.buildingId,
          name: `${f.name.slice(0, 92)} (kopia)`,
          floorNumber: Math.min(200, f.floorNumber + 1),
          description: f.description,
          cloneFromId: f.id
        }),
      'Piętro skopiowane.'
    );

  const openInventory = async () => {
    try {
      await Autosaver.whenIdle();
      setInventory(await api.getInventory());
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const closeAndReload = () => {
    setDialog(null);
    void loadOverview();
  };

  const summary = overview?.summary;
  return (
    <div className="page">
      <header className="topbar">
        <Logo />
        <GlobalSearch />
        <div className="topbar-actions">
          <button className="btn" onClick={openInventory} aria-label="Ewidencja">
            <ClipboardList size={16} /> <span className="btn-label">Ewidencja</span>
          </button>
          {canEdit && (
            <button className="btn btn-primary" onClick={() => setDialog({ kind: 'building' })}>
              <Plus size={16} /> Budynek
            </button>
          )}
          <UserMenu shell={shell} />
        </div>
      </header>

      <main className="dashboard">
        {error && (
          <div className="alert alert-error">
            {error}{' '}
            <button className="link" onClick={loadOverview}>
              Spróbuj ponownie
            </button>
          </div>
        )}
        {IS_DEMO && (
          <p className="demo-note">
            To wersja demo. Możesz wszystko zmieniać: plany zapisują się tylko w tej przeglądarce i nikt poza
            Tobą ich nie widzi.
          </p>
        )}
        {!overview && !error && <p className="muted">Ładowanie…</p>}

        {summary && (
          <dl className="summary">
            {(
              [
                ['Budynki', summary.buildings],
                ['Piętra', summary.floors],
                ['Urządzenia IT', summary.itAssets],
                ['W naprawie', summary.repair],
                ['Kable', summary.cables]
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}

        {overview?.buildings.map((building) => (
          <section key={building.id} className="building">
            <header className="building-header">
              <div>
                <h2>{building.name}</h2>
                <p className="muted">
                  {[building.address, building.description].filter(Boolean).join(' · ')}
                </p>
              </div>
              {canEdit && (
                <div className="topbar-actions">
                  {overview.buildings.length > 1 && (
                    <button className="btn btn-quiet danger" onClick={() => deleteBuilding(building)}>
                      Usuń
                    </button>
                  )}
                  <button className="btn btn-quiet" onClick={() => setDialog({ kind: 'building', building })}>
                    Edytuj
                  </button>
                  <button className="btn" onClick={() => setDialog({ kind: 'floor', building })}>
                    <Plus size={16} /> Piętro
                  </button>
                </div>
              )}
            </header>
            {building.floors.length === 0 ? (
              <p className="building-empty">Ten budynek nie ma jeszcze pięter.</p>
            ) : (
              <div className="floors">
                {building.floors.map((floor) => (
                  <FloorCard
                    key={floor.id}
                    floor={floor}
                    canEdit={canEdit}
                    onEdit={() => setDialog({ kind: 'floor', building, floor })}
                    onDuplicate={() => duplicateFloor(floor)}
                    onDelete={() => deleteFloor(floor)}
                  />
                ))}
              </div>
            )}
          </section>
        ))}
      </main>

      {inventory && (
        <InventoryModal
          title="Ewidencja: wszystkie budynki"
          devices={inventory}
          showPlace
          onClose={() => setInventory(null)}
          onFocus={(device) => openFloor(device.floorId!, device.id)}
          onExport={(list) => exportCSV('wszystkie-budynki', list)}
        />
      )}
      {dialog?.kind === 'building' && (
        <BuildingDialog building={dialog.building} onClose={() => setDialog(null)} onSaved={closeAndReload} />
      )}
      {dialog?.kind === 'floor' && overview && (
        <FloorDialog
          buildings={overview.buildings}
          building={dialog.building}
          floor={dialog.floor}
          onClose={() => setDialog(null)}
          onSaved={closeAndReload}
        />
      )}
    </div>
  );
}
