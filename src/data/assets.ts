import type {
  AssetCategoryId,
  AssetDefinition,
  CableTypeDef,
  CableTypeId,
  DeviceStatus,
  DeviceStatusId
} from '../types/map';

export const ASSET_CATEGORIES: Array<{ id: AssetCategoryId; name: string }> = [
  { id: 'it_workstation', name: 'Komputery' },
  { id: 'it_network', name: 'Sieć' },
  { id: 'it_peripherals', name: 'Peryferia' },
  { id: 'production', name: 'Produkcja' },
  { id: 'furniture', name: 'Meble' },
  { id: 'infrastructure', name: 'Budynek' },
  { id: 'zones', name: 'Strefy' },
  { id: 'custom', name: 'Własne' }
];

export const DEVICE_STATUSES: Record<DeviceStatusId, DeviceStatus> = {
  active: { id: 'active', name: 'Aktywny', color: '#4f8a64' },
  repair: { id: 'repair', name: 'W naprawie', color: '#c27a1a' },
  spare: { id: 'spare', name: 'Zapasowy / Magazyn', color: '#4a78a6' },
  decommissioned: {
    id: 'decommissioned',
    name: 'Wycofany',
    color: '#8a939f'
  }
};

export const CABLE_TYPES: Record<CableTypeId, CableTypeDef> = {
  lan: { id: 'lan', name: 'Ethernet RJ45 (LAN)', color: '#2f6ea5', dash: [] },
  fiber: { id: 'fiber', name: 'Światłowód (Fiber)', color: '#8a5a9e', dash: [5, 4] },
  power: { id: 'power', name: 'Zasilanie (230V)', color: '#b4453f', dash: [] },
  hdmi: { id: 'hdmi', name: 'Wideo (HDMI/DP)', color: '#b7791f', dash: [2, 3] }
};

export const ASSET_DEFINITIONS: Record<string, AssetDefinition> = {
  // ==========================================
  // 1. STANOWISKA & KOMPUTERY (6 obiektów)
  // ==========================================
  pc_workstation: {
    type: 'pc_workstation',
    category: 'it_workstation',
    name: 'Komputer Stacjonarny (PC)',
    width: 48,
    height: 44,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'PC',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 48 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="30" height="22" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <rect x="6" y="7" width="24" height="15" rx="1.5" fill="#dfe5ea"/>
      <path d="M9 12h11M9 16h7" stroke="#4a5563" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M18 26v5M12 31h12" stroke="#7b8593" stroke-width="1.8" stroke-linecap="round"/>
      <rect x="8" y="35" width="20" height="5" rx="1.5" fill="#e6e9ed" stroke="#8a939f" stroke-width="1.2"/>
      <rect x="36" y="10" width="9" height="26" rx="2" fill="#ffffff" stroke="#4a5563" stroke-width="1.6"/>
      <circle cx="40.5" cy="15" r="1.5" fill="#7d9cb8"/>
      <path d="M38.5 21h4M38.5 25h4M38.5 29h4" stroke="#8a939f" stroke-width="1.2" stroke-linecap="round"/>
    </svg>`
  },

  laptop: {
    type: 'laptop',
    category: 'it_workstation',
    name: 'Laptop + Stacja Dokująca',
    width: 44,
    height: 36,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'LTP',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 44 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="7" y="4" width="30" height="19" rx="2.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <rect x="10" y="7" width="24" height="13" rx="1" fill="#dfe5ea"/>
      <path d="M14 12h10M14 15.5h6" stroke="#4a5563" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M4 23h36l2 7a2 2 0 01-2 2H4a2 2 0 01-2-2l2-7z" fill="#e6e9ed" stroke="#4a5563" stroke-width="1.5"/>
      <rect x="18" y="27" width="8" height="3" rx="1" fill="#dfe5ea"/>
    </svg>`
  },

  dual_monitor: {
    type: 'dual_monitor',
    category: 'it_workstation',
    name: 'Stanowisko Dual-Monitor',
    width: 64,
    height: 38,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'DUAL',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 64 38" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(-7 16 15)">
        <rect x="3" y="4" width="27" height="18" rx="2.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.7"/>
        <rect x="5.5" y="6.5" width="22" height="13" rx="1" fill="#dfe5ea"/>
        <path d="M8 11h10M8 14.5h6" stroke="#4a5563" stroke-width="1.4" stroke-linecap="round"/>
      </g>
      <g transform="rotate(7 48 15)">
        <rect x="34" y="4" width="27" height="18" rx="2.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.7"/>
        <rect x="36.5" y="6.5" width="22" height="13" rx="1" fill="#dfe5ea"/>
        <path d="M39 11h10M39 14.5h13" stroke="#4a5563" stroke-width="1.4" stroke-linecap="round"/>
      </g>
      <path d="M22 27h20M32 22v5" stroke="#7b8593" stroke-width="2" stroke-linecap="round"/>
      <rect x="20" y="30" width="24" height="5" rx="1.5" fill="#e6e9ed" stroke="#8a939f" stroke-width="1.2"/>
    </svg>`
  },

  ultrawide_setup: {
    type: 'ultrawide_setup',
    category: 'it_workstation',
    name: 'Monitor Ultrawide Curved 38"',
    width: 68,
    height: 36,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'UW',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 68 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 7Q34 13 64 7V23Q34 28 4 23Z" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <path d="M12 14h16M40 14h14M26 18h16" stroke="#4a5563" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M34 25v5M24 30h20" stroke="#7b8593" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  },

  all_in_one: {
    type: 'all_in_one',
    category: 'it_workstation',
    name: 'Komputer All-in-One / iMac',
    width: 46,
    height: 36,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'AIO',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 46 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="5" y="3" width="36" height="22" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <rect x="8" y="6" width="30" height="15" rx="1.5" fill="#dfe5ea"/>
      <circle cx="23" cy="22.8" r="1" fill="#7d9cb8"/>
      <path d="M23 25v6M16 31h14" stroke="#7b8593" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  },

  pos_terminal: {
    type: 'pos_terminal',
    category: 'it_workstation',
    name: 'Terminal Kiosk / Recepcja',
    width: 34,
    height: 34,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'KSK',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="5" y="4" width="24" height="20" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <rect x="8" y="7" width="18" height="14" rx="1.5" fill="#dfe5ea"/>
      <circle cx="17" cy="14" r="3.5" stroke="#7b8593" stroke-width="1.5"/>
      <path d="M12 29h10M17 24v5" stroke="#7b8593" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  },

  // ==========================================
  // 2. SIEĆ & SERWEROWNIA (8 obiektów)
  // ==========================================
  server_rack: {
    type: 'server_rack',
    category: 'it_network',
    name: 'Szafa Serwerowa RACK 42U',
    width: 54,
    height: 54,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'RACK',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 54 54" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="48" height="48" rx="5" fill="#dfe5ea" stroke="#4a5563" stroke-width="2.2"/>
      <rect x="8" y="8" width="38" height="8" rx="1.5" fill="#ffffff" stroke="#b4bcc6"/>
      <circle cx="12" cy="12" r="1.6" fill="#7d9cb8"/><circle cx="16.5" cy="12" r="1.6" fill="#7d9cb8"/>
      <path d="M23 12h18" stroke="#8a939f" stroke-width="1.5" stroke-dasharray="2 2"/>
      <rect x="8" y="19" width="38" height="8" rx="1.5" fill="#ffffff" stroke="#b4bcc6"/>
      <circle cx="12" cy="23" r="1.6" fill="#7d9cb8"/><circle cx="16.5" cy="23" r="1.6" fill="#7d9cb8"/>
      <path d="M23 23h18" stroke="#8a939f" stroke-width="1.5" stroke-dasharray="2 2"/>
      <rect x="8" y="30" width="38" height="8" rx="1.5" fill="#ffffff" stroke="#b4bcc6"/>
      <circle cx="12" cy="34" r="1.6" fill="#7d9cb8"/>
      <path d="M23 34h18" stroke="#8a939f" stroke-width="1.5" stroke-dasharray="2 2"/>
      <rect x="8" y="41" width="38" height="6" rx="1.5" fill="#ffffff" stroke="#b4bcc6"/>
      <circle cx="12" cy="44" r="1.5" fill="#c08a3e"/>
    </svg>`
  },

  network_switch: {
    type: 'network_switch',
    category: 'it_network',
    name: 'Switch Sieciowy PoE+ 48P',
    width: 50,
    height: 28,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'SW-48P',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 50 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="4" width="46" height="20" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <circle cx="7" cy="10" r="1.6" fill="#7d9cb8"/><circle cx="7" cy="17" r="1.6" fill="#7d9cb8"/>
      <line x1="12" y1="6" x2="12" y2="22" stroke="#b4bcc6"/>
      <rect x="15" y="8" width="4" height="4" rx="0.6" fill="#7d9cb8"/><rect x="21" y="8" width="4" height="4" rx="0.6" fill="#7d9cb8"/>
      <rect x="27" y="8" width="4" height="4" rx="0.6" fill="#7d9cb8"/><rect x="33" y="8" width="4" height="4" rx="0.6" fill="#7d9cb8"/>
      <rect x="40" y="8" width="5" height="4" rx="0.6" fill="#7d6a9c"/>
      <rect x="15" y="15" width="4" height="4" rx="0.6" fill="#7d9cb8"/><rect x="21" y="15" width="4" height="4" rx="0.6" fill="#7d9cb8"/>
      <rect x="27" y="15" width="4" height="4" rx="0.6" fill="#7d9cb8"/><rect x="33" y="15" width="4" height="4" rx="0.6" fill="#7d9cb8"/>
      <rect x="40" y="15" width="5" height="4" rx="0.6" fill="#7d6a9c"/>
    </svg>`
  },

  router_firewall: {
    type: 'router_firewall',
    category: 'it_network',
    name: 'Router Brzegowy / Firewall UTM',
    width: 46,
    height: 32,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'FW-UTM',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 46 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="4" width="42" height="24" rx="4" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <path d="M14 16h18M27 11l5 5-5 5M19 11l-5 5 5 5" stroke="#b4544f" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="8" cy="10" r="1.6" fill="#7d9cb8"/>
      <circle cx="8" cy="22" r="1.6" fill="#c08a3e"/>
    </svg>`
  },

  patch_panel: {
    type: 'patch_panel',
    category: 'it_network',
    name: 'Patch Panel 24/48× RJ45/FO',
    width: 48,
    height: 22,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'PP',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 48 22" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="3" width="44" height="16" rx="2.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <path d="M8 9h4v4H8zM15 9h4v4h-4zM22 9h4v4h-4zM29 9h4v4h-4zM36 9h4v4h-4z" fill="#a99bc0"/>
    </svg>`
  },

  nas_storage: {
    type: 'nas_storage',
    category: 'it_network',
    name: 'Macierz Dyskowa NAS / Backup',
    width: 40,
    height: 36,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'NAS',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 40 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="4" width="32" height="28" rx="3.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <rect x="8" y="8" width="5" height="20" rx="1" fill="#e6e9ed" stroke="#4a5563" stroke-width="1.1"/>
      <rect x="15" y="8" width="5" height="20" rx="1" fill="#e6e9ed" stroke="#4a5563" stroke-width="1.1"/>
      <rect x="22" y="8" width="5" height="20" rx="1" fill="#e6e9ed" stroke="#4a5563" stroke-width="1.1"/>
      <circle cx="31.5" cy="12" r="1.6" fill="#7d9cb8"/>
      <circle cx="31.5" cy="18" r="1.6" fill="#7d9cb8"/>
    </svg>`
  },

  wifi_ap: {
    type: 'wifi_ap',
    category: 'it_network',
    name: 'Access Point Wi-Fi 6E',
    width: 34,
    height: 34,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'AP',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="17" cy="17" r="14" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <circle cx="17" cy="17" r="8" stroke="#4a5563" stroke-opacity="0.5" stroke-width="1.3" stroke-dasharray="3 2"/>
      <circle cx="17" cy="17" r="3.5" fill="#7d9cb8"/>
    </svg>`
  },

  lan_wall_socket: {
    type: 'lan_wall_socket',
    category: 'it_network',
    name: 'Gniazdo Ścienne 2×RJ45 + 230V',
    width: 26,
    height: 26,
    color: '#b4bcc6',
    isITAsset: false,
    defaultProps: {
      label: 'G-01',
      patchPort: 'PP-A01',
      switchPort: 'SW1-P01'
    },
    svg: `<svg viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="22" height="22" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <rect x="5.5" y="6" width="5.5" height="5.5" rx="1" fill="#7d9cb8"/>
      <rect x="15" y="6" width="5.5" height="5.5" rx="1" fill="#7d9cb8"/>
      <circle cx="8.5" cy="18" r="2.2" fill="#b4544f"/>
      <circle cx="17.5" cy="18" r="2.2" fill="#b4544f"/>
    </svg>`
  },

  floor_box: {
    type: 'floor_box',
    category: 'it_network',
    name: 'Floorbox Podłogowy (4×LAN + 230V)',
    width: 32,
    height: 32,
    color: '#b4bcc6',
    isITAsset: false,
    defaultProps: {
      label: 'FB-01',
      patchPort: 'PP-B01..04',
      switchPort: 'SW1-P20..23'
    },
    svg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="28" height="28" rx="4" fill="#ffffff" stroke="#4a5563" stroke-width="1.8" stroke-dasharray="4 2"/>
      <rect x="7" y="7" width="7" height="7" rx="1" fill="#7d9cb8"/>
      <rect x="18" y="7" width="7" height="7" rx="1" fill="#7d9cb8"/>
      <rect x="7" y="18" width="7" height="7" rx="1" fill="#b4544f"/>
      <rect x="18" y="18" width="7" height="7" rx="1" fill="#b4544f"/>
    </svg>`
  },

  // ==========================================
  // 3. PERYFERIA & BEZPIECZEŃSTWO (8 obiektów)
  // ==========================================
  printer: {
    type: 'printer',
    category: 'it_peripherals',
    name: 'Drukarka Wielofunkcyjna / MFP',
    width: 46,
    height: 44,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'PRN',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 46 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="13" width="34" height="20" rx="3.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <path d="M13 13V5h20v8" fill="#ffffff" stroke="#7b8593" stroke-width="1.5"/>
      <rect x="13" y="27" width="20" height="11" rx="1.5" fill="#dfe5ea" stroke="#7b8593" stroke-width="1.5"/>
      <path d="M16 32h14M16 35h10" stroke="#7b8593" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="34" cy="18" r="1.8" fill="#7d9cb8"/>
    </svg>`
  },

  plotter: {
    type: 'plotter',
    category: 'it_peripherals',
    name: 'Ploter Wielkoformatowy CAD A0',
    width: 72,
    height: 32,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'PLT',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 72 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="8" width="64" height="16" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <rect x="14" y="4" width="44" height="6" rx="1" fill="#dfe5ea" stroke="#7b8593" stroke-width="1.3"/>
      <rect x="14" y="22" width="44" height="7" rx="1" fill="#f8fafc" fill-opacity="0.12" stroke="#7b8593" stroke-width="1.2"/>
      <circle cx="61" cy="16" r="2" fill="#7d9cb8"/>
    </svg>`
  },

  voip_phone: {
    type: 'voip_phone',
    category: 'it_peripherals',
    name: 'Telefon Biurowy VoIP / SIP',
    width: 28,
    height: 28,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'VOIP',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="22" height="22" rx="3.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <rect x="6" y="6" width="6" height="16" rx="2" fill="#dfe5ea"/>
      <rect x="14.5" y="6" width="7.5" height="6" rx="1" fill="#a99bc0"/>
      <circle cx="16" cy="15.5" r="1" fill="#7b8593"/><circle cx="20" cy="15.5" r="1" fill="#7b8593"/>
      <circle cx="16" cy="19.5" r="1" fill="#7b8593"/><circle cx="20" cy="19.5" r="1" fill="#7b8593"/>
    </svg>`
  },

  tv_display: {
    type: 'tv_display',
    category: 'it_peripherals',
    name: 'Ekran Prezentacyjny TV 75" / VC',
    width: 66,
    height: 20,
    color: '#b4bcc6',
    isITAsset: true,
    resizable: true,
    serialPrefix: 'TV',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 66 20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="5" width="62" height="10" rx="2.5" fill="#dfe5ea" stroke="#4a5563" stroke-width="2"/>
      <line x1="8" y1="10" x2="58" y2="10" stroke="#4a5563" stroke-width="1.6" stroke-linecap="round"/>
      <rect x="27" y="15" width="12" height="3" rx="1" fill="#8a939f"/>
    </svg>`
  },

  cctv_camera: {
    type: 'cctv_camera',
    category: 'it_peripherals',
    name: 'Kamera Monitoringu IP (CCTV)',
    width: 30,
    height: 30,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'CAM',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 30 30" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M15 15L5 4h20L15 15z" fill="#b4544f" fill-opacity="0.2"/>
      <path d="M7 5l8 10 8-10" stroke="#4a5563" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="2 2"/>
      <circle cx="15" cy="19" r="7.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <circle cx="15" cy="19" r="3" fill="#b4544f"/>
    </svg>`
  },

  access_reader: {
    type: 'access_reader',
    category: 'it_peripherals',
    name: 'Czytnik Kart RFID / Kontrola Dostępu',
    width: 24,
    height: 24,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'KD',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="2" width="16" height="20" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <circle cx="12" cy="9" r="3.5" stroke="#4a5563" stroke-width="1.4"/>
      <path d="M8.5 16h7M8.5 18.5h7" stroke="#7b8593" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`
  },

  ups_battery: {
    type: 'ups_battery',
    category: 'it_peripherals',
    name: 'Zasilacz Awaryjny UPS',
    width: 28,
    height: 36,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'UPS',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="2" width="22" height="32" rx="3.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <path d="M15.5 8L11 16h5l-2.5 8 6.5-9h-5l2.5-7z" fill="#c08a3e"/>
      <circle cx="8" cy="29" r="1.5" fill="#7d9cb8"/>
      <path d="M13 29h8" stroke="#7b8593" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`
  },

  ac_unit: {
    type: 'ac_unit',
    category: 'it_peripherals',
    name: 'Klimatyzator (Serwerownia / Biuro)',
    width: 56,
    height: 22,
    color: '#b4bcc6',
    isITAsset: true,
    resizable: true,
    serialPrefix: 'HVAC',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 56 22" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="52" height="14" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.8"/>
      <path d="M8 12h40" stroke="#4a5563" stroke-width="1.4"/>
      <path d="M14 17c0 3-2 4-2 4M28 17v4M42 17c0 3 2 4 2 4" stroke="#4a5563" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`
  },

  // --- PRODUKCJA ---
  station: {
    type: 'station',
    category: 'production',
    name: 'Stanowisko produkcyjne',
    width: 80,
    height: 60,
    color: '#b4bcc6',
    resizable: true,
    defaultProps: { label: 'ST-01', borderColor: '#4a78a6' },
    svg: `<svg viewBox="0 0 80 60" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="76" height="56" rx="3" fill="#e4edf5" stroke="#4a78a6" stroke-width="3"/>
      <circle cx="40" cy="22" r="8" stroke="#4a78a6" stroke-width="3"/>
      <path d="M24 48c0-9 7-14 16-14s16 5 16 14" stroke="#4a78a6" stroke-width="3" stroke-linecap="round"/>
    </svg>`
  },

  production_line: {
    type: 'production_line',
    category: 'production',
    name: 'Linia / taśma (tylko obrys)',
    width: 800,
    height: 60,
    color: '#b4bcc6',
    resizable: true,
    defaultProps: { label: 'Linia' },
    svg: `<svg viewBox="0 0 800 60" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="794" height="54" fill="#eeeeec" stroke="#9a9fa7" stroke-width="4" stroke-dasharray="16 10"/>
    </svg>`
  },

  machine: {
    type: 'machine',
    category: 'production',
    name: 'Maszyna',
    width: 120,
    height: 100,
    color: '#b4bcc6',
    resizable: true,
    defaultProps: { label: 'Maszyna' },
    svg: `<svg viewBox="0 0 120 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="116" height="96" rx="3" fill="#e6e9ed" stroke="#7b8593" stroke-width="2"/>
      <rect x="10" y="10" width="26" height="14" rx="2" fill="#ffffff" stroke="#7b8593" stroke-width="1.5"/>
    </svg>`
  },

  storage_rack: {
    type: 'storage_rack',
    category: 'production',
    name: 'Regał magazynowy',
    width: 160,
    height: 44,
    color: '#b4bcc6',
    resizable: true,
    defaultProps: { label: 'Regał' },
    svg: `<svg viewBox="0 0 160 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="156" height="40" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
      <path d="M54 2v40M106 2v40" stroke="#a8997f" stroke-width="1.5"/>
    </svg>`
  },

  hmi_panel: {
    type: 'hmi_panel',
    category: 'production',
    name: 'Panel operatorski (HMI)',
    width: 36,
    height: 32,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'HMI',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 36 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="32" height="22" rx="2.5" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <rect x="6" y="6" width="16" height="14" rx="1" fill="#dfe5ea"/>
      <circle cx="28" cy="9" r="2" fill="#5d8f6f"/><circle cx="28" cy="16" r="2" fill="#b4544f"/>
      <path d="M18 24v6M11 30h14" stroke="#7b8593" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`
  },

  barcode_scanner: {
    type: 'barcode_scanner',
    category: 'production',
    name: 'Skaner kodów / Kolektor danych',
    width: 28,
    height: 32,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'SKAN',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 28 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="2" width="16" height="28" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <rect x="9" y="6" width="10" height="9" rx="1" fill="#dfe5ea"/>
      <path d="M10 20v6M13 20v6M15.5 20v6M18 20v6" stroke="#4a5563" stroke-width="1.3"/>
    </svg>`
  },

  label_printer: {
    type: 'label_printer',
    category: 'production',
    name: 'Drukarka etykiet',
    width: 36,
    height: 34,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'ETK',
    defaultProps: { status: 'active' },
    svg: `<svg viewBox="0 0 36 34" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="5" width="30" height="18" rx="3" fill="#ffffff" stroke="#4a5563" stroke-width="1.9"/>
      <rect x="10" y="19" width="16" height="12" fill="#ffffff" stroke="#7b8593" stroke-width="1.5"/>
      <path d="M13 23v5M16 23v5M19 23v5M22 23v5" stroke="#4a5563" stroke-width="1.3"/>
    </svg>`
  },

  // ==========================================
  // 4. MEBLE & WYPOSAŻENIE (12 obiektów)
  // ==========================================
  desk_single: {
    type: 'desk_single',
    category: 'furniture',
    name: 'Biurko Pojedyncze',
    width: 100,
    height: 60,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Biurko' },
    svg: `<svg viewBox="0 0 100 60" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="96" height="56" rx="5" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
      <rect x="6" y="6" width="88" height="48" rx="3" fill="#f6f1e7" stroke="#d5c8b1" stroke-width="1"/>
      <circle cx="86" cy="14" r="3" fill="#e4dac8" stroke="#a8997f"/>
    </svg>`
  },

  desk_corner: {
    type: 'desk_corner',
    category: 'furniture',
    name: 'Biurko Narożne (L-Shape)',
    width: 120,
    height: 100,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Biurko L' },
    svg: `<svg viewBox="0 0 120 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 4H116V56H56V96H4V4Z" fill="#efe8db" stroke="#a8997f" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="20" cy="20" r="3.5" fill="#e4dac8" stroke="#a8997f"/>
    </svg>`
  },

  desk_bench_double: {
    type: 'desk_bench_double',
    category: 'furniture',
    name: 'Wyspa Podwójna (Bench 2-os.)',
    width: 110,
    height: 120,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Wyspa 2-os.' },
    svg: `<svg viewBox="0 0 110 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="106" height="116" rx="5" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
      <line x1="4" y1="60" x2="106" y2="60" stroke="#a8997f" stroke-width="2.8"/>
      <circle cx="95" cy="15" r="3" fill="#e4dac8" stroke="#a8997f"/>
      <circle cx="95" cy="105" r="3" fill="#e4dac8" stroke="#a8997f"/>
    </svg>`
  },

  desk_bench_quad: {
    type: 'desk_bench_quad',
    category: 'furniture',
    name: 'Wyspa Poczwórna (Bench 4-os.)',
    width: 210,
    height: 120,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Wyspa 4-os.' },
    svg: `<svg viewBox="0 0 210 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="206" height="116" rx="6" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
      <line x1="4" y1="60" x2="206" y2="60" stroke="#a8997f" stroke-width="3"/>
      <line x1="105" y1="4" x2="105" y2="116" stroke="#c3b393" stroke-width="2"/>
      <rect x="88" y="54" width="34" height="12" rx="3" fill="#f6f1e7" stroke="#a8997f" stroke-width="1.3"/>
    </svg>`
  },

  reception_desk: {
    type: 'reception_desk',
    category: 'furniture',
    name: 'Lada Recepcyjna',
    width: 150,
    height: 70,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Recepcja' },
    svg: `<svg viewBox="0 0 150 70" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 12Q75 -2 144 12V64H118V30Q75 20 32 30V64H6V12Z" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
      <path d="M12 18Q75 6 138 18" stroke="#a8997f" stroke-opacity="0.5" stroke-width="2"/>
    </svg>`
  },

  conf_table: {
    type: 'conf_table',
    category: 'furniture',
    name: 'Stół Konferencyjny (8–10 os.)',
    width: 180,
    height: 90,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Stół Konferencyjny' },
    svg: `<svg viewBox="0 0 180 90" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="174" height="84" rx="22" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
    </svg>`
  },

  round_table: {
    type: 'round_table',
    category: 'furniture',
    name: 'Stolik Okrągły Spotkań (4 os.)',
    width: 76,
    height: 76,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Stolik' },
    svg: `<svg viewBox="0 0 76 76" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="38" cy="38" r="34" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
      <circle cx="38" cy="38" r="6" fill="#f6f1e7" stroke="#a8997f"/>
    </svg>`
  },

  office_chair: {
    type: 'office_chair',
    category: 'furniture',
    name: 'Fotel Biurowy Obrotowy',
    width: 32,
    height: 32,
    color: '#cdbfa5',
    isITAsset: false,
    defaultProps: {},
    svg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="8" width="20" height="18" rx="6" fill="#e4dac8" stroke="#a8997f" stroke-width="1.5"/>
      <path d="M7 10Q16 4 25 10" stroke="#7b8593" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M4 13v8M28 13v8" stroke="#7b8593" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  },

  sofa_lounge: {
    type: 'sofa_lounge',
    category: 'furniture',
    name: 'Sofa 3-osobowa (Chillout / Lobby)',
    width: 120,
    height: 52,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Strefa Relaksu' },
    svg: `<svg viewBox="0 0 120 52" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="114" height="44" rx="8" fill="#efe8db" stroke="#7b8593" stroke-width="2"/>
      <rect x="3" y="4" width="114" height="12" rx="4" fill="#e4dac8" stroke="#7b8593" stroke-width="1.5"/>
      <rect x="3" y="12" width="12" height="36" rx="4" fill="#e4dac8" stroke="#7b8593" stroke-width="1.5"/>
      <rect x="105" y="12" width="12" height="36" rx="4" fill="#e4dac8" stroke="#7b8593" stroke-width="1.5"/>
      <line x1="45" y1="16" x2="45" y2="47" stroke="#a8997f" stroke-width="1.5"/>
      <line x1="75" y1="16" x2="75" y2="47" stroke="#a8997f" stroke-width="1.5"/>
    </svg>`
  },

  cabinet_storage: {
    type: 'cabinet_storage',
    category: 'furniture',
    name: 'Szafa Aktowa / Regał Biurowy',
    width: 80,
    height: 36,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Szafa aktowa' },
    svg: `<svg viewBox="0 0 80 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="76" height="32" rx="3" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
      <line x1="40" y1="2" x2="40" y2="34" stroke="#a8997f" stroke-width="1.6"/>
      <line x1="35" y1="14" x2="35" y2="22" stroke="#7b8593" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="45" y1="14" x2="45" y2="22" stroke="#7b8593" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`
  },

  kitchenette: {
    type: 'kitchenette',
    category: 'furniture',
    name: 'Aneks Kuchenny / Ekspres',
    width: 140,
    height: 50,
    color: '#cdbfa5',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Kuchnia' },
    svg: `<svg viewBox="0 0 140 50" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="136" height="46" rx="4" fill="#efe8db" stroke="#a8997f" stroke-width="2"/>
      <rect x="14" y="10" width="34" height="30" rx="4" fill="#f6f1e7" stroke="#7b8593" stroke-width="1.5"/>
      <circle cx="31" cy="25" r="3" fill="#a8997f"/>
      <rect x="64" y="10" width="26" height="28" rx="3" fill="#f6f1e7" stroke="#4a5563" stroke-width="1.4"/>
      <circle cx="114" cy="18" r="6" stroke="#7b8593" stroke-width="1.5"/>
      <circle cx="114" cy="34" r="6" stroke="#7b8593" stroke-width="1.5"/>
    </svg>`
  },

  plant_pot: {
    type: 'plant_pot',
    category: 'furniture',
    name: 'Roślina Biurowa w Donicy',
    width: 32,
    height: 32,
    color: '#cdbfa5',
    isITAsset: false,
    defaultProps: {},
    svg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="13" fill="#f6f1e7" stroke="#a8997f" stroke-width="1.8"/>
      <circle cx="16" cy="11" r="4.5" fill="#a9c29f" fill-opacity="0.85"/>
      <circle cx="11.5" cy="18" r="4.5" fill="#a9c29f" fill-opacity="0.85"/>
      <circle cx="20.5" cy="18" r="4.5" fill="#a9c29f" fill-opacity="0.85"/>
      <circle cx="16" cy="16" r="2.2" fill="#a9c29f"/>
    </svg>`
  },

  // ==========================================
  // 5. ARCHITEKTURA & PPOŻ (9 obiektów)
  // ==========================================
  wall: {
    type: 'wall',
    category: 'infrastructure',
    name: 'Ściana Murowana / Działowa',
    width: 160,
    height: 14,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: { thickness: 14 },
    svg: `<svg viewBox="0 0 160 14" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="158" height="12" rx="2" fill="#8a939f" stroke="#7b8593" stroke-width="1.5"/>
      <line x1="6" y1="7" x2="154" y2="7" stroke="#ffffff" stroke-opacity="0.2"/>
    </svg>`
  },

  glass_wall: {
    type: 'glass_wall',
    category: 'infrastructure',
    name: 'Ścianka Szklana (Salka / Gabinet)',
    width: 160,
    height: 10,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: {},
    svg: `<svg viewBox="0 0 160 10" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="2" width="158" height="6" rx="1.5" fill="#e3edf4" stroke="#4a5563" stroke-width="1.5"/>
      <line x1="40" y1="1" x2="40" y2="9" stroke="#4a5563" stroke-width="2"/>
      <line x1="80" y1="1" x2="80" y2="9" stroke="#4a5563" stroke-width="2"/>
      <line x1="120" y1="1" x2="120" y2="9" stroke="#4a5563" stroke-width="2"/>
    </svg>`
  },

  door: {
    type: 'door',
    category: 'infrastructure',
    name: 'Drzwi Pojedyncze (90 cm)',
    width: 44,
    height: 44,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: {},
    svg: `<svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 40A36 36 0 0 1 40 4" stroke="#4a5563" stroke-width="1.6" stroke-dasharray="3 3"/>
      <line x1="4" y1="40" x2="4" y2="4" stroke="#7b8593" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="4" cy="40" r="3" fill="#7d9cb8"/>
    </svg>`
  },

  door_double: {
    type: 'door_double',
    category: 'infrastructure',
    name: 'Drzwi Dwuskrzydłowe (160 cm)',
    width: 72,
    height: 40,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: {},
    svg: `<svg viewBox="0 0 72 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 36A32 32 0 0 1 36 4" stroke="#4a5563" stroke-width="1.5" stroke-dasharray="3 3"/>
      <path d="M68 36A32 32 0 0 0 36 4" stroke="#4a5563" stroke-width="1.5" stroke-dasharray="3 3"/>
      <line x1="4" y1="36" x2="4" y2="4" stroke="#7b8593" stroke-width="3" stroke-linecap="round"/>
      <line x1="68" y1="36" x2="68" y2="4" stroke="#7b8593" stroke-width="3" stroke-linecap="round"/>
    </svg>`
  },

  window_elem: {
    type: 'window_elem',
    category: 'infrastructure',
    name: 'Okno Elewacyjne',
    width: 120,
    height: 14,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: {},
    svg: `<svg viewBox="0 0 120 14" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="118" height="12" fill="#e3edf4" stroke="#4a5563" stroke-width="1.6"/>
      <line x1="2" y1="5.5" x2="118" y2="5.5" stroke="#4a5563" stroke-width="1.2"/>
      <line x1="2" y1="8.5" x2="118" y2="8.5" stroke="#4a5563" stroke-width="1.2"/>
    </svg>`
  },

  pillar_column: {
    type: 'pillar_column',
    category: 'infrastructure',
    name: 'Słup Konstrukcyjny (Żelbet)',
    width: 28,
    height: 28,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: {},
    svg: `<svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="24" height="24" rx="2" fill="#8a939f" stroke="#7b8593" stroke-width="2"/>
      <path d="M4 24L24 4M4 4l20 20" stroke="#7b8593" stroke-width="1.2"/>
    </svg>`
  },

  stairs: {
    type: 'stairs',
    category: 'infrastructure',
    name: 'Klatka Schodowa',
    width: 110,
    height: 64,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Schody' },
    svg: `<svg viewBox="0 0 110 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="106" height="60" rx="3" fill="#ffffff" stroke="#7b8593" stroke-width="2"/>
      <path d="M18 2v60M34 2v60M50 2v60M66 2v60M82 2v60M96 2v60" stroke="#8a939f" stroke-width="1.5"/>
      <path d="M12 32h78M78 23l12 9-12 9" stroke="#4a5563" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`
  },

  elevator: {
    type: 'elevator',
    category: 'infrastructure',
    name: 'Szyb Windowy / Winda',
    width: 72,
    height: 72,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: { label: 'Winda' },
    svg: `<svg viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="3" width="66" height="66" rx="4" fill="#ffffff" stroke="#7b8593" stroke-width="2.5"/>
      <rect x="10" y="10" width="52" height="52" rx="2" fill="#ffffff" stroke="#8a939f" stroke-width="1.5"/>
      <path d="M10 10l52 52M62 10L10 62" stroke="#8a939f" stroke-width="1.2"/>
      <line x1="22" y1="69" x2="50" y2="69" stroke="#4a5563" stroke-width="3.5"/>
    </svg>`
  },

  fire_extinguisher: {
    type: 'fire_extinguisher',
    category: 'infrastructure',
    name: 'Punkt PPOŻ / Hydrant / Gaśnica',
    width: 26,
    height: 26,
    color: '#b4bcc6',
    isITAsset: false,
    defaultProps: { label: 'PPOŻ' },
    svg: `<svg viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="22" height="22" rx="4" fill="#f6e3e1" stroke="#4a5563" stroke-width="1.8"/>
      <rect x="9.5" y="8" width="7" height="12" rx="2.5" fill="#b4544f"/>
      <path d="M11 8V5h5M13 6.5h4" stroke="#b4544f" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`
  },

  // ==========================================
  // 6. STREFY & NOTATKI (2 obiekty)
  // ==========================================
  zone: {
    type: 'zone',
    category: 'zones',
    name: 'Strefa / Dział Biura (z m²)',
    width: 240,
    height: 180,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: {
      label: 'Strefa / Dział',
      borderColor: '#4f8a64'
    },
    svg: `<svg viewBox="0 0 240 180" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="4" width="232" height="172" rx="10" fill="#edf3ef" stroke="#4a5563" stroke-width="3" stroke-dasharray="9 6"/>
      <rect x="16" y="16" width="118" height="26" rx="6" fill="#7d9cb8"/>
      <text x="75" y="33" font-size="13" font-weight="bold" fill="#ffffff" text-anchor="middle" font-family="sans-serif">STREFA · m²</text>
    </svg>`
  },

  text_note: {
    type: 'text_note',
    category: 'zones',
    name: 'Notatka / Etykieta na Mapie',
    width: 160,
    height: 44,
    color: '#b4bcc6',
    isITAsset: false,
    resizable: true,
    defaultProps: {
      label: 'Notatka techniczna',
      borderColor: '#b7853a'
    },
    svg: `<svg viewBox="0 0 160 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="154" height="36" rx="7" fill="#ffffff" stroke="#4a5563" stroke-width="2.2"/>
      <line x1="14" y1="17" x2="110" y2="17" stroke="#7b8593" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="14" y1="27" x2="76" y2="27" stroke="#7b8593" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  },

  // --- WŁASNE RODZAJE: nazwę, kolor i wymiary mają zapisane w obiekcie ---
  custom_object: {
    type: 'custom_object',
    category: 'custom',
    name: 'Własny obiekt',
    width: 80,
    height: 60,
    color: '#b4bcc6',
    resizable: true,
    svg: ''
  },

  custom_device: {
    type: 'custom_device',
    category: 'custom',
    name: 'Własne urządzenie',
    width: 40,
    height: 40,
    color: '#b4bcc6',
    isITAsset: true,
    serialPrefix: 'URZ',
    resizable: true,
    defaultProps: { status: 'active' },
    svg: ''
  }
};
