import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

process.env.DB_PATH = ':memory:';
process.env.SETUP_TOKEN = 'token-instalacyjny';

let server: Server;
let baseUrl: string;

/** Klient trzymający ciasteczko i token CSRF, jak przeglądarka. */
class Client {
  cookie = '';
  csrf = '';

  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Cookie: this.cookie,
        'X-CSRF-Token': this.csrf,
        ...headers
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const cookie = res.headers.get('set-cookie');
    if (cookie) this.cookie = cookie.split(';')[0];
    const data = await res.json();
    if (data.csrfToken) this.csrf = data.csrfToken;
    return { status: res.status, data };
  }

  async login(username: string, password: string) {
    return this.call('POST', '/auth/login', { username, password });
  }
}

const admin = new Client();
const device = (id: string, props = {}) => ({
  id,
  type: 'laptop',
  x: 0,
  y: 0,
  width: 40,
  height: 40,
  rotation: 0,
  props
});

before(async () => {
  const { createApp } = await import('../server/app.js');
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
  server.closeAllConnections();
});

test('pierwsza konfiguracja wymaga tokenu i działa tylko raz', async () => {
  const me = await admin.call('GET', '/auth/me');
  assert.equal(me.data.needsSetup, true);
  assert.equal(me.data.setupTokenRequired, true);

  const account = { username: 'admin', password: 'haslo-admina' };
  assert.equal((await admin.call('POST', '/auth/setup', account)).status, 403);
  assert.equal((await admin.call('POST', '/auth/setup', { ...account, password: 'krotkie' })).status, 400);

  const ok = await admin.call('POST', '/auth/setup', { ...account, setupToken: 'token-instalacyjny' });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.user.role, 'admin');

  const again = await new Client().call('POST', '/auth/setup', {
    ...account,
    setupToken: 'token-instalacyjny'
  });
  assert.equal(again.status, 403);
});

test('dane są niedostępne bez logowania i bez tokenu CSRF', async () => {
  const guest = new Client();
  for (const path of ['/overview', '/inventory', '/floors', '/users', '/search?q=abc', '/floors/room_default/state']) {
    assert.equal((await guest.call('GET', path)).status, 401, path);
  }
  assert.equal((await guest.login('admin', 'zle-haslo')).status, 401);
  const noCsrf = await admin.call('POST', '/buildings', { name: 'X' }, { 'X-CSRF-Token': '' });
  assert.equal(noCsrf.status, 403);
});

test('błędne żądania dostają odpowiedź 4xx w JSON', async () => {
  assert.equal((await admin.call('GET', '/nie-ma-takiego')).status, 404);
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{zepsuty'
  });
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error);
});

test('budynki i piętra: dodawanie, kopiowanie, edycja i usuwanie', async () => {
  const building = await admin.call('POST', '/buildings', { name: 'Biurowiec B' });
  assert.equal(building.status, 201);
  const buildingId = building.data.id;

  const floor = await admin.call('POST', '/floors', { buildingId, name: 'Parter', floorNumber: 0 });
  assert.equal(floor.status, 201);
  const map = { elements: [device('a', { employee: 'Żaneta Łąk', status: 'repair' })], cables: [] };
  assert.equal((await admin.call('PUT', `/floors/${floor.data.id}/state`, map)).status, 200);

  const copy = await admin.call('POST', '/floors', {
    buildingId,
    name: 'Kopia',
    floorNumber: 1,
    cloneFromId: floor.data.id
  });
  const copied = await admin.call('GET', `/floors/${copy.data.id}/state`);
  assert.equal(copied.data.elements[0].props.employee, 'Żaneta Łąk');

  const search = await admin.call('GET', `/search?q=${encodeURIComponent('żaneta')}`);
  assert.equal(search.data.length, 2);

  assert.equal((await admin.call('GET', '/search?q=lapt')).data.length, 0);
  const byType = await admin.call('GET', '/search?q=lapt&types=laptop,printer');
  assert.equal(byType.data.length, 2, 'szukanie po typie podanym przez frontend');

  const inventory = await admin.call('GET', '/inventory');
  assert.deepEqual(
    inventory.data.map((el: Record<string, unknown>) => [el.id, el.buildingName, el.floorName]),
    [
      ['a', 'Biurowiec B', 'Parter'],
      ['a', 'Biurowiec B', 'Kopia']
    ]
  );

  const missing = await admin.call('PUT', `/floors/${floor.data.id}`, { buildingId: 'nie-ma' });
  assert.equal(missing.status, 404, 'piętra nie można przenieść do nieistniejącego budynku');

  const overview = await admin.call('GET', '/overview');
  assert.equal(overview.data.summary.itAssets, 2);
  assert.equal(overview.data.summary.repair, 2);

  assert.equal((await admin.call('DELETE', `/buildings/${buildingId}`)).status, 200);
  assert.equal((await admin.call('GET', `/floors/${floor.data.id}/state`)).status, 404);
  assert.equal((await admin.call('DELETE', '/buildings/bld_main')).status, 400, 'ostatni budynek zostaje');
});

test('zapis na nieaktualnej wersji nie nadpisuje cudzych zmian', async () => {
  const path = '/floors/room_default/state';
  const empty = await admin.call('GET', path);
  assert.deepEqual(empty.data, { elements: [], cables: [], savedAt: null, underlay: null });

  const first = await admin.call('PUT', path, { elements: [device('a')], cables: [], baseVersion: null });
  assert.equal(first.status, 200);
  const stale = await admin.call('PUT', path, { elements: [], cables: [], baseVersion: null });
  assert.equal(stale.status, 409);
  assert.equal((await admin.call('GET', path)).data.elements.length, 1);

  const next = await admin.call('PUT', path, { elements: [], cables: [], baseVersion: first.data.savedAt });
  assert.equal(next.status, 200);
  assert.ok(next.data.savedAt > first.data.savedAt);
});

test('podkład: wgranie, położenie, klonowanie i usuwanie', async () => {
  const png = Buffer.from('89504e470d0a1a0a00000000', 'hex');
  const send = (body: Buffer, type = 'image/png', client = admin) =>
    fetch(`${baseUrl}/api/floors/room_default/underlay/image?x=0&y=5&width=400&height=200&rotation=0&opacity=0.5`, {
      method: 'PUT',
      headers: { 'Content-Type': type, Cookie: client.cookie, 'X-CSRF-Token': client.csrf },
      body: new Uint8Array(body)
    });
  const image = (id: string, client = admin) =>
    fetch(`${baseUrl}/api/floors/${id}/underlay/image`, { headers: { Cookie: client.cookie } });
  const underlay = async (id: string) => (await admin.call('GET', `/floors/${id}/state`)).data.underlay;

  assert.equal((await send(png, 'image/png', new Client())).status, 401);
  assert.equal((await send(Buffer.from('<svg onload="alert(1)"/>'), 'image/svg+xml')).status, 400);
  assert.equal((await send(Buffer.concat([png, Buffer.alloc(17_000_000)]))).status, 413);
  assert.equal((await image('room_default')).status, 404);

  assert.equal((await send(png)).status, 200);
  const saved = await underlay('room_default');
  assert.deepEqual([saved.y, saved.width, saved.opacity], [5, 400, 0.5]);
  const res = await image('room_default');
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), png);
  assert.equal((await image('room_default', new Client())).status, 401);

  const clone = await admin.call('POST', '/floors', {
    buildingId: 'bld_main',
    name: 'Kopia z podkładem',
    cloneFromId: 'room_default'
  });
  const moved = { ...saved, x: 120, rotation: 90 };
  assert.equal((await admin.call('PUT', '/floors/room_default/underlay', moved)).status, 200);
  assert.equal((await admin.call('PUT', '/floors/room_default/underlay', { ...moved, width: 0 })).status, 400);
  assert.deepEqual(await underlay('room_default'), moved);
  assert.deepEqual(await underlay(clone.data.id), saved);

  await admin.call('DELETE', '/floors/room_default/underlay');
  assert.equal(await underlay('room_default'), null);
  assert.equal((await admin.call('PUT', '/floors/room_default/underlay', moved)).status, 404);
  assert.equal((await image(clone.data.id)).status, 200);
  await admin.call('DELETE', `/floors/${clone.data.id}`);
  assert.equal((await image(clone.data.id)).status, 404);
});

test('własne rodzaje obiektów: dodawanie, zmiana, usuwanie', async () => {
  const input = { name: 'Wózek widłowy', width: 100, height: 48, color: '#b7853a', isDevice: false, icon: '🚜' };
  const { status, data } = await admin.call('POST', '/custom-assets', input);
  assert.equal(status, 201);
  assert.equal((await admin.call('POST', '/custom-assets', { ...input, name: 'WÓZEK widłowy' })).status, 409);
  for (const wrong of [{ name: ' ' }, { width: 0 }, { color: 'red;x:y' }]) {
    assert.equal((await admin.call('POST', '/custom-assets', { ...input, ...wrong })).status, 400);
  }
  const changed = { ...input, width: 120, isDevice: true };
  assert.equal((await admin.call('PUT', `/custom-assets/${data.id}`, changed)).status, 200);
  assert.deepEqual((await admin.call('GET', '/custom-assets')).data, [{ id: data.id, ...changed }]);
  assert.equal((await new Client().call('GET', '/custom-assets')).status, 401);
  await admin.call('DELETE', `/custom-assets/${data.id}`);
  assert.deepEqual((await admin.call('GET', '/custom-assets')).data, []);
});

test('wyszukiwarka znajduje stanowiska po nazwie', async () => {
  const floor = await admin.call('POST', '/floors', { buildingId: 'bld_main', name: 'Hala' });
  const station = { ...device('s1', { label: 'Montaż-07' }), type: 'station' };
  await admin.call('PUT', `/floors/${floor.data.id}/state`, { elements: [station], cables: [] });
  const found = await admin.call('GET', `/search?q=${encodeURIComponent('montaż')}`);
  assert.deepEqual([found.data.length, found.data[0].label], [1, 'Montaż-07']);
  assert.ok(!(await admin.call('GET', '/inventory')).data.some((el: { id: string }) => el.id === 's1'));
  await admin.call('DELETE', `/floors/${floor.data.id}`);
});

test('zapis usuniętego piętra nie przywraca go do życia', async () => {
  const floor = await admin.call('POST', '/floors', { buildingId: 'bld_main', name: 'Tymczasowe' });
  await admin.call('DELETE', `/floors/${floor.data.id}`);
  const save = await admin.call('PUT', `/floors/${floor.data.id}/state`, { elements: [], cables: [] });
  assert.equal(save.status, 404);
});

test('role: podgląd tylko czyta, edytor nie zarządza kontami', async () => {
  for (const role of ['viewer', 'editor']) {
    const created = await admin.call('POST', '/users', { username: role, password: 'haslo-konta', role });
    assert.equal(created.status, 201);
  }
  const duplicate = await admin.call('POST', '/users', { username: 'VIEWER', password: 'haslo-konta' });
  assert.equal(duplicate.status, 409);

  const viewer = new Client();
  await viewer.login('viewer', 'haslo-konta');
  assert.equal((await viewer.call('GET', '/overview')).status, 200);
  assert.equal((await viewer.call('POST', '/buildings', { name: 'X' })).status, 403);
  assert.equal((await viewer.call('POST', '/custom-assets', {})).status, 403);
  assert.equal(
    (await viewer.call('PUT', '/floors/room_default/state', { elements: [], cables: [] })).status,
    403
  );

  const editor = new Client();
  await editor.login('editor', 'haslo-konta');
  assert.equal((await editor.call('GET', '/users')).status, 403);
  assert.equal(
    (await editor.call('PUT', '/floors/room_default/state', { elements: [], cables: [] })).status,
    200
  );
});

test('login działa bez względu na wielkość liter', async () => {
  const client = new Client();
  const res = await client.login('ADMIN', 'haslo-admina');
  assert.equal(res.status, 200);
  assert.equal(res.data.user.username, 'admin');
});

test('używana sesja się przedłuża, a wygasła jest odrzucana', async () => {
  const { db } = await import('../server/db.js');
  const client = new Client();
  await client.login('admin', 'haslo-admina');
  const day = 24 * 60 * 60 * 1000;
  const hash = crypto.createHash('sha256').update(client.cookie.split('=')[1]).digest('hex');
  const setExpiry = (at: number) =>
    db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(at, hash);
  const getExpiry = () =>
    (db.prepare('SELECT expires_at AS at FROM sessions WHERE token_hash = ?').get(hash) as { at: number }).at;

  setExpiry(Date.now() + day);
  assert.equal((await client.call('GET', '/overview')).status, 200);
  assert.ok(getExpiry() > Date.now() + 6 * day);
  assert.equal((await client.call('GET', '/overview')).status, 200, 'odnowione ciasteczko działa');

  setExpiry(Date.now() - 1);
  assert.equal((await client.call('GET', '/overview')).status, 401);
});

test('konta: ochrona ostatniego admina i wylogowanie po zmianie hasła', async () => {
  const users = (await admin.call('GET', '/users')).data as Array<{ id: number; username: string }>;
  const idOf = (name: string) => users.find((u) => u.username === name)!.id;
  assert.equal((await admin.call('PUT', `/users/${idOf('admin')}`, { role: 'viewer' })).status, 400);
  assert.equal((await admin.call('DELETE', `/users/${idOf('admin')}`)).status, 400);

  const editor = new Client();
  await editor.login('editor', 'haslo-konta');
  await admin.call('PUT', `/users/${idOf('editor')}`, { password: 'nowe-haslo-1' });
  assert.equal((await editor.call('GET', '/overview')).status, 401);
  assert.equal((await editor.login('editor', 'nowe-haslo-1')).status, 200);

  const wrong = await editor.call('POST', '/auth/change-password', {
    currentPassword: 'zle',
    newPassword: 'jeszcze-nowsze'
  });
  assert.equal(wrong.status, 400);
  assert.equal((await editor.call('POST', '/auth/logout')).status, 200);
  assert.equal((await editor.call('GET', '/overview')).status, 401);
});
