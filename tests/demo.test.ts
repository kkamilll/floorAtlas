import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { DemoBackend } from '../src/demo/backend';
import { memoryStorage, type DemoStorage } from '../src/demo/storage';

let storage: DemoStorage;
let demo: DemoBackend;
const call = (method: string, path: string, body?: unknown) => demo.request(method, path, body) as Promise<any>;

beforeEach(() => {
  storage = memoryStorage();
  demo = new DemoBackend(storage);
});

test('demo startuje z przykładami bez logowania', async () => {
  assert.equal((await call('GET', '/auth/me')).user.role, 'admin');
  const { summary, buildings } = await call('GET', '/overview');
  assert.deepEqual([summary.buildings, summary.floors], [2, 2]);
  assert.ok(buildings[0].floors[0].preview.length > 50);
  assert.equal((await call('GET', '/search?q=l2-07&types=')).length, 1);
  assert.ok((await call('GET', '/inventory')).length > 5);
});

test('plan zostaje po ponownym otwarciu, a zapis z innego okna jest wykrywany', async () => {
  const { savedAt } = await call('GET', '/floors/plant_hall/state');
  const plan = { elements: [], cables: [], baseVersion: savedAt };
  await sleep(5); // pierwsza zmiana przychodzi później niż wczytanie planu
  await call('PUT', '/floors/plant_hall/state', plan);
  await assert.rejects(call('PUT', '/floors/plant_hall/state', plan), { status: 409 });
  demo = new DemoBackend(storage);
  assert.deepEqual((await call('GET', '/floors/plant_hall/state')).elements, []);
  await call('POST', '/demo');
  assert.ok((await call('GET', '/floors/plant_hall/state')).elements.length > 50);
});

test('podkład kopiuje się z piętrem i znika razem z nim', async () => {
  const image = new Blob(['obraz'], { type: 'image/png' });
  const saved = await call('PUT', '/floors/plant_hall/underlay/image?x=1&y=2&width=30&height=40&rotation=0&opacity=0.5', image);
  assert.deepEqual([saved.x, saved.width, saved.opacity], [1, 30, 0.5]);
  const { id } = await call('POST', '/floors', { buildingId: 'plant', name: 'Kopia', floorNumber: 1, description: '', cloneFromId: 'plant_hall' });
  assert.equal(await (await demo.underlayImage(id)).text(), 'obraz');
  await call('DELETE', `/floors/${id}`);
  await assert.rejects(demo.underlayImage(id), { status: 404 });
});

test('własne obiekty i nieobsługiwane funkcje', async () => {
  const asset = { name: 'Prasa', width: 40, height: 40, color: '#4a78a6', isDevice: false, icon: '' };
  const { id } = await call('POST', '/custom-assets', asset);
  await assert.rejects(call('POST', '/custom-assets', { ...asset, name: 'PRASA' }), { status: 409 });
  await call('PUT', `/custom-assets/${id}`, { ...asset, width: 80 });
  assert.equal((await call('GET', '/custom-assets')).find((a: { id: string }) => a.id === id).width, 80);
  await assert.rejects(call('GET', '/users'), { status: 404 });
});
