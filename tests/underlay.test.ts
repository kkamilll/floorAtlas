import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeUnderlay, scaleBySegment, scaleToWidth } from '../src/lib/underlay';

const base = { x: 100, y: 50, width: 1000, height: 500, rotation: 0, opacity: 0.5, version: 'v1' };

test('skala z odcinka: pierwszy punkt zostaje, drugi trafia na podaną odległość', () => {
  // Odcinek 250 jednostek ma mieć 25 m, czyli 1000 jednostek.
  for (const rotation of [0, 90, 30]) {
    const from = { x: 200, y: 150 };
    const scaled = scaleBySegment({ ...base, rotation }, from, { x: 350, y: 350 }, 25);
    assert.deepEqual([scaled.width, scaled.height, scaled.rotation], [4000, 2000, rotation]);
    // Środek obrazu oddala się od nieruchomego punktu tyle razy, ile rośnie obraz.
    assert.deepEqual(
      [scaled.x + scaled.width / 2 - from.x, scaled.y + scaled.height / 2 - from.y],
      [(600 - from.x) * 4, (300 - from.y) * 4]
    );
  }
});

test('niemożliwa skala jest odrzucana', () => {
  assert.throws(() => scaleToWidth(base, 5000), /najwyżej 1000 m/);
  assert.throws(() => scaleBySegment(base, { x: 1, y: 1 }, { x: 1, y: 1 }, 10), /Sprawdź/);
});

test('nowa wersja rysunku trafia w miejsce poprzedniej', () => {
  assert.deepEqual(placeUnderlay(4, { ...base, rotation: 90 }, null), {
    x: 100,
    y: 50,
    width: 1000,
    height: 250,
    rotation: 90,
    opacity: 0.5
  });
  const first = placeUnderlay(2, null, { minX: -40, minY: 80, maxX: 760, maxY: 400 });
  assert.deepEqual([first.x, first.y, first.width, first.height], [-40, 80, 800, 400]);
});
