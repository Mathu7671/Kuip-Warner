// Rekent per evenement de drukke tijdvakken uit (vuistregels uit het plan).
const UUR = 60 * 60 * 1000;

function drukteTijden(start, soort) {
  const aftrap = new Date(start);
  // Vooraf: 2 uur voor aftrap tot aftrap
  const voor = { van: new Date(aftrap - 2 * UUR), tot: aftrap };
  // Na afloop: aftrap + 1u55 tot 1 uur daarna (concert: ruwweg 3 uur)
  const duur = soort === "concert" ? 3 * UUR : 1.9167 * UUR;
  const eind = new Date(aftrap.getTime() + duur);
  const na = { van: eind, tot: new Date(eind.getTime() + UUR) };
  return { voor, na };
}

const tijd = d => d.toLocaleTimeString("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" });
const dag = d => d.toLocaleDateString("nl-NL", { timeZone: "Europe/Amsterdam", weekday: "long", day: "numeric", month: "long" });

function kaart(e, groot) {
  const t = drukteTijden(e.start, e.soort);
  const li = document.createElement(groot ? "div" : "li");
  li.className = "kaart" + (groot ? " groot" : "");
  const drukte = e.tijdOnzeker ? "" : `Druk vooraf: <span class="druk">${tijd(t.voor.van)}–${tijd(t.voor.tot)}</span><br>
    Druk na afloop: <span class="druk">${tijd(t.na.van)}–${tijd(t.na.tot)}</span>`;
  li.innerHTML = `<strong></strong><br><span class="dag"></span><br>${drukte}`;
  li.querySelector("strong").textContent = e.naam;
  if (e.onzeker) li.insertAdjacentHTML("beforeend", '<br><em>Let op: de locatie is nog niet bevestigd (misschien niet in De Kuip).</em>');
  li.querySelector(".dag").textContent = e.tijdOnzeker
    ? dag(new Date(e.start)) + " (aanvangstijd nog niet vastgesteld, drukte volgt)"
    : dag(new Date(e.start)) + ", aftrap " + tijd(new Date(e.start));
  return li;
}

Promise.all(["data/matches.json", "data/fotmob.json", "data/manual.json"].map(f => fetch(f).then(r => r.ok ? r.json() : [])))
  .then(lijsten => {
  const events = lijsten.flat();
  const komend = events.filter(e => new Date(e.start) > Date.now())
                       .sort((a, b) => new Date(a.start) - new Date(b.start));
  const volgende = document.getElementById("volgende");
  if (!komend.length) { volgende.textContent = "Geen evenementen gepland."; return; }
  volgende.appendChild(kaart(komend[0], true));
  komend.slice(1).forEach(e => document.getElementById("lijst").appendChild(kaart(e, false)));
});
