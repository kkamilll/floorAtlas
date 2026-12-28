import type { MapData } from '../types/map';

export type SaveStatus = 'saved' | 'saving' | 'error' | 'conflict';

interface AutosaverOptions<T> {
  /** Wersja, na której zaczynamy pracę (`savedAt` z serwera). */
  version: string | null;
  getData: () => T;
  /** Zapisuje dane i zwraca nową wersję. `undefined` jako wersja bazowa wymusza nadpisanie. */
  save: (data: T, baseVersion: string | null | undefined) => Promise<string>;
  /** `rejection` to powód, dla którego serwer odrzucił dane na stałe. */
  onStatus: (status: SaveStatus, rejection?: unknown) => void;
  delayMs?: number;
  retryMs?: number;
}

/**
 * Autozapis jednego piętra. Zapisy idą po kolei (nigdy równolegle), błędy sieci są ponawiane,
 * a konflikt z cudzą zmianą zatrzymuje zapis do czasu decyzji użytkownika.
 */
export class Autosaver<T = MapData> {
  private static readonly active = new Set<Autosaver<any>>();

  private version: string | null | undefined;
  private dirty = false;
  private blocked = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private getData: () => T;

  constructor(private readonly options: AutosaverOptions<T>) {
    this.version = options.version;
    this.getData = options.getData;
  }

  static get hasUnsavedChanges(): boolean {
    return [...Autosaver.active].some((saver) => saver.dirty || saver.running);
  }

  /** Czeka na trwające zapisy, by kolejny odczyt zobaczył aktualne dane. */
  static async whenIdle(): Promise<void> {
    await Promise.all([...Autosaver.active].map((saver) => saver.flush()));
  }

  /** Porzuca wszystkie oczekujące zapisy (np. po wylogowaniu). */
  static discardAll() {
    for (const saver of Autosaver.active) saver.discard();
  }

  schedule() {
    this.dirty = true;
    Autosaver.active.add(this);
    if (this.blocked) return;
    this.options.onStatus('saving');
    this.startTimer(this.options.delayMs ?? 400);
  }

  flush(): Promise<void> {
    this.clearTimer();
    if (this.blocked) return Promise.resolve();
    this.running ??= this.run().finally(() => {
      this.running = null;
      if (!this.dirty) Autosaver.active.delete(this);
    });
    return this.running;
  }

  /** Zapisuje mimo konfliktu, zastępując wersję z serwera. */
  overwrite(): Promise<void> {
    this.version = undefined;
    this.blocked = false;
    this.dirty = true;
    this.options.onStatus('saving');
    return this.flush();
  }

  discard() {
    this.clearTimer();
    this.dirty = false;
    this.blocked = true;
    Autosaver.active.delete(this);
  }

  /** Kończy pracę z piętrem: utrwala bieżące dane i dosyła je w tle. */
  close(): Promise<void> {
    const data = this.getData();
    this.getData = () => data;
    if (this.blocked) {
      this.discard();
      return Promise.resolve();
    }
    if (!this.dirty && !this.running) return Promise.resolve();
    return this.flush().then(() => {
      // Konfliktu ani odrzuconych danych nie ma już komu poprawić, więc zostaje wersja z serwera.
      if (this.blocked || (this.dirty && this.timer === null)) this.discard();
    });
  }

  private async run() {
    while (this.dirty) {
      this.dirty = false;
      try {
        this.version = await this.options.save(this.getData(), this.version);
      } catch (err) {
        if (this.blocked) return; // porzucony w trakcie zapisu
        this.dirty = true;
        const status = (err as { status?: number }).status ?? 0;
        if (status === 409) {
          this.blocked = true;
          this.options.onStatus('conflict');
        } else if (status === 0 || status === 429 || status >= 500) {
          this.options.onStatus('error');
          this.startTimer(this.options.retryMs ?? 5000);
        } else {
          // Odrzucenie danych (4xx) nie minie samo, więc ponawianie nie ma sensu.
          this.options.onStatus('error', err);
        }
        return;
      }
    }
    if (!this.blocked) this.options.onStatus('saved');
  }

  private startTimer(ms: number) {
    this.clearTimer();
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private clearTimer() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
