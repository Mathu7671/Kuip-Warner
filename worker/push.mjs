// Eén pushbericht versleutelen en versturen, volgens de webstandaarden.
// De pushdienst (van Apple, Google, ...) bezorgt het bericht, maar kan het niet lezen:
// alleen de browser die zich aanmeldde heeft de sleutel. Alles gebruikt de ingebouwde crypto.
const { subtle } = crypto;
const EC = { name: "ECDH", namedCurve: "P-256" };
const tekst = t => new TextEncoder().encode(t);

export const naarBase64url = bytes =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const vanBase64url = s =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

const plak = (...delen) => new Uint8Array(delen.flatMap(d => [...new Uint8Array(d)]));

// Maakt uit een gedeeld geheim een sleutel van de gevraagde lengte
async function hkdf(geheim, salt, info, lengte) {
  const basis = await subtle.importKey("raw", geheim, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, basis, lengte * 8));
}

// Versleutelen (RFC 8291). Elk bericht krijgt een nieuw sleutelpaar en een nieuwe salt;
// alleen de test geeft die zelf mee.
export async function versleutel(bericht, { p256dh, auth }, {
  salt = crypto.getRandomValues(new Uint8Array(16)), paar,
} = {}) {
  paar ??= await subtle.generateKey(EC, true, ["deriveBits"]);
  const ontvanger = vanBase64url(p256dh);
  const afzender = await subtle.exportKey("raw", paar.publicKey);
  const ontvangerSleutel = await subtle.importKey("raw", ontvanger, EC, false, []);
  const gedeeld = await subtle.deriveBits({ name: "ECDH", public: ontvangerSleutel }, paar.privateKey, 256);

  const ikm = await hkdf(gedeeld, vanBase64url(auth), plak(tekst("WebPush: info\0"), ontvanger, afzender), 32);
  const sleutel = await hkdf(ikm, salt, tekst("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, salt, tekst("Content-Encoding: nonce\0"), 12);

  const aes = await subtle.importKey("raw", sleutel, "AES-GCM", false, ["encrypt"]);
  const inhoud = await subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, plak(tekst(bericht), [2])); // 2 = einde
  // Kop: salt, blokgrootte 4096, lengte van de sleutel, sleutel van de afzender
  return plak(salt, [0, 0, 16, 0], [65], afzender, inhoud);
}

// Handtekening waarmee de pushdienst ziet dat het bericht echt van onze server komt (VAPID, RFC 8292)
async function handtekening(endpoint, vapid, contact) {
  const deel = o => naarBase64url(tekst(JSON.stringify(o)));
  const geldigTot = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const inhoud = `${deel({ typ: "JWT", alg: "ES256" })}.${deel({ aud: new URL(endpoint).origin, exp: geldigTot, sub: contact })}`;
  const sleutel = await subtle.importKey("jwk", vapid.prive, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const teken = await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, sleutel, tekst(inhoud));
  return `vapid t=${inhoud}.${naarBase64url(teken)}, k=${vapid.publiek}`;
}

// Het vaste sleutelpaar van onze server: publiek gaat naar de app, privé blijft in de Worker
export async function maakVapid() {
  const paar = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return {
    publiek: naarBase64url(await subtle.exportKey("raw", paar.publicKey)),
    prive: await subtle.exportKey("jwk", paar.privateKey),
  };
}

// ttl = hoeveel seconden de pushdienst het bericht bewaart als de telefoon uit staat
export async function verstuur(aanmelding, bericht, { vapid, contact, ttl }) {
  return fetch(aanmelding.endpoint, {
    method: "POST",
    redirect: "manual",
    headers: {
      Authorization: await handtekening(aanmelding.endpoint, vapid, contact),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(Math.max(0, Math.floor(ttl))),
      Urgency: "high",
    },
    body: await versleutel(JSON.stringify(bericht), aanmelding.keys),
  });
}
