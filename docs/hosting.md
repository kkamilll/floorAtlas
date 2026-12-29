# Hosting

## Porównanie

| | GitHub Pages (demo) | Na komputerze (teraz) | Własny serwer (VPS) | Render, Railway, Fly.io | Później: kilka serwerów |
| --- | --- | --- | --- | --- | --- |
| Baza | w przeglądarce | SQLite | SQLite | SQLite na płatnym trwałym dysku | PostgreSQL, np. Neon lub Supabase |
| Gdzie są dane | IndexedDB, tylko na tym urządzeniu | katalog `data/` | wolumen pod `/app/data` albo ścieżka w `DB_PATH` | dysk podłączony do usługi | w usłudze bazodanowej |
| HTTPS | jest | niepotrzebny | Caddy | jest | jest |
| Zmiany w kodzie | nie | nie | nie | nie | tak: `server/db.ts` i zapytania w `server/routes/` |
| Konta i role | brak | tak | tak | tak | tak |

SQLite to jeden plik obsługiwany przez samą aplikację, więc nie trzeba instalować ani opłacać serwera bazy. Wystarcza, dopóki aplikacja działa w jednej kopii.

## GitHub Pages

W repozytorium ustaw Settings → Pages → Source: **GitHub Actions**. Stronę publikuje workflow `pages.yml`.

## Opcja A: własny serwer (VPS) z Dockerem

```bash
git clone https://github.com/kkamilll/floorAtlas.git
cd floorAtlas
docker build -t flooratlas .
docker run -d --name flooratlas --restart unless-stopped \
  -p 127.0.0.1:3000:3000 -v flooratlas-data:/app/data \
  -e SETUP_TOKEN=<losowy-ciag> -e TRUST_PROXY=true -e COOKIE_SECURE=true flooratlas
```

HTTPS zapewni [Caddy](https://caddyserver.com/), który sam pobiera certyfikat. W `Caddyfile`:

```
plany.example.pl {
  reverse_proxy 127.0.0.1:3000
}
```

Aktualizacja: `git pull`, ponowne `docker build`, `docker rm -f flooratlas` i to samo `docker run`. Dane zostają w wolumenie.

## Opcja B: Render, Railway lub Fly.io

1. Utwórz usługę z tego repozytorium na podstawie `Dockerfile`.
2. Podłącz trwały dysk pod `/app/data`. Bez niego baza zniknie po restarcie. Przy błędzie zapisu sprawdź uprawnienia dysku, bo aplikacja działa jako użytkownik `node`.
3. Ustaw `SETUP_TOKEN`, `TRUST_PROXY=true` i `COOKIE_SECURE=true`.
4. Adres do sprawdzania stanu: `/api/health`.

## Po wdrożeniu

Otwórz stronę i załóż konto administratora, podając `SETUP_TOKEN`. Uruchamiaj tylko jedną kopię aplikacji na tej samej bazie.

## Kopie zapasowe

`npm run backup` zapisuje kopię w `data/backups/`, w Dockerze: `docker exec flooratlas node scripts/backup.mjs`. Kopiuj te pliki także poza serwer.
