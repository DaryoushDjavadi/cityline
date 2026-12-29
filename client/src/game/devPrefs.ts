/**
 * 0.137: Dev-Menü settings (stored in localStorage): camera sensitivities, stats overlay,
 * plus waves, time of day and weather, which everybody in the room shares.
 */
import { DAY_TICKS, SKY_NAMES, climateAt, skyWeather, type Climate, type SkyKind } from "../../../shared/src/climate.ts";
import { plainTune, type DevTune } from "../../../shared/src/devTune.ts";

export interface DevPrefs {
  /** Multipliers, 1 = default. */
  orbit: number;
  pan: number;
  zoom: number;
  look: number;
  stats: boolean;
}

/** The default orbit is calmer than before 0.137 (this factor sits under the 1.00× slider). */
export const ORBIT_BASE = 0.72;

const KEY = "cityline.dev";
export const DEV_DEFAULTS: DevPrefs = { orbit: 1, pan: 1, zoom: 1, look: 1, stats: false };

function load(): DevPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<DevPrefs>;
    const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0.1, Math.min(3, v)) : d);
    return {
      orbit: num(raw.orbit, 1),
      pan: num(raw.pan, 1),
      zoom: num(raw.zoom, 1),
      look: num(raw.look, 1),
      stats: raw.stats === true,
    };
  } catch {
    return { ...DEV_DEFAULTS };
  }
}

let prefs: DevPrefs = typeof localStorage !== "undefined" ? load() : { ...DEV_DEFAULTS };
const listeners = new Set<(prefs: DevPrefs) => void>();

export function devPrefs(): DevPrefs {
  return prefs;
}

export function setDevPrefs(patch: Partial<DevPrefs>): DevPrefs {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* private mode */
  }
  for (const listener of listeners) listener(prefs);
  return prefs;
}

export function onDevPrefs(listener: (prefs: DevPrefs) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Orbit factor for drags and two-finger twists (calmer default × slider). */
export function orbitSens(): number {
  return ORBIT_BASE * prefs.orbit;
}

export function panSens(): number {
  return prefs.pan;
}

/** Zoom factors (camera distance multipliers) get raised to this power. */
export function zoomSens(): number {
  return prefs.zoom;
}

export function lookSens(): number {
  return prefs.look;
}

// ------------------------------------------------------------------ shared with the room

let preview: DevTune = plainTune();

export function devTune(): Readonly<DevTune> {
  return preview;
}

export function setDevTune(next: DevTune): void {
  preview = next;
}

/** Pictures and tests: only time and weather, only here. */
export function setDevPreview(patch: Partial<Pick<DevTune, "hour" | "weather">>): void {
  preview = { ...preview, ...patch };
}

/** climateAt() with the Dev-Menü time/weather preview applied (renderers + audio only; the simulation is untouched). */
export function viewClimate(tick: number): Climate {
  let t = tick;
  if (preview.hour !== null) {
    const day = Math.floor(Math.max(0, tick) / DAY_TICKS);
    t = day * DAY_TICKS + Math.round((preview.hour / 24) * DAY_TICKS) % DAY_TICKS;
  }
  const climate = climateAt(t);
  // A stopped clock must not stop the weather
  const now = t === tick ? climate : climateAt(tick);
  return withSky(climate, preview.weather ?? now.extra ?? now.weather);
}

export function withSky(climate: Climate, sky: SkyKind): Climate {
  if (sky === (climate.extra ?? climate.weather)) return climate;
  return { ...climate, weather: skyWeather(sky), extra: sky === "storm" || sky === "fog" ? sky : null, weatherLabel: SKY_NAMES[sky] };
}
