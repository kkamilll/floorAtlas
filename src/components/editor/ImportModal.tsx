import { Download, FileSpreadsheet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { downloadImportTemplate } from '../../exporters/csv';
import { readTable } from '../../importers/table';
import {
  IMPORT_FIELDS,
  IT_TYPES,
  detectColumns,
  planImport,
  type ColumnMap,
  type ImportPlan
} from '../../lib/deviceImport';
import { plural } from '../../lib/elements';
import { api, errorMessage } from '../../services/api';
import type { FloorRef, InventoryDevice, MapElement } from '../../types/map';
import { Modal } from '../ui/Modal';

interface ImportModalProps {
  devices: MapElement[];
  floorId: string;
  floor?: FloorRef;
  onClose: () => void;
  onImport: (plan: ImportPlan) => void;
}

/** Wczytuje sprzęt z Excela lub CSV: wybór pliku, dopasowanie kolumn, podsumowanie. */
export function ImportModal({ devices, floorId, floor, onClose, onImport }: ImportModalProps) {
  const [table, setTable] = useState<{ name: string; headers: string[]; rows: string[][] } | null>(null);
  const [columns, setColumns] = useState<ColumnMap>({});
  const [defaultType, setDefaultType] = useState('pc_workstation');
  const [onlyThisFloor, setOnlyThisFloor] = useState(true);
  const [elsewhere, setElsewhere] = useState<InventoryDevice[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getInventory().then(
      (all) => setElsewhere(all.filter((el) => el.floorId !== floorId)),
      (err) => setError(errorMessage(err))
    );
  }, [floorId]);

  const openFile = async (file: File) => {
    setError(null);
    setTable(null);
    try {
      const [headers, ...rows] = await readTable(file);
      setTable({ name: file.name, headers, rows });
      setColumns(detectColumns(headers));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const hasPlace = columns.floor !== undefined || columns.building !== undefined;
  const plan = useMemo(
    () =>
      table && elsewhere
        ? planImport(table.rows, {
            columns,
            defaultType,
            current: devices,
            elsewhere,
            onlyPlace:
              hasPlace && onlyThisFloor && floor
                ? { floorName: floor.name, buildingName: floor.buildingName }
                : undefined
          })
        : null,
    [table, elsewhere, columns, defaultType, devices, hasPlace, onlyThisFloor, floor]
  );
  const total = plan ? plan.added.length + plan.updated.length : 0;

  const notes: Array<[count: number, text: string]> = plan
    ? [
        [plan.unchanged, 'bez zmian'],
        [plan.elsewhere, 'pominięte, bo ten sprzęt jest już na innym piętrze'],
        [plan.otherPlace, 'pominięte, bo w pliku mają inne piętro lub budynek'],
        [plan.skipped, 'pominięte, bo są puste lub powtórzone w pliku']
      ]
    : [];

  return (
    <Modal title="Import sprzętu z Excela" onClose={onClose}>
      <div className="modal-body">
        <p className="modal-message">
          Wybierz plik .xlsx lub .csv z nagłówkami w pierwszym wierszu. Sprzęt trafi na otwarte piętro, pod
          rysunek planu, skąd przeciągniesz go na miejsce.
        </p>
        <div className="button-row">
          <label className={`btn file-button${table ? '' : ' btn-primary'}`}>
            <FileSpreadsheet size={16} /> {table ? 'Zmień plik' : 'Wybierz plik'}
            <input
              type="file"
              className="visually-hidden"
              aria-label="Plik ze sprzętem"
              accept=".xlsx,.xls,.csv,.txt"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void openFile(file);
              }}
            />
          </label>
          <button type="button" className="btn btn-quiet" onClick={downloadImportTemplate}>
            <Download size={16} /> Pobierz wzór
          </button>
        </div>
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {table && (
          <>
            <section>
              <h3>
                Kolumny z pliku „{table.name}” ({plural(table.rows.length, 'wiersz', 'wiersze', 'wierszy')})
              </h3>
              <div className="import-columns">
                {IMPORT_FIELDS.map(({ id, label }) => (
                  <label key={id} className="field">
                    {label}
                    <select
                      className="input"
                      value={columns[id] ?? ''}
                      onChange={(e) =>
                        setColumns({ ...columns, [id]: e.target.value === '' ? undefined : Number(e.target.value) })
                      }
                    >
                      <option value="">brak</option>
                      {table.headers.map((header, i) => (
                        <option key={i} value={i}>
                          {header || `Kolumna ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </section>
            {hasPlace && floor && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={onlyThisFloor}
                  onChange={(e) => setOnlyThisFloor(e.target.checked)}
                />
                Tylko wiersze z piętra „{floor.name}” ({floor.buildingName})
              </label>
            )}
          </>
        )}

        {plan && (
          <section aria-live="polite">
            <h3>Co się stanie</h3>
            <p>
              Nowe: <strong>{plan.added.length}</strong>, zaktualizowane: <strong>{plan.updated.length}</strong>
            </p>
            {notes
              .filter(([count]) => count > 0)
              .map(([count, text]) => (
                <p key={text} className="muted">
                  {plural(count, 'wiersz', 'wiersze', 'wierszy')}: {text}
                </p>
              ))}
            {plan.unknownType > 0 && (
              <label className="field import-type">
                Nierozpoznany typ ({plan.unknownType}). Dodaj jako:
                <select className="input" value={defaultType} onChange={(e) => setDefaultType(e.target.value)}>
                  {IT_TYPES.map((def) => (
                    <option key={def.type} value={def.type}>
                      {def.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
        )}

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={total === 0}
            onClick={() => plan && onImport(plan)}
          >
            Importuj{total > 0 && ` (${total})`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
