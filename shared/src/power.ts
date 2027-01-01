/**
 * The electricity of the city: what the plants deliver right now, what everybody needs at this hour, the batteries in
 * between, what is sold, and which quarters go dark when it is not enough. Which building hangs on the net at all is
 * decided in sim.ts. Pure and deterministic: every client works out the same from the same city.
 */
import { SEASON_INFO, seasonOf } from "./season.ts";
import { climateAt, DAY_TICKS } from "./climate.ts";
import { cellBudget } from "./city.ts";
import { solarPowerCapacity } from "./construction.ts";
import { cellCoords, cellIndex, inBounds } from "./grid.ts";
import { mineMaterials } from "./mine.ts";
import { ensureProgress } from "./progressState.ts";
import { staleNets, type PowerCommand } from "./powerState.ts";
import { islandPlace } from "./swell.ts";
import { cellHeight, isBeach, oceanMask } from "./terrain.ts";
import { ServiceKind, Zone, POWER_BIT, type CityState } from "./types.ts";

export type PowerClass = "leisure" | "industry" | "shop" | "home" | "civic";
export const POWER_CLASSES: readonly PowerClass[] = ["leisure", "industry", "shop", "home", "civic"];
export const POWER_CLASS_LABEL: Record<PowerClass, string> = { leisure: "Freizeit", industry: "Betriebe", shop: "Läden", home: "Häuser", civic: "Wichtige Dienste" };
export type PowerLoads = Record<PowerClass, number>;

/** What goes dark first when power runs out. Clinic, police and fire always keep theirs. */
export const POWER_ORDERS = [
  { label: "Freizeit zuerst", classes: ["leisure", "shop", "industry", "home"] },
  { label: "Betriebe zuerst", classes: ["industry", "shop", "leisure", "home"] },
  { label: "Häuser zuerst", classes: ["home", "leisure", "shop", "industry"] },
] as const satisfies readonly { label: string; classes: readonly PowerClass[] }[];

export interface PlantInfo {
  kind: number;
  /** Full output. */
  max: number;
  label: string;
}

export const PLANTS: Record<number, PlantInfo> = {
  [ServiceKind.Power]: { kind: ServiceKind.Power, max: 420, label: "Gas" },
  [ServiceKind.WindTurbine]: { kind: ServiceKind.WindTurbine, max: 130, label: "Wind" },
  [ServiceKind.SolarPark]: { kind: ServiceKind.SolarPark, max: 170, label: "Sonne" },
  [ServiceKind.WavePlant]: { kind: ServiceKind.WavePlant, max: 220, label: "Wellen" },
  [ServiceKind.HydroPlant]: { kind: ServiceKind.HydroPlant, max: 190, label: "Fluss" },
  [ServiceKind.CoalPlant]: { kind: ServiceKind.CoalPlant, max: 760, label: "Kohle" },
};
export const BATTERY_MAX = 3600;
/** What one battery can take in or give at a time. */
export const BATTERY_FLOW = 150;
/** Without a coal mine of its own the plant only runs on a small flame. */
export const COAL_POOR = 0.4;
export const COAL_DIRT_RADIUS = 5;
/** Steps with flickering lights before anything goes dark: about ten seconds. */
export const FLICKER_STEPS = 20;
const BOOST_STEPS = 120;
const SALE_CAP = 90;

export const isPlant = (kind: number | undefined): boolean => kind !== undefined && PLANTS[kind] !== undefined;

/** Electricity of a building with zones, before the time of day. */
export function powerUse(zone: number, level: number): number {
  if (level <= 0) return 0;
  return (zone === Zone.Industrial || zone === Zone.Mine ? 8 : zone === Zone.Commercial ? 5 : 3) * level;
}

const SERVICE_USE: Partial<Record<number, { use: number; as: PowerClass }>> = {
  [ServiceKind.Water]: { use: 14, as: "civic" },
  [ServiceKind.School]: { use: 8, as: "civic" },
  [ServiceKind.University]: { use: 14, as: "civic" },
  [ServiceKind.Clinic]: { use: 16, as: "civic" },
  [ServiceKind.Police]: { use: 8, as: "civic" },
  [ServiceKind.Fire]: { use: 8, as: "civic" },
  [ServiceKind.CityHall]: { use: 12, as: "civic" },
  [ServiceKind.Tourism]: { use: 6, as: "civic" },
  [ServiceKind.Airport]: { use: 40, as: "industry" },
  [ServiceKind.Harbor]: { use: 18, as: "industry" },
  [ServiceKind.Logistics]: { use: 10, as: "industry" },
  [ServiceKind.Construction]: { use: 6, as: "industry" },
  [ServiceKind.Supermarket]: { use: 14, as: "shop" },
  [ServiceKind.GasStation]: { use: 6, as: "shop" },
  [ServiceKind.Tierpark]: { use: 46, as: "leisure" },
  [ServiceKind.Seaworld]: { use: 34, as: "leisure" },
  [ServiceKind.Wheel]: { use: 16, as: "leisure" },
  [ServiceKind.Tower]: { use: 14, as: "leisure" },
  [ServiceKind.Skatepark]: { use: 8, as: "leisure" },
  [ServiceKind.SkiLift]: { use: 22, as: "leisure" },
  [ServiceKind.SkiLodge]: { use: 8, as: "leisure" },
  [ServiceKind.SkiRental]: { use: 4, as: "leisure" },
  [ServiceKind.TackleShop]: { use: 3, as: "leisure" },
  [ServiceKind.HuntingStand]: { use: 0, as: "leisure" },
  [ServiceKind.Butcher]: { use: 4, as: "shop" },
  [ServiceKind.Dike]: { use: 0, as: "civic" },
  [ServiceKind.LightningRod]: { use: 0, as: "civic" },
  [ServiceKind.SnowCannon]: { use: 6, as: "leisure" },
  [ServiceKind.OwnBungalow]: { use: 3, as: "home" },
  [ServiceKind.OwnBeach]: { use: 3, as: "home" },
  [ServiceKind.OwnChalet]: { use: 3, as: "home" },
  [ServiceKind.OwnTown]: { use: 3, as: "home" },
  [ServiceKind.OwnVilla]: { use: 5, as: "home" },
};

/** What this cell draws when it runs, and which group it belongs to. */
export function cellLoad(city: CityState, index: number): { use: number; as: PowerClass } | null {
  const service = SERVICE_USE[city.services[index]!];
  if (service) return service;
  const use = powerUse(city.zones[index]!, city.levels[index]!);
  if (use <= 0) return null;
  const zone = city.zones[index];
  return { use, as: zone === Zone.Residential ? "home" : zone === Zone.Commercial ? "shop" : "industry" };
}

/** Share of the full load at 0, 3, 6 … 21 o'clock. */
const RHYTHM: Record<PowerClass, readonly number[]> = {
  home: [0.6, 0.4, 0.7, 0.85, 0.8, 0.85, 1.35, 1.4],
  shop: [0.3, 0.25, 0.5, 1, 1.05, 1.05, 1.1, 0.6],
  industry: [0.6, 0.6, 0.8, 1, 1, 1, 0.85, 0.65],
  leisure: [0.35, 0.2, 0.3, 0.8, 1, 1, 1.2, 1],
  civic: [0.75, 0.7, 0.8, 1, 1, 1, 0.95, 0.85],
};

export function rhythm(as: PowerClass, hour: number): number {
  const at = (((hour % 24) + 24) % 24) / 3;
  const row = RHYTHM[as];
  const k = Math.floor(at);
  return row[k]! + (row[(k + 1) % 8]! - row[k]!) * (at - k);
}

export function loadAt(loads: PowerLoads, hour: number): number {
  let sum = 0;
  for (const as of POWER_CLASSES) sum += loads[as] * rhythm(as, hour);
  return Math.round(sum);
}

/** The most the city needs at any time of the day. */
export function peakLoad(loads: PowerLoads): number {
  let most = 0;
  for (let hour = 0; hour < 24; hour += 1) most = Math.max(most, loadAt(loads, hour));
  return most;
}

// ------------------------------------------------------------------ Wind, Sonne, Wellen, Kohle

/** How strong the wind blows over the whole island, 0.35 … 1.15. */
export function windAt(tick: number): number {
  const day = tick / DAY_TICKS;
  const swing = Math.sin(day * 5.1) * 0.5 + Math.sin(day * 2.3 + 1.7) * 0.32 + Math.sin(day * 11.7 + 0.4) * 0.18;
  const weather = climateAt(tick).weather;
  return Math.max(0.35, Math.min(1.15, 0.72 + swing * 0.3 + (weather === "rain" ? 0.22 : weather === "cloud" ? 0.08 : 0)));
}

/** Where the wind blows to, as an angle on the map (x, z). Turns slowly; everybody works out the same. */
export function windDirAt(tick: number): number {
  const day = tick / DAY_TICKS;
  return 0.7 + Math.sin(day * 1.7) * 0.9 + Math.sin(day * 0.6 + 2) * 0.8;
}

/** How exposed a place is, 0.4 in a hollow between houses … 1.35 on a ridge or by the sea. */
export function windShare(city: CityState, index: number): number {
  const { x, y } = cellCoords(city, index);
  const here = cellHeight(city, x, y);
  let around = 0;
  let count = 0;
  let sea = 0;
  let houses = 0;
  for (let dy = -3; dy <= 3; dy += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      if (!inBounds(city, x + dx, y + dy)) { sea += 1; continue; }
      const next = cellIndex(city, x + dx, y + dy);
      if (city.terrain[next] === 1) sea += 1;
      if (city.levels[next]! > 2) houses += 1;
      if ((dx * dy) % 3 !== 0 || (dx + dy) % 3 !== 0) continue;
      around += cellHeight(city, x + dx, y + dy);
      count += 1;
    }
  }
  const above = here - around / Math.max(1, count);
  const share = 0.62 + Math.min(0.42, Math.max(0, here) / 95) + Math.max(-0.2, Math.min(0.26, above / 20)) + Math.min(0.26, (sea / 49) * 0.55) - Math.min(0.24, houses * 0.018);
  return Math.max(0.4, Math.min(1.35, share));
}

/** Sun on the panels: noon counts most, clouds take a good part. */
export function sunAt(tick: number): number {
  const { hour, weather } = climateAt(tick);
  const arc = Math.max(0, Math.sin(((hour - 6) / 13.5) * Math.PI));
  return arc ** 0.7 * (weather === "rain" ? 0.4 : weather === "cloud" ? 0.68 : 1);
}

/** Swell at the wave plant: a slow up and down, stronger on northern islands and with the wind. */
export function surgeAt(city: CityState, tick: number): number {
  const north = city.gen ? islandPlace(city.gen.seed).north : 0;
  return Math.max(0.45, Math.min(1.1, 0.72 + north * 0.12 + Math.sin((tick / DAY_TICKS) * 3.3 + 2) * 0.14 + (windAt(tick) - 0.72) * 0.35));
}

function workerIn(city: CityState, index: number): boolean {
  return city.posts.includes(index + 1);
}

/** A coal plant and a mine that digs coal and has somebody working in it. */
function coalComes(city: CityState, net: PowerNet): boolean {
  if (!net.plants.some((plant) => plant.kind === ServiceKind.CoalPlant)) return false;
  for (let index = 0; index < city.zones.length; index += 1) {
    if (city.zones[index] === Zone.Mine && mineMaterials(city, index).includes("coal") && workerIn(city, index)) return true;
  }
  return false;
}

/** Output of one plant now, as a share of its full output (its budget not included). */
function plantShare(city: CityState, plant: PowerPlant, tick: number, coal: boolean): number {
  if (plant.kind === ServiceKind.WindTurbine) return Math.min(1.2, windAt(tick) * plant.site);
  if (plant.kind === ServiceKind.SolarPark) return Math.min(1, sunAt(tick) * SEASON_INFO[seasonOf(city).id].sun);
  if (plant.kind === ServiceKind.WavePlant) return surgeAt(city, tick);
  if (plant.kind === ServiceKind.CoalPlant) return coal ? 1 : COAL_POOR;
  return 1;
}

// ------------------------------------------------------------------ Das Netz

export interface PowerPlant { cell: number; kind: number; site: number }

/** The parts of the net that only change when something is built. Filled by sim.ts. */
export interface PowerNet {
  plants: PowerPlant[];
  batteries: number[];
  loads: PowerLoads;
}

export const emptyLoads = (): PowerLoads => ({ leisure: 0, industry: 0, shop: 0, home: 0, civic: 0 });

const nets = new WeakMap<CityState, PowerNet>();
/** The balance of this very step: asked for by the bar, the bills and the windows. */
const books = new WeakMap<CityState, { key: string; book: PowerBook }>();

/** Called once all connections are worked out and before anybody is switched off. */
export function readPowerNet(city: CityState): PowerNet {
  const net: PowerNet = { plants: [], batteries: [], loads: emptyLoads() };
  for (let index = 0; index < city.services.length; index += 1) {
    const kind = city.services[index]!;
    if (PLANTS[kind]) net.plants.push({ cell: index, kind, site: kind === ServiceKind.WindTurbine ? windShare(city, index) : 1 });
    if ((city.utility[index]! & POWER_BIT) === 0) continue;
    if (kind === ServiceKind.Battery) net.batteries.push(index);
    const load = cellLoad(city, index);
    if (load) net.loads[load.as] += load.use;
  }
  nets.set(city, net);
  books.delete(city);
  return net;
}

export function powerNet(city: CityState): PowerNet {
  if (staleNets.delete(city)) return readPowerNet(city);
  return nets.get(city) ?? readPowerNet(city);
}

/** Quarters of 6×6 cells, in the order in which they are switched off: whole blocks go dark, not single windows. */
export function shedCells(city: CityState, amount: number, order: number): number[] {
  if (amount <= 0) return [];
  const classes: readonly PowerClass[] = (POWER_ORDERS[order] ?? POWER_ORDERS[0]).classes;
  const blocks = new Map<number, { cells: number[]; use: number }>();
  for (let index = 0; index < city.services.length; index += 1) {
    if ((city.utility[index]! & POWER_BIT) === 0) continue;
    const load = cellLoad(city, index);
    const rank = load ? classes.indexOf(load.as) : -1;
    if (!load || rank < 0) continue;
    const { x, y } = cellCoords(city, index);
    const quarter = Math.floor(y / 6) * 64 + Math.floor(x / 6);
    // Shuffled so that not always the same corner of the map starts
    const key = rank * 1e7 + ((Math.imul(quarter + 7, 2654435761) >>> 0) % 4096) * 2048 + (quarter % 2048);
    const block = blocks.get(key) ?? { cells: [], use: 0 };
    block.cells.push(index);
    block.use += load.use;
    blocks.set(key, block);
  }
  const out: number[] = [];
  let cut = 0;
  for (const key of [...blocks.keys()].sort((a, b) => a - b)) {
    if (cut >= amount) break;
    const block = blocks.get(key)!;
    out.push(...block.cells);
    cut += block.use;
  }
  return out;
}

export type PowerMood = "none" | "good" | "low" | "flicker" | "dark";

export interface PowerBook {
  plants: { cell: number; kind: number; out: number; max: number }[];
  /** Everything that delivers now: plants, roofs, mainland, emergency generators. */
  supply: number;
  roofs: number;
  gift: number;
  boost: number;
  need: number;
  peak: number;
  battery: { count: number; charge: number; max: number; flow: number };
  /** Left over and sold, and what it brings per settlement. */
  surplus: number;
  sale: number;
  shed: number;
  mood: PowerMood;
}

export interface PowerBreakdownRow { label: string; value: number; count?: number; max?: number; note?: string; }
export interface PowerBreakdown {
  supply: number;
  need: number;
  balance: number;
  sources: PowerBreakdownRow[];
  consumers: PowerBreakdownRow[];
  battery: { count: number; charge: number; max: number; flow: number };
}

/** On-demand breakdown of power sources and consumer groups for the HUD panel. */
export function powerBreakdown(city: CityState): PowerBreakdown {
  const book = powerBook(city);
  const net = powerNet(city);
  const byKind = new Map<number, { label: string; count: number; value: number; max: number }>();
  for (const p of book.plants) {
    const info = PLANTS[p.kind];
    if (!info) continue;
    const cur = byKind.get(p.kind) ?? { label: info.label, count: 0, value: 0, max: 0 };
    cur.count += 1;
    cur.value += p.out;
    cur.max += p.max;
    byKind.set(p.kind, cur);
  }
  const sources: PowerBreakdownRow[] = [...byKind.values()].sort((a, b) => b.value - a.value);
  if (book.roofs > 0) sources.push({ label: "Solardächer", value: book.roofs });
  if (book.gift > 0) sources.push({ label: "Festland", value: book.gift });
  if (book.boost > 0) sources.push({ label: "Notstrom", value: book.boost });
  const hour = climateAt(city.tick).hour;
  const seasonFactor = SEASON_INFO[seasonOf(city).id].need;
  const consumers: PowerBreakdownRow[] = [];
  for (const as of POWER_CLASSES) {
    const raw = net.loads[as];
    if (raw <= 0) continue;
    const val = Math.round(raw * rhythm(as, hour) * seasonFactor);
    if (val > 0) consumers.push({ label: POWER_CLASS_LABEL[as], value: val });
  }
  consumers.sort((a, b) => b.value - a.value);
  return { supply: book.supply, need: book.need, balance: book.supply - book.need, sources, consumers, battery: book.battery };
}

export function powerBook(city: CityState): PowerBook {
  const net = powerNet(city);
  const key = `${city.tick}:${city.revision}`;
  const known = books.get(city);
  if (known?.key === key) return known.book;
  const book = balance(city, net);
  books.set(city, { key, book });
  return book;
}

function balance(city: CityState, net: PowerNet): PowerBook {
  const coal = coalComes(city, net);
  const state = city.progress?.power;
  const plants = net.plants.map((plant) => {
    const max = PLANTS[plant.kind]!.max * (cellBudget(city, plant.cell) / 100);
    return { cell: plant.cell, kind: plant.kind, max: Math.round(max), out: Math.round(max * plantShare(city, plant, city.tick, coal)) };
  });
  const own = plants.reduce((sum, plant) => sum + plant.out, 0);
  const roofs = solarPowerCapacity(city);
  const gift = own + roofs > 0 ? state?.gift ?? 0 : 0;
  const boost = state?.boost && state.boost.until > city.tick ? state.boost.amount : 0;
  const supply = own + roofs + gift + boost;
  const need = Math.round(loadAt(net.loads, climateAt(city.tick).hour) * SEASON_INFO[seasonOf(city).id].need);
  const count = net.batteries.length;
  const max = count * BATTERY_MAX;
  const charge = Math.min(max, state?.charge ?? 0);
  const spare = supply - need;
  const flow = spare >= 0 ? Math.min(spare, count * BATTERY_FLOW, max - charge) : -Math.min(-spare, count * BATTERY_FLOW, charge);
  // Only what the own plants make can be sold, not what comes from the mainland
  const surplus = Math.max(0, Math.min(own + roofs, spare - Math.max(0, flow) - gift - boost));
  const sale = state?.sell === false || !state ? 0 : Math.min(SALE_CAP, Math.round(Math.min(surplus, 250) * 0.12 + Math.max(0, surplus - 250) * 0.04));
  const shed = state?.shed ?? 0;
  const short = need - supply - Math.max(0, -flow);
  const mood: PowerMood = supply <= 0 ? "none" : shed > 0 ? "dark" : short > 0 ? "flicker" : need > supply * 0.92 ? "low" : "good";
  return { plants, supply, roofs, gift, boost, need, peak: peakLoad(net.loads), battery: { count, charge: Math.round(charge), max, flow: Math.round(flow) }, surplus: Math.round(surplus), sale, shed, mood };
}

/** What can be counted on in the evening without wind and sun. */
function firmSupply(city: CityState, net: PowerNet): number {
  let sum = solarPowerCapacity(city);
  for (const plant of net.plants) {
    const share = plant.kind === ServiceKind.Power || plant.kind === ServiceKind.HydroPlant ? 1 : plant.kind === ServiceKind.CoalPlant ? (coalComes(city, net) ? 1 : COAL_POOR) : plant.kind === ServiceKind.SolarPark ? 0 : 0.4;
    sum += PLANTS[plant.kind]!.max * share * (cellBudget(city, plant.cell) / 100);
  }
  return sum;
}

/** One step of the net. Returns true when somebody was switched off or on again. */
export function stepPower(city: CityState): boolean {
  if (!city.progress || city.progress.off) return false;
  const net = powerNet(city);
  let state = city.progress.power;
  if (!state) {
    const missing = net.plants.length > 0 ? peakLoad(net.loads) * 1.2 - firmSupply(city, net) : 0;
    state = city.progress.power = { v: 1, gift: Math.max(0, Math.ceil(missing / 10) * 10), charge: 0, shed: 0, tight: 0, order: 0, sell: true, boost: null, sold: 0 };
  }
  if (state.boost && state.boost.until <= city.tick) state.boost = null;
  const book = powerBook(city);
  state.charge = Math.max(0, Math.min(book.battery.max, book.battery.charge + book.battery.flow));
  const short = book.supply <= 0 ? 0 : book.need - book.supply - Math.max(0, -book.battery.flow);
  const before = state.shed;
  if (short > 0) {
    state.tight = Math.min(FLICKER_STEPS * 4, state.tight + 1);
    // Load is counted without the time of day: turn the gap into that measure, in steps so that not every second another house changes
    const base = POWER_CLASSES.reduce((sum, as) => sum + net.loads[as], 0);
    const gap = Math.ceil((short * (base / Math.max(1, book.need))) / 20) * 20;
    if (state.tight >= FLICKER_STEPS && (gap > before || gap < before - 60)) state.shed = gap;
  } else {
    state.tight = Math.max(0, state.tight - 2);
    if (state.tight === 0 || book.supply > book.need * 1.06) state.shed = 0;
  }
  books.delete(city);
  return state.shed !== before;
}

/** Emergency generators help this much, by how well the cables were plugged. */
export function boostAmount(city: CityState, stars: number): number {
  return Math.max(60, Math.round((peakLoad(powerNet(city).loads) * (0.12 + stars * 0.08)) / 10) * 10);
}

export function applyPower(city: CityState, command: PowerCommand): string | null {
  const state = ensureProgress(city).power;
  if (!state) return "power_none";
  if (command.action === "sell") state.sell = command.on;
  else if (command.action === "order") {
    if (!POWER_ORDERS[command.order]) return "rejected";
    state.order = command.order;
  } else {
    if (powerBook(city).mood !== "dark" && powerBook(city).mood !== "flicker" && !state.boost) return "power_fine";
    // Two friends can both plug in: together at most twice the best result
    const running = state.boost && state.boost.until > city.tick ? state.boost.amount : 0;
    state.boost = { amount: Math.min(boostAmount(city, 3) * 2, running + boostAmount(city, command.stars)), until: city.tick + BOOST_STEPS };
  }
  books.delete(city);
  return null;
}

/** Soot around a coal plant: homes next to it are less happy. */
export function coalDirt(city: CityState, home: number): number {
  const { plants } = powerNet(city);
  if (plants.length === 0) return 0;
  const at = cellCoords(city, home);
  let worst = 0;
  for (const plant of plants) {
    if (plant.kind !== ServiceKind.CoalPlant) continue;
    const spot = cellCoords(city, plant.cell);
    const away = Math.max(Math.abs(spot.x - at.x), Math.abs(spot.y - at.y));
    if (away <= COAL_DIRT_RADIUS) worst = Math.max(worst, 0.2 * (1 - (away - 1) / (COAL_DIRT_RADIUS + 1)));
  }
  return worst;
}

/** Lake, river or river mouth: closed in by land, or narrow with land on both sides. */
export function calmWater(city: CityState, index: number): boolean {
  if (city.terrain[index] !== 1) return false;
  if (oceanMask(city)[index] !== 1) return true;
  const { x, y } = cellCoords(city, index);
  const land = (dx: number, dy: number): boolean => {
    for (let k = 1; k <= 4; k += 1) {
      if (!inBounds(city, x + dx * k, y + dy * k)) return false;
      if (city.terrain[cellIndex(city, x + dx * k, y + dy * k)] !== 1) return true;
    }
    return false;
  };
  return (land(1, 0) && land(-1, 0)) || (land(0, 1) && land(0, -1));
}

/** Wave plants float off the coast, hydro plants stand in a river or lake; both next to the shore. */
export function plantProblem(city: CityState, index: number, kind: number): string | null {
  const water = city.terrain[index] === 1;
  if (kind === ServiceKind.WavePlant || kind === ServiceKind.HydroPlant) {
    const sea = water && !calmWater(city, index);
    if (!water || (kind === ServiceKind.WavePlant) !== sea) return kind === ServiceKind.WavePlant ? "Das Wellenkraftwerk schwimmt im Meer, nah an der Küste." : "Die Wasserkraft gehört in einen Fluss oder See, direkt ans Ufer.";
    const { x, y } = cellCoords(city, index);
    const reach = kind === ServiceKind.WavePlant ? 3 : 1;
    for (let dy = -reach; dy <= reach; dy += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        if (inBounds(city, x + dx, y + dy) && city.terrain[cellIndex(city, x + dx, y + dy)] !== 1) return null;
      }
    }
    return kind === ServiceKind.WavePlant ? "Zu weit draußen: höchstens 3 Felder von der Küste." : "Direkt ans Ufer setzen.";
  }
  if (water) return "Auf Wasser kann man nicht bauen.";
  if (kind === ServiceKind.SolarPark && isBeach(city, index)) return "Am Strand steht der Solarpark im Weg.";
  return null;
}
