import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { MapModel } from '../src/engine/MapModel';
import { inventoryToCSV } from '../src/exporters/csv';
import { decodeText, parseCSV, readTable } from '../src/importers/table';
import { detectColumns, detectType, planImport, type ImportOptions } from '../src/lib/deviceImport';

const plan = ([headers, ...rows]: string[][], options: Partial<ImportOptions> = {}) =>
  planImport(rows, {
    columns: detectColumns(headers),
    defaultType: 'pc_workstation',
    current: [],
    elsewhere: [],
    ...options
  });

test('CSV: separatory, cudzysłowy, nowe linie w komórce i kodowanie z Excela', () => {
  assert.deepEqual(parseCSV('\uFEFFa;b\r\n"x;1";"y ""z""\nq"'), [
    ['a', 'b'],
    ['x;1', 'y "z"\nq']
  ]);
  assert.deepEqual(parseCSV('a,b\n1,2')[1], ['1', '2']);
  assert.deepEqual(parseCSV('a\tb\n1\t2')[1], ['1', '2']);
  assert.equal(decodeText(new Uint8Array([0xb3, 0xf3, 0x9f]).buffer), 'łóź');
});

test('plik xlsx: nagłówki po polsku, liczby jako tekst, puste wiersze pominięte', async () => {
  const file = new File([fs.readFileSync('tests/fixtures/sprzet.xlsx')], 'sprzet.xlsx');
  const table = await readTable(file);
  assert.equal(table.length, 4);
  const { added, unknownType } = plan(table);
  assert.deepEqual(
    added.map((d) => [d.type, d.props.serialNumber, d.props.status]),
    [
      ['laptop', 'XL-1001', 'active'],
      ['printer', '200345', 'repair'],
      ['pc_workstation', 'XL-1003', 'active']
    ]
  );
  assert.equal(added[0].props.employee, 'Łucja Żak');
  assert.equal(added[0].props.macAddress, 'AA-BB-CC-00-00-01');
  assert.equal(unknownType, 1);
});

test('nieczytelne pliki dają zrozumiały błąd', async () => {
  await assert.rejects(readTable(new File(['x'], 'stary.xls')), /\.xlsx/);
  await assert.rejects(readTable(new File(['to nie zip'], 'zly.xlsx')), /Nie udało się/);
  await assert.rejects(readTable(new File(['Typ;Model'], 'pusty.csv')), /pusty/);
});

test('rozpoznawanie typów', () => {
  for (const [text, type] of [
    ['Laptop + Stacja Dokująca', 'laptop'],
    ['Stacja robocza', 'pc_workstation'],
    ['Przełącznik 24p', 'network_switch'],
    ['Punkt dostępowy', 'wifi_ap'],
    ['Skaner', null],
    ['Skaner kodów', 'barcode_scanner'],
    ['Drukarka etykiet Zebra', 'label_printer'],
    ['', null]
  ] as const) {
    assert.equal(detectType(text), type, text);
  }
});

test('ponowny import aktualizuje, a nie powiela', () => {
  const map = new MapModel();
  const table = [
    ['Typ', 'Pracownik', 'S/N', 'MAC'],
    ['Laptop', 'Anna', 'AB-1', 'AA:BB:CC:00:00:01'],
    ['Laptop', 'Ewa', '', 'AA:BB:CC:00:00:02'],
    ['Laptop', 'Ewa druga', '', 'aa-bb-cc-00-00-02']
  ];
  const first = plan(table);
  assert.equal(first.added.length, 2);
  assert.equal(first.skipped, 1, 'powtórzony MAC w pliku');
  map.importDevices(first.added, first.updated);
  assert.equal(map.elements[1].props.serialNumber, 'LTP-01');

  table[1][1] = 'Anna Nowa';
  table[2][1] = '';
  const second = plan(table.slice(0, 3), { current: map.elements });
  assert.deepEqual([second.added.length, second.updated.length, second.unchanged], [0, 1, 1]);
  map.importDevices(second.added, second.updated);
  assert.deepEqual(
    map.elements.map((el) => el.props.employee),
    ['Anna Nowa', 'Ewa'],
    'pusta komórka nie kasuje danych'
  );

  map.undo();
  assert.equal(map.elements[0].props.employee, 'Anna');
  map.undo();
  assert.equal(map.elements.length, 0);
});

test('własny eksport CSV wczytany z powrotem niczego nie zmienia', () => {
  const map = new MapModel();
  const el = map.addElement('network_switch', 0, 0)!;
  map.updateElement(el.id, {}, { employee: 'Sieć', ipAddress: '10.0.0.1', status: 'spare' });
  const result = plan(parseCSV(inventoryToCSV(map.elements)), { current: map.elements });
  assert.deepEqual([result.added.length, result.updated.length, result.unchanged], [0, 0, 1]);
});

test('sprzęt z innych pięter jest pomijany', () => {
  const table = [
    ['Budynek', 'Piętro', 'Typ', 'Numer seryjny'],
    ['A', 'Parter', 'Laptop', 'SN1'],
    ['A', 'Piętro 1', 'Laptop', 'SN2'],
    ['B', 'Parter', 'Laptop', 'SN3'],
    ['', '', 'Laptop', 'SN4']
  ];
  const elsewhere = [
    { id: 'x', type: 'laptop', x: 0, y: 0, width: 40, height: 40, rotation: 0, props: { serialNumber: 'sn4' } }
  ];
  const result = plan(table, { elsewhere, onlyPlace: { floorName: 'Parter', buildingName: 'A' } });
  assert.deepEqual([result.added.length, result.otherPlace, result.elsewhere], [1, 2, 1]);
});

test('importowane urządzenia stają pod planem i nie nachodzą na siebie', () => {
  const map = new MapModel();
  map.addRoom(0, 0, 400, 200);
  map.importDevices(
    Array.from({ length: 15 }, () => ({ type: 'plotter', props: {} })),
    []
  );
  const devices = map.elements.slice(4);
  assert.ok(devices.every((el) => el.y > 207));
  assert.equal(new Set(devices.map((el) => `${el.x},${el.y}`)).size, 15);
  assert.equal(new Set(devices.map((el) => el.props.serialNumber)).size, 15);
  assert.throws(() => map.importDevices(Array(2500).fill({ type: 'laptop', props: {} }), []), /2500/);
});
