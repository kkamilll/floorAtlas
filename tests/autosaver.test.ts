import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { Autosaver, type SaveStatus } from '../src/services/Autosaver';
import type { MapData } from '../src/types/map';

const dataWith = (n: number): MapData => ({ elements: Array(n).fill({}), cables: [] });

function setup(save: (data: MapData, base: string | null | undefined) => Promise<string>) {
  const statuses: SaveStatus[] = [];
  const state = { data: dataWith(1) };
  const saver = new Autosaver({
    version: null,
    getData: () => state.data,
    save,
    onStatus: (s) => statuses.push(s),
    delayMs: 5,
    retryMs: 10
  });
  return { saver, state, statuses };
}

afterEach(() => Autosaver.discardAll());

test('kolejne zapisy idą po sobie i niosą wersję z poprzedniego', async () => {
  const bases: unknown[] = [];
  let parallel = 0;
  const { saver, statuses } = setup(async (_data, base) => {
    assert.equal(++parallel, 1);
    bases.push(base);
    await sleep(15);
    parallel--;
    return `v${bases.length}`;
  });
  saver.schedule();
  await sleep(10); // pierwszy zapis w toku
  saver.schedule();
  await Autosaver.whenIdle();
  assert.deepEqual(bases, [null, 'v1']);
  assert.equal(statuses.at(-1), 'saved');
  assert.equal(Autosaver.hasUnsavedChanges, false);
});

test('awaria sieci jest ponawiana', async () => {
  let calls = 0;
  const { saver, statuses } = setup(async () => {
    if (++calls === 1) throw new Error('offline');
    return 'v1';
  });
  saver.schedule();
  await saver.flush();
  assert.equal(statuses.at(-1), 'error');
  assert.equal(Autosaver.hasUnsavedChanges, true);
  await sleep(40);
  assert.equal(calls, 2);
  assert.equal(statuses.at(-1), 'saved');
});

test('odrzucone dane nie są ponawiane, a po wyjściu z piętra nie blokują aplikacji', async () => {
  let calls = 0;
  const { saver, statuses } = setup(async () => {
    calls++;
    throw Object.assign(new Error('nie ma piętra'), { status: 404 });
  });
  saver.schedule();
  await saver.flush();
  await sleep(30);
  assert.equal(calls, 1);
  assert.equal(statuses.at(-1), 'error');
  assert.equal(Autosaver.hasUnsavedChanges, true);
  await saver.close();
  assert.equal(Autosaver.hasUnsavedChanges, false);
});

test('konflikt wstrzymuje zapis do decyzji o nadpisaniu', async () => {
  const bases: unknown[] = [];
  const { saver, statuses } = setup(async (_data, base) => {
    bases.push(base);
    if (base !== undefined) throw Object.assign(new Error('konflikt'), { status: 409 });
    return 'v2';
  });
  saver.schedule();
  await saver.flush();
  saver.schedule();
  await sleep(20);
  assert.equal(bases.length, 1);
  assert.equal(statuses.at(-1), 'conflict');
  await saver.overwrite();
  assert.deepEqual(bases, [null, undefined]);
  assert.equal(statuses.at(-1), 'saved');
});

test('zamknięcie utrwala dane piętra, z którego wychodzimy', async () => {
  const saved: number[] = [];
  const { saver, state } = setup(async (data) => {
    await sleep(5);
    saved.push(data.elements.length);
    return 'v1';
  });
  saver.schedule();
  const closing = saver.close();
  state.data = dataWith(99); // silnik wczytał już inne piętro
  await closing;
  assert.deepEqual(saved, [1]);
});
