// Haalt de komende Eredivisie- en Champions League-wedstrijden van Feyenoord op en bewaart de thuiswedstrijden.
// De API-sleutel komt uit de omgevingsvariabele FOOTBALL_DATA_KEY (nooit in de code zetten!).
import { writeFile } from "node:fs/promises";

const KEY = process.env.FOOTBALL_DATA_KEY;
if (!KEY) { console.error("FOOTBALL_DATA_KEY ontbreekt"); process.exit(1); }

const FEYENOORD = 675;
const url = `https://api.football-data.org/v4/teams/${FEYENOORD}/matches?competitions=DED,CL&status=SCHEDULED,TIMED`;

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Throttling: de API vertelt in elke response hoeveel verzoeken je nog hebt
// (X-RequestsAvailable) en na hoeveel seconden de teller reset (X-RequestCounter-Reset).
async function haal(url, pogingen = 3) {
  for (let i = 0; i < pogingen; i++) {
    const res = await fetch(url, { headers: { "X-Auth-Token": KEY } });
    const over = Number(res.headers.get("X-RequestsAvailable"));
    const reset = Number(res.headers.get("X-RequestCounter-Reset"));
    if (res.status === 429) {
      const wacht = (reset || 60) + 1;
      console.log(`Te veel verzoeken, ${wacht}s wachten...`);
      await sleep(wacht * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`API gaf ${res.status}: ${await res.text()}`);
    if (over === 0 && reset) await sleep((reset + 1) * 1000); // bij een volgend verzoek
    return res.json();
  }
  throw new Error("Te vaak geprobeerd");
}

const data = await haal(url);
const matches = data.matches
  .filter(m => m.homeTeam.id === FEYENOORD)
  .map(m => ({
    naam: `${m.homeTeam.shortName ?? m.homeTeam.name} - ${m.awayTeam.shortName ?? m.awayTeam.name}`,
    start: m.utcDate,
    soort: "wedstrijd",
    competitie: m.competition.code === "CL" ? "Champions League" : "Eredivisie", // we vragen alleen DED en CL op
    // 00:00 UTC / status SCHEDULED = nog geen aanvangstijd vastgesteld (voorlopige datum)
    ...(m.status === "SCHEDULED" || m.utcDate.endsWith("T00:00:00Z") ? { tijdOnzeker: true } : {}),
  }));

// Veiligheid: een leeg antwoord overschrijft nooit de bestaande gegevens.
if (matches.length === 0) {
  console.warn("Geen wedstrijden ontvangen; data/matches.json blijft ongewijzigd.");
  process.exit(0);
}

await writeFile("data/matches.json", JSON.stringify(matches, null, 2) + "\n");
console.log(`${matches.length} thuiswedstrijden opgeslagen`);
