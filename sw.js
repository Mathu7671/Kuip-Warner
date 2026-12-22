// Service worker: een script dat de browser naast de pagina draait.
// Dit script zit tussen de app en het internet. Eerst proberen we het internet, zodat je altijd
// de nieuwste wedstrijden ziet. Lukt dat niet, dan gebruiken we de laatst bewaarde versie.

const VOORRAAD = "kuip-warner-v3";
const BESTANDEN = [
  "./", "style.css", "app.js", "drukte.mjs", "aanmelden.mjs", "manifest.webmanifest", "icons/icoon-192.png",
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

// Er komt een melding binnen van onze Worker bij Cloudflare (zie worker/)
self.addEventListener("push", event => {
  const { titel, tekst, tag } = event.data.json();
  event.waitUntil(self.registration.showNotification(titel, {
    body: tekst,
    tag, // een nieuwe melding met dezelfde tag vervangt de oude
    renotify: true, // en laat de telefoon dan wel opnieuw trillen
    icon: "icons/icoon-192.png",
  }));
});

// Tikken op de melding opent de app, of haalt hem naar voren als hij al open is
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(vensters => {
    const open = vensters.find(venster => venster.url.startsWith(self.registration.scope));
    return open ? open.focus() : self.clients.openWindow(self.registration.scope);
  }));
});
