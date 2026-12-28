import { useEffect, useState } from 'react';

type Route = { page: 'dashboard' } | { page: 'editor'; floorId: string; focusId?: string };

function parseHash(): Route {
  const [page, floorId, focusId] = location.hash.replace(/^#\/?/, '').split('/');
  if (page !== 'pietro' || !floorId) return { page: 'dashboard' };
  try {
    return {
      page: 'editor',
      floorId: decodeURIComponent(floorId),
      focusId: focusId && decodeURIComponent(focusId)
    };
  } catch {
    return { page: 'dashboard' };
  }
}

/** Adresy w `#`, dzięki czemu działa odświeżanie strony, przycisk „Wstecz” i linki do pięter. */
export function useRoute(): Route {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const update = () => setRoute(parseHash());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}

export function openFloor(floorId: string, focusId?: string) {
  location.hash = `/pietro/${encodeURIComponent(floorId)}${focusId ? `/${encodeURIComponent(focusId)}` : ''}`;
}

export function openDashboard() {
  location.hash = '/';
}
