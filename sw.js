// Service worker: een script dat de browser naast de pagina draait.
// Dit script zit tussen de app en het internet. Eerst proberen we het internet, zodat je altijd
// de nieuwste wedstrijden ziet. Lukt dat niet, dan gebruiken we de laatst bewaarde versie.

const VOORRAAD = "kuip-warner-v2";
const BESTANDEN = [
  "./", "style.css", "app.js", "drukte.mjs", "manifest.webmanifest", "icons/icoon-192.png",
  "data/matches.json", "data/fotmob.json", "data/manual.json",
];

// Eerste keer: alles alvast bewaren
self.addEventListener("install", event => {
  self.skipWaiting(); // een nieuwe versie van dit script meteen gebruiken
  event.waitUntil(caches.open(VOORRAAD).then(voorraad =>
    voorraad.addAll(BESTANDEN.map(bestand => new Request(bestand, { cache: "no-cache" })))));
});

// Oude voorraden van Kuip Warner opruimen (alleen die van ons: andere sites op
// mathu7671.github.io delen dezelfde opslag)
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(namen => namen.filter(naam => naam.startsWith("kuip-warner-") && naam !== VOORRAAD))
    .then(oud => Promise.all(oud.map(naam => caches.delete(naam))))
    .then(() => self.clients.claim()));
});

async function haalOp(request) {
  const voorraad = await caches.open(VOORRAAD);
  try {
    // "no-cache": altijd bij de server navragen of er iets nieuws is
    const antwoord = await fetch(request, { cache: "no-cache" });
    if (antwoord.ok) await voorraad.put(request, antwoord.clone());
    return antwoord;
  } catch (fout) {
    const bewaard = await voorraad.match(request, { ignoreSearch: true });
    if (bewaard) return bewaard;
    throw fout;
  }
}

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(haalOp(request));
});
