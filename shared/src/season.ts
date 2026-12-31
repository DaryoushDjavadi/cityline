/**
 * Seasons: twenty minutes each, worked out from the tick, so everybody in the room sees the same one. A city keeps
 * only which season it began with, or that it always stays the same. Effects are mild: surfing, swimming and skiing
 * work all year round.
 */
import type { BiomeId } from "./types.ts";

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type SeasonId = (typeof SEASONS)[number];
/** 2400 × 0.5 s = 20 minutes, four days. */
export const SEASON_TICKS = 2400;

export interface SeasonPlan {
  /** The season a city begins with, index into SEASONS. */
  start: number;
  /** Stays like that for good. */
  hold?: true;
}

export interface SeasonInfo {
  name: string;
  /** °C on top of the usual. */
  temp: number;
  /** Power the city needs. */
  need: number;
  sun: number;
  /** What the farms bring in. */
  farm: number;
  /** What it means, in one line. */
  note: string;
}

export const SEASON_INFO: Readonly<Record<SeasonId, SeasonInfo>> = {
  spring: { name: "Frühling", temp: 0, need: 1, sun: 1, farm: 1.05, note: "Alles blüht. Die Felder wachsen gut." },
  summer: { name: "Sommer", temp: 6, need: 1, sun: 1.12, farm: 1.1, note: "Warm und hell: Solarparks bringen mehr, im Park gibt es mehr Durst." },
  autumn: { name: "Herbst", temp: -4, need: 1.04, sun: 0.94, farm: 1.35, note: "Erntezeit: Bauernhöfe bringen ein Drittel mehr." },
  winter: { name: "Winter", temp: -14, need: 1.15, sun: 0.8, farm: 0.8, note: "Heizen kostet Strom, die Felder ruhen, im Skigebiet liegt viel Schnee." },
};

export interface SeasonNow {
  id: SeasonId;
  /** Counts on through the years, so every season is its own one. */
  round: number;
  /** 0 … 1 through this season, 0.5 when it never changes. */
  part: number;
  /** Until the next one, null when it never changes. */
  left: number | null;
}

export function cleanSeason(raw: unknown): SeasonPlan | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { start, hold } = raw as { start?: unknown; hold?: unknown };
  if (typeof start !== "number" || !Number.isInteger(start) || start < 0 || start >= SEASONS.length) return undefined;
  return hold === true ? { start, hold } : { start };
}

export function seasonAt(tick: number, plan?: SeasonPlan): SeasonNow {
  const start = plan?.start ?? 0;
  if (plan?.hold) return { id: SEASONS[start]!, round: start, part: 0.5, left: null };
  const at = Math.max(0, tick);
  const round = Math.floor(at / SEASON_TICKS) + start;
  const into = at % SEASON_TICKS;
  // A new city begins in full bloom, there was no season before
  const part = at < SEASON_TICKS ? Math.max(0.1, into / SEASON_TICKS) : into / SEASON_TICKS;
  return { id: SEASONS[round % SEASONS.length]!, round, part, left: SEASON_TICKS - into };
}

export const seasonOf = (city: { tick: number; progress?: { season?: SeasonPlan } }): SeasonNow => seasonAt(city.tick, city.progress?.season);

/** Dev menu season on the screen; not saved. Keeps rendered snow and menu values the same. */
let snowSeasonView: (() => SeasonId | null) | null = null;
export function setSnowSeasonView(view: (() => SeasonId | null) | null): void {
  snowSeasonView = view;
}
export const snowSeasonOf = (city: { tick: number; progress?: { season?: SeasonPlan } }): SeasonId => snowSeasonView?.() ?? seasonOf(city).id;

/** Snow stays away from the tropics and the desert. */
export const snowyBiome = (biome: BiomeId | undefined): boolean => biome !== "tropical" && biome !== "arid";

/** How much the land looks like each season, all 0 … 1. A change takes the first tenth, two minutes. */
export interface SeasonMix { spring: number; autumn: number; snow: number }

export function seasonMix(now: SeasonNow, snowy: boolean): SeasonMix {
  const k = Math.min(1, now.part / 0.1);
  const soft = k * k * (3 - 2 * k);
  const before = SEASONS[(SEASONS.indexOf(now.id) + SEASONS.length - 1) % SEASONS.length]!;
  const share = (id: SeasonId): number => (now.id === id ? soft : before === id ? 1 - soft : 0);
  return { spring: share("spring"), autumn: snowy ? share("autumn") : 0, snow: snowy ? share("winter") : 0 };
}
