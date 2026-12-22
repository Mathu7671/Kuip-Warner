// De Worker: een klein programma bij Cloudflare. Het doet twee dingen:
//  1. fetch:     de app meldt een telefoon aan of af
//  2. scheduled: elke 5 minuten kijken of er een melding verstuurd moet worden
import { DurableObject } from "cloudflare:workers";
import { meldingen } from "../meldingen.mjs";
import { kalenderdag, UUR } from "../drukte.mjs";
import { maakVapid, vanBase64url, verstuur } from "./push.mjs";

const DAG = 24 * UUR;
const MAX_APPARATEN = 20; // het gratis pakket mag maar 50 verzoeken per keer doen
const DATA = ["matches", "fotmob", "manual"];

// Alleen adressen van echte pushdiensten, anders kan iemand ons berichten naar elke site laten sturen
const PUSHDIENSTEN = /^(fcm\.googleapis\.com|[\w.-]+\.push\.apple\.com|[\w.-]+\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com)$/;

function geldig(a) {
  try {
    const url = new URL(a.endpoint);
    return url.protocol === "https:" && !url.port && PUSHDIENSTEN.test(url.hostname) && a.endpoint.length < 2000
      && vanBase64url(a.keys.p256dh).length === 65 && vanBase64url(a.keys.auth).length === 16;
  } catch { return false; }
}

// De opslag: onthoudt de sleutels, de aangemelde telefoons en wat er al verstuurd is.
// Er is er precies één van, dus twee controles kunnen elkaar niet in de weg zitten.
export class Meldingen extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS apparaten (endpoint TEXT PRIMARY KEY, keys TEXT)");
      ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS verstuurd (id TEXT, endpoint TEXT, moment INTEGER, PRIMARY KEY (id, endpoint))");
      this.vapid = await ctx.storage.get("vapid");
      if (!this.vapid) await ctx.storage.put("vapid", this.vapid = await maakVapid());
    });
  }

  sql(vraag, ...waarden) { return this.ctx.storage.sql.exec(vraag, ...waarden).toArray(); }
  sleutel() { return this.vapid.publiek; }

  meldAan({ endpoint, keys }) {
    const bekend = this.sql("SELECT 1 FROM apparaten WHERE endpoint = ?", endpoint).length > 0;
    const [{ aantal }] = this.sql("SELECT COUNT(*) AS aantal FROM apparaten");
    if (!bekend && aantal >= MAX_APPARATEN) return false;
    this.sql("INSERT OR REPLACE INTO apparaten VALUES (?, ?)", endpoint, JSON.stringify({ p256dh: keys.p256dh, auth: keys.auth }));
    return true;
  }

  meldAf(endpoint) {
    this.sql("DELETE FROM apparaten WHERE endpoint = ?", endpoint);
    this.sql("DELETE FROM verstuurd WHERE endpoint = ?", endpoint);
  }

  // Geeft terug of het gelukt is
  async stuur(apparaat, bericht, verloopt) {
    try {
      const antwoord = await verstuur({ endpoint: apparaat.endpoint, keys: JSON.parse(apparaat.keys) }, bericht, {
        vapid: this.vapid, contact: this.env.APP_URL, ttl: (verloopt - Date.now()) / 1000,
      });
      // 404 en 410: deze telefoon heeft meldingen uitgezet of de app verwijderd
      if (antwoord.status === 404 || antwoord.status === 410) this.meldAf(apparaat.endpoint);
      else if (!antwoord.ok) console.error("Pushdienst gaf", antwoord.status, await antwoord.text());
      return antwoord.ok;
    } catch (fout) {
      console.error("Versturen mislukt:", fout);
      return false;
    }
  }

  async test(endpoint) {
    const [apparaat] = this.sql("SELECT * FROM apparaten WHERE endpoint = ?", endpoint);
    if (!apparaat) return false;
    return this.stuur(apparaat, { titel: "Het werkt!", tekst: "Zo zien de meldingen van Kuip Warner eruit.", tag: "test" }, Date.now() + UUR);
  }

  async controleer(events) {
    const nu = Date.now();
    this.sql("DELETE FROM verstuurd WHERE moment < ?", nu - 7 * DAG);
    const apparaten = this.sql("SELECT * FROM apparaten");
    const aanDeBeurt = events
      .filter(e => Math.abs(Date.parse(e.start) - nu) < 3 * DAG) // de rest hoeven we niet uit te rekenen
      .flatMap(e => meldingen(e).map(m => ({ ...m, wedstrijd: `${kalenderdag(e.start)} ${e.naam}` })))
      .filter(m => m.moment <= nu && nu < m.verloopt);

    await Promise.all(aanDeBeurt.flatMap(m => apparaten.map(async apparaat => {
      const id = `${m.wedstrijd} ${m.soort}`;
      if (this.sql("SELECT 1 FROM verstuurd WHERE id = ? AND endpoint = ?", id, apparaat.endpoint).length) return;
      // Eerst opschrijven, dan versturen: zo komt een melding nooit dubbel
      this.sql("INSERT INTO verstuurd VALUES (?, ?, ?)", id, apparaat.endpoint, nu);
      // Zelfde tag = de nieuwe melding vervangt de vorige over deze wedstrijd
      const gelukt = await this.stuur(apparaat, { titel: m.titel, tekst: m.tekst, tag: m.wedstrijd }, m.verloopt);
      if (!gelukt) this.sql("DELETE FROM verstuurd WHERE id = ? AND endpoint = ?", id, apparaat.endpoint); // straks opnieuw
    })));
  }
}

const opslag = env => env.MELDINGEN.get(env.MELDINGEN.idFromName("kuip"));

// Eén kapot bestand mag de andere wedstrijden niet tegenhouden
async function haalWedstrijden(env) {
  const lijsten = await Promise.all(DATA.map(async naam => {
    try {
      const antwoord = await fetch(`${env.APP_URL}data/${naam}.json`);
      if (!antwoord.ok) throw new Error(`status ${antwoord.status}`);
      return await antwoord.json();
    } catch (fout) {
      console.error(`${naam}.json niet opgehaald:`, fout);
      return [];
    }
  }));
  return lijsten.flat();
}

async function behandel(request, env) {
  const pad = `${request.method} ${new URL(request.url).pathname}`;
  if (pad === "GET /sleutel") return Response.json({ sleutel: await opslag(env).sleutel() });

  if (!["POST /aanmelden", "POST /afmelden", "POST /test"].includes(pad)) return new Response("Niet gevonden", { status: 404 });
  const aanmelding = await request.json().catch(() => null);
  if (!geldig(aanmelding)) return new Response("Ongeldige aanmelding", { status: 400 });

  if (pad === "POST /aanmelden") {
    const gelukt = await opslag(env).meldAan(aanmelding);
    return new Response(gelukt ? "ok" : "Vol", { status: gelukt ? 200 : 507 });
  }
  if (pad === "POST /afmelden") {
    await opslag(env).meldAf(aanmelding.endpoint);
    return new Response("ok");
  }
  const gelukt = await opslag(env).test(aanmelding.endpoint);
  return new Response(gelukt ? "ok" : "Niet verstuurd", { status: gelukt ? 200 : 502 });
}

export default {
  async fetch(request, env) {
    // De app staat op een ander adres dan de Worker; de browser vraagt daarom eerst of dat mag (CORS)
    const antwoord = request.method === "OPTIONS" ? new Response(null, { status: 204 }) : await behandel(request, env);
    const metKoppen = new Response(antwoord.body, antwoord);
    metKoppen.headers.set("Access-Control-Allow-Origin", new URL(env.APP_URL).origin);
    metKoppen.headers.set("Access-Control-Allow-Headers", "Content-Type");
    return metKoppen;
  },

  async scheduled(_, env) {
    await opslag(env).controleer(await haalWedstrijden(env));
  },
};
