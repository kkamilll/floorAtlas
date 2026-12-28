import { IS_DEMO } from '../lib/demo';
import type {
  AuthSessionState,
  CustomAsset,
  FloorRef,
  FloorState,
  GlobalSearchResult,
  InventoryDevice,
  ManagedUser,
  MapData,
  OverviewResponse,
  Underlay,
  UserRole
} from '../types/map';

/** Osobny plik, wczytywany tylko w wersji demo. */
const demoBackend = IS_DEMO
  ? Promise.all([import('../demo/backend'), import('../demo/storage')]).then(
      ([{ DemoBackend }, { browserStorage }]) => new DemoBackend(browserStorage())
    )
  : null;

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export function errorMessage(err: unknown, fallback = 'Coś poszło nie tak.'): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

interface BuildingInput {
  name: string;
  address: string;
  description: string;
}

interface FloorInput {
  buildingId: string;
  name: string;
  floorNumber: number;
  description: string;
}

let csrfToken: string | null = null;
let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown
): Promise<T> {
  if (demoBackend) return (await demoBackend).request(method, path, body) as Promise<T>;

  const headers: Record<string, string> = {};
  const isFile = body instanceof Blob;
  if (body !== undefined) headers['Content-Type'] = isFile ? body.type : 'application/json';
  if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined || isFile ? body : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(0, 'Brak połączenia z serwerem.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && csrfToken) {
      csrfToken = null;
      onSessionExpired?.();
    }
    throw new ApiError(res.status, data.error || `Błąd serwera (${res.status}).`);
  }
  return data as T;
}

async function openSession(pending: Promise<AuthSessionState>): Promise<AuthSessionState> {
  const session = await pending;
  csrfToken = session.csrfToken;
  return session;
}

const id = encodeURIComponent;

export const api = {
  // Sesja
  getSession: () => openSession(request('GET', '/auth/me')),
  login: (username: string, password: string) =>
    openSession(request('POST', '/auth/login', { username, password })),
  setupAdmin: (username: string, password: string, setupToken: string) =>
    openSession(request('POST', '/auth/setup', { username, password, setupToken })),
  logout: async () => {
    await request('POST', '/auth/logout');
    csrfToken = null;
  },
  changeOwnPassword: (currentPassword: string, newPassword: string) =>
    request<void>('POST', '/auth/change-password', { currentPassword, newPassword }),

  // Konta
  getUsers: () => request<ManagedUser[]>('GET', '/users'),
  createUser: (input: { username: string; password: string; role: UserRole }) =>
    request<ManagedUser>('POST', '/users', input),
  updateUser: (userId: number, patch: { role?: UserRole; password?: string }) =>
    request<void>('PUT', `/users/${userId}`, patch),
  deleteUser: (userId: number) => request<void>('DELETE', `/users/${userId}`),

  // Budynki
  getOverview: () => request<OverviewResponse>('GET', '/overview'),
  getInventory: () => request<InventoryDevice[]>('GET', '/inventory'),
  /** `types` to typy obiektów, których nazwa pasuje do zapytania. */
  search: (query: string, types: string[]) =>
    request<GlobalSearchResult[]>('GET', `/search?q=${id(query)}&types=${id(types.join())}`),
  createBuilding: (input: BuildingInput) => request<{ id: string }>('POST', '/buildings', input),
  updateBuilding: (buildingId: string, input: BuildingInput) =>
    request<void>('PUT', `/buildings/${id(buildingId)}`, input),
  deleteBuilding: (buildingId: string) => request<void>('DELETE', `/buildings/${id(buildingId)}`),

  // Piętra
  getFloors: () => request<FloorRef[]>('GET', '/floors'),
  createFloor: (input: FloorInput & { cloneFromId?: string }) =>
    request<{ id: string }>('POST', '/floors', input),
  updateFloor: (floorId: string, input: FloorInput) => request<void>('PUT', `/floors/${id(floorId)}`, input),
  deleteFloor: (floorId: string) => request<void>('DELETE', `/floors/${id(floorId)}`),
  getFloorState: (floorId: string) => request<FloorState>('GET', `/floors/${id(floorId)}/state`),
  /** Bez `baseVersion` zapis nadpisuje cudze zmiany. */
  saveFloorState: (floorId: string, data: MapData, baseVersion?: string | null) =>
    request<{ savedAt: string }>('PUT', `/floors/${id(floorId)}/state`, { ...data, baseVersion }),

  // Własne rodzaje obiektów
  getCustomAssets: () => request<CustomAsset[]>('GET', '/custom-assets'),
  createCustomAsset: (input: Omit<CustomAsset, 'id'>) =>
    request<{ id: string }>('POST', '/custom-assets', input),
  updateCustomAsset: (assetId: string, input: Omit<CustomAsset, 'id'>) =>
    request<void>('PUT', `/custom-assets/${id(assetId)}`, input),
  deleteCustomAsset: (assetId: string) => request<void>('DELETE', `/custom-assets/${id(assetId)}`),

  /** Tylko w wersji demo: przywraca przykładowe plany. */
  resetDemo: () => request<void>('POST', '/demo'),

  // Podkład
  underlayImageUrl: async (floorId: string, version: string) =>
    demoBackend
      ? URL.createObjectURL(await (await demoBackend).underlayImage(floorId))
      : `/api/floors/${id(floorId)}/underlay/image?v=${id(version)}`,
  uploadUnderlay: (floorId: string, image: Blob, { x, y, width, height, rotation, opacity }: Omit<Underlay, 'version'>) => {
    const placement = Object.entries({ x, y, width, height, rotation, opacity }).map(([k, v]) => [k, String(v)]);
    return request<Underlay>('PUT', `/floors/${id(floorId)}/underlay/image?${new URLSearchParams(placement)}`, image);
  },
  updateUnderlay: (floorId: string, underlay: Underlay) =>
    request<void>('PUT', `/floors/${id(floorId)}/underlay`, underlay),
  deleteUnderlay: (floorId: string) => request<void>('DELETE', `/floors/${id(floorId)}/underlay`)
};
