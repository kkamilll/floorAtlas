import { FileImage, LoaderCircle, Move, RotateCw, Ruler, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { OfficeCanvas } from '../../engine/OfficeCanvas';
import { PIXELS_PER_METER } from '../../engine/geometry';
import type { useUnderlay } from '../../hooks/useUnderlay';
import { openUnderlayFile, type UnderlayFile } from '../../importers/underlayFile';
import { scaleBySegment, scaleToWidth } from '../../lib/underlay';
import { errorMessage } from '../../services/api';
import { useFeedback } from '../ui/Feedback';
import { NumberField } from './NumberField';

interface UnderlayPanelProps {
  engine: OfficeCanvas;
  actions: ReturnType<typeof useUnderlay>;
  /** Plik upuszczony na mapę, zanim panel się otworzył. */
  droppedFile: File | null;
  onDropHandled: () => void;
  onChange: () => void;
  onClose: () => void;
}

/** Rzut z PDF lub obrazu, po którym rysuje się plan: wczytanie, skala i położenie. */
export function UnderlayPanel({
  engine,
  actions,
  droppedFile,
  onDropHandled,
  onChange,
  onClose
}: UnderlayPanelProps) {
  const { confirm, toast } = useFeedback();
  const [source, setSource] = useState<UnderlayFile | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [meters, setMeters] = useState('');
  const mounted = useRef(true);
  const { underlay, measure, currentTool } = engine;
  const { upload, update, remove } = actions;
  // Przy zaznaczaniu odcinka panel jest mały, żeby nie zasłaniał rzutu.
  const scaling = underlay !== null && currentTool === 'underlay-scale';

  const attempt = useCallback(
    async (action: () => unknown) => {
      setBusy(true);
      try {
        await action();
      } catch (err) {
        toast(errorMessage(err), 'error');
      } finally {
        setBusy(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => () => source?.close(), [source]);

  const loadPage = useCallback(
    async (file: UnderlayFile, number: number) => {
      const isFirst = !engine.underlay;
      await upload(await file.render(number));
      if (!mounted.current || !isFirst || !engine.underlay) return;
      engine.fitToContent(true);
      engine.setTool('underlay-scale');
    },
    [engine, upload]
  );

  const openFile = useCallback(
    (file: File) =>
      attempt(async () => {
        setSource(null);
        const opened = await openUnderlayFile(file);
        if (opened.pages > 1 && mounted.current) {
          setPage(1);
          setSource(opened);
          return;
        }
        try {
          await loadPage(opened, 1);
        } finally {
          opened.close();
        }
      }),
    [attempt, loadPage]
  );

  useEffect(() => {
    if (!droppedFile) return;
    onDropHandled();
    void openFile(droppedFile);
  }, [droppedFile, onDropHandled, openFile]);

  const applyScale = () =>
    attempt(() => {
      const length = Number(meters.replace(',', '.'));
      if (!(length > 0)) throw new Error('Podaj długość odcinka w metrach.');
      update(scaleBySegment(underlay!, measure!.from, measure!.to, length));
      setMeters('');
      engine.setTool('select');
      engine.fitToContent(true);
      toast('Skala ustawiona. Możesz rysować po rzucie.');
    });

  const removeUnderlay = async () => {
    const ok = await confirm({
      title: 'Usunąć podkład?',
      message: 'Zniknie tylko obraz rzutu. Narysowany plan zostanie. Tego nie cofniesz skrótem Ctrl+Z.',
      confirmLabel: 'Usuń',
      danger: true
    });
    if (ok) void attempt(remove);
  };

  const toggleTool = (tool: 'underlay-move' | 'underlay-scale') =>
    engine.setTool(currentTool === tool ? 'select' : tool);

  return (
    <aside className="underlay-panel" aria-label="Podkład">
      <header>
        <h2>Podkład</h2>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Zamknij panel podkładu">
          <X size={16} />
        </button>
      </header>

      {!underlay && !source && (
        <p>Wczytaj rzut z PDF, skanu lub zdjęcia i narysuj plan po nim. Możesz też upuścić plik na mapę.</p>
      )}

      {source && (
        <div className="field-row underlay-pages">
          <NumberField
            label={`Strona (1–${source.pages})`}
            value={page}
            min={1}
            max={source.pages}
            step={1}
            disabled={busy}
            onCommit={(n) => setPage(Math.round(n))}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() =>
              attempt(async () => {
                await loadPage(source, page);
                setSource(null);
              })
            }
          >
            Wczytaj stronę
          </button>
        </div>
      )}

      {underlay && !source && (
        <fieldset disabled={busy}>
          {scaling ? (
            measure?.done ? (
              <form
                className="underlay-scale"
                onSubmit={(e) => {
                  e.preventDefault();
                  void applyScale();
                }}
              >
                <label className="field">
                  Długość odcinka (m)
                  <input
                    className="input"
                    inputMode="decimal"
                    autoFocus
                    placeholder="np. 24,5"
                    value={meters}
                    onChange={(e) => setMeters(e.target.value)}
                  />
                </label>
                <div className="button-row">
                  <button type="submit" className="btn btn-primary">
                    Ustaw skalę
                  </button>
                  <button type="button" className="btn" onClick={() => engine.setTool('underlay-scale')}>
                    Zaznacz ponownie
                  </button>
                </div>
              </form>
            ) : (
              <p>
                Kliknij na rzucie dwa końce odcinka o znanej długości, np. zwymiarowanej ściany. Im dłuższy
                odcinek, tym dokładniejsza skala. Kółko myszy przybliża, <kbd>Esc</kbd> kończy.
              </p>
            )
          ) : (
            <div className="button-row">
              <button type="button" className="btn" onClick={() => toggleTool('underlay-scale')}>
                <Ruler size={16} /> Zmień skalę
              </button>
              <button
                type="button"
                className={`btn${currentTool === 'underlay-move' ? ' active' : ''}`}
                aria-pressed={currentTool === 'underlay-move'}
                onClick={() => toggleTool('underlay-move')}
              >
                <Move size={16} /> Przesuń
              </button>
            </div>
          )}

          {!scaling && (
            <>
              <label className="field">
                Widoczność ({Math.round(underlay.opacity * 100)}%)
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={underlay.opacity}
                  onChange={(e) => update({ ...underlay, opacity: Number(e.target.value) })}
                />
              </label>
              <div className="field-row underlay-size">
                <NumberField
                  label="Szerokość (m)"
                  value={Number((underlay.width / PIXELS_PER_METER).toFixed(2))}
                  min={0.5}
                  max={1000}
                  step={0.5}
                  disabled={busy}
                  onCommit={(n) => attempt(() => update(scaleToWidth(underlay, n)))}
                />
                <NumberField
                  label="Obrót (°)"
                  value={underlay.rotation}
                  min={-360}
                  max={360}
                  step={0.5}
                  disabled={busy}
                  onCommit={(rotation) => update({ ...underlay, rotation })}
                />
                <button
                  type="button"
                  className="btn-icon"
                  title="Obróć podkład o 90°"
                  aria-label="Obróć podkład o 90°"
                  onClick={() => update({ ...underlay, rotation: (underlay.rotation + 90) % 360 })}
                >
                  <RotateCw size={16} />
                </button>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={engine.showUnderlay}
                  onChange={(e) => {
                    engine.showUnderlay = e.target.checked;
                    engine.render();
                    onChange();
                  }}
                />
                Pokazuj na mapie i w eksporcie
              </label>
            </>
          )}
        </fieldset>
      )}

      {!scaling && (
        <div className="button-row">
          <label className={`btn file-button${underlay || source ? '' : ' btn-primary'}`} aria-disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <FileImage size={16} />}
            {busy ? 'Wczytuję…' : underlay || source ? 'Zmień plik' : 'Wybierz plik'}
            <input
              type="file"
              className="visually-hidden"
              aria-label="Plik z rzutem"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void openFile(file);
              }}
            />
          </label>
          {underlay && (
            <button type="button" className="btn danger" disabled={busy} onClick={removeUnderlay}>
              <Trash2 size={16} /> Usuń
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
