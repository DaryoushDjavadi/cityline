/**
 * Dev menu: three quick clicks on "Bauen" open it, then it stays on the screen until it is closed with ×.
 * A small window that can be moved and folded, so the wave behind it stays in view. Waves, time of day and
 * weather count for everybody in the room, camera feel and statistics only for this device.
 */
import "./devMenu.css";
import { DEV_DEFAULTS, devPrefs, devTune, onDevPrefs, setDevPrefs, type DevPrefs } from "../game/devPrefs.ts";
import { gameSpeed, speedLabel } from "../game/gameSpeed.ts";
import { SEASON_INFO, SEASONS, type SeasonId } from "../../../shared/src/season.ts";
import type { SkyKind } from "../../../shared/src/climate.ts";
import { plainWave, WAVE_KINDS, WAVE_LIMITS, type DevTune, type WaveTune } from "../../../shared/src/devTune.ts";
import { metresText } from "../render/surfForecast.ts";
import type { WaveDebugConfig, WaveDebugReadout } from "../render/waveDebug.ts";

export interface DevHooks {
  stats: () => Record<string, string | number>;
  money: () => string;
  coins: () => string;
  cameraInfo: () => string;
  resetCamera: () => void;
  /** New settings for the whole room. */
  tune: (next: DevTune) => void;
  /** Send a wave now. Returns what to tell the player. */
  sendWave: () => string;
  /** Break the player looks at: name of the reef and average height. */
  wave: () => { reef: string; metres: number } | null;
  /** Trigger a visible storm now. */
  triggerStorm?: () => string;
  /** Trigger a tornado now. */
  triggerTornado?: () => string;
  /** Stop any active storm or tornado. */
  stopStorm?: () => string;
  /** Toggleable 3D wave debug overlays. */
  waveDebug?: {
    getConfig: () => Readonly<WaveDebugConfig>;
    setConfig: (patch: Partial<WaveDebugConfig>) => void;
    toggleAll: (on: boolean) => void;
    clearBuoys: () => void;
    readout: () => WaveDebugReadout | null;
  };
}

type Slide = Exclude<keyof WaveTune, "kind">;
const WAVES: { key: Slide; label: string; low: string; high: string }[] = [
  { key: "height", label: "Höhe", low: "klein", high: "riesig" },
  { key: "steep", label: "Steilheit", low: "flach", high: "steil" },
  { key: "hollow", label: "Tube", low: "weich", high: "hohl" },
  { key: "pace", label: "Tempo", low: "langsam", high: "schnell" },
  { key: "gap", label: "Abstand", low: "dicht", high: "selten" },
  { key: "rough", label: "Unruhe", low: "glatt", high: "ruppig" },
];
const PRESETS: { name: string; wave: Partial<WaveTune> }[] = [
  { name: "Zum Üben", wave: { height: 0.6, steep: 0.85, hollow: 0.35, pace: 0.8, rough: 0.4 } },
  { name: "Tube", wave: { steep: 1.15, hollow: 1.4, rough: 0.3, kind: 1 } },
  { name: "Riesen", wave: { height: 1.2, rough: 0.7, kind: WAVE_KINDS.length - 1 } },
  { name: "Sturm", wave: { height: 1.35, steep: 1.2, hollow: 0.7, pace: 1.2, gap: 0.7, rough: 2 } },
];
const FEEL: { key: keyof Omit<DevPrefs, "stats" | "record">; label: string }[] = [
  { key: "orbit", label: "Drehen" },
  { key: "pan", label: "Schieben" },
  { key: "zoom", label: "Zoom" },
  { key: "look", label: "Blick zu Fuß" },
];
const TIMES: [string, number | null][] = [["Läuft", null], ["Morgen", 7], ["Mittag", 13], ["Abend", 19.5], ["Nacht", 23.5]];
const WEATHER: [string, SkyKind | null][] = [["Von selbst", null], ["Sonne", "clear"], ["Wolken", "cloud"], ["Regen", "rain"], ["Gewitter", "storm"], ["Nebel", "fog"]];
const TABS = [["wave", "Wellen"], ["sky", "Himmel"], ["cam", "Kamera"], ["test", "Testen"]] as const;
type Tab = (typeof TABS)[number][0];

const KEY = "cityline.devmenu";
let panel: HTMLElement | null = null;
let openFn: (() => void) | null = null;
let paintFn: (() => void) | null = null;

/** Extra test buttons in the park: DEV builds or unlocked via ?dev=1. */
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

/** Somebody else moved a slider. */
export function paintDevMenu(): void {
  paintFn?.();
}

const TAPS = 3;
const TAP_MS = 550;
let taps = 0;
let tapAt = 0;
/** Counts quick clicks on the build button. True on the third one. */
export function devTap(now = performance.now()): boolean {
  taps = now - tapAt < TAP_MS ? taps + 1 : 1;
  tapAt = now;
  if (taps < TAPS) return false;
  taps = 0;
  return true;
}

const fmt = (v: number) => `${v.toFixed(2).replace(".", ",")}×`;
const clock = (hour: number) => `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;
const chips = (attr: string, list: readonly (readonly [string, string | number | null])[]) =>
  `<div class="dev-chips">${list.map(([label, v]) => `<button type="button" data-${attr}="${v ?? ""}">${label}</button>`).join("")}</div>`;

export function mountDevMenu(hooks: DevHooks): void {
  if (panel) return;
  panel = document.createElement("aside");
  panel.id = "dev-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Dev-Menü");
  panel.innerHTML = `
    <header class="dev-head"><b>Dev</b><span data-dev="live"></span>
      <button type="button" data-dev="fold" aria-label="Kleiner machen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path class="dev-plus" d="M12 5v14"/></svg></button>
      <button type="button" data-dev="close" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
    <nav class="dev-tabs" role="tablist">${TABS.map(([id, name]) => `<button type="button" role="tab" data-tab="${id}">${name}</button>`).join("")}</nav>
    <div class="dev-body">
      <section data-page="wave">
        <button type="button" class="dev-btn dev-main primary" data-dev="go">Nächste Welle jetzt</button>
        ${WAVES.map(({ key, label, low, high }) => `
        <label class="dev-slider"><span>${label}</span>
          <input type="range" min="${WAVE_LIMITS[key][0]}" max="${WAVE_LIMITS[key][1]}" step="0.05" data-wave="${key}" aria-label="${label}, von ${low} bis ${high}" />
          <b data-val="${key}"></b></label>`).join("")}
        <h4>Riff</h4>${chips("kind", [["Wie es ist", -1], ...WAVE_KINDS.map((name, i) => [name, i] as const)])}
        <h4>Vorlagen</h4><div class="dev-chips">${PRESETS.map((p, i) => `<button type="button" data-preset="${i}">${p.name}</button>`).join("")}<button type="button" data-preset="-1">Zurücksetzen</button></div>
        <h4>Helfer &amp; Overlays</h4>
        <div class="dev-chips">
          <button type="button" data-wdbg="grid">Gitter</button>
          <button type="button" data-wdbg="buoys">Bojen</button>
          <button type="button" data-wdbg="markers">Sektionen</button>
          <button type="button" data-wdbg="splines">Splines</button>
          <button type="button" data-wdbg="placeBuoy">Boje setzen</button>
          <button type="button" data-wdbg="clear">Bojen leeren</button>
          <button type="button" data-wdbg="all">Alle an</button>
          <button type="button" data-wdbg="off">Alle aus</button>
        </div>
      </section>
      <section data-page="sky">
        <h4>Uhrzeit</h4>${chips("hour", TIMES)}
        <label class="dev-slider"><span>Uhr anhalten bei</span><input type="range" min="0" max="23.75" step="0.25" data-dev="hour" aria-label="Uhrzeit" /><b data-val="hour"></b></label>
        <h4>Wetter</h4>${chips("weather", WEATHER)}
        <h4>Jahreszeit</h4>${chips("season", [["Von selbst", null], ...SEASONS.map((id) => [SEASON_INFO[id].name, id] as const)])}
        <h4>Unwetter</h4><div class="dev-chips"><button type="button" data-dev="storm">Sturm auslösen</button>${hooks.triggerTornado ? '<button type="button" data-dev="tornado">Tornado auslösen</button>' : ''}<button type="button" data-dev="storm-stop">Unwetter stoppen</button></div>
        <p class="dev-note">Gilt für alle in der Stadt. Einkommen und Einwohner rechnen mit der echten Uhr weiter.</p>
      </section>
      <section data-page="cam">
        ${FEEL.map(({ key, label }) => `
        <label class="dev-slider"><span>${label}</span><input type="range" min="0.25" max="2.5" step="0.05" data-sens="${key}" aria-label="${label}, Empfindlichkeit" /><b data-val="${key}"></b></label>`).join("")}
        <div class="dev-chips"><button type="button" data-dev="reset-sens">Regler zurücksetzen</button><button type="button" data-dev="cam-reset">Ganze Insel zeigen</button></div>
        <p class="dev-note" data-dev="cam"></p>
      </section>
      <section data-page="test">
        <button type="button" class="dev-btn dev-main primary" data-dev="money">+50.000 €</button>
        <button type="button" class="dev-btn dev-main primary" data-dev="coins">+1.000 Taler</button>
        <label class="dev-check"><input type="checkbox" data-dev="stats" /> Bildrate und Zahlen anzeigen</label>
        <label class="dev-check"><input type="checkbox" data-dev="record" /> Performance aufzeichnen</label>
        <p class="dev-note">Misst Bildrate und Ruckler und schickt sie mit Gerät, Bewohnern und Stadtgröße an den Spielserver. Ohne Namen.</p>
      </section>
      <p class="dev-note" data-dev="note" role="status"></p>
    </div>`;
  document.body.appendChild(panel);
  const p = panel;
  const q = <T extends HTMLElement>(sel: string) => p.querySelector(sel) as T;
  const live = q<HTMLElement>('[data-dev="live"]');
  const note = q<HTMLElement>('[data-dev="note"]');
  let tab: Tab = "wave";
  let noteTimer = 0;
  const say = (text: string) => {
    note.textContent = text;
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => { note.textContent = ""; }, 3500);
  };

  const paintFeel = (prefs: DevPrefs) => {
    for (const { key } of FEEL) {
      q<HTMLInputElement>(`[data-sens="${key}"]`).value = String(prefs[key]);
      q<HTMLElement>(`[data-val="${key}"]`).textContent = fmt(prefs[key]);
    }
    q<HTMLInputElement>('[data-dev="stats"]').checked = prefs.stats;
    q<HTMLInputElement>('[data-dev="record"]').checked = prefs.record;
    stats.hidden = !prefs.stats;
    watch();
  };
  const paint = () => {
    const { hour, weather, season, wave } = devTune();
    for (const { key } of WAVES) {
      const input = q<HTMLInputElement>(`[data-wave="${key}"]`);
      // The slider under one's own finger must not jump back
      if (document.activeElement !== input || Math.abs(Number(input.value) - wave[key]) > 0.2) input.value = String(wave[key]);
      q<HTMLElement>(`[data-val="${key}"]`).textContent = fmt(wave[key]);
    }
    if (hour !== null) q<HTMLInputElement>('[data-dev="hour"]').value = String(hour);
    q<HTMLElement>('[data-val="hour"]').textContent = hour === null ? "läuft" : clock(hour);
    for (const b of p.querySelectorAll<HTMLButtonElement>("[data-hour]")) b.classList.toggle("on", (b.dataset.hour === "" ? null : Number(b.dataset.hour)) === hour);
    for (const b of p.querySelectorAll<HTMLButtonElement>("[data-weather]")) b.classList.toggle("on", (b.dataset.weather || null) === weather);
    for (const b of p.querySelectorAll<HTMLButtonElement>("[data-season]")) b.classList.toggle("on", (b.dataset.season || null) === season);
    for (const b of p.querySelectorAll<HTMLButtonElement>("[data-kind]")) b.classList.toggle("on", Number(b.dataset.kind) === wave.kind);
    const dbg = hooks.waveDebug?.getConfig();
    if (dbg) {
      for (const b of p.querySelectorAll<HTMLButtonElement>("[data-wdbg]")) {
        const k = b.dataset.wdbg as keyof WaveDebugConfig;
        if (k in dbg) b.classList.toggle("on", dbg[k]);
      }
    }
    paintLive();
  };
  const paintLive = () => {
    const wave = hooks.wave();
    const text = wave ? `${wave.reef}, Ø ${metresText(wave.metres)}` : "";
    if (live.textContent !== text) live.textContent = text;
    if (tab === "cam") q<HTMLElement>('[data-dev="cam"]').textContent = hooks.cameraInfo();
  };
  const showTab = (next: Tab) => {
    tab = next;
    for (const b of p.querySelectorAll<HTMLButtonElement>("[data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === next));
    for (const page of p.querySelectorAll<HTMLElement>("[data-page]")) page.hidden = page.dataset.page !== next;
    paintLive();
  };
  const tune = (patch: Partial<DevTune>) => {
    hooks.tune({ ...devTune(), ...patch });
    paint();
  };
  const tuneWave = (patch: Partial<WaveTune>) => tune({ wave: { ...devTune().wave, ...patch } });

  const keep = (state: "" | "open" | "fold") => {
    try {
      if (state) localStorage.setItem(KEY, state);
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode */
    }
  };
  const fold = (on: boolean) => {
    p.classList.toggle("folded", on);
    q<HTMLButtonElement>('[data-dev="fold"]').setAttribute("aria-label", on ? "Größer machen" : "Kleiner machen");
    keep(on ? "fold" : "open");
    place();
  };
  const show = (on: boolean) => {
    p.hidden = !on;
    if (!on) {
      keep("");
      watch();
      return;
    }
    fold(false);
    paint();
    watch();
  };

  p.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement;
    const { sens, wave } = input.dataset;
    if (sens) setDevPrefs({ [sens]: Math.round(Number(input.value) * 20) / 20 } as Partial<DevPrefs>);
    else if (wave) tuneWave({ [wave]: Number(input.value) });
    else if (input.dataset.dev === "hour") tune({ hour: Number(input.value) });
  });
  p.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.dataset.dev === "stats") setDevPrefs({ stats: input.checked });
    if (input.dataset.dev === "record") {
      setDevPrefs({ record: input.checked });
      say(input.checked ? "Aufzeichnung läuft, bis du den Haken wegnimmst." : "Aufzeichnung beendet.");
    }
    // Keys belong to the game again
    if (input.type === "range") input.blur();
  });
  p.addEventListener("click", (event) => {
    const el = (event.target as HTMLElement).closest<HTMLElement>("button");
    if (!el) return;
    const { dev, tab: page, hour, weather, season, kind, preset } = el.dataset;
    el.blur();
    if (dev === "close") show(false);
    else if (dev === "fold") fold(!p.classList.contains("folded"));
    else if (dev === "reset-sens") setDevPrefs({ orbit: DEV_DEFAULTS.orbit, pan: DEV_DEFAULTS.pan, zoom: DEV_DEFAULTS.zoom, look: DEV_DEFAULTS.look });
    else if (dev === "cam-reset") hooks.resetCamera();
    else if (dev === "money") say(hooks.money());
    else if (dev === "coins") say(hooks.coins());
    else if (dev === "go") say(hooks.sendWave());
    else if (dev === "storm" && hooks.triggerStorm) say(hooks.triggerStorm());
    else if (dev === "tornado" && hooks.triggerTornado) say(hooks.triggerTornado());
    else if (dev === "storm-stop" && hooks.stopStorm) say(hooks.stopStorm());
    else if (page) showTab(page as Tab);
    else if (hour !== undefined) tune({ hour: hour === "" ? null : Number(hour) });
    else if (season !== undefined) tune({ season: (season || null) as SeasonId | null });
    else if (weather !== undefined) tune({ weather: (weather || null) as SkyKind | null });
    else if (kind !== undefined) tuneWave({ kind: Number(kind) });
    else if (preset !== undefined) tune({ wave: { ...plainWave(), ...PRESETS[Number(preset)]?.wave } });
    else if (el.dataset.wdbg && hooks.waveDebug) {
      const k = el.dataset.wdbg;
      if (k === "all") hooks.waveDebug.toggleAll(true);
      else if (k === "off") hooks.waveDebug.toggleAll(false);
      else if (k === "clear") { hooks.waveDebug.clearBuoys(); say("Eigene Bojen entfernt."); }
      else {
        const cur = hooks.waveDebug.getConfig();
        const key = k as keyof WaveDebugConfig;
        hooks.waveDebug.setConfig({ [key]: !cur[key] });
        if (key === "placeBuoy" && !cur.placeBuoy) say("Tippe aufs Wasser, um eine Boje zu setzen.");
      }
      paint();
    }
  });
  for (const type of ["pointerdown", "wheel", "touchstart"]) p.addEventListener(type, (event) => event.stopPropagation(), { passive: true });

  // The head is the handle: the window goes wherever it is not in the way
  let at: { x: number; y: number } | null = null;
  const place = () => {
    if (!at || p.hidden) return;
    const r = p.getBoundingClientRect();
    const x = Math.max(4, Math.min(window.innerWidth - r.width - 4, at.x));
    const y = Math.max(4, Math.min(window.innerHeight - Math.min(r.height, 120) - 4, at.y));
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.right = "auto";
    p.style.maxHeight = `${Math.max(120, window.innerHeight - y - 8)}px`;
  };
  const head = q<HTMLElement>(".dev-head");
  head.addEventListener("pointerdown", (event) => {
    if ((event.target as HTMLElement).closest("button")) return;
    const r = p.getBoundingClientRect();
    const dx = event.clientX - r.left;
    const dy = event.clientY - r.top;
    head.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      at = { x: e.clientX - dx, y: e.clientY - dy };
      place();
    };
    const stop = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      head.removeEventListener("pointermove", move);
      head.removeEventListener("pointerup", stop);
      head.removeEventListener("pointercancel", stop);
    };
    head.addEventListener("pointermove", move);
    head.addEventListener("pointerup", stop);
    head.addEventListener("pointercancel", stop);
  });
  window.addEventListener("resize", place);

  // Statistics: frame rate from its own loop, which only runs while somebody looks
  const stats = document.createElement("pre");
  stats.id = "dev-stats";
  stats.hidden = true;
  stats.setAttribute("aria-hidden", "true");
  document.body.appendChild(stats);
  let running = false;
  let frames = 0;
  let worst = 0;
  let last = 0;
  let windowStart = 0;
  const loop = (now: number) => {
    if (stats.hidden && p.hidden) {
      running = false;
      return;
    }
    frames += 1;
    worst = Math.max(worst, now - last);
    last = now;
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
      if (!p.hidden) paintLive();
      frames = 0;
      worst = 0;
      windowStart = now;
    }
    requestAnimationFrame(loop);
  };
  const watch = () => {
    if (running || (stats.hidden && p.hidden)) return;
    running = true;
    last = windowStart = performance.now();
    requestAnimationFrame(loop);
  };

  onDevPrefs(paintFeel);
  paintFeel(devPrefs());
  showTab("wave");
  paintFn = paint;
  openFn = () => show(p.hidden || p.classList.contains("folded"));

  // It stays until it is closed, also after loading the page again (then folded)
  try {
    if (localStorage.getItem(KEY)) {
      show(true);
      fold(true);
    }
  } catch {
    /* private mode */
  }

  const settings = document.querySelector<HTMLElement>("#demand");
  if (settings) {
    const row = document.createElement("section");
    row.className = "dev-entry";
    row.innerHTML = '<h3 class="audio-head">Entwickler</h3><button type="button" class="dev-open">Dev-Menü öffnen</button><p class="dev-hint">Geht auch mit drei schnellen Klicks auf „Bauen“.</p>';
    row.querySelector("button")?.addEventListener("click", (event) => {
      event.stopPropagation();
      if (p.hidden || p.classList.contains("folded")) openDevMenu();
    });
    settings.appendChild(row);
  }
}
