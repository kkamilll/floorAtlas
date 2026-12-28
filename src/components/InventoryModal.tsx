import { ArrowDown, ArrowUp, Download, LocateFixed, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { DEVICE_STATUSES } from '../data/assets';
import { UNIQUE_FIELD_NAMES, findDuplicates, type UniqueField } from '../lib/duplicates';
import { elementName, elementStatus, matchesQuery, typeName } from '../lib/elements';
import type { InventoryDevice } from '../types/map';
import { AssetIcon } from './ui/AssetIcon';
import { useFeedback } from './ui/Feedback';
import { Modal } from './ui/Modal';

type SortKey = 'place' | 'type' | 'employee' | 'serialNumber' | 'ipAddress' | 'macAddress' | 'switchPort' | 'status';

const SORT_VALUES: Record<SortKey, (el: InventoryDevice) => string> = {
  place: (el) => `${el.buildingName} ${el.floorName}`,
  type: typeName,
  employee: (el) => el.props.employee ?? '',
  serialNumber: (el) => el.props.serialNumber ?? '',
  ipAddress: (el) => el.props.ipAddress ?? '',
  macAddress: (el) => el.props.macAddress ?? '',
  switchPort: (el) => el.props.switchPort ?? '',
  status: (el) => elementStatus(el).name
};

// Porównanie „numeric” ustawia 192.168.1.9 przed 192.168.1.10.
const collator = new Intl.Collator('pl', { numeric: true, sensitivity: 'base' });

/** Sortuje po kolumnie; puste wartości zawsze trafiają na koniec. */
function sortDevices(devices: InventoryDevice[], { key, desc }: { key: SortKey; desc: boolean }) {
  const value = SORT_VALUES[key];
  return devices.toSorted((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (!x || !y) return Number(!x) - Number(!y);
    return collator.compare(x, y) * (desc ? -1 : 1);
  });
}

interface InventoryModalProps {
  title?: string;
  devices: InventoryDevice[];
  /** Pokazuje kolumnę z budynkiem i piętrem. */
  showPlace?: boolean;
  onClose: () => void;
  onFocus: (device: InventoryDevice) => void;
  /** Brak oznacza listę bez usuwania. */
  onRemove?: (device: InventoryDevice) => void;
  onExport: (devices: InventoryDevice[]) => void;
  /** Brak oznacza listę bez importu. */
  onImport?: () => void;
}

export function InventoryModal({
  title = 'Ewidencja sprzętu',
  devices,
  showPlace = false,
  onClose,
  onFocus,
  onRemove,
  onExport,
  onImport
}: InventoryModalProps) {
  const { confirm } = useFeedback();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');

  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);

  const duplicates = findDuplicates(devices);
  const usedTypes = [...new Set(devices.map(typeName))];
  const visible = devices.filter(
    (el) =>
      (!type || typeName(el) === type) &&
      (!status || elementStatus(el).id === status) &&
      (!onlyDuplicates || duplicates.has(el)) &&
      matchesQuery(el, query)
  );
  const rows = sort ? sortDevices(visible, sort) : visible;

  const header = (key: SortKey, label: string) => (
    <th aria-sort={sort?.key === key ? (sort.desc ? 'descending' : 'ascending') : undefined}>
      <button
        type="button"
        className="sort"
        onClick={() => setSort({ key, desc: sort?.key === key && !sort.desc })}
      >
        {label}
        {sort?.key === key && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
      </button>
    </th>
  );

  const uniqueCell = (el: InventoryDevice, field: UniqueField, label: string) => {
    const repeated = duplicates.get(el)?.includes(field);
    return (
      <td
        data-label={label}
        className={`mono${repeated ? ' warn' : ''}`}
        title={repeated ? `Powtarza się ${UNIQUE_FIELD_NAMES[field]}` : undefined}
      >
        {el.props[field] || '—'}
      </td>
    );
  };

  const remove = async (el: InventoryDevice) => {
    const ok = await confirm({
      title: 'Usunąć urządzenie?',
      message: `„${elementName(el)}” zniknie z mapy razem z podłączonymi kablami.`,
      confirmLabel: 'Usuń',
      danger: true
    });
    if (ok) onRemove?.(el);
  };

  return (
    <Modal title={title} size="large" onClose={onClose}>
      <div className="inventory-filters">
        <input
          type="search"
          className="input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Szukaj…"
          aria-label="Szukaj w ewidencji"
        />
        <select className="input" value={type} onChange={(e) => setType(e.target.value)} aria-label="Typ">
          <option value="">Wszystkie typy</option>
          {usedTypes.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          className="input"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Status"
        >
          <option value="">Wszystkie statusy</option>
          {Object.values(DEVICE_STATUSES).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {(duplicates.size > 0 || onlyDuplicates) && (
          <label className="check">
            <input
              type="checkbox"
              checked={onlyDuplicates}
              onChange={(e) => setOnlyDuplicates(e.target.checked)}
            />
            Tylko duplikaty ({duplicates.size})
          </label>
        )}
        <span className="muted">
          {visible.length} z {devices.length}
        </span>
        <button
          type="button"
          className="btn"
          disabled={visible.length === 0}
          onClick={() => onExport(rows)}
        >
          <Download size={16} /> CSV
        </button>
        {onImport && (
          <button type="button" className="btn" onClick={onImport}>
            <Upload size={16} /> Import
          </button>
        )}
      </div>

      <div className="inventory-scroll">
        <table className="inventory">
          <thead>
            <tr>
              {header('type', 'Urządzenie')}
              {showPlace && header('place', 'Miejsce')}
              {header('employee', 'Pracownik')}
              {header('serialNumber', 'S/N')}
              {header('ipAddress', 'IP')}
              {header('macAddress', 'MAC')}
              {header('switchPort', 'Port')}
              {header('status', 'Status')}
              <th>
                <span className="visually-hidden">Akcje</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((el) => {
              const p = el.props;
              const s = elementStatus(el);
              return (
                <tr key={`${el.floorId}/${el.id}`}>
                  <td data-label="Urządzenie">
                    <div className="device-cell">
                      <AssetIcon type={el.type} color={p.borderColor} icon={p.icon} />
                      <div>
                        {typeName(el)}
                        <small>{p.model}</small>
                      </div>
                    </div>
                  </td>
                  {showPlace && (
                    <td data-label="Miejsce">
                      <div>
                        {el.floorName}
                        <small>{el.buildingName}</small>
                      </div>
                    </td>
                  )}
                  <td data-label="Pracownik">
                    <div>
                      {p.employee || '—'}
                      <small>{p.department}</small>
                    </div>
                  </td>
                  {uniqueCell(el, 'serialNumber', 'S/N')}
                  {uniqueCell(el, 'ipAddress', 'IP')}
                  {uniqueCell(el, 'macAddress', 'MAC')}
                  <td data-label="Port" className="mono">
                    {p.switchPort || '—'}
                  </td>
                  <td data-label="Status">
                    <span className="status">
                      <span className="dot" style={{ background: s.color }} />
                      {s.name}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn-icon"
                        title="Pokaż na mapie"
                        aria-label={`Pokaż na mapie: ${elementName(el)}`}
                        onClick={() => onFocus(el)}
                      >
                        <LocateFixed size={16} />
                      </button>
                      {onRemove && (
                        <button
                          type="button"
                          className="btn-icon danger"
                          title="Usuń"
                          aria-label={`Usuń: ${elementName(el)}`}
                          onClick={() => remove(el)}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visible.length === 0 && (
          <p className="inventory-empty">
            {devices.length === 0 ? 'Nie ma tu jeszcze sprzętu IT.' : 'Brak wyników.'}
          </p>
        )}
      </div>
    </Modal>
  );
}
