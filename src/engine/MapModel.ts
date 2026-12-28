import { ASSET_DEFINITIONS, CABLE_TYPES } from '../data/assets';
import { isNamed } from '../lib/elements';
import type { AlignDirection, Cable, CableTypeId, CustomAsset, ElementProps, MapElement } from '../types/map';
import { boundsOf, elementBounds, type Bounds, type Box, type Point } from './geometry';

interface Clipboard {
  elements: MapElement[];
  cables: Cable[];
}

const MAX_HISTORY = 50;
/** Limit przyjmowany przez serwer. */
const MAX_ELEMENTS = 2500;
/** Kolejne edycje tego samego pola w tym czasie tworzą jeden krok „Cofnij”. */
const MERGE_WINDOW_MS = 1200;

const ARCHITECTURAL = new Set(['wall', 'wall_straight', 'glass_wall', 'window_elem', 'door', 'door_double']);

export function isArchitectural(type: string): boolean {
  return ARCHITECTURAL.has(type);
}

export function isITAsset(type: string): boolean {
  return Boolean(ASSET_DEFINITIONS[type]?.isITAsset);
}

function newId(prefix: string): string {
  // crypto.randomUUID wymaga HTTPS, a aplikacja bywa używana w sieci lokalnej po HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `${prefix}_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export function normalizeRotation(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Dane mapy, zaznaczenie i historia zmian — bez zależności od DOM. */
export class MapModel {
  public elements: MapElement[] = [];
  public cables: Cable[] = [];
  public readonly selectedIds = new Set<string>();
  public selectedCableId: string | null = null;

  /** Własne rodzaje obiektów; dodaje się je typem `custom:<id>`. */
  public customAssets: CustomAsset[] = [];

  public gridSize = 20;
  public snapToGrid = true;

  public onSelectionChange: (() => void) | null = null;
  public onElementsChange: (() => void) | null = null;

  // Wspólny dla wszystkich pięter, więc można kopiować między nimi.
  private static clipboard: Clipboard | null = null;

  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private lastMerge: { key: string; time: number } | null = null;

  /** Nadpisywane przez warstwę rysującą. */
  public render() {}
  public triggerPulse(_x: number, _y: number, _color?: string) {}

  // --- WCZYTYWANIE I HISTORIA ---

  /** Wczytuje inny rzut i czyści historię, by „Cofnij” nie przywróciło poprzedniego piętra. */
  public load(elements: MapElement[], cables: Cable[]) {
    this.elements = structuredClone(elements);
    this.cables = structuredClone(cables);
    this.undoStack = [];
    this.redoStack = [];
    this.lastMerge = null;
    this.clearSelection();
  }

  /** Zastępuje zawartość rzutu jako zwykłą, cofalną zmianę. */
  public replaceAll(elements: MapElement[], cables: Cable[]) {
    this.mutate(() => {
      this.elements = structuredClone(elements);
      this.cables = structuredClone(cables);
      this.selectedIds.clear();
      this.selectedCableId = null;
    });
    this.onSelectionChange?.();
  }

  public snapshot(): string {
    return JSON.stringify({ elements: this.elements, cables: this.cables });
  }

  /** Zapisuje w historii stan sprzed zmiany, która już się dokonała. */
  protected commit(before: string) {
    this.undoStack.push(before);
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
    this.redoStack = [];
    this.onElementsChange?.();
    this.render();
  }

  protected mutate(change: () => void, mergeKey?: string) {
    const now = Date.now();
    const merge =
      mergeKey !== undefined &&
      this.lastMerge?.key === mergeKey &&
      now - this.lastMerge.time < MERGE_WINDOW_MS;
    this.lastMerge = mergeKey !== undefined ? { key: mergeKey, time: now } : null;

    if (merge) {
      change();
      this.onElementsChange?.();
      this.render();
      return;
    }
    const before = this.snapshot();
    change();
    this.commit(before);
  }

  private restore(from: string[], to: string[]) {
    const state = from.pop();
    if (!state) return;
    to.push(this.snapshot());
    const { elements, cables } = JSON.parse(state) as Clipboard;
    this.elements = elements;
    this.cables = cables;
    this.lastMerge = null;
    this.clearSelection();
    this.onElementsChange?.();
  }

  public undo() {
    this.restore(this.undoStack, this.redoStack);
  }

  public redo() {
    this.restore(this.redoStack, this.undoStack);
  }

  public get canUndo() {
    return this.undoStack.length > 0;
  }

  public get canRedo() {
    return this.redoStack.length > 0;
  }

  // --- ZAZNACZENIE ---

  private selectOnly(ids: Iterable<string>) {
    this.selectedCableId = null;
    this.selectedIds.clear();
    for (const id of ids) this.selectedIds.add(id);
    this.onSelectionChange?.();
    this.render();
  }

  public clearSelection() {
    this.selectOnly([]);
  }

  public selectElement(id: string | null, toggle = false) {
    if (!id) {
      this.clearSelection();
      return;
    }
    if (!toggle) {
      this.selectOnly([id]);
      return;
    }
    const next = new Set(this.selectedIds);
    if (!next.delete(id)) next.add(id);
    this.selectOnly(next);
  }

  public selectCable(id: string) {
    this.selectedIds.clear();
    this.selectedCableId = id;
    this.onSelectionChange?.();
    this.render();
  }

  public selectAll() {
    this.selectOnly(this.elements.filter((el) => !el.locked).map((el) => el.id));
  }

  public getElement(id: string): MapElement | undefined {
    return this.elements.find((el) => el.id === id);
  }

  public getSelectedElements(): MapElement[] {
    return this.elements.filter((el) => this.selectedIds.has(el.id));
  }

  /** Zaznaczony element, o ile jest dokładnie jeden. */
  public getSingleSelected(): MapElement | null {
    if (this.selectedIds.size !== 1) return null;
    const [id] = this.selectedIds;
    return this.getElement(id) ?? null;
  }

  public getSelectedCable(): Cable | null {
    return this.cables.find((c) => c.id === this.selectedCableId) ?? null;
  }

  private getUnlockedSelection(): MapElement[] {
    return this.getSelectedElements().filter((el) => !el.locked);
  }

  // --- EDYCJA ELEMENTÓW ---

  public snap(value: number): number {
    return this.snapToGrid ? Math.round(value / this.gridSize) * this.gridSize : Math.round(value);
  }

  private nextSerialNumber(type: string): string {
    const prefix = ASSET_DEFINITIONS[type]?.serialPrefix ?? type.slice(0, 3).toUpperCase();
    const used = new Set(this.elements.map((el) => el.props.serialNumber));
    let n = 1;
    let serial: string;
    do serial = `${prefix}-${String(n++).padStart(2, '0')}`;
    while (used.has(serial));
    return serial;
  }

  /** Kolejna wolna nazwa: `ST-01` → `ST-02`. Nazwa bez numeru na końcu zostaje bez zmian. */
  private nextLabel(label: string): string {
    const match = /^(.*?)(\d+)$/.exec(label);
    if (!match) return label;
    const used = new Set(this.elements.map((el) => el.props.label));
    let n = Number(match[2]);
    let next = label;
    while (used.has(next)) next = match[1] + String(++n).padStart(match[2].length, '0');
    return next;
  }

  /** Kopia na tym samym piętrze to nowe urządzenie lub stanowisko, więc dostaje własne oznaczenia. */
  private renewIdentity(el: MapElement) {
    if (isNamed(el.type)) el.props.label = this.nextLabel(el.props.label ?? '');
    if (!isITAsset(el.type)) return;
    delete el.props.ipAddress;
    delete el.props.macAddress;
    delete el.props.switchPort;
    el.props.serialNumber = this.nextSerialNumber(el.type);
  }

  /** Dodaje element wyśrodkowany w podanym punkcie albo z dokładną geometrią. */
  public addElement(type: string, x: number, y: number, geometry?: Box): MapElement | null {
    const custom = this.customAssets.find((asset) => type === `custom:${asset.id}`);
    if (custom) type = custom.isDevice ? 'custom_device' : 'custom_object';
    const def = ASSET_DEFINITIONS[type];
    if (!def) return null;

    const { width, height } = custom ?? def;
    const props: ElementProps = structuredClone(def.defaultProps ?? {});
    if (custom) {
      props.kind = custom.name;
      props.borderColor = custom.color;
      if (custom.icon) props.icon = custom.icon;
      if (!custom.isDevice) props.label = custom.name;
    }
    if (def.isITAsset && !props.serialNumber) props.serialNumber = this.nextSerialNumber(type);

    if (isNamed(type)) props.label = this.nextLabel(props.label ?? '');

    const element: MapElement = {
      id: newId('asset'),
      type,
      x: this.snap(x - width / 2),
      y: this.snap(y - height / 2),
      width,
      height,
      rotation: 0,
      ...geometry,
      locked: false,
      props
    };
    this.mutate(() => this.elements.push(element));
    this.selectOnly([element.id]);
    this.triggerPulse(element.x + element.width / 2, element.y + element.height / 2);
    return element;
  }

  /** Import ewidencji jako jeden krok historii; nowe urządzenia stają w rzędach pod planem. */
  public importDevices(
    added: Array<{ type: string; props: ElementProps }>,
    updated: Array<{ id: string; props: ElementProps }>
  ) {
    if (this.elements.length + added.length > MAX_ELEMENTS) {
      throw new Error(`Na piętrze zmieści się najwyżej ${MAX_ELEMENTS} obiektów.`);
    }
    const bounds = boundsOf(this.elements);
    const cell = { width: 120, height: 100 };
    const perRow = Math.max(6, Math.floor(((bounds?.maxX ?? 0) - (bounds?.minX ?? 0)) / cell.width));
    const left = Math.ceil((bounds?.minX ?? 0) / this.gridSize) * this.gridSize;
    const top = Math.ceil(((bounds?.maxY ?? 0) + 60) / this.gridSize) * this.gridSize;
    const ids: string[] = [];

    this.mutate(() => {
      for (const { id, props } of updated) Object.assign(this.getElement(id)?.props ?? {}, props);
      added.forEach(({ type, props }, i) => {
        const { width, height } = ASSET_DEFINITIONS[type];
        const element: MapElement = {
          id: newId('asset'),
          type,
          x: left + (i % perRow) * cell.width,
          y: top + Math.floor(i / perRow) * cell.height,
          width,
          height,
          rotation: 0,
          locked: false,
          props: { ...props }
        };
        this.elements.push(element);
        ids.push(element.id);
      });
      // Numery automatyczne dopiero teraz, gdy znane są wszystkie numery z pliku.
      for (const id of ids) {
        const el = this.getElement(id)!;
        el.props.serialNumber ||= this.nextSerialNumber(el.type);
      }
    });
    this.selectOnly(ids.length > 0 ? ids : updated.map((u) => u.id));
  }

  /** Cztery ściany wokół prostokąta. */
  public addRoom(x: number, y: number, width: number, height: number) {
    const t = 14;
    const wall = (wx: number, wy: number, w: number, h: number): MapElement => ({
      id: newId('wall'),
      type: 'wall',
      x: wx,
      y: wy,
      width: w,
      height: h,
      rotation: 0,
      locked: false,
      props: {}
    });
    const walls = [
      wall(x - t / 2, y - t / 2, width + t, t),
      wall(x - t / 2, y + height - t / 2, width + t, t),
      wall(x - t / 2, y, t, height),
      wall(x + width - t / 2, y, t, height)
    ];
    this.mutate(() => this.elements.push(...walls));
    this.selectOnly(walls.map((w) => w.id));
  }

  public updateElement(id: string, patch: Partial<Box>, props: ElementProps = {}) {
    const el = this.getElement(id);
    if (!el) return;
    const mergeKey = `${id}:${Object.keys({ ...patch, ...props }).join()}`;
    this.mutate(() => {
      Object.assign(el, patch);
      Object.assign(el.props, props);
    }, mergeKey);
  }

  public removeElements(ids: Iterable<string>) {
    const removed = new Set(ids);
    if (removed.size === 0) return;
    this.mutate(() => {
      this.elements = this.elements.filter((el) => !removed.has(el.id));
      this.cables = this.cables.filter((c) => !removed.has(c.fromId) && !removed.has(c.toId));
    });
    this.selectOnly([...this.selectedIds].filter((id) => !removed.has(id)));
  }

  public removeSelected() {
    if (this.selectedCableId) this.removeCable(this.selectedCableId);
    else this.removeElements(this.getUnlockedSelection().map((el) => el.id));
  }

  public toggleLockSelected() {
    const selected = this.getSelectedElements();
    if (selected.length === 0) return;
    const locked = selected.some((el) => !el.locked);
    this.mutate(() => selected.forEach((el) => (el.locked = locked)));
  }

  public rotateSelected(deg = 45) {
    const items = this.getUnlockedSelection();
    if (items.length === 0) return;
    this.mutate(() => items.forEach((el) => (el.rotation = normalizeRotation(el.rotation + deg))));
  }

  public moveSelected(dx: number, dy: number) {
    const items = this.getUnlockedSelection();
    if (items.length === 0) return;
    this.mutate(() => {
      items.forEach((el) => {
        el.x += dx;
        el.y += dy;
      });
    }, 'move');
  }

  private reorder(id: string, place: (rest: MapElement[], el: MapElement) => MapElement[]) {
    const el = this.getElement(id);
    if (!el) return;
    this.mutate(() => {
      this.elements = place(
        this.elements.filter((item) => item !== el),
        el
      );
    });
  }

  public bringToFront(id: string) {
    this.reorder(id, (rest, el) => [...rest, el]);
  }

  public sendToBack(id: string) {
    this.reorder(id, (rest, el) => [el, ...rest]);
  }

  // --- WYRÓWNYWANIE ---

  public alignSelected(direction: AlignDirection) {
    const items = this.getUnlockedSelection();
    const group = boundsOf(items);
    if (items.length < 2 || !group) return;

    const offset = (b: Bounds): [number, number] => {
      switch (direction) {
        case 'left':
          return [group.minX - b.minX, 0];
        case 'right':
          return [group.maxX - b.maxX, 0];
        case 'center':
          return [(group.minX + group.maxX - b.minX - b.maxX) / 2, 0];
        case 'top':
          return [0, group.minY - b.minY];
        case 'bottom':
          return [0, group.maxY - b.maxY];
        case 'middle':
          return [0, (group.minY + group.maxY - b.minY - b.maxY) / 2];
      }
    };
    this.mutate(() => {
      items.forEach((el) => {
        const [dx, dy] = offset(elementBounds(el));
        el.x = Math.round(el.x + dx);
        el.y = Math.round(el.y + dy);
      });
    });
  }

  /** Rozkłada zaznaczone elementy tak, by odstępy między nimi były równe. */
  public distributeSelected(axis: 'h' | 'v') {
    const [min, max, pos] =
      axis === 'h' ? (['minX', 'maxX', 'x'] as const) : (['minY', 'maxY', 'y'] as const);
    const items = this.getUnlockedSelection()
      .map((el) => ({ el, b: elementBounds(el) }))
      .sort((p, q) => p.b[min] - q.b[min]);
    if (items.length < 3) return;

    const span = items[items.length - 1].b[max] - items[0].b[min];
    const used = items.reduce((sum, { b }) => sum + b[max] - b[min], 0);
    const gap = (span - used) / (items.length - 1);
    this.mutate(() => {
      let cursor = items[0].b[min];
      items.forEach(({ el, b }) => {
        el[pos] = Math.round(el[pos] + cursor - b[min]);
        cursor += b[max] - b[min] + gap;
      });
    });
  }

  // --- KOPIOWANIE ---

  private collectSelection(): Clipboard {
    const elements = this.getSelectedElements();
    const ids = new Set(elements.map((el) => el.id));
    const cables = this.cables.filter((c) => ids.has(c.fromId) && ids.has(c.toId));
    return structuredClone({ elements, cables });
  }

  /** Wstawia kopię obok oryginału albo wyśrodkowaną w podanym punkcie. */
  private insertCopy(source: Clipboard, at?: Point) {
    if (source.elements.length === 0) return;
    const { elements, cables } = structuredClone(source);
    const idMap = new Map(elements.map((el) => [el.id, newId('asset')]));
    // Wklejenie na inne piętro zachowuje dane.
    const renewed = new Set(elements.filter((el) => this.getElement(el.id)));
    const offset = { x: this.gridSize, y: this.gridSize };
    const bounds = boundsOf(elements);
    if (at && bounds) {
      offset.x = this.snap(at.x - (bounds.minX + bounds.maxX) / 2);
      offset.y = this.snap(at.y - (bounds.minY + bounds.maxY) / 2);
    }
    elements.forEach((el) => {
      el.id = idMap.get(el.id)!;
      el.locked = false;
      el.x += offset.x;
      el.y += offset.y;
    });
    cables.forEach((c) => {
      c.id = newId('cable');
      c.fromId = idMap.get(c.fromId)!;
      c.toId = idMap.get(c.toId)!;
    });
    this.mutate(() => {
      elements.forEach((el) => {
        if (renewed.has(el)) this.renewIdentity(el);
        this.elements.push(el);
      });
      this.cables.push(...cables);
    });
    this.selectOnly(elements.map((el) => el.id));
  }

  public copySelected() {
    if (this.selectedIds.size > 0) MapModel.clipboard = this.collectSelection();
  }

  public pasteClipboard(at?: Point) {
    if (MapModel.clipboard) this.insertCopy(MapModel.clipboard, at);
  }

  public duplicateSelected() {
    this.insertCopy(this.collectSelection());
  }

  /** Ustawia obok zaznaczonego obiektu `count` kopii w równym rzędzie, z kolejnymi numerami. */
  public repeatSelected(count: number, gap: number, axis: 'x' | 'y') {
    const source = this.getSingleSelected();
    if (!source || count < 1) return;
    if (this.elements.length + count > MAX_ELEMENTS) {
      throw new Error(`Na piętrze zmieści się najwyżej ${MAX_ELEMENTS} obiektów.`);
    }
    const b = elementBounds(source);
    const step = Math.round((axis === 'x' ? b.maxX - b.minX : b.maxY - b.minY) + gap);
    const ids = [source.id];
    this.mutate(() => {
      for (let i = 1; i <= count; i++) {
        const copy: MapElement = { ...structuredClone(source), id: newId('asset'), locked: false };
        copy[axis] += step * i;
        this.renewIdentity(copy);
        this.elements.push(copy);
        ids.push(copy.id);
      }
    });
    this.selectOnly(ids);
  }

  // --- KABLE ---

  public addCable(fromId: string, toId: string, type: CableTypeId = 'lan') {
    if (fromId === toId) return;
    const exists = this.cables.some(
      (c) => (c.fromId === fromId && c.toId === toId) || (c.fromId === toId && c.toId === fromId)
    );
    if (exists) return;
    const cable: Cable = {
      id: newId('cable'),
      fromId,
      toId,
      type,
      color: CABLE_TYPES[type].color,
      label: ''
    };
    this.mutate(() => this.cables.push(cable));
    this.selectCable(cable.id);
  }

  public updateCable(id: string, patch: { type?: CableTypeId; label?: string }) {
    const cable = this.cables.find((c) => c.id === id);
    if (!cable) return;
    this.mutate(
      () => {
        Object.assign(cable, patch);
        cable.color = CABLE_TYPES[cable.type].color;
      },
      `${id}:${Object.keys(patch).join()}`
    );
  }

  public removeCable(id: string) {
    this.mutate(() => {
      this.cables = this.cables.filter((c) => c.id !== id);
    });
    if (this.selectedCableId === id) this.clearSelection();
  }
}
