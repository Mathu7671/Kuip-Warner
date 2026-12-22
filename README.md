# Kuip Warner
Waarschuwt omwonenden van De Kuip voor drukte rond wedstrijden. Open `index.html` via een lokale server (bijv. `python3 -m http.server`).
Evenementen staan in `data/manual.json` (met de hand) en `data/matches.json` (automatisch, via `scripts/fetch-matches.mjs`).

De app is te installeren op je telefoon of computer: `manifest.webmanifest` bevat de naam, kleuren en iconen, `sw.js` (de service worker) bewaart de laatste versie zodat de app ook zonder internet opent. De iconen in `icons/` zijn tijdelijk.

De rekenregels voor de drukte staan in `drukte.mjs`. `meldingen.mjs` berekent daarmee welke meldingen er per wedstrijd komen (er wordt nog niets verstuurd). Overzicht bekijken: `node scripts/toon-meldingen.mjs`. Testen: `node --test`.
