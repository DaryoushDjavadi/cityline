/** Card of the view "Wellen": where the swell comes from and how big it is on every beach. */
import { metresText, type SeaReport } from "../render/surfForecast.ts";

export const surfReport: { read: () => SeaReport | null; pick: (x: number, z: number) => void } = { read: () => null, pick: () => {} };

let shown = "";

export function closeSurfReport(host: HTMLElement): void {
  if (!shown) return;
  shown = "";
  delete host.dataset.kind;
}

export function renderSurfReport(host: HTMLElement, close: () => void): void {
  const sea = surfReport.read();
  const text = JSON.stringify(sea, (_, v) => (typeof v === "number" ? Math.round(v * 10) / 10 : v));
  host.hidden = false;
  if (text === shown) return;
  shown = text;
  host.dataset.kind = "surf";
  host.innerHTML = `<div class="ov-leg-head"><strong>Wellen</strong><button type="button" class="ov-leg-close" aria-label="Wellen ausblenden">×</button></div>`;
  host.querySelector("button")!.addEventListener("click", close);
  if (!sea || sea.spots.length === 0) {
    host.insertAdjacentHTML("beforeend", `<p class="sf-none">Vor dieser Insel bricht gerade keine Welle.</p>`);
    return;
  }
  const turn = (Math.atan2(sea.toX, -sea.toZ) * 180) / Math.PI;
  host.querySelector("strong")!.insertAdjacentHTML("afterend", `<span class="sf-sea"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20"/><path d="M22 34V13m-6 7 6-7 6 7" transform="rotate(${turn.toFixed(0)} 22 22)"/></svg>aus <b>${sea.from}</b></span>`);
  const list = document.createElement("div");
  list.className = "sf-list";
  for (const spot of [...sea.spots].sort((a, b) => b.metres - a.metres)) {
    const row = document.createElement("button");
    row.type = "button";
    row.title = "Dorthin springen";
    row.innerHTML = `<b>${spot.reef}</b><strong>${metresText(spot.metres).replace(" m", " <small>m</small>")}</strong><i class="sf-${spot.trend === "fällt" ? "down" : spot.trend === "steigt" ? "up" : "same"}" aria-label="${spot.trend === "bleibt" ? "bleibt so" : spot.trend}">${spot.trend === "fällt" ? "↓" : spot.trend === "steigt" ? "↑" : "="}</i><span>${spot.name}, alle ${Math.round(spot.period)} s, Wind ${spot.wind}</span>`;
    row.addEventListener("click", () => surfReport.pick(spot.x, spot.z));
    list.append(row);
  }
  host.append(list);
}
