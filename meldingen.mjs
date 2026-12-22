// Berekent per evenement welke meldingen er zijn, wanneer ze komen en wat erin staat.
// Dit bestand verstuurt niets: het geeft alleen een lijstje terug. De Worker (worker/) verstuurt.
// "verloopt" is het moment waarna een melding geen zin meer heeft, bijvoorbeeld als de telefoon uit stond.
import { MINUUT, UUR, tijd, dagGrenzen, blokken, ontleed } from "./drukte.mjs";

// Hier pas je de tijdstippen aan
const AVOND_ERVOOR = 4 * UUR;        // voor middernacht, dus om 20:00
const VOOR_DE_DRUKTE = 2 * UUR;      // voordat de aankomstdrukte begint
const VOOR_DE_RUST = 15 * MINUUT;    // voordat het weer rustig wordt

export function meldingen(e) {
  const { titel } = ontleed(e.naam);
  const start = Date.parse(e.start);
  const middernacht = dagGrenzen(start).begin;
  const avond = middernacht - AVOND_ERVOOR;
  const letOp = e.onzeker ? " Let op: misschien niet in De Kuip." : "";

  // Zonder aanvangstijd weten we de drukte niet, dus dan alleen een seintje de avond ervoor
  if (e.tijdOnzeker) {
    return [{ soort: "avond", moment: avond, verloopt: middernacht, titel: `Morgen ${titel}`, tekst: `Tijd nog niet bevestigd.${letOp}` }];
  }

  const [, aankomst, , , , naderhand] = blokken(e);
  const drukte = `Druk van ${tijd(aankomst.van)} tot ongeveer ${tijd(naderhand.van)}.${letOp}`;
  const bijnaRustig = naderhand.van - VOOR_DE_RUST;
  return [
    { soort: "avond", moment: avond, verloopt: middernacht, titel: `Morgen ${tijd(start)} ${titel}`, tekst: drukte },
    { soort: "vooraf", moment: aankomst.van - VOOR_DE_DRUKTE, verloopt: bijnaRustig, titel: `Vandaag ${tijd(start)} ${titel}`, tekst: drukte },
    { soort: "rustig", moment: bijnaRustig, verloopt: naderhand.van, titel: "Bijna weer rustig", tekst: `Vanaf ongeveer ${tijd(naderhand.van)} is de drukte voorbij.` },
  ];
}
