const MINUUT = 60 * 1000;
const UUR = 60 * MINUUT;

// ---------- Tijden en datums (altijd Nederlandse tijd, 24-uursklok) ----------
const ZONE = "Europe/Amsterdam";
const tijd = d => new Date(d).toLocaleTimeString("nl-NL", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const datum = d => new Date(d).toLocaleDateString("nl-NL", { timeZone: ZONE, weekday: "short", day: "numeric", month: "short" });
// Kalenderdag als 2027-01-10 (en-CA schrijft datums zo); handig om dagen te vergelijken
const kalenderdag = d => new Date(d).toLocaleDateString("en-CA", { timeZone: ZONE });

function aftellen(start) {
  const dagen = Math.round((Date.parse(kalenderdag(start)) - Date.parse(kalenderdag(Date.now()))) / (24 * UUR));
  if (dagen <= 0) return "vandaag";
  return dagen === 1 ? "morgen" : `nog ${dagen} dagen`;
}

// ---------- Drukte berekenen (vuistregels uit het plan) ----------
// Geeft de blokken van de tijdlijn terug, op volgorde. Elk blok begint waar het vorige eindigt.
function blokken(e) {
  const concert = e.soort === "concert";
  const start = Date.parse(e.start);
  const eind = start + (concert ? 180 : 115) * MINUUT; // wedstrijd: 2 x 45 min + rust + blessuretijd
  const druk = start - 2 * UUR;
  const bijnaOver = eind + UUR;
  const rustig = bijnaOver + 30 * MINUUT;
  return [
    { soort: "groen", label: "Rustig", van: druk - UUR, tot: druk },
    { soort: "rood", label: "Druk: aankomst", van: druk, tot: start },
    { soort: "blauw", label: concert ? "Concert bezig" : "Wedstrijd bezig", van: start, tot: eind },
    { soort: "rood", label: "Druk: vertrek", van: eind, tot: bijnaOver },
    { soort: "oranje", label: "Bijna over (schatting)", van: bijnaOver, tot: rustig },
    { soort: "groen", label: "Weer rustig", van: rustig, tot: rustig + UUR },
  ];
}

// Tot wanneer blijft een evenement in beeld? Zonder aanvangstijd: tot en met de dag zelf.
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

function tijdlijn(e) {
  const b = blokken(e);
  const begin = b[0].van;
  const eind = b.at(-1).tot;
  const plek = t => `${(t - begin) / (eind - begin) * 100}%`; // tijdstip -> plek op de balk

  const doos = el("div", "tijdlijn");
  doos.append(el("p", "nu-zin", nuZin(b)));

  const balk = el("div", "balk");
  balk.setAttribute("aria-hidden", "true"); // de legenda eronder vertelt hetzelfde in tekst
  for (const blok of b) {
    const vak = el("span", `blok ${blok.soort}`);
    vak.style.flexGrow = (blok.tot - blok.van) / MINUUT; // breedte = duur
    balk.append(vak);
  }
  const nu = Date.now();
  if (nu >= begin && nu <= eind) {
    const streep = el("span", "nu-streep");
    streep.style.left = plek(nu);
    balk.append(streep);
  }

  const uren = el("div", "uren");
  uren.setAttribute("aria-hidden", "true");
  for (const [t, tekst] of [
    [b[1].van, tijd(b[1].van)],
    [b[2].van, tijd(b[2].van)],
    [b[3].van, tijd(b[3].van)],
    [b[5].van, "~" + tijd(b[5].van)],
  ]) {
    const uur = el("span", "", tekst);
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

  doos.append(balk, uren, legenda);
  return doos;
}

// "Feyenoord - Ajax (KNVB Beker)" -> teams ["Feyenoord", "Ajax"] en competitie "KNVB Beker"
function ontleed(naam) {
  const [, titel, competitie] = naam.match(/^(.*?)(?:\s*\(([^()]*)\))?$/);
  return { titel, competitie, teams: titel.split(" - ") };
}

// Soort wedstrijd: [herkennen aan, tekst op het label, class voor de tint in style.css]
const SOORTEN = [
  [/champions league/i, "Champions League", "cl"],
  [/europa league/i, "Europa League", "el"],
  [/conference league/i, "Conference League", "conference"],
  [/beker|cup/i, "Beker", "beker"],
  [/eredivisie/i, "Eredivisie", "eredivisie"],
  [/friendl/i, "Oefenwedstrijd", ""],
];

function soortLabel(e, competitie = "") {
  if (e.soort === "interland") return el("span", "soort oranje-elftal", "Oranje");
  if (e.soort === "concert") return el("span", "soort", "Concert");
  const gevonden = SOORTEN.find(([patroon]) => patroon.test(competitie));
  if (gevonden) return el("span", `soort ${gevonden[2]}`.trim(), gevonden[1]);
  return competitie ? el("span", "soort", competitie) : ""; // onbekend: neutrale tint
}

const locatieLetOp = () => el("p", "let-op", "Let op: de locatie is nog niet bevestigd (misschien niet in De Kuip).");

// Grote kaart voor de eerstvolgende wedstrijd
function groteKaart(e) {
  const { titel, competitie = e.competitie, teams } = ontleed(e.naam);
  const kaart = el("article", "kaart groot");
  kaart.append(el("p", "aftellen", aftellen(e.start)));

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

  const soort = el("p", "soort-regel");
  soort.append(soortLabel(e, competitie));
  kaart.append(soort);
  // Bij Oranje zegt het label niet welk toernooi het is, dus dat staat eronder
  if (competitie && e.soort === "interland") kaart.append(el("p", "competitie", competitie));
  if (e.onzeker) kaart.append(locatieLetOp());
  if (!e.tijdOnzeker) kaart.append(tijdlijn(e));
  return kaart;
}

// Compacte regel voor latere wedstrijden. <details> klapt vanzelf open als je erop tikt.
function regel(e) {
  const { titel, competitie = e.competitie } = ontleed(e.naam);
  const li = el("li", "kaart regel");
  const kop = el(e.tijdOnzeker ? "div" : "summary", "regel-kop");
  const naam = el("span", "regel-naam", titel);
  naam.append(soortLabel(e, competitie));
  kop.append(
    el("span", "regel-datum", datum(e.start)),
    naam,
    el("span", e.tijdOnzeker ? "regel-onbekend" : "regel-tijd", e.tijdOnzeker ? "tijd nog niet bevestigd" : tijd(e.start)),
  );
  const extra = [];
  if (competitie && e.soort === "interland") extra.push(el("p", "competitie", competitie));
  if (e.onzeker) extra.push(locatieLetOp());

  if (e.tijdOnzeker) {
    li.append(kop, ...extra);
  } else {
    const details = el("details");
    details.append(kop, ...extra, tijdlijn(e));
    li.append(details);
  }
  return li;
}

// ---------- Starten ----------
let events = [];
let eerste = null;

function teken() {
  const komend = events.filter(e => !isVoorbij(e));
  const volgende = document.getElementById("volgende");
  if (!komend.length) {
    volgende.textContent = "Geen evenementen gepland.";
    document.getElementById("lijst").replaceChildren();
    return;
  }
  volgende.replaceChildren(groteKaart(komend[0]));
  // De lijst alleen opnieuw tekenen als er een wedstrijd doorschuift, zodat opengeklapte regels open blijven
  if (komend[0] !== eerste) {
    eerste = komend[0];
    document.getElementById("lijst").replaceChildren(...komend.slice(1).map(regel));
  }
}

Promise.all(["data/matches.json", "data/fotmob.json", "data/manual.json"].map(f => fetch(f).then(r => r.ok ? r.json() : [])))
  .then(lijsten => {
    events = lijsten.flat().sort((a, b) => new Date(a.start) - new Date(b.start));
    teken();
    setInterval(teken, MINUUT); // zo schuift de nu-streep mee
    document.addEventListener("visibilitychange", () => { if (!document.hidden) teken(); });
  });
