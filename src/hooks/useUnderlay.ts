import { useCallback, useEffect, useRef } from 'react';
import { useFeedback } from '../components/ui/Feedback';
import type { OfficeCanvas } from '../engine/OfficeCanvas';
import { boundsOf } from '../engine/geometry';
import type { UnderlayImage } from '../importers/underlayFile';
import { placeUnderlay } from '../lib/underlay';
import { Autosaver } from '../services/Autosaver';
import { api, errorMessage } from '../services/api';
import type { Underlay } from '../types/map';

async function loadImage(floorId: string, version: string): Promise<HTMLImageElement> {
  const image = new Image();
  try {
    image.src = await api.underlayImageUrl(floorId, version);
    await image.decode();
  } catch {
    throw new Error('Nie udało się wczytać podkładu. Odśwież stronę.');
  } finally {
    if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
  }
  return image;
}

/** Wczytuje obraz podkładu otwartego piętra i zapisuje jego położenie. */
export function useUnderlay(
  engine: OfficeCanvas | null,
  floorId: string,
  ready: boolean,
  readOnly: boolean,
  onChange: () => void
) {
  const { toast } = useFeedback();
  const saverRef = useRef<Autosaver<Underlay | null> | null>(null);

  useEffect(() => {
    if (!engine || !ready) return;
    let closed = false;
    const { underlay } = engine;
    if (underlay) {
      loadImage(floorId, underlay.version).then(
        (image) => {
          // W międzyczasie położenie mogło się zmienić, a obraz mógł zostać podmieniony.
          if (!closed && engine.underlay?.version === underlay.version) engine.setUnderlay(engine.underlay, image);
        },
        (err) => !closed && toast(errorMessage(err), 'error')
      );
    }
    if (readOnly) return () => void (closed = true);

    let failed = false;
    const saver = new Autosaver<Underlay | null>({
      version: null,
      getData: () => engine.underlay,
      save: async (data) => {
        if (data) await api.updateUnderlay(floorId, data);
        return '';
      },
      onStatus: (status, rejection) => {
        if (status === 'saving') return;
        // Zapis jest ponawiany co kilka sekund, a komunikat wystarczy raz.
        if (status === 'error' && !failed) toast(`Nie zapisano położenia podkładu. ${errorMessage(rejection, 'Ponawiam…')}`, 'error');
        failed = status === 'error';
      }
    });
    saverRef.current = saver;
    engine.onUnderlayMove = () => {
      saver.schedule();
      onChange();
    };
    return () => {
      closed = true;
      engine.onUnderlayMove = null;
      saverRef.current = null;
      void saver.close();
    };
  }, [engine, floorId, ready, readOnly, onChange, toast]);

  const update = useCallback(
    (underlay: Underlay) => {
      if (!engine) return;
      engine.underlay = underlay;
      engine.scheduleRender();
      saverRef.current?.schedule();
      onChange();
    },
    [engine, onChange]
  );

  const upload = useCallback(
    async ({ blob, aspect }: UnderlayImage) => {
      const saver = saverRef.current;
      if (!engine || !saver) return;
      await saver.flush();
      const saved = await api.uploadUnderlay(
        floorId,
        blob,
        placeUnderlay(aspect, engine.underlay, boundsOf(engine.elements))
      );
      const image = await loadImage(floorId, saved.version);
      // Użytkownik mógł w tym czasie przejść na inne piętro.
      if (saverRef.current !== saver) return;
      engine.setUnderlay(saved, image);
      engine.showUnderlay = true;
      onChange();
    },
    [engine, floorId, onChange]
  );

  const remove = useCallback(async () => {
    const saver = saverRef.current;
    if (!engine || !saver) return;
    await saver.flush();
    await api.deleteUnderlay(floorId);
    if (saverRef.current !== saver) return;
    engine.setUnderlay(null);
    engine.setTool('select');
  }, [engine, floorId]);

  return { update, upload, remove };
}
