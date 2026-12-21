// Haalt de FotMob-agenda's (.ics) op voor Feyenoord en het Nederlands elftal.
// Aanvulling op football-data.org: beker, Europa League, Conference League, Nations League.
import { writeFile } from "node:fs/promises";

const AGENDA = id => `https://pub.fotmob.com/prod/pub/api/v2/calendar/team/${id}.ics`;
const KUIP = /feijenoord|kuip/i;
// Competities die al via football-data.org binnenkomen
const AL_GEDEKT = /^(Eredivisie|Champions League)$/i;

function parseIcs(tekst) {
  const regels = tekst.replace(/\r?\n[ \t]/g, "").split(/\r?\n/); // regelafbrekingen herstellen
  const events = [];
  let ev = null;
  for (const r of regels) {
    if (r === "BEGIN:VEVENT") ev = {};
    else if (r === "END:VEVENT") { events.push(ev); ev = null; }
    else if (ev) {
      const i = r.indexOf(":");
      const key = r.slice(0, i).split(";")[0];
      if (!(key in ev)) ev[key] = r.slice(i + 1); // alleen de eerste (de VALARM komt later)
    }
  }
  return events;
}

const ontsnap = s => s.replace(/\\n/g, "\n").replace(/\\([,;\\])/g, "$1");
const opmaakStrip = s => s.replace(/[^\p{L}\p{N}\s().\-']/gu, "").replace(/\s+/g, " ").trim();

async function agenda(id) {
  const res = await fetch(AGENDA(id));
  if (!res.ok) throw new Error(`FotMob ${id}: ${res.status}`);
  const events = parseIcs(await res.text());
  // Een agenda zonder één evenement is verdacht: dan stoppen we liever dan te overschrijven.
  if (events.length === 0) throw new Error(`FotMob ${id}: lege agenda`);
  return events;
}

function isoUit(d) { // 20270110T133000Z -> 2027-01-10T13:30:00Z
  return d.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, "$1-$2-$3T$4:$5:$6Z");
}

const resultaat = [];
const nu = Date.now();

// Feyenoord (FotMob-id 10235): thuiswedstrijden, behalve wat de API al levert
for (const e of await agenda(10235)) {
  const naam = opmaakStrip(ontsnap(e.SUMMARY ?? "")).replace(/\s*\(\d+-\d+\)$/, "");
  const comp = ontsnap(e.DESCRIPTION ?? "").split("\n").pop().trim();
  if (!naam.startsWith("Feyenoord -") || AL_GEDEKT.test(comp)) continue;
  if (new Date(isoUit(e.DTSTART)) < nu) continue;
  resultaat.push({ naam: `${naam} (${comp})`, start: isoUit(e.DTSTART), soort: "wedstrijd" });
}

// Nederlands elftal (FotMob-id 6708): thuiswedstrijden in De Kuip.
// Staat de plek er nog niet bij, dan nemen we hem mee met de markering 'onzeker'.
for (const e of await agenda(6708)) {
  const naam = opmaakStrip(ontsnap(e.SUMMARY ?? "")).replace(/\s*\(\d+-\d+\)$/, "");
  const comp = ontsnap(e.DESCRIPTION ?? "").split("\n").pop().trim();
  const plek = ontsnap(e.LOCATION ?? "");
  if (!naam.startsWith("Netherlands -")) continue;
  if (new Date(isoUit(e.DTSTART)) < nu) continue;
  if (plek && !KUIP.test(plek)) continue;
  resultaat.push({
    naam: `${naam} (${comp})`, start: isoUit(e.DTSTART), soort: "interland",
    ...(plek ? {} : { onzeker: true }),
  });
}

resultaat.sort((a, b) => a.start.localeCompare(b.start));
await writeFile("data/fotmob.json", JSON.stringify(resultaat, null, 2) + "\n");
console.log(`${resultaat.length} extra evenementen opgeslagen`);
