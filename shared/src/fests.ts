/** Feasts of the city: where they fit, what they cost, how long they last. Drawn by render/festLayer.ts. */
import { climateAt } from "./climate.ts";
import { isRoad, isWater } from "./city.ts";
import { cellCoords, cellIndex, cellToWorld, inBounds, worldToCell } from "./grid.ts";
import { FEST_INFO, FIRES_MAX, type Fest, type FestKind } from "./festState.ts";
import { trainTrack } from "./monorail.ts";
import { ensureProgress } from "./progressState.ts";
import { skateSite } from "./skatepark.ts";
import { cellHeight, isBeach } from "./terrain.ts";
import { ServiceKind, Zone, type ApplyResult, type CityState } from "./types.ts";

export * from "./festState.ts";

const REACH = 16;

const bare = (city: CityState, index: number): boolean =>
  !isWater(city, index) && !isRoad(city, index) && city.levels[index] === 0 && city.zones[index] === Zone.None && city.services[index] === ServiceKind.None;

/** Cells a feast stands on: one for a camp fire, two by two for the others, none beside a skate park. */
export function festCells(city: CityState, fest: { kind: FestKind; x: number; z: number }): number[] {
  if (fest.kind === "skate") return [];
  const at = fest.kind === "fire" ? worldToCell(city, fest.x, fest.z) : worldToCell(city, fest.x - 5, fest.z - 5);
  if (!at) return [];
  const cells = fest.kind === "fire" ? [[0, 0]] : [[0, 0], [1, 0], [0, 1], [1, 1]];
  return cells.filter(([dx, dy]) => inBounds(city, at.x + dx!, at.y + dy!)).map(([dx, dy]) => cellIndex(city, at.x + dx!, at.y + dy!));
}

function stands(city: CityState, kind: FestKind, x: number, y: number): boolean {
  const { where } = FEST_INFO[kind];
  const beach = where === "beach";
  let lo = Infinity;
  let hi = -Infinity;
  for (const [dx, dy] of kind === "fire" ? [[0, 0]] : [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    if (!inBounds(city, x + dx!, y + dy!)) return false;
    const index = cellIndex(city, x + dx!, y + dy!);
    // Half a sandy square is enough for a party, the rest may be grass
    if (!bare(city, index) || (where === "square" && isBeach(city, index))) return false;
    const h = cellHeight(city, x + dx!, y + dy!);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  if (beach) {
    const sand = [[0, 0], [1, 0], [0, 1], [1, 1]].filter(([dx, dy]) => inBounds(city, x + dx!, y + dy!) && isBeach(city, cellIndex(city, x + dx!, y + dy!))).length;
    if (kind === "fire" ? !isBeach(city, cellIndex(city, x, y)) : sand < 2) return false;
  }
  return hi - lo < 2.2;
}

/** The nearest place where this feast fits; null = none in reach. */
export function festSpot(city: CityState, kind: FestKind, x: number, z: number): { x: number; z: number } | null {
  if (kind === "skate") {
    let best: { x: number; z: number } | null = null;
    let near = Infinity;
    city.services.forEach((service, index) => {
      if (service !== ServiceKind.Skatepark) return;
      const site = skateSite(city, index);
      const d = Math.hypot(site.x - x, site.z - z);
      if (d < near) [near, best] = [d, { x: site.x, z: site.z }];
    });
    return best;
  }
  const at = worldToCell(city, x, z);
  if (!at) return null;
  // Not between the pillars of the monorail
  const rails = new Set<number>();
  for (const line of kind === "fire" ? [] : city.progress?.trains ?? []) {
    const { path } = trainTrack(line);
    path.x.forEach((px, i) => {
      const under = worldToCell(city, px, path.z[i]!);
      if (under) rails.add(cellIndex(city, under.x, under.y));
    });
  }
  const underRail = (cx: number, cy: number): boolean => rails.size > 0 && [[0, 0], [1, 0], [0, 1], [1, 1]].some(([ox, oy]) => rails.has(cellIndex(city, cx + ox!, cy + oy!)));
  let best: { x: number; y: number } | null = null;
  let near = Infinity;
  for (let dy = -REACH; dy <= REACH; dy += 1) {
    for (let dx = -REACH; dx <= REACH; dx += 1) {
      const d = dx * dx + dy * dy;
      if (d < near && stands(city, kind, at.x + dx, at.y + dy) && !underRail(at.x + dx, at.y + dy)) [near, best] = [d, { x: at.x + dx, y: at.y + dy }];
    }
  }
  if (!best) return null;
  const world = cellToWorld(city, (best as { x: number; y: number }).x, (best as { x: number; y: number }).y);
  return kind === "fire" ? world : { x: world.x + 5, z: world.z + 5 };
}

export const bigFest = (city: CityState): Fest | null => city.progress?.fests?.find((fest) => fest.kind !== "fire" && fest.kind !== "wedding") ?? null;

/** Why it cannot start here and now, null = it can. */
export function festProblem(city: CityState, kind: FestKind, x: number, z: number): string | null {
  // Needs two, see wedding.ts
  if (kind === "wedding") return "Dafür braucht es zwei.";
  const running = city.progress?.fests ?? [];
  if (kind === "fire") {
    if (running.filter((fest) => fest.kind === "fire").length >= FIRES_MAX) return "Es brennen schon vier Lagerfeuer.";
  } else {
    const big = bigFest(city);
    if (big) return `Gerade läuft: ${FEST_INFO[big.kind].name}.`;
    if (city.funds < FEST_INFO[kind].cost) return "Dafür reicht die Stadtkasse nicht.";
  }
  if (festSpot(city, kind, x, z)) return null;
  return { beach: "In der Nähe ist kein freier Strand.", square: "In der Nähe sind keine zwei mal zwei freien Felder.", skatepark: "Dafür braucht ihr einen Skatepark.", any: "Hier ist kein Platz." }[FEST_INFO[kind].where];
}

/** Puts up tents and lights. The effect on the mood is the caller's. */
export function openFest(city: CityState, kind: FestKind, x: number, z: number, ticks = FEST_INFO[kind].ticks): Fest | null {
  const spot = festSpot(city, kind, x, z);
  if (!spot) return null;
  const progress = ensureProgress(city);
  const list = progress.fests ?? [];
  const fest: Fest = { id: list.reduce((most, entry) => Math.max(most, entry.id), 0) + 1, kind, x: Math.round(spot.x * 100) / 100, z: Math.round(spot.z * 100) / 100, from: city.tick, until: city.tick + ticks };
  progress.fests = [...list, fest];
  return fest;
}

export function closeFest(city: CityState, id: number): ApplyResult {
  const progress = city.progress;
  const list = progress?.fests?.filter((fest) => fest.id !== id);
  if (!progress || !list || list.length === progress.fests!.length) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
  const cells = progress.fests!.filter((fest) => fest.id === id).flatMap((fest) => festCells(city, fest));
  if (list.length > 0) progress.fests = list;
  else delete progress.fests;
  city.revision += 1;
  return { ok: true, spent: 0, applied: cells, rejected: [] };
}

/** Over, or something was built there. */
export function stepFests(city: CityState): void {
  const list = city.progress?.fests;
  if (!list?.length) return;
  for (const fest of list) if (city.tick >= fest.until || !festCells(city, fest).every((index) => bare(city, index))) closeFest(city, fest.id);
}

/** Where most people live, for feasts the city starts by itself. */
export function festCenter(city: CityState): { x: number; z: number } {
  let x = 0;
  let z = 0;
  let n = 0;
  city.levels.forEach((level, index) => {
    if (level === 0) return;
    const cell = cellCoords(city, index);
    const at = cellToWorld(city, cell.x, cell.y);
    x += at.x * level;
    z += at.z * level;
    n += level;
  });
  return n > 0 ? { x: x / n, z: z / n } : { x: 0, z: 0 };
}

const RIVALS = ["Mika", "Jona", "Lotte", "Rasmus", "Yuna", "Paco", "Smilla", "Tariq"];
/** The others in a contest and what they rode, best first. The same for everybody. */
export function contestRivals(fest: Fest): { name: string; score: number }[] {
  const base = fest.kind === "skate" ? 2_600 : 3_200;
  return Array.from({ length: 4 }, (_, i) => {
    const roll = ((Math.imul(fest.from + fest.id * 31 + i * 7919, 0x45d9f3b) >>> 8) % 1000) / 1000;
    return { name: RIVALS[(fest.from + i * 3) % RIVALS.length]!, score: Math.round((base * (0.35 + i * 0.75 + roll * 0.5)) / 10) * 10 };
  }).sort((a, b) => b.score - a.score);
}

/** Fireworks: after dark, and for the last quarter of an hour of the feast. */
export const festFireworks = (fest: Fest, tick: number): boolean => fest.kind === "fest" && (climateAt(tick).isNight || fest.until - tick < 30);
