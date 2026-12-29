/** Getting married in the city: the arch goes up at a place of one's choice, everybody in the room can watch. */
import { DAY_TICKS } from "./climate.ts";
import { COUPLES_MAX, HEARTS_WED, cleanCouple, isResident, type Couple } from "./couples.ts";
import { festCells, festSpot, openFest } from "./fests.ts";
import { ensureProgress } from "./progressState.ts";
import type { ApplyResult, CityState } from "./types.ts";

export * from "./couples.ts";

const no = (): ApplyResult => ({ ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] });

/** Why it cannot be now, null = it can. */
export function wedProblem(city: CityState, pair: Pick<Couple, "a" | "b">): string | null {
  const { fests, couples, bonds } = city.progress ?? {};
  if (fests?.some((fest) => fest.kind === "wedding")) return "Gerade heiratet schon jemand. Danach seid ihr dran.";
  if (couples?.some((one) => [one.a, one.b].some((id) => id === pair.a || id === pair.b))) return "Da ist schon jemand verheiratet.";
  if (isResident(pair.b) && (bonds?.find((bond) => bond.owner === pair.a && bond.id === pair.b)?.hearts ?? 0) < HEARTS_WED) return "Dafür kennt ihr euch noch nicht gut genug.";
  return (couples?.length ?? 0) >= COUPLES_MAX ? "Auf der Insel sind schon alle verheiratet." : null;
}

export function marry(city: CityState, raw: Couple, x: number, z: number): ApplyResult {
  const pair = cleanCouple(raw);
  if (!pair || wedProblem(city, pair)) return no();
  const fest = openFest(city, "wedding", x, z);
  if (!fest) return no();
  const progress = ensureProgress(city);
  progress.couples = [...(progress.couples ?? []), { ...pair, day: Math.floor(city.tick / DAY_TICKS), fest: fest.id }];
  city.revision += 1;
  return { ok: true, spent: 0, applied: festCells(city, fest), rejected: [] };
}

export function part(city: CityState, who: string): ApplyResult {
  const left = city.progress?.couples?.filter((pair) => pair.a !== who && pair.b !== who);
  if (!left || left.length === city.progress!.couples!.length) return no();
  if (left.length) city.progress!.couples = left;
  else delete city.progress!.couples;
  city.revision += 1;
  return { ok: true, spent: 0, applied: [], rejected: [] };
}

/** Places to choose from, each a free one near what it is named after. */
export function wedPlaces(city: CityState, near: readonly { name: string; x: number; z: number }[]): { name: string; x: number; z: number }[] {
  const out: { name: string; x: number; z: number }[] = [];
  for (const { name, x, z } of near) {
    const spot = festSpot(city, "wedding", x, z);
    // Not the same meadow under two names, and not at the other end of the city
    if (spot && Math.hypot(spot.x - x, spot.z - z) < 90 && !out.some((one) => Math.hypot(one.x - spot.x, one.z - spot.z) < 25)) out.push({ name, ...spot });
  }
  return out;
}
