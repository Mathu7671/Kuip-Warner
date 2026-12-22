const MINUUT = 60 * 1000;
const UUR = 60 * MINUUT;

// ---------- Tijden en datums (altijd Nederlandse tijd, 24-uursklok) ----------
const ZONE = "Europe/Amsterdam";
const tijd = d => new Date(d).toLocaleTimeString("nl-NL", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const datum = d => new Date(d).toLocaleDateString("nl-NL", { timeZone: ZONE, weekday: "short", day: "numeric", month: "short" });
// Kalenderdag als 2027-01-10 (en-CA schrijft datums zo); handig om dagen te vergelijken
const kalenderdag = d => new Date(d).toLocaleDateString("en-CA", { timeZone: ZONE });

// Middernacht aan het begin en het eind van de dag. We lopen per uur, omdat een dag
// 23 of 25 uur duurt als de klok verzet wordt.
function dagGrenzen(moment) {
  const dag = kalenderdag(moment);
  let begin = Math.floor(moment / UUR) * UUR;
  let eind = begin + UUR;
  while (kalenderdag(begin - 1) === dag) begin -= UUR;
  while (kalenderdag(eind) === dag) eind += UUR;
  return { begin, eind };
}

function aftellen(start) {
  const dagen = Math.round((Date.parse(kalenderdag(start)) - Date.parse(kalenderdag(Date.now()))) / (24 * UUR));
  if (dagen <= 0) return "vandaag";
  return dagen === 1 ? "morgen" : `nog ${dagen} dagen`;
}

// ---------- Drukte berekenen (vuistregels uit het plan) ----------
// Geeft de blokken van de tijdlijn terug, op volgorde. Elk blok begint waar het vorige eindigt.
// Samen beslaan ze de hele speeldag, van 00:00 tot 24:00. Is het na middernacht nog druk,
// dan loopt de tijdlijn door tot het weer rustig is.
function blokken(e) {
  const concert = e.soort === "concert";
  const start = Date.parse(e.start);
  const eind = start + (concert ? 180 : 115) * MINUUT; // wedstrijd: 2 x 45 min + rust + blessuretijd
  const druk = start - 2 * UUR;
  const bijnaOver = eind + UUR;
  const rustig = bijnaOver + 30 * MINUUT;
  const dag = dagGrenzen(start);
  return [
    { soort: "groen", label: "Rustig", van: Math.min(dag.begin, druk), tot: druk },
    { soort: "rood", label: "Druk: aankomst", van: druk, tot: start },
    { soort: "blauw", label: concert ? "Concert bezig" : "Wedstrijd bezig", van: start, tot: eind },
    { soort: "rood", label: "Druk: vertrek", van: eind, tot: bijnaOver },
    { soort: "oranje", label: "Bijna over (schatting)", van: bijnaOver, tot: rustig },
    { soort: "groen", label: "Weer rustig", van: rustig, tot: Math.max(dag.eind, rustig) },
  ];
}

// Een evenement blijft de hele dag in beeld, ook als de drukte al voorbij is.
function isVoorbij(e) {
  if (e.tijdOnzeker) return kalenderdag(e.start) < kalenderdag(Date.now());
  return blokken(e).at(-1).tot <= Date.now();
}

// Eén zin over de situatie op dit moment
function nuZin(b) {
  const nu = Date.now();
  const [, aankomst, bezig, vertrek, bijnaOver, naderhand] = b;
  if (nu < aankomst.van) return `Druk vanaf ${tijd(aankomst.van)}`;
  if (nu < bezig.van) return `Nu druk: aankomst tot ${tijd(bezig.van)}`;
  if (nu < vertrek.van) return `${bezig.label}, weer druk vanaf ongeveer ${tijd(vertrek.van)}`;
  if (nu < bijnaOver.van) return `Druk tot ongeveer ${tijd(naderhand.van)}`;
  if (nu < naderhand.van) return `Drukte bijna over, tot ongeveer ${tijd(naderhand.van)}`;
  return "Weer rustig op de weg";
}

// ---------- Tekenen ----------
// Maakt een HTML-element met een class en (veilig, als gewone tekst) inhoud
function el(tag, klasse, tekst) {
  const n = document.createElement(tag);
  if (klasse) n.className = klasse;
  if (tekst) n.textContent = tekst;
  return n;
}

// Heeft iemand op zijn telefoon of computer "minder beweging" aanstaan?
const minderBeweging = matchMedia("(prefers-reduced-motion: reduce)");

// Dingen die elke minuut bijgewerkt worden zonder de hele kaart opnieuw te tekenen.
// Zo spelen de animaties niet elke minuut opnieuw af.
let bijwerkers = [];

// Rustige uren krijgen op de balk hooguit de ruimte van 2 uur. Anders blijft er op een telefoon
// te weinig over voor de drukte. De nu-streep loopt daar dus langzamer.
const MAX_RUSTIG = 2 * UUR;
const breedte = blok => blok.soort === "groen" ? Math.min(blok.tot - blok.van, MAX_RUSTIG) : blok.tot - blok.van;

function tijdlijn(e) {
  const b = blokken(e);
  const begin = b[0].van;
  const eind = b.at(-1).tot;
  const totaal = b.reduce((som, blok) => som + breedte(blok), 0);
  // Tijdstip -> plek op de balk: tel de blokken ervoor op, plus het deel van het blok dat al voorbij is
  const plek = t => {
    let som = 0;
    for (const blok of b) {
      if (t < blok.tot) {
        som += (t - blok.van) / (blok.tot - blok.van) * breedte(blok);
        break;
      }
      som += breedte(blok);
    }
    return `${som / totaal * 100}%`;
  };

  const doos = el("div", "tijdlijn");
  const zin = el("p", "nu-zin");

  const balk = el("div", "balk");
  balk.setAttribute("aria-hidden", "true"); // de legenda eronder vertelt hetzelfde in tekst
  const rij = el("div", "blokken"); // apart van de streep, want deze rij schuift in beeld
  for (const blok of b.filter(blok => blok.tot > blok.van)) {
    const vak = el("span", `blok ${blok.soort}`);
    vak.style.flexGrow = breedte(blok) / MINUUT;
    rij.append(vak);
  }
  const streep = el("span", "nu-streep");
  balk.append(rij, streep);

  bijwerkers.push(() => {
    const nu = Date.now();
    zin.textContent = nuZin(b);
    streep.hidden = nu < begin || nu > eind;
    streep.style.left = plek(nu);
  });

  const uren = el("div", "uren");
  uren.setAttribute("aria-hidden", "true");
  const ruimteVoorEind = breedte(b[5]) >= UUR; // anders staan de laatste twee tijden over elkaar
  for (const [t, tekst, kant] of [
    [begin, tijd(begin), "links"],
    [b[1].van, tijd(b[1].van)],
    [b[2].van, tijd(b[2].van)],
    [b[3].van, tijd(b[3].van)],
    [b[5].van, "~" + tijd(b[5].van), ruimteVoorEind ? "" : "bijna-rechts"],
    ...(ruimteVoorEind ? [[eind, "24:00", "rechts"]] : []),
  ]) {
    const uur = el("span", kant, tekst);
    uur.style.left = plek(t);
    uren.append(uur);
  }

  const legenda = el("ul", "legenda");
  for (const blok of b.slice(1, 5)) {
    const regel = el("li");
    const schatting = blok.soort === "oranje" ? "~" : "";
    regel.append(
      el("span", `stip ${blok.soort}`),
      el("span", "", blok.label),
      el("span", "van-tot", `${schatting}${tijd(blok.van)}–${schatting}${tijd(blok.tot)}`),
    );
    legenda.append(regel);
  }

  doos.append(zin, balk, uren, legenda);
  return doos;
}

// "Feyenoord - Ajax (KNVB Beker)" -> teams ["Feyenoord", "Ajax"] en competitie "KNVB Beker"
function ontleed(naam) {
  const [, titel, competitie] = naam.match(/^(.*?)(?:\s*\(([^()]*)\))?$/);
  return { titel, competitie, teams: titel.split(" - ") };
}

// Soort wedstrijd: [herkennen aan, naam in beeld, class voor de tint in style.css]
const SOORTEN = [
  [/champions league/i, "Champions League", "cl"],
  [/europa league/i, "Europa League", "el"],
  [/conference league/i, "Conference League", "conference"],
  [/beker|cup/i, "Beker", "beker"],
  [/eredivisie/i, "Eredivisie", "eredivisie"],
  [/friendl/i, "Oefenwedstrijd", "overig"],
];

function soortVan(e, competitie = "") {
  if (e.soort === "interland") return { naam: competitie ? `Oranje · ${competitie}` : "Oranje", tint: "oranje-elftal" };
  if (e.soort === "concert") return { naam: "Concert", tint: "overig" };
  const gevonden = SOORTEN.find(([patroon]) => patroon.test(competitie));
  return gevonden ? { naam: gevonden[1], tint: gevonden[2] } : { naam: competitie, tint: "overig" };
}

const locatieLetOp = () => el("p", "let-op", "Let op: de locatie is nog niet bevestigd (misschien niet in De Kuip).");

// Zet de afteltekst neer; elk cijfer is een strook 0 t/m 9 die naar het juiste cijfer rolt
function zetAftellen(p, tekst) {
  if (p.dataset.tekst === tekst) return;
  const vorm = t => (t ?? "").replace(/\d/g, "0");
  if (vorm(p.dataset.tekst) !== vorm(tekst)) {
    const beeld = el("span");
    beeld.setAttribute("aria-hidden", "true");
    for (const teken of tekst) {
      if (/\d/.test(teken)) {
        const cijfer = el("span", "cijfer");
        cijfer.append(el("span", "strook", "0\n1\n2\n3\n4\n5\n6\n7\n8\n9"));
        beeld.append(cijfer);
      } else beeld.append(teken);
    }
    p.replaceChildren(beeld, el("span", "voorlezen")); // schermlezers krijgen de gewone tekst
  }
  p.dataset.tekst = tekst;
  p.querySelector(".voorlezen").textContent = tekst;
  const cijfers = tekst.match(/\d/g) ?? [];
  p.offsetHeight; // eerst op 0 laten tekenen, anders valt er niets te rollen
  p.querySelectorAll(".strook").forEach((strook, i) => strook.style.setProperty("--cijfer", cijfers[i]));
}

// Laat een <details> zacht open en dicht gaan. De class "uit" regelt de hoogte in style.css.
function klapZacht(details, kop, inhoud) {
  details.addEventListener("toggle", () => {
    details.offsetHeight; // eerst dicht tekenen, dan pas uitklappen
    details.classList.toggle("uit", details.open);
  });
  kop.addEventListener("click", klik => {
    if (!details.open || minderBeweging.matches) return; // gewoon door de browser laten doen
    klik.preventDefault(); // bij dichtklappen eerst de animatie, dan pas echt sluiten
    details.classList.toggle("uit");
  });
  inhoud.addEventListener("transitionend", einde => {
    if (einde.target === inhoud && !details.classList.contains("uit")) details.open = false;
  });
}

// Grote kaart voor de eerstvolgende wedstrijd
function groteKaart(e) {
  const { titel, competitie = e.competitie, teams } = ontleed(e.naam);
  const soort = soortVan(e, competitie);
  const kaart = el("article", `kaart groot ${soort.tint}`);
  if (soort.naam) kaart.append(el("p", "soort", soort.naam));
  const teller = el("p", "aftellen");
  kaart.append(teller);
  bijwerkers.push(() => zetAftellen(teller, aftellen(e.start)));

  const midden = el("div", "midden");
  if (e.tijdOnzeker) {
    midden.append(el("span", "tijd geen-tijd", datum(e.start)), el("span", "datum", "tijd nog niet bevestigd"));
  } else {
    midden.append(el("span", "tijd", tijd(e.start)), el("span", "datum", datum(e.start)));
  }

  const isDuel = teams.length === 2;
  const kop = el("h2", isDuel ? "duel" : "duel solo");
  if (isDuel) kop.append(el("span", "team", teams[0]), midden, el("span", "team", teams[1]));
  else kop.append(el("span", "team", titel), midden);
  kaart.append(kop);

  if (e.onzeker) kaart.append(locatieLetOp());
  if (!e.tijdOnzeker) kaart.append(tijdlijn(e));
  return kaart;
}

// Compacte regel voor latere wedstrijden. <details> klapt vanzelf open als je erop tikt.
function regel(e) {
  const { titel, competitie = e.competitie } = ontleed(e.naam);
  const soort = soortVan(e, competitie);
  const kop = el("summary", "regel-kop");
  const soortNaam = el("span", "schuif soort-schuif");
  soortNaam.append(el("span", "soort", soort.naam));
  kop.append(
    soortNaam, // pas zichtbaar als de regel open is (zie style.css)
    el("span", "regel-datum", datum(e.start)),
    el("span", "regel-naam", titel),
    el("span", e.tijdOnzeker ? "regel-onbekend" : "regel-tijd", e.tijdOnzeker ? "tijd nog niet bevestigd" : tijd(e.start)),
  );

  const binnen = el("div");
  if (e.onzeker) binnen.append(locatieLetOp());
  if (!e.tijdOnzeker) binnen.append(tijdlijn(e)); // zonder aanvangstijd geen balk
  const inhoud = el("div", "schuif");
  inhoud.append(binnen);

  const details = el("details");
  details.append(kop, inhoud);
  klapZacht(details, kop, inhoud);

  const li = el("li", `kaart regel ${soort.tint}`);
  li.append(details);
  return li;
}

// ---------- Starten ----------
let events = [];
let eerste = null;

function teken() {
  const komend = events.filter(e => !isVoorbij(e));
  // Alleen opnieuw tekenen als er een wedstrijd doorschuift, zodat opengeklapte regels open blijven
  if (!komend.length || komend[0] !== eerste) {
    eerste = komend[0];
    bijwerkers = [];
    const kaarten = komend.map((e, i) => i === 0 ? groteKaart(e) : regel(e));
    kaarten.forEach((kaart, i) => kaart.style.setProperty("--nr", i)); // om de beurt in beeld
    document.getElementById("volgende").replaceChildren(kaarten[0] ?? "Geen evenementen gepland.");
    document.getElementById("lijst").replaceChildren(...kaarten.slice(1));
  }
  bijwerkers.forEach(werkBij => werkBij());
}

Promise.all(["data/matches.json", "data/fotmob.json", "data/manual.json"].map(f => fetch(f).then(r => r.ok ? r.json() : [])))
  .then(lijsten => {
    events = lijsten.flat().sort((a, b) => new Date(a.start) - new Date(b.start));
    teken();
    setInterval(teken, MINUUT); // zo schuift de nu-streep mee
    document.addEventListener("visibilitychange", () => { if (!document.hidden) teken(); });
  });
