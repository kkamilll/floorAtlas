import { expect, test, type Page } from '@playwright/test';

// Testy tworzą jeden scenariusz: każdy następny korzysta z konta i pięter z poprzednich.
test.describe.configure({ mode: 'serial' });

const ADMIN = { username: 'admin', password: 'haslo-admina' };
let page: Page;
let errors: string[];

interface SavedElement {
  id: string;
  type: string;
  x: number;
  y: number;
  props: Record<string, string>;
}

/** Plan otwartego piętra zapisany na serwerze. */
async function savedElements(): Promise<SavedElement[]> {
  await expect(page.locator('.save-saved')).toBeVisible();
  const floorId = new URL(page.url()).hash.split('/')[2];
  const res = await page.request.get(`/api/floors/${floorId}/state`);
  return (await res.json()).elements;
}

async function createFloor(name: string, template: string) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Piętro', exact: true }).first().click();
  await page.getByLabel('Nazwa').fill(name);
  await page.getByLabel('Zacznij od').selectOption({ label: template });
  await page.getByRole('button', { name: 'Utwórz' }).click();
  await expect(page.getByLabel('Piętro', { exact: true })).toBeVisible();
  await expect(page.locator('.save-saved')).toBeVisible();
}

async function drag(from: [number, number], to: [number, number], release = true) {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + from[0], box.y + from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 6 });
  if (release) await page.mouse.up();
}

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
});

test.afterAll(() => page.close());

test('założenie konta administratora', async () => {
  await page.goto('/');
  await page.getByLabel('Login').fill(ADMIN.username);
  for (const field of await page.locator('input[type=password]').all()) await field.fill(ADMIN.password);
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('heading', { name: 'Siedziba główna' })).toBeVisible();
});

test('dodane urządzenie zapisuje się i zostaje po odświeżeniu', async () => {
  await createFloor('Testowe', 'Pusty plan');
  await page.getByRole('button', { name: /Komputer Stacjonarny/ }).click();
  await page.getByLabel('Pracownik').fill('Ewa Testowa');
  await expect.poll(async () => (await savedElements())[0]?.props.employee).toBe('Ewa Testowa');
  await page.reload();
  await page.getByRole('button', { name: 'Ewidencja' }).click();
  await expect(page.getByRole('cell', { name: 'Ewa Testowa', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('przeciąganie: pokój zachowuje kształt, Esc przywraca położenie', async () => {
  await createFloor('Pokój', 'Pusty plan');
  await page.keyboard.press('b');
  await drag([300, 200], [620, 420]);
  await expect.poll(async () => (await savedElements()).length).toBe(4);
  const before = await savedElements();
  const offsets = (list: SavedElement[]) => list.map((el) => [el.x - list[0].x, el.y - list[0].y]);

  await page.keyboard.press('v');
  await drag([460, 200], [533, 267]);
  await expect.poll(async () => (await savedElements())[0].x).not.toBe(before[0].x);
  const moved = await savedElements();
  expect(offsets(moved)).toEqual(offsets(before));

  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await savedElements())[0].x).toBe(before[0].x);

  await page.keyboard.press('Control+a');
  await drag([460, 200], [560, 300], false);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.waitForTimeout(600);
  expect(await savedElements()).toEqual(before);
});

test('wklejanie trafia pod kursor', async () => {
  await createFloor('Wklejanie', 'Pusty plan');
  await page.getByRole('button', { name: /Laptop/ }).click();
  await page.keyboard.press('Control+c');
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.keyboard.press('Control+v');
  await expect.poll(async () => (await savedElements()).length).toBe(2);
  const [original, copy] = await savedElements();
  expect(copy.x).toBeLessThan(original.x - 100);
  expect(copy.y).toBeLessThan(original.y - 50);
});

test('stanowiska produkcyjne: rząd z numeracją i wyszukiwanie', async () => {
  await createFloor('Hala', 'Pusty plan');
  await page.getByRole('button', { name: 'Produkcja', exact: true }).click();
  await page.getByRole('button', { name: /Stanowisko produkcyjne/ }).click();
  await page.getByRole('button', { name: 'W prawo', exact: true }).click();
  await expect.poll(async () => (await savedElements()).length).toBe(6);
  expect((await savedElements()).map((el) => el.props.label)).toContain('ST-06');
  await page.getByRole('searchbox', { name: 'Szukaj sprzętu' }).fill('ST-04');
  await page.locator('.search-result').first().click();
  await expect(page.getByLabel('Nazwa lub numer')).toHaveValue('ST-04');
});

test('nowy obiekt: dodanie do listy, wstawienie i usunięcie z listy', async () => {
  await createFloor('Własne', 'Pusty plan');
  await page.getByRole('button', { name: 'Nowy obiekt' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nazwa').fill('Tablet magazynowy');
  await dialog.getByLabel('Szerokość (m)').fill('1.5');
  await dialog.getByRole('button', { name: 'Emotka 📦' }).click();
  await dialog.getByLabel(/To sprzęt/).check();
  await dialog.getByRole('button', { name: 'Dodaj do listy' }).click();
  await page.locator('.palette-item', { hasText: 'Tablet magazynowy' }).click();
  await expect.poll(async () => (await savedElements())[0]?.props.kind).toBe('Tablet magazynowy');
  expect((await savedElements())[0].props.icon).toBe('📦');
  await page.getByRole('button', { name: 'Ewidencja' }).click();
  await expect(page.getByRole('dialog').getByRole('cell', { name: 'Tablet magazynowy', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.reload();
  await page.getByRole('button', { name: 'Własne', exact: true }).click();
  await page.getByRole('button', { name: 'Zmień obiekt Tablet magazynowy' }).click();
  await page.getByRole('button', { name: 'Usuń z listy' }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: 'Usuń z listy' }).click();
  await expect(page.locator('.palette-item')).toHaveCount(0);
  expect(await savedElements()).toHaveLength(1);
});

test('podkład z PDF: wybór strony, skala z odcinka i zapis', async () => {
  await createFloor('Zakład', 'Pusty plan');
  const underlay = async () => {
    const floorId = new URL(page.url()).hash.split('/')[2];
    return (await (await page.request.get(`/api/floors/${floorId}/state`)).json()).underlay;
  };
  await page.getByRole('button', { name: 'Wczytaj rzut (PDF, obraz)' }).click();
  await page.getByLabel('Plik z rzutem').setInputFiles('tests/fixtures/rzut.pdf');
  await page.getByLabel(/^Strona/).fill('2');
  await page.getByRole('button', { name: 'Wczytaj stronę' }).click();
  await expect(page.getByText('Kliknij na rzucie dwa końce')).toBeVisible();
  await page.waitForTimeout(500); // animacja dopasowania widoku

  // Na rysunku hala ma od 95 do 1095 z 1190 punktów szerokości i 100 m długości.
  const before = await underlay();
  const box = (await page.locator('canvas').boundingBox())!;
  const scale = Math.min(box.width / (before.width + 140), box.height / (before.height + 140));
  const at = (point: number) => box.x + box.width / 2 + (point / 1190 - 0.5) * before.width * scale;
  const y = box.y + box.height * 0.75;
  await page.mouse.click(at(95), y);
  await page.mouse.click(at(1095), y);
  await page.getByLabel('Długość odcinka (m)').fill('100');
  await page.getByRole('button', { name: 'Ustaw skalę' }).click();
  await expect.poll(async () => Math.abs((await underlay()).width / 4760 - 1)).toBeLessThan(0.01);
  await page.waitForTimeout(500);

  const scaled = await underlay();
  await page.getByRole('button', { name: 'Przesuń', exact: true }).click();
  await drag([500, 300], [560, 330]);
  await expect.poll(async () => (await underlay()).x).toBeGreaterThan(scaled.x + 100);
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('.save-saved')).toBeVisible();
  await page.getByRole('button', { name: 'Podkład', exact: true }).click();
  await page.getByRole('button', { name: 'Usuń', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Usuń' }).click();
  await expect.poll(underlay).toBeNull();
});

test('import z Excela dodaje sprzęt na piętro', async () => {
  await createFloor('Import', 'Pusty plan');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Import sprzętu z Excela' }).click();
  await page.getByLabel('Plik ze sprzętem').setInputFiles('tests/fixtures/sprzet.xlsx');
  await expect(page.getByLabel('Pracownik')).toHaveValue('2');
  await page.getByRole('button', { name: 'Importuj (3)' }).click();
  await expect.poll(async () => (await savedElements()).length).toBe(3);
  expect((await savedElements())[0].props.employee).toBe('Łucja Żak');
});

test('ewidencja zbiorcza: duplikaty, sortowanie i przejście na mapę', async () => {
  await createFloor('Biuro A', 'Przykładowe biuro');
  await createFloor('Biuro B', 'Przykładowe biuro');
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Ewidencja' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('columnheader', { name: 'Miejsce' })).toBeVisible();

  await dialog.getByLabel(/Tylko duplikaty/).check();
  await expect(dialog.getByText('Ewa Testowa')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'IP', exact: true }).click();
  await expect(dialog.locator('tbody tr').first()).toContainText('192.168.1.1');

  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(/^ewidencja-wszystkie-budynki-.*\.csv$/);

  await dialog.getByRole('button', { name: /Pokaż na mapie/ }).first().click();
  await expect(page).toHaveURL(/#\/pietro\/[^/]+\/.+/);
});

test('eksport PDF, PNG i JSON', async () => {
  for (const [item, extension] of [
    ['Raport PDF', 'pdf'],
    ['Obraz PNG', 'png'],
    ['Plan JSON', 'json']
  ]) {
    await page.getByRole('button', { name: 'Eksport' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: item }).click();
    expect((await download).suggestedFilename()).toContain(`.${extension}`);
  }
});

test('wyszukiwarka znajduje sprzęt po typie', async () => {
  await page.goto('/#/');
  await page.getByRole('searchbox').fill('drukarka');
  await page.locator('.search-result').first().click();
  await expect(page.locator('#inspector')).toContainText('Drukarka');
});

test('przeglądarka nie zgłosiła błędów', () => {
  expect(errors).toEqual([]);
});
