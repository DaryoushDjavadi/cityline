import type { SimMeta } from "../../../shared/src/index.ts";

/**
 * Obere Leiste „Freie Sicht“: nur Geld, Einwohner und Uhr liegen über der Stadt.
 * Alles Weitere steckt in der Wertetafel, Warnungen kommen als rote Fahne.
 */

/** Erklärung je Zeile, erscheint beim Antippen direkt darunter. */
const HILFE: Record<string, string> = {
  funds: "Dein Geld zum Bauen und Handeln. Daneben steht, was Steuern und laufende Kosten gerade bringen.",
  pop: "Menschen in bebauten Wohnungen. Mehr Wohnraum und gute Versorgung lassen die Stadt wachsen.",
  jobs: "Arbeitsplätze in Gewerbe, Industrie und Betrieben. Ohne Jobs bleiben Erwachsene arbeitslos und verdienen weniger.",
  power: "Bedarf / Leistung gerade jetzt. Abends braucht die Stadt am meisten. Ein Kraftwerk antippen zeigt alles genau.",
  water: "Verbrauch / Kapazität. Wasserwerke speisen die Leitungen; ohne Wasser stockt Wachstum und Versorgung.",
  food: "Vorrat in der Stadt. Daneben stehen Bedarf und Erzeugung (Höfe). Reicht die Versorgung nicht, hungert die Stadt.",
  wood: "Bauholz aus Holzfällerhütten und Sägewerken. Häuser und viele Gebäude brauchen Holz zum Bauen. Holzfällerhütten selbst kosten kein Holz.",
  steel: "Stahl aus dem Bergwerk: Arbeiter fördern Erz, der Schmelzofen macht Stahl. Den brauchst du für Achterbahn-Schienen und Stationen.",
  traffic: "Auslastung der Straßen. Hohe Werte bedeuten Stau — mehr Straßen und kürzere Wege entlasten.",
};

export type Flag = { key: string; icon: string; text: string };

const ICON = {
  euro: '<path d="M17.5 6.5A7 7 0 1 0 17.5 17.5"/><path d="M4 10.4h9M4 13.6h8"/>',
  food: '<path d="M12 21V8"/><path d="M12 12c-3 0-5-2-5-5 3 0 5 2 5 5ZM12 12c3 0 5-2 5-5-3 0-5 2-5 5ZM12 17c-3 0-5-2-5-5M12 17c3 0 5-2 5-5M12 8c-1.600-1.600-1.600-3.600 0-5 1.600 1.400 1.600 3.400 0 5Z"/>',
  power: '<path d="M13 3 6 13h5l-1 8 8-11h-5Z"/>',
  water: '<path d="M12 3s6 6.500 6 10.500a6 6 0 0 1-12 0C6 9.500 12 3 12 3Z"/>',
};

/** Versorgung gilt ab hier als knapp. */
const TIGHT = 0.95;

/** Was der Stadt gerade fehlt, das Dringendste zuerst. Wie viele zu sehen sind, regelt leisten.css. */
export function cityFlags(meta: SimMeta, hungry: boolean): Flag[] {
  const { funds, powerUsed, powerCapacity, waterUsed, waterCapacity } = meta.stats;
  const flags: Flag[] = [];
  if (funds < 0) flags.push({ key: "funds", icon: ICON.euro, text: "Kasse leer" });
  if (hungry) flags.push({ key: "food", icon: ICON.food, text: "Nahrung fehlt" });
  if (powerUsed > powerCapacity) flags.push({ key: "power", icon: ICON.power, text: "Strom fehlt" });
  else if (powerCapacity > 0 && powerUsed >= powerCapacity * TIGHT) flags.push({ key: "power", icon: ICON.power, text: "Strom knapp" });
  if (waterUsed > waterCapacity) flags.push({ key: "water", icon: ICON.water, text: "Wasser fehlt" });
  else if (waterCapacity > 0 && waterUsed >= waterCapacity * TIGHT) flags.push({ key: "water", icon: ICON.water, text: "Wasser knapp" });
  return flags;
}

export interface Werte {
  setClock: (clock: string, weather: string) => void;
  /** Name under the clock (PC) and how much of the season is over, null = it never ends. */
  setSeason: (id: string, name: string, part: number | null, left: string) => void;
  /** Direction of view: 0 = looking north. Turns the ring around the clock. */
  setCompass: (view: number) => void;
  setSupply: (key: "power" | "water", used: number, capacity: number) => void;
  setFlags: (flags: Flag[]) => void;
}

export function mountWerte(): Werte {
  const need = <T extends Element = HTMLElement>(selector: string): T => {
    const node = document.querySelector<T>(selector);
    if (!node) throw new Error(`Element fehlt: ${selector}`);
    return node;
  };
  const panel = need("#city-stats");
  const actions = need("#top-actions");
  const menu = need<HTMLButtonElement>("#top-menu");
  const dial = need<HTMLButtonElement>("#dial");
  const season = need("#dial-season");
  const hour = need<SVGElement>("#dial-hour");
  const minute = need<SVGElement>("#dial-min");
  const flagHost = need("#flaggen");
  const ring = need<SVGElement>("#compass");
  let shownTurn = NaN;
  const topbar = need("#topbar");
  const openers = [...topbar.querySelectorAll<HTMLButtonElement>("[data-werte]")];
  const rows = [...panel.querySelectorAll<HTMLElement>(".stat")];

  const showRow = (key: string | null) => {
    for (const row of rows) {
      const on = row.dataset.stat === key;
      row.setAttribute("aria-expanded", String(on));
      let help = row.querySelector<HTMLElement>(".stat-hilfe");
      if (!on) help?.remove();
      else if (!help) {
        help = document.createElement("p");
        help.className = "stat-hilfe";
        help.textContent = HILFE[key!] ?? "";
        row.append(help);
      }
    }
  };
  const setPanel = (open: boolean) => {
    panel.hidden = !open;
    document.body.dataset.tafel = open ? "on" : "off";
    for (const opener of openers) opener.setAttribute("aria-expanded", String(open));
    if (!open) showRow(null);
  };
  const setMenu = (open: boolean) => {
    actions.dataset.open = open ? "on" : "off";
    menu.setAttribute("aria-expanded", String(open));
  };

  topbar.addEventListener("click", (event) => {
    const opener = (event.target as HTMLElement).closest<HTMLElement>("[data-werte]");
    if (!opener) return;
    // The coin, the residents and the clock toggle; a flag always opens its own row
    const flag = opener.classList.contains("flagge");
    setMenu(false);
    setPanel(flag || panel.hidden);
    if (flag) showRow(opener.dataset.werte!);
  });
  need("#werte-close").addEventListener("click", () => setPanel(false));
  for (const row of rows) {
    const toggle = () => showRow(row.getAttribute("aria-expanded") === "true" ? null : row.dataset.stat!);
    row.addEventListener("click", toggle);
    row.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      toggle();
    });
  }
  menu.addEventListener("click", () => {
    setPanel(false);
    setMenu(actions.dataset.open !== "on");
  });
  actions.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("button")) setMenu(false);
  });
  document.addEventListener("pointerdown", (event) => {
    if (!(event.target instanceof Node) || topbar.contains(event.target)) return;
    setMenu(false);
    setPanel(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setMenu(false);
    setPanel(false);
  });
  setPanel(false);
  setMenu(false);

  let flagKey = "";
  return {
    setSeason(id, name, part, left) {
      const sign = `${id}|${part === null ? "" : Math.round(part * 100)}`;
      if (season.dataset.sign !== sign) {
        season.dataset.sign = sign;
        season.dataset.season = id;
        season.querySelector("b")!.textContent = name;
        season.querySelector("i")!.hidden = part === null;
        season.querySelector("u")!.style.width = `${Math.round((part ?? 1) * 100)}%`;
      }
      if (season.title !== left) season.title = left;
    },
    setClock(clock, weather) {
      const [h = 0, m = 0] = clock.split(":").map(Number);
      hour.setAttribute("transform", `rotate(${(h % 12) * 30 + m / 2} 40 40)`);
      minute.setAttribute("transform", `rotate(${m * 6} 40 40)`);
      dial.dataset.night = h < 6 || h >= 20 ? "on" : "off";
      const label = `${clock} Uhr, ${weather}`;
      if (dial.title === label) return;
      dial.title = label;
      dial.setAttribute("aria-label", label);
    },
    setCompass(view) {
      const turn = Math.round((view * 180) / Math.PI);
      if (turn === shownTurn) return;
      shownTurn = turn;
      ring.setAttribute("transform", `rotate(${turn} 50 50)`);
    },
    setSupply(key, used, capacity) {
      const bar = need(`#${key}-bar`);
      const share = capacity > 0 ? used / capacity : used > 0 ? 1 : 0;
      bar.style.width = `${Math.round(Math.min(1, share) * 100)}%`;
      bar.dataset.tone = share >= TIGHT ? "bad" : "good";
    },
    setFlags(flags) {
      const key = flags.map((flag) => flag.text).join("|");
      if (key === flagKey) return;
      flagKey = key;
      flagHost.replaceChildren(...flags.map((flag) => {
        const node = document.createElement("button");
        node.type = "button";
        node.className = "flagge";
        node.dataset.werte = flag.key;
        node.title = flag.text;
        node.setAttribute("aria-label", flag.text);
        node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${flag.icon}</svg><b>${flag.text}</b>`;
        return node;
      }));
    },
  };
}
