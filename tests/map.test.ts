import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { IT_ASSET_TYPES } from '../server/assetTypes.js';
import { ASSET_DEFINITIONS } from '../src/data/assets';
import { DEMO_OFFICE } from '../src/data/demoOffice';
import { MapModel } from '../src/engine/MapModel';
import { boundsOf, elementBounds } from '../src/engine/geometry';
import { inventoryToCSV } from '../src/exporters/csv';
import { slugify } from '../src/exporters/files';
import { findDuplicates } from '../src/lib/duplicates';
import { lastEmoji } from '../src/lib/emoji';
import { normalizeMapData } from '../src/lib/mapData';
import type { InventoryDevice } from '../src/types/map';

test('serwer i frontend tak samo rozumieją, co jest sprzętem IT', () => {
  const frontend = Object.values(ASSET_DEFINITIONS).filter((def) => def.isITAsset);
  assert.deepEqual(frontend.map((def) => def.type).sort(), [...IT_ASSET_TYPES].sort());
});

test('z wpisanego tekstu zostaje ostatnia emotka', () => {
  assert.deepEqual(['🚜🤖', 'abc 1', '⚙️x', '👷🏽‍♀️', ''].map(lastEmoji), ['🤖', '', '⚙️', '👷🏽‍♀️', '']);
});

describe('model mapy', () => {
  let map: MapModel;
  beforeEach(() => {
    map = new MapModel();
  });

  test('nowe urządzenie nie dostaje zmyślonych danych, tylko kolejny numer', () => {
    const first = map.addElement('pc_workstation', 0, 0)!;
    const second = map.addElement('pc_workstation', 200, 0)!;
    assert.deepEqual(first.props, { status: 'active', serialNumber: 'PC-01' });
    assert.equal(second.props.serialNumber, 'PC-02');
    for (const def of Object.values(ASSET_DEFINITIONS).filter((d) => d.isITAsset)) {
      assert.ok(def.serialPrefix, def.type);
    }
  });

  test('stanowiska dostają kolejne numery i stają w równym rzędzie', () => {
    const first = map.addElement('station', 100, 100)!;
    map.updateElement(first.id, {}, { label: 'L2-09', department: 'Linia 2' });
    map.repeatSelected(3, 40, 'x');
    assert.deepEqual(
      map.elements.map((el) => [el.props.label, el.x - first.x, el.y - first.y]),
      [
        ['L2-09', 0, 0],
        ['L2-10', 120, 0],
        ['L2-11', 240, 0],
        ['L2-12', 360, 0]
      ]
    );
    assert.equal(map.elements[3].props.department, 'Linia 2');
    map.undo();
    assert.equal(map.elements.length, 1);
    map.selectElement(map.elements[0].id);
    map.duplicateSelected();
    assert.equal(map.elements[1].props.label, 'L2-10');
    assert.equal(map.addElement('station', 0, 0)!.props.label, 'ST-01');
  });

  test('własny rodzaj: nazwa i kolor zostają w obiekcie, sprzęt trafia do ewidencji', () => {
    const base = { width: 100, height: 40, color: '#b4544f', icon: '⚙️' };
    map.customAssets = [
      { ...base, id: 'a', name: 'Prasa 1', isDevice: false },
      { ...base, id: 'b', name: 'Tablet', isDevice: true }
    ];
    const press = map.addElement('custom:a', 200, 200)!;
    map.duplicateSelected();
    const tablet = map.addElement('custom:b', 0, 0)!;
    map.customAssets = [];
    assert.equal(map.addElement('custom:a', 0, 0), null);

    assert.deepEqual([press.type, press.width, press.height, press.props.borderColor], ['custom_object', 100, 40, '#b4544f']);
    assert.deepEqual(map.elements.map((el) => el.props.label), ['Prasa 1', 'Prasa 2', undefined]);
    assert.equal(tablet.props.serialNumber, 'URZ-01');
    assert.equal(tablet.props.icon, '⚙️');
    assert.match(inventoryToCSV([tablet]), /"Tablet"/);
    assert.equal(normalizeMapData({ elements: map.elements }).elements[2].props.kind, 'Tablet');
  });

  test('cofanie i ponawianie', () => {
    map.addElement('laptop', 100, 100);
    map.addElement('printer', 300, 100);
    map.undo();
    assert.equal(map.elements.length, 1);
    map.redo();
    assert.equal(map.elements.length, 2);
  });

  test('cofanie po zmianie piętra nie przywraca poprzedniego planu', () => {
    map.addElement('laptop', 100, 100);
    map.load([], []);
    map.undo();
    assert.equal(map.elements.length, 0);
    assert.equal(map.canUndo, false);
  });

  test('wpisywanie tekstu w jedno pole to jeden krok historii', () => {
    const el = map.addElement('laptop', 0, 0)!;
    for (const text of ['J', 'Ja', 'Jan']) map.updateElement(el.id, {}, { employee: text });
    map.undo();
    assert.equal(map.elements[0].props.employee ?? '', '');
    assert.equal(map.elements.length, 1);
  });

  test('usunięcie urządzenia usuwa jego kable, a zablokowane zostaje', () => {
    const a = map.addElement('laptop', 0, 0)!;
    const b = map.addElement('network_switch', 300, 0)!;
    map.addCable(a.id, b.id);
    map.addCable(b.id, a.id);
    assert.equal(map.cables.length, 1, 'drugi kabel między tą samą parą jest pomijany');

    map.selectElement(a.id);
    map.toggleLockSelected();
    map.removeSelected();
    assert.equal(map.elements.length, 2);
    map.toggleLockSelected();
    map.removeSelected();
    assert.equal(map.elements.length, 1);
    assert.equal(map.cables.length, 0);
  });

  test('duplikat to nowe urządzenie z własnym numerem i kablami', () => {
    const a = map.addElement('laptop', 0, 0)!;
    const b = map.addElement('network_switch', 300, 0)!;
    map.updateElement(a.id, {}, { ipAddress: '10.0.0.5' });
    map.addCable(a.id, b.id);
    map.selectAll();
    map.duplicateSelected();
    assert.equal(map.elements.length, 4);
    assert.equal(map.cables.length, 2);
    const serials = map.elements.map((el) => el.props.serialNumber);
    assert.equal(new Set(serials).size, 4);
    assert.equal(map.elements.filter((el) => el.props.ipAddress === '10.0.0.5').length, 1);
  });

  test('kopia wklejona na inne piętro zachowuje dane', () => {
    const el = map.addElement('laptop', 0, 0)!;
    map.updateElement(el.id, {}, { ipAddress: '10.0.0.5', serialNumber: 'SN-9' });
    map.copySelected();
    map.load([], []);
    map.pasteClipboard();
    assert.equal(map.elements[0].props.ipAddress, '10.0.0.5');
    assert.equal(map.elements[0].props.serialNumber, 'SN-9');
  });

  test('wklejanie w punkt zachowuje układ grupy', () => {
    map.addRoom(0, 0, 400, 200);
    map.copySelected();
    map.load([], []);
    map.pasteClipboard({ x: 1000, y: 600 });
    assert.deepEqual(boundsOf(map.elements), { minX: 793, minY: 493, maxX: 1207, maxY: 707 });
  });

  test('wyrównanie uwzględnia obrót', () => {
    const a = map.addElement('wall', 200, 200)!;
    const b = map.addElement('laptop', 500, 400)!;
    map.updateElement(a.id, { rotation: 90 });
    map.selectAll();
    map.alignSelected('left');
    assert.ok(Math.abs(elementBounds(a).minX - elementBounds(b).minX) <= 1);
  });

  test('pokój ma cztery ściany o zadanym obrysie', () => {
    map.addRoom(0, 0, 400, 200);
    assert.equal(map.elements.length, 4);
    assert.deepEqual(boundsOf(map.elements), { minX: -7, minY: -7, maxX: 407, maxY: 207 });
  });
});

function laptop(id: string, props = {}, buildingId?: string): InventoryDevice {
  return { id, type: 'laptop', x: 0, y: 0, width: 40, height: 40, rotation: 0, props, buildingId };
}

test('duplikaty: MAC w dowolnym zapisie, IP w obrębie budynku, bez numerów automatycznych', () => {
  const a = laptop('a', { macAddress: 'AA:BB:CC:00:11:22', serialNumber: 'LTP-01' }, 'b1');
  const b = laptop('b', { macAddress: 'aa-bb-cc-00-11-22', serialNumber: 'LTP-01' }, 'b2');
  const c = laptop('c', { ipAddress: '10.0.0.5', serialNumber: 'XYZ9' }, 'b1');
  const d = laptop('d', { ipAddress: ' 10.0.0.5', serialNumber: 'xyz9' }, 'b1');
  const e = laptop('e', { ipAddress: '10.0.0.5', serialNumber: '' }, 'b2');
  const found = findDuplicates([a, b, c, d, e]);
  assert.deepEqual(found.get(a), ['macAddress']);
  assert.deepEqual(found.get(b), ['macAddress']);
  assert.deepEqual(found.get(c), ['serialNumber', 'ipAddress']);
  assert.deepEqual(found.get(d), ['serialNumber', 'ipAddress']);
  assert.equal(found.has(e), false);
});

describe('import i eksport', () => {
  test('przykładowe biuro przechodzi walidację bez strat', () => {
    const result = normalizeMapData(structuredClone(DEMO_OFFICE));
    assert.equal(result.skipped, 0);
    assert.equal(result.elements.length, DEMO_OFFICE.elements.length);
    assert.equal(result.cables.length, DEMO_OFFICE.cables.length);
  });

  test('import pomija śmieci i kable bez końców', () => {
    const laptop = { id: 'a', type: 'laptop', x: 'zle', y: 1e9, props: { status: 'xyz', o: {} } };
    const result = normalizeMapData({
      elements: [laptop, laptop, { id: 'b', type: 'nieznany' }, null],
      cables: [{ id: 'c', fromId: 'a', toId: 'brak' }]
    });
    assert.equal(result.elements.length, 1);
    assert.equal(result.elements[0].x, 0);
    assert.equal(result.elements[0].y, 50000);
    assert.deepEqual(result.elements[0].props, { status: 'active' });
    assert.equal(result.skipped, 4);
    assert.throws(() => normalizeMapData({ foo: 1 }));
  });

  test('CSV neutralizuje formuły i cudzysłowy', () => {
    const [el] = normalizeMapData({
      elements: [{ id: 'a', type: 'laptop', props: { employee: '=1+1', model: 'Dell "X"' } }]
    }).elements;
    const row = inventoryToCSV([el]).split('\r\n')[1];
    assert.ok(row.includes(`"'=1+1"`));
    assert.ok(row.includes('"Dell ""X"""'));
  });

  test('CSV ze wszystkich budynków ma kolumny z miejscem', () => {
    const device = { ...laptop('a'), floorId: 'f1', floorName: 'Parter', buildingName: 'Biurowiec' };
    const [header, row] = inventoryToCSV([device]).split('\r\n');
    assert.ok(header.includes('"Budynek";"Piętro";"Typ"'));
    assert.ok(row.startsWith('"Biurowiec";"Parter"'));
    assert.ok(!inventoryToCSV([laptop('a')]).includes('Budynek'));
  });

  test('nazwy plików bez polskich znaków', () => {
    assert.equal(slugify('Piętro 1 - Łódź'), 'pietro-1-lodz');
    assert.equal(slugify('-'), 'plan');
  });
});
