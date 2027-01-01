/**
 * Tierpark: a 40×40 tile park behind one city building ("Tierpark"). Paths, stands and decor are
 * one compact string (one char per tile); habitats are 5×5 tiles and live in zoo.habitats, keyed by
 * their top-left tile. Pure and deterministic: the server, the solo worker and every coop client
 * compute the same reachability, stats and visitor walks.
 */
import { HEAT_DRINK_FACTOR, type Climate } from "./climate.ts";
import { guestIdentity } from "./guests.ts";

export const PARK_SIZE = 60;
export const PARK_TILES = PARK_SIZE * PARK_SIZE;
/** 0.203: Legacy 40×40 park save dimensions for lossless upward migration. */
export const LEGACY_PARK_SIZE = 40;
export const LEGACY_PARK_TILES = LEGACY_PARK_SIZE * LEGACY_PARK_SIZE;
export const LEGACY_PAD_X = Math.floor((PARK_SIZE - LEGACY_PARK_SIZE) / 2);
export const LEGACY_PAD_Y = PARK_SIZE - LEGACY_PARK_SIZE;

export function isLegacyPark(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Partial<ParkState>;
  return typeof r.tiles === "string" && r.tiles.length === LEGACY_PARK_TILES;
}

export function remapLegacyParkTile(oldTile: number): number {
  if (!Number.isInteger(oldTile) || oldTile < 0 || oldTile >= LEGACY_PARK_TILES) return -1;
  const ox = oldTile % LEGACY_PARK_SIZE;
  const oy = Math.floor(oldTile / LEGACY_PARK_SIZE);
  return (oy + LEGACY_PAD_Y) * PARK_SIZE + (ox + LEGACY_PAD_X);
}
/** World units per tile. A habitat (5 tiles) is exactly one city cell (10). */
export const PARK_TILE = 2;
export const HABITAT_TILES = 5;
/** ServiceKind.Tierpark (plain number: types.ts → zoo.ts → park.ts would be an import cycle). */
export const TIERPARK_KIND = 20;
export const TIERPARK_COST = 4500;

export const TILE = {
  grass: 0,
  path: 1,
  entrance: 2,
  food: 3,
  drink: 4,
  souvenir: 5,
  bench: 6,
  bin: 7,
  toilet: 8,
  tree: 9,
  flowers: 10,
  /** Only in occupancy grids, never in the stored string. */
  habitat: 11,
  /** Only in occupancy grids: roller coaster track or station (see coaster.ts). */
  coaster: 12,
  /** Only in occupancy grids: the notice board beside the gate (reserved, never built over, never demolished). */
  board: 13,
  /** 0.203: Only in occupancy grids: 85cc pitbike motocross track. */
  pitbike: 14,
} as const;

export type ParkObject = "path" | "food" | "drink" | "souvenir" | "bench" | "bin" | "toilet" | "tree" | "flowers" | "entrance";
/** Seconds at the bin: arm up, throw. */
export const TOSS_SEC = 1.5;
export const PARK_OBJECTS: ParkObject[] = ["path", "food", "drink", "souvenir", "bench", "bin", "toilet", "tree", "flowers", "entrance"];
export type StandKind = "food" | "drink" | "souvenir";
export const STANDS: StandKind[] = ["food", "drink", "souvenir"];

export const PARK_INFO: Record<ParkObject, { name: string; cost: number; upkeep: number; price: number; code: number; blurb: string }> = {
  path: { name: "Weg", cost: 20, upkeep: 0, price: 0, code: TILE.path, blurb: "Besucher laufen nur auf Wegen. Ziehen legt eine Strecke." },
  food: { name: "Essensstand", cost: 600, upkeep: 0.5, price: 4, code: TILE.food, blurb: "Pommes, Würstchen und Eis. Direkt an einen Weg stellen." },
  drink: { name: "Getränkestand", cost: 450, upkeep: 0.4, price: 3, code: TILE.drink, blurb: "Limo, Kaffee und Wasser. Direkt an einen Weg stellen." },
  souvenir: { name: "Souvenirshop", cost: 900, upkeep: 0.6, price: 9, code: TILE.souvenir, blurb: "Plüschtiere und Postkarten. Besucher kaufen gern auf dem Heimweg." },
  bench: { name: "Bank", cost: 60, upkeep: 0, price: 0, code: TILE.bench, blurb: "Zum Ausruhen. Macht Besucher zufriedener." },
  bin: { name: "Mülleimer", cost: 40, upkeep: 0, price: 0, code: TILE.bin, blurb: "Ohne Mülleimer liegt bald Abfall herum." },
  toilet: { name: "Toiletten", cost: 500, upkeep: 0.3, price: 0, code: TILE.toilet, blurb: "Eine pro 60 Besucher, sonst sinkt die Laune." },
  tree: { name: "Baum", cost: 80, upkeep: 0, price: 0, code: TILE.tree, blurb: "Schatten und Grün. Deko macht den Park schöner." },
  flowers: { name: "Blumenbeet", cost: 30, upkeep: 0, price: 0, code: TILE.flowers, blurb: "Bunte Beete. Deko macht den Park schöner." },
  entrance: { name: "Eingang", cost: 250, upkeep: 0, price: 0, code: TILE.entrance, blurb: "Verlegt das Eingangstor an einen anderen Platz am Rand." },
};

/** Habitat build cost inside the park (same as the old city habitats). */
export const HABITAT_COST: Record<string, number> = { savanne: 1800, wald: 1600, wasser: 2200, polar: 2600, wiese: 900 };

export interface ParkState {
  /** PARK_TILES chars, 'a' + tile code. */
  tiles: string;
  /** Tile index of the entrance gate (on the edge). */
  entrance: number;
  /**
   * 0.138: explicit facing of 1-tile buildings by tile (0 = +y/south, 1 = +x/east, 2 = −y/north, 3 = −x/west).
   * Missing entries (old saves) face their first neighbouring path, as before.
   */
  rot?: Record<number, number>;
  /** The lanterns and bushes that stand by themselves are taken away on these tiles. */
  bare?: number[];
}

export interface ParkHabitatRef {
  cell: number;
  type: string;
}

/** A tile under a roller coaster; `high` = the track is high enough to walk under (paths stay). */
export interface TrackTile {
  tile: number;
  high: boolean;
  /** 0.138: track level above the tile (coaster.ts LEVEL_H units); missing = 0 (flats, old refs). */
  low?: number;
}

export type RideState = "closed" | "test" | "open";

/** What the park layout, economy and crowd need to know about a roller coaster (see coaster.ts). */
export interface RideRef {
  id: number;
  /** Station tiles (visitors queue on a path next to them). */
  station: number[];
  track: TrackTile[];
  state: RideState;
  price: number;
  /** Ratings after a test run (0 before). */
  excitement: number;
  intensity: number;
  nausea: number;
  /** Queue line tiles, head (at the station) first. Empty/missing = no queue. */
  queue?: number[];
  /** Seconds per lap from the last test run. */
  lap?: number;
  /** Cars in the train (4 seats each); missing = 4 (legacy). New coasters start at 1. */
  cars?: number;
  /** Fotopunkt price in € (> 0 = riders can buy a photo on the way out). */
  photo?: number;
  /** Out of order (the state above is already "closed" then). */
  broken?: boolean;
}

/** What a Fotopunkt sells: fair price, and the share of riders who buy at that price. */
export const PHOTO_FAIR = 3;
export const PHOTO_PRICE_MAX = 10;
export function photoShare(excitement: number, price: number): number {
  const base = 0.12 + Math.max(0, excitement) * 0.04;
  const f = price / PHOTO_FAIR;
  const demand = f <= 1 ? 1 + (1 - f) * 0.35 : Math.max(0, 1 - (f - 1) * 0.9);
  return Math.max(0, Math.min(0.65, base * demand));
}

/** Cars of a ride (4 by default when unset), its seats and the riders per step it can carry. */
export const rideCars = (ride: { cars?: number }): number =>
  typeof ride.cars === "number" && Number.isInteger(ride.cars) && ride.cars >= 1 && ride.cars <= 5 ? ride.cars : 4;
export const rideSeats = (ride: { cars?: number }): number => rideCars(ride) * 4;

const CODE_A = 97;
export const parkIndex = (x: number, y: number) => y * PARK_SIZE + x;
export const parkXY = (index: number) => ({ x: index % PARK_SIZE, y: Math.floor(index / PARK_SIZE) });
export const inPark = (x: number, y: number) => x >= 0 && y >= 0 && x < PARK_SIZE && y < PARK_SIZE;
const NEIGHBOURS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

export function tileAt(park: ParkState, index: number): number {
  const code = park.tiles.charCodeAt(index) - CODE_A;
  return code >= 0 && code < TILE.habitat ? code : 0;
}

export function writeTiles(park: ParkState, changes: Map<number, number>): void {
  if (changes.size === 0) return;
  const chars = park.tiles.split("");
  for (const [index, code] of changes) chars[index] = String.fromCharCode(CODE_A + code);
  park.tiles = chars.join("");
}

/** New park: gate in the middle of the south edge and a short path inwards. */
export function freshPark(): ParkState {
  const mid = PARK_SIZE >> 1;
  const park: ParkState = { tiles: String.fromCharCode(CODE_A).repeat(PARK_TILES), entrance: parkIndex(mid, PARK_SIZE - 1) };
  const changes = new Map<number, number>([[park.entrance, TILE.entrance]]);
  for (let y = PARK_SIZE - 6; y < PARK_SIZE - 1; y += 1) changes.set(parkIndex(mid, y), TILE.path);
  writeTiles(park, changes);
  return park;
}

/** 0.138: 1-tile buildings that can be turned in 90° steps (benches, stands, toilets, bins, flower beds). */
export const ROTATABLE: ParkObject[] = ["food", "drink", "souvenir", "bench", "bin", "toilet", "flowers"];
export const isRotatableCode = (code: number): boolean => ROTATABLE.some((kind) => PARK_INFO[kind].code === code);
/** Unit step of a facing: 0 = +y, 1 = +x, 2 = −y, 3 = −x. */
export const ROT_DX = [0, 1, 0, -1] as const;
export const ROT_DY = [1, 0, -1, 0] as const;
/** Yaw (around +y, 0 = looking along +z) of a facing. */
export const rotYaw = (rot: number): number => (((rot % 4) + 4) % 4) * (Math.PI / 2);

/** Facing toward the first neighbouring path (south, north, east, west) — the default since the first park. */
export function autoRot(grid: Uint8Array, tile: number): number {
  const { x, y } = parkXY(tile);
  for (const rot of [0, 2, 1, 3]) {
    const nx = x + ROT_DX[rot];
    const ny = y + ROT_DY[rot];
    if (inPark(nx, ny) && walkable(grid[parkIndex(nx, ny)])) return rot;
  }
  return 0;
}

/** The facing a building on this tile shows: the stored one, else toward its path. */
export function objectRot(park: ParkState, grid: Uint8Array, tile: number): number {
  const stored = park.rot?.[tile];
  return typeof stored === "number" ? stored : autoRot(grid, tile);
}

/**
 * 0.138: lowest coaster level (coaster.ts LEVEL_H = 1.25 per level, rail at 0.55 + level × 1.25) that clears an
 * object, so it can stand under the track. Paths and small decor fit under level 2 (the old path rule),
 * stands, toilets and trees need level 3. Missing = never under a track.
 */
export const UNDER_LEVEL: Partial<Record<ParkObject, number>> = {
  path: 2, bench: 2, bin: 2, flowers: 2, toilet: 3, souvenir: 3, drink: 3, food: 3, tree: 3,
};
/** Level needed above a tile code (Infinity = can never be under track). */
export function underLevel(code: number): number {
  for (const kind of PARK_OBJECTS) if (PARK_INFO[kind].code === code) return UNDER_LEVEL[kind] ?? Infinity;
  return Infinity;
}

/** Lowest track level over each tile (−1 = no track; stations and flat rides count as level 0). */
export function trackClearance(rides: RideRef[]): Int8Array {
  const out = new Int8Array(PARK_TILES).fill(-1);
  for (const ride of rides) {
    for (const entry of ride.track) {
      if (entry.tile < 0 || entry.tile >= PARK_TILES) continue;
      const low = entry.high ? Math.max(2, entry.low ?? 2) : Math.min(1, entry.low ?? 0);
      out[entry.tile] = out[entry.tile] < 0 ? low : Math.min(out[entry.tile], low);
    }
  }
  return out;
}

/**
 * 0.138: can this object be built on the tile? Free meadow, or meadow under a coaster track that runs
 * high enough (RCT3-style). Grid = occupancy(); clearance = trackClearance() of the same rides.
 */
export function canBuildAt(park: ParkState, grid: Uint8Array, clearance: Int8Array, tile: number, kind: ParkObject): boolean {
  if (tile < 0 || tile >= PARK_TILES) return false;
  if (grid[tile] === TILE.grass) return true;
  if (grid[tile] !== TILE.coaster || tileAt(park, tile) !== TILE.grass) return false;
  const need = UNDER_LEVEL[kind];
  return need !== undefined && clearance[tile] >= need;
}

export function cleanPark(raw: unknown): ParkState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<ParkState>;
  const legacy = isLegacyPark(r);
  if (typeof r.tiles !== "string" || (!legacy && r.tiles.length !== PARK_TILES)) return undefined;
  const chars = new Array<string>(PARK_TILES).fill(String.fromCharCode(CODE_A));
  if (legacy) {
    for (let i = 0; i < LEGACY_PARK_TILES; i += 1) {
      const code = r.tiles.charCodeAt(i) - CODE_A;
      const mapped = remapLegacyParkTile(i);
      if (mapped >= 0) chars[mapped] = String.fromCharCode(CODE_A + (code >= 0 && code < TILE.habitat && code !== TILE.entrance ? code : 0));
    }
  } else {
    for (let i = 0; i < PARK_TILES; i += 1) {
      const code = r.tiles.charCodeAt(i) - CODE_A;
      chars[i] = String.fromCharCode(CODE_A + (code >= 0 && code < TILE.habitat && code !== TILE.entrance ? code : 0));
    }
  }
  const mid = PARK_SIZE >> 1;
  let entrance = parkIndex(mid, PARK_SIZE - 1);
  const pathFixes = new Map<number, number>();
  if (legacy && typeof r.entrance === "number" && Number.isInteger(r.entrance) && r.entrance >= 0 && r.entrance < LEGACY_PARK_TILES) {
    const ox = r.entrance % LEGACY_PARK_SIZE;
    const oy = Math.floor(r.entrance / LEGACY_PARK_SIZE);
    const nx = ox + LEGACY_PAD_X;
    const ny = oy + LEGACY_PAD_Y;
    if (oy === LEGACY_PARK_SIZE - 1) {
      entrance = parkIndex(nx, PARK_SIZE - 1);
    } else if (oy === 0) {
      entrance = parkIndex(nx, 0);
      for (let y = 1; y <= ny; y += 1) pathFixes.set(parkIndex(nx, y), TILE.path);
    } else if (ox === 0) {
      entrance = parkIndex(0, ny);
      for (let x = 1; x <= nx; x += 1) pathFixes.set(parkIndex(x, ny), TILE.path);
    } else if (ox === LEGACY_PARK_SIZE - 1) {
      entrance = parkIndex(PARK_SIZE - 1, ny);
      for (let x = nx; x < PARK_SIZE - 1; x += 1) pathFixes.set(parkIndex(x, ny), TILE.path);
    }
  } else if (!legacy && typeof r.entrance === "number" && Number.isInteger(r.entrance) && isEdge(r.entrance)) {
    entrance = r.entrance;
  }
  const park: ParkState = { tiles: chars.join(""), entrance };
  pathFixes.set(entrance, TILE.entrance);
  writeTiles(park, pathFixes);
  if (r.rot && typeof r.rot === "object") {
    const rot: Record<number, number> = {};
    for (const [key, value] of Object.entries(r.rot as Record<string, unknown>)) {
      const rawTile = Number(key);
      const tile = legacy ? remapLegacyParkTile(rawTile) : rawTile;
      if (!Number.isInteger(tile) || tile < 0 || tile >= PARK_TILES || !isRotatableCode(tileAt(park, tile))) continue;
      if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3) rot[tile] = value;
    }
    if (Object.keys(rot).length > 0) park.rot = rot;
  }
  if (Array.isArray(r.bare)) {
    const bare = [...new Set(r.bare as unknown[])].filter((tile): tile is number => typeof tile === "number" && Number.isInteger(tile) && tile >= 0 && tile < PARK_TILES);
    if (bare.length > 0) park.bare = bare;
  }
  return park;
}

export function isEdge(index: number): boolean {
  if (index < 0 || index >= PARK_TILES) return false;
  const { x, y } = parkXY(index);
  return x === 0 || y === 0 || x === PARK_SIZE - 1 || y === PARK_SIZE - 1;
}

export function habitatTiles(anchor: number): number[] {
  const { x, y } = parkXY(anchor);
  const out: number[] = [];
  for (let dy = 0; dy < HABITAT_TILES; dy += 1) for (let dx = 0; dx < HABITAT_TILES; dx += 1) out.push(parkIndex(x + dx, y + dy));
  return out;
}

export function habitatFits(anchor: number): boolean {
  if (!Number.isInteger(anchor) || anchor < 0 || anchor >= PARK_TILES) return false;
  const { x, y } = parkXY(anchor);
  return x + HABITAT_TILES <= PARK_SIZE && y + HABITAT_TILES <= PARK_SIZE;
}

/** Tile codes including habitat footprints and roller coasters. */
/**
 * The tile of the notice board: one step inside of the gate, two steps along the edge. That keeps clear of the welcome stands
 * (one step along) and of the 5x5 habitat blocks that sit beside the entrance path.
 * Pure function of the entrance, so every client and the server agree. −1 when it would be outside the park.
 */
export function boardTile(park: { entrance: number }): number {
  if (!(park.entrance >= 0 && park.entrance < PARK_TILES)) return -1;
  const { x, y } = parkXY(park.entrance);
  const ix = x === 0 ? 1 : x === PARK_SIZE - 1 ? -1 : 0;
  const iy = y === 0 ? 1 : y === PARK_SIZE - 1 ? -1 : 0;
  if (ix === 0 && iy === 0) return -1;
  const tx = x + ix + (iy !== 0 ? 2 : 0);
  const ty = y + iy + (ix !== 0 ? 2 : 0);
  return tx < 0 || ty < 0 || tx >= PARK_SIZE || ty >= PARK_SIZE ? -1 : parkIndex(tx, ty);
}

export function occupancy(park: ParkState, habitats: ParkHabitatRef[], rides: RideRef[] = []): Uint8Array {
  const grid = new Uint8Array(PARK_TILES);
  for (let i = 0; i < PARK_TILES; i += 1) grid[i] = tileAt(park, i);
  // The board takes its tile only while it is still meadow (older parks may have built there already).
  const board = boardTile(park);
  if (board >= 0 && grid[board] === TILE.grass) grid[board] = TILE.board;
  for (const habitat of habitats) {
    if (!habitatFits(habitat.cell)) continue;
    for (const tile of habitatTiles(habitat.cell)) grid[tile] = TILE.habitat;
  }
  for (const ride of rides) {
    // The queue line is walkable (and counts as path for building/reach).
    for (const tile of ride.queue ?? []) if (tile >= 0 && tile < PARK_TILES && grid[tile] === TILE.grass) grid[tile] = TILE.path;
    for (const entry of ride.track) {
      const { tile, high } = entry;
      if (tile < 0 || tile >= PARK_TILES || grid[tile] === TILE.habitat) continue;
      // Paths under a high track stay walkable; 0.138: so do stands, benches and decor that fit below it.
      if (high && (walkable(grid[tile]) || (grid[tile] !== TILE.grass && underLevel(grid[tile]) <= Math.max(2, entry.low ?? 2)))) continue;
      grid[tile] = TILE.coaster;
    }
  }
  return grid;
}

export function habitatAtTile(habitats: ParkHabitatRef[], index: number): ParkHabitatRef | null {
  const { x, y } = parkXY(index);
  for (const habitat of habitats) {
    const a = parkXY(habitat.cell);
    if (x >= a.x && y >= a.y && x < a.x + HABITAT_TILES && y < a.y + HABITAT_TILES) return habitat;
  }
  return null;
}

export const walkable = (code: number) => code === TILE.path || code === TILE.entrance;

/** BFS distance (in tiles) from the entrance over paths; −1 = not reachable. */
export function reach(park: ParkState, grid: Uint8Array): Int16Array {
  const dist = new Int16Array(PARK_TILES).fill(-1);
  const queue = new Int16Array(PARK_TILES);
  let head = 0;
  let tail = 0;
  dist[park.entrance] = 0;
  queue[tail++] = park.entrance;
  while (head < tail) {
    const index = queue[head++];
    const x = index % PARK_SIZE;
    const y = (index - x) / PARK_SIZE;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inPark(nx, ny)) continue;
      const next = parkIndex(nx, ny);
      if (dist[next] >= 0 || !walkable(grid[next])) continue;
      dist[next] = dist[index] + 1;
      queue[tail++] = next;
    }
  }
  return dist;
}

/** Reachable path tiles next to any of the given tiles (sorted, unique). */
export function accessTiles(tiles: number[], dist: Int16Array): number[] {
  const out = new Set<number>();
  for (const tile of tiles) {
    const { x, y } = parkXY(tile);
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inPark(nx, ny)) continue;
      const next = parkIndex(nx, ny);
      if (dist[next] >= 0 && !tiles.includes(next)) out.add(next);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export interface ParkSpot {
  /** Habitat anchor or object tile. */
  tile: number;
  kind: ParkObject | "habitat";
  /** Reachable path tiles where a visitor stands to use it. */
  access: number[];
}

export interface RideSpot extends RideRef {
  access: number[];
}

export interface ParkSummary {
  grid: Uint8Array;
  dist: Int16Array;
  paths: number;
  habitats: ParkSpot[];
  /** Reachable objects by kind. */
  spots: Record<ParkObject, ParkSpot[]>;
  /** All placed objects by kind (reachable or not). */
  counts: Record<ParkObject, number>;
  decor: number;
  /** Roller coasters whose station has a reachable path next to it. */
  rides: RideSpot[];
}

const summaryMemo = new WeakMap<ParkState, { places: string; entries: ({ queue: number[]; access: number[] } | null)[]; summary: ParkSummary }>();

export function summarize(park: ParkState, habitats: ParkHabitatRef[], rides: RideRef[] = []): ParkSummary {
  const grid = occupancy(park, habitats, rides);
  // Ways, stands and entrances only change when somebody builds; prices and ratings of rides are taken fresh.
  const places = `${park.entrance}|${habitats.map((habitat) => habitat.cell).join()}|${rides.map((ride) => `${ride.station.join()};${ride.queue?.join() ?? ""}`).join("/")}`;
  const known = summaryMemo.get(park);
  if (known && known.places === places && known.summary.grid.every((code, i) => code === grid[i])) {
    return { ...known.summary, rides: known.entries.flatMap((entry, k) => (entry ? [{ ...rides[k]!, queue: entry.queue, access: entry.access }] : [])) };
  }
  const dist = reach(park, grid);
  const spots = Object.fromEntries(PARK_OBJECTS.map((kind) => [kind, [] as ParkSpot[]])) as Record<ParkObject, ParkSpot[]>;
  const counts = Object.fromEntries(PARK_OBJECTS.map((kind) => [kind, 0])) as Record<ParkObject, number>;
  let paths = 0;
  for (let i = 0; i < PARK_TILES; i += 1) {
    const code = grid[i];
    if (code === TILE.grass || code === TILE.habitat) continue;
    const kind = PARK_OBJECTS.find((entry) => PARK_INFO[entry].code === code);
    if (!kind) continue;
    counts[kind] += 1;
    if (kind === "path") {
      if (dist[i] >= 0) paths += 1;
      continue;
    }
    if (kind === "entrance") continue;
    const access = accessTiles([i], dist);
    if (access.length > 0 || kind === "tree" || kind === "flowers") spots[kind].push({ tile: i, kind, access });
  }
  const list: ParkSpot[] = [];
  for (const habitat of habitats) {
    if (!habitatFits(habitat.cell)) continue;
    const access = accessTiles(habitatTiles(habitat.cell), dist);
    if (access.length > 0) list.push({ tile: habitat.cell, kind: "habitat", access });
  }
  const decor = counts.tree + counts.flowers;
  const rideSpots: RideSpot[] = [];
  const entries: ({ queue: number[]; access: number[] } | null)[] = [];
  for (const ride of rides) {
    const queue = ride.queue ?? [];
    // With a queue line, people come in from the path next to its tail.
    const entry = queue.length > 0 && dist[queue[0]] >= 0 ? accessTiles([queue[queue.length - 1]], dist).filter((tile) => !queue.includes(tile)) : [];
    const access = entry.length > 0 ? entry : accessTiles(ride.station, dist);
    const way = access.length > 0 ? { queue: entry.length > 0 ? queue : [], access } : null;
    entries.push(way);
    if (way) rideSpots.push({ ...ride, ...way });
  }
  const summary: ParkSummary = { grid, dist, paths, habitats: list, spots, counts, decor, rides: rideSpots };
  summaryMemo.set(park, { places, entries, summary });
  return summary;
}

/** Shortest walk between two walkable tiles (inclusive), or null. */
export function findPath(grid: Uint8Array, from: number, to: number): number[] | null {
  if (from === to) return [from];
  const prev = new Int16Array(PARK_TILES).fill(-1);
  const queue = new Int16Array(PARK_TILES);
  let head = 0;
  let tail = 0;
  prev[from] = from;
  queue[tail++] = from;
  while (head < tail) {
    const index = queue[head++];
    if (index === to) break;
    const x = index % PARK_SIZE;
    const y = (index - x) / PARK_SIZE;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inPark(nx, ny)) continue;
      const next = parkIndex(nx, ny);
      if (prev[next] >= 0 || !walkable(grid[next])) continue;
      prev[next] = index;
      queue[tail++] = next;
    }
  }
  if (prev[to] < 0) return null;
  const out = [to];
  let at = to;
  while (at !== from) {
    at = prev[at];
    out.push(at);
  }
  return out.reverse();
}

/** Tiles of a straight L-shaped drag (horizontal first), like roads in the city. */
export function dragLine(from: number, to: number): number[] {
  const a = parkXY(from);
  const b = parkXY(to);
  const out: number[] = [];
  const sx = Math.sign(b.x - a.x);
  for (let x = a.x; x !== b.x; x += sx) out.push(parkIndex(x, a.y));
  const sy = Math.sign(b.y - a.y);
  for (let y = a.y; y !== b.y; y += sy) out.push(parkIndex(b.x, y));
  out.push(to);
  return out;
}

// ---------------------------------------------------------------- satisfaction & money

export const PRICE_MAX = 30;
/** Riders per zoo step one coaster train can carry. */
export const RIDE_CAP = 8;
/** Running cost of a coaster per zoo step while it is not closed. */
export const RIDE_UPKEEP = 1.2;

/** Fair ticket price of a ride for its excitement (RCT-style: better rides may cost more). */
export function rideFair(excitement: number): number {
  return Math.max(1, Math.round(1 + excitement * 0.9));
}

/** Price of a stand on a tile (custom or the default from PARK_INFO). */
export function standPrice(prices: Record<number, number> | undefined, tile: number, kind: StandKind): number {
  const custom = prices?.[tile];
  return typeof custom === "number" ? custom : PARK_INFO[kind].price;
}

/**
 * Demand multiplier for a price against the fair price: cheap → a few more buyers, fair → 1,
 * overpriced → quickly fewer (2× fair ≈ nobody). Revenue (price × demand) peaks near the fair price.
 */
export function priceFactor(price: number, fair: number): number {
  if (fair <= 0) return 1;
  const r = price / fair;
  if (r <= 1) return 1 + (1 - r) * 0.35;
  return Math.max(0, 1 - (r - 1) * 1.1);
}

export type PriceMood = "cheap" | "fair" | "pricey" | "rip";
export function priceMood(price: number, fair: number): PriceMood {
  const r = fair > 0 ? price / fair : 1;
  return r <= 0.85 ? "cheap" : r <= 1.15 ? "fair" : r <= 1.45 ? "pricey" : "rip";
}

export interface StandStat {
  tile: number;
  kind: StandKind;
  price: number;
  fair: number;
  /** Buyers per zoo step. */
  customers: number;
  /** € per zoo step. */
  sales: number;
  mood: PriceMood;
  /** People waiting at the counter (estimate). */
  queue: number;
}

export interface RideStat {
  id: number;
  price: number;
  fair: number;
  /** Riders per zoo step. */
  riders: number;
  revenue: number;
  mood: PriceMood;
  /** People in the queue line (estimate) and their wait in seconds. */
  queue: number;
  wait: number;
  /** Fotopunkt: photos sold per zoo step and € (0 without a Fotopunkt). */
  photos?: number;
  photoRevenue?: number;
}

export const ENTRY_DEFAULT = 4;
export const SEATS = 16;
/** Seconds a train needs at the platform (unload + load). */
export const DOCK_SEC = 6.5;

/** Fair entrance price for what the park offers (habitats, species, open rides). */
export function entryFair(summary: ParkSummary, species: number): number {
  const thrill = summary.rides.filter((ride) => ride.state === "open").reduce((sum, ride) => sum + ride.excitement, 0);
  return Math.max(2, Math.min(24, Math.round(2 + summary.habitats.length * 0.7 + species * 0.5 + thrill * 0.5)));
}

/** Visitor demand at an entrance price relative to the default price (1 at the default). */
export function entryFactor(price: number, fair: number): number {
  const base = priceFactor(ENTRY_DEFAULT, fair);
  return Math.max(0, Math.min(1.35, priceFactor(price, fair) / (base || 1)));
}

export interface EntryStat {
  price: number;
  fair: number;
  /** Visitor demand vs. the default price. */
  factor: number;
  mood: PriceMood;
}

// ---------------------------------------------------------------- staff and litter (Hausmeister, Maskottchen)

export type ActKind = "mascot" | "artist";
export const ACT_INFO: Record<ActKind, { name: string; cost: number; upkeep: number; mood: number }> = {
  artist: { name: "Straßenkünstler", cost: 500, upkeep: 0.8, mood: 1.5 },
  mascot: { name: "Maskottchen", cost: 900, upkeep: 1.2, mood: 2.5 },
};
export const MAX_ACTS = 8;
/** An act softens waits at queues and stands within this many tiles. */
export const ACT_RADIUS = 4;
/** Satisfaction points all acts can add together, and the share of wait/crowd annoyance they take away nearby. */
export const ACT_MOOD_CAP = 6;
export const ACT_SOFTEN = 0.5;
export const JANITOR = { cost: 700, upkeep: 1.0, max: 6 };
/** Mechaniker: repair broken rides and inspect them on the interval set per ride. */
export const MECH = { cost: 650, upkeep: 1.0, max: 4 };
/** Schaufütterung: one zoo-keeper show at a habitat. Visitors gather, happiness and the park mood rise. */
export const SHOW = { cost: 60, ticks: 80, cooldown: 480, mood: 5, moodCap: 8, appeal: 0.14 };

/** Role word used on the name sign ("Hausmeister Rudi"). */
export const STAFF_ROLE = { janitor: "Hausmeister", artist: "Straßenkünstler", mascot: "Maskottchen" } as const;

/** German first names for park staff (RCT-style). Rudi and Bernd come first so old saves of two janitors get those. */
export const STAFF_FIRST_NAMES = [
  "Rudi", "Bernd", "Klaus", "Horst", "Dieter", "Uwe", "Heinz", "Wolfgang", "Jürgen", "Karl",
  "Stefan", "Andreas", "Thomas", "Peter", "Hans", "Werner", "Günter", "Franz", "Otto", "Rainer",
  "Frank", "Helmut", "Manfred", "Ingrid", "Helga", "Monika", "Sabine", "Petra", "Claudia", "Anja",
  "Julia", "Lena", "Anna", "Sophie", "Lisa", "Nina", "Heike", "Birgit", "Karin", "Ursula",
] as const;

export interface ParkAct {
  tile: number;
  kind: ActKind;
  /** First name only; the sign reads "Rolle Vorname". */
  name: string;
  /** Upkeep per zoo step; missing = ACT_INFO[kind].upkeep (old saves). */
  wage?: number;
  /** 0–2 completed trainings; missing = 0. */
  skill?: number;
  /** City tick when the person is back from training; missing = at work. */
  trainUntil?: number;
}

export function staffLabel(role: "janitor" | ActKind, first: string): string {
  return `${STAFF_ROLE[role]} ${first}`;
}

/** Trimmed German first name, or null when empty, too long or odd. */
export function cleanStaffFirstName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 14) return null;
  if (!/^[\p{L}][\p{L} -]*$/u.test(name)) return null;
  return name;
}

/** Next unused first name, walking the list from `salt`. Deterministic for a given used-set and salt. */
export function pickStaffFirstName(used: Iterable<string>, salt: number): string {
  const taken = new Set([...used].map((name) => name.toLowerCase()));
  const start = Math.abs(salt | 0) % STAFF_FIRST_NAMES.length;
  for (let i = 0; i < STAFF_FIRST_NAMES.length; i += 1) {
    const name = STAFF_FIRST_NAMES[(start + i) % STAFF_FIRST_NAMES.length];
    if (!taken.has(name.toLowerCase())) return name;
  }
  const base = STAFF_FIRST_NAMES[start];
  let n = 2;
  while (taken.has(`${base} ${n}`.toLowerCase())) n += 1;
  return `${base} ${n}`;
}

/**
 * Fill missing staff names (old saves). Already stored names are kept. The same input always
 * yields the same names — never re-roll on a later load or tick.
 */
export function assignMissingStaffNames(
  janitors: number,
  janitorNames: unknown,
  acts: { tile: number; kind: ActKind; name?: unknown }[],
): { janitorNames?: string[]; acts: ParkAct[] } {
  const used: string[] = [];
  const names: string[] = [];
  const raw = Array.isArray(janitorNames) ? janitorNames : [];
  const count = Math.max(0, Math.min(JANITOR.max, janitors));
  for (let i = 0; i < count; i += 1) {
    const kept = cleanStaffFirstName(raw[i]);
    const name = kept && !used.some((entry) => entry.toLowerCase() === kept.toLowerCase()) ? kept : pickStaffFirstName(used, i);
    names.push(name);
    used.push(name);
  }
  const cleaned: ParkAct[] = [];
  for (const act of acts) {
    const kept = cleanStaffFirstName(act.name);
    const salt = act.tile * 3 + (act.kind === "mascot" ? 91 : 52);
    const name = kept && !used.some((entry) => entry.toLowerCase() === kept.toLowerCase()) ? kept : pickStaffFirstName(used, salt);
    cleaned.push({ tile: act.tile, kind: act.kind, name });
    used.push(name);
  }
  return { janitorNames: count > 0 ? names : undefined, acts: cleaned };
}
/** Litter: pieces per visitor and zoo step that miss a bin, how much one tile holds, and the share of the paths that counts as "full". */
export const LITTER_RATE = 0.008;
export const LITTER_MAX = 9;
export const LITTER_MOOD = 12;

export interface ParkStaff {
  /** 0–1: how littered the paths are (see litterShare). */
  litter?: number;
  janitors?: number;
  /** Per-janitor upkeep per zoo step (same order as the hired janitors). Missing entries use JANITOR.upkeep. */
  janitorWages?: number[];
  acts?: { tile: number; kind: ActKind; wage?: number; mood?: number; away?: boolean }[];
  /** Hired mechanics (upkeep) and running Schaufütterungen (mood). */
  mechanics?: number;
  shows?: number;
}

/** Litter pieces on the paths as a 0–1 share (a quarter piece per path tile = 1). */
export function litterShare(total: number, paths: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, total / Math.max(8, paths * 0.25)));
}

export interface ParkEconomy {
  satisfaction: number;
  /** Visitor appeal multiplier from amenities (0.5…1.4). */
  factor: number;
  /** Stand sales per zoo step (2 s) in €. */
  sales: number;
  /** Stand and ride upkeep per zoo step. */
  upkeep: number;
  /** Ride tickets per zoo step in €. */
  rideSales: number;
  stands: StandStat[];
  rides: RideStat[];
  entry: EntryStat;
}

/**
 * Satisfaction 0–100 from animals' mood, variety, stands, benches, bins, toilets, decor, rides
 * and prices. `visitors` is the current crowd; `animalMood` the average happiness of shown animals.
 */
export function parkEconomy(summary: ParkSummary, visitors: number, animalMood: number, species: number, prices?: Record<number, number>, entryPrice?: number, staff?: ParkStaff, climate?: Pick<Climate, "hot"> | null): ParkEconomy {
  const hiredActs = staff?.acts ?? [];
  const acts = hiredActs.filter((act) => !act.away && act.tile >= 0 && act.tile < summary.dist.length && summary.dist[act.tile] >= 0);
  const covered = (tiles: number[]): boolean =>
    acts.length > 0 && tiles.some((tile) => {
      const a = parkXY(tile);
      return acts.some((act) => {
        const b = parkXY(act.tile);
        return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= ACT_RADIUS;
      });
    });
  const soften = (tiles: number[]) => (covered(tiles) ? 1 - ACT_SOFTEN : 1);
  const n = (kind: ParkObject) => summary.spots[kind].length;
  let score = 42 + (animalMood - 50) * 0.3 + Math.min(15, species * 3);
  score += n("food") > 0 ? 8 : visitors > 10 ? -6 : 0;
  score += n("drink") > 0 ? 6 : visitors > 10 ? -4 : 0;
  score += n("souvenir") > 0 ? 3 : 0;
  const toiletsNeeded = Math.ceil(visitors / 60);
  score += n("toilet") >= toiletsNeeded ? (visitors > 0 ? 7 : 0) : visitors > 20 ? -10 : -3;
  score += Math.min(8, n("bench") * 2);
  score += n("bin") > 0 ? Math.min(6, n("bin") * 2) : visitors > 30 ? -6 : 0;
  score += Math.min(9, summary.decor * 0.35);
  // Open rides make a day out; overpriced stands and rides annoy, bargains please a little.
  const open = summary.rides.filter((ride) => ride.state === "open" && ride.excitement > 0);
  score += Math.min(10, open.reduce((sum, ride) => sum + ride.excitement, 0));
  // A running Schaufütterung puts people in a good mood.
  score += Math.min(SHOW.moodCap, Math.max(0, staff?.shows ?? 0) * SHOW.mood);
  let penalty = 0;
  let bonus = 0;
  const judge = (price: number, fair: number) => {
    const r = fair > 0 ? price / fair : 1;
    if (r > 1.25) penalty += (r - 1.25) * 8;
    else if (r < 0.85) bonus += 1;
  };
  for (const kind of STANDS) for (const spot of summary.spots[kind]) judge(standPrice(prices, spot.tile, kind), PARK_INFO[kind].price);
  for (const ride of open) judge(ride.price, rideFair(ride.excitement));
  const entryF = entryFair(summary, species);
  const entryP = entryPrice ?? ENTRY_DEFAULT;
  if (entryPrice !== undefined) judge(entryP, entryF);
  score += Math.min(4, bonus) - Math.min(14, penalty);
  score += Math.min(ACT_MOOD_CAP, acts.reduce((sum, act) => sum + (act.mood ?? ACT_INFO[act.kind].mood), 0));
  score -= Math.max(0, Math.min(1, staff?.litter ?? 0)) * LITTER_MOOD;
  const satisfaction = Math.round(Math.max(0, Math.min(100, score)));

  const mood = 0.6 + satisfaction / 100 * 0.6;
  let qpen = 0;
  let sales = 0;
  let upkeep = 0;
  const stands: StandStat[] = [];
  const rate: Record<StandKind, number> = { food: 0.06, drink: 0.07, souvenir: 0.02 };
  for (const kind of STANDS) {
    const list = summary.spots[kind];
    upkeep += summary.counts[kind] * PARK_INFO[kind].upkeep;
    if (list.length === 0) continue;
    const kindRate = kind === "drink" && climate?.hot ? rate.drink * HEAT_DRINK_FACTOR : rate[kind];
    const share = (visitors * kindRate * mood) / list.length;
    for (const spot of list) {
      const price = standPrice(prices, spot.tile, kind);
      const fair = PARK_INFO[kind].price;
      const customers = Math.round(Math.min(4, share * priceFactor(price, fair)) * 100) / 100;
      const queue = Math.round(customers * 1.6);
      if (queue > 4) qpen += (queue - 4) * 0.4 * soften([spot.tile]);
      const stat = { tile: spot.tile, kind, price, fair, customers, sales: Math.round(customers * price * 100) / 100, mood: priceMood(price, fair), queue };
      stands.push(stat);
      sales += stat.sales;
    }
  }
  upkeep += summary.counts.toilet * PARK_INFO.toilet.upkeep;
  const janitorCount = Math.max(0, Math.min(JANITOR.max, staff?.janitors ?? 0));
  const janitorWages = staff?.janitorWages;
  if (janitorWages && janitorWages.length > 0) {
    for (let i = 0; i < janitorCount; i += 1) upkeep += janitorWages[i] ?? JANITOR.upkeep;
  } else {
    upkeep += janitorCount * JANITOR.upkeep;
  }
  // Staff in training still get paid (hiredActs), but add no mood (filtered out of `acts`).
  for (const act of hiredActs) upkeep += act.wage ?? ACT_INFO[act.kind].upkeep;
  upkeep += Math.max(0, Math.min(MECH.max, staff?.mechanics ?? 0)) * MECH.upkeep;
  let rideSales = 0;
  const rides: RideStat[] = [];
  for (const ride of summary.rides) {
    if (ride.state !== "closed") upkeep += RIDE_UPKEEP + (rideCars(ride) - 4) * 0.15;
    if (ride.state !== "open" || ride.excitement <= 0) continue;
    const fair = rideFair(ride.excitement);
    const want = visitors * (0.015 + ride.excitement * 0.007) * mood * priceFactor(ride.price, fair);
    // Waiting line: more demand than the train carries = long waits; long waits put people off.
    const cap = (RIDE_CAP * rideSeats(ride)) / SEATS;
    const queue = Math.min(60, Math.round(want * 2.2 + Math.max(0, want - cap) * 4));
    const wait = Math.round((queue / rideSeats(ride)) * ((ride.lap ?? 20) + DOCK_SEC));
    if (wait > 90) qpen += Math.min(6, (wait - 90) / 40) * soften([...(ride.queue ?? []), ...ride.access]);
    const riders = Math.round(Math.min(cap, want / (1 + Math.max(0, wait - 120) / 300)) * 100) / 100;
    const revenue = Math.round(riders * ride.price * 100) / 100;
    // Fotopunkt: a share of the riders buys a photo on the way out.
    const photos = ride.photo && ride.photo > 0 ? Math.round(riders * photoShare(ride.excitement, ride.photo) * 1000) / 1000 : 0;
    const photoRevenue = ride.photo && photos > 0 ? Math.round(photos * ride.photo * 100) / 100 : 0;
    rides.push({ id: ride.id, price: ride.price, fair, riders, revenue, mood: priceMood(ride.price, fair), queue, wait, ...(ride.photo ? { photos, photoRevenue } : {}) });
    rideSales += revenue + photoRevenue;
  }
  const finalSat = Math.round(Math.max(0, satisfaction - Math.min(6, qpen)));
  return {
    satisfaction: finalSat,
    factor: 0.5 + finalSat / 100 * 0.9,
    entry: { price: entryP, fair: entryF, factor: entryFactor(entryP, entryF), mood: priceMood(entryP, entryF) },
    sales: Math.round(sales * 10) / 10,
    upkeep: Math.round(upkeep * 10) / 10,
    rideSales: Math.round(rideSales * 10) / 10,
    stands,
    rides,
  };
}

// ---------------------------------------------------------------- visitors (client visuals + tests)

export type WalkerState = "walk" | "look" | "buy" | "sit" | "gone" | "queue" | "board" | "ride";

interface Goal {
  kind: "habitat" | StandKind | "bench" | "toilet" | "bin" | "exit" | "ride" | "act";
  /** Coaster id for "ride". */
  ride?: number;
  /** Habitat anchor or object tile. */
  target: number;
  /** Path tile to stand on. */
  at: number;
}

export interface Walker {
  id: number;
  /** Tile coordinates (float, centre of tile = x + 0.5). */
  x: number;
  y: number;
  heading: number;
  route: number[];
  leg: number;
  progress: number;
  goals: Goal[];
  state: WalkerState;
  wait: number;
  /** Where the current pause looks at (tile coords). */
  faceX: number;
  faceY: number;
  /** 0.138: visitors who came together (pairs, small groups): 1 = the one in front, 2/3 = companions. */
  slot?: number;
  /** 0.138: id of the companion leading the group (companions keep pace and stop together). */
  lead?: number;
  /** Lateral lane offset so people don't walk in single file. */
  lane: number;
  color: number;
  speed: number;
  /** Shown thought: habitat anchor while looking. */
  looking: number;
  /** Coaster the walker queues for / rides. */
  ride?: number;
  /** Current sideways offset (smoothed from `lane`; wider where the path is wide). */
  laneNow?: number;
  /** The same as a vector in the park plane (turns with the walker at corners). */
  offX?: number;
  /** Place in the little line at a counter; they step back to it. */
  lineX?: number;
  lineY?: number;
  offY?: number;
  /** Mood decided at the ride. */
  mood?: RideMood;
  /** Guest window (Gäste anklicken): name, purse and needs. Needs run 0–100, `happy` too. */
  name: string;
  cash: number;
  spent: number;
  happy: number;
  hunger: number;
  thirst: number;
  energy: number;
  nausea: number;
  /** Seconds in the park. */
  age: number;
  photos: number;
  /** Last remark shown as a thought until `until` (seconds on the crowd clock). */
  say?: { text: string; icon: string; tone: "good" | "bad" | "info"; until: number };
  /** Seconds (crowd clock) until the snack in the hand is finished; then it goes into a bin. */
  snackUntil?: number;
  /** Bin tile while the rubbish flies in (see TOSS_SEC), and what it was. */
  toss?: number;
  tossed?: number;
  /** Grows with time and drinks; at 70 the next stop is a toilet. */
  bladder?: number;
  /** Behind a door (toilet): not visible. */
  inside?: boolean;
  /** Taking a photo until then (crowd clock). */
  snapUntil?: number;
  /** Entertainer tile they already stopped for. */
  seenAct?: number;
  /** Stops on the way and looks at something (a brawl, the player) until then; `id` keeps it to once per event. */
  gaze?: { id: number; x: number; y: number; until: number };
  /** Watching an entertainer right now. */
  watching?: boolean;
  /** 0.159: RCT3 souvenir balloon palette index (0..4) carried over the shoulder. */
  balloon?: number;
  /** 0.194: snack in hand after a purchase: 0 = food, 1 = drink (visual only, crowd is not saved). */
  snack?: 0 | 1;
}

/** How a rider felt: thrilled, happy, queasy – or the ticket was too expensive (no ride). */
export type RideMood = "thrilled" | "happy" | "queasy" | "pricey";

export type CrowdEvent =
  | { type: "buy"; kind: StandKind; tile: number; price: number; walker: number; refused?: boolean }
  | { type: "ride"; ride: number; tile: number; price: number; walker: number; mood: RideMood; photo?: number }
  | { type: "look"; habitat: number; walker: number; love: boolean }
  | { type: "sit"; tile: number; walker: number }
  | { type: "gate"; tile: number; walker: number; refused: true };

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tileDistance = (a: number, b: number): number => {
  const p = parkXY(a);
  const q = parkXY(b);
  return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
};

/**
 * Park visitors that walk only on paths: enter at the gate, look at a few habitats, maybe buy
 * at stands, sit on a bench, then leave. Deterministic for a seed; used by the park view and tests.
 */
export class ParkCrowd {
  readonly walkers: Walker[] = [];
  private summary: ParkSummary | null = null;
  private prices: Record<number, number> | undefined;
  private entrance = 0;
  private random: () => number;
  private seq = 1;
  private spawnIn = 0;
  private entry: { price: number; fair: number } | undefined;
  private readonly queues = new Map<number, Walker[]>();
  private readonly dockTimer = new Map<number, number>();
  /** True when the view docks trains itself (dock()); otherwise a timer does. */
  external = false;
  /** Seconds the crowd has run (thought timers). */
  time = 0;

  /** Rain drives people home or under umbrellas; nobody sits down on a wet bench. */
  private rain = false;
  private acts: { tile: number; kind: ActKind }[] = [];

  private seed: number;

  /** Entertainers at work: people passing by stop and watch. */
  setActs(acts: { tile: number; kind: ActKind }[]): void {
    this.acts = acts;
  }

  setRain(rain: boolean): void {
    if (rain === this.rain) return;
    this.rain = rain;
    if (!rain) return;
    for (const walker of this.walkers) {
      if (walker.lead !== undefined || walker.state !== "walk") continue;
      if (walker.id % 10 >= 3) {
        walker.goals = walker.goals.filter((goal) => goal.kind !== "bench");
        this.goOn(walker);
        continue;
      }
      walker.goals = [this.exitGoal()];
      this.say(walker, "Es regnet! Ab nach Hause.", "🌧️", "bad");
      this.goOn(walker);
    }
  }

  private exitGoal(): Goal {
    return { kind: "exit", target: this.entrance, at: this.entrance };
  }

  /** New route from where the walker is right now (goals changed on the way). */
  private goOn(walker: Walker): void {
    const from = this.nearestWalkable(walker.x, walker.y);
    if (from >= 0) this.turnTo(walker, from);
  }

  /** Route from `from`, starting at the walker's real position: no jump back to the tile centre. */
  private turnTo(walker: Walker, from: number): void {
    const next = walker.route[walker.leg + 1];
    const at = walker.route[walker.leg];
    if (walker.progress > 0 && next !== undefined && at !== undefined && walkable(this.summary!.grid[next])) {
      // Finish the step that is under way, then take the new way.
      const { progress } = walker;
      this.routeTo(walker, next);
      walker.route = [at, ...walker.route];
      walker.leg = 0;
      walker.progress = progress;
      return;
    }
    this.routeTo(walker, from);
  }

  /** The stop closest to `from` (roughly), within `reach` tiles. */
  private nearSpot<T extends { tile: number; access: number[] }>(spots: T[] | undefined, from: number, reach = 99): T | null {
    let best: T | null = null;
    let bestD = reach;
    for (const spot of spots ?? []) {
      if (spot.access.length === 0) continue;
      const d = tileDistance(spot.access[0]!, from) + this.random() * 5;
      if (d < bestD) {
        bestD = d;
        best = spot;
      }
    }
    return best;
  }

  /** Of the places in front of something the one with the fewest people (of three random ones). */
  private quiet(access: number[]): number {
    let best = this.pick(access);
    if (access.length < 2) return best;
    const taken = (tile: number) => {
      let n = 0;
      for (const walker of this.walkers) if (walker.state !== "gone" && walker.goals[0]?.at === tile) n += 1;
      return n;
    };
    let least = taken(best);
    for (let k = 0; k < 2 && least > 0; k += 1) {
      const other = this.pick(access);
      const n = taken(other);
      if (n < least) {
        least = n;
        best = other;
      }
    }
    return best;
  }

  constructor(seed = 1) {
    this.seed = seed >>> 0 || 1;
    this.random = rng(this.seed);
  }

  /** Drop every walker and reseed (layout tests / local prewarm restart). */
  reset(): void {
    this.walkers.length = 0;
    this.random = rng(this.seed);
    this.time = 0;
    this.seq = 1;
    this.spawnIn = 0;
    this.queues.clear();
    this.dockTimer.clear();
  }

  setLayout(park: ParkState, habitats: ParkHabitatRef[], rides: RideRef[] = [], prices?: Record<number, number>, entry?: { price: number; fair: number }): void {
    this.prices = prices;
    this.entry = entry;
    const before = new Set(this.summary?.rides.filter((ride) => ride.state === "open").map((ride) => ride.id) ?? []);
    this.summary = summarize(park, habitats, rides);
    this.entrance = park.entrance;
    // A ride that just opened tempts some of the people already in the park.
    const fresh = this.summary.rides.filter((ride) => ride.state === "open" && ride.excitement > 0 && ride.access.length > 0 && !before.has(ride.id));
    // Re-route anyone whose way got cut; drop people standing on a removed path.
    const running = new Set(this.summary.rides.filter((ride) => ride.state === "open").map((ride) => ride.id));
    for (const walker of this.walkers) {
      if ((walker.state === "queue" || walker.state === "board" || walker.state === "ride") && !running.has(walker.ride ?? -1)) this.release(walker);
      else if (walker.state === "queue" && !this.summary.rides.find((ride) => ride.id === walker.ride)?.queue?.length) this.release(walker);
      if (walker.state === "queue" || walker.state === "board" || walker.state === "ride") continue;
      let here = parkIndex(Math.floor(walker.x), Math.floor(walker.y));
      if (!walkable(this.summary.grid[here])) {
        // 0.163: never pop a visitor away mid-park — step onto the nearest open tile instead.
        const near = this.nearestWalkable(walker.x, walker.y);
        if (near < 0) {
          walker.state = "gone";
          continue;
        }
        const spot = parkXY(near);
        walker.x = spot.x + 0.5;
        walker.y = spot.y + 0.5;
        here = near;
      }
      const open = new Set(this.summary.rides.filter((ride) => ride.state === "open").map((ride) => ride.id));
      walker.goals = walker.goals.filter((goal) => walkable(this.summary!.grid[goal.at]) && this.summary!.dist[goal.at] >= 0 && (goal.kind !== "ride" || open.has(goal.ride!)));
      if (walker.goals.length === 0 || walker.goals[walker.goals.length - 1].kind !== "exit") walker.goals.push({ kind: "exit", target: this.entrance, at: this.entrance });
      for (const ride of fresh) {
        if (this.random() >= Math.min(0.6, 0.15 + ride.excitement * 0.05)) continue;
        walker.goals.splice(Math.min(walker.goals.length - 1, 1), 0, { kind: "ride", ride: ride.id, target: ride.station[0], at: this.pick(ride.access) });
      }
      if (walker.state === "walk") this.routeTo(walker, here);
    }
  }

  /** Stand prices can change without a layout change. */
  setPrices(prices: Record<number, number> | undefined, entry?: { price: number; fair: number }): void {
    this.prices = prices;
    this.entry = entry;
  }

  /** People who queued or rode a ride that closed or vanished: back onto the path. */
  private release(walker: Walker): void {
    for (const list of this.queues.values()) {
      const at = list.indexOf(walker);
      if (at >= 0) list.splice(at, 1);
    }
    const ride = this.summary?.rides.find((entry) => entry.id === walker.ride);
    const spot = ride?.queue?.[0] ?? ride?.access[0];
    const goal = walker.goals[0];
    if (!this.summary) {
      walker.state = "gone";
      return;
    }
    if (spot === undefined || !walkable(this.summary.grid[spot])) {
      // 0.163: no exit tile at the ride — walk back to the park entrance instead of vanishing.
      walker.goals = [{ kind: "exit", target: this.entrance, at: this.entrance }];
      walker.ride = undefined;
      walker.state = "walk";
      const from = this.nearestWalkable(walker.x, walker.y);
      if (from >= 0) this.routeTo(walker, from);
      return;
    }
    const { x, y } = parkXY(spot);
    walker.x = x + 0.5;
    walker.y = y + 0.5;
    walker.route = [spot];
    walker.leg = 0;
    walker.progress = 0;
    walker.state = "buy";
    walker.wait = 0.2;
    if (goal?.kind !== "ride") walker.goals.unshift({ kind: "ride", ride: walker.ride, target: spot, at: spot });
  }

  /** Slots a queue line holds and the point (tile coordinates) of slot k with the way it faces. */
  private queuePoint(queue: number[], slot: number): { x: number; y: number; face: number; fits: boolean } {
    const pts = queue.map((tile) => ({ x: parkXY(tile).x + 0.5, y: parkXY(tile).y + 0.5 }));
    if (pts.length === 0) return { x: 0, y: 0, face: 0, fits: false };
    if (pts.length > 1) {
      const a = pts[pts.length - 2];
      const b = pts[pts.length - 1];
      pts.push({ x: b.x + (b.x - a.x) * 0.5, y: b.y + (b.y - a.y) * 0.5 });
    }
    let d = 0.12 + slot * 0.3;
    for (let k = 0; k < pts.length - 1; k += 1) {
      const a = pts[k];
      const b = pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (d <= len || k === pts.length - 2) {
        const t = Math.min(1, d / (len || 1));
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, face: Math.atan2(a.x - b.x, a.y - b.y), fits: d <= len + 1e-6 };
      }
      d -= len;
    }
    return { x: pts[0].x, y: pts[0].y, face: 0, fits: slot === 0 };
  }

  /** Does this ride have a queue line people can stand in? */
  hasQueue(id: number): boolean {
    return (this.summary?.rides.find((entry) => entry.id === id)?.queue?.length ?? 0) > 0;
  }

  /** Waiting people per ride (tests, panel). */
  queueLength(id: number): number {
    return this.queues.get(id)?.length ?? 0;
  }

  /** People sitting in the train of a ride. */
  riding(id: number): number {
    return this.walkers.reduce((sum, walker) => sum + (walker.state === "ride" && walker.ride === id ? 1 : 0), 0);
  }

  /**
   * A train is at the platform: riders get off (they react), the next ones in line board.
   * Returns how many got off and on.
   */
  dock(id: number, seats?: number): { off: number; on: number; events: CrowdEvent[] } {
    const events: CrowdEvent[] = [];
    const ride = this.summary?.rides.find((entry) => entry.id === id);
    if (!ride || ride.state !== "open") return { off: 0, on: 0, events };
    seats ??= rideSeats(ride);
    const exit = ride.queue?.[0] ?? ride.access[0];
    let off = 0;
    for (const walker of this.walkers) {
      if (walker.state !== "ride" || walker.ride !== id) continue;
      off += 1;
      const { x, y } = parkXY(exit);
      walker.x = x + 0.5;
      walker.y = y + 0.5;
      walker.route = [exit];
      walker.leg = 0;
      walker.progress = 0;
      walker.state = "buy";
      // One after the other through the gate, not all in one step.
      walker.wait = 0.2 + Math.min(4, off * 0.26) + this.random() * 0.3;
      const mood = walker.mood ?? "happy";
      events.push(this.finishRide(walker, ride, mood, ride.station[0]));
    }
    const list = this.queues.get(id) ?? [];
    let on = 0;
    while (list.length > 0 && on < seats) {
      const walker = list.shift()!;
      walker.state = "board";
      on += 1;
    }
    return { off, on, events };
  }

  /**
   * 0.163: flat rides keep boarding while the platform still has free seats, without sending the
   * current riders off. Returns how many boarded.
   */
  fillSeats(id: number): number {
    const ride = this.summary?.rides.find((entry) => entry.id === id);
    if (!ride || ride.state !== "open") return 0;
    const boarding = this.walkers.filter((walker) => walker.state === "board" && walker.ride === id).length;
    let free = rideSeats(ride) - this.riding(id) - boarding;
    const list = this.queues.get(id) ?? [];
    let on = 0;
    while (list.length > 0 && free > 0) {
      const walker = list.shift()!;
      walker.state = "board";
      on += 1;
      free -= 1;
    }
    return on;
  }

  /** Gäste: a remark that shows as a thought for a while. */
  private say(walker: Walker, text: string, icon: string, tone: "good" | "bad" | "info", seconds = 14): void {
    walker.say = { text, icon, tone, until: this.time + seconds };
  }

  private pay(walker: Walker, price: number): void {
    const paid = Math.min(walker.cash, price);
    walker.cash = Math.round((walker.cash - paid) * 100) / 100;
    walker.spent = Math.round((walker.spent + paid) * 100) / 100;
  }

  private cheer(walker: Walker, amount: number): void {
    walker.happy = Math.max(0, Math.min(100, walker.happy + amount));
  }

  /** The guest got off a ride: pays, feels something, maybe buys the Fotopunkt photo. Returns the crowd event. */
  private finishRide(walker: Walker, ride: RideSpot, mood: RideMood, tile: number): CrowdEvent {
    this.pay(walker, ride.price);
    if (mood === "thrilled") {
      this.cheer(walker, 16);
      this.say(walker, "Wow, was für eine Fahrt!", "🤩", "good");
    } else if (mood === "queasy") {
      this.cheer(walker, -9);
      walker.nausea = Math.min(100, walker.nausea + 48);
      this.say(walker, "Das war zu wild für mich …", "🤢", "bad");
    } else {
      this.cheer(walker, 8);
      this.say(walker, "Das hat Spaß gemacht!", "😀", "good");
    }
    let photo = 0;
    if (ride.photo && ride.photo > 0 && walker.cash >= ride.photo && this.random() < photoShare(ride.excitement, ride.photo)) {
      photo = ride.photo;
      this.pay(walker, photo);
      walker.photos += 1;
      this.cheer(walker, 3);
      this.say(walker, "Das Foto nehme ich mit!", "📷", "good");
    }
    return { type: "ride", ride: ride.id, tile, price: ride.price, walker: walker.id, mood, ...(photo > 0 ? { photo } : {}) };
  }

  /** Needs grow while people walk around; a bench restores energy. */
  private needs(walker: Walker, dt: number): void {
    walker.age += dt;
    walker.hunger = Math.min(100, walker.hunger + dt * 0.55);
    walker.thirst = Math.min(100, walker.thirst + dt * 0.75);
    walker.nausea = Math.max(0, walker.nausea - dt * 1.6);
    walker.bladder = Math.min(100, (walker.bladder ?? (walker.id * 13) % 40) + dt * 0.3);
    walker.energy = walker.state === "sit" ? Math.min(100, walker.energy + dt * 9) : Math.max(0, walker.energy - dt * (walker.state === "walk" ? 0.4 : 0.15));
    // Stuck in a long queue with an empty cup: it is gone by the time they get to a bin.
    if (walker.snackUntil !== undefined && this.time > walker.snackUntil + 90) walker.snack = walker.snackUntil = undefined;
    const pull = (walker.hunger > 60 ? (walker.hunger - 60) * 0.5 : 0) + (walker.thirst > 60 ? (walker.thirst - 60) * 0.5 : 0) + walker.nausea * 0.25 + (walker.energy < 20 ? 10 : 0);
    const target = Math.max(8, 86 - pull);
    walker.happy += (target - walker.happy) * Math.min(1, dt * 0.06);
  }

  /** A Schaufütterung at a habitat: up to `count` walkers on their way drop by and watch. Returns how many came. */
  attract(habitat: number, count: number): number {
    const s = this.summary;
    const spot = s?.habitats.find((entry) => entry.tile === habitat);
    if (!s || !spot) return 0;
    let came = 0;
    for (const walker of this.walkers) {
      if (came >= count) break;
      if (walker.state !== "walk" || walker.goals[0]?.kind === "exit") continue;
      if (walker.goals.some((goal) => goal.kind === "habitat" && goal.target === habitat)) continue;
      const here = parkIndex(Math.floor(walker.x), Math.floor(walker.y));
      if (!walkable(s.grid[here])) continue;
      walker.goals.unshift({ kind: "habitat", target: habitat, at: spot.access[(came + walker.id) % spot.access.length] });
      this.say(walker, "Oh, eine Schaufütterung! Da gehe ich hin.", "🍖", "good", 20);
      this.routeTo(walker, here);
      came += 1;
    }
    return came;
  }

  private mood(ride: RideSpot): RideMood {
    const roll = this.random();
    if (roll < ride.nausea / 14) return "queasy";
    if (ride.excitement >= 5.5 && roll > 0.3) return "thrilled";
    return "happy";
  }

  private pick<T>(list: T[]): T {
    return list[Math.floor(this.random() * list.length) % list.length];
  }

  private plan(): Goal[] {
    const s = this.summary!;
    const goals: Goal[] = [];
    // 0.166: Give each visitor an organic personal preference (0 = animal lover, 1 = thrill-seeker, 2 = relaxed stroller).
    const taste = Math.floor(this.random() * 3);
    const habitats = [...s.habitats];
    const looks = Math.min(habitats.length, (taste === 0 ? 3 : 2) + Math.floor(this.random() * 2));
    for (let k = 0; k < looks; k += 1) {
      const index = Math.floor(this.random() * habitats.length);
      const spot = habitats.splice(index, 1)[0];
      goals.push({ kind: "habitat", target: spot.tile, at: this.pick(spot.access) });
    }
    const add = (kind: Goal["kind"], chance: number, position = -1) => {
      const list = s.spots[kind as ParkObject] ?? [];
      if (list.length === 0 || this.random() >= chance) return;
      const spot = this.pick(list);
      if (spot.access.length === 0) return;
      const goal = { kind, target: spot.tile, at: this.pick(spot.access) };
      if (position < 0 || position >= goals.length) goals.push(goal);
      else goals.splice(position, 0, goal);
    };
    // Open rides pull people in, weighted by personal taste and current queue wait.
    for (const ride of s.rides) {
      if (ride.state !== "open" || ride.excitement <= 0 || ride.access.length === 0) continue;
      const qLen = this.queues.get(ride.id)?.length ?? 0;
      const tasteBoost = taste === 1 ? 0.16 : taste === 2 ? -0.08 : 0;
      const waitPenalty = qLen >= 8 ? 0.22 : qLen >= 5 ? 0.1 : 0;
      const chance = Math.max(0.12, Math.min(0.9, 0.25 + ride.excitement * 0.06 + tasteBoost - waitPenalty));
      if (this.random() >= chance) continue;
      const goal: Goal = { kind: "ride", ride: ride.id, target: ride.station[0], at: this.pick(ride.access) };
      goals.splice(Math.min(goals.length, 1 + Math.floor(this.random() * 2)), 0, goal);
    }
    add("drink", taste === 2 ? 0.62 : 0.48, 1);
    add("food", taste === 2 ? 0.65 : 0.52, 2);
    add("bin", 0.5, 3);
    add("bench", taste === 2 ? 0.68 : 0.38, 3);
    add("toilet", 0.15, 1);
    add("souvenir", 0.3);
    return [...this.tour(goals, this.entrance), this.exitGoal()];
  }

  /** A sensible round instead of zigzagging: mostly the next closest stop, with a little whim. */
  private tour(goals: Goal[], from: number): Goal[] {
    const rest = [...goals];
    const out: Goal[] = [];
    let at = from;
    while (rest.length > 0) {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < rest.length; i += 1) {
        // Nobody buys a balloon or looks for a bin first thing.
        const late = out.length === 0 && (rest[i]!.kind === "souvenir" || rest[i]!.kind === "bin" || rest[i]!.kind === "bench") ? 30 : 0;
        const d = tileDistance(rest[i]!.at, at) + this.random() * 7 + late;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      const [goal] = rest.splice(best, 1);
      out.push(goal!);
      at = goal!.at;
    }
    return out;
  }

  /** Nearest walkable park tile to a position (spiral search), or −1. */
  private nearestWalkable(x: number, y: number): number {
    const s = this.summary;
    if (!s) return -1;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let r = 0; r < 12; r += 1) {
      let best = -1;
      let bestD = Infinity;
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (!inPark(nx, ny)) continue;
          const i = parkIndex(nx, ny);
          if (!walkable(s.grid[i]) || s.dist[i] < 0) continue;
          const d = Math.hypot(nx + 0.5 - x, ny + 0.5 - y);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  private routeTo(walker: Walker, from: number): void {
    const goal = walker.goals[0];
    const route = goal && this.summary ? findPath(this.summary.grid, from, goal.at) : null;
    if (!route) {
      walker.goals.shift();
      if (walker.goals.length === 0) walker.state = "gone";
      walker.route = [from];
      walker.leg = 0;
      walker.progress = 0;
      return;
    }
    walker.route = route;
    walker.leg = 0;
    walker.progress = 0;
  }

  private spawn(events: CrowdEvent[], maxGroup = 3): void {
    const id = this.seq++;
    const { x, y } = parkXY(this.entrance);
    const walker: Walker = {
      id,
      x: x + 0.5,
      y: y + 0.5,
      heading: 0,
      route: [this.entrance],
      leg: 0,
      progress: 0,
      goals: this.plan(),
      state: "walk",
      wait: 0,
      faceX: x + 0.5,
      faceY: y,
      lane: (this.random() - 0.5) * 0.7,
      color: Math.floor(this.random() * 8),
      speed: 1.05 + this.random() * 0.45,
      looking: -1,
      ...(() => {
        const who = guestIdentity(this.seed, id);
        return { name: who.name, cash: who.cash, spent: 0, happy: 78, hunger: 8 + (id * 7) % 30, thirst: 5 + (id * 11) % 30, energy: 100 - (id * 5) % 25, nausea: 0, age: 0, photos: 0 };
      })(),
    };
    // An entrance price above what the park is worth: some turn around at the gate.
    if (this.entry && this.random() > Math.min(1, priceFactor(this.entry.price, this.entry.fair))) {
      walker.goals = [{ kind: "exit", target: this.entrance, at: this.entrance }, { kind: "exit", target: this.entrance, at: this.entrance }];
      walker.state = "buy";
      walker.wait = 1.6;
      walker.route = [this.entrance];
      events.push({ type: "gate", tile: this.entrance, walker: id, refused: true });
      this.walkers.push(walker);
      return;
    }
    this.routeTo(walker, this.entrance);
    this.walkers.push(walker);
    // 0.138: about one in three come as a pair, now and then three friends: same plan, same pace, side by side.
    const roll = this.random();
    const extra = Math.min(Math.max(0, maxGroup - 1), roll < 0.07 ? 2 : roll < 0.35 ? 1 : 0);
    if (extra === 0) return;
    walker.slot = 1;
    for (let k = 0; k < extra; k += 1) {
      const mate: Walker = {
        ...walker,
        id: this.seq++,
        goals: walker.goals.map((goal) => ({ ...goal })),
        route: [...walker.route],
        lane: Math.max(-0.45, Math.min(0.45, walker.lane + (k === 0 ? (walker.lane > 0 ? -0.3 : 0.3) : (walker.lane > 0 ? 0.3 : -0.3)))),
        laneNow: undefined,
        color: Math.floor(this.random() * 8),
        slot: k + 2,
        lead: walker.id,
      };
      const who = guestIdentity(this.seed, mate.id);
      Object.assign(mate, { name: who.name, cash: who.cash, hunger: 8 + (mate.id * 7) % 30, thirst: 5 + (mate.id * 11) % 30, energy: 100 - (mate.id * 5) % 25 });
      this.walkers.push(mate);
    }
  }

  /** 0.138: a companion who arrives together with the one in front waits exactly as long (they leave together). */
  private keepTogether(walker: Walker, target: number): void {
    if (walker.lead === undefined) return;
    const lead = this.walkers.find((entry) => entry.id === walker.lead);
    if (!lead || lead.state !== walker.state || lead.goals[0]?.target !== target) return;
    walker.wait = lead.wait;
  }

  /** Run the crowd for a while without effects, so an opened park is already busy. */
  prewarm(seconds: number, want: number): void {
    for (let t = 0; t < seconds; t += 0.25) this.update(0.25, want);
  }

  /** Advance by dt seconds toward `want` visitors in the park. Returns what happened. */
  update(dt: number, want: number): CrowdEvent[] {
    const events: CrowdEvent[] = [];
    const s = this.summary;
    if (!s) return events;
    this.time += dt;
    const open = s.habitats.length > 0;
    const active = this.walkers.filter((walker) => walker.state !== "gone").length;
    this.spawnIn -= dt;
    if (open && active < want && this.spawnIn <= 0) {
      this.spawn(events, want - active);
      this.spawnIn = (active < want / 2 ? 0.12 : 0.35) + this.random() * 0.4;
    }
    if (!this.external) {
      for (const ride of s.rides) {
        if (ride.state !== "open" || !ride.queue?.length) continue;
        const t = (this.dockTimer.get(ride.id) ?? 0) + dt;
        if (t >= (ride.lap ?? 20) + DOCK_SEC) {
          this.dockTimer.set(ride.id, 0);
          events.push(...this.dock(ride.id).events);
        } else this.dockTimer.set(ride.id, t);
      }
    }
    for (const walker of this.walkers) {
      if (walker.state !== "gone") this.needs(walker, dt);
      if (walker.state === "gone" || walker.state === "ride") continue;
      if (walker.state === "queue" || walker.state === "board") {
        this.shuffle(walker, dt);
        continue;
      }
      if (walker.state !== "walk") {
        walker.wait -= dt;
        if (walker.lineX !== undefined && walker.lineY !== undefined) {
          const lx = walker.lineX - walker.x;
          const ly = walker.lineY - walker.y;
          const far = Math.hypot(lx, ly);
          const go = Math.min(1, (dt * 1.2) / Math.max(far, 1e-4));
          walker.x += lx * go;
          walker.y += ly * go;
          if (go >= 1) walker.lineX = walker.lineY = undefined;
        }
        if (walker.state === "look") {
          // Subtle admiring head/body look-around toward the enclosure
          const baseYaw = Math.atan2(walker.faceX - walker.x, walker.faceY - walker.y);
          walker.heading = baseYaw + Math.sin(this.time * 1.4 + walker.id * 1.7) * 0.24;
        }
        if (walker.wait > 0) continue;
        const here = walker.route[walker.route.length - 1];
        const mateOf = walker.lead !== undefined ? this.walkers.find((entry) => entry.id === walker.lead && entry.state !== "gone") : undefined;
        if (mateOf && this.stayWithLead(walker, mateOf)) continue;
        walker.state = "walk";
        walker.looking = -1;
        walker.inside = false;
        walker.watching = false;
        walker.lineX = walker.lineY = undefined;
        if (mateOf) {
          // Together: the companions go where the one in front goes.
          walker.goals = mateOf.goals.map((goal) => ({ ...goal }));
          this.routeTo(walker, here);
          continue;
        }
        walker.lead = undefined;
        walker.goals.shift();
        if (walker.goals.length === 0) {
          walker.state = "gone";
          continue;
        }
        this.decide(walker, here);
        this.routeTo(walker, here);
        continue;
      }
      if (walker.gaze && this.time < walker.gaze.until) {
        const to = Math.atan2(walker.gaze.x - walker.x, walker.gaze.y - walker.y);
        walker.heading += Math.atan2(Math.sin(to - walker.heading), Math.cos(to - walker.heading)) * Math.min(1, dt * 6);
        continue;
      }
      let move = dt * walker.speed * this.pace(walker);
      while (move > 0 && walker.state === "walk") {
        if (walker.leg >= walker.route.length - 1) {
          this.arrive(walker, events);
          break;
        }
        const a = parkXY(walker.route[walker.leg]);
        const b = parkXY(walker.route[walker.leg + 1]);
        if (walker.leg === 0 && walker.progress === 0) {
          // Start from where they really stand (at a counter, a fence, a ride exit), not from the tile centre.
          walker.offX = walker.x - a.x - 0.5;
          walker.offY = walker.y - a.y - 0.5;
        }
        const step = Math.min(move, 1 - walker.progress);
        walker.progress += step;
        move -= step;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const desiredHeading = Math.atan2(dx, dy);
        let hDiff = desiredHeading - walker.heading;
        hDiff = Math.atan2(Math.sin(hDiff), Math.cos(hDiff));
        walker.heading += hDiff * Math.min(1, dt * 10);
        // Sideways: slight on a single path, across the whole width where tiles sit side by side,
        // plus gentle keep-right passing when encountering oncoming visitors.
        let dodge = 0;
        for (let oi = 0; oi < this.walkers.length; oi += 1) {
          const other = this.walkers[oi]!;
          if (other === walker || other.state !== "walk") continue;
          const ox = other.x - walker.x;
          const oy = other.y - walker.y;
          const dSq = ox * ox + oy * oy;
          if (dSq > 1.15 * 1.15 || dSq < 1e-4) continue;
          const ahead = ox * dx + oy * dy;
          if (ahead <= 0) continue;
          const opp = Math.sin(other.heading) * dx + Math.cos(other.heading) * dy;
          if (opp < -0.35) {
            dodge = 0.24;
            break;
          }
        }
        const side = walker.lane >= 0 ? 1 : -1;
        const wide = this.sideOpen(b.x, b.y, -dy * side, dx * side) && this.sideOpen(a.x, a.y, -dy * side, dx * side);
        // Queasy after a wild ride: they weave along instead of walking straight.
        const reel = walker.nausea > 22 ? Math.sin(this.time * 2.1 + walker.id) * 0.3 : 0;
        const want = Math.max(-0.46, Math.min(0.46, walker.lane + dodge + reel)) * (wide ? 2.7 : 1);
        const now = walker.laneNow ?? walker.lane;
        walker.laneNow = Math.abs(want) < Math.abs(now) ? want : now + (want - now) * Math.min(1, dt * 4.2);
        // The sideways offset swings round with the corner instead of flipping over.
        const lane = walker.laneNow;
        const tox = -dy * lane;
        const toy = dx * lane;
        const ox = walker.offX ?? tox;
        const oy = walker.offY ?? toy;
        const gap = Math.hypot(tox - ox, toy - oy);
        const reach = Math.max(step * 1.3, 0.001);
        const k = gap <= reach ? 1 : reach / gap;
        walker.offX = ox + (tox - ox) * k;
        walker.offY = oy + (toy - oy) * k;
        walker.x = a.x + 0.5 + dx * walker.progress + walker.offX;
        walker.y = a.y + 0.5 + dy * walker.progress + walker.offY;
        if (walker.progress >= 1) {
          walker.leg += 1;
          walker.progress = 0;
          this.passAct(walker, walker.route[walker.leg]!);
        }
      }
    }
    if (this.walkers.length > 64 && this.walkers.some((walker) => walker.state === "gone")) {
      const keep = this.walkers.filter((walker) => walker.state !== "gone");
      this.walkers.length = 0;
      this.walkers.push(...keep);
    }
    return events;
  }

  /** Something happens at (x, y): most people passing by within `reach` tiles stop once and look. Returns how many stopped. */
  gather(id: number, x: number, y: number, reach = 5): number {
    let n = 0;
    for (const walker of this.walkers) {
      if (walker.state !== "walk" || walker.inside || walker.gaze?.id === id || (walker.id * 7 + id) % 10 > 7) continue;
      const d = Math.hypot(walker.x - x, walker.y - y);
      if (d > reach || d < 1.2) continue;
      // Not everybody at the same distance: some only stop when they are close.
      if (d > 1.7 + ((walker.id * 13) % 10) * reach * 0.075) continue;
      walker.gaze = { id, x, y, until: this.time + 6 + (walker.id % 7) };
      this.say(walker, walker.id % 3 === 0 ? "Hört auf, ihr zwei!" : walker.id % 3 === 1 ? "Was ist denn da los?" : "Oh je, eine Prügelei!", "👀", "info", 8);
      n += 1;
    }
    return n;
  }

  /** A companion waits as long as the one in front is busy (still on the ride, in the toilet, at the counter). */
  private stayWithLead(walker: Walker, lead: Walker): boolean {
    const goal = walker.goals[0];
    if (!goal || lead.goals[0]?.target !== goal.target || lead.goals[0]?.kind !== goal.kind) return false;
    if (lead.state === "queue" || lead.state === "board" || lead.state === "ride" || lead.state === "walk" || lead.wait > 0) {
      if (walker.state === "buy" && goal?.kind === "ride") walker.state = "look";
      walker.inside = false;
      walker.wait = 0.5;
      return true;
    }
    return false;
  }

  /** What next? Pressing needs come first, then the plan — and a good or bad day changes the plan. */
  private decide(walker: Walker, here: number): void {
    const s = this.summary!;
    const next = walker.goals[0]!;
    const insert = (kind: "food" | "drink" | "bench" | "toilet" | "bin", reach = 99): boolean => {
      if (next.kind === kind) return true;
      const spot = this.nearSpot(s.spots[kind], here, reach);
      if (!spot) return false;
      walker.goals.unshift({ kind, target: spot.tile, at: this.quiet(spot.access) });
      return true;
    };
    if (walker.snack !== undefined && walker.snackUntil !== undefined && this.time > walker.snackUntil) {
      // Finished: the empty cup goes into the next bin (or back into the bag).
      if (insert("bin", 32)) return;
      walker.snack = undefined;
      walker.snackUntil = undefined;
    }
    if (next.kind === "exit") {
      if (this.rain || walker.happy < 70 || walker.energy < 35 || walker.cash < 12 || this.random() > 0.45) return;
      walker.goals = this.tour(this.plan().filter((goal) => goal.kind !== "exit").slice(0, 3), here).concat(this.exitGoal());
      this.say(walker, "Hier ist es so schön, noch eine Runde!", "😄", "good");
      return;
    }
    if (walker.happy < 26) {
      walker.goals = [this.exitGoal()];
      this.say(walker, "Mir reicht es. Ich gehe nach Hause.", "😠", "bad");
      return;
    }
    if (walker.nausea > 50 && !this.rain && insert("bench", 24)) return;
    if ((walker.bladder ?? 0) > 70 && insert("toilet")) return;
    if (walker.hunger > 64 && insert("food")) return;
    if (walker.thirst > 62 && insert("drink")) return;
    // Something to eat in the hand and a bench close by: sit down with it.
    if (walker.snack === 0 && !this.rain && walker.id % 5 < 3 && walker.energy < 92 && insert("bench", 12)) return;
    if (walker.energy < 38 && !this.rain && insert("bench")) return;
    if (next.kind === "ride" && next.ride !== undefined && (this.queues.get(next.ride)?.length ?? 0) >= 8) {
      const alt = s.rides.find((ride) => ride.state === "open" && ride.id !== next.ride && ride.access.length > 0 && (this.queues.get(ride.id)?.length ?? 0) <= 3);
      if (alt && this.random() < 0.45) walker.goals[0] = { kind: "ride", ride: alt.id, target: alt.station[0], at: this.pick(alt.access) };
      return;
    }
    if (next.kind === "habitat") {
      const spot = s.habitats.find((entry) => entry.tile === next.target);
      if (spot) next.at = this.quiet(spot.access);
    }
  }

  /** At the next tile of the way: does an entertainer nearby catch the eye? */
  private passAct(walker: Walker, tile: number): void {
    if (this.acts.length === 0 || this.rain || walker.lead !== undefined || walker.goals[0]?.kind === "exit") return;
    for (const act of this.acts) {
      if (act.tile === walker.seenAct || act.tile === tile || tileDistance(act.tile, tile) > 3) continue;
      walker.seenAct = act.tile;
      if (this.random() > 0.55) return;
      const secs = 6 + this.random() * 6;
      const group = this.walkers.filter((other) => other === walker || (other.lead === walker.id && other.state === "walk" && tileDistance(parkIndex(Math.floor(other.x), Math.floor(other.y)), tile) <= 2));
      for (const one of group) {
        if (one !== walker) {
          const at = parkIndex(Math.floor(one.x), Math.floor(one.y));
          if (!walkable(this.summary!.grid[at])) continue;
          one.route = [at];
        } else one.route = [tile];
        const spot = parkXY(act.tile);
        one.goals.unshift({ kind: "act", target: act.tile, at: one.route[0]! });
        one.leg = 0;
        one.progress = 0;
        one.state = "look";
        one.watching = true;
        one.looking = -1;
        one.wait = secs;
        one.faceX = spot.x + 0.5;
        one.faceY = spot.y + 0.5;
        this.cheer(one, 5);
        this.say(one, act.kind === "mascot" ? "Schau mal, das Maskottchen!" : "Der kann ja was!", act.kind === "mascot" ? "🧸" : "🎭", "good");
      }
      return;
    }
  }

  /** Walking pace right now: hurry in the rain, drag along when sick or tired, keep together as a group. */
  private pace(walker: Walker): number {
    let k = this.rain ? 1.18 : 1;
    if (walker.nausea > 22) k *= 0.62;
    else if (walker.energy < 15) k *= 0.82;
    if (walker.lead === undefined) return k;
    const lead = this.walkers.find((entry) => entry.id === walker.lead);
    if (!lead || lead.state !== "walk" || lead.goals[0]?.target !== walker.goals[0]?.target) return k;
    const mine = walker.route.length - walker.leg - walker.progress;
    const theirs = lead.route.length - lead.leg - lead.progress;
    return k * Math.max(0.55, Math.min(1.5, 1 + (mine - theirs) * 0.45));
  }

  /** Is the tile next to (x, y) in direction (sx, sy) a walkable one? */
  private sideOpen(x: number, y: number, sx: number, sy: number): boolean {
    const nx = x + Math.sign(sx);
    const ny = y + Math.sign(sy);
    return inPark(nx, ny) && walkable(this.summary!.grid[parkIndex(nx, ny)]);
  }

  /** Queue walkers step toward their place in line; boarding ones toward the train. */
  private shuffle(walker: Walker, dt: number): void {
    const ride = this.summary?.rides.find((entry) => entry.id === walker.ride);
    if (!ride) return;
    let tx: number;
    let ty: number;
    let face: number | null = null;
    if (walker.state === "board") {
      const mid = parkXY(ride.station[Math.floor(ride.station.length / 2)]);
      tx = mid.x + 0.5;
      ty = mid.y + 0.5;
    } else {
      const slot = this.queues.get(ride.id)?.indexOf(walker) ?? 0;
      const at = this.queuePoint(ride.queue ?? [], Math.max(0, slot));
      tx = at.x;
      ty = at.y;
      face = at.face;
    }
    const dx = tx - walker.x;
    const dy = ty - walker.y;
    const dist = Math.hypot(dx, dy);
    const step = dt * (walker.state === "board" ? 1.7 : 1.3);
    if (dist <= step) {
      walker.x = tx;
      walker.y = ty;
      if (walker.state === "board") {
        walker.state = "ride";
        walker.mood = this.mood(ride);
      } else if (face !== null) walker.heading = face;
      return;
    }
    walker.x += (dx / dist) * step;
    walker.y += (dy / dist) * step;
    walker.heading = Math.atan2(dx, dy);
  }

  private arrive(walker: Walker, events: CrowdEvent[]): void {
    const goal = walker.goals[0];
    if (!goal || goal.kind === "exit") {
      walker.state = "gone";
      return;
    }
    const target = goal.kind === "habitat" ? { x: parkXY(goal.target).x + HABITAT_TILES / 2, y: parkXY(goal.target).y + HABITAT_TILES / 2 } : { x: parkXY(goal.target).x + 0.5, y: parkXY(goal.target).y + 0.5 };
    walker.faceX = target.x;
    walker.faceY = target.y;
    walker.heading = Math.atan2(target.x - walker.x, target.y - walker.y);
    if (goal.kind === "habitat") {
      walker.state = "look";
      walker.wait = 3.5 + this.random() * 4.5;
      this.keepTogether(walker, goal.target);
      walker.looking = goal.target;
      const love = this.random() < 0.45;
      this.cheer(walker, love ? 6 : 2);
      if (love) {
        this.say(walker, "Die Tiere sind so süß!", "😍", "good");
        walker.wait += 2.5;
        if (walker.id % 3 !== 0) walker.snapUntil = this.time + 2.6;
      }
      events.push({ type: "look", habitat: goal.target, walker: walker.id, love });
    } else if (goal.kind === "food" || goal.kind === "drink" || goal.kind === "souvenir") {
      walker.state = "buy";
      // Others already at the counter: wait a little behind them (a short visible line).
      const ahead = Math.min(4, this.walkers.filter((other) => other !== walker && other.state === "buy" && other.goals[0]?.target === goal.target && other.goals[0]?.kind === goal.kind).length);
      walker.wait = 1.2 + this.random() + ahead * 0.7;
      const back = (walker.heading ?? 0) + Math.PI;
      const qx = walker.x + Math.sin(back) * 0.36 * ahead;
      const qy = walker.y + Math.cos(back) * 0.36 * ahead;
      if (this.summary && walkable(this.summary.grid[parkIndex(Math.floor(qx), Math.floor(qy))])) {
        walker.lineX = qx;
        walker.lineY = qy;
      }
      const price = standPrice(this.prices, goal.target, goal.kind);
      // Too expensive (or the purse is empty): they look at the board and walk on.
      const broke = walker.cash < price;
      const refused = this.random() > Math.min(1, priceFactor(price, PARK_INFO[goal.kind].price)) || broke;
      if (refused) {
        walker.wait = 0.9;
        this.cheer(walker, -5);
        this.say(walker, broke ? "Dafür reicht mein Geld nicht." : "Das ist mir zu teuer!", broke ? "💸" : "😠", "bad");
      } else {
        this.pay(walker, price);
        if (goal.kind === "food") {
          walker.hunger = Math.max(0, walker.hunger - 65);
          walker.snack = 0;
          walker.snackUntil = this.time + 24 + this.random() * 16;
          this.say(walker, "Lecker, das hat gut getan!", "🍟", "good");
        } else if (goal.kind === "drink") {
          walker.thirst = Math.max(0, walker.thirst - 70);
          walker.snack = 1;
          walker.snackUntil = this.time + 20 + this.random() * 14;
          walker.bladder = Math.min(100, (walker.bladder ?? 0) + 34);
          this.say(walker, "Das war erfrischend!", "🥤", "good");
        } else {
          this.cheer(walker, 7);
          if (walker.balloon === undefined) walker.balloon = (walker.id * 7 + Math.floor(this.time * 3)) % 5;
          this.say(walker, walker.id % 2 === 0 ? "Ein toller Luftballon!" : "Ein schönes Andenken!", "🧸", "good");
        }
      }
      events.push({ type: "buy", kind: goal.kind, tile: goal.target, price, walker: walker.id, ...(refused ? { refused } : {}) });
    } else if (goal.kind === "ride") {
      const ride = this.summary?.rides.find((entry) => entry.id === goal.ride);
      walker.state = "buy";
      if (!ride) {
        walker.wait = 0.5;
        return;
      }
      const fair = rideFair(ride.excitement);
      const broke = walker.cash < ride.price;
      const tooPricey = this.random() > Math.min(1, priceFactor(ride.price, fair)) || broke;
      if (tooPricey) {
        walker.wait = 1;
        this.cheer(walker, -6);
        this.say(walker, broke ? "Für die Bahn reicht mein Geld nicht." : "Die Fahrkarte ist mir zu teuer.", broke ? "💸" : "😠", "bad");
        events.push({ type: "ride", ride: ride.id, tile: goal.target, price: 0, walker: walker.id, mood: "pricey" });
        return;
      }
      const line = ride.queue ?? [];
      if (line.length > 0) {
        // Join the line (a full line means walking on).
        const list = this.queues.get(ride.id) ?? [];
        this.queues.set(ride.id, list);
        if (this.queuePoint(line, list.length).fits) {
          walker.state = "queue";
          walker.ride = ride.id;
          list.push(walker);
          return;
        }
        walker.wait = 0.4;
        return;
      }
      // No queue line: wait a moment at the station and ride.
      walker.wait = 3 + this.random() * 2.5;
      events.push(this.finishRide(walker, ride, this.mood(ride), goal.target));
    } else if (goal.kind === "bench") {
      walker.state = "sit";
      walker.wait = 4 + this.random() * 4;
      walker.energy = Math.min(100, walker.energy + 38);
      this.keepTogether(walker, goal.target);
      this.cheer(walker, 4);
      events.push({ type: "sit", tile: goal.target, walker: walker.id });
    } else {
      walker.state = "buy";
      walker.wait = 0.9;
      walker.toss = undefined;
      if (goal.kind === "bin") {
        walker.toss = goal.target;
        walker.tossed = walker.snack;
        walker.wait = TOSS_SEC;
        walker.snack = undefined;
        walker.snackUntil = undefined;
      } else if (goal.kind === "toilet") {
        walker.inside = true;
        walker.wait = 4 + this.random() * 4;
        walker.bladder = 0;
        this.cheer(walker, 3);
      }
    }
  }
}
