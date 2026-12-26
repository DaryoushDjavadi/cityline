/**
 * 0.137: Dev-Menü (in den Einstellungen und im Park-Menü): camera sensitivities with live values,
 * a toggleable stats overlay, time-of-day / weather preview, camera info + reset and a money boost.
 */
import { DEV_DEFAULTS, devPreview, devPrefs, onDevPrefs, setDevPreview, setDevPrefs, type DevPrefs } from "../game/devPrefs.ts";
import { gameSpeed, speedLabel } from "../game/gameSpeed.ts";

export interface DevHooks {
  stats: () => Record<string, string | number>;
  money: () => string;
  cameraInfo: () => string;
  resetCamera: () => void;
}

const SLIDERS: { key: keyof Omit<DevPrefs, "stats">; label: string }[] = [
  { key: "orbit", label: "Orbit / Drehen" },
  { key: "pan", label: "Schieben" },
  { key: "zoom", label: "Zoom" },
  { key: "look", label: "Zu-Fuß-Blick" },
];

const TIMES: [string, number | null][] = [["Live", null], ["Morgen", 8], ["Mittag", 13], ["Abend", 19.5], ["Nacht", 23.5]];
const WEATHER: [string, "clear" | "cloud" | "rain" | null][] = [["Live", null], ["Sonne", "clear"], ["Wolken", "cloud"], ["Regen", "rain"]];

let panel: HTMLElement | null = null;
let openFn: (() => void) | null = null;

/** 0.210.1: Dev UI (Dev-Menü, Streit testen) is visible in DEV builds or when unlocked via ?dev=1. */
export function isDevUiEnabled(): boolean {
  try {
    if (import.meta.env.DEV) return true;
    const qs = new URLSearchParams(window.location.search);
    if (qs.get("dev") === "1") {
      localStorage.setItem("cityline_dev", "1");
      return true;
    }
    if (qs.get("dev") === "0") {
      localStorage.removeItem("cityline_dev");
      return false;
    }
    return localStorage.getItem("cityline_dev") === "1";
  } catch {
    return false;
  }
}

export function openDevMenu(): void {
  openFn?.();
}

const fmt = (v: number) => `${v.toFixed(2)}×`;

export function mountDevMenu(hooks: DevHooks): void {
  if (panel) return;
  panel = document.createElement("aside");
  panel.id = "dev-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Dev-Menü");
  const sliders = SLIDERS.map(({ key, label }) => `
    <label class="dev-slider"><span>${label}</span>
      <input type="range" min="0.25" max="2.5" step="0.05" data-sens="${key}" aria-label="${label} Empfindlichkeit" />
      <b data-val="${key}">1.00×</b>
    </label>`).join("");
  panel.innerHTML = `
    <header class="dev-head"><b>Dev-Menü</b><button type="button" data-dev="close" aria-label="Schließen">×</button></header>
    <section><h4>Empfindlichkeit</h4>${sliders}
      <button type="button" class="dev-btn" data-dev="reset-sens">Zurücksetzen</button></section>
    <section><h4>Anzeige</h4>
      <label class="dev-check"><input type="checkbox" data-dev="stats" /> Stats-Overlay (FPS, Draw Calls, NPCs …)</label></section>
    <section><h4>Tageszeit <small>(nur Vorschau auf diesem Gerät)</small></h4>
      <div class="dev-chips" data-group="time">${TIMES.map(([label, hour]) => `<button type="button" data-hour="${hour ?? ""}">${label}</button>`).join("")}</div>
      <label class="dev-slider"><span>Uhrzeit</span><input type="range" min="0" max="24" step="0.25" data-dev="hour" aria-label="Uhrzeit" /><b data-val="hour">Live</b></label></section>
    <section><h4>Wetter <small>(Vorschau)</small></h4>
      <div class="dev-chips" data-group="weather">${WEATHER.map(([label, w]) => `<button type="button" data-weather="${w ?? ""}">${label}</button>`).join("")}</div></section>
    <section><h4>Kamera</h4><p class="dev-cam" data-dev="cam">–</p>
      <button type="button" class="dev-btn" data-dev="cam-reset">Kamera zurücksetzen</button></section>
    <section><h4>Testen</h4>
      <button type="button" class="dev-btn dev-money" data-dev="money">+50.000 €</button>
      <p class="dev-note" data-dev="note"></p></section>`;
  document.body.appendChild(panel);
  const p = panel;
  const q = <T extends HTMLElement>(sel: string) => p.querySelector(sel) as T;

  const paint = (prefs: DevPrefs) => {
    for (const { key } of SLIDERS) {
      q<HTMLInputElement>(`[data-sens="${key}"]`).value = String(prefs[key]);
      q<HTMLElement>(`[data-val="${key}"]`).textContent = fmt(prefs[key]);
    }
    q<HTMLInputElement>('[data-dev="stats"]').checked = prefs.stats;
    stats.hidden = !prefs.stats;
  };
  const paintPreview = () => {
    const pv = devPreview();
    q<HTMLInputElement>('[data-dev="hour"]').value = String(pv.hour ?? 12);
    q<HTMLElement>('[data-val="hour"]').textContent = pv.hour === null ? "Live" : `${String(Math.floor(pv.hour)).padStart(2, "0")}:${String(Math.round((pv.hour % 1) * 60)).padStart(2, "0")}`;
    for (const b of p.querySelectorAll<HTMLButtonElement>("[data-hour]")) b.classList.toggle("on", (b.dataset.hour === "" ? null : Number(b.dataset.hour)) === pv.hour);
    for (const b of p.querySelectorAll<HTMLButtonElement>("[data-weather]")) b.classList.toggle("on", (b.dataset.weather || null) === pv.weather);
  };

  p.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement;
    const key = input.dataset.sens as keyof DevPrefs | undefined;
    if (key) {
      const value = Math.round(Number(input.value) * 20) / 20;
      setDevPrefs({ [key]: value } as Partial<DevPrefs>);
      return;
    }
    if (input.dataset.dev === "hour") {
      setDevPreview({ hour: Number(input.value) % 24 });
      paintPreview();
    }
  });
  p.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.dataset.dev === "stats") setDevPrefs({ stats: input.checked });
  });
  p.addEventListener("click", (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>("button");
    if (!el) return;
    if (el.dataset.dev === "close") p.hidden = true;
    else if (el.dataset.dev === "reset-sens") setDevPrefs({ orbit: DEV_DEFAULTS.orbit, pan: DEV_DEFAULTS.pan, zoom: DEV_DEFAULTS.zoom, look: DEV_DEFAULTS.look });
    else if (el.dataset.dev === "cam-reset") hooks.resetCamera();
    else if (el.dataset.dev === "money") q<HTMLElement>('[data-dev="note"]').textContent = hooks.money();
    else if (el.dataset.hour !== undefined) {
      setDevPreview({ hour: el.dataset.hour === "" ? null : Number(el.dataset.hour) });
      paintPreview();
    } else if (el.dataset.weather !== undefined) {
      setDevPreview({ weather: (el.dataset.weather || null) as "clear" | "cloud" | "rain" | null });
      paintPreview();
    }
  });
  for (const type of ["pointerdown", "wheel", "touchstart"]) p.addEventListener(type, (event) => event.stopPropagation(), { passive: true });

  // Stats overlay: FPS + frame time from its own rAF loop, the rest from the game.
  const stats = document.createElement("pre");
  stats.id = "dev-stats";
  stats.hidden = true;
  stats.setAttribute("aria-hidden", "true");
  document.body.appendChild(stats);
  let frames = 0;
  let worst = 0;
  let last = performance.now();
  let windowStart = last;
  const loop = (now: number) => {
    const dt = now - last;
    last = now;
    if (!stats.hidden || !p.hidden) {
      frames += 1;
      worst = Math.max(worst, dt);
      if (now - windowStart >= 500) {
        const fps = (frames * 1000) / (now - windowStart);
        if (!stats.hidden) {
          const rows: [string, string | number][] = [["FPS", fps.toFixed(0)], ["Frame", `${(1000 / Math.max(1, fps)).toFixed(1)} ms (max ${worst.toFixed(0)})`], ["Tempo", speedLabel(gameSpeed())]];
          try {
            for (const [k, v] of Object.entries(hooks.stats())) rows.push([k, typeof v === "number" ? v.toLocaleString("de-DE") : v]);
          } catch {
            /* game not ready */
          }
          stats.textContent = rows.map(([k, v]) => `${k.padEnd(10)} ${v}`).join("\n");
        }
        if (!p.hidden) q<HTMLElement>('[data-dev="cam"]').textContent = hooks.cameraInfo();
        frames = 0;
        worst = 0;
        windowStart = now;
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  onDevPrefs(paint);
  paint(devPrefs());
  paintPreview();
  openFn = () => {
    p.hidden = !p.hidden;
    if (!p.hidden) q<HTMLElement>('[data-dev="cam"]').textContent = hooks.cameraInfo();
  };

  // Entry in the city settings panel (only when Dev UI is enabled).
  const settings = isDevUiEnabled() ? document.querySelector<HTMLElement>("#demand") : null;
  if (settings) {
    const row = document.createElement("section");
    row.className = "dev-entry";
    row.innerHTML = '<h3 class="audio-head">Entwickler</h3><button type="button" class="dev-open">Dev-Menü öffnen</button>';
    row.querySelector("button")?.addEventListener("click", (event) => {
      event.stopPropagation();
      openDevMenu();
    });
    settings.appendChild(row);
  }
}
