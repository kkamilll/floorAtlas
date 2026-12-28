import { buildInventory, buildOverview, searchFloors, type StoredElement } from '../../server/overviewData';
import { DEMO_OFFICE } from '../data/demoOffice';
import { createDemoPlant } from '../data/demoPlant';
import type { AuthSessionState, CustomAsset, MapData, Underlay } from '../types/map';
import type { DemoStorage } from './storage';

interface DemoFloor {
  id: string;
  buildingId: string;
  name: string;
  floorNumber: number;
  description: string;
  updatedAt: string;
  savedAt: string | null;
  plan: MapData;
  underlay: Underlay | null;
}

interface DemoData {
  buildings: Array<{ id: string; name: string; address: string; description: string }>;
  floors: DemoFloor[];
  customAssets: CustomAsset[];
}

class DemoError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

const SESSION: AuthSessionState = {
  authenticated: true,
  needsSetup: false,
  user: { id: 1, username: 'Demo', role: 'admin' },
  csrfToken: null
};

const imageKey = (floorId: string) => `underlay:${floorId}`;

function newId(prefix: string): string {
  return `${prefix}_${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function initialData(): DemoData {
  const now = new Date().toISOString();
  const floor = (id: string, buildingId: string, name: string, plan: MapData): DemoFloor => ({
    id,
    buildingId,
    name,
    floorNumber: 0,
    description: '',
    updatedAt: now,
    savedAt: now,
    plan,
    underlay: null
  });
  return {
    buildings: [
      { id: 'plant', name: 'Zakład produkcyjny', address: 'przykład', description: '' },
      { id: 'office', name: 'Biuro', address: 'przykład', description: '' }
    ],
    floors: [
      floor('plant_hall', 'plant', 'Hala 1', createDemoPlant()),
      floor('office_ground', 'office', 'Parter', DEMO_OFFICE)
    ],
    customAssets: [
      { id: 'forklift', name: 'Wózek widłowy', width: 110, height: 64, color: '#b7853a', isDevice: false, icon: '🚜' }
    ]
  };
}

/** Odpowiada na te same zapytania co serwer, ale dane trzyma w przeglądarce. */
export class DemoBackend {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly storage: DemoStorage) {}

  /** Zapytania idą po kolei, żeby jeden zapis nie nadpisał drugiego. */
  request(method: string, path: string, body?: unknown): Promise<unknown> {
    const run = this.queue.then(() => this.handle(method, path, body));
    this.queue = run.catch(() => undefined);
    return run;
  }

  async underlayImage(floorId: string): Promise<Blob> {
    const image = await this.storage.get<Blob>(imageKey(floorId));
    if (!image) throw new DemoError(404, 'To piętro nie ma podkładu.');
    return image;
  }

  private async handle(method: string, path: string, body: unknown): Promise<unknown> {
    const url = new URL(path, 'http://demo');
    const [resource, id = '', part, detail] = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    let stored = await this.storage.get<DemoData>('data');
    if (!stored) {
      // Od razu do pamięci: przykłady tworzone przy każdym zapytaniu miałyby za każdym razem inną wersję.
      stored = initialData();
      await this.storage.set('data', stored);
    }
    const data = stored;
    const input = body as Record<string, never>;
    const save = async <T>(answer: T) => {
      await this.storage.set('data', data);
      return answer;
    };
    const findFloor = (floorId = id) => {
      const floor = data.floors.find((f) => f.id === floorId);
      if (!floor) throw new DemoError(404, 'To piętro nie istnieje lub zostało usunięte.');
      return floor;
    };
    const summaries = () =>
      data.floors
        .toSorted((a, b) => a.floorNumber - b.floorNumber)
        .map(({ plan, savedAt: _savedAt, underlay: _underlay, ...floor }) => ({
          ...floor,
          elements: plan.elements as StoredElement[],
          cableCount: plan.cables.length
        }));

    switch (`${method} ${resource}${id && resource !== 'auth' ? '/:id' : ''}${part ? `/${part}` : ''}${detail ? `/${detail}` : ''}`) {
      case 'GET auth':
        return SESSION;
      case 'GET overview':
        return buildOverview(data.buildings, summaries());
      case 'GET inventory':
        return buildInventory(data.buildings, summaries());
      case 'GET search': {
        const types = new Set((url.searchParams.get('types') ?? '').split(','));
        return searchFloors(data.buildings, summaries(), url.searchParams.get('q') ?? '', types);
      }

      case 'POST buildings': {
        const building = { ...(input as unknown as DemoData['buildings'][0]), id: newId('bld') };
        data.buildings.push(building);
        return save({ id: building.id });
      }
      case 'PUT buildings/:id':
        data.buildings = data.buildings.map((b) => (b.id === id ? { ...b, ...input } : b));
        return save({ success: true });
      case 'DELETE buildings/:id':
        if (data.buildings.length <= 1) throw new DemoError(400, 'Nie można usunąć ostatniego budynku.');
        for (const f of data.floors.filter((f) => f.buildingId === id)) await this.storage.delete(imageKey(f.id));
        data.buildings = data.buildings.filter((b) => b.id !== id);
        data.floors = data.floors.filter((f) => f.buildingId !== id);
        return save({ success: true });

      case 'GET floors':
        return data.floors.map(({ id: floorId, name, buildingId, floorNumber }) => ({
          id: floorId,
          name,
          buildingId,
          buildingName: data.buildings.find((b) => b.id === buildingId)?.name ?? '',
          floorNumber
        }));
      case 'POST floors': {
        const { cloneFromId, ...fields } = input as unknown as Pick<
          DemoFloor,
          'buildingId' | 'name' | 'floorNumber' | 'description'
        > & { cloneFromId?: string };
        const source = cloneFromId ? findFloor(cloneFromId) : null;
        const floor: DemoFloor = {
          ...fields,
          id: newId('floor'),
          updatedAt: new Date().toISOString(),
          savedAt: null,
          plan: structuredClone(source?.plan ?? { elements: [], cables: [] }),
          underlay: source?.underlay ?? null
        };
        if (source?.underlay) await this.storage.set(imageKey(floor.id), await this.underlayImage(source.id));
        data.floors.push(floor);
        return save({ id: floor.id });
      }
      case 'PUT floors/:id':
        Object.assign(findFloor(), input);
        return save({ success: true });
      case 'DELETE floors/:id':
        data.floors = data.floors.filter((f) => f.id !== id);
        await this.storage.delete(imageKey(id));
        return save({ success: true });

      case 'GET floors/:id/state': {
        const { plan, savedAt, underlay } = findFloor();
        return { ...plan, savedAt, underlay };
      }
      case 'PUT floors/:id/state': {
        const floor = findFloor();
        const { baseVersion, elements, cables } = input as unknown as MapData & { baseVersion?: string | null };
        // Drugie okno z tym samym planem też mogło go zmienić.
        if (baseVersion !== undefined && baseVersion !== floor.savedAt) {
          throw new DemoError(409, 'Ten rzut został w międzyczasie zmieniony w innym oknie.');
        }
        const previous = floor.savedAt ? Date.parse(floor.savedAt) + 1 : 0;
        floor.savedAt = floor.updatedAt = new Date(Math.max(Date.now(), previous)).toISOString();
        floor.plan = { elements, cables };
        return save({ savedAt: floor.savedAt });
      }

      case 'PUT floors/:id/underlay/image': {
        const floor = findFloor();
        const placement = Object.fromEntries([...url.searchParams].map(([key, value]) => [key, Number(value)]));
        floor.underlay = { ...(placement as unknown as Underlay), version: newId('img') };
        await this.storage.set(imageKey(id), body);
        return save(floor.underlay);
      }
      case 'PUT floors/:id/underlay': {
        const floor = findFloor();
        if (!floor.underlay) throw new DemoError(404, 'Podkład został w międzyczasie usunięty.');
        floor.underlay = { ...(input as unknown as Underlay), version: floor.underlay.version };
        return save({ success: true });
      }
      case 'DELETE floors/:id/underlay':
        findFloor().underlay = null;
        await this.storage.delete(imageKey(id));
        return save({ success: true });

      case 'GET custom-assets':
        return data.customAssets.toSorted((a, b) => a.name.localeCompare(b.name, 'pl', { numeric: true }));
      case 'POST custom-assets':
      case 'PUT custom-assets/:id': {
        const asset = { ...(input as unknown as CustomAsset), id: id || newId('own') };
        asset.name = asset.name.trim();
        if (!asset.name) throw new DemoError(400, 'Podaj nazwę obiektu.');
        const others = data.customAssets.filter((a) => a.id !== id);
        if (others.some((a) => a.name.toLowerCase() === asset.name.toLowerCase())) {
          throw new DemoError(409, `Obiekt „${asset.name}” już jest na liście.`);
        }
        data.customAssets = [...others, asset];
        return save({ id: asset.id });
      }
      case 'DELETE custom-assets/:id':
        data.customAssets = data.customAssets.filter((a) => a.id !== id);
        return save({ success: true });

      case 'POST demo': {
        for (const f of data.floors) await this.storage.delete(imageKey(f.id));
        await this.storage.delete('data');
        return { success: true };
      }
      default:
        throw new DemoError(404, 'Ta funkcja nie działa w wersji demo.');
    }
  }
}
