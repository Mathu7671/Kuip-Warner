# Kuip Warner
Waarschuwt omwonenden van De Kuip voor drukte rond wedstrijden. Open `index.html` via een lokale server (bijv. `python3 -m http.server`).
Evenementen staan in `data/manual.json` (met de hand) en `data/matches.json` (automatisch, via `scripts/fetch-matches.mjs`).

De app is te installeren op je telefoon of computer: `manifest.webmanifest` bevat de naam, kleuren en iconen, `sw.js` (de service worker) bewaart de laatste versie zodat de app ook zonder internet opent. De iconen in `icons/` zijn tijdelijk.

De rekenregels voor de drukte staan in `drukte.mjs`. `meldingen.mjs` berekent daarmee welke meldingen er per wedstrijd komen. Overzicht bekijken: `node scripts/toon-meldingen.mjs`. Testen: `node --test`.

De meldingen worden verstuurd door `worker/`, een programma bij Cloudflare dat elke 5 minuten kijkt of er iets verstuurd moet worden. GitHub zet het daar neer (`.github/workflows/deploy-worker.yml`) met de secrets `CLOUDFLARE_API_TOKEN` en `CLOUDFLARE_ACCOUNT_ID`. Het adres van de Worker staat bovenaan `aanmelden.mjs`.
