# floorAtlas

[![CI](https://github.com/kkamilll/OfficeMaps/actions/workflows/ci.yml/badge.svg)](https://github.com/kkamilll/OfficeMaps/actions/workflows/ci.yml)

Plany pięter, okablowanie i ewidencja sprzętu IT w przeglądarce.

![floorAtlas, edytor planu piętra](docs/screenshot.png)

## Funkcje

- **Budynki i piętra** z miniaturami, klonowaniem i wyszukiwarką sprzętu we wszystkich budynkach.
- **Edytor planu:** ściany i pokoje w metrach, 52 obiekty, prowadnice, wyrównywanie, warstwy, minimapa, cofanie zmian, obsługa dotyku.
- **Mapa zakładu:** hale do setek metrów, stanowiska z automatyczną numeracją i powielaniem w rzędzie, maszyny, regały; obrys linii produkcyjnej jest opcjonalny.
- **Własne obiekty:** przycisk „Nowy obiekt” dodaje do listy rodzaj z nazwą, wymiarami, kolorem i opcjonalną emotką, wspólny dla wszystkich pięter.
- **Podkład:** rzut z PDF, skanu lub zdjęcia pod planem; skalę ustawia się, wskazując odcinek o znanej długości.
- **Sieć i sprzęt:** kable LAN, światłowód, 230 V i HDMI oraz karty urządzeń (pracownik, model, IP, MAC, S/N, port).
- **Ewidencja:** lista sprzętu z piętra lub ze wszystkich budynków, filtry, sortowanie, wykrywanie powtórzonych IP, MAC i S/N.
- **Import z Excela:** sprzęt z pliku `.xlsx` lub `.csv` z podglądem; ponowny import aktualizuje dane po numerze seryjnym lub MAC.
- **Eksport:** raport PDF A4, PNG, CSV i JSON (JSON można wczytać z powrotem).
- **Konta:** Admin, Edytor, Podgląd.
- **Zapis automatyczny** z ostrzeżeniem, gdy ten sam plan zmienił ktoś inny.

## Uruchomienie

Wymaga Node.js 22.13 lub nowszego.

```bash
npm install
npm run build
npm start    # http://localhost:3000
```

Przy pierwszym wejściu założysz konto administratora.

| Komenda | Opis |
| --- | --- |
| `npm run dev` | Praca nad kodem: `localhost:5173`, API na `localhost:3000` |
| `npm test` | Testy API, modelu mapy i autozapisu |
| `npm run test:e2e` | Testy w przeglądarce; wcześniej `npm run build` i raz `npx playwright install chromium` |
| `npm run build` | Sprawdzenie typów i kompilacja do `dist/` i `dist-server/` |
| `npm run backup` | Kopia bazy do `data/backups/`, także przy działającym serwerze |
| `npm run reset-auth` | Usuwa konta i sesje, zostawia plany |

## Konfiguracja

Wzór: [`.env.example`](.env.example).

| Zmienna | Opis |
| --- | --- |
| `PORT` | Port serwera, domyślnie `3000` |
| `DB_PATH` | Plik bazy, domyślnie `data/flooratlas.db` (lub `office-maps.db` albo `biuromap.db` ze starszej wersji, jeśli istnieje) |
| `SETUP_TOKEN` | Token wymagany przy zakładaniu pierwszego konta |
| `TRUST_PROXY` | `true` za reverse proxy |
| `COOKIE_SECURE` | `true`, gdy strona działa po HTTPS |

## Hosting

Potrzebny jest serwer z Node.js lub Dockerem i **trwałym dyskiem**: VPS, Railway, Render albo Fly.io. Na hostingu samych plików (GitHub Pages) działa tylko wersja demo. Uruchamiaj jedną instancję.

```bash
docker build -t flooratlas .
docker run -d -p 3000:3000 -v flooratlas-data:/app/data -e SETUP_TOKEN=losowy-ciag flooratlas
```

W kontenerze baza leży w `/app/data`. Tam podłącz trwały dysk, z prawem zapisu dla użytkownika `node`.

Przed wystawieniem do internetu: włącz HTTPS, ustaw `SETUP_TOKEN`, `TRUST_PROXY=true` i `COOKIE_SECURE=true` oraz zaplanuj regularne `npm run backup` z kopią poza serwerem.

### Demo na GitHub Pages

Wersja bez serwera i logowania, z przykładową halą i biurem. Zmiany zostają w przeglądarce odwiedzającego.

1. **Settings → Pages → Source:** wybierz **GitHub Actions**.
2. **Actions → GitHub Pages → Run workflow.** Później demo aktualizuje się po każdym pushu na `main`.

Lokalnie: `npm run build:demo` tworzy gotowe pliki w `dist-demo/`.

## Bezpieczeństwo

Hasła haszowane scryptem, sesje w ciasteczkach HttpOnly (w bazie tylko ich skróty), role sprawdzane na serwerze, ochrona CSRF, CSP, limit nieudanych logowań i zapytań. Zmiana hasła wylogowuje pozostałe urządzenia. Publicznej rejestracji nie ma, konta zakłada administrator.

## Budowa

React 19, TypeScript, Vite i Canvas 2D; Express 5 i wbudowane w Node.js SQLite.

```
server/         API, sesje, baza
src/engine/     silnik mapy: geometria → model → kamera → rysowanie → obsługa myszy i dotyku
src/pages/      ekrany: logowanie, budynki, edytor
src/exporters/  PDF, PNG, CSV, JSON
scripts/        kopia bazy, reset kont
tests/          testy API, modelu mapy, autozapisu i w przeglądarce (e2e/)
```

Plany rozwoju: [TODO.md](TODO.md).

## Autor i licencja

[Kamil](https://github.com/kkamilll). Licencja [MIT](LICENSE).
