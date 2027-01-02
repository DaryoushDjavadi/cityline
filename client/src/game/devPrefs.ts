/**
 * 0.137: Dev-Menü settings (stored in localStorage): camera sensitivities, stats overlay,
 * plus waves, time of day and weather, which everybody in the room shares.
 */
import { seasonAt, seasonMix, setSnowSeasonView, type SeasonMix, type SeasonNow, type SeasonPlan } from "../../../shared/src/season.ts";
import { DAY_TICKS, SKY_NAMES, climateAt, skyWeather, type Climate, type SkyKind } from "../../../shared/src/climate.ts";
import { plainTune, type DevTune } from "../../../shared/src/devTune.ts";

export interface DevPrefs {
  /** Multipliers, 1 = default. */
  orbit: number;
  pan: number;
  zoom: number;
  look: number;
  stats: boolean;
  /** "Performance aufzeichnen": see perfRecorder.ts. */
  record: boolean;
}

/** The default orbit is calmer than before 0.137 (this factor sits under the 1.00× slider). */
export const ORBIT_BASE = 0.72;

const KEY = "cityline.dev";
export const DEV_DEFAULTS: DevPrefs = { orbit: 1, pan: 1, zoom: 1, look: 1, stats: false, record: false };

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
      record: raw.record === true,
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
setSnowSeasonView(() => preview.season ?? null);

export function devTune(): Readonly<DevTune> {
  return preview;
}

export function setDevTune(next: DevTune): void {
  preview = next;
}

/** Pictures and tests: only time and weather, only here. */
export function setDevPreview(patch: Partial<Pick<DevTune, "hour" | "weather" | "season">>): void {
  preview = { ...preview, ...patch };
}

/** Calendar of the city on the screen, set by the renderer. */
let calendar: { plan?: SeasonPlan; snowy: boolean } = { snowy: false };
export function setCalendar(plan: SeasonPlan | undefined, snowy: boolean): void {
  calendar.plan = plan;
  calendar.snowy = snowy;
}

/** The season to see: from the dev menu, else the city's own. */
export function viewSeason(tick: number): SeasonNow {
  const now = seasonAt(tick, calendar.plan);
  return preview.season && preview.season !== now.id ? { ...now, id: preview.season, part: 0.5, left: null } : now;
}
export const viewSeasonMix = (tick: number): SeasonMix => seasonMix(viewSeason(tick), calendar.snowy);

/** climateAt() with the Dev-Menü time/weather preview applied (renderers + audio only; the simulation is untouched). */
export function viewClimate(tick: number): Climate {
  let t = tick;
  if (preview.hour !== null) {
    const day = Math.floor(Math.max(0, tick) / DAY_TICKS);
    t = day * DAY_TICKS + Math.round((preview.hour / 24) * DAY_TICKS) % DAY_TICKS;
  }
  const season = viewSeason(tick).id;
  const climate = climateAt(t, season);
  // A stopped clock must not stop the weather
  const now = t === tick ? climate : climateAt(tick);
  const seen = withSky(climate, preview.weather ?? now.extra ?? now.weather);
  return seen.weather === "rain" && season === "winter" && calendar.snowy ? { ...seen, snowing: true, extra: null, weatherLabel: "Schneefall" } : seen;
}

export function withSky(climate: Climate, sky: SkyKind): Climate {
  if (sky === (climate.extra ?? climate.weather)) return climate;
  return { ...climate, weather: skyWeather(sky), extra: sky === "storm" || sky === "fog" ? sky : null, weatherLabel: SKY_NAMES[sky] };
}
