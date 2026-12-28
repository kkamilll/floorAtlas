import type { Underlay, ViewState } from '../types/map';
import { MapModel } from './MapModel';
import { boundsOf, type Point } from './geometry';

interface PulseEffect {
  x: number;
  y: number;
  color: string;
  startTime: number;
  duration: number;
}

interface CameraAnim {
  startTime: number;
  duration: number;
  fromPanX: number;
  fromPanY: number;
  fromScale: number;
  toPanX: number;
  toPanY: number;
  toScale: number;
}

/** Widok mapy: rozmiar płótna, przesunięcie, powiększenie i animacje kamery. */
export class MapCamera extends MapModel {
  public readonly ctx: CanvasRenderingContext2D;

  public scale = 1;
  public minScale = 0.02;
  public maxScale = 4;
  public panX = 80;
  public panY = 60;

  /** Obraz rzutu pod planem; `null`, gdy piętro go nie ma. */
  public underlay: Underlay | null = null;
  public showUnderlay = true;

  public onViewChange: ((view: ViewState) => void) | null = null;

  protected mouseWorld: Point = { x: 0, y: 0 };
  protected pulseEffects: PulseEffect[] = [];
  protected animFrameId: number | null = null;
  private cameraAnim: CameraAnim | null = null;
  private renderPending = false;

  constructor(
    public readonly canvas: HTMLCanvasElement,
    protected readonly container: HTMLElement
  ) {
    super();
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Przeglądarka nie obsługuje Canvas 2D.');
    this.ctx = ctx;
  }

  public resizeCanvas() {
    const rect = this.container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${rect.height}px`;
    this.ctx.resetTransform?.();
    this.render();
  }

  public screenToWorld(screenX: number, screenY: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (screenX - rect.left - this.panX) / this.scale,
      y: (screenY - rect.top - this.panY) / this.scale
    };
  }

  public scheduleRender() {
    if (this.renderPending) return;
    this.renderPending = true;
    requestAnimationFrame(() => {
      this.renderPending = false;
      this.render();
    });
  }

  public notifyViewChange() {
    this.onViewChange?.({
      scale: this.scale,
      panX: this.panX,
      panY: this.panY,
      mouseX: this.mouseWorld.x,
      mouseY: this.mouseWorld.y
    });
  }

  protected cancelCameraAnim() {
    this.cameraAnim = null;
  }

  public animateCameraTo(targetPanX: number, targetPanY: number, targetScale: number, duration = 320) {
    this.cameraAnim = {
      startTime: performance.now(),
      duration,
      fromPanX: this.panX,
      fromPanY: this.panY,
      fromScale: this.scale,
      toPanX: targetPanX,
      toPanY: targetPanY,
      toScale: targetScale
    };
    this.ensureAnimLoop();
  }

  public triggerPulse(worldX: number, worldY: number, color = '#2f6ea5') {
    this.pulseEffects.push({ x: worldX, y: worldY, color, startTime: performance.now(), duration: 900 });
    this.ensureAnimLoop();
  }

  protected ensureAnimLoop() {
    if (this.animFrameId !== null) return;
    const tick = (now: number) => {
      let needsMore = false;
      if (this.cameraAnim) {
        const t = Math.min(1, (now - this.cameraAnim.startTime) / this.cameraAnim.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        this.panX = this.cameraAnim.fromPanX + (this.cameraAnim.toPanX - this.cameraAnim.fromPanX) * ease;
        this.panY = this.cameraAnim.fromPanY + (this.cameraAnim.toPanY - this.cameraAnim.fromPanY) * ease;
        this.scale = this.cameraAnim.fromScale + (this.cameraAnim.toScale - this.cameraAnim.fromScale) * ease;
        this.notifyViewChange();
        if (t >= 1) this.cameraAnim = null;
        else needsMore = true;
      }
      if (this.pulseEffects.length > 0) {
        this.pulseEffects = this.pulseEffects.filter((p) => now - p.startTime < p.duration);
        if (this.pulseEffects.length > 0) needsMore = true;
      }
      this.render();
      this.animFrameId = needsMore ? requestAnimationFrame(tick) : null;
    };
    this.animFrameId = requestAnimationFrame(tick);
  }

  public zoomByCenter(factor: number) {
    const rect = this.canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const oldScale = this.scale;
    const newScale = Math.max(this.minScale, Math.min(this.maxScale, oldScale * factor));
    const targetPanX = cx - (cx - this.panX) * (newScale / oldScale);
    const targetPanY = cy - (cy - this.panY) * (newScale / oldScale);
    this.animateCameraTo(targetPanX, targetPanY, newScale, 180);
  }

  public zoomIn() {
    this.zoomByCenter(1.25);
  }

  public zoomOut() {
    this.zoomByCenter(1 / 1.25);
  }

  /** Powiększenie 100% z zachowaniem środka widoku. */
  public resetZoom() {
    this.zoomByCenter(1 / this.scale);
  }

  public fitToContent(animated = false) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const visible = this.underlay && this.showUnderlay ? [this.underlay] : [];
    const bounds = boundsOf([...this.elements, ...visible]);
    if (!bounds) {
      if (animated) this.animateCameraTo(80, 60, 1);
      else {
        this.panX = 80;
        this.panY = 60;
        this.scale = 1;
        this.notifyViewChange();
        this.render();
      }
      return;
    }

    const pad = 70;
    const bw = bounds.maxX - bounds.minX + pad * 2;
    const bh = bounds.maxY - bounds.minY + pad * 2;
    const targetScale = Math.max(this.minScale, Math.min(1.35, Math.min(rect.width / bw, rect.height / bh)));
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    const targetPanX = rect.width / 2 - cx * targetScale;
    const targetPanY = rect.height / 2 - cy * targetScale;

    if (animated) this.animateCameraTo(targetPanX, targetPanY, targetScale, 320);
    else {
      this.scale = targetScale;
      this.panX = targetPanX;
      this.panY = targetPanY;
      this.notifyViewChange();
      this.render();
    }
  }

  public focusElement(id: string) {
    const el = this.getElement(id);
    if (!el) return;
    const rect = this.canvas.getBoundingClientRect();
    this.selectElement(id, false);
    const targetScale = Math.max(this.scale, 1.35);
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    this.animateCameraTo(
      rect.width / 2 - cx * targetScale,
      rect.height / 2 - cy * targetScale,
      targetScale,
      360
    );
    this.triggerPulse(cx, cy, '#2f6ea5');
  }
}
