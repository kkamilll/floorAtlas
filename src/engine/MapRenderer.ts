import { ASSET_DEFINITIONS, CABLE_TYPES, DEVICE_STATUSES } from '../data/assets';
import { SWATCHES, displayColor } from '../lib/colors';
import { typeName } from '../lib/elements';
import type { CableRoutingMode, CableTypeId, MapElement, MapToolId, Underlay } from '../types/map';
import { MapCamera } from './MapCamera';
import { isArchitectural, isITAsset } from './MapModel';
import {
  PIXELS_PER_METER,
  boundsOf,
  cablePath,
  centerOf,
  curveControl,
  toMeters,
  type Bounds,
  type Point
} from './geometry';

export interface SmartGuide {
  type: 'v' | 'h';
  pos: number;
  from: number;
  to: number;
}

/** Odcinek zaznaczany na podkładzie, żeby ustawić jego skalę. */
export interface Measure {
  from: Point;
  to: Point;
  done: boolean;
}

/** Rysowanie mapy: siatka, elementy, kable, zaznaczenie i minimapa. */
export class MapRenderer extends MapCamera {
  public isLight = false;
  public showGrid = true;
  public showLabels = true;
  public showCables = true;
  public showDimensions = true;
  public showMinimap = true;
  public cableRouting: CableRoutingMode = 'orthogonal';

  // Stan narzędzi, który ma wpływ na obraz; zmienia go warstwa obsługi wejścia.
  public currentTool: MapToolId = 'select';
  public cableType: CableTypeId = 'lan';
  protected cableStartElementId: string | null = null;
  protected hoveredId: string | null = null;
  protected hoveredCableId: string | null = null;
  protected isDrawingWall = false;
  protected wallDrawStart: Point | null = null;
  protected wallDrawCurrent: Point | null = null;
  protected isDrawingRoom = false;
  protected roomDrawStart: Point | null = null;
  protected roomDrawCurrent: Point | null = null;
  protected isRotating = false;
  protected isResizing = false;
  protected isBoxSelecting = false;
  protected boxSelectStart: Point = { x: 0, y: 0 };
  protected boxSelectCurrent: Point = { x: 0, y: 0 };
  protected activeGuides: SmartGuide[] = [];
  protected minimapRect: { x: number; y: number; w: number; h: number } | null = null;
  protected minimapBounds: Bounds | null = null;

  public measure: Measure | null = null;
  /** Obraz podkładu i jego coraz mniejsze kopie: zmniejszanie na bieżąco gubi cienkie linie. */
  private underlayLevels: HTMLCanvasElement[] = [];

  private iconCache = new Map<string, HTMLImageElement>();

  protected preloadIcons() {
    for (const def of Object.values(ASSET_DEFINITIONS)) {
      if (!def.svg) continue;
      const img = new Image();
      // Bez jawnego rozmiaru część przeglądarek nie rysuje SVG na canvasie.
      const svg = def.svg.replace('<svg ', `<svg width="${def.width * 4}" height="${def.height * 4}" `);
      img.onload = () => {
        this.iconCache.set(def.type, img);
        this.scheduleRender();
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }
  }

  public setUnderlay(underlay: Underlay | null, image: HTMLImageElement | null = null) {
    this.underlay = underlay;
    this.underlayLevels = [];
    let source: HTMLImageElement | HTMLCanvasElement | null = image;
    let width = image?.naturalWidth ?? 0;
    let height = image?.naturalHeight ?? 0;
    while (source) {
      const level = document.createElement('canvas');
      level.width = width;
      level.height = height;
      level.getContext('2d')!.drawImage(source, 0, 0, width, height);
      this.underlayLevels.push(level);
      width = Math.round(width / 2);
      height = Math.round(height / 2);
      source = Math.min(width, height) >= 200 ? level : null;
    }
    this.scheduleRender();
  }

  protected getResizeHandlesForElement(el: MapElement): Array<{ id: string; lx: number; ly: number }> {
    const hw = el.width / 2;
    const hh = el.height / 2;
    if (
      el.type === 'wall' ||
      el.type === 'wall_straight' ||
      el.type === 'glass_wall' ||
      el.type === 'window_elem'
    ) {
      if (el.height > el.width) {
        return [
          { id: 'n', lx: 0, ly: -hh },
          { id: 's', lx: 0, ly: hh }
        ];
      }
      return [
        { id: 'w', lx: -hw, ly: 0 },
        { id: 'e', lx: hw, ly: 0 }
      ];
    }
    return [
      { id: 'nw', lx: -hw, ly: -hh },
      { id: 'n', lx: 0, ly: -hh },
      { id: 'ne', lx: hw, ly: -hh },
      { id: 'e', lx: hw, ly: 0 },
      { id: 'se', lx: hw, ly: hh },
      { id: 's', lx: 0, ly: hh },
      { id: 'sw', lx: -hw, ly: hh },
      { id: 'w', lx: -hw, ly: 0 }
    ];
  }

  public override render() {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;
    if (!width || !height) return;

    const { isLight } = this;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = isLight ? '#fbfbfa' : '#1d1f22';
    ctx.fillRect(0, 0, width, height);

    if (this.showGrid) this.renderGrid(ctx, width, height, isLight);

    ctx.save();
    ctx.translate(this.panX, this.panY);
    ctx.scale(this.scale, this.scale);

    this.renderScene(ctx);

    if (this.measure) this.renderMeasure(ctx, this.measure);
    if (this.isDrawingWall && this.wallDrawStart && this.wallDrawCurrent) this.renderWallDrawPreview(ctx);
    if (this.isDrawingRoom && this.roomDrawStart && this.roomDrawCurrent) this.renderRoomDrawPreview(ctx);
    if (this.activeGuides.length > 0) this.renderSmartGuides(ctx);
    if (this.pulseEffects.length > 0) this.renderPulseEffects(ctx);
    this.renderSelectionOverlays(ctx);
    if (this.isBoxSelecting) this.renderBoxSelection(ctx);

    ctx.restore();

    if (this.showMinimap) this.renderMinimap(ctx, width, height, isLight);
    ctx.restore();
  }

  private renderScene(ctx: CanvasRenderingContext2D) {
    const other = this.elements.filter((el) => el.type !== 'zone' && !isArchitectural(el.type));

    if (this.showUnderlay && this.underlay) this.renderUnderlay(ctx, this.underlay);
    this.elements.filter((el) => el.type === 'zone').forEach((el) => this.renderZone(ctx, el));
    other.filter((el) => el.type === 'production_line').forEach((el) => this.renderElement(ctx, el));
    this.elements.filter((el) => isArchitectural(el.type)).forEach((el) => this.renderElement(ctx, el));
    other
      .filter((el) => !isITAsset(el.type) && el.type !== 'production_line')
      .forEach((el) => this.renderElement(ctx, el));
    if (this.showCables) this.renderCables(ctx);
    if (this.currentTool === 'cable' && this.cableStartElementId) this.renderLiveCablePreview(ctx);
    other.filter((el) => isITAsset(el.type)).forEach((el) => this.renderElement(ctx, el));
  }

  /**
   * Rysuje sam plan (bez siatki, zaznaczenia i podświetleń) na dowolnym kontekście —
   * używane przez eksport PNG i PDF. `exportScale` decyduje o wielkości podpisów na dużych planach.
   */
  public renderForExport(ctx: CanvasRenderingContext2D, isLight: boolean, exportScale = 1) {
    const {
      scale,
      isLight: wasLight,
      hoveredId,
      hoveredCableId,
      selectedCableId,
      cableStartElementId
    } = this;
    const selected = [...this.selectedIds];
    try {
      this.scale = exportScale;
      this.isLight = isLight;
      this.hoveredId = null;
      this.hoveredCableId = null;
      this.selectedCableId = null;
      this.cableStartElementId = null;
      this.selectedIds.clear();
      this.renderScene(ctx);
    } finally {
      Object.assign(this, {
        scale,
        isLight: wasLight,
        hoveredId,
        hoveredCableId,
        selectedCableId,
        cableStartElementId
      });
      selected.forEach((id) => this.selectedIds.add(id));
    }
  }

  private renderUnderlay(ctx: CanvasRenderingContext2D, underlay: Underlay) {
    const { a, b } = ctx.getTransform();
    const targetWidth = underlay.width * Math.hypot(a, b);
    const level = this.underlayLevels.findLast((l) => l.width >= targetWidth) ?? this.underlayLevels[0];
    if (!level) return;
    const { width, height } = underlay;
    ctx.save();
    ctx.translate(underlay.x + width / 2, underlay.y + height / 2);
    ctx.rotate((underlay.rotation * Math.PI) / 180);
    ctx.globalAlpha = underlay.opacity;
    ctx.drawImage(level, -width / 2, -height / 2, width, height);
    if (this.currentTool === 'underlay-move') {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#2f6ea5';
      ctx.lineWidth = 1.5 / this.scale;
      ctx.setLineDash([6 / this.scale, 4 / this.scale]);
      ctx.strokeRect(-width / 2, -height / 2, width, height);
    }
    ctx.restore();
  }

  private renderMeasure(ctx: CanvasRenderingContext2D, { from, to }: Measure) {
    const tick = 9 / this.scale;
    ctx.save();
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 2 / this.scale;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    // Krzyżyki zamiast kropek, żeby było widać dokładny punkt.
    for (const p of [from, to]) {
      ctx.moveTo(p.x - tick, p.y);
      ctx.lineTo(p.x + tick, p.y);
      ctx.moveTo(p.x, p.y - tick);
      ctx.lineTo(p.x, p.y + tick);
    }
    ctx.stroke();
    ctx.restore();
  }

  private renderGrid(ctx: CanvasRenderingContext2D, width: number, height: number, isLight: boolean) {
    const step = this.gridSize * this.scale;
    let majorStep = step * 5;
    // Przy dużym oddaleniu linie co 2,5 m zlałyby się w tło.
    while (majorStep < 24) majorStep *= 4;
    ctx.save();

    if (step >= 10) {
      const offsetX = ((this.panX % step) + step) % step;
      const offsetY = ((this.panY % step) + step) % step;
      ctx.strokeStyle = isLight ? 'rgba(20, 24, 31, 0.045)' : 'rgba(255, 255, 255, 0.035)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = offsetX; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = offsetY; y < height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    }

    const majorOffsetX = ((this.panX % majorStep) + majorStep) % majorStep;
    const majorOffsetY = ((this.panY % majorStep) + majorStep) % majorStep;
    ctx.strokeStyle = isLight ? 'rgba(20, 24, 31, 0.1)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = majorOffsetX; x < width; x += majorStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = majorOffsetY; y < height; y += majorStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private renderZone(ctx: CanvasRenderingContext2D, el: MapElement) {
    const { isLight } = this;
    ctx.save();
    ctx.translate(el.x + el.width / 2, el.y + el.height / 2);
    if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180);

    const w = el.width;
    const h = el.height;
    const borderColor = displayColor(el.props.borderColor);

    ctx.globalAlpha = 0.08;
    ctx.fillStyle = borderColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    if (el.props.label) {
      // Na oddalonym planie hali napis zachowuje wielkość na ekranie, o ile mieści się w strefie.
      const k = Math.max(1, Math.min(1 / this.scale, h / 40));
      ctx.font = `600 ${12 * k}px "Segoe UI", system-ui, sans-serif`;
      const areaM2 = ((w / PIXELS_PER_METER) * (h / PIXELS_PER_METER)).toFixed(1).replace('.', ',');
      const labelText = this.showDimensions ? `${el.props.label}, ${areaM2} m²` : el.props.label;
      ctx.fillStyle = borderColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.save();
      ctx.beginPath();
      ctx.rect(-w / 2 + 6 * k, -h / 2 + 4 * k, w - 12 * k, 24 * k);
      ctx.clip();
      ctx.fillText(labelText, -w / 2 + 10 * k, -h / 2 + 16 * k);
      ctx.restore();
    }

    if (el.locked) {
      ctx.fillStyle = isLight ? 'rgba(20,24,31,0.45)' : 'rgba(243,245,248,0.5)';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('🔒', w / 2 - 10, -h / 2 + 10);
    }
    ctx.restore();
  }

  private renderArchitectural(ctx: CanvasRenderingContext2D, el: MapElement, isLight: boolean) {
    const w = el.width;
    const h = el.height;

    if (el.type === 'wall' || el.type === 'wall_straight') {
      const isVertical = h > w;
      ctx.fillStyle = isLight ? '#565b63' : '#80868f';
      ctx.strokeStyle = isLight ? '#3b3f46' : '#a3a8b0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 2);
      ctx.fill();
      ctx.stroke();

      const longSide = Math.max(w, h);
      if (this.showDimensions && (this.selectedIds.has(el.id) || this.scale >= 0.75) && longSide >= 60) {
        ctx.save();
        ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isLight ? '#4b5563' : '#9ba3b4';
        if (isVertical) {
          ctx.rotate(-Math.PI / 2);
          ctx.textBaseline = 'bottom';
          ctx.fillText(`${toMeters(longSide)} m`, 0, -w / 2 - 4);
        } else {
          ctx.textBaseline = 'bottom';
          ctx.fillText(`${toMeters(longSide)} m`, 0, -h / 2 - 4);
        }
        ctx.restore();
      }
      return;
    }

    if (el.type === 'glass_wall') {
      const isVertical = h > w;
      ctx.fillStyle = isLight ? 'rgba(111, 147, 173, 0.25)' : 'rgba(111, 147, 173, 0.35)';
      ctx.strokeStyle = '#6f93ad';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = isLight ? '#55758d' : '#b3c7d6';
      ctx.lineWidth = 1;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      if (isVertical) {
        ctx.moveTo(0, -h / 2 + 3);
        ctx.lineTo(0, h / 2 - 3);
      } else {
        ctx.moveTo(-w / 2 + 3, 0);
        ctx.lineTo(w / 2 - 3, 0);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }

    if (el.type === 'door_double') {
      const r = Math.min(w / 2 - 2, h - 4);
      const oy = h / 2 - 2;
      const lx = -w / 2 + 2;
      const rx = w / 2 - 2;
      ctx.strokeStyle = isLight ? 'rgba(86, 91, 99, 0.6)' : 'rgba(163, 168, 176, 0.6)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(lx, oy, r, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, oy, r, Math.PI, -Math.PI / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = isLight ? '#14181f' : '#e5e7eb';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lx, oy);
      ctx.lineTo(lx, oy - r);
      ctx.moveTo(rx, oy);
      ctx.lineTo(rx, oy - r);
      ctx.stroke();
      return;
    }

    if (el.type === 'window_elem') {
      const isVertical = h > w;
      ctx.fillStyle = isLight ? '#e3edf4' : '#3a4852';
      ctx.strokeStyle = '#6f93ad';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = isLight ? '#55758d' : '#b3c7d6';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (isVertical) {
        ctx.moveTo(-1.5, -h / 2 + 3);
        ctx.lineTo(-1.5, h / 2 - 3);
        ctx.moveTo(1.5, -h / 2 + 3);
        ctx.lineTo(1.5, h / 2 - 3);
      } else {
        ctx.moveTo(-w / 2 + 3, -1.5);
        ctx.lineTo(w / 2 - 3, -1.5);
        ctx.moveTo(-w / 2 + 3, 1.5);
        ctx.lineTo(w / 2 - 3, 1.5);
      }
      ctx.stroke();
      return;
    }

    if (el.type === 'door') {
      const r = Math.min(w, h) - 4;
      const ox = -w / 2 + 2;
      const oy = h / 2 - 2;
      ctx.strokeStyle = isLight ? 'rgba(86, 91, 99, 0.6)' : 'rgba(163, 168, 176, 0.6)';
      ctx.lineWidth = 1.35;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(ox, oy, r, -Math.PI / 2, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = isLight ? '#14181f' : '#e5e7eb';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox, oy - r);
      ctx.stroke();
    }
  }

  private renderElement(ctx: CanvasRenderingContext2D, el: MapElement) {
    const { isLight } = this;
    ctx.save();
    ctx.translate(el.x + el.width / 2, el.y + el.height / 2);
    if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180);

    const isHovered = this.hoveredId === el.id;
    const isSelected = this.selectedIds.has(el.id);
    const isCableStart = this.cableStartElementId === el.id;
    const def = ASSET_DEFINITIONS[el.type];

    if (this.hoveredCableId) {
      const hc = this.cables.find((c) => c.id === this.hoveredCableId);
      if (hc && hc.fromId !== el.id && hc.toId !== el.id && def?.isITAsset) ctx.globalAlpha = 0.35;
    }

    if (isArchitectural(el.type)) {
      this.renderArchitectural(ctx, el, isLight);
    } else if (el.type === 'station') {
      this.renderStation(ctx, el);
    } else if (el.type === 'custom_object' || el.type === 'custom_device') {
      this.renderStation(ctx, el, el.props.label || typeName(el));
      if (def.isITAsset) this.renderStatusDot(ctx, el);
    } else if (el.type === 'text_note') {
      const accent = displayColor(el.props.borderColor, SWATCHES[4]);
      ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.95)' : 'rgba(24, 28, 36, 0.94)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-el.width / 2, -el.height / 2, el.width, el.height, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(-el.width / 2, -el.height / 2, 5, el.height, [7, 0, 0, 7]);
      ctx.fill();

      ctx.fillStyle = isLight ? '#14181f' : '#f3f5f8';
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.save();
      ctx.beginPath();
      ctx.rect(-el.width / 2 + 12, -el.height / 2 + 4, el.width - 20, el.height - 8);
      ctx.clip();
      ctx.fillText(String(el.props?.label || 'Notatka'), -el.width / 2 + 14, 0);
      ctx.restore();
    } else {
      if ((isHovered || isCableStart) && def?.isITAsset) {
        ctx.save();
        ctx.strokeStyle = isCableStart ? '#b7791f' : 'rgba(47, 110, 165, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-el.width / 2 - 4, -el.height / 2 - 4, el.width + 8, el.height + 8, 8);
        ctx.stroke();
        ctx.restore();
      }

      const img = this.iconCache.get(el.type);
      if (img && img.complete) {
        ctx.drawImage(img, -el.width / 2, -el.height / 2, el.width, el.height);
      } else {
        ctx.fillStyle = def?.color || '#3b82f6';
        ctx.beginPath();
        ctx.roundRect(-el.width / 2, -el.height / 2, el.width, el.height, 4);
        ctx.fill();
      }

      if (def?.category === 'production' && !def.isITAsset) {
        this.renderFittedLabel(ctx, el, el.props.label, '#3b3f46');
      } else if (!def?.isITAsset && el.props?.label && this.showLabels && this.scale >= 0.55) {
        ctx.fillStyle = isLight ? 'rgba(15,23,42,0.55)' : 'rgba(226,232,240,0.6)';
        ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(el.props.label), 0, 0);
      }

      if (def?.isITAsset) this.renderStatusDot(ctx, el);
    }

    if (el.locked && isSelected) {
      ctx.fillStyle = '#b7791f';
      ctx.font = '11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('🔒', -el.width / 2 + 2, -el.height / 2 + 2);
    }
    ctx.restore();

    if (this.showLabels && def?.isITAsset && this.scale >= 0.45) {
      this.renderAssetLabels(ctx, el, isLight);
    }
  }

  private renderStatusDot(ctx: CanvasRenderingContext2D, el: MapElement) {
    if (!el.props.status) return;
    ctx.beginPath();
    ctx.arc(el.width / 2 - 3, -el.height / 2 + 3, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = (DEVICE_STATUSES[el.props.status] || DEVICE_STATUSES.active).color;
    ctx.fill();
    ctx.strokeStyle = this.isLight ? '#ffffff' : '#080d18';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  /** Stanowisko i własne obiekty: prostokąt w wybranym kolorze z nazwą w środku. */
  private renderStation(ctx: CanvasRenderingContext2D, el: MapElement, label = el.props.label) {
    const { width: w, height: h } = el;
    const color = displayColor(el.props.borderColor, SWATCHES[1]);
    const active = this.hoveredId === el.id || this.cableStartElementId === el.id;
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = this.isLight ? '#ffffff' : '#2c2f34';
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= 0.18;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = color;
    // Z daleka obrys ma nadal co najmniej piksel.
    ctx.lineWidth = Math.max(active ? 3 : 1.8, 1 / this.scale);
    ctx.stroke();
    const ink = this.isLight ? '#24262a' : '#ececec';
    const { icon } = el.props;
    if (!icon) {
      this.renderFittedLabel(ctx, el, label, ink);
      return;
    }
    // Emotka nad nazwą, a gdy nazwa byłaby nieczytelna, sama emotka na całym obiekcie.
    const labeled = this.renderFittedLabel(ctx, el, label, ink, { y: h * 0.3, maxSize: h * 0.26 });
    const size = labeled ? Math.min(h * 0.46, w * 0.7) : Math.min(w, h) * 0.7;
    ctx.font = `${size}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, 0, labeled ? -h * 0.14 : 0);
  }

  /** Podpis na środku obiektu, dopasowany do jego rozmiaru; znika, gdy byłby nieczytelny. */
  private renderFittedLabel(
    ctx: CanvasRenderingContext2D,
    el: MapElement,
    label: string | undefined,
    color: string,
    { y, maxSize } = { y: 0, maxSize: el.height * 0.55 }
  ): boolean {
    const text = String(label ?? '');
    if (!text || !this.showLabels) return false;
    const font = (size: number) => `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    const wanted = Math.min(13 / Math.min(1, this.scale), maxSize);
    ctx.font = font(wanted);
    const size = wanted * Math.min(1, (el.width - 6) / ctx.measureText(text).width);
    if (size * this.scale < 6) return false;
    ctx.font = font(size);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, y);
    return true;
  }

  private renderAssetLabels(ctx: CanvasRenderingContext2D, el: MapElement, isLight: boolean) {
    const cx = el.x + el.width / 2;
    const labelY = el.y + el.height + 11;
    const mainText = el.props?.employee || el.props?.serialNumber || '';
    const subText = this.scale >= 0.8 ? el.props?.ipAddress || '' : '';
    if (!mainText && !subText) return;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bg = isLight ? 'rgba(255, 255, 255, 0.9)' : 'rgba(11, 17, 32, 0.86)';
    const border = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(148, 163, 184, 0.22)';

    if (mainText) {
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      const bw = ctx.measureText(mainText).width + 12;
      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, labelY - 8, bw, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
      ctx.fillText(mainText, cx, labelY);
    }

    if (subText) {
      const ipY = labelY + 15;
      ctx.font = '500 9px "Segoe UI", system-ui, sans-serif';
      const bw = ctx.measureText(subText).width + 10;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, ipY - 6.5, bw, 13, 3);
      ctx.fill();
      ctx.fillStyle = isLight ? '#5a616b' : '#b9bec6';
      ctx.fillText(subText, cx, ipY);
    }
    ctx.restore();
  }

  private drawRoundedPolyline(ctx: CanvasRenderingContext2D, pts: Point[], radius = 10) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1],
        curr = pts[i],
        next = pts[i + 1];
      const r = Math.min(
        radius,
        Math.hypot(curr.x - prev.x, curr.y - prev.y) / 2,
        Math.hypot(next.x - curr.x, next.y - curr.y) / 2
      );
      ctx.arcTo(curr.x, curr.y, next.x, next.y, r);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }

  private renderCables(ctx: CanvasRenderingContext2D) {
    const { isLight } = this;
    const byId = new Map(this.elements.map((el) => [el.id, el]));
    this.cables.forEach((cable) => {
      const from = byId.get(cable.fromId);
      const to = byId.get(cable.toId);
      if (!from || !to) return;

      const isSelected = this.selectedCableId === cable.id;
      const isHovered = this.hoveredCableId === cable.id;
      const isConnected = this.selectedIds.has(cable.fromId) || this.selectedIds.has(cable.toId);
      const highlighted = isSelected || isHovered || isConnected;

      const start = centerOf(from);
      const end = centerOf(to);
      const color = CABLE_TYPES[cable.type].color;

      ctx.save();
      ctx.globalAlpha = this.selectedIds.size > 0 && !highlighted ? 0.25 : 0.92;
      ctx.strokeStyle = color;
      ctx.lineWidth = highlighted ? 3.2 : 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const cableDef = CABLE_TYPES[cable.type];
      if (cableDef?.dash?.length) ctx.setLineDash(cableDef.dash);

      const path = cablePath(from, to, this.cableRouting);
      let label = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      if (this.cableRouting === 'curved') {
        const control = curveControl(start, end);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
        label = path[6];
      } else {
        this.drawRoundedPolyline(ctx, path, 4);
      }
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.strokeStyle = isLight ? '#ffffff' : '#080d18';
      ctx.lineWidth = 1.5;
      [start, end].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, highlighted ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      if (cable.label && (highlighted || this.scale >= 0.85)) {
        ctx.font = '500 9px "Segoe UI", system-ui, sans-serif';
        const tw = ctx.measureText(cable.label).width;
        ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(15, 23, 42, 0.9)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(label.x - tw / 2 - 5, label.y - 7, tw + 10, 14, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isLight ? '#0f172a' : '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cable.label, label.x, label.y);
      }
      ctx.restore();
    });
  }

  private renderLiveCablePreview(ctx: CanvasRenderingContext2D) {
    const from = this.getElement(this.cableStartElementId ?? '');
    if (!from) return;
    const color = CABLE_TYPES[this.cableType]?.color || '#38bdf8';
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 / this.scale;
    ctx.setLineDash([6 / this.scale, 4 / this.scale]);
    ctx.beginPath();
    ctx.moveTo(from.x + from.width / 2, from.y + from.height / 2);
    ctx.lineTo(this.mouseWorld.x, this.mouseWorld.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(this.mouseWorld.x, this.mouseWorld.y, 4.5 / this.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderWallDrawPreview(ctx: CanvasRenderingContext2D) {
    if (!this.wallDrawStart || !this.wallDrawCurrent) return;
    const s = this.wallDrawStart,
      c = this.wallDrawCurrent;
    const dx = c.x - s.x,
      dy = c.y - s.y;
    const len = Math.hypot(dx, dy);
    const midX = (s.x + c.x) / 2,
      midY = (s.y + c.y) / 2;

    ctx.save();
    ctx.translate(midX, midY);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = 'rgba(47, 110, 165, 0.32)';
    ctx.strokeStyle = '#2f6ea5';
    ctx.lineWidth = 1.5 / this.scale;
    ctx.fillRect(-len / 2, -7, len, 14);
    ctx.strokeRect(-len / 2, -7, len, 14);
    ctx.restore();

    const label = `${toMeters(len)} m`;
    ctx.save();
    ctx.font = `600 ${11 / this.scale}px "Segoe UI", system-ui, sans-serif`;
    const tw = ctx.measureText(label).width;
    const pad = 6 / this.scale;
    ctx.fillStyle = '#2b5f8e';
    ctx.beginPath();
    ctx.roundRect(midX - tw / 2 - pad, midY - 26 / this.scale, tw + pad * 2, 18 / this.scale, 4 / this.scale);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, midX, midY - 17 / this.scale);
    ctx.restore();
  }

  private renderRoomDrawPreview(ctx: CanvasRenderingContext2D) {
    if (!this.roomDrawStart || !this.roomDrawCurrent) return;
    const x = Math.min(this.roomDrawStart.x, this.roomDrawCurrent.x);
    const y = Math.min(this.roomDrawStart.y, this.roomDrawCurrent.y);
    const w = Math.abs(this.roomDrawCurrent.x - this.roomDrawStart.x);
    const h = Math.abs(this.roomDrawCurrent.y - this.roomDrawStart.y);

    ctx.save();
    ctx.fillStyle = 'rgba(47, 110, 165, 0.08)';
    ctx.strokeStyle = '#2f6ea5';
    ctx.lineWidth = 14;
    ctx.strokeRect(x, y, w, h);
    ctx.fillRect(x, y, w, h);

    const area = ((w / PIXELS_PER_METER) * (h / PIXELS_PER_METER)).toFixed(1);
    const label = `${toMeters(w)}m × ${toMeters(h)}m  (${area} m²)`;
    const inv = 1 / this.scale;
    ctx.font = `600 ${11 * inv}px "Segoe UI", system-ui, sans-serif`;
    const bw = ctx.measureText(label).width + 16 * inv;
    const bh = 22 * inv;
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.fillStyle = '#2b5f8e';
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 6 * inv);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy);
    ctx.restore();
  }

  private renderSmartGuides(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.strokeStyle = '#b7791f';
    ctx.lineWidth = 1.1 / this.scale;
    ctx.setLineDash([4 / this.scale, 3 / this.scale]);
    this.activeGuides.forEach((g) => {
      ctx.beginPath();
      if (g.type === 'v') {
        ctx.moveTo(g.pos, g.from);
        ctx.lineTo(g.pos, g.to);
      } else {
        ctx.moveTo(g.from, g.pos);
        ctx.lineTo(g.to, g.pos);
      }
      ctx.stroke();
    });
    ctx.restore();
  }

  private renderPulseEffects(ctx: CanvasRenderingContext2D) {
    const now = performance.now();
    this.pulseEffects.forEach((p) => {
      const t = (now - p.startTime) / p.duration;
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 3 / this.scale;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14 + t * 55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  private renderSelectionOverlays(ctx: CanvasRenderingContext2D) {
    const inv = 1 / this.scale;
    this.selectedIds.forEach((id) => {
      const el = this.getElement(id);
      if (!el) return;
      ctx.save();
      ctx.translate(el.x + el.width / 2, el.y + el.height / 2);
      if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180);

      const pad = 4 * inv;
      ctx.strokeStyle = el.locked ? '#b7791f' : '#2f6ea5';
      ctx.lineWidth = 1.75 * inv;
      ctx.setLineDash([5 * inv, 3 * inv]);
      ctx.strokeRect(-el.width / 2 - pad, -el.height / 2 - pad, el.width + pad * 2, el.height + pad * 2);
      ctx.setLineDash([]);

      if (this.selectedIds.size === 1 && !el.locked) {
        const handleY = -el.height / 2 - 26 * inv;
        ctx.strokeStyle = '#2f6ea5';
        ctx.lineWidth = 1.5 * inv;
        ctx.beginPath();
        ctx.moveTo(0, -el.height / 2 - pad);
        ctx.lineTo(0, handleY);
        ctx.stroke();

        ctx.fillStyle = '#2b5f8e';
        ctx.beginPath();
        ctx.arc(0, handleY, 5.5 * inv, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5 * inv;
        ctx.stroke();

        if (ASSET_DEFINITIONS[el.type]?.resizable) {
          const hs = 7 * inv;
          this.getResizeHandlesForElement(el).forEach((h) => {
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#2b5f8e';
            ctx.lineWidth = 1.5 * inv;
            ctx.fillRect(h.lx - hs / 2, h.ly - hs / 2, hs, hs);
            ctx.strokeRect(h.lx - hs / 2, h.ly - hs / 2, hs, hs);
          });
        }

        if (this.isRotating || this.isResizing) {
          const badgeText = this.isRotating
            ? `${el.rotation}°`
            : `${toMeters(el.width)}m × ${toMeters(el.height)}m`;
          ctx.font = `600 ${11 * inv}px "Segoe UI", system-ui, sans-serif`;
          const bw = ctx.measureText(badgeText).width + 12 * inv;
          const bh = 18 * inv;
          const by = el.height / 2 + 12 * inv;
          ctx.fillStyle = '#2b5f8e';
          ctx.beginPath();
          ctx.roundRect(-bw / 2, by, bw, bh, 4 * inv);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeText, 0, by + bh / 2);
        }
      }
      ctx.restore();
    });
  }

  private renderBoxSelection(ctx: CanvasRenderingContext2D) {
    const x = Math.min(this.boxSelectStart.x, this.boxSelectCurrent.x);
    const y = Math.min(this.boxSelectStart.y, this.boxSelectCurrent.y);
    const w = Math.abs(this.boxSelectStart.x - this.boxSelectCurrent.x);
    const h = Math.abs(this.boxSelectStart.y - this.boxSelectCurrent.y);
    ctx.save();
    ctx.fillStyle = 'rgba(47, 110, 165, 0.1)';
    ctx.strokeStyle = '#2f6ea5';
    ctx.lineWidth = 1.25 / this.scale;
    ctx.setLineDash([4 / this.scale, 3 / this.scale]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  private renderMinimap(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, isLight: boolean) {
    if (viewW < 640 || viewH < 360) {
      this.minimapRect = null;
      return;
    }
    const bounds = boundsOf(this.elements);
    const left = -this.panX / this.scale;
    const top = -this.panY / this.scale;
    const planVisible =
      !bounds ||
      (bounds.minX >= left &&
        bounds.minY >= top &&
        bounds.maxX <= left + viewW / this.scale &&
        bounds.maxY <= top + viewH / this.scale);
    // Minimapa ma sens dopiero wtedy, gdy część planu jest poza ekranem.
    if (planVisible) {
      this.minimapRect = null;
      return;
    }

    const mw = 176,
      mh = 116;
    const mx = viewW - mw - 14,
      my = viewH - mh - 56;
    this.minimapRect = { x: mx, y: my, w: mw, h: mh };

    const pad = 120;
    const b = {
      minX: bounds.minX - pad,
      minY: bounds.minY - pad,
      maxX: bounds.maxX + pad,
      maxY: bounds.maxY + pad
    };
    this.minimapBounds = b;
    const sx = mw / Math.max(1, b.maxX - b.minX);
    const sy = mh / Math.max(1, b.maxY - b.minY);

    ctx.save();
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(18, 21, 27, 0.92)';
    ctx.strokeStyle = isLight ? 'rgba(20, 24, 31, 0.16)' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 10);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(mx + 2, my + 2, mw - 4, mh - 4, 8);
    ctx.clip();

    this.elements.forEach((el) => {
      const ex = mx + (el.x - b.minX) * sx;
      const ey = my + (el.y - b.minY) * sy;
      const ew = Math.max(2, el.width * sx);
      const eh = Math.max(2, el.height * sy);
      if (el.type === 'zone') ctx.fillStyle = 'rgba(47, 110, 165, 0.12)';
      else if (isArchitectural(el.type)) ctx.fillStyle = isLight ? '#4b5563' : '#8b95a7';
      else if (isITAsset(el.type)) {
        ctx.fillStyle = (el.props?.status && DEVICE_STATUSES[el.props.status]?.color) || DEVICE_STATUSES.active.color;
      } else ctx.fillStyle = isLight ? 'rgba(100,116,139,0.4)' : 'rgba(155,163,180,0.28)';
      ctx.fillRect(
        ex,
        ey,
        Math.max(el.type === 'zone' ? ew : 3, ew),
        Math.max(el.type === 'zone' ? eh : 3, eh)
      );
    });

    const vx = mx + (-this.panX / this.scale - b.minX) * sx;
    const vy = my + (-this.panY / this.scale - b.minY) * sy;
    const vw = (viewW / this.scale) * sx;
    const vh = (viewH / this.scale) * sy;
    ctx.fillStyle = 'rgba(47, 110, 165, 0.12)';
    ctx.strokeStyle = '#2f6ea5';
    ctx.lineWidth = 1.5;
    ctx.fillRect(vx, vy, vw, vh);
    ctx.strokeRect(vx, vy, vw, vh);
    ctx.restore();
  }
}
