import { SEASON_INFO, seasonOf } from "./season.ts";
import { homeCells } from "./cells.ts";
import { cloneTerrainDeltas } from "./terraforming.ts";
import { cableIncome } from "./cableTrade.ts";
import { citySnowDepth, isSnowCannonActive, skiResortIncome, stepSnowDepth } from "./ski.ts";
import { FOOD_PER_WORKER, FOOD_STOCK_MAX, foodNeed, serviceInfo } from "./catalog.ts";
import { houseHappiness } from "./people.ts";
import { collectRetailCells, isRetailService, totalRetailIncome } from "./politics.ts";
import { decayMarket, harborYield, hasActiveTierpark, hubIncome, isHub, logisticsPartner, settleShipments } from "./trade.ts";
import { claimGoals } from "./goals.ts";
import { applyBoost, MONEY_CAP, stepProgress } from "./progress.ts";
import { cellBudget, isLink, isRoad } from "./city.ts";
import { farmStatus } from "./farm.ts";
import { MINE_FURNACE, MINE_WORKER_INCOME, ORE_PER_WORKER, ORE_STOCK_MAX, STEEL_STOCK_MAX, mineMaterialIncomeMult, mineMaterialShare, mineMaterials, mineStatus, mineVeinBonusMult, mineVeinCount } from "./mine.ts";
import { WOOD_PER_WORKER, WOOD_STOCK_MAX, hasSawmillNear, lumberStatus } from "./lumber.ts";
import { isSupplyBoosted, logisticsDriverUpkeep, stepLogistics, SUPPLY_INCOME_BOOST } from "./logistics.ts";
import { stepWildlife } from "./wildlife.ts";
import { constructionWorkerUpkeep, greenhouseFoodProduction, hasHouseUpgrade, HOUSE_UPGRADES, houseUpgradeRentBonus, stepConstruction } from "./construction.ts";
import { DIRS, ROAD_FLAG, cellCoords, cellIndex, inBounds } from "./grid.ts";
import { isWorkplace } from "./people.ts";
import { computeTraffic } from "./traffic.ts";
import { railBooks } from "./monorail.ts";
import { isPlant, PLANTS, powerBook, readPowerNet, shedCells, stepPower } from "./power.ts";
import {
  POST_SLOTS,
  POWER_BIT,
  ServiceKind,
  WATER_BIT,
  Zone,
  type CityState,
  type CityStats,
  type SimMeta,
} from "./types.ts";

/** Full output of the gas plant, the first one everybody builds. */
export const POWER_CAPACITY = PLANTS[ServiceKind.Power]!.max;
export const WATER_CAPACITY = 520;
/** Chebyshev radius: a building is supplied if it (or its zone group) touches a live line, pipe, lamp, plant, or supplied building. */
export const SUPPLY_REACH = 1;
const GROWTH_EVERY = 4;
/** How often we re-flood through newly supplied buildings so lines on the far side light up. */
const SUPPLY_PASSES = 8;

export function utilityUse(zone: number, level: number): number {
  if (level <= 0) return 0;
  const base = zone === Zone.Industrial || zone === Zone.Mine ? 6 : zone === Zone.Commercial ? 3 : 2;
  return base * level;
}

export function nextRand(city: CityState): number {
  let seed = city.rng | 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  city.rng = (value ^ (value >>> 14)) >>> 0;
  return city.rng / 4294967296;
}

function clampDemand(value: number): number {
  return Math.max(-100, Math.min(100, Math.round(value)));
}

export function computeStats(city: CityState): CityStats {
  let population = 0;
  let jobs = 0;
  let waterCapacity = 0;
  let waterUsed = 0;

  const count = city.width * city.height;
  const staff = staffCounts(city);
  for (let index = 0; index < count; index += 1) {
    if (city.services[index] === ServiceKind.Water) waterCapacity += Math.round(WATER_CAPACITY * (cellBudget(city, index) / 100));
    if (city.services[index] === ServiceKind.SnowCannon && isSnowCannonActive(city, index)) {
      waterUsed += 2;
    }
    const level = city.levels[index];
    if (level <= 0) continue;
    const zone = city.zones[index];
    if (zone === Zone.Residential) population += level * 12;
    const use = utilityUse(zone, level);
    if ((city.utility[index] & WATER_BIT) !== 0) waterUsed += use;
  }
  for (let index = 0; index < city.posts.length; index += 1) {
    const workplace = city.posts[index] - 1;
    if (workplace < 0) continue;
    if (isWorkplace(city, workplace)) jobs += 1;
  }
  const book = powerBook(city);
  const produced = foodProductionFromStaff(city, staff);
  const oreOut = oreProductionFromStaff(city, staff);
  const woodOut = woodProductionFromStaff(city, staff);

  return {
    population,
    jobs,
    powerCapacity: Math.round(book.supply + Math.max(0, -book.battery.flow)),
    powerUsed: book.need,
    waterCapacity,
    waterUsed,
    traffic: computeTraffic(city).score,
    funds: city.funds,
    foodCapacity: produced,
    foodUsed: foodNeed(population),
    foodStock: city.food,
    oreStock: city.ore ?? 0,
    steelStock: city.steel ?? 0,
    oreCapacity: oreOut,
    woodStock: city.wood ?? 0,
    woodCapacity: woodOut,
  };
}

export function buildMeta(city: CityState): SimMeta {
  return {
    tick: city.tick,
    revision: city.revision,
    rng: city.rng >>> 0,
    funds: city.funds,
    demand: { ...city.demand },
    stats: computeStats(city),
    ledger: cityLedger(city),
    goals: city.goals >>> 0,
    ...(city.relaxed ? { relaxed: true } : {}),
    food: city.food,
    ore: city.ore ?? 0,
    steel: city.steel ?? 0,
    wood: city.wood ?? 0,
    ...(city.gen ? { gen: { ...city.gen } } : {}),
    tradeHeat: city.tradeHeat ?? 0,
    shipments: (city.shipments ?? []).map((entry) => ({ ...entry })),
    ...(city.progress ? { progress: plainCopy(city.progress) } : {}),
    ...(city.terrainDeltas ? { terrainDeltas: cloneTerrainDeltas(city.terrainDeltas) } : {}),
    snowDepth: citySnowDepth(city),
  };
}

/** Copy of our own running state. Checking foreign data (cloneProgress) is the job of whoever receives it. */
function plainCopy<T>(value: T): T {
  if (typeof value !== "object" || value === null) return value;
  if (Array.isArray(value)) {
    const list: unknown[] = new Array(value.length);
    for (let i = 0; i < value.length; i += 1) list[i] = plainCopy(value[i]);
    return list as T;
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value)) out[key] = plainCopy((value as Record<string, unknown>)[key]);
  return out as T;
}

/** What the last calculation was based on, per city. */
interface SupplyMemo {
  inputs: Uint8Array;
  solar: string;
  utility: Uint8Array;
}
const supplyMemo = new WeakMap<CityState, SupplyMemo>();

/** Everything the networks depend on, in one row. */
function supplyInputs(city: CityState): Uint8Array {
  const count = city.width * city.height;
  const out = new Uint8Array(count * 7);
  out.set(city.services, 0);
  out.set(city.zones, count);
  out.set(city.levels, count * 2);
  out.set(city.lines, count * 3);
  out.set(city.pipes, count * 4);
  out.set(city.roads, count * 5);
  out.set(city.budget, count * 6);
  return out;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/** Power and water for the whole map. Runs every step and after every click, but only calculates when something it depends on changed. */
export function refreshUtilities(city: CityState): void {
  const inputs = supplyInputs(city);
  const power = city.progress?.power;
  const solar = city.width + ":" + (power?.shed ?? 0) + ":" + (power?.order ?? 0) + ":" + JSON.stringify(city.progress?.construction?.upgrades ?? null);
  const known = supplyMemo.get(city);
  if (known && known.solar === solar && sameBytes(known.inputs, inputs)) {
    city.utility.set(known.utility);
    return;
  }
  calculateUtilities(city);
  supplyMemo.set(city, { inputs, solar, utility: city.utility.slice() });
}

function calculateUtilities(city: CityState): void {
  city.utility.fill(0);
  // Who hangs on the net; whether it is enough for everybody is a matter of power.ts
  supplyNetwork(city, ServiceKind.Power, POWER_BIT, Infinity, city.lines);
  readPowerNet(city);
  const power = city.progress?.power;
  if (power && power.shed > 0) for (const index of shedCells(city, power.shed, power.order)) city.utility[index]! &= ~POWER_BIT;
  supplyNetwork(city, ServiceKind.Water, WATER_BIT, WATER_CAPACITY, city.pipes);
}

/**
 * Standing building that can pass supply through: zone building (house/shop/factory/farm/mine),
 * trade hub (airport/harbor) or ANY service building (0.139): civic buildings, parks, parking,
 * Tierpark parts, street lamps and also the plants — a power plant passes on water once it has
 * water itself, a water works passes on power once it is powered. Each plant stays the source of
 * its own resource; capacity limits are unchanged (service buildings use none).
 */
function isSupplyBuilding(city: CityState, index: number): boolean {
  if (isHub(city, index)) return true;
  if (city.zones[index] !== Zone.None && city.levels[index] > 0) return true;
  return city.services[index] !== ServiceKind.None;
}

/** Eight neighbours: a building touching another cell at an edge or a corner counts as next to it. */
const AROUND = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: -1 },
  { dx: 1, dy: 1 },
  { dx: -1, dy: 1 },
  { dx: -1, dy: -1 },
] as const;

function conducts(city: CityState, layer: Uint8Array, index: number, bit: number): boolean {
  if (isLink(layer, index)) return true;
  // Street lamps bridge power gaps and keep lines conducting through their cell.
  if (bit === POWER_BIT && city.services[index] === ServiceKind.Lamp) return true;
  // Already-supplied buildings bridge the network: a new line that touches them is live.
  return isSupplyBuilding(city, index) && (city.utility[index] & bit) !== 0;
}

/** Plants of this net: any power plant, or the water works. */
function feeds(kind: number, bit: number): boolean {
  return bit === POWER_BIT ? isPlant(kind) : kind === ServiceKind.Water;
}

/** Plants in the water reach the nearest cable or house on land by a cable on the sea bed. */
const CABLE = 4;
function landCable(city: CityState, source: number, layer: Uint8Array, bit: number, seed: (index: number, dist: number) => void): void {
  const { x, y } = cellCoords(city, source);
  let best = -1;
  let dist = 99;
  for (let dy = -CABLE; dy <= CABLE; dy += 1) {
    for (let dx = -CABLE; dx <= CABLE; dx += 1) {
      if (!inBounds(city, x + dx, y + dy)) continue;
      const next = cellIndex(city, x + dx, y + dy);
      if (next === source || Math.hypot(dx, dy) >= dist) continue;
      if (!isLink(layer, next) && city.services[next] !== ServiceKind.Lamp) continue;
      best = next;
      dist = Math.hypot(dx, dy);
    }
  }
  if (best >= 0) { city.utility[best]! |= bit; seed(best, 0); }
}

function supplyNetwork(city: CityState, kind: number, bit: number, capacityEach: number, layer: Uint8Array): void {
  const count = city.width * city.height;
  const sources: number[] = [];
  const solarSources: number[] = [];
  for (let index = 0; index < count; index += 1) {
    if (feeds(city.services[index]!, bit)) sources.push(index);
    else if (bit === POWER_BIT && city.zones[index] === Zone.Residential && city.levels[index] > 0 && hasHouseUpgrade(city, index, "solar")) {
      solarSources.push(index);
    }
  }
  if (sources.length === 0 && solarSources.length === 0) return;

  // The only cells that can take or pass on supply without a line of their own
  const takers: number[] = [];
  for (let index = 0; index < count; index += 1) {
    if (isSupplyBuilding(city, index) || (city.zones[index] !== Zone.None && !isRoad(city, index))) takers.push(index);
  }
  const distance = new Int16Array(count);
  let liveLines = -1;
  for (let pass = 0; pass < SUPPLY_PASSES; pass += 1) {
    distance.fill(-1);
    const queue: number[] = [];
    const seed = (index: number, dist: number) => {
      if (distance[index] >= 0 && distance[index] <= dist) return;
      distance[index] = dist;
      queue.push(index);
    };

    for (const source of [...sources, ...solarSources]) {
      // Sources themselves count as supplied (inspect/night light).
      city.utility[source] |= bit;
      const { x, y } = cellCoords(city, source);
      for (const dir of DIRS) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (!inBounds(city, nx, ny)) continue;
        const next = cellIndex(city, nx, ny);
        if (conducts(city, layer, next, bit)) seed(next, 0);
      }
      if (city.terrain[source] === 1) landCable(city, source, layer, bit, seed);
    }
    // Supplied buildings seed the flood so lines on their far side light up.
    for (const index of takers) {
      if ((city.utility[index] & bit) === 0 || isLink(layer, index) || !conducts(city, layer, index, bit)) continue;
      if (bit === POWER_BIT && city.services[index] === ServiceKind.Lamp) continue;
      const { x, y } = cellCoords(city, index);
      for (const dir of DIRS) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (!inBounds(city, nx, ny)) continue;
        const next = cellIndex(city, nx, ny);
        if (isLink(layer, next) || (bit === POWER_BIT && city.services[next] === ServiceKind.Lamp)) seed(next, 0);
      }
    }

    for (let head = 0; head < queue.length; head += 1) {
      const current = queue[head]!;
      const { x, y } = cellCoords(city, current);
      city.utility[current] |= bit;
      for (const dir of DIRS) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (!inBounds(city, nx, ny)) continue;
        const next = cellIndex(city, nx, ny);
        if (!conducts(city, layer, next, bit)) continue;
        const step = distance[current] + 1;
        if (distance[next] < 0 || distance[next] > step) {
          distance[next] = step;
          queue.push(next);
        }
      }
    }

    // Drop previous building supply, keep plants / live lines / lamps, then reassign by distance.
    for (let index = 0; index < count; index += 1) {
      if ((city.utility[index] & bit) === 0) continue;
      if (feeds(city.services[index]!, bit)) continue;
      // A building on top of a line takes from the plant like any other
      if (isLink(layer, index) && (city.zones[index] === Zone.None || isRoad(city, index))) continue;
      if (bit === POWER_BIT && city.services[index] === ServiceKind.Lamp) continue;
      city.utility[index] &= ~bit;
    }

    let remaining = 0;
    for (const source of sources) remaining += Math.round(capacityEach * (cellBudget(city, source) / 100));
    if (bit === POWER_BIT && solarSources.length > 0) {
      remaining += solarSources.length * HOUSE_UPGRADES.solar.powerGen;
      for (const sCell of solarSources) city.utility[sCell] |= bit;
    }
    const seen = new Uint8Array(count);
    const groups: { cells: number[]; distance: number; use: number }[] = [];
    for (let index = 0; index < count; index += 1) {
      if (seen[index] || isRoad(city, index)) continue;
      if (isHub(city, index)) {
        seen[index] = 1;
        const reach = carrierDistance(city, index, layer, distance, kind, bit);
        if (reach >= 0) groups.push({ cells: [index], distance: reach, use: 0 });
        continue;
      }
      if (city.zones[index] === Zone.None) continue;
      const cells: number[] = [];
      const pending = [index];
      seen[index] = 1;
      let use = 0;
      let reach = 9999;
      const zone = city.zones[index];
      for (let cursor = 0; cursor < pending.length; cursor += 1) {
        const current = pending[cursor]!;
        cells.push(current);
        if (city.levels[current] > 0) use += utilityUse(city.zones[current], city.levels[current]);
        const touch = carrierDistance(city, current, layer, distance, kind, bit);
        if (touch >= 0) reach = Math.min(reach, touch);
        const spot = cellCoords(city, current);
        for (const dir of DIRS) {
          const nx = spot.x + dir.dx;
          const ny = spot.y + dir.dy;
          if (!inBounds(city, nx, ny)) continue;
          const next = cellIndex(city, nx, ny);
          if (seen[next] || city.zones[next] !== zone || isRoad(city, next)) continue;
          seen[next] = 1;
          pending.push(next);
        }
      }
      if (reach < 9999) groups.push({ cells, distance: reach, use });
    }

    groups.sort((a, b) => a.distance - b.distance || a.cells[0] - b.cells[0]);
    for (const group of groups) {
      // Free consumers (airport) still need leftover capacity; don't light them at 0.
      if (remaining <= 0) continue;
      if (group.use > remaining) continue;
      for (const cell of group.cells) city.utility[cell] |= bit;
      remaining -= group.use;
    }

    // Touching a supplied building supplies you too (any zone / hub), while capacity lasts.
    let grew = true;
    while (grew) {
      grew = false;
      for (const index of takers) {
        if ((city.utility[index] & bit) !== 0) continue;
        // Civic/zoned buildings and freshly zoned (still empty) cells next to a supplied building or live line.
        if (!touchesSuppliedNeighbor(city, index, bit, layer)) continue;
        const use = city.zones[index] !== Zone.None && city.levels[index] > 0 ? utilityUse(city.zones[index], city.levels[index]) : 0;
        if (use > 0 && use > remaining) continue;
        city.utility[index] |= bit;
        remaining -= use;
        grew = true;
      }
    }

    let nextLive = 0;
    for (let index = 0; index < count; index += 1) {
      if (isLink(layer, index) && (city.utility[index] & bit) !== 0) nextLive += 1;
    }
    if (nextLive === liveLines) break;
    liveLines = nextLive;
  }
}

function touchesSuppliedNeighbor(city: CityState, index: number, bit: number, layer: Uint8Array): boolean {
  const { x, y } = cellCoords(city, index);
  for (const dir of AROUND) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(city, nx, ny)) continue;
    const next = cellIndex(city, nx, ny);
    if ((city.utility[next] & bit) === 0) continue;
    if (isSupplyBuilding(city, next)) return true;
    // A live line (or street lamp for power) right next to a building supplies it, also without a zoned neighbour.
    if (isLink(layer, next)) return true;
    if (bit === POWER_BIT && city.services[next] === ServiceKind.Lamp) return true;
    if (feeds(city.services[next]!, bit)) return true;
  }
  return false;
}

function carrierDistance(city: CityState, index: number, layer: Uint8Array, distance: Int16Array, kind: number, bit: number): number {
  const { x, y } = cellCoords(city, index);
  const power = kind === ServiceKind.Power;
  let best = 9999;
  for (let dy = -SUPPLY_REACH; dy <= SUPPLY_REACH; dy += 1) {
    for (let dx = -SUPPLY_REACH; dx <= SUPPLY_REACH; dx += 1) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(city, nx, ny)) continue;
      const carrier = cellIndex(city, nx, ny);
      if (feeds(city.services[carrier]!, bit)) best = Math.min(best, 0);
      // Touching an already-supplied building connects you to the network.
      if ((dx !== 0 || dy !== 0) && isSupplyBuilding(city, carrier) && (city.utility[carrier] & bit) !== 0) {
        best = Math.min(best, Math.max(Math.abs(dx), Math.abs(dy)));
      }
      const linked = (layer[carrier] & ROAD_FLAG) !== 0 || (power && city.services[carrier] === ServiceKind.Lamp);
      if (linked && distance[carrier] >= 0) {
        best = Math.min(best, distance[carrier] + Math.max(Math.abs(dx), Math.abs(dy)));
      }
    }
  }
  return best === 9999 ? -1 : best;
}

/** Live line/pipe/lamp/plant/supplied building within Chebyshev SUPPLY_REACH of this cell. */
export function supplyTouches(city: CityState, index: number, bit: number): boolean {
  if (index < 0 || index >= city.utility.length) return false;
  if ((city.utility[index] & bit) !== 0 && (isLink(bit === POWER_BIT ? city.lines : city.pipes, index) || feeds(city.services[index]!, bit))) {
    return true;
  }
  const layer = bit === POWER_BIT ? city.lines : city.pipes;
  const { x, y } = cellCoords(city, index);
  for (let dy = -SUPPLY_REACH; dy <= SUPPLY_REACH; dy += 1) {
    for (let dx = -SUPPLY_REACH; dx <= SUPPLY_REACH; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(city, nx, ny)) continue;
      const carrier = cellIndex(city, nx, ny);
      if (feeds(city.services[carrier]!, bit)) return true;
      if (bit === POWER_BIT && city.services[carrier] === ServiceKind.Lamp && (city.utility[carrier] & POWER_BIT) !== 0) return true;
      if (isLink(layer, carrier) && (city.utility[carrier] & bit) !== 0) return true;
      if (isSupplyBuilding(city, carrier) && (city.utility[carrier] & bit) !== 0) return true;
    }
  }
  return false;
}

function joinsSuppliedGroup(city: CityState, index: number, zone: number, bit: number): boolean {
  if (zone === Zone.None) return false;
  const seen = new Uint8Array(city.zones.length);
  const pending = [index];
  seen[index] = 1;
  for (let cursor = 0; cursor < pending.length; cursor += 1) {
    const current = pending[cursor]!;
    if (current !== index && city.zones[current] === zone && (city.utility[current] & bit) !== 0) return true;
    if (current !== index && supplyTouches(city, current, bit)) return true;
    const spot = cellCoords(city, current);
    for (const dir of DIRS) {
      const nx = spot.x + dir.dx;
      const ny = spot.y + dir.dy;
      if (!inBounds(city, nx, ny)) continue;
      const next = cellIndex(city, nx, ny);
      if (seen[next] || city.zones[next] !== zone || isRoad(city, next)) continue;
      seen[next] = 1;
      pending.push(next);
    }
  }
  return false;
}

/** Same shared rule the sim uses: plant/line/pipe, touching a supplied building, or same-zone group. */
export function wouldReceiveSupply(city: CityState, index: number, bit: number, zone = city.zones[index] ?? Zone.None): boolean {
  if (supplyTouches(city, index, bit)) return true;
  return joinsSuppliedGroup(city, index, zone, bit);
}

export function supplyMissingHint(city: CityState, index: number, zone?: number): string | null {
  const power = (city.utility[index] & POWER_BIT) !== 0 || wouldReceiveSupply(city, index, POWER_BIT, zone ?? city.zones[index]);
  const water = (city.utility[index] & WATER_BIT) !== 0 || wouldReceiveSupply(city, index, WATER_BIT, zone ?? city.zones[index]);
  if (power && water) return null;
  if (!power && !water) return "Noch ohne Strom und Wasser: Zieh eine Leitung hierher.";
  if (!power) return "Noch ohne Strom: Zieh eine Leitung vom Kraftwerk hierher.";
  return "Noch ohne Wasser: Zieh eine Leitung vom Wasserwerk hierher.";
}

export function staffCounts(city: CityState): Uint16Array {
  const filled = new Uint16Array(city.levels.length);
  for (let index = 0; index < city.posts.length; index += 1) {
    const workplace = city.posts[index] - 1;
    if (workplace >= 0 && workplace < filled.length) filled[workplace] += 1;
  }
  return filled;
}

export function farmYield(city: CityState, index: number, workers: number): number {
  if (city.zones[index] !== Zone.Farm || city.levels[index] <= 0 || workers <= 0) return 0;
  const bits = city.utility[index] & (POWER_BIT | WATER_BIT);
  const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.4 : 0.7;
  const farm = farmStatus(city, index);
  const mult = (farm?.yieldMult ?? 1) * SEASON_INFO[seasonOf(city).id].farm;
  return Math.max(0, Math.round(workers * FOOD_PER_WORKER * utility * (cellBudget(city, index) / 100) * mult));
}

export function mineOreYield(city: CityState, index: number, workers: number): number {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0 || workers <= 0) return 0;
  const mats = mineMaterials(city, index);
  if (!mats.includes("iron")) return 0;
  const share = mineMaterialShare(mats.length);
  const bits = city.utility[index] & (POWER_BIT | WATER_BIT);
  const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.35 : 0.65;
  const mine = mineStatus(city, index);
  const veinMult = mineVeinBonusMult(mineVeinCount(city, index, "iron"));
  const mult = (mine?.yieldMult ?? 1) * veinMult;
  return Math.max(0, Math.round(workers * ORE_PER_WORKER * utility * (cellBudget(city, index) / 100) * mult * share));
}

function oreProductionFromStaff(city: CityState, staff: Uint16Array): number {
  let total = 0;
  for (let index = 0; index < city.levels.length; index += 1) {
    const workers = staff[index]!;
    if (workers !== 0) total += mineOreYield(city, index, workers);
  }
  return total;
}

export function oreProduction(city: CityState): number {
  return oreProductionFromStaff(city, staffCounts(city));
}

export function foodProduction(city: CityState): number {
  return foodProductionFromStaff(city, staffCounts(city));
}

function foodProductionFromStaff(city: CityState, staff: Uint16Array): number {
  let total = 0;
  for (let index = 0; index < city.levels.length; index += 1) {
    // Nobody works on most cells: no staff, no yield
    const workers = staff[index]!;
    if (workers === 0) continue;
    total += farmYield(city, index, workers);
    total += harborYield(city, index, workers);
  }
  total += greenhouseFoodProduction(city);
  for (let i = 0; i < city.services.length; i += 1) {
    if (city.services[i] === ServiceKind.Butcher) total += 3;
  }
  return total;
}

export function foodRatio(city: CityState): number {
  let population = 0;
  for (const index of homeCells(city)) {
    population += city.levels[index] * 12;
  }
  const need = foodNeed(population);
  if (need <= 0) return 1;
  return Math.max(0, Math.min(1, (foodProduction(city) + city.food) / need));
}

function settleFood(city: CityState): void {
  const produced = foodProduction(city);
  let population = 0;
  for (const index of homeCells(city)) {
    population += city.levels[index] * 12;
  }
  const need = foodNeed(population);
  const available = city.food + produced;
  city.food = Math.max(0, Math.min(FOOD_STOCK_MAX, available - need));
}

/** 0.195: Auto-smelt steel throughput per growth tick at a mine with a furnace (Foundry boosts throughput). */
export function mineAutoSmeltRate(city: CityState, index: number, workers: number): number {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0 || workers <= 0) return 0;
  if ((city.skills[index] & MINE_FURNACE) === 0) return 0;
  const status = mineStatus(city, index);
  if (!status) return 0;
  return status.foundry ? Math.max(1, Math.ceil(workers * 0.75)) : Math.max(1, Math.floor(workers * 0.5));
}

/** Dig ore at mines; furnaces auto-smelt a little into steel each growth tick. */
function settleMine(city: CityState): void {
  const staff = staffCounts(city);
  let ore = city.ore ?? 0;
  let steel = city.steel ?? 0;
  ore = Math.min(ORE_STOCK_MAX, ore + oreProductionFromStaff(city, staff));
  for (let index = 0; index < city.levels.length; index += 1) {
    if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) continue;
    if ((city.skills[index] & MINE_FURNACE) === 0) continue;
    const status = mineStatus(city, index);
    if (!status) continue;
    const workers = staff[index] ?? 0;
    if (workers <= 0 || ore < 1 || steel >= STEEL_STOCK_MAX) continue;
    const want = mineAutoSmeltRate(city, index, workers);
    const maxSteel = Math.min(STEEL_STOCK_MAX - steel, Math.floor(ore / status.orePerSteel), want);
    if (maxSteel <= 0) continue;
    const used = Math.ceil(maxSteel * status.orePerSteel);
    ore -= used;
    steel += maxSteel;
  }
  city.ore = Math.max(0, Math.min(ORE_STOCK_MAX, ore));
  city.steel = Math.max(0, Math.min(STEEL_STOCK_MAX, steel));
}

export function lumberWoodYield(city: CityState, index: number, workers: number): number {
  if (city.zones[index] !== Zone.Lumber || city.levels[index] <= 0) return 0;
  const status = lumberStatus(city, index);
  if (!status) return 0;
  const bits = city.utility[index] & (POWER_BIT | WATER_BIT);
  const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.55 : 0.8;
  const budget = cellBudget(city, index) / 100;
  // Base harvest even with 0 assigned workers so a new town can never stall on wood.
  const base = workers > 0 ? 1.5 + workers * WOOD_PER_WORKER : 1.5;
  return Math.max(1, Math.round(base * utility * budget * status.yieldMult));
}

function woodProductionFromStaff(city: CityState, staff: Uint16Array): number {
  let total = 0;
  for (let index = 0; index < city.levels.length; index += 1) {
    // Sawmills yield a little without staff too
    if (city.zones[index] === Zone.Lumber) total += lumberWoodYield(city, index, staff[index]!);
  }
  return total;
}

export function woodProduction(city: CityState): number {
  return woodProductionFromStaff(city, staffCounts(city));
}

function settleLumber(city: CityState): void {
  const staff = staffCounts(city);
  const gained = woodProductionFromStaff(city, staff);
  city.wood = Math.max(0, Math.min(WOOD_STOCK_MAX, (city.wood ?? 0) + gained));
}

function coverage(city: CityState, kind: number): { x: number; y: number; radius: number }[] {
  const found: { x: number; y: number; radius: number }[] = [];
  const info = serviceInfo(kind);
  if (!info || info.radius <= 0) return found;
  for (let index = 0; index < city.services.length; index += 1) {
    if (city.services[index] !== kind) continue;
    const { x, y } = cellCoords(city, index);
    found.push({ x, y, radius: Math.max(2, Math.round(info.radius * (cellBudget(city, index) / 100))) });
  }
  return found;
}

function insideCoverage(city: CityState, index: number, spots: { x: number; y: number; radius: number }[]): boolean {
  const { x, y } = cellCoords(city, index);
  return spots.some((spot) => Math.max(Math.abs(spot.x - x), Math.abs(spot.y - y)) <= spot.radius);
}

function updateDemand(city: CityState): void {
  let population = 0;
  let commercial = 0;
  let industrial = 0;
  let parks = 0;
  let farms = 0;
  const count = city.width * city.height;
  for (let index = 0; index < count; index += 1) {
    if (city.services[index] === ServiceKind.Park) parks += 1;
    const level = city.levels[index];
    if (level <= 0) continue;
    if (city.zones[index] === Zone.Residential) population += level * 12;
    if (city.zones[index] === Zone.Commercial) commercial += level;
    if (city.zones[index] === Zone.Industrial) industrial += level;
    if (city.zones[index] === Zone.Farm) farms += 1;
  }

  const residentialTarget = clampDemand(72 - population * 0.12 + commercial * 2 + industrial * 3 + parks * 4 + farms * 3);
  const commercialTarget = clampDemand(48 + population * 0.05 - commercial * 5);
  const industrialTarget = clampDemand(42 + population * 0.03 + commercial * 0.4 - industrial * 4);
  city.demand.residential = clampDemand(city.demand.residential * 0.75 + residentialTarget * 0.25);
  city.demand.commercial = clampDemand(city.demand.commercial * 0.75 + commercialTarget * 0.25);
  city.demand.industrial = clampDemand(city.demand.industrial * 0.75 + industrialTarget * 0.25);
}

export function maintenanceCost(city: CityState): number {
  const police = coverage(city, ServiceKind.Police);
  const fires = coverage(city, ServiceKind.Fire);
  let total = 0;
  for (let index = 0; index < city.services.length; index += 1) {
    const svc = city.services[index];
    const info = serviceInfo(svc);
    if (info) total += Math.round(info.upkeep * (isRetailService(svc) ? 1 : cellBudget(city, index) / 100));
    const level = city.levels[index];
    if (level <= 0) continue;
    const zone = city.zones[index];
    const rate = zone === Zone.Industrial || zone === Zone.Mine ? 3 : zone === Zone.Commercial ? 2 : zone === Zone.Residential ? 1.5 : zone === Zone.Farm || zone === Zone.Lumber ? 2 : 0;
    if (rate === 0) continue;
    let factor = insideCoverage(city, index, police) ? 0.75 : 1;
    if (zone === Zone.Industrial && insideCoverage(city, index, fires)) factor *= 0.8;
    total += Math.round(level * rate * (cellBudget(city, index) / 100) * factor);
  }
  return total;
}

/**
 * 0.141: city running costs — the economy grew far too fast (8 small houses ≈ 7k € a day, jobs and
 * quests on top). Roads, power/water lines and buildings cost upkeep that grows with the town, so a
 * bigger city earns noticeably less per day while the first streets and houses stay cheap.
 */
export const CITY_UPKEEP = { freeRoads: 14, road: 0.6, freeLines: 20, line: 0.4, home: 1.6, work: 1.4 } as const;

export const SIZE_TAX = { from: 48, half: 240, floor: 0.5 } as const;

/** 1 up to 48 Einwohner, then 48/(48+Einwohner-48) scaled, never below 0.5. */
export function sizeTaxFactor(city: CityState): number {
  let pop = 0;
  for (const index of homeCells(city)) {
    pop += city.levels[index] * 12;
  }
  if (pop <= SIZE_TAX.from) return 1;
  return Math.max(SIZE_TAX.floor, SIZE_TAX.half / (SIZE_TAX.half + pop - SIZE_TAX.from));
}

export function cityUpkeep(city: CityState): number {
  let roads = 0;
  let lines = 0;
  let homes = 0;
  let works = 0;
  for (let index = 0; index < city.levels.length; index += 1) {
    if (city.roads[index]) roads += 1;
    if (city.lines[index]) lines += 1;
    if (city.pipes?.[index]) lines += 1;
    if (city.levels[index] > 0) {
      if (city.zones[index] === Zone.Residential) homes += city.levels[index];
      else if (city.zones[index] !== Zone.None) works += city.levels[index];
    }
  }
  const total =
    Math.max(0, roads - CITY_UPKEEP.freeRoads) * CITY_UPKEEP.road +
    Math.max(0, lines - CITY_UPKEEP.freeLines) * CITY_UPKEEP.line +
    homes * CITY_UPKEEP.home +
    works * CITY_UPKEEP.work;
  return Math.round(total);
}

/** Ask once per cell: everyone working in the same place gets the same answer. */
function perCell(ask: (cell: number) => boolean): (cell: number) => boolean {
  const known = new Map<number, boolean>();
  return (cell) => {
    let answer = known.get(cell);
    if (answer === undefined) known.set(cell, (answer = ask(cell)));
    return answer;
  };
}

export function cityLedger(city: CityState): { income: number; upkeep: number } {
  const clinics = coverage(city, ServiceKind.Clinic);
  const parks = [...coverage(city, ServiceKind.Park), ...coverage(city, ServiceKind.Skatepark)];
  const fires = coverage(city, ServiceKind.Fire);
  const meals = foodRatio(city);
  const retail = collectRetailCells(city);
  let income = 0;
  for (let index = 0; index < city.services.length; index += 1) {
    if (!isHub(city, index)) continue;
    income += hubIncome(city, index);
  }
  income += totalRetailIncome(city);
  income += skiResortIncome(city);
  income += cableIncome(city);
  for (let index = 0; index < city.levels.length; index += 1) {
    if (city.zones[index] !== Zone.Lumber || city.levels[index] <= 0) continue;
    const lumber = lumberStatus(city, index);
    if (lumber && lumber.passiveIncome > 0) {
      income += lumber.passiveIncome * (cellBudget(city, index) / 100);
    }
  }
  for (const index of homeCells(city)) {
    const bits = city.utility[index] & (POWER_BIT | WATER_BIT);
    const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.15 : 0.45;
    let district = 1;
    if (insideCoverage(city, index, clinics)) district += 0.25;
    if (insideCoverage(city, index, parks)) district += 0.15;
    district += houseHappiness(city, index, retail).tax + houseUpgradeRentBonus(city, index);
    const education = 1 + (city.skills[index] & 3) * 0.22;
    income += city.levels[index] * 12 * 1.5 * utility * district * education * (0.72 + 0.28 * meals) * (cellBudget(city, index) / 100);
  }
  const nearSawmill = perCell((cell) => hasSawmillNear(city, cell));
  for (let index = 0; index < city.posts.length; index += 1) {
    const workplace = city.posts[index] - 1;
    if (workplace < 0 || !isWorkplace(city, workplace)) continue;
    const zone = city.zones[workplace];
    const bits = city.utility[workplace] & (POWER_BIT | WATER_BIT);
    const home = Math.floor(index / POST_SLOTS);
    const education = city.skills[home] & 3;
    const skill = zone === Zone.Commercial ? 1 + education * 0.45 : 1 + education * 0.12;
    if (zone === Zone.Farm) {
      const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.5 : 0.75;
      const farm = farmStatus(city, workplace);
      const herd = farm?.livestock ? 1.25 : 1;
      income += 9 * skill * utility * herd * (cellBudget(city, workplace) / 100);
      continue;
    }
    if (zone === Zone.Mine) {
      const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.45 : 0.7;
      const mine = mineStatus(city, workplace);
      const deep = mine?.shaft ? 1.2 : 1;
      const matMult = mineMaterialIncomeMult(city, workplace);
      income += MINE_WORKER_INCOME * skill * utility * deep * matMult * (cellBudget(city, workplace) / 100);
      continue;
    }
    if (zone === Zone.Lumber) {
      const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.55 : 0.8;
      const lumber = lumberStatus(city, workplace);
      const mill = lumber?.sawmill ? 1.25 : 1;
      income += 10 * skill * utility * mill * (cellBudget(city, workplace) / 100);
      continue;
    }
    if (bits === 0) continue;
    const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : 0.4;
    const fireBonus = zone === Zone.Industrial && insideCoverage(city, workplace, fires) ? 1.2 : 1;
    const sawmillBonus = zone === Zone.Industrial && nearSawmill(workplace) ? 1.15 : 1;
    const supplyBonus = isSupplyBoosted(city, workplace) ? 1 + SUPPLY_INCOME_BOOST : 1;
    const trade = fireBonus * sawmillBonus * supplyBonus;
    const base = zone === Zone.Industrial ? 16 : 12;
    income += base * skill * utility * trade * (cellBudget(city, workplace) / 100);
  }
  // Zoo: admission (not boosted by landmarks) and food/keeper costs.
  const zoo = city.progress && !city.progress.off ? city.progress.zoo : undefined;
  // Monorail: ticket income (not boosted by landmarks) and running costs.
  const rail = railBooks(city);
  return {
    // 0.141: from Dorf (48 Einwohner) on, taxes per building sink gently with city size (big cities
    // earn less per house), so money grows slower later without touching the first small town.
    income: Math.floor(applyBoost(city, income, sizeTaxFactor(city)) + (zoo?.income ?? 0) + rail.income + powerBook(city).sale),
    upkeep: maintenanceCost(city) + Math.round(zoo?.cost ?? 0) + rail.upkeep + cityUpkeep(city) + logisticsDriverUpkeep(city) + constructionWorkerUpkeep(city),
  };
}

export interface EconomyBreakdown {
  income: number;
  upkeep: number;
  net: number;
  incomeParts: {
    residential: number;
    commercial: number;
    industrial: number;
    resources: number;
    hubs: number;
    parkAndRail: number;
    boostBonus: number;
    sizeTaxFactor: number;
  };
  upkeepParts: {
    buildingsAndServices: number;
    infrastructure: number;
    fleetAndCrew: number;
    parkAndRail: number;
  };
  chains: {
    power: { used: number; capacity: number };
    water: { used: number; capacity: number };
    food: { produced: number; need: number; stock: number; max: number; ratio: number };
    wood: { produced: number; stock: number; max: number };
    steel: {
      oreProduced: number;
      autoSmelt: number;
      oreStock: number;
      oreMax: number;
      steelStock: number;
      steelMax: number;
      mines: number;
      minesWithoutVein: number;
      minesWithoutFurnace: number;
    };
  };
  synergies: string[];
  nextTip: string;
}

/** 0.195: Transparent breakdown of city economy, production chains, synergies and next bottleneck tip. */
export function cityEconomyBreakdown(city: CityState): EconomyBreakdown {
  const clinics = coverage(city, ServiceKind.Clinic);
  const parks = [...coverage(city, ServiceKind.Park), ...coverage(city, ServiceKind.Skatepark)];
  const fires = coverage(city, ServiceKind.Fire);
  const meals = foodRatio(city);
  const retail = collectRetailCells(city);
  const staff = staffCounts(city);

  let hubsRaw = 0;
  let residentialRaw = 0;
  let commercialRaw = 0;
  let industrialRaw = 0;
  let resourcesRaw = 0;

  let hubLinked = false;
  let hasHarbor = false;
  let hasAirport = false;
  let hasSawmillSynergy = false;
  let hasSupplySynergy = false;
  let hasFoundry = false;
  let mines = 0;
  let minesWithoutVein = 0;
  let minesWithoutFurnace = 0;
  let autoSmelt = 0;
  let unservedHomes = 0;

  for (let index = 0; index < city.services.length; index += 1) {
    const svc = city.services[index];
    if (svc === ServiceKind.Harbor) hasHarbor = true;
    if (svc === ServiceKind.Airport) hasAirport = true;
    if (!isHub(city, index)) continue;
    hubsRaw += hubIncome(city, index);
    if (logisticsPartner(city, index) !== null) hubLinked = true;
  }

  for (let index = 0; index < city.levels.length; index += 1) {
    const level = city.levels[index];
    if (level <= 0) continue;
    const zone = city.zones[index];
    if (zone === Zone.Lumber) {
      const lumber = lumberStatus(city, index);
      if (lumber && lumber.passiveIncome > 0) {
        resourcesRaw += lumber.passiveIncome * (cellBudget(city, index) / 100);
      }
    } else if (zone === Zone.Mine) {
      mines += 1;
      const ms = mineStatus(city, index);
      if (mineVeinCount(city, index, "iron") <= 0) minesWithoutVein += 1;
      if (!ms?.furnace) minesWithoutFurnace += 1;
      if (ms?.foundry) hasFoundry = true;
      autoSmelt += mineAutoSmeltRate(city, index, staff[index] ?? 0);
    } else if (zone === Zone.Residential) {
      const bits = city.utility[index] & (POWER_BIT | WATER_BIT);
      if (bits !== (POWER_BIT | WATER_BIT)) unservedHomes += 1;
      const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.15 : 0.45;
      let district = 1;
      if (insideCoverage(city, index, clinics)) district += 0.25;
      if (insideCoverage(city, index, parks)) district += 0.15;
      district += houseHappiness(city, index, retail).tax + houseUpgradeRentBonus(city, index);
      const education = 1 + (city.skills[index] & 3) * 0.22;
      residentialRaw += level * 12 * 1.5 * utility * district * education * (0.72 + 0.28 * meals) * (cellBudget(city, index) / 100);
    }
  }

  const nearSawmill = perCell((cell) => hasSawmillNear(city, cell));
  for (let index = 0; index < city.posts.length; index += 1) {
    const workplace = city.posts[index] - 1;
    if (workplace < 0 || !isWorkplace(city, workplace)) continue;
    const zone = city.zones[workplace];
    const bits = city.utility[workplace] & (POWER_BIT | WATER_BIT);
    const home = Math.floor(index / POST_SLOTS);
    const education = city.skills[home] & 3;
    const skill = zone === Zone.Commercial ? 1 + education * 0.45 : 1 + education * 0.12;
    if (zone === Zone.Farm) {
      const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.5 : 0.75;
      const farm = farmStatus(city, workplace);
      const herd = farm?.livestock ? 1.25 : 1;
      resourcesRaw += 9 * skill * utility * herd * (cellBudget(city, workplace) / 100);
      continue;
    }
    if (zone === Zone.Mine) {
      const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.45 : 0.7;
      const mine = mineStatus(city, workplace);
      const deep = mine?.shaft ? 1.2 : 1;
      const matMult = mineMaterialIncomeMult(city, workplace);
      resourcesRaw += MINE_WORKER_INCOME * skill * utility * deep * matMult * (cellBudget(city, workplace) / 100);
      continue;
    }
    if (zone === Zone.Lumber) {
      const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.55 : 0.8;
      const lumber = lumberStatus(city, workplace);
      const mill = lumber?.sawmill ? 1.25 : 1;
      resourcesRaw += 10 * skill * utility * mill * (cellBudget(city, workplace) / 100);
      continue;
    }
    if (bits === 0) continue;
    const utility = bits === (POWER_BIT | WATER_BIT) ? 1 : 0.4;
    const fireBonus = zone === Zone.Industrial && insideCoverage(city, workplace, fires) ? 1.2 : 1;
    const sawmillBonus = zone === Zone.Industrial && nearSawmill(workplace) ? 1.15 : 1;
    const supplyBonus = isSupplyBoosted(city, workplace) ? 1 + SUPPLY_INCOME_BOOST : 1;
    if (sawmillBonus > 1) hasSawmillSynergy = true;
    if (supplyBonus > 1) hasSupplySynergy = true;
    const trade = fireBonus * sawmillBonus * supplyBonus;
    const base = zone === Zone.Industrial ? 16 : 12;
    const earn = base * skill * utility * trade * (cellBudget(city, workplace) / 100);
    if (zone === Zone.Industrial) industrialRaw += earn;
    else commercialRaw += earn;
  }

  const baseSum = hubsRaw + residentialRaw + commercialRaw + industrialRaw + resourcesRaw;
  const sizeFactor = sizeTaxFactor(city);
  const boostedSum = applyBoost(city, baseSum, sizeFactor);
  const zoo = city.progress && !city.progress.off ? city.progress.zoo : undefined;
  const rail = railBooks(city);
  const parkAndRailIncome = (zoo?.income ?? 0) + rail.income + powerBook(city).sale;
  const totalIncome = Math.floor(boostedSum + parkAndRailIncome);

  const buildingsAndServices = maintenanceCost(city);
  const infrastructure = cityUpkeep(city);
  const fleetAndCrew = logisticsDriverUpkeep(city) + constructionWorkerUpkeep(city);
  const parkAndRailUpkeep = Math.round(zoo?.cost ?? 0) + rail.upkeep;
  const totalUpkeep = buildingsAndServices + infrastructure + fleetAndCrew + parkAndRailUpkeep;

  const stats = computeStats(city);
  const foodProd = foodProductionFromStaff(city, staff);
  const woodProd = woodProductionFromStaff(city, staff);
  const oreProd = oreProductionFromStaff(city, staff);
  const need = foodNeed(stats.population);

  const synergies: string[] = [];
  if (hubLinked) synergies.push("Hafen ↔ Flughafen (+85 €/Hub)");
  if ((hasHarbor || hasAirport) && hasActiveTierpark(city)) synergies.push("Park-Tourismus (+45 €/Hub)");
  if (hasSawmillSynergy) synergies.push("Sägewerk → Industrie (+15 %)");
  if (hasSupplySynergy) synergies.push("Spedition-Lieferbonus (+20 %)");
  if (hasFoundry) synergies.push("Gießerei-Schnellschmelze");

  let nextTip = "Gute Balance — Überschuss in Wahrzeichen, Erlebnispark oder Logistik investieren.";
  if (stats.powerCapacity > 0 && stats.powerUsed >= stats.powerCapacity * 0.9) {
    nextTip = "Der Strom wird knapp: Kraftwerk, Windrad oder Batteriespeicher bauen.";
  } else if (stats.waterCapacity > 0 && stats.waterUsed >= stats.waterCapacity * 0.9) {
    nextTip = "Wasserversorgung knapp — weiteres Wasserwerk spart Steuerverluste.";
  } else if (unservedHomes > 0) {
    nextTip = String(unservedHomes) + " Wohnhäuser ohne vollen Strom-/Wasser-Anschluss — Leitungen verbinden bringt sofort mehr Steuern.";
  } else if (need > 0 && foodProd < need && city.food < need * 2) {
    nextTip = "Nahrung knapp — Bauernhof ausbauen, Arbeiter anstellen oder Hafen-Fischerei nutzen.";
  } else if (minesWithoutVein > 0) {
    nextTip = "Bergwerk erkunden & Eisenader aufsprengen — erst dann läuft die Erz- & Stahlproduktion an.";
  } else if (mines > 0 && minesWithoutFurnace > 0 && (city.steel ?? 0) < 20) {
    nextTip = "Schmelzofen im Bergwerk bauen — schmilzt Erz automatisch zu Stahl für Achterbahnen.";
  } else if (hasHarbor && hasAirport && !hubLinked) {
    nextTip = "Hafen und Flughafen per Straße verbinden — bringt +85 €/Hub, Extraplatz und bessere Kurse.";
  } else if (totalIncome <= totalUpkeep && stats.population > 0) {
    nextTip = "Bilanz im Minus — Gewerbe/Industrie besetzen, Spedition einsetzen oder teure Dienste prüfen.";
  }

  return {
    income: totalIncome,
    upkeep: totalUpkeep,
    net: totalIncome - totalUpkeep,
    incomeParts: {
      residential: Math.round(residentialRaw * sizeFactor),
      commercial: Math.round(commercialRaw * sizeFactor),
      industrial: Math.round(industrialRaw * sizeFactor),
      resources: Math.round(resourcesRaw * sizeFactor),
      hubs: Math.round(hubsRaw * sizeFactor),
      parkAndRail: Math.round(parkAndRailIncome),
      boostBonus: Math.round(boostedSum - baseSum * sizeFactor),
      sizeTaxFactor: sizeFactor,
    },
    upkeepParts: {
      buildingsAndServices,
      infrastructure,
      fleetAndCrew,
      parkAndRail: parkAndRailUpkeep,
    },
    chains: {
      power: { used: stats.powerUsed, capacity: stats.powerCapacity },
      water: { used: stats.waterUsed, capacity: stats.waterCapacity },
      food: { produced: foodProd, need, stock: city.food, max: FOOD_STOCK_MAX, ratio: meals },
      wood: { produced: woodProd, stock: city.wood ?? 0, max: WOOD_STOCK_MAX },
      steel: {
        oreProduced: oreProd,
        autoSmelt,
        oreStock: city.ore ?? 0,
        oreMax: ORE_STOCK_MAX,
        steelStock: city.steel ?? 0,
        steelMax: STEEL_STOCK_MAX,
        mines,
        minesWithoutVein,
        minesWithoutFurnace,
      },
    },
    synergies,
    nextTip,
  };
}

function educate(city: CityState): void {
  const schools = coverage(city, ServiceKind.School);
  const universities = coverage(city, ServiceKind.University);
  for (let index = 0; index < city.skills.length; index += 1) {
    if (city.zones[index] !== Zone.Residential || city.levels[index] <= 0) continue;
    let education = city.skills[index] & 3;
    const scholarship = (city.skills[index] & 4) !== 0;
    if (insideCoverage(city, index, schools) && education < 1 && nextRand(city) < 0.45) education = 1;
    if (insideCoverage(city, index, universities) && education === 1 && nextRand(city) < 0.35) education = 2;
    if (scholarship && universities.length > 0) education = 2;
    city.skills[index] = education | (scholarship ? 4 : 0);
  }
}

export function stepSimulation(city: CityState): void {
  city.tick += 1;
  refreshUtilities(city);
  settleShipments(city);
  stepLogistics(city);
  stepConstruction(city);
  stepSnowDepth(city);
  if (!city.relaxed) claimGoals(city);
  stepProgress(city);
  stepWildlife(city);
  if (stepPower(city)) refreshUtilities(city);
  if (city.tick % GROWTH_EVERY === 0) {
    updateDemand(city);
    educate(city);
    const ledger = cityLedger(city);
    city.funds = Math.max(0, Math.min(MONEY_CAP, city.funds + ledger.income - ledger.upkeep));
    if (city.progress?.power) city.progress.power.sold += powerBook(city).sale;
    settleFood(city);
    settleMine(city);
    settleLumber(city);
    decayMarket(city);
  }
  city.revision += 1;
}
