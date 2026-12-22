// Laat zien welke meldingen eraan komen, zonder iets te versturen.
// Starten: node scripts/toon-meldingen.mjs
import { readFile } from "node:fs/promises";
import { datum, tijd } from "../drukte.mjs";
import { meldingen } from "../meldingen.mjs";

const lees = async naam => JSON.parse(await readFile(new URL(`../data/${naam}.json`, import.meta.url), "utf8"));
const events = (await Promise.all(["matches", "fotmob", "manual"].map(lees))).flat();

const komend = events.flatMap(meldingen)
  .filter(m => m.moment > Date.now())
  .sort((a, b) => a.moment - b.moment);
for (const m of komend) console.log(`${datum(m.moment)} ${tijd(m.moment)}  ${m.titel} | ${m.tekst}`);
