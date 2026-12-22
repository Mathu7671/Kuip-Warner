// Starten: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { meldingen } from "../meldingen.mjs";

const momenten = e => meldingen(e).map(m => new Date(m.moment).toISOString());

test("middagwedstrijd: drie meldingen met de juiste tijd en tekst", () => {
  const e = { naam: "Feyenoord - PSV", start: "2027-01-10T13:30:00Z", soort: "wedstrijd" }; // 14:30 in Nederland
  assert.deepEqual(momenten(e), ["2027-01-09T19:00:00.000Z", "2027-01-10T09:30:00.000Z", "2027-01-10T16:40:00.000Z"]);
  const [avond, vooraf, rustig] = meldingen(e);
  assert.equal(avond.titel, "Morgen 14:30 Feyenoord - PSV");
  assert.equal(avond.tekst, "Druk van 12:30 tot ongeveer 17:55.");
  assert.equal(vooraf.titel, "Vandaag 14:30 Feyenoord - PSV");
  assert.equal(rustig.tekst, "Vanaf ongeveer 17:55 is de drukte voorbij.");
});

test("zomertijd: op de dag dat de klok verzet wordt is de avond ervoor nog steeds 20:00", () => {
  const e = { naam: "Feyenoord - Ajax", start: "2027-03-28T12:30:00Z", soort: "wedstrijd" };
  assert.equal(momenten(e)[0], "2027-03-27T19:00:00.000Z"); // 20:00 wintertijd
  assert.equal(meldingen(e)[0].titel, "Morgen 14:30 Feyenoord - Ajax");
});

test("concert duurt langer dan een wedstrijd", () => {
  const e = { naam: "Concert", start: "2027-06-12T18:00:00Z", soort: "concert" };
  assert.equal(meldingen(e)[0].tekst, "Druk van 18:00 tot ongeveer 00:30.");
});

test("tijd nog niet bevestigd: alleen de avond ervoor", () => {
  const e = { naam: "Feyenoord - NEC", start: "2027-02-13T00:00:00Z", soort: "wedstrijd", tijdOnzeker: true };
  assert.deepEqual(momenten(e), ["2027-02-12T19:00:00.000Z"]);
  assert.equal(meldingen(e)[0].tekst, "Tijd nog niet bevestigd.");
});

test("onzekere locatie wordt gemeld en de competitie valt weg uit de titel", () => {
  const e = { naam: "Netherlands - Portugal (Nations League)", start: "2027-03-27T19:45:00Z", soort: "interland", onzeker: true };
  const [avond] = meldingen(e);
  assert.equal(avond.titel, "Morgen 20:45 Netherlands - Portugal");
  assert.match(avond.tekst, /misschien niet in De Kuip/);
});
