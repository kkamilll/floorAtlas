import { useCallback, useEffect, useRef, useState } from 'react';
import { useFeedback } from '../components/ui/Feedback';
import type { OfficeCanvas } from '../engine/OfficeCanvas';
import { Autosaver, type SaveStatus } from '../services/Autosaver';
import { api, errorMessage } from '../services/api';

type LoadState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string };

/**
 * Wczytuje piętro do silnika mapy i zapisuje zmiany. Do końca wczytywania edycja jest zablokowana,
 * więc nieudany odczyt nigdy nie nadpisze danych na serwerze.
 */
export function useFloorSync(
  engine: OfficeCanvas | null,
  floorId: string,
  readOnly: boolean,
  onChange: () => void
) {
  const { toast } = useFeedback();
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [attempt, setAttempt] = useState(0);
  const saverRef = useRef<Autosaver | null>(null);

  useEffect(() => {
    if (!engine) return;
    let closed = false;
    let saver: Autosaver | null = null;

    engine.isLocked = true;
    engine.load([], []);
    engine.setUnderlay(null);
    setLoad({ status: 'loading' });
    setSaveStatus('saved');

    const open = async () => {
      // Najpierw dosyłamy zmiany z poprzedniego piętra, żeby odczyt był aktualny.
      await Autosaver.whenIdle();
      const state = await api.getFloorState(floorId);
      if (closed) return;

      engine.load(state.elements, state.cables);
      engine.setUnderlay(state.underlay);
      if (!readOnly) {
        saver = new Autosaver({
          version: state.savedAt,
          getData: () => ({ elements: engine.elements, cables: engine.cables }),
          save: async (data, baseVersion) => (await api.saveFloorState(floorId, data, baseVersion)).savedAt,
          onStatus: (status, rejection) => {
            if (!closed) setSaveStatus(status);
            if (rejection) toast(`Nie zapisano zmian. ${errorMessage(rejection)}`, 'error');
            else if (!closed) return;
            else if (status === 'conflict')
              toast('Ostatnie zmiany przepadły: plan zmienił ktoś inny.', 'error');
            else if (status === 'error') toast('Nie udało się zapisać ostatnich zmian. Ponawiam…', 'error');
          }
        });
        saverRef.current = saver;
        engine.isLocked = false;
      }
      engine.onElementsChange = () => {
        onChange();
        saver?.schedule();
      };
      setLoad({ status: 'ready' });
    };

    open().catch((err) => {
      if (!closed) setLoad({ status: 'error', message: errorMessage(err) });
    });

    return () => {
      closed = true;
      engine.isLocked = true;
      engine.onElementsChange = null;
      saverRef.current = null;
      void saver?.close();
    };
  }, [engine, floorId, readOnly, onChange, toast, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const overwrite = useCallback(() => void saverRef.current?.overwrite(), []);
  return { load, saveStatus, reload, overwrite };
}
