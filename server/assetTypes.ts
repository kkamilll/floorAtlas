/**
 * Typy obiektów liczone jako sprzęt IT w statystykach i wyszukiwarce.
 * Zgodność z definicjami frontendu (`src/data/assets.ts`) pilnuje test `tests/map.test.ts`.
 */
export const IT_ASSET_TYPES: ReadonlySet<string> = new Set([
  'pc_workstation',
  'laptop',
  'dual_monitor',
  'ultrawide_setup',
  'all_in_one',
  'pos_terminal',
  'server_rack',
  'network_switch',
  'router_firewall',
  'patch_panel',
  'nas_storage',
  'wifi_ap',
  'ups_battery',
  'printer',
  'plotter',
  'voip_phone',
  'tv_display',
  'cctv_camera',
  'access_reader',
  'ac_unit',
  'hmi_panel',
  'barcode_scanner',
  'label_printer',
  'custom_device'
]);
