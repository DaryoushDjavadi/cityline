import type { BuildLook } from "./looks.ts";
import type { StormDamageChange } from "./stormDamage.ts";
import type { WallTag } from "./tags.ts";
import type { FestKind } from "./festState.ts";
import type { CallOp } from "./callState.ts";
import type { TrainLine } from "./monorail.ts";
import type { Place } from "./places.ts";
import type { Home } from "./home.ts";
import type { Bond } from "./bonds.ts";
import type { Couple } from "./couples.ts";
import type { BoatRoute } from "./boatRoutes.ts";
import type { CustomRail } from "./customRails.ts";
import { staleNets, type PowerCommand } from "./powerState.ts";
import { TERRAIN_DELTA_DEEPEST, TERRAIN_DELTA_MAX, TERRAIN_DELTA_STEP } from "./terraforming.ts";
import { RELIEF_MAX } from "./relief.ts";
import { cloneProgress, type CityProgress } from "./progressState.ts";
import type { FunparkTune } from "./funparkTune.ts";
import type { SkateExt, SkatePiece } from "./skatePieces.ts";
import type { ZooOp } from "./zoo.ts";
import type { SeaOp } from "./sea.ts";
import type { HouseUpgradeId } from "./construction.ts";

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
  /** Holzfällerhütte: Bäume fällen, Holz & Bauholz verarbeiten. */
  Lumber: 6,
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
  /** 0.137: Parkplatz next to a road; city cars park here instead of circling and honking. */
  Parking: 23,
  /** 0.146: Spedition mit Angestellten & fahrenden 3D-LKWs für Lieferketten. */
  Logistics: 24,
  /** 0.168: Baufirma mit Bauarbeitern für sichtbare Haus-Upgrades. */
  Construction: 25,
  /** 0.191: The other five cells of the 3×2 Airport airfield lot (Airport cell is north-middle). */
  AirportPart: 26,
  /** 0.204: Supermarkt mit einstellbarem Grundnahrungsmittel-Preis (budget: 50/100/150). */
  Supermarket: 27,
  /** 0.204: Tankstelle mit einstellbarem Spritpreis (budget: 50/100/150). */
  GasStation: 28,
  /** 0.207: Skigebiet — Sessellift, Berghütte, Verleih, Schneekanone & Funpark-Elemente. */
  SkiLift: 29,
  SkiLodge: 30,
  SkiRental: 31,
  SnowCannon: 32,
  FunparkKicker: 33,
  FunparkRail: 34,
  FunparkBox: 35,
  FunparkPipe: 36,
  /** Skatepark on 4×4 cells: the anchor and its fifteen other cells. */
  Skatepark: 37,
  SkateparkPart: 38,
  /** Decoration for one free cell: no street, power or water needed. Keep the six in a row (see `isDeco`). */
  DecoAllotment: 39,
  DecoPicnic: 40,
  DecoPlayground: 41,
  DecoOrchard: 42,
  DecoPitch: 43,
  DecoPingPong: 44,
  /** Meereswelt on 3×3 cells: the aquarium for the fish the divers keep (centre and its eight other cells). */
  Seaworld: 45,
  SeaworldPart: 46,
  /** Electricity: see power.ts. Wave and hydro plants stand in the water. */
  WindTurbine: 47,
  SolarPark: 48,
  WavePlant: 49,
  HydroPlant: 50,
  CoalPlant: 51,
  Battery: 52,
  /** Homes of the players (home.ts), in the order of HOME_KINDS. They go up and down only with the command "home". */
  OwnBungalow: 53,
  OwnBeach: 54,
  OwnChalet: 55,
  OwnTown: 56,
  OwnVilla: 57,
  /** Angelladen: tackle shop for better baits (paid in Taler). */
  TackleShop: 58,
  /** Deich / Schutzwall: holds back coastal & river storm flooding. */
  Dike: 59,
  /** Blitzableiter: intercepts & safely grounds lightning strikes. */
  LightningRod: 60,
  /** Hochsitz: climbable wooden hunting stand for elevated view & reduced scent. */
  HuntingStand: 61,
  /** Metzgerei: turns hunted game meat into city food supply (Nahrung). */
  Butcher: 62,
} as const;

export type ServiceId = (typeof ServiceKind)[keyof typeof ServiceKind];

export const SPREAD_MAX = 48;
/** Things of one square that can be put up many at a time. */
export const isSpread = (kind: number | undefined): boolean => isDeco(kind) || kind === ServiceKind.Lamp || kind === ServiceKind.Park || kind === ServiceKind.Dike || kind === ServiceKind.LightningRod;
export const isOwnHome = (kind: number | undefined): boolean => kind !== undefined && kind >= ServiceKind.OwnBungalow && kind <= ServiceKind.OwnVilla;
export const isDeco = (kind: number | undefined): boolean => kind !== undefined && kind >= ServiceKind.DecoAllotment && kind <= ServiceKind.DecoPingPong;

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
  woodStock: number;
  woodCapacity: number;
}

export type BiomeId = "temperate" | "arid" | "alpine" | "tropical" | "archipelago";

export interface MapGen {
  seed: number;
  biome: BiomeId;
  water: number;
  lakes: number;
  forest: number;
  rivers: number;
  /** 3 = larger islands (relief3.ts), 2 = first generator with valleys (relief.ts). Missing = made before 0.218, keeps its old ground. */
  v?: 2 | 3;
  /** Only with v 2 and 3, all 0..100 (height up to 200): share of mountains, height of the summits, hills in the lowland, how far down snow lies. */
  mountains?: number;
  relief?: number;
  hills?: number;
  snow?: number;
}

/** 5 = ground that looks as it grew there (mountain brushes), not like a heap of earth. */
export type TerrainMaterialId = 0 | 1 | 2 | 3 | 4 | 5;
export type TerrainBrushMode = "raise" | "lower" | "flatten" | "waterpit" | "paint" | "peak" | "ridge" | "terrace" | "smooth" | "clear" | "grow";
export interface TerrainDeltaMap {
  h: Record<string, number>;
  m?: Record<string, TerrainMaterialId>;
  /** Snow piled up for ski runs, same steps as `h`. Worked out from the runs of the lifts (piste.ts). */
  s?: Record<string, number>;
  /** Cells without trees, rocks and bushes: one bit per cell, base64 (clearedCells in terraforming.ts). Missing on old saves. */
  c?: string;
  rev: number;
}

/** Saved list of cleared cells, checked. 30 000 letters are enough for 400 × 400 cells. */
export function cleanClearedCells(raw: unknown): string | undefined {
  return typeof raw === "string" && raw.length > 0 && raw.length <= 30_000 && raw.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(raw) ? raw : undefined;
}

/** Defensive copy of the piled snow. */
export function cloneRunSnow(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, number> = {};
  let any = false;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== "number" || !Number.isFinite(value) || value === 0 || !/^\d+$/.test(key)) continue;
    // -400 steps = RUN_MIN_UP (-20 m) / TERRAIN_DELTA_STEP (0.05 m)
    out[key] = Math.max(-400, Math.min(2400, Math.round(value)));
    any = true;
  }
  return any ? out : undefined;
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
  /** Low nibble: N=1 E=2 S=4 W=8. Bit 4 marks a road cell, bit 5 a bridge, bit 6 an avenue. */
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
  /**
   * Unused since 0.265 (the monorail runs on free lines, progress.trains); keeps its place in the packed cells.
   */
  rail: Uint8Array;
  /** Per home, POST_SLOTS adults. 0 = unemployed, otherwise workplace index + 1. */
  posts: Uint16Array;
  demand: Demand;
  /** Bits of city contracts already paid. */
  goals: number;
  /** Free play without tutorial contracts (quest HUD off). Missing = guided. */
  relaxed?: boolean;
  /** Stadtweiter Nahrungsspeicher aus Bauernhöfen und Import. */
  food: number;
  /** Stadtweites Erz aus Bergwerken. Missing on old saves. */
  ore?: number;
  /** Stadtweiter Stahl (geschmolzenes Erz) für Schienen u. a. Missing on old saves. */
  steel?: number;
  /** Stadtweites Holz aus Holzfällerhütten & Sägewerken. Missing on old saves. */
  wood?: number;
  /** 0–100, export market saturation. Missing on old saves. */
  tradeHeat?: number;
  /** Delayed harbor/airport cargo. Missing on old saves. */
  shipments?: { cell: number; due: number; money: number; food: number }[];
  /** Ranks, achievements, events, daily challenge. Missing on old saves. */
  progress?: CityProgress;
  /** 0.205: Compact sparse sub-tile terraforming deltas (height + material layers). Missing on old saves. */
  terrainDeltas?: TerrainDeltaMap;
  /** 0.207: Dynamic mountain/piste snow depth (0–100 cm / %). Missing on old saves. */
  snowDepth?: number;
}

export type Command =
  | { type: "road"; cells: number[] }
  /** Packed-earth path, people only. */
  | { type: "dirt"; cells: number[] }
  /** The nicer street, also over a plain one. */
  | { type: "avenue"; cells: number[] }
  | { type: "bridge"; cells: number[] }
  | { type: "fill"; cells: number[] }
  | { type: "sculpt"; cells: number[]; mode: "flat" | "raise" }
  | { type: "terraform"; tx: number; tz: number; radius: number; mode: TerrainBrushMode; strength?: number; targetY?: number; material?: TerrainMaterialId }
  | { type: "build"; cells: number[]; kind: string; rot?: number }
  | { type: "zone"; cells: number[]; zone: ZoneId }
  | { type: "bulldoze"; cells: number[] }
  /** Paints and roof of these buildings, null = as built. */
  | { type: "look"; cells: number[]; look: BuildLook | null }
  | { type: "flag"; art: string | null }
  /** Graffiti: a new one, or one that is washed off. */
  | { type: "tag"; tag: WallTag } | { type: "tag"; drop: number }
  | { type: "line"; cells: number[] }
  | { type: "pipe"; cells: number[] }
  | { type: "strip"; cells: number[]; layer: "line" | "pipe" }
  /** One line of the monorail as it stands after the change, null = gone. */
  | { type: "train"; id: number; line: TrainLine | null }
  /** A named place as it stands after the change, null = gone. */
  | { type: "place"; id: number; place: Place | null }
  /** Furniture and colours; only with `place` it goes to another cell (-1 = taken down, everything in it is kept). */
  | { type: "home"; owner: string; home: Home; place?: true; rot?: number }
  /** Friendship with a resident after a talk, a present or moving in (bonds.ts). */
  | { type: "bond"; bond: Bond }
  /** Somebody did a thing from the explorer's passport for the first time here (passes.ts). */
  | { type: "stamp"; who: string; id: string }
  /** Petrol for a player's car, paid by the city, or the first station as a present (fuel.ts). */
  | { type: "fuel"; act: "pump" | "tow" | "gift"; cell: number; litres: number }
  /** Two get married at a place (wedding.ts), or whoever it is goes their own way again. */
  | { type: "wed"; pair: Couple; x: number; z: number }
  | { type: "part"; who: string }
  | { type: "route"; id: number; route: BoatRoute | null }
  | { type: "service"; index: number; kind: ServiceId; rot?: number; summitCell?: number; liftModel?: number; /** Lift docked at the intermediate station of another one (liftBranch.ts). */ branch?: boolean; tune?: FunparkTune; /** Lamps, parks and decoration: all of these squares at once, see isSpread. */ cells?: number[] }
  | { type: "budget"; index: number; value: number }
  | { type: "gift"; index: number }
  | { type: "hire"; workplace: number; home: number; slot: number }
  /** 0.222: fill every free seat of one workplace, or of the whole city (workplace -1). */
  | { type: "staff"; workplace: number }
  | { type: "trade"; index: number; deal: string }
  | { type: "farm"; index: number; action: "livestock" | "wheat" | "irrigation" | "silo" }
  | { type: "mine"; index: number; action: "shaft" | "furnace" | "foundry" | "smelt" | "toggleMat" | "harvest" | "blast" | "discover"; material?: "iron" | "coal" | "copper" | "gold"; passage?: number; full?: boolean }
  | { type: "lumber"; index: number; action: "sawmill" | "nursery" | "timberyard" | "sell" }
  | { type: "logistics"; index: number; action: "hire" | "fire" }
  | { type: "construction"; index: number; action: "hire" | "fire" }
  | { type: "houseUpgrade"; index: number; upgrade: HouseUpgradeId }
  | { type: "choose"; event: string; option: number }
  | { type: "relaxed"; on: boolean }
  | { type: "fest"; kind: FestKind; x: number; z: number }
  | { type: "festEnd"; id: number }
  | { type: "call"; call: CallOp }
  | { type: "order"; slot: number; id: number; action: "deliver" | "skip" }
  | { type: "zoo"; zoo: ZooOp }
  | { type: "sea"; sea: SeaOp }
  | PowerCommand
  /** 0.140: move one city building (service or built lot) to a free cell. Free, keeps its state. */
  | { type: "move"; from: number; to: number }
  /** 0.198: rotate one placed city building by 90° clockwise (or to explicit 0–3 facing). */
  | { type: "rotate"; index: number; rot?: number }
  /** Buy the next stage of floodlight for the run of this lift. */
  | { type: "liftLight"; index: number }
  | { type: "liftStyle"; index: number; name?: string; color?: number; runIndex?: number; runName?: string }
  | { type: "liftEdit"; index: number; summitCell: number; nodes?: number[] | null; valleyCell?: number }
  | { type: "piste"; index: number; points: number[] | null; run?: number }
  | { type: "funpark"; index: number; tune: FunparkTune | null }
  /** Free ramps and rails: only what changed, so two may build at once. */
  | { type: "street"; gone: SkatePiece[]; fresh: SkatePiece[] }
  | { type: "customRail"; id: number; rail: CustomRail | null }
  /** Fences and walls: piece, value, piece, value … (fences.ts), value -1 = away. */
  | { type: "fence"; set: number[] }
  /** Another kind of wave at the break around this spot, -1 = natural. */
  | { type: "reef"; x: number; z: number; kind: number }
  /** All pieces of a skate park as they stand after the change. */
  | { type: "skatepark"; index: number; pieces: SkatePiece[]; ext?: SkateExt; /** What the change started from: somebody else may have built meanwhile. */ base?: { pieces: SkatePiece[]; ext: SkateExt } }
  | { type: "tourism"; action: "track"; home: number; slot: number; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "tourism"; action: "post"; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "tourism"; action: "postcancel"; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { type: "wildlife"; id: number; action: "chase" | "capture" }
  | { type: "fishing"; op: "buy"; bait: string }
  | { type: "fishing"; op: "catch"; species: string; cm: number; kg: number; bait: string }
  | { type: "stormDamage"; changes: StormDamageChange[] }
  | { type: "hunting"; op: "buy" | "equip"; gear: string }
  | { type: "hunting"; op: "catch"; kind: string; kg: number; cm: number; points: number; stock: number }
  /** At the workbench or the stove at home, see craft.ts. */
  | { type: "craft"; id: string }
  /** A swap in the village across the water, see barter.ts. */
  | { type: "barter"; day: number; deal: number }
  /** Trees, lanterns and surface of streets, packed as in roadStyle.ts; 0 = as built. */
  | { type: "roadStyle"; cells: number[]; style: number };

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
  ore?: number;
  steel?: number;
  wood?: number;
  /** Present on newer rooms so Koop clients keep biome/forest/seed. */
  gen?: MapGen;
  tradeHeat?: number;
  shipments?: { cell: number; due: number; money: number; food: number }[];
  progress?: CityProgress;
  terrainDeltas?: TerrainDeltaMap;
  snowDepth?: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  slot: number;
  lookX: number;
  lookZ: number;
  /** Short German label of what the player is doing right now (ride menu, tool, …). */
  doing?: string;
  /** Machine key for highlights: `flat:3`, `coaster:1`, `stand:12`, `gate`, `park`, `city`. */
  focus?: string;
  /** Coaster id while Mitfahren (−1 = not riding). */
  rideId?: number;
  /** Seat index on that coaster (0 = front left, …); −1 when not riding. */
  rideSeat?: number;
  /** Came over by boat and may not build yet (guest.ts). */
  guest?: boolean;
  /** Came over by boat and was allowed to build along. */
  helper?: boolean;
  /** Looks of the character, so everybody sees each other as they made themselves. */
  avatar?: Record<string, string | number>;
}

export const POST_SLOTS = 8;
export const CELL_STRIDE = 12;
const LEGACY_STRIDE = 5;

/** True when `length` bytes are exactly one packed map of `count` cells (any known layout). */
export function knownCellLength(count: number, length: number): boolean {
  const postTail = count * POST_SLOTS * 2;
  return [CELL_STRIDE, 11, 10, 9, 8, LEGACY_STRIDE].some((stride) => length === count * stride || length === count * stride + postTail);
}

function detectCellStride(count: number, length: number): number {
  const postTail = count * POST_SLOTS * 2;
  for (const stride of [CELL_STRIDE, 11, 10, 9, 8, LEGACY_STRIDE]) {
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
    out[offset + 11] = state.rail[index] ?? 0;
  }
  const view = new DataView(out.buffer);
  for (let index = 0; index < state.posts.length; index += 1) view.setUint16(cells + index * 2, state.posts[index], true);
  return out;
}

/**
 * 0.135: one combined "Versorgungsleitung" carries power and water. Old saves may have separate
 * power lines and water pipes: every cell that had either becomes a combined line (both layers are
 * kept identical, so older clients still see their pipes), and the masks are recomputed.
 */
export function mergeUtilityLayers(state: Pick<CityState, "width" | "height" | "lines" | "pipes">): void {
  const count = state.width * state.height;
  const LINK = 0b10000;
  let changed = false;
  for (let index = count; index-- > 0; ) {
    const line = (state.lines[index] & LINK) !== 0;
    const pipe = (state.pipes[index] & LINK) !== 0;
    if (line === pipe) continue;
    changed = true;
    state.lines[index] |= LINK;
    state.pipes[index] |= LINK;
  }
  if (!changed) return;
  for (let index = 0; index < count; index += 1) {
    if ((state.lines[index] & LINK) === 0) continue;
    const x = index % state.width;
    const y = Math.floor(index / state.width);
    let mask = LINK;
    if (y > 0 && (state.lines[index - state.width] & LINK) !== 0) mask |= 1;
    if (x < state.width - 1 && (state.lines[index + 1] & LINK) !== 0) mask |= 2;
    if (y < state.height - 1 && (state.lines[index + state.width] & LINK) !== 0) mask |= 4;
    if (x > 0 && (state.lines[index - 1] & LINK) !== 0) mask |= 8;
    state.lines[index] = mask;
    state.pipes[index] = mask;
  }
}

export function unpackCells(state: CityState, packed: Uint8Array): void {
  const count = state.width * state.height;
  const stride = detectCellStride(count, packed.length);
  if (packed.length < count * stride) return;
  if (state.sculpt.length !== count) state.sculpt = new Uint8Array(count);
  // A fresh array when something changed: the monorail network cache is keyed on the array identity.
  const rail = new Uint8Array(count);
  let railChanged = state.rail?.length !== count;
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
    rail[index] = stride < 12 ? 0 : packed[offset + 11];
    if (!railChanged && rail[index] !== state.rail[index]) railChanged = true;
  }
  if (railChanged) state.rail = rail;
  mergeUtilityLayers(state);
  const tail = packed.length - count * stride;
  state.posts.fill(0);
  if (tail !== count * POST_SLOTS * 2) return;
  const view = new DataView(packed.buffer, packed.byteOffset + count * stride, tail);
  for (let index = 0; index < state.posts.length; index += 1) state.posts[index] = view.getUint16(index * 2, true);
}

export function writeCity(state: CityState, packed: Uint8Array, meta: SimMeta): void {
  unpackCells(state, packed);
  staleNets.add(state);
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
  state.ore = typeof meta.ore === "number" && Number.isFinite(meta.ore)
    ? Math.max(0, Math.min(200, Math.floor(meta.ore)))
    : 0;
  state.steel = typeof meta.steel === "number" && Number.isFinite(meta.steel)
    ? Math.max(0, Math.min(160, Math.floor(meta.steel)))
    : 0;
  state.wood = typeof meta.wood === "number" && Number.isFinite(meta.wood)
    ? Math.max(0, Math.min(240, Math.floor(meta.wood)))
    : 60;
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
  if (meta.terrainDeltas && typeof meta.terrainDeltas === "object") {
    const raw = meta.terrainDeltas as TerrainDeltaMap;
    const h: Record<string, number> = {};
    if (raw.h && typeof raw.h === "object") {
      for (const [k, v] of Object.entries(raw.h)) {
        if (typeof v === "number" && Number.isFinite(v) && v !== 0) h[k] = Math.max(TERRAIN_DELTA_DEEPEST / TERRAIN_DELTA_STEP, Math.min(TERRAIN_DELTA_MAX / TERRAIN_DELTA_STEP, Math.round(v)));
      }
    }
    let m: Record<string, TerrainMaterialId> | undefined;
    if (raw.m && typeof raw.m === "object") {
      for (const [k, v] of Object.entries(raw.m)) {
        if (v === 1 || v === 2 || v === 3 || v === 4 || v === 5) {
          if (!m) m = {};
          m[k] = v;
        }
      }
    }
    const rev = typeof raw.rev === "number" && Number.isFinite(raw.rev) ? (raw.rev >>> 0) : 0;
    const s = cloneRunSnow(raw.s);
    const c = cleanClearedCells(raw.c);
    state.terrainDeltas = { h, ...(m ? { m } : {}), ...(s ? { s } : {}), ...(c ? { c } : {}), rev };
  } else {
    state.terrainDeltas = undefined;
  }
  state.snowDepth = typeof meta.snowDepth === "number" && Number.isFinite(meta.snowDepth)
    ? Math.max(0, Math.min(100, meta.snowDepth))
    : undefined;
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
      const raw = meta.gen as MapGen;
      if (raw.v === 2 || raw.v === 3) {
        const part = (value: unknown, most = 100) => Math.max(0, Math.min(most, Number(value) || 0));
        Object.assign(state.gen, { v: raw.v, mountains: part(raw.mountains), relief: part(raw.relief, RELIEF_MAX), hills: part(raw.hills), snow: part(raw.snow) });
      }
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
