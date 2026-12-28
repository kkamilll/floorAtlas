# TODO

## Publikacja

- [ ] Włączyć demo: Settings → Pages → Source: GitHub Actions, potem Actions → GitHub Pages → Run workflow
- [ ] Wybrać hosting z trwałym dyskiem (VPS, Railway, Render, Fly.io) i podłączyć dysk pod `/app/data`
- [ ] Ustawić `SETUP_TOKEN`, `TRUST_PROXY=true`, `COOKIE_SECURE=true` i HTTPS
- [ ] Zaplanować `npm run backup` i wysyłanie kopii poza serwer (wymaga konta np. S3 lub Google Drive)

## Dane

- [ ] Przejrzeć urządzenia dodane w starszej wersji: miały wpisane z góry przykładowe IP, MAC i numer seryjny. Pomoże filtr „Tylko duplikaty” w ewidencji

## Funkcje

- [ ] Dołączanie podkładu do eksportu JSON
- [ ] Historia zmian: kto i kiedy zmienił plan, z przywracaniem starszej wersji
- [ ] Edycja jednego planu przez kilka osób naraz (teraz: ostrzeżenie o konflikcie i wybór wersji)
- [ ] Kable między piętrami i budynkami
- [ ] Kod QR na urządzenie, otwierający je na mapie
- [ ] Logowanie dwuskładnikowe i reset hasła przez e-mail (wymaga serwera poczty)

## Kod

- [ ] Podzielić `OfficeCanvas.ts` i `MapRenderer.ts` na mniejsze moduły
- [ ] Sprawdzić obsługę dotyku i podkład w ciemnym motywie
- [ ] Aktualizacja do nowych głównych wersji: Vite, TypeScript, helmet, express-rate-limit
