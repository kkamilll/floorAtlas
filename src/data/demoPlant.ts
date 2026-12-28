import type { ElementProps, MapData, MapElement } from '../types/map';
import { SWATCHES } from '../lib/colors';

const [GREEN, BLUE, , PURPLE, AMBER] = SWATCHES;

/** Przykładowa hala produkcyjna 80 × 45 m. */
export function createDemoPlant(): MapData {
  const elements: MapElement[] = [];
  const add = (type: string, x: number, y: number, width: number, height: number, props: ElementProps = {}) =>
    elements.push({ id: `plant_${elements.length}`, type, x, y, width, height, rotation: 0, props });
  const W = 3200;
  const H = 1800;

  add('zone', 40, 40, 2200, 1720, { label: 'Produkcja', borderColor: BLUE });
  add('zone', 2300, 40, 860, 1720, { label: 'Magazyn', borderColor: AMBER });
  add('wall', 0, 0, W + 14, 14);
  add('wall', 0, H, W + 14, 14);
  add('wall', 0, 0, 14, H);
  add('wall', W, 0, 14, H);

  [BLUE, GREEN, PURPLE].forEach((borderColor, line) => {
    const y = 330 + line * 520;
    const department = `Linia ${line + 1}`;
    add('production_line', 160, y, 1960, 80, { label: department });
    for (let i = 0; i < 9; i++) {
      for (const side of [0, 1]) {
        const label = `L${line + 1}-${String(i * 2 + side + 1).padStart(2, '0')}`;
        add('station', 180 + i * 214, y + (side ? 110 : -100), 110, 70, { label, department, borderColor });
      }
    }
    add('hmi_panel', 2140, y + 20, 48, 42, {
      status: line === 1 ? 'repair' : 'active',
      serialNumber: `HMI-0${line + 1}`,
      ipAddress: `10.0.${line + 1}.10`,
      department
    });
  });
  for (let i = 0; i < 6; i++) add('storage_rack', 2420, 180 + i * 240, 620, 60, { label: `Regał ${i + 1}` });
  add('custom_object', 2440, 1600, 110, 64, { kind: 'Wózek widłowy', label: 'Wózek 1', icon: '🚜', borderColor: AMBER });
  add('custom_object', 2580, 1600, 110, 64, { kind: 'Wózek widłowy', label: 'Wózek 2', icon: '🚜', borderColor: AMBER });
  add('label_printer', 2800, 1610, 54, 51, { status: 'active', serialNumber: 'ETK-01', ipAddress: '10.0.9.20' });
  return { elements, cables: [] };
}
