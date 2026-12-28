export type AssetCategoryId =
  'it_workstation' | 'it_network' | 'it_peripherals' | 'production' | 'furniture' | 'infrastructure' | 'zones' | 'custom';

export type DeviceStatusId = 'active' | 'repair' | 'spare' | 'decommissioned';
export type CableTypeId = 'lan' | 'fiber' | 'power' | 'hdmi';
export type MapToolId = 'select' | 'pan' | 'wall' | 'room' | 'cable' | 'underlay-move' | 'underlay-scale';
export type CableRoutingMode = 'orthogonal' | 'curved';
export type AlignDirection = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export interface DeviceStatus {
  id: DeviceStatusId;
  name: string;
  color: string;
}

export interface CableTypeDef {
  id: CableTypeId;
  name: string;
  color: string;
  dash: number[];
}

export interface ElementProps {
  employee?: string;
  department?: string;
  model?: string;
  cpuRam?: string;
  serialNumber?: string;
  ipAddress?: string;
  macAddress?: string;
  switchPort?: string;
  status?: DeviceStatusId;
  label?: string;
  borderColor?: string;
  /** Nazwa własnego rodzaju obiektu, np. „Wózek widłowy”. */
  kind?: string;
  /** Emotka własnego obiektu. */
  icon?: string;
  [key: string]: string | number | boolean | null | undefined;
}

export interface AssetDefinition {
  type: string;
  category: AssetCategoryId;
  name: string;
  width: number;
  height: number;
  color: string;
  isITAsset?: boolean;
  /** Początek automatycznego numeru urządzenia, np. `PC` → `PC-01`. */
  serialPrefix?: string;
  resizable?: boolean;
  defaultProps?: ElementProps;
  svg: string;
}

/** Własny rodzaj obiektu na liście. Obiekty na planach mają kopię jego nazwy i koloru. */
export interface CustomAsset {
  id: string;
  name: string;
  width: number;
  height: number;
  color: string;
  /** Sprzęt trafia do ewidencji. */
  isDevice: boolean;
  /** Emotka; pusta oznacza brak. */
  icon: string;
}

export interface MapElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  locked?: boolean;
  props: ElementProps;
}

export interface Cable {
  id: string;
  fromId: string;
  toId: string;
  type: CableTypeId;
  color: string;
  label?: string;
}

/** Piętro na liście wyboru w edytorze. */
export interface FloorRef {
  id: string;
  name: string;
  buildingId: string;
  buildingName: string;
  floorNumber: number;
}

export interface MapData {
  elements: MapElement[];
  cables: Cable[];
}

/** Obraz rzutu leżący pod planem. */
export interface Underlay {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  /** Zmienia się przy każdym wgraniu nowego obrazu. */
  version: string;
}

export interface FloorState extends MapData {
  underlay: Underlay | null;
  /** Znacznik ostatniego zapisu; `null`, gdy piętra jeszcze nie zapisano. */
  savedAt: string | null;
}

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
}

export interface ManagedUser {
  id: number;
  username: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthSessionState {
  authenticated: boolean;
  needsSetup: boolean;
  user: AuthUser | null;
  csrfToken: string | null;
  setupTokenRequired?: boolean;
}

export interface ViewState {
  scale: number;
  panX: number;
  panY: number;
  mouseX: number;
  mouseY: number;
}

export interface ContextMenuPayload {
  clientX: number;
  clientY: number;
  element: MapElement | null;
  cable: Cable | null;
}

export interface FloorPreviewItem {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  c?: string;
  s?: string;
}

export interface FloorSummary {
  id: string;
  buildingId: string;
  name: string;
  floorNumber: number;
  description: string;
  updatedAt: string;
  stats: {
    itAssets: number;
    repair: number;
    cables: number;
  };
  preview: FloorPreviewItem[];
}

export interface BuildingWithFloors {
  id: string;
  name: string;
  address: string;
  description: string;
  floors: FloorSummary[];
}

export interface OverviewResponse {
  summary: {
    buildings: number;
    floors: number;
    itAssets: number;
    repair: number;
    cables: number;
  };
  buildings: BuildingWithFloors[];
}

/** Urządzenie w ewidencji; położenie jest podane tylko na liście ze wszystkich budynków. */
export interface InventoryDevice extends MapElement {
  floorId?: string;
  floorName?: string;
  buildingId?: string;
  buildingName?: string;
}

export interface GlobalSearchResult {
  elementId: string;
  type: string;
  employee: string;
  /** Nazwa stanowiska; dla urządzeń pusta. */
  label: string;
  kind: string;
  color: string;
  icon: string;
  model: string;
  ipAddress: string;
  serialNumber: string;
  floorId: string;
  floorName: string;
  buildingName: string;
}
