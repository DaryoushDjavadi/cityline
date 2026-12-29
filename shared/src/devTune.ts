/**
 * What the dev menu changes for everybody in the room: waves, time of day and weather. The room keeps it only
 * as long as somebody is in, it is never saved with the city, and the simulation of the city does not read it.
 */
import { SKY_NAMES, type SkyKind } from "./climate.ts";
import { SEASONS, type SeasonId } from "./season.ts";
import { MONSTER_STYLE, SURF_STYLES } from "./surf.ts";

export interface WaveTune {
  /** Factors, 1 = what the sea of the day brings. */
  height: number;
  /** > 1 shorter, steeper face, < 1 long and leaning. */
  steep: number;
  /** How far the lip is thrown: 0 only crumbles, 1.5 a tube nearly everywhere. */
  hollow: number;
  /** Speed of the waves. */
  pace: number;
  /** Time between two waves. */
  gap: number;
  /** 0 clean as glass, 2 bumpy. */
  rough: number;
  /** -1 every reef keeps its own, otherwise WAVE_KINDS for all beaches. */
  kind: number;
}

export interface DevTune {
  hour: number | null;
  season: SeasonId | null;
  weather: SkyKind | null;
  wave: WaveTune;
}

/** Names of the reefs to choose from; the last one is the giant. */
export const WAVE_KINDS: readonly string[] = [...SURF_STYLES.map((s) => s.name), MONSTER_STYLE.name];

export const WAVE_LIMITS: Readonly<Record<Exclude<keyof WaveTune, "kind">, readonly [number, number]>> = {
  height: [0.3, 2],
  steep: [0.6, 1.6],
  hollow: [0, 1.6],
  pace: [0.5, 1.7],
  gap: [0.6, 3],
  rough: [0, 2],
};

export const plainWave = (): WaveTune => ({ height: 1, steep: 1, hollow: 1, pace: 1, gap: 1, rough: 1, kind: -1 });
export const plainTune = (): DevTune => ({ hour: null, weather: null, season: null, wave: plainWave() });

export function isPlainWave(w: WaveTune): boolean {
  return w.kind < 0 && (Object.keys(WAVE_LIMITS) as (keyof typeof WAVE_LIMITS)[]).every((key) => w[key] === 1);
}

export function isPlainTune(t: DevTune): boolean {
  return t.hour === null && t.weather === null && !t.season && isPlainWave(t.wave);
}

/** Anything from the network becomes a tune inside the limits. */
export function cleanDevTune(raw: unknown): DevTune {
  const out = plainTune();
  if (!raw || typeof raw !== "object") return out;
  const { hour, weather, wave, season } = raw as { hour?: unknown; weather?: unknown; wave?: unknown; season?: unknown };
  if ((SEASONS as readonly unknown[]).includes(season)) out.season = season as SeasonId;
  if (typeof hour === "number" && Number.isFinite(hour)) out.hour = Math.round((((hour % 24) + 24) % 24) * 4) / 4 % 24;
  if (typeof weather === "string" && Object.hasOwn(SKY_NAMES, weather)) out.weather = weather as SkyKind;
  if (wave && typeof wave === "object") {
    const from = wave as Record<string, unknown>;
    for (const key of Object.keys(WAVE_LIMITS) as (keyof typeof WAVE_LIMITS)[]) {
      const v = from[key];
      const [lo, hi] = WAVE_LIMITS[key];
      if (typeof v === "number" && Number.isFinite(v)) out.wave[key] = Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100;
    }
    if (Number.isInteger(from.kind) && (from.kind as number) >= 0 && (from.kind as number) < WAVE_KINDS.length) out.wave.kind = from.kind as number;
  }
  return out;
}
