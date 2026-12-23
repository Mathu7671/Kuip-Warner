// De knop om meldingen aan of uit te zetten op dit apparaat.

// Adres van de Worker (zie worker/). Is dit leeg, dan blijft de knop verborgen.
export const WORKER = "https://kuip-warner.mathuvan-sinnarajah.workers.dev";

const stuur = async (pad, aanmelding) => {
  const antwoord = await fetch(`${WORKER}/${pad}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(aanmelding),
  });
  if (!antwoord.ok) throw new Error(`${pad}: ${antwoord.status}`);
};

export async function startMeldingen(vak) {
  if (!WORKER) return;
  const [knop, testKnop] = vak.querySelectorAll("button");
  const uitleg = vak.querySelector("p");
  vak.hidden = false;

  if (!("PushManager" in window) || !("serviceWorker" in navigator)) {
    // Op de iPhone bestaat push alleen in een app die op het beginscherm staat
    const iPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    uitleg.textContent = iPhone
      ? "Zet Kuip Warner eerst op je beginscherm: tik op Deel en dan op Zet op beginscherm. Open de app daarna vanaf daar."
      : "Deze browser kan geen meldingen ontvangen.";
    knop.hidden = true;
    return;
  }

  const registratie = await navigator.serviceWorker.ready;
  let aanmelding = await registratie.pushManager.getSubscription();

  function toon(tekst) {
    knop.textContent = aanmelding ? "Meldingen uitzetten" : "Meldingen aanzetten";
    testKnop.hidden = !aanmelding;
    uitleg.textContent = tekst ?? (aanmelding
      ? "Meldingen staan aan op dit apparaat."
      : "Krijg een seintje als het druk wordt rond De Kuip.");
  }

  async function zetAan() {
    // Eerst toestemming vragen: dat mag alleen direct na een tik
    if (await Notification.requestPermission() !== "granted") {
      return toon("Meldingen zijn geblokkeerd. Zet ze aan bij de instellingen van je telefoon of browser.");
    }
    const { sleutel } = await fetch(`${WORKER}/sleutel`).then(r => r.json());
    const nieuw = await registratie.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: sleutel });
    try {
      await stuur("aanmelden", nieuw);
    } catch (fout) {
      await nieuw.unsubscribe(); // anders lijkt het aan te staan terwijl de Worker ons niet kent
      throw fout;
    }
    aanmelding = nieuw;
    toon();
  }

  async function zetUit() {
    const oud = aanmelding;
    await oud.unsubscribe();
    aanmelding = null;
    toon();
    await stuur("afmelden", oud).catch(() => {}); // lukt dit niet, dan ruimt de Worker hem later zelf op
  }

  // Knop even uit tijdens het werk, en een nette tekst als het misgaat
  const bijTik = (doe, foutTekst) => async () => {
    knop.disabled = testKnop.disabled = true;
    try { await doe(); } catch (fout) { console.warn(fout); toon(foutTekst); }
    knop.disabled = testKnop.disabled = false;
  };
  knop.addEventListener("click", bijTik(() => aanmelding ? zetUit() : zetAan(), "Dat lukte niet. Probeer het later opnieuw."));
  testKnop.addEventListener("click", bijTik(async () => {
    await stuur("test", aanmelding);
    toon("Verstuurd. De melding komt binnen een paar tellen.");
  }, "De testmelding kon niet verstuurd worden."));

  toon();
  // Voor de zekerheid opnieuw doorgeven, voor als de Worker deze telefoon kwijt is
  if (aanmelding) stuur("aanmelden", aanmelding).catch(fout => console.warn(fout));
}
