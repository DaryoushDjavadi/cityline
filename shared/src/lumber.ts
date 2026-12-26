import { cellCoords, cellIndex, inBounds } from "./grid.ts";
import { isBeach, vegetationRoll } from "./terrain.ts";
import { ServiceKind, Zone, type CityState } from "./types.ts";

/** Stored in city.skills on Lumber cells (residential uses bits 0-2, farm/mine use 3-5). */
export const LUMBER_SAWMILL = 0b1000;
export const LUMBER_NURSERY = 0b10000;
export const LUMBER_TIMBERYARD = 0b100000;

export type LumberAction = "sawmill" | "nursery" | "timberyard" | "sell";

export interface LumberUpgrade {
  action: Exclude<LumberAction, "sell">;
  name: string;
  detail: string;
  cost: number;
  side: "import" | "export";
}

export const LUMBER_UPGRADES: Record<Exclude<LumberAction, "sell">, LumberUpgrade> = {
  sawmill: {
    action: "sawmill",
    name: "Sägewerk",
    detail: "+65 % Bauholz · +45 €/Zyklus · +15 % für nahe Fabriken",
    cost: 2200,
    side: "import",
  },
  nursery: {
    action: "nursery",
    name: "Forstschule",
    detail: "Setzlinge & Pflege · +40 % Holzertrag auch mit wenig Wald",
    cost: 1800,
    side: "import",
  },
  timberyard: {
    action: "timberyard",
    name: "Holzhandel & Lager",
    detail: "Veredeltes Bauholz · +40 % Ertrag & +85 €/Zyklus",
    cost: 3400,
    side: "import",
  },
};

export const WOOD_START = 50;
export const WOOD_MIGRATION_DEFAULT = 60;
export const WOOD_STOCK_MAX = 240;
export const WOOD_PER_WORKER = 2.5;
export const LUMBER_SELL_WOOD = 8;
export const LUMBER_SELL_PAYOUT = 320;
export const LUMBER_FOREST_RADIUS = 4;
export const SAWMILL_SYNERGY_RADIUS = 8;

export interface LumberStatus {
  sawmill: boolean;
  nursery: boolean;
  timberyard: boolean;
  forestCount: number;
  forestMult: number;
  modeLabel: string;
  yieldMult: number;
  passiveIncome: number;
}

/** Deterministic count of forested empty land cells around a lumber hut (matches renderer trees). */
export function lumberForestCount(city: CityState, index: number): number {
  const { x, y } = cellCoords(city, index);
  const forest = city.gen?.forest ?? 50;
  const seed = city.gen?.seed ?? 1;
  let trees = 0;
  for (let dy = -LUMBER_FOREST_RADIUS; dy <= LUMBER_FOREST_RADIUS; dy += 1) {
    for (let dx = -LUMBER_FOREST_RADIUS; dx <= LUMBER_FOREST_RADIUS; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(city, nx, ny)) continue;
      const cell = cellIndex(city, nx, ny);
      if (city.terrain[cell] === 1 || isBeach(city, cell)) continue;
      if (city.roads[cell] !== 0 || city.lines[cell] !== 0 || city.pipes[cell] !== 0) continue;
      if (city.zones[cell] !== Zone.None || city.levels[cell] > 0 || city.services[cell] !== ServiceKind.None) continue;
      if (vegetationRoll(nx, ny, seed) < forest * 0.72) trees += 1;
    }
  }
  return trees;
}

export function lumberStatus(city: CityState, index: number): LumberStatus | null {
  if (city.zones[index] !== Zone.Lumber || city.levels[index] <= 0) return null;
  const bits = city.skills[index];
  const sawmill = (bits & LUMBER_SAWMILL) !== 0;
  const nursery = (bits & LUMBER_NURSERY) !== 0;
  const timberyard = (bits & LUMBER_TIMBERYARD) !== 0;
  const forestCount = lumberForestCount(city, index);
  // Even without natural forest, the hut's own clearing & replanting yields 1.0x; dense forest boosts up to 1.8x.
  const forestMult = 1 + Math.min(16, forestCount) * 0.05;
  let yieldMult = forestMult;
  if (sawmill) yieldMult *= 1.65;
  if (nursery) yieldMult *= 1.4;
  if (timberyard) yieldMult *= 1.4;
  const passiveIncome = (sawmill ? 45 : 0) + (timberyard ? 85 : 0);
  const modeLabel = sawmill
    ? timberyard
      ? "Sägewerk & Holzhandel"
      : "Holzfällerhütte mit Sägewerk"
    : nursery
      ? "Holzfällerhütte · Forstschule"
      : "Holzfällerhütte";
  return {
    sawmill,
    nursery,
    timberyard,
    forestCount,
    forestMult,
    modeLabel,
    yieldMult,
    passiveIncome,
  };
}

export function lumberActionAvailable(city: CityState, index: number, action: LumberAction): { ok: boolean; hint?: string } {
  const status = lumberStatus(city, index);
  if (!status) return { ok: false, hint: "Keine Holzfällerhütte." };
  if (action === "sawmill") {
    if (status.sawmill) return { ok: false, hint: "Sägewerk steht schon." };
    return { ok: true };
  }
  if (action === "nursery") {
    if (status.nursery) return { ok: false, hint: "Forstschule steht schon." };
    return { ok: true };
  }
  if (action === "timberyard") {
    if (!status.sawmill) return { ok: false, hint: "Erst das Sägewerk ausbauen." };
    if (status.timberyard) return { ok: false, hint: "Holzhandel steht schon." };
    return { ok: true };
  }
  if (action === "sell") {
    if (!status.sawmill) return { ok: false, hint: "Erst das Sägewerk ausbauen." };
    if ((city.wood ?? 0) < LUMBER_SELL_WOOD) return { ok: false, hint: `Mindestens ${LUMBER_SELL_WOOD} Holz im Lager nötig.` };
    return { ok: true };
  }
  return { ok: false, hint: "Unbekannt." };
}

export function lumberModelKey(skills: number): string {
  const sawmill = (skills & LUMBER_SAWMILL) !== 0;
  const nursery = (skills & LUMBER_NURSERY) !== 0;
  const timberyard = (skills & LUMBER_TIMBERYARD) !== 0;
  if (sawmill && timberyard && nursery) return "lumberFull";
  if (sawmill && timberyard) return "lumberTimberyard";
  if (sawmill && nursery) return "lumberSawmillNursery";
  if (sawmill) return "lumberSawmill";
  if (nursery) return "lumberNursery";
  return "lumber";
}

export function isLumberAction(value: string): value is LumberAction {
  return value === "sawmill" || value === "nursery" || value === "timberyard" || value === "sell";
}

/** Sell processed timber for city funds at a sawmill. Returns euro gained. */
export function sellTimberAtLumber(city: CityState, index: number): number {
  const status = lumberStatus(city, index);
  if (!status?.sawmill) return 0;
  const wood = city.wood ?? 0;
  if (wood < LUMBER_SELL_WOOD) return 0;
  city.wood = Math.max(0, wood - LUMBER_SELL_WOOD);
  const payout = status.timberyard ? Math.round(LUMBER_SELL_PAYOUT * 1.35) : LUMBER_SELL_PAYOUT;
  city.funds = Math.min(50_000_000, city.funds + payout);
  return payout;
}

/** True when an active sawmill supplies nearby factories/workshops (+15% industrial bonus). */
export function hasSawmillNear(city: CityState, index: number, radius = SAWMILL_SYNERGY_RADIUS): boolean {
  const { x, y } = cellCoords(city, index);
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(city, nx, ny)) continue;
      const cell = cellIndex(city, nx, ny);
      if (city.zones[cell] === Zone.Lumber && city.levels[cell] > 0 && (city.skills[cell] & LUMBER_SAWMILL) !== 0) {
        return true;
      }
    }
  }
  return false;
}
