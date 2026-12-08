import { cloneProgress, type CityProgress } from "./progressState.ts";
import type { ZooOp } from "./zoo.ts";

export const POWER_BIT = 1;
export const WATER_BIT = 2;

export const Zone = {
  None: 0,
  Residential: 1,
  Commercial: 2,
  Industrial: 3,
  Farm: 4,
  /** Bergwerk: Erz abbauen, Stahl schmelzen für Schienen u. a. */
  Mine: 5,
} as const;

export type ZoneId = (typeof Zone)[keyof typeof Zone];

export const ServiceKind = {
  None: 0,
  Power: 1,
  Water: 2,
  School: 3,
  Clinic: 4,
  Police: 5,
  Fire: 6,
  Park: 7,
  University: 8,
  Airport: 9,
  Lamp: 10,
  Harbor: 11,
  /** Landmarks (Wahrzeichen) – one each per city, unlocked by rank. */
  Wheel: 12,
  CityHall: 13,
  Tower: 14,
  /** Zoo habitats of 0.47 (now built inside the Tierpark; old saves migrate). */
  ZooSavanna: 15,
  ZooForest: 16,
  ZooWater: 17,
  ZooPolar: 18,
  ZooMeadow: 19,
  /** Tierpark: the gate building; habitats, paths and stands live in its own park level. */
  Tierpark: 20,
  /** The eight other cells of the 3×3 Erlebnispark lot (the Tierpark cell itself is the centre). */
  TierparkPart: 21,
  /** Civic workplace: residents train here for park jobs (Hausmeister, Künstler, Maskottchen, Ranger). */
  Tourism: 22,
} as const;

export type ServiceId = (typeof ServiceKind)[keyof typeof ServiceKind];

export interface Demand {
  residential: number;
  commercial: number;
  industrial: number;
}

export interface CityStats {
  population: number;
  jobs: number;
  powerCapacity: number;
  powerUsed: number;
  waterCapacity: number;
  waterUsed: number;
  traffic: number;
  funds: number;
  foodCapacity: number;
  foodUsed: number;
  foodStock: number;
  oreStock: number;
  steelStock: number;
  oreCapacity: number;
}

export type BiomeId = "temperate" | "arid" | "alpine" | "tropical" | "archipelago";

export interface MapGen {
  seed: number;
  biome: BiomeId;
  water: number;
  lakes: number;
  forest: number;
  rivers: number;
}

export interface CityState {
  width: number;
  height: number;
  tick: number;
  revision: number;
  rng: number;
  funds: number;
  /** Map creation settings (seed/biome); optional on older saves. */
  gen?: MapGen;
  /** Low nibble: N=1 E=2 S=4 W=8. Bit 4 marks a road cell. */
  roads: Uint8Array;
  zones: Uint8Array;
  levels: Uint8Array;
  /** Bit 0 power, bit 1 water. On lines or pipes this means the network reaches the cell. */
  utility: Uint8Array;
  services: Uint8Array;
  /** Power cables. Same bitmask as roads. */
  lines: Uint8Array;
  /** Water pipes. Same bitmask as roads. */
  pipes: Uint8Array;
  /** Maintenance budget, 50–150. 0 means the default of 100. */
  budget: Uint8Array;
  /** Bits 0–1 education, bit 2 paid scholarship. */
  skills: Uint8Array;
  /** 1 = lake or river. Building clears trees, not this water. */
  terrain: Uint8Array;
  /** Per home, POST_SLOTS adults. 0 = unemployed, otherwise workplace index + 1. */
  posts: Uint16Array;
  demand: Demand;
  /** Bits of city contracts already paid. */
  goals: number;
  /** Stadtweiter Nahrungsspeicher aus Bauernhöfen und Import. */
  food: number;
  /** Stadtweites Erz aus Bergwerken. Missing on old saves. */
  ore?: number;
  /** Stadtweiter Stahl (geschmolzenes Erz) für Schienen u. a. Missing on old saves. */
  steel?: number;
  /** 0–100, export market saturation. Missing on old saves. */
  tradeHeat?: number;
  /** Delayed harbor/airport cargo. Missing on old saves. */
  shipments?: { cell: number; due: number; money: number; food: number }[];
  /** Ranks, achievements, events, daily challenge. Missing on old saves. */
  progress?: CityProgress;
}

export type Command =
  | { type: "road"; cells: number[] }
  | { type: "bridge"; cells: number[] }
  | { type: "fill"; cells: number[] }
  | { type: "build"; cells: number[]; kind: string }
  | { type: "zone"; cells: number[]; zone: ZoneId }
  | { type: "bulldoze"; cells: number[] }
  | { type: "line"; cells: number[] }
  | { type: "pipe"; cells: number[] }
  | { type: "strip"; cells: number[]; layer: "line" | "pipe" }
  | { type: "service"; index: number; kind: ServiceId }
  | { type: "budget"; index: number; value: number }
  | { type: "gift"; index: number }
  | { type: "hire"; workplace: number; home: number; slot: number }
  | { type: "trade"; index: number; deal: string }
  | { type: "farm"; index: number; action: "livestock" | "wheat" | "irrigation" | "silo" }
  | { type: "mine"; index: number; action: "shaft" | "furnace" | "foundry" | "smelt" }
  | { type: "choose"; event: string; option: number }
  | { type: "order"; slot: number; id: number; action: "deliver" | "skip" }
  | { type: "zoo"; zoo: ZooOp }
  | { type: "tourism"; action: "track"; home: number; slot: number; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "tourism"; action: "post"; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "tourism"; action: "postcancel"; role: "janitor" | "artist" | "mascot" | "ranger" };

export interface ApplyResult {
  ok: boolean;
  reason?: string;
  spent: number;
  applied: number[];
  rejected: number[];
  bonus?: number;
}

export interface SimMeta {
  tick: number;
  revision: number;
  rng: number;
  funds: number;
  demand: Demand;
  stats: CityStats;
  ledger: { income: number; upkeep: number };
  goals: number;
  food: number;
  ore?: number;
  steel?: number;
  /** Present on newer rooms so Koop clients keep biome/forest/seed. */
  gen?: MapGen;
  tradeHeat?: number;
  shipments?: { cell: number; due: number; money: number; food: number }[];
  progress?: CityProgress;
}

export interface PublicPlayer {
  id: string;
  name: string;
  slot: number;
  lookX: number;
  lookZ: number;
  /** Short German label of what the player is doing right now (ride menu, tool, …). */
  doing: string;
  /** Machine key for highlights: `flat:3`, `coaster:1`, `stand:12`, `gate`, `park`, `city`. */
  focus: string;
  /** Coaster id while Mitfahren (−1 = not riding). */
  rideId: number;
  /** Seat index on that coaster (0 = front left, …); −1 when not riding. */
  rideSeat: number;
}

export const POST_SLOTS = 8;
export const CELL_STRIDE = 10;
const LEGACY_STRIDE = 5;

export function packCells(state: CityState): Uint8Array {
  const count = state.width * state.height;
  const cells = count * CELL_STRIDE;
  const out = new Uint8Array(cells + state.posts.length * 2);
  for (let index = 0; index < count; index += 1) {
    const offset = index * CELL_STRIDE;
    out[offset] = state.roads[index];
    out[offset + 1] = state.zones[index];
    out[offset + 2] = state.levels[index];
    out[offset + 3] = state.utility[index];
    out[offset + 4] = state.services[index];
    out[offset + 5] = state.lines[index];
    out[offset + 6] = state.pipes[index];
    out[offset + 7] = state.budget[index];
    out[offset + 8] = state.skills[index];
    out[offset + 9] = state.terrain[index];
  }
  const view = new DataView(out.buffer);
  for (let index = 0; index < state.posts.length; index += 1) view.setUint16(cells + index * 2, state.posts[index], true);
  return out;
}

export function unpackCells(state: CityState, packed: Uint8Array): void {
  const count = state.width * state.height;
  const stride = packed.length === count * LEGACY_STRIDE ? LEGACY_STRIDE : packed.length === count * 8 ? 8 : packed.length === count * 9 ? 9 : CELL_STRIDE;
  if (packed.length < count * stride) return;
  for (let index = 0; index < count; index += 1) {
    const offset = index * stride;
    state.roads[index] = packed[offset];
    state.zones[index] = packed[offset + 1];
    state.levels[index] = packed[offset + 2];
    state.utility[index] = packed[offset + 3];
    state.services[index] = packed[offset + 4];
    state.lines[index] = stride < 8 ? 0 : packed[offset + 5];
    state.pipes[index] = stride < 8 ? 0 : packed[offset + 6];
    state.budget[index] = stride < 8 ? 100 : packed[offset + 7];
    state.skills[index] = stride < 9 ? 0 : packed[offset + 8];
    state.terrain[index] = stride < 10 ? 0 : packed[offset + 9];
  }
  const tail = packed.length - count * stride;
  state.posts.fill(0);
  if (tail !== count * POST_SLOTS * 2) return;
  const view = new DataView(packed.buffer, packed.byteOffset + count * stride, tail);
  for (let index = 0; index < state.posts.length; index += 1) state.posts[index] = view.getUint16(index * 2, true);
}

export function writeCity(state: CityState, packed: Uint8Array, meta: SimMeta): void {
  unpackCells(state, packed);
  state.tick = meta.tick;
  state.revision = meta.revision;
  state.rng = meta.rng;
  state.funds = meta.funds;
  state.demand.residential = meta.demand.residential;
  state.demand.commercial = meta.demand.commercial;
  state.demand.industrial = meta.demand.industrial;
  if (typeof meta.goals === "number") state.goals = meta.goals >>> 0;
  state.food = typeof meta.food === "number" && Number.isFinite(meta.food)
    ? Math.max(0, Math.min(120, Math.floor(meta.food)))
    : 0;
  state.ore = typeof meta.ore === "number" && Number.isFinite(meta.ore)
    ? Math.max(0, Math.min(200, Math.floor(meta.ore)))
    : 0;
  state.steel = typeof meta.steel === "number" && Number.isFinite(meta.steel)
    ? Math.max(0, Math.min(160, Math.floor(meta.steel)))
    : 0;
  state.tradeHeat = typeof meta.tradeHeat === "number" && Number.isFinite(meta.tradeHeat)
    ? Math.max(0, Math.min(100, Math.floor(meta.tradeHeat)))
    : 0;
  state.shipments = Array.isArray(meta.shipments)
    ? meta.shipments
      .filter((entry) => entry && Number.isInteger(entry.cell) && Number.isInteger(entry.due))
      .map((entry) => ({
        cell: entry.cell >>> 0,
        due: entry.due | 0,
        money: Math.max(0, Math.floor(Number(entry.money) || 0)),
        food: Math.floor(Number(entry.food) || 0),
      }))
    : [];
  state.progress = cloneProgress(meta.progress);
  if (meta.gen && typeof meta.gen === "object") {
    const seed = Number((meta.gen as MapGen).seed);
    const biome = (meta.gen as MapGen).biome;
    if (Number.isFinite(seed) && typeof biome === "string") {
      state.gen = {
        seed: seed >>> 0,
        biome: biome as MapGen["biome"],
        water: Number((meta.gen as MapGen).water) || 0,
        lakes: Number((meta.gen as MapGen).lakes) || 0,
        forest: Number((meta.gen as MapGen).forest) || 0,
        rivers: Number((meta.gen as MapGen).rivers) || 0,
      };
      return;
    }
  }
  state.gen = undefined;
}

export function asUint8Array(data: unknown): Uint8Array | null {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}
import { cloneProgress, type CityProgress } from "./progressState.ts";
import type { ZooOp } from "./zoo.ts";

export const POWER_BIT = 1;
export const WATER_BIT = 2;

export const Zone = {
  None: 0,
  Residential: 1,
  Commercial: 2,
  Industrial: 3,
  Farm: 4,
} as const;

export type ZoneId = (typeof Zone)[keyof typeof Zone];

export const ServiceKind = {
  None: 0,
  Power: 1,
  Water: 2,
  School: 3,
  Clinic: 4,
  Police: 5,
  Fire: 6,
  Park: 7,
  University: 8,
  Airport: 9,
  Lamp: 10,
  Harbor: 11,
  /** Landmarks (Wahrzeichen) – one each per city, unlocked by rank. */
  Wheel: 12,
  CityHall: 13,
  Tower: 14,
  /** Zoo habitats of 0.47 (now built inside the Tierpark; old saves migrate). */
  ZooSavanna: 15,
  ZooForest: 16,
  ZooWater: 17,
  ZooPolar: 18,
  ZooMeadow: 19,
  /** Tierpark: the gate building; habitats, paths and stands live in its own park level. */
  Tierpark: 20,
  /** The eight other cells of the 3×3 Erlebnispark lot (the Tierpark cell itself is the centre). */
  TierparkPart: 21,
  /** Civic workplace: residents train here for park jobs (Hausmeister, Künstler, Maskottchen, Ranger). */
  Tourism: 22,
} as const;

export type ServiceId = (typeof ServiceKind)[keyof typeof ServiceKind];

export interface Demand {
  residential: number;
  commercial: number;
  industrial: number;
}

export interface CityStats {
  population: number;
  jobs: number;
  powerCapacity: number;
  powerUsed: number;
  waterCapacity: number;
  waterUsed: number;
  traffic: number;
  funds: number;
  foodCapacity: number;
  foodUsed: number;
  foodStock: number;
}

export type BiomeId = "temperate" | "arid" | "alpine" | "tropical" | "archipelago";

export interface MapGen {
  seed: number;
  biome: BiomeId;
  water: number;
  lakes: number;
  forest: number;
  rivers: number;
}

export interface CityState {
  width: number;
  height: number;
  tick: number;
  revision: number;
  rng: number;
  funds: number;
  /** Map creation settings (seed/biome); optional on older saves. */
  gen?: MapGen;
  /** Low nibble: N=1 E=2 S=4 W=8. Bit 4 marks a road cell. */
  roads: Uint8Array;
  zones: Uint8Array;
  levels: Uint8Array;
  /** Bit 0 power, bit 1 water. On lines or pipes this means the network reaches the cell. */
  utility: Uint8Array;
  services: Uint8Array;
  /** Power cables. Same bitmask as roads. */
  lines: Uint8Array;
  /** Water pipes. Same bitmask as roads. */
  pipes: Uint8Array;
  /** Maintenance budget, 50–150. 0 means the default of 100. */
  budget: Uint8Array;
  /** Bits 0–1 education, bit 2 paid scholarship. */
  skills: Uint8Array;
  /** 1 = lake or river. Building clears trees, not this water. */
  terrain: Uint8Array;
  /**
   * Terrain sculpt: bit 0 = flattened pad, bits 1–3 = raise steps (0–7).
   * Missing/zero on old saves = natural hills.
   */
  sculpt: Uint8Array;
  /** Per home, POST_SLOTS adults. 0 = unemployed, otherwise workplace index + 1. */
  posts: Uint16Array;
  demand: Demand;
  /** Bits of city contracts already paid. */
  goals: number;
  /** Stadtweiter Nahrungsspeicher aus Bauernhöfen und Import. */
  food: number;
  /** 0–100, export market saturation. Missing on old saves. */
  tradeHeat?: number;
  /** Delayed harbor/airport cargo. Missing on old saves. */
  shipments?: { cell: number; due: number; money: number; food: number }[];
  /** Ranks, achievements, events, daily challenge. Missing on old saves. */
  progress?: CityProgress;
}

export type Command =
  | { type: "road"; cells: number[] }
  | { type: "bridge"; cells: number[] }
  | { type: "fill"; cells: number[] }
  | { type: "sculpt"; cells: number[]; mode: "flat" | "raise" }
  | { type: "build"; cells: number[]; kind: string }
  | { type: "zone"; cells: number[]; zone: ZoneId }
  | { type: "bulldoze"; cells: number[] }
  | { type: "line"; cells: number[] }
  | { type: "pipe"; cells: number[] }
  | { type: "strip"; cells: number[]; layer: "line" | "pipe" }
  | { type: "service"; index: number; kind: ServiceId }
  | { type: "budget"; index: number; value: number }
  | { type: "gift"; index: number }
  | { type: "hire"; workplace: number; home: number; slot: number }
  | { type: "trade"; index: number; deal: string }
  | { type: "farm"; index: number; action: "livestock" | "wheat" | "irrigation" | "silo" }
  | { type: "choose"; event: string; option: number }
  | { type: "order"; slot: number; id: number; action: "deliver" | "skip" }
  | { type: "zoo"; zoo: ZooOp }
  | { type: "tourism"; action: "track"; home: number; slot: number; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "tourism"; action: "post"; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "tourism"; action: "postcancel"; role: "janitor" | "artist" | "mascot" | "ranger" };

export interface ApplyResult {
  ok: boolean;
  reason?: string;
  spent: number;
  applied: number[];
  rejected: number[];
  bonus?: number;
}

export interface SimMeta {
  tick: number;
  revision: number;
  rng: number;
  funds: number;
  demand: Demand;
  stats: CityStats;
  ledger: { income: number; upkeep: number };
  goals: number;
  food: number;
  /** Present on newer rooms so Koop clients keep biome/forest/seed. */
  gen?: MapGen;
  tradeHeat?: number;
  shipments?: { cell: number; due: number; money: number; food: number }[];
  progress?: CityProgress;
}

export interface PublicPlayer {
  id: string;
  name: string;
  slot: number;
  lookX: number;
  lookZ: number;
}

export const POST_SLOTS = 8;
export const CELL_STRIDE = 11;
const LEGACY_STRIDE = 5;

function detectCellStride(count: number, length: number): number {
  const postTail = count * POST_SLOTS * 2;
  for (const stride of [CELL_STRIDE, 10, 9, 8, LEGACY_STRIDE]) {
    if (length === count * stride || length === count * stride + postTail) return stride;
  }
  return CELL_STRIDE;
}

export function packCells(state: CityState): Uint8Array {
  const count = state.width * state.height;
  const cells = count * CELL_STRIDE;
  const out = new Uint8Array(cells + state.posts.length * 2);
  for (let index = 0; index < count; index += 1) {
    const offset = index * CELL_STRIDE;
    out[offset] = state.roads[index];
    out[offset + 1] = state.zones[index];
    out[offset + 2] = state.levels[index];
    out[offset + 3] = state.utility[index];
    out[offset + 4] = state.services[index];
    out[offset + 5] = state.lines[index];
    out[offset + 6] = state.pipes[index];
    out[offset + 7] = state.budget[index];
    out[offset + 8] = state.skills[index];
    out[offset + 9] = state.terrain[index];
    out[offset + 10] = state.sculpt[index] ?? 0;
  }
  const view = new DataView(out.buffer);
  for (let index = 0; index < state.posts.length; index += 1) view.setUint16(cells + index * 2, state.posts[index], true);
  return out;
}

export function unpackCells(state: CityState, packed: Uint8Array): void {
  const count = state.width * state.height;
  const stride = detectCellStride(count, packed.length);
  if (packed.length < count * stride) return;
  if (state.sculpt.length !== count) state.sculpt = new Uint8Array(count);
  for (let index = 0; index < count; index += 1) {
    const offset = index * stride;
    state.roads[index] = packed[offset];
    state.zones[index] = packed[offset + 1];
    state.levels[index] = packed[offset + 2];
    state.utility[index] = packed[offset + 3];
    state.services[index] = packed[offset + 4];
    state.lines[index] = stride < 8 ? 0 : packed[offset + 5];
    state.pipes[index] = stride < 8 ? 0 : packed[offset + 6];
    state.budget[index] = stride < 8 ? 100 : packed[offset + 7];
    state.skills[index] = stride < 9 ? 0 : packed[offset + 8];
    state.terrain[index] = stride < 10 ? 0 : packed[offset + 9];
    state.sculpt[index] = stride < 11 ? 0 : packed[offset + 10];
  }
  const tail = packed.length - count * stride;
  state.posts.fill(0);
  if (tail !== count * POST_SLOTS * 2) return;
  const view = new DataView(packed.buffer, packed.byteOffset + count * stride, tail);
  for (let index = 0; index < state.posts.length; index += 1) state.posts[index] = view.getUint16(index * 2, true);
}

export function writeCity(state: CityState, packed: Uint8Array, meta: SimMeta): void {
  unpackCells(state, packed);
  state.tick = meta.tick;
  state.revision = meta.revision;
  state.rng = meta.rng;
  state.funds = meta.funds;
  state.demand.residential = meta.demand.residential;
  state.demand.commercial = meta.demand.commercial;
  state.demand.industrial = meta.demand.industrial;
  if (typeof meta.goals === "number") state.goals = meta.goals >>> 0;
  state.food = typeof meta.food === "number" && Number.isFinite(meta.food)
    ? Math.max(0, Math.min(120, Math.floor(meta.food)))
    : 0;
  state.tradeHeat = typeof meta.tradeHeat === "number" && Number.isFinite(meta.tradeHeat)
    ? Math.max(0, Math.min(100, Math.floor(meta.tradeHeat)))
    : 0;
  state.shipments = Array.isArray(meta.shipments)
    ? meta.shipments
      .filter((entry) => entry && Number.isInteger(entry.cell) && Number.isInteger(entry.due))
      .map((entry) => ({
        cell: entry.cell >>> 0,
        due: entry.due | 0,
        money: Math.max(0, Math.floor(Number(entry.money) || 0)),
        food: Math.floor(Number(entry.food) || 0),
      }))
    : [];
  state.progress = cloneProgress(meta.progress);
  if (meta.gen && typeof meta.gen === "object") {
    const seed = Number((meta.gen as MapGen).seed);
    const biome = (meta.gen as MapGen).biome;
    if (Number.isFinite(seed) && typeof biome === "string") {
      state.gen = {
        seed: seed >>> 0,
        biome: biome as MapGen["biome"],
        water: Number((meta.gen as MapGen).water) || 0,
        lakes: Number((meta.gen as MapGen).lakes) || 0,
        forest: Number((meta.gen as MapGen).forest) || 0,
        rivers: Number((meta.gen as MapGen).rivers) || 0,
      };
      return;
    }
  }
  state.gen = undefined;
}

export function asUint8Array(data: unknown): Uint8Array | null {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}
import { cloneProgress, type CityProgress } from "./progressState.ts";
import type { ZooOp } from "./zoo.ts";

export const POWER_BIT = 1;
export const WATER_BIT = 2;

export const Zone = {
  None: 0,
  Residential: 1,
  Commercial: 2,
  Industrial: 3,
  Farm: 4,
} as const;

export type ZoneId = (typeof Zone)[keyof typeof Zone];

export const ServiceKind = {
  None: 0,
  Power: 1,
  Water: 2,
  School: 3,
  Clinic: 4,
  Police: 5,
  Fire: 6,
  Park: 7,
  University: 8,
  Airport: 9,
  Lamp: 10,
  Harbor: 11,
  /** Landmarks (Wahrzeichen) – one each per city, unlocked by rank. */
  Wheel: 12,
  CityHall: 13,
  Tower: 14,
  /** Zoo habitats of 0.47 (now built inside the Tierpark; old saves migrate). */
  ZooSavanna: 15,
  ZooForest: 16,
  ZooWater: 17,
  ZooPolar: 18,
  ZooMeadow: 19,
  /** Tierpark: the gate building; habitats, paths and stands live in its own park level. */
  Tierpark: 20,
  /** The eight other cells of the 3×3 Erlebnispark lot (the Tierpark cell itself is the centre). */
  TierparkPart: 21,
  /** Civic workplace: residents train here for park jobs (Hausmeister, Künstler, Maskottchen, Ranger). */
  Tourism: 22,
} as const;

export type ServiceId = (typeof ServiceKind)[keyof typeof ServiceKind];

export interface Demand {
  residential: number;
  commercial: number;
  industrial: number;
}

export interface CityStats {
  population: number;
  jobs: number;
  powerCapacity: number;
  powerUsed: number;
  waterCapacity: number;
  waterUsed: number;
  traffic: number;
  funds: number;
  foodCapacity: number;
  foodUsed: number;
  foodStock: number;
}

export type BiomeId = "temperate" | "arid" | "alpine" | "tropical" | "archipelago";

export interface MapGen {
  seed: number;
  biome: BiomeId;
  water: number;
  lakes: number;
  forest: number;
  rivers: number;
}

export interface CityState {
  width: number;
  height: number;
  tick: number;
  revision: number;
  rng: number;
  funds: number;
  /** Map creation settings (seed/biome); optional on older saves. */
  gen?: MapGen;
  /** Low nibble: N=1 E=2 S=4 W=8. Bit 4 marks a road cell. */
  roads: Uint8Array;
  zones: Uint8Array;
  levels: Uint8Array;
  /** Bit 0 power, bit 1 water. On lines or pipes this means the network reaches the cell. */
  utility: Uint8Array;
  services: Uint8Array;
  /** Power cables. Same bitmask as roads. */
  lines: Uint8Array;
  /** Water pipes. Same bitmask as roads. */
  pipes: Uint8Array;
  /** Maintenance budget, 50–150. 0 means the default of 100. */
  budget: Uint8Array;
  /** Bits 0–1 education, bit 2 paid scholarship. */
  skills: Uint8Array;
  /** 1 = lake or river. Building clears trees, not this water. */
  terrain: Uint8Array;
  /** Per home, POST_SLOTS adults. 0 = unemployed, otherwise workplace index + 1. */
  posts: Uint16Array;
  demand: Demand;
  /** Bits of city contracts already paid. */
  goals: number;
  /** Free play without tutorial contracts (quest HUD off). Missing = guided. */
  relaxed?: boolean;
  /** Stadtweiter Nahrungsspeicher aus Bauernhöfen und Import. */
  food: number;
  /** 0–100, export market saturation. Missing on old saves. */
  tradeHeat?: number;
  /** Delayed harbor/airport cargo. Missing on old saves. */
  shipments?: { cell: number; due: number; money: number; food: number }[];
  /** Ranks, achievements, events, daily challenge. Missing on old saves. */
  progress?: CityProgress;
}

export type Command =
  | { type: "road"; cells: number[] }
  | { type: "bridge"; cells: number[] }
  | { type: "fill"; cells: number[] }
  | { type: "build"; cells: number[]; kind: string }
  | { type: "zone"; cells: number[]; zone: ZoneId }
  | { type: "bulldoze"; cells: number[] }
  | { type: "line"; cells: number[] }
  | { type: "pipe"; cells: number[] }
  | { type: "strip"; cells: number[]; layer: "line" | "pipe" }
  | { type: "service"; index: number; kind: ServiceId }
  | { type: "budget"; index: number; value: number }
  | { type: "gift"; index: number }
  | { type: "hire"; workplace: number; home: number; slot: number }
  | { type: "trade"; index: number; deal: string }
  | { type: "farm"; index: number; action: "livestock" | "wheat" | "irrigation" | "silo" }
  | { type: "choose"; event: string; option: number }
  | { type: "relaxed"; on: boolean }
  | { type: "order"; slot: number; id: number; action: "deliver" | "skip" }
  | { type: "zoo"; zoo: ZooOp }
  | { type: "tourism"; action: "track"; home: number; slot: number; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "tourism"; action: "post"; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "tourism"; action: "postcancel"; role: "janitor" | "artist" | "mascot" | "ranger" };

export interface ApplyResult {
  ok: boolean;
  reason?: string;
  spent: number;
  applied: number[];
  rejected: number[];
  bonus?: number;
}

export interface SimMeta {
  tick: number;
  revision: number;
  rng: number;
  funds: number;
  demand: Demand;
  stats: CityStats;
  ledger: { income: number; upkeep: number };
  goals: number;
  /** Free play without tutorial contracts. */
  relaxed?: boolean;
  food: number;
  /** Present on newer rooms so Koop clients keep biome/forest/seed. */
  gen?: MapGen;
  tradeHeat?: number;
  shipments?: { cell: number; due: number; money: number; food: number }[];
  progress?: CityProgress;
}

export interface PublicPlayer {
  id: string;
  name: string;
  slot: number;
  lookX: number;
  lookZ: number;
}

export const POST_SLOTS = 8;
export const CELL_STRIDE = 10;
const LEGACY_STRIDE = 5;

export function packCells(state: CityState): Uint8Array {
  const count = state.width * state.height;
  const cells = count * CELL_STRIDE;
  const out = new Uint8Array(cells + state.posts.length * 2);
  for (let index = 0; index < count; index += 1) {
    const offset = index * CELL_STRIDE;
    out[offset] = state.roads[index];
    out[offset + 1] = state.zones[index];
    out[offset + 2] = state.levels[index];
    out[offset + 3] = state.utility[index];
    out[offset + 4] = state.services[index];
    out[offset + 5] = state.lines[index];
    out[offset + 6] = state.pipes[index];
    out[offset + 7] = state.budget[index];
    out[offset + 8] = state.skills[index];
    out[offset + 9] = state.terrain[index];
  }
  const view = new DataView(out.buffer);
  for (let index = 0; index < state.posts.length; index += 1) view.setUint16(cells + index * 2, state.posts[index], true);
  return out;
}

export function unpackCells(state: CityState, packed: Uint8Array): void {
  const count = state.width * state.height;
  const stride = packed.length === count * LEGACY_STRIDE ? LEGACY_STRIDE : packed.length === count * 8 ? 8 : packed.length === count * 9 ? 9 : CELL_STRIDE;
  if (packed.length < count * stride) return;
  for (let index = 0; index < count; index += 1) {
    const offset = index * stride;
    state.roads[index] = packed[offset];
    state.zones[index] = packed[offset + 1];
    state.levels[index] = packed[offset + 2];
    state.utility[index] = packed[offset + 3];
    state.services[index] = packed[offset + 4];
    state.lines[index] = stride < 8 ? 0 : packed[offset + 5];
    state.pipes[index] = stride < 8 ? 0 : packed[offset + 6];
    state.budget[index] = stride < 8 ? 100 : packed[offset + 7];
    state.skills[index] = stride < 9 ? 0 : packed[offset + 8];
    state.terrain[index] = stride < 10 ? 0 : packed[offset + 9];
  }
  const tail = packed.length - count * stride;
  state.posts.fill(0);
  if (tail !== count * POST_SLOTS * 2) return;
  const view = new DataView(packed.buffer, packed.byteOffset + count * stride, tail);
  for (let index = 0; index < state.posts.length; index += 1) state.posts[index] = view.getUint16(index * 2, true);
}

export function writeCity(state: CityState, packed: Uint8Array, meta: SimMeta): void {
  unpackCells(state, packed);
  state.tick = meta.tick;
  state.revision = meta.revision;
  state.rng = meta.rng;
  state.funds = meta.funds;
  state.demand.residential = meta.demand.residential;
  state.demand.commercial = meta.demand.commercial;
  state.demand.industrial = meta.demand.industrial;
  if (typeof meta.goals === "number") state.goals = meta.goals >>> 0;
  state.relaxed = meta.relaxed === true ? true : undefined;
  state.food = typeof meta.food === "number" && Number.isFinite(meta.food)
    ? Math.max(0, Math.min(120, Math.floor(meta.food)))
    : 0;
  state.tradeHeat = typeof meta.tradeHeat === "number" && Number.isFinite(meta.tradeHeat)
    ? Math.max(0, Math.min(100, Math.floor(meta.tradeHeat)))
    : 0;
  state.shipments = Array.isArray(meta.shipments)
    ? meta.shipments
      .filter((entry) => entry && Number.isInteger(entry.cell) && Number.isInteger(entry.due))
      .map((entry) => ({
        cell: entry.cell >>> 0,
        due: entry.due | 0,
        money: Math.max(0, Math.floor(Number(entry.money) || 0)),
        food: Math.floor(Number(entry.food) || 0),
      }))
    : [];
  state.progress = cloneProgress(meta.progress);
  if (meta.gen && typeof meta.gen === "object") {
    const seed = Number((meta.gen as MapGen).seed);
    const biome = (meta.gen as MapGen).biome;
    if (Number.isFinite(seed) && typeof biome === "string") {
      state.gen = {
        seed: seed >>> 0,
        biome: biome as MapGen["biome"],
        water: Number((meta.gen as MapGen).water) || 0,
        lakes: Number((meta.gen as MapGen).lakes) || 0,
        forest: Number((meta.gen as MapGen).forest) || 0,
        rivers: Number((meta.gen as MapGen).rivers) || 0,
      };
      return;
    }
  }
  state.gen = undefined;
}

export function asUint8Array(data: unknown): Uint8Array | null {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}
