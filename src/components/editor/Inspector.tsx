import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  Copy,
  Lock,
  LockOpen,
  MousePointerClick,
  RotateCw,
  Trash2,
  X
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { CABLE_TYPES, DEVICE_STATUSES } from '../../data/assets';
import { isArchitectural, isITAsset, normalizeRotation } from '../../engine/MapModel';
import type { OfficeCanvas } from '../../engine/OfficeCanvas';
import { PIXELS_PER_METER, toMeters } from '../../engine/geometry';
import { UNIQUE_FIELD_NAMES, findDuplicates } from '../../lib/duplicates';
import { elementName, isNamed, plural, typeName } from '../../lib/elements';
import type { AlignDirection, Cable, CableTypeId, DeviceStatusId, MapElement } from '../../types/map';
import { errorMessage } from '../../services/api';
import { AssetIcon } from '../ui/AssetIcon';
import { ColorPicker } from '../ui/ColorPicker';
import { EmojiPicker } from '../ui/EmojiPicker';
import { useFeedback } from '../ui/Feedback';
import { NumberField } from './NumberField';

interface InspectorProps {
  engine: OfficeCanvas;
  readOnly: boolean;
  onClose: () => void;
}

const LABELED_TYPES = new Set([
  'conf_table',
  'round_table',
  'reception_desk',
  'sofa_lounge',
  'cabinet_storage',
  'kitchenette',
  'stairs',
  'elevator',
  'fire_extinguisher',
  'lan_wall_socket',
  'floor_box',
  'zone',
  'text_note',
  'production_line',
  'machine',
  'storage_rack',
  'custom_object'
]);

const ALIGNMENTS: Array<[AlignDirection, string, ReactNode]> = [
  ['left', 'Do lewej', <AlignStartVertical size={16} />],
  ['center', 'Do środka w poziomie', <AlignCenterVertical size={16} />],
  ['right', 'Do prawej', <AlignEndVertical size={16} />],
  ['top', 'Do góry', <AlignStartHorizontal size={16} />],
  ['middle', 'Do środka w pionie', <AlignCenterHorizontal size={16} />],
  ['bottom', 'Do dołu', <AlignEndHorizontal size={16} />]
];

interface PropFieldProps {
  engine: OfficeCanvas;
  el: MapElement;
  name: string;
  label: string;
  placeholder?: string;
  mono?: boolean;
}

function PropField({ engine, el, name, label, placeholder, mono }: PropFieldProps) {
  return (
    <label className="field">
      {label}
      <input
        className={`input${mono ? ' mono' : ''}`}
        value={String(el.props[name] ?? '')}
        onChange={(e) => engine.updateElement(el.id, {}, { [name]: e.target.value })}
        placeholder={placeholder}
        maxLength={200}
      />
    </label>
  );
}

function DeviceFields({ engine, el }: { engine: OfficeCanvas; el: MapElement }) {
  const field = (name: string, label: string, placeholder: string, mono = false) => (
    <PropField engine={engine} el={el} name={name} label={label} placeholder={placeholder} mono={mono} />
  );
  const repeated = findDuplicates(engine.elements.filter((item) => isITAsset(item.type))).get(el);
  return (
    <>
      {field('employee', 'Pracownik', 'np. Jan Kowalski')}
      <div className="field-row">
        {field('department', 'Dział', 'np. DevOps')}
        <label className="field">
          Status
          <select
            className="input"
            value={el.props.status ?? 'active'}
            onChange={(e) => engine.updateElement(el.id, {}, { status: e.target.value as DeviceStatusId })}
          >
            {Object.values(DEVICE_STATUSES).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {field('model', 'Model', 'np. Dell OptiPlex 7090')}
      {field('cpuRam', 'Specyfikacja', 'np. i7 / 32 GB / 1 TB')}
      <div className="field-row">
        {field('ipAddress', 'IP', '192.168.1.10', true)}
        {field('macAddress', 'MAC', '00:1A:2B:3C:4D:5E', true)}
      </div>
      <div className="field-row">
        {field('serialNumber', 'Numer seryjny', 'SN-001', true)}
        {field('switchPort', 'Port switcha', 'SW1-P05', true)}
      </div>
      {repeated && (
        <p className="alert alert-error" role="status">
          Inne urządzenie na tym piętrze ma taki sam {repeated.map((f) => UNIQUE_FIELD_NAMES[f]).join(' i ')}.
        </p>
      )}
    </>
  );
}

function ElementCables({ engine, el }: { engine: OfficeCanvas; el: MapElement }) {
  const cables = engine.cables.filter((c) => c.fromId === el.id || c.toId === el.id);
  if (cables.length === 0) return null;
  return (
    <section>
      <h3>Połączenia</h3>
      <ul className="cable-list">
        {cables.map((c) => (
          <li key={c.id}>
            <span className="dot" style={{ background: CABLE_TYPES[c.type].color }} />
            <button type="button" className="link" onClick={() => engine.selectCable(c.id)}>
              {elementName(engine.getElement(c.fromId === el.id ? c.toId : c.fromId))}
            </button>
            <button
              type="button"
              className="btn-icon"
              aria-label="Rozłącz"
              onClick={() => engine.removeCable(c.id)}
            >
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Rząd kopii w równych odstępach, np. stanowiska wzdłuż linii. */
function RepeatInRow({ engine }: { engine: OfficeCanvas }) {
  const { toast } = useFeedback();
  const [count, setCount] = useState(5);
  const [gap, setGap] = useState(1);
  const repeat = (axis: 'x' | 'y') => {
    try {
      engine.repeatSelected(count, gap * PIXELS_PER_METER, axis);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };
  return (
    <section>
      <h3>Powiel w rzędzie</h3>
      <div className="field-row">
        <NumberField label="Ile kopii" value={count} min={1} max={200} step={1} onCommit={(n) => setCount(Math.round(n))} />
        <NumberField label="Odstęp (m)" value={gap} min={0} max={100} step={0.5} onCommit={setGap} />
      </div>
      <div className="button-row repeat-buttons">
        <button type="button" className="btn" onClick={() => repeat('x')}>
          <AlignHorizontalSpaceBetween size={16} /> W prawo
        </button>
        <button type="button" className="btn" onClick={() => repeat('y')}>
          <AlignVerticalSpaceBetween size={16} /> W dół
        </button>
      </div>
    </section>
  );
}

function Actions({ engine, locked }: { engine: OfficeCanvas; locked: boolean }) {
  return (
    <div className="inspector-actions">
      <button type="button" className="btn" disabled={locked} onClick={() => engine.rotateSelected(45)}>
        <RotateCw size={15} /> Obróć
      </button>
      <button type="button" className="btn" onClick={() => engine.duplicateSelected()}>
        <Copy size={15} /> Duplikuj
      </button>
      <button type="button" className="btn" onClick={() => engine.toggleLockSelected()}>
        {locked ? <LockOpen size={15} /> : <Lock size={15} />} {locked ? 'Odblokuj' : 'Zablokuj'}
      </button>
      <button type="button" className="btn danger" disabled={locked} onClick={() => engine.removeSelected()}>
        <Trash2 size={15} /> Usuń
      </button>
    </div>
  );
}

function ElementInspector({ engine, el }: { engine: OfficeCanvas; el: MapElement }) {
  const locked = Boolean(el.locked);
  const setSize = (side: 'width' | 'height') => (meters: number) =>
    engine.updateElement(el.id, { [side]: Math.round(meters * PIXELS_PER_METER) });

  return (
    <>
      <div className="inspector-title">
        <AssetIcon type={el.type} color={el.props.borderColor} icon={el.props.icon} />
        <h3>{typeName(el)}</h3>
      </div>
      {isITAsset(el.type) && <DeviceFields engine={engine} el={el} />}
      {el.type === 'station' && (
        <>
          <PropField engine={engine} el={el} name="label" label="Nazwa lub numer" placeholder="np. ST-01" />
          <PropField engine={engine} el={el} name="department" label="Linia / dział" placeholder="np. Linia 2" />
          <PropField engine={engine} el={el} name="employee" label="Osoba" placeholder="opcjonalnie" />
          <PropField engine={engine} el={el} name="note" label="Uwagi" placeholder="np. montaż, kontrola jakości" />
        </>
      )}
      {(el.type.startsWith('desk_') || LABELED_TYPES.has(el.type)) && (
        <PropField
          engine={engine}
          el={el}
          name="label"
          label={el.type === 'text_note' ? 'Treść' : 'Etykieta'}
        />
      )}
      {(el.type === 'lan_wall_socket' || el.type === 'floor_box') && (
        <div className="field-row">
          <PropField engine={engine} el={el} name="patchPort" label="Patch panel" placeholder="PP-A12" mono />
          <PropField
            engine={engine}
            el={el}
            name="switchPort"
            label="Port switcha"
            placeholder="SW1-P12"
            mono
          />
        </div>
      )}
      {(isNamed(el.type) || ['zone', 'text_note', 'custom_device'].includes(el.type)) && (
        <ColorPicker
          value={el.props.borderColor}
          onChange={(borderColor) => engine.updateElement(el.id, {}, { borderColor })}
        />
      )}
      {el.type.startsWith('custom_') && (
        <EmojiPicker value={el.props.icon} onChange={(icon) => engine.updateElement(el.id, {}, { icon })} />
      )}
      <ElementCables engine={engine} el={el} />
      <section>
        <h3>Wymiary</h3>
        {/* key: po zmianie zaznaczenia niezatwierdzony wpis nie może trafić do innego obiektu */}
        <div className="field-row" key={el.id}>
          <NumberField
            label="Szer. (m)"
            value={Number(toMeters(el.width, 2))}
            min={0.25}
            max={500}
            step={0.1}
            disabled={locked}
            onCommit={setSize('width')}
          />
          <NumberField
            label="Wys. (m)"
            value={Number(toMeters(el.height, 2))}
            min={0.25}
            max={500}
            step={0.1}
            disabled={locked}
            onCommit={setSize('height')}
          />
          <NumberField
            label="Obrót (°)"
            value={Math.round(el.rotation)}
            min={-360}
            max={360}
            step={15}
            disabled={locked}
            onCommit={(deg) => engine.updateElement(el.id, { rotation: normalizeRotation(deg) })}
          />
        </div>
      </section>
      {!isArchitectural(el.type) && <RepeatInRow engine={engine} />}
      <Actions engine={engine} locked={locked} />
    </>
  );
}

function CableInspector({ engine, cable }: { engine: OfficeCanvas; cable: Cable }) {
  return (
    <>
      <div className="inspector-title">
        <span className="dot dot-large" style={{ background: CABLE_TYPES[cable.type].color }} />
        <h3>
          {elementName(engine.getElement(cable.fromId))} ↔ {elementName(engine.getElement(cable.toId))}
        </h3>
      </div>
      <label className="field">
        Typ kabla
        <select
          className="input"
          value={cable.type}
          onChange={(e) => engine.updateCable(cable.id, { type: e.target.value as CableTypeId })}
        >
          {Object.values(CABLE_TYPES).map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Etykieta
        <input
          className="input"
          value={cable.label ?? ''}
          onChange={(e) => engine.updateCable(cable.id, { label: e.target.value })}
          placeholder="np. Trunk 10G"
          maxLength={120}
        />
      </label>
      <button type="button" className="btn danger" onClick={() => engine.removeCable(cable.id)}>
        <Trash2 size={15} /> Usuń kabel
      </button>
    </>
  );
}

function GroupInspector({ engine, elements }: { engine: OfficeCanvas; elements: MapElement[] }) {
  return (
    <>
      <div className="inspector-title">
        <h3>Zaznaczono: {plural(elements.length, 'obiekt', 'obiekty', 'obiektów')}</h3>
      </div>
      <section>
        <h3>Wyrównaj</h3>
        <div className="button-row">
          {ALIGNMENTS.map(([direction, title, icon]) => (
            <button
              key={direction}
              type="button"
              className="btn-icon"
              title={title}
              aria-label={title}
              onClick={() => engine.alignSelected(direction)}
            >
              {icon}
            </button>
          ))}
        </div>
      </section>
      {elements.length >= 3 && (
        <section>
          <h3>Równe odstępy</h3>
          <div className="button-row">
            <button type="button" className="btn" onClick={() => engine.distributeSelected('h')}>
              <AlignHorizontalSpaceBetween size={16} /> W poziomie
            </button>
            <button type="button" className="btn" onClick={() => engine.distributeSelected('v')}>
              <AlignVerticalSpaceBetween size={16} /> W pionie
            </button>
          </div>
        </section>
      )}
      <Actions engine={engine} locked={elements.every((el) => el.locked)} />
    </>
  );
}

/** Prawy panel z właściwościami zaznaczonego obiektu, kabla lub grupy. */
export function Inspector({ engine, readOnly, onClose }: InspectorProps) {
  const cable = engine.getSelectedCable();
  const elements = engine.getSelectedElements();

  return (
    <aside className="panel panel-right" aria-label="Właściwości">
      <header className="panel-header">
        <h2>Właściwości</h2>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Zamknij panel właściwości">
          <X size={16} />
        </button>
      </header>
      <fieldset className="inspector" id="inspector" disabled={readOnly}>
        {cable ? (
          <CableInspector engine={engine} cable={cable} />
        ) : elements.length > 1 ? (
          <GroupInspector engine={engine} elements={elements} />
        ) : elements.length === 1 ? (
          <ElementInspector engine={engine} el={elements[0]} />
        ) : (
          <div className="inspector-empty">
            <MousePointerClick size={24} />
            <p>Zaznacz obiekt na mapie.</p>
          </div>
        )}
      </fieldset>
    </aside>
  );
}
