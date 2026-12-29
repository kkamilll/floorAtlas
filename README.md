# floorAtlas

[![CI](https://github.com/kkamilll/floorAtlas/actions/workflows/ci.yml/badge.svg)](https://github.com/kkamilll/floorAtlas/actions/workflows/ci.yml)

Plany biur i hal, okablowanie i ewidencja sprzętu IT w przeglądarce.

**[Demo](https://kkamilll.github.io/floorAtlas/)** (plany zapisują się tylko w Twojej przeglądarce)

![floorAtlas, edytor planu piętra](docs/screenshot.png)

## Funkcje

- **Edytor planu:** ściany i pokoje w metrach, ponad 50 obiektów, własne obiekty z kolorem i emotką
- **Zakład produkcyjny:** hale, numerowane stanowiska powielane w rzędzie, maszyny, regały
- **Podkład:** rysowanie po rzucie z PDF, skanu lub zdjęcia, ze skalą z jednego znanego wymiaru
- **Sieć i sprzęt:** kable LAN, światłowód, 230 V i HDMI, karty urządzeń z IP, MAC i portem
- **Ewidencja:** wszystkie budynki naraz, wyszukiwarka, wykrywanie powtórzeń, import z Excela
- **Eksport:** raport PDF A4, PNG, CSV, JSON
- **Praca zespołu:** role Admin, Edytor i Podgląd, zapis automatyczny, ostrzeżenie o konflikcie zmian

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
| `npm run dev` | Praca nad kodem (`http://localhost:5173`) |
| `npm test` | Testy API i logiki |
| `npm run test:e2e` | Testy w przeglądarce, po `npm run build` |
| `npm run build:demo` | Demo bez serwera, w `dist-demo/` |
| `npm run backup` | Kopia bazy do `data/backups/` |
| `npm run reset-auth` | Usuwa konta i sesje, zostawia plany |

## Konfiguracja

Port, plik bazy i ustawienia serwera opisuje [`.env.example`](.env.example).

## Hosting

| | Gdzie | Baza | Co trzeba zrobić |
| --- | --- | --- | --- |
| **Teraz** | GitHub Pages (demo) | w przeglądarce | nic, publikuje się po `git push` |
| **Teraz** | Na komputerze | SQLite | patrz Uruchomienie |
| **Może być** | Własny serwer (VPS) | SQLite | Docker, domena i HTTPS (Caddy) |
| **Może być** | Render, Railway, Fly.io | SQLite | podłączyć repozytorium i płatny trwały dysk |
| **Później** | Kilka serwerów | PostgreSQL, np. Neon lub Supabase | zmiany w kodzie zapytań do bazy |

Uruchomienie na serwerze:

```bash
docker build -t flooratlas .
docker run -d -p 127.0.0.1:3000:3000 -v flooratlas-data:/app/data -e SETUP_TOKEN=<losowy-ciag> flooratlas
```

Krok po kroku: [docs/hosting.md](docs/hosting.md). Plany: [TODO.md](TODO.md).

## Bezpieczeństwo

Hasła haszowane scryptem, sesje w ciasteczkach HttpOnly, role sprawdzane na serwerze, ochrona CSRF, nagłówki CSP, limity logowania i zapytań. Konta zakłada tylko administrator.

## Budowa

React 19, TypeScript, Vite, Canvas 2D, Express 5 i wbudowane w Node.js SQLite.

```
server/       API, sesje, baza
src/engine/   silnik mapy
src/pages/    ekrany
src/demo/     demo bez serwera
scripts/      kopia bazy, reset kont
tests/        testy API, logiki i w przeglądarce
```

## Autor i licencja

[Kamil](https://github.com/kkamilll). Licencja [MIT](LICENSE).
