// Gedeelde rekenregels: de app (app.js) en de meldingen (meldingen.mjs) gebruiken dezelfde tijden.
// "export" betekent: andere bestanden mogen dit importeren.
export const MINUUT = 60 * 1000;
export const UUR = 60 * MINUUT;

// ---------- Tijden en datums (altijd Nederlandse tijd, 24-uursklok) ----------
const ZONE = "Europe/Amsterdam";
export const tijd = d => new Date(d).toLocaleTimeString("nl-NL", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const datum = d => new Date(d).toLocaleDateString("nl-NL", { timeZone: ZONE, weekday: "short", day: "numeric", month: "short" });
// Kalenderdag als 2027-01-10 (en-CA schrijft datums zo); handig om dagen te vergelijken
export const kalenderdag = d => new Date(d).toLocaleDateString("en-CA", { timeZone: ZONE });

// Middernacht aan het begin en het eind van de dag. We lopen per uur, omdat een dag
// 23 of 25 uur duurt als de klok verzet wordt.
export function dagGrenzen(moment) {
  const dag = kalenderdag(moment);
  let begin = Math.floor(moment / UUR) * UUR;
  let eind = begin + UUR;
  while (kalenderdag(begin - 1) === dag) begin -= UUR;
  while (kalenderdag(eind) === dag) eind += UUR;
  return { begin, eind };
}

// ---------- Drukte berekenen (vuistregels uit het plan) ----------
// Geeft de blokken van de tijdlijn terug, op volgorde. Elk blok begint waar het vorige eindigt.
export function blokken(e) {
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

// "Feyenoord - Ajax (KNVB Beker)" -> teams ["Feyenoord", "Ajax"] en competitie "KNVB Beker"
export function ontleed(naam) {
  const [, titel, competitie] = naam.match(/^(.*?)(?:\s*\(([^()]*)\))?$/);
  return { titel, competitie, teams: titel.split(" - ") };
}
