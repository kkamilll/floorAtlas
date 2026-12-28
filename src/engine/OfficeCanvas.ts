import { ASSET_DEFINITIONS } from '../data/assets';
import type { Cable, ContextMenuPayload, MapData, MapElement, MapToolId } from '../types/map';
import { isArchitectural, isITAsset, normalizeRotation } from './MapModel';
import { MapRenderer, type SmartGuide } from './MapRenderer';
import {
  boundsOf,
  cablePath,
  distanceToSegment,
  elementBounds,
  toElementLocal,
  type Box,
  type Point
} from './geometry';

/** O tyle pikseli trzeba przesunąć wskaźnik, żeby kliknięcie stało się przeciąganiem. */
const DRAG_THRESHOLD = 4;

/** Interaktywna mapa: obsługa myszy, dotyku, klawiatury i narzędzi. */
export class OfficeCanvas extends MapRenderer {
  /** Tryb podglądu: zaznaczanie i przesuwanie widoku, bez edycji. */
  public readOnly = false;
  /** Chwilowa blokada edycji, np. do czasu wczytania danych. */
  public isLocked = false;

  public onHoverChange: ((el: MapElement | null, cable: Cable | null, screenPos: Point) => void) | null =
    null;
  public onToolChange: ((tool: MapToolId) => void) | null = null;
  public onContextMenu: ((payload: ContextMenuPayload) => void) | null = null;
  /** Podkład został przesunięty myszą. */
  public onUnderlayMove: (() => void) | null = null;
  /** Na mapę upuszczono plik z dysku. */
  public onFileDrop: ((file: File) => void) | null = null;
  public onDoubleClickElement: ((el: MapElement) => void) | null = null;

  private isPanning = false;
  private underlayDrag: { startX: number; startY: number; x: number; y: number } | null = null;
  /** Trwające naciśnięcie przy zaznaczaniu odcinka; `second` oznacza drugi punkt. */
  private measurePress: { x: number; y: number; second: boolean } | null = null;
  private startPanX = 0;
  private startPanY = 0;
  private isSpacePressed = false;
  private isMouseInside = false;
  private mouseScreen: Point = { x: 0, y: 0 };
  private rightClickStart: { x: number; y: number; worldX: number; worldY: number } | null = null;
  private isMinimapDragging = false;

  private isDragging = false;
  private dragStartScreen: Point = { x: 0, y: 0 };
  private dragStartX = 0;
  private dragStartY = 0;
  private draggedElementPositions = new Map<string, Point>();
  private rotateCenter: Point = { x: 0, y: 0 };
  private rotateStartAngle = 0;
  private initialRotation = 0;
  private resizeHandle: string | null = null;
  private resizeInitialRect: (Box & { startX: number; startY: number }) | null = null;
  private preActionState: string | null = null;
  private hasActionMoved = false;

  private lastPinchDist: number | null = null;
  private lastPinchMid: Point | null = null;
  private longPressTimer: number | null = null;
  private touchStartPos: Point | null = null;
  private lastTouchTime = -Infinity;

  private readonly abortController = new AbortController();
  private readonly resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, container: HTMLElement) {
    super(canvas, container);
    this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
    this.resizeObserver.observe(container);
    this.attachEventListeners();
    this.preloadIcons();
    this.resizeCanvas();
  }

  public destroy() {
    this.abortController.abort();
    this.resizeObserver.disconnect();
    this.clearLongPress();
    if (this.animFrameId !== null) cancelAnimationFrame(this.animFrameId);
  }

  /** Trwa przeciąganie, obracanie, rysowanie itp. */
  public get isBusy(): boolean {
    return (
      this.isDragging ||
      this.isPanning ||
      this.isResizing ||
      this.isRotating ||
      this.isBoxSelecting ||
      this.isDrawingWall ||
      this.isDrawingRoom ||
      this.underlayDrag !== null ||
      this.measurePress !== null
    );
  }

  /** Wczytanie innego planu przerywa gest, by nie trafił do historii nowego piętra. */
  public override load(elements: MapElement[], cables: Cable[]) {
    this.resetGesture();
    super.load(elements, cables);
  }

  private resetGesture() {
    this.isPanning = false;
    this.isDragging = false;
    this.isRotating = false;
    this.isResizing = false;
    this.isBoxSelecting = false;
    this.isDrawingWall = false;
    this.isDrawingRoom = false;
    this.underlayDrag = null;
    this.measurePress = null;
    this.activeGuides = [];
    this.preActionState = null;
    this.hasActionMoved = false;
  }

  /** Porzuca trwające przeciąganie, obracanie, zmianę rozmiaru lub rysowanie i przywraca stan sprzed gestu. */
  public cancelGesture() {
    const before = this.hasActionMoved ? this.preActionState : null;
    if (this.underlayDrag && this.underlay) {
      this.underlay = { ...this.underlay, x: this.underlayDrag.x, y: this.underlayDrag.y };
    }
    // Przerwany pierwszy punkt znika, a po przerwanym drugim można go wskazać jeszcze raz.
    if (this.measurePress && !this.measurePress.second) this.measure = null;
    this.resetGesture();
    if (before) {
      this.elements = (JSON.parse(before) as MapData).elements;
      this.onSelectionChange?.();
      this.onElementsChange?.();
    }
    this.updateCursor();
    this.render();
  }

  /** Wkleja przy kursorze, a gdy jest on poza mapą — obok oryginału. */
  public pasteAtCursor() {
    this.pasteClipboard(
      this.isMouseInside ? this.screenToWorld(this.mouseScreen.x, this.mouseScreen.y) : undefined
    );
  }

  public setTool(tool: MapToolId) {
    this.currentTool = tool;
    this.cableStartElementId = null;
    this.isDrawingWall = false;
    this.wallDrawStart = null;
    this.wallDrawCurrent = null;
    this.isDrawingRoom = false;
    this.roomDrawStart = null;
    this.roomDrawCurrent = null;
    this.measure = null;
    this.updateCursor();
    this.onToolChange?.(tool);
    this.render();
  }

  /** Włącza narzędzie kabla z już wybranym pierwszym urządzeniem. */
  public startCableFrom(id: string) {
    this.setTool('cable');
    this.cableStartElementId = id;
    this.render();
  }

  public getCableAt(worldX: number, worldY: number): Cable | null {
    if (!this.showCables) return null;
    const threshold = Math.max(6, 8 / this.scale);
    const byId = new Map(this.elements.map((el) => [el.id, el]));
    const point = { x: worldX, y: worldY };

    return (
      this.cables.findLast((cable) => {
        const from = byId.get(cable.fromId);
        const to = byId.get(cable.toId);
        if (!from || !to) return false;
        const path = cablePath(from, to, this.cableRouting);
        return path.slice(1).some((p, i) => distanceToSegment(point, path[i], p) <= threshold);
      }) ?? null
    );
  }

  private getLayerPriority(el: MapElement): number {
    if (el.type === 'zone') return 0;
    if (el.type === 'production_line') return 0.5;
    if (isArchitectural(el.type)) return 1;
    if (!isITAsset(el.type)) return 2;
    return 3;
  }

  public getElementAt(worldX: number, worldY: number, ignoreZones = false): MapElement | null {
    const candidates = this.elements
      .map((el, idx) => ({ el, idx, prio: this.getLayerPriority(el) }))
      .filter((item) => !ignoreZones || item.el.type !== 'zone')
      .sort((a, b) => b.prio - a.prio || b.idx - a.idx);

    for (const item of candidates) {
      if (this.isPointInsideElement(worldX, worldY, item.el)) return item.el;
    }
    return null;
  }

  private isPointInsideElement(px: number, py: number, el: MapElement): boolean {
    const local = toElementLocal({ x: px, y: py }, el);
    const pad = isArchitectural(el.type) ? Math.max(4, 6 / this.scale) : 0;
    return (
      local.x >= -el.width / 2 - pad &&
      local.x <= el.width / 2 + pad &&
      local.y >= -el.height / 2 - pad &&
      local.y <= el.height / 2 + pad
    );
  }

  private isCoarsePointer(): boolean {
    return window.matchMedia('(pointer: coarse)').matches;
  }

  private getRotateHandleAt(worldX: number, worldY: number, el: MapElement): boolean {
    if (!el || el.locked || this.selectedIds.size !== 1) return false;
    const local = toElementLocal({ x: worldX, y: worldY }, el);
    const handleY = -el.height / 2 - 26 / this.scale;
    const radius = (this.isCoarsePointer() ? 18 : 11) / this.scale;
    return Math.hypot(local.x, local.y - handleY) <= radius;
  }

  private getResizeHandleAt(worldX: number, worldY: number, el: MapElement): string | null {
    const def = ASSET_DEFINITIONS[el.type];
    if (!def?.resizable || el.locked || this.selectedIds.size !== 1) return null;
    const local = toElementLocal({ x: worldX, y: worldY }, el);
    const hitRadius = (this.isCoarsePointer() ? 16 : 9) / this.scale;
    for (const h of this.getResizeHandlesForElement(el)) {
      if (Math.hypot(local.x - h.lx, local.y - h.ly) <= hitRadius) return h.id;
    }
    return null;
  }

  private computeSmartGuides(
    movingIds: Set<string>,
    rawPositions: Map<string, Point>
  ): { dx: number; dy: number } {
    this.activeGuides = [];
    if (!this.snapToGrid || movingIds.size === 0) return { dx: 0, dy: 0 };

    const moved = this.elements
      .filter((el) => rawPositions.has(el.id))
      .map((el) => ({ ...el, ...rawPositions.get(el.id)! }));
    const group = boundsOf(moved);
    if (!group) return { dx: 0, dy: 0 };
    const { minX, minY, maxX, maxY } = group;
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const threshold = 6 / this.scale;
    let bestSnapX: number | null = null;
    let bestDistX = threshold;
    let bestSnapY: number | null = null;
    let bestDistY = threshold;
    let guideX: SmartGuide | null = null;
    let guideY: SmartGuide | null = null;

    const others = this.elements.filter((e) => !movingIds.has(e.id) && e.type !== 'zone');
    for (const o of others) {
      const { minX: oLeft, minY: oTop, maxX: oRight, maxY: oBottom } = elementBounds(o);
      const oMidX = (oLeft + oRight) / 2;
      const oMidY = (oTop + oBottom) / 2;

      for (const [a, b] of [
        [minX, oLeft],
        [minX, oRight],
        [maxX, oLeft],
        [maxX, oRight],
        [midX, oMidX]
      ]) {
        const d = Math.abs(b - a);
        if (d < bestDistX) {
          bestDistX = d;
          bestSnapX = b - a;
          guideX = { type: 'v', pos: b, from: Math.min(minY, oTop) - 20, to: Math.max(maxY, oBottom) + 20 };
        }
      }
      for (const [a, b] of [
        [minY, oTop],
        [minY, oBottom],
        [maxY, oTop],
        [maxY, oBottom],
        [midY, oMidY]
      ]) {
        const d = Math.abs(b - a);
        if (d < bestDistY) {
          bestDistY = d;
          bestSnapY = b - a;
          guideY = { type: 'h', pos: b, from: Math.min(minX, oLeft) - 20, to: Math.max(maxX, oRight) + 20 };
        }
      }
    }

    if (guideX) this.activeGuides.push(guideX);
    if (guideY) this.activeGuides.push(guideY);
    return { dx: bestSnapX ?? 0, dy: bestSnapY ?? 0 };
  }

  private isPointInMinimap(screenX: number, screenY: number): boolean {
    if (!this.showMinimap || !this.minimapRect) return false;
    const rect = this.canvas.getBoundingClientRect();
    const lx = screenX - rect.left;
    const ly = screenY - rect.top;
    const m = this.minimapRect;
    return lx >= m.x && lx <= m.x + m.w && ly >= m.y && ly <= m.y + m.h;
  }

  private panToMinimapPoint(screenX: number, screenY: number) {
    if (!this.minimapRect || !this.minimapBounds) return;
    const rect = this.canvas.getBoundingClientRect();
    const lx = screenX - rect.left;
    const ly = screenY - rect.top;
    const m = this.minimapRect;
    const b = this.minimapBounds;

    const worldX = b.minX + ((lx - m.x) / m.w) * (b.maxX - b.minX);
    const worldY = b.minY + ((ly - m.y) / m.h) * (b.maxY - b.minY);
    this.panX = rect.width / 2 - worldX * this.scale;
    this.panY = rect.height / 2 - worldY * this.scale;
    this.notifyViewChange();
    this.render();
  }

  private attachEventListeners() {
    const { signal } = this.abortController;
    this.canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.isEmulatedMouse()) this.handleMouseDown(e);
      },
      { signal }
    );
    window.addEventListener(
      'mousemove',
      (e) => {
        if (!this.isEmulatedMouse()) this.handleMouseMove(e);
      },
      { signal }
    );
    window.addEventListener(
      'mouseup',
      (e) => {
        if (!this.isEmulatedMouse()) this.handleMouseUp(e);
      },
      { signal }
    );
    this.canvas.addEventListener(
      'mouseleave',
      () => {
        this.isMouseInside = false;
        if (this.hoveredId || this.hoveredCableId) {
          this.hoveredId = null;
          this.hoveredCableId = null;
          this.onHoverChange?.(null, null, this.mouseScreen);
          this.render();
        }
      },
      { signal }
    );
    this.canvas.addEventListener('dblclick', (e) => this.handleDoubleClick(e), { signal });
    this.canvas.addEventListener('wheel', (e) => this.handleWheel(e), { passive: false, signal });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });

    this.canvas.addEventListener('touchstart', (e) => this.handleTouchStart(e), { passive: false, signal });
    window.addEventListener('touchmove', (e) => this.handleTouchMove(e), { passive: false, signal });
    window.addEventListener('touchend', (e) => this.handleTouchEnd(e), { signal });
    window.addEventListener('touchcancel', (e) => this.handleTouchEnd(e), { signal });

    this.canvas.addEventListener('dragover', (e) => e.preventDefault(), { signal });
    this.canvas.addEventListener('drop', (e) => this.handleDrop(e), { signal });

    window.addEventListener('keydown', (e) => this.handleKeyDown(e), { signal });
    window.addEventListener('keyup', (e) => this.handleKeyUp(e), { signal });
    window.addEventListener(
      'blur',
      () => {
        this.isSpacePressed = false;
      },
      { signal }
    );
  }

  /** Po dotknięciu przeglądarka wysyła też sztuczne zdarzenia myszy — trzeba je pominąć. */
  private isEmulatedMouse(): boolean {
    return performance.now() - this.lastTouchTime < 800;
  }

  private handleDoubleClick(e: MouseEvent) {
    const { x: worldX, y: worldY } = this.screenToWorld(e.clientX, e.clientY);
    if (this.currentTool !== 'select' && this.currentTool !== 'pan') return;
    const el = this.getElementAt(worldX, worldY);
    if (el) this.onDoubleClickElement?.(el);
    else this.fitToContent(true);
  }

  private handleMouseDown(e: { button: number; clientX: number; clientY: number; shiftKey: boolean }) {
    this.cancelCameraAnim();
    const { x: worldX, y: worldY } = this.screenToWorld(e.clientX, e.clientY);
    this.mouseWorld = { x: worldX, y: worldY };
    this.mouseScreen = { x: e.clientX, y: e.clientY };

    if (e.button === 0 && this.isPointInMinimap(e.clientX, e.clientY)) {
      this.isMinimapDragging = true;
      this.panToMinimapPoint(e.clientX, e.clientY);
      return;
    }

    if (e.button === 2) {
      this.rightClickStart = { x: e.clientX, y: e.clientY, worldX, worldY };
      this.isPanning = true;
      this.startPanX = e.clientX - this.panX;
      this.startPanY = e.clientY - this.panY;
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    if (e.button === 1 || (e.button === 0 && (this.isSpacePressed || this.currentTool === 'pan'))) {
      this.isPanning = true;
      this.startPanX = e.clientX - this.panX;
      this.startPanY = e.clientY - this.panY;
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    if (e.button !== 0) return;

    if (this.readOnly || this.isLocked) {
      const hit = this.getElementAt(worldX, worldY, true) || this.getElementAt(worldX, worldY, false);
      this.selectElement(hit?.id ?? null);
      this.isPanning = true;
      this.startPanX = e.clientX - this.panX;
      this.startPanY = e.clientY - this.panY;
      return;
    }

    if (this.currentTool === 'underlay-move') {
      if (this.underlay) {
        this.underlayDrag = { startX: worldX, startY: worldY, x: this.underlay.x, y: this.underlay.y };
      }
      return;
    }

    if (this.currentTool === 'underlay-scale') {
      const point = { x: worldX, y: worldY };
      const second = this.measure !== null && !this.measure.done;
      this.measurePress = { x: e.clientX, y: e.clientY, second };
      this.measure = { from: second ? this.measure!.from : point, to: point, done: false };
      this.render();
      return;
    }

    if (this.currentTool === 'wall') {
      this.isDrawingWall = true;
      const sx = this.snap(worldX);
      const sy = this.snap(worldY);
      this.wallDrawStart = { x: sx, y: sy };
      this.wallDrawCurrent = { x: sx, y: sy };
      this.render();
      return;
    }

    if (this.currentTool === 'room') {
      this.isDrawingRoom = true;
      const sx = this.snap(worldX);
      const sy = this.snap(worldY);
      this.roomDrawStart = { x: sx, y: sy };
      this.roomDrawCurrent = { x: sx, y: sy };
      this.render();
      return;
    }

    if (this.currentTool === 'cable') {
      const target = this.getElementAt(worldX, worldY, true);
      if (target && !isArchitectural(target.type)) {
        if (!this.cableStartElementId) {
          this.cableStartElementId = target.id;
          this.selectElement(target.id);
        } else if (this.cableStartElementId !== target.id) {
          this.addCable(this.cableStartElementId, target.id, this.cableType);
          this.cableStartElementId = null;
        }
      } else {
        this.cableStartElementId = null;
      }
      this.render();
      return;
    }

    const singleSelected = this.getSingleSelected();
    if (singleSelected && this.getRotateHandleAt(worldX, worldY, singleSelected)) {
      this.isRotating = true;
      this.rotateCenter = {
        x: singleSelected.x + singleSelected.width / 2,
        y: singleSelected.y + singleSelected.height / 2
      };
      this.rotateStartAngle = Math.atan2(worldY - this.rotateCenter.y, worldX - this.rotateCenter.x);
      this.initialRotation = singleSelected.rotation || 0;
      this.hasActionMoved = false;
      this.preActionState = this.snapshot();
      return;
    }

    if (singleSelected) {
      const handle = this.getResizeHandleAt(worldX, worldY, singleSelected);
      if (handle) {
        this.isResizing = true;
        this.resizeHandle = handle;
        this.resizeInitialRect = {
          x: singleSelected.x,
          y: singleSelected.y,
          width: singleSelected.width,
          height: singleSelected.height,
          rotation: singleSelected.rotation || 0,
          startX: worldX,
          startY: worldY
        };
        this.hasActionMoved = false;
        this.preActionState = this.snapshot();
        return;
      }
    }

    let clickedElement = this.getElementAt(worldX, worldY, true);
    if (!clickedElement) {
      const clickedCable = this.getCableAt(worldX, worldY);
      if (clickedCable) {
        this.selectCable(clickedCable.id);
        return;
      }
      clickedElement = this.getElementAt(worldX, worldY, false);
    }

    if (clickedElement) {
      if (e.shiftKey) this.selectElement(clickedElement.id, true);
      else if (!this.selectedIds.has(clickedElement.id)) this.selectElement(clickedElement.id, false);

      if (!clickedElement.locked) {
        this.isDragging = true;
        this.dragStartScreen = { x: e.clientX, y: e.clientY };
        this.dragStartX = worldX;
        this.dragStartY = worldY;
        this.draggedElementPositions.clear();
        this.hasActionMoved = false;
        this.preActionState = this.snapshot();

        this.selectedIds.forEach((id) => {
          const el = this.getElement(id);
          if (el && !el.locked) this.draggedElementPositions.set(id, { x: el.x, y: el.y });
        });
      }
    } else {
      if (!e.shiftKey) this.clearSelection();
      this.isBoxSelecting = true;
      this.boxSelectStart = { x: worldX, y: worldY };
      this.boxSelectCurrent = { x: worldX, y: worldY };
    }

    this.render();
  }

  private handleMouseMove(e: { clientX: number; clientY: number; shiftKey: boolean; altKey: boolean }) {
    this.mouseScreen = { x: e.clientX, y: e.clientY };
    const rect = this.canvas.getBoundingClientRect();
    this.isMouseInside =
      e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;

    if (this.isMinimapDragging) {
      this.panToMinimapPoint(e.clientX, e.clientY);
      return;
    }

    if (this.isPanning) {
      this.panX = e.clientX - this.startPanX;
      this.panY = e.clientY - this.startPanY;
      this.notifyViewChange();
      this.render();
      return;
    }

    const { x: worldX, y: worldY } = this.screenToWorld(e.clientX, e.clientY);
    this.mouseWorld = { x: worldX, y: worldY };
    this.notifyViewChange();

    if (this.underlayDrag && this.underlay) {
      const limit = (n: number) => Math.min(50000, Math.max(-50000, n));
      this.underlay = {
        ...this.underlay,
        x: limit(this.underlayDrag.x + worldX - this.underlayDrag.startX),
        y: limit(this.underlayDrag.y + worldY - this.underlayDrag.startY)
      };
      this.scheduleRender();
      return;
    }

    if (this.measure && !this.measure.done) {
      this.measure = { ...this.measure, to: { x: worldX, y: worldY } };
      this.scheduleRender();
      return;
    }

    if (this.isDrawingWall && this.wallDrawStart) {
      let ex = this.snap(worldX);
      let ey = this.snap(worldY);
      const dx = ex - this.wallDrawStart.x;
      const dy = ey - this.wallDrawStart.y;
      if (!e.altKey) {
        const angle = Math.atan2(dy, dx);
        const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(dx, dy);
        ex = this.snap(this.wallDrawStart.x + Math.cos(snappedAngle) * len);
        ey = this.snap(this.wallDrawStart.y + Math.sin(snappedAngle) * len);
      }
      this.wallDrawCurrent = { x: ex, y: ey };
      this.scheduleRender();
      return;
    }

    if (this.isDrawingRoom && this.roomDrawStart) {
      this.roomDrawCurrent = { x: this.snap(worldX), y: this.snap(worldY) };
      this.scheduleRender();
      return;
    }

    if (this.isRotating) {
      const currentAngle = Math.atan2(worldY - this.rotateCenter.y, worldX - this.rotateCenter.x);
      const angleDiff = (currentAngle - this.rotateStartAngle) * (180 / Math.PI);
      let newRotation = (this.initialRotation + angleDiff) % 360;
      if (newRotation < 0) newRotation += 360;
      newRotation =
        this.snapToGrid && !e.altKey ? Math.round(newRotation / 15) * 15 : Math.round(newRotation);

      const singleSelected = this.getSingleSelected();
      if (singleSelected && singleSelected.rotation !== newRotation) {
        singleSelected.rotation = newRotation;
        this.hasActionMoved = true;
        this.onSelectionChange?.();
      }
      this.render();
      return;
    }

    if (this.isResizing) {
      const singleSelected = this.getSingleSelected();
      if (singleSelected && this.resizeInitialRect && this.resizeHandle) {
        const init = this.resizeInitialRect;
        const rad = (init.rotation || 0) * (Math.PI / 180);
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const worldDx = worldX - init.startX;
        const worldDy = worldY - init.startY;
        const localDx = worldDx * cos + worldDy * sin;
        const localDy = -worldDx * sin + worldDy * cos;

        let newW = init.width;
        let newH = init.height;
        let shiftLocalX = 0;
        let shiftLocalY = 0;
        const minW = isArchitectural(singleSelected.type) ? 10 : 20;
        const minH = isArchitectural(singleSelected.type) ? 10 : 20;

        if (this.resizeHandle.includes('e')) {
          const targetW = Math.max(minW, this.snap(init.width + localDx));
          shiftLocalX += (targetW - init.width) / 2;
          newW = targetW;
        }
        if (this.resizeHandle.includes('w')) {
          const targetW = Math.max(minW, this.snap(init.width - localDx));
          shiftLocalX -= (targetW - init.width) / 2;
          newW = targetW;
        }
        if (this.resizeHandle.includes('s')) {
          const targetH = Math.max(minH, this.snap(init.height + localDy));
          shiftLocalY += (targetH - init.height) / 2;
          newH = targetH;
        }
        if (this.resizeHandle.includes('n')) {
          const targetH = Math.max(minH, this.snap(init.height - localDy));
          shiftLocalY -= (targetH - init.height) / 2;
          newH = targetH;
        }

        const initCx = init.x + init.width / 2;
        const initCy = init.y + init.height / 2;
        const newCx = initCx + (shiftLocalX * cos - shiftLocalY * sin);
        const newCy = initCy + (shiftLocalX * sin + shiftLocalY * cos);
        const finalX = Math.round(newCx - newW / 2);
        const finalY = Math.round(newCy - newH / 2);

        if (
          singleSelected.width !== newW ||
          singleSelected.height !== newH ||
          singleSelected.x !== finalX ||
          singleSelected.y !== finalY
        ) {
          singleSelected.x = finalX;
          singleSelected.y = finalY;
          singleSelected.width = newW;
          singleSelected.height = newH;
          this.hasActionMoved = true;
        }
        this.render();
      }
      return;
    }

    if (this.isDragging) {
      if (!this.hasActionMoved) {
        const distance = Math.hypot(e.clientX - this.dragStartScreen.x, e.clientY - this.dragStartScreen.y);
        if (distance < DRAG_THRESHOLD) return;
        this.hasActionMoved = true;
      }

      const offset = this.snapDragOffset(worldX - this.dragStartX, worldY - this.dragStartY);
      const rawPositions = new Map<string, Point>();
      this.draggedElementPositions.forEach((initial, id) => {
        rawPositions.set(id, { x: initial.x + offset.x, y: initial.y + offset.y });
      });

      const guide = this.computeSmartGuides(new Set(this.draggedElementPositions.keys()), rawPositions);
      this.draggedElementPositions.forEach((initial, id) => {
        const el = this.getElement(id);
        if (el) {
          el.x = initial.x + Math.round(offset.x + guide.dx);
          el.y = initial.y + Math.round(offset.y + guide.dy);
        }
      });

      this.render();
      return;
    }

    if (this.isBoxSelecting) {
      this.boxSelectCurrent = { x: worldX, y: worldY };
      const minX = Math.min(this.boxSelectStart.x, this.boxSelectCurrent.x);
      const maxX = Math.max(this.boxSelectStart.x, this.boxSelectCurrent.x);
      const minY = Math.min(this.boxSelectStart.y, this.boxSelectCurrent.y);
      const maxY = Math.max(this.boxSelectStart.y, this.boxSelectCurrent.y);

      if (!e.shiftKey) this.selectedIds.clear();
      this.elements.forEach((el) => {
        if (el.type === 'zone') return;
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        if (cx >= minX && cx <= maxX && cy >= minY && cy <= maxY) this.selectedIds.add(el.id);
      });
      this.onSelectionChange?.();
      this.render();
      return;
    }

    if (this.currentTool === 'cable' && this.cableStartElementId) this.render();

    if (!this.isMouseInside) return;
    const hoveredEl = this.getElementAt(worldX, worldY, true) || this.getElementAt(worldX, worldY, false);
    const hoveredId = hoveredEl ? hoveredEl.id : null;
    const hoveredCable = !hoveredEl || hoveredEl.type === 'zone' ? this.getCableAt(worldX, worldY) : null;
    const hoveredCableId = hoveredCable ? hoveredCable.id : null;

    if (this.hoveredId !== hoveredId || this.hoveredCableId !== hoveredCableId) {
      this.hoveredId = hoveredId;
      this.hoveredCableId = hoveredCableId;
      this.onHoverChange?.(hoveredEl, hoveredCable, this.mouseScreen);
      this.render();
    } else if (hoveredEl || hoveredCable) {
      this.onHoverChange?.(hoveredEl, hoveredCable, this.mouseScreen);
    }

    this.updateCursor(worldX, worldY, hoveredEl, hoveredCable);
  }

  /**
   * Przyciąga przesunięcie do siatki. Pojedynczy obiekt trafia rogiem w kratkę, a grupa i ściany
   * (rysowane osią na siatce) przesuwają się o całe kratki, żeby zachować wzajemne położenie.
   */
  private snapDragOffset(dx: number, dy: number): Point {
    const [first, ...rest] = this.draggedElementPositions;
    if (!first || rest.length > 0 || isArchitectural(this.getElement(first[0])?.type ?? '')) {
      return { x: this.snap(dx), y: this.snap(dy) };
    }
    const [, start] = first;
    return { x: this.snap(start.x + dx) - start.x, y: this.snap(start.y + dy) - start.y };
  }

  private updateCursor(
    worldX = this.mouseWorld.x,
    worldY = this.mouseWorld.y,
    hoveredEl: MapElement | null = null,
    hoveredCable: Cable | null = null
  ) {
    if (this.isPanning) {
      this.canvas.style.cursor = 'grabbing';
      return;
    }
    if (this.isSpacePressed || this.currentTool === 'pan') {
      this.canvas.style.cursor = 'grab';
      return;
    }
    if (['wall', 'room', 'cable', 'underlay-scale'].includes(this.currentTool)) {
      this.canvas.style.cursor = 'crosshair';
      return;
    }
    if (this.currentTool === 'underlay-move') {
      this.canvas.style.cursor = 'move';
      return;
    }
    const singleSelected = this.getSingleSelected();
    if (singleSelected && this.getRotateHandleAt(worldX, worldY, singleSelected)) {
      this.canvas.style.cursor = 'grab';
      return;
    }
    if (singleSelected) {
      const handle = this.getResizeHandleAt(worldX, worldY, singleSelected);
      if (handle) {
        const cursorMap: Record<string, string> = {
          nw: 'nwse-resize',
          se: 'nwse-resize',
          ne: 'nesw-resize',
          sw: 'nesw-resize',
          n: 'ns-resize',
          s: 'ns-resize',
          e: 'ew-resize',
          w: 'ew-resize'
        };
        this.canvas.style.cursor = cursorMap[handle] || 'nwse-resize';
        return;
      }
    }
    this.canvas.style.cursor = hoveredEl || hoveredCable ? 'pointer' : 'default';
  }

  private handleMouseUp(e: { button?: number; clientX?: number; clientY?: number }) {
    if (this.isMinimapDragging) {
      this.isMinimapDragging = false;
      return;
    }

    if (this.isPanning) {
      this.isPanning = false;
      if (this.rightClickStart && e.button === 2 && e.clientX !== undefined && e.clientY !== undefined) {
        const dist = Math.hypot(e.clientX - this.rightClickStart.x, e.clientY - this.rightClickStart.y);
        if (dist < 5) {
          const { worldX, worldY } = this.rightClickStart;
          this.openContextMenu(e.clientX, e.clientY, worldX, worldY);
        }
      }
      this.rightClickStart = null;
      this.updateCursor();
    }

    if (this.underlayDrag) {
      const { x, y } = this.underlayDrag;
      this.underlayDrag = null;
      if (this.underlay && (this.underlay.x !== x || this.underlay.y !== y)) this.onUnderlayMove?.();
      this.render();
    }

    if (this.measurePress && this.measure) {
      const { from, to } = this.measure;
      const length = Math.hypot(to.x - from.x, to.y - from.y) * this.scale;
      const dragged = length >= DRAG_THRESHOLD * 2;
      // Odcinek można przeciągnąć albo wskazać dwoma kliknięciami.
      if (dragged) this.measure = { from, to, done: true };
      this.measurePress = null;
      this.onToolChange?.(this.currentTool);
      this.render();
    }

    if (this.isDrawingWall && this.wallDrawStart && this.wallDrawCurrent) {
      const dx = this.wallDrawCurrent.x - this.wallDrawStart.x;
      const dy = this.wallDrawCurrent.y - this.wallDrawStart.y;
      const length = Math.round(Math.hypot(dx, dy));
      if (length >= 20) {
        const midX = (this.wallDrawStart.x + this.wallDrawCurrent.x) / 2;
        const midY = (this.wallDrawStart.y + this.wallDrawCurrent.y) / 2;
        const thickness = 14;
        this.addElement('wall', midX, midY, {
          x: Math.round(midX - length / 2),
          y: Math.round(midY - thickness / 2),
          width: length,
          height: thickness,
          rotation: normalizeRotation(Math.round((Math.atan2(dy, dx) * 180) / Math.PI))
        });
      }
      this.isDrawingWall = false;
      this.wallDrawStart = null;
      this.wallDrawCurrent = null;
      this.render();
    }

    if (this.isDrawingRoom && this.roomDrawStart && this.roomDrawCurrent) {
      const x1 = Math.min(this.roomDrawStart.x, this.roomDrawCurrent.x);
      const y1 = Math.min(this.roomDrawStart.y, this.roomDrawCurrent.y);
      const w = Math.abs(this.roomDrawCurrent.x - this.roomDrawStart.x);
      const h = Math.abs(this.roomDrawCurrent.y - this.roomDrawStart.y);
      if (w >= 40 && h >= 40) this.addRoom(x1, y1, w, h);
      this.isDrawingRoom = false;
      this.roomDrawStart = null;
      this.roomDrawCurrent = null;
      this.render();
    }

    if (this.isDragging || this.isRotating || this.isResizing) {
      this.isDragging = false;
      this.isRotating = false;
      this.isResizing = false;
      this.activeGuides = [];
      if (this.hasActionMoved && this.preActionState && this.preActionState !== this.snapshot()) {
        this.commit(this.preActionState);
      }
      this.preActionState = null;
      this.hasActionMoved = false;
      this.render();
    }

    if (this.isBoxSelecting) {
      this.isBoxSelecting = false;
      this.render();
    }
  }

  private openContextMenu(clientX: number, clientY: number, worldX: number, worldY: number) {
    let element = this.getElementAt(worldX, worldY, true);
    const cable = element ? null : this.getCableAt(worldX, worldY);
    if (!element && !cable) element = this.getElementAt(worldX, worldY);
    if (element && !this.selectedIds.has(element.id)) this.selectElement(element.id);
    else if (cable) this.selectCable(cable.id);
    this.onContextMenu?.({ clientX, clientY, element, cable });
  }

  private clearLongPress() {
    if (this.longPressTimer !== null) {
      window.clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private handleTouchStart(e: TouchEvent) {
    this.lastTouchTime = performance.now();
    this.clearLongPress();
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      this.touchStartPos = { x: touch.clientX, y: touch.clientY };
      this.handleMouseDown({ button: 0, clientX: touch.clientX, clientY: touch.clientY, shiftKey: false });

      // Długie przytrzymanie (520ms) -> menu kontekstowe na ekranie dotykowym
      const cx = touch.clientX;
      const cy = touch.clientY;
      this.longPressTimer = window.setTimeout(() => {
        this.longPressTimer = null;
        this.cancelGesture();
        const { x: worldX, y: worldY } = this.screenToWorld(cx, cy);
        this.openContextMenu(cx, cy, worldX, worldY);
      }, 520);
    } else if (e.touches.length === 2) {
      e.preventDefault();
      this.cancelGesture();
      const [t1, t2] = [e.touches[0], e.touches[1]];
      this.lastPinchDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      this.lastPinchMid = { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
    }
  }

  private handleTouchMove(e: TouchEvent) {
    if (e.touches.length === 1 && this.touchStartPos) {
      const d = Math.hypot(
        e.touches[0].clientX - this.touchStartPos.x,
        e.touches[0].clientY - this.touchStartPos.y
      );
      if (d > 10) this.clearLongPress();
    } else {
      this.clearLongPress();
    }

    if (e.touches.length === 1 && this.isBusy) {
      e.preventDefault();
      const touch = e.touches[0];
      this.handleMouseMove({
        clientX: touch.clientX,
        clientY: touch.clientY,
        shiftKey: false,
        altKey: false
      });
    } else if (e.touches.length === 2 && this.lastPinchDist && this.lastPinchMid) {
      e.preventDefault();
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const mid = { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
      const rect = this.canvas.getBoundingClientRect();
      const mx = mid.x - rect.left;
      const my = mid.y - rect.top;
      const oldScale = this.scale;
      const newScale = Math.max(
        this.minScale,
        Math.min(this.maxScale, oldScale * (dist / this.lastPinchDist))
      );

      this.panX = mx - (mx - this.panX) * (newScale / oldScale) + (mid.x - this.lastPinchMid.x);
      this.panY = my - (my - this.panY) * (newScale / oldScale) + (mid.y - this.lastPinchMid.y);
      this.scale = newScale;
      this.lastPinchDist = dist;
      this.lastPinchMid = mid;
      this.notifyViewChange();
      this.render();
    }
  }

  private handleTouchEnd(e: TouchEvent) {
    if (this.touchStartPos) this.lastTouchTime = performance.now();
    this.touchStartPos = null;
    this.clearLongPress();
    if (e.touches.length < 2) {
      this.lastPinchDist = null;
      this.lastPinchMid = null;
    }
    this.handleMouseUp({});
  }

  private handleWheel(e: WheelEvent) {
    e.preventDefault();
    this.cancelCameraAnim();
    const zoomFactor = e.ctrlKey ? 1.06 : 1.12;
    const rect = this.canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const oldScale = this.scale;
    const newScale = Math.max(
      this.minScale,
      Math.min(this.maxScale, e.deltaY < 0 ? oldScale * zoomFactor : oldScale / zoomFactor)
    );

    if (newScale !== oldScale) {
      this.panX = mouseX - (mouseX - this.panX) * (newScale / oldScale);
      this.panY = mouseY - (mouseY - this.panY) * (newScale / oldScale);
      this.scale = newScale;
      this.notifyViewChange();
      this.render();
    }
  }

  private handleDrop(e: DragEvent) {
    e.preventDefault();
    if (this.readOnly || this.isLocked) return;
    const file = e.dataTransfer?.files[0];
    if (file) {
      this.onFileDrop?.(file);
      return;
    }
    const assetType = e.dataTransfer?.getData('application/asset-type');
    if (assetType) {
      const { x: worldX, y: worldY } = this.screenToWorld(e.clientX, e.clientY);
      this.addElement(assetType, worldX, worldY);
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target.closest?.('input, textarea, select, [contenteditable]')) return;
    // Otwarte okno dialogowe przejmuje klawiaturę — inaczej Delete usuwałby obiekty pod nim.
    if (document.querySelector('dialog[open]')) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (!this.isSpacePressed) {
        this.isSpacePressed = true;
        this.updateCursor();
      }
      return;
    }

    // W trakcie gestu działa tylko Esc; np. cofnięcie w połowie przeciągania zepsułoby historię.
    if (this.isBusy) {
      if (e.key === 'Escape') this.cancelGesture();
      return;
    }
    // Alt+strzałka to nawigacja przeglądarki.
    if (e.altKey) return;

    const action = e.ctrlKey || e.metaKey ? this.getCtrlShortcut(e) : this.getPlainShortcut(e);
    if (!action) return;
    const { run, view } = action;
    if ((this.readOnly || this.isLocked) && !view) return;
    e.preventDefault();
    run();
  }

  /** `view: true` oznacza skrót dostępny także w trybie podglądu. */
  private getCtrlShortcut(e: KeyboardEvent): { run: () => void; view?: boolean } | null {
    switch (e.key.toLowerCase()) {
      case 'z':
        return { run: () => (e.shiftKey ? this.redo() : this.undo()) };
      case 'y':
        return { run: () => this.redo() };
      case 'c':
        return { run: () => this.copySelected() };
      case 'v':
        return { run: () => this.pasteAtCursor() };
      case 'd':
        return { run: () => this.duplicateSelected() };
      case 'a':
        return { run: () => this.selectAll() };
      case '=':
      case '+':
        return { run: () => this.zoomIn(), view: true };
      case '-':
      case '_':
        return { run: () => this.zoomOut(), view: true };
      case '0':
        return { run: () => this.fitToContent(true), view: true };
      default:
        return null;
    }
  }

  private getPlainShortcut(e: KeyboardEvent): { run: () => void; view?: boolean } | null {
    const step = e.shiftKey ? this.gridSize * 2 : this.snapToGrid ? this.gridSize : 4;
    switch (e.key.toLowerCase()) {
      case 'delete':
      case 'backspace':
        return { run: () => this.removeSelected() };
      case 'v':
        return { run: () => this.setTool('select'), view: true };
      case 'h':
        return { run: () => this.setTool('pan'), view: true };
      case 'f':
        return { run: () => this.fitToContent(true), view: true };
      case 'c':
        return { run: () => this.setTool('cable') };
      case 'w':
        return { run: () => this.setTool('wall') };
      case 'b':
        return { run: () => this.setTool('room') };
      case 'l':
        return { run: () => this.toggleLockSelected() };
      case 'r':
        return { run: () => this.rotateSelected(e.shiftKey ? -45 : 45) };
      case 'escape':
        return {
          run: () => {
            this.clearSelection();
            this.setTool('select');
          },
          view: true
        };
      case 'arrowup':
        return { run: () => this.moveSelected(0, -step) };
      case 'arrowdown':
        return { run: () => this.moveSelected(0, step) };
      case 'arrowleft':
        return { run: () => this.moveSelected(-step, 0) };
      case 'arrowright':
        return { run: () => this.moveSelected(step, 0) };
      default:
        return null;
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    if (e.code === 'Space') {
      this.isSpacePressed = false;
      this.updateCursor();
    }
  }
}
