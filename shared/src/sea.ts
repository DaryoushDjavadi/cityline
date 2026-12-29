/**
 * 0.139: Forschungsboote und Tauchen. Boats are built at a harbour, sail on water cells (BFS path,
 * string-pulled), stop, and a diver goes down next to the boat. Catches and finds go into the boat's
 * hold and are sold at a harbour; the city keeps a shared collection book. Everything that changes
 * money or the shared world (boats, hold, taken treasure, book) is server-authoritative; fish swimming
 * around is client-side scenery seeded from the same deterministic spots.
 */
import { SEA_ANIMALS, photoValue, type AnimalPhotos, type SeaAnimalKind } from "./seaAnimals.ts";
import type { ApplyResult, CityState } from "./types.ts";
import { CELL_SIZE, cellToWorld } from "./grid.ts";
import { findSurfSpots, reefDepthAt, surfLocalToWorld } from "./surf.ts";

// Plain numbers on purpose (types.ts → progressState.ts → sea.ts would be an import cycle at runtime).
const HARBOR = 11;
const WATER = 1;
const SEAWORLD = 45;

export const BOAT_COST = 5000;
/** Build time in sim ticks (2 ticks ≈ 1 s at 1×). */
export const BOAT_BUILD_TICKS = 16;
export const BOATS_PER_HARBOR = 2;
export const BOATS_MAX = 6;
export const HOLD_MAX = 12;
/** World units per tick while sailing (≈ 1.4 cells per second at 1×). */
export const BOAT_SPEED = 7;
/** Taken treasure comes back after about 10 minutes (1×). */
export const TREASURE_RESPAWN = 1200;
/** A diver may surface this far (world units) from the boat; treasure must be within it. */
export const DIVE_RADIUS = 120;
/** Reward for chasing off the sea monster. */
export const MONSTER_BOUNTY = 150;
/** So many fish live in the aquarium of the Meereswelt. */
export const TANK_MAX = 24;
/** Sell at a harbour when the boat is within this many world units of it. */
export const SELL_RANGE = 34;

export interface ResearchBoat {
  id: number;
  /** Player who built it (shown on the boat). */
  owner: string;
  /** Harbour cell it belongs to. */
  home: number;
  x: number;
  z: number;
  heading: number;
  /** Remaining waypoints in world units (x, z pairs). */
  path: number[];
  readyAt: number;
  /** Catches and finds (species / find ids) waiting to be sold. */
  hold: string[];
  /** Names of the players diving from this boat right now. */
  divers: string[];
  lastCatch: number;
  /** Tick of the last reward for chasing off the monster here. */
  lastBounty: number;
}

/** A fish in the aquarium of the Meereswelt. */
export interface TankFish {
  id: number;
  species: string;
  /** Who kept it. */
  by: string;
}

export interface SeaState {
  seq: number;
  boats: ResearchBoat[];
  /** Treasure id → tick when it is back. */
  taken: Record<string, number>;
  /** Collection book: species / find kind → how many the city ever brought up. */
  book: Record<string, number>;
  /** Fish that were kept: they live in the aquarium of the Meereswelt. */
  tank: TankFish[];
  /** Money earned from the sea so far. */
  earned: number;
  /** Photos of dolphins, whales and manatees: how many, and when the last one was paid. */
  photos?: AnimalPhotos;
}

export type SeaOp =
  | { op: "build"; harbor: number; who: string }
  | { op: "move"; boat: number; x: number; z: number }
  | { op: "home"; boat: number }
  | { op: "dive"; boat: number; who: string; on: boolean }
  /** `into`: whoever dives along at a friend's boat fills the hold of the own one. */
  | { op: "catch"; boat: number; species: string; into?: number }
  | { op: "bounty"; boat: number }
  | { op: "find"; boat: number; id: string; into?: number }
  | { op: "sell"; boat: number }
  | { op: "keep"; boat: number; species: string[]; who: string }
  | { op: "untank"; fish: number }
  | { op: "scrap"; boat: number }
  | { op: "photo"; kind: SeaAnimalKind };

// ------------------------------------------------------------------ species & finds

export type Band = "shallow" | "mid" | "deep";

export interface Species {
  id: string;
  name: string;
  band: Band;
  price: number;
  /** Body length in world units. */
  size: number;
  /** Body colour, belly / stripe colour. */
  color: number;
  accent: number;
  /** Swims in schools of this size range. */
  school: [number, number];
  /** Fast fish flee harder (and are harder to hit). */
  speed: number;
  blurb: string;
  /** Lives only on the surf reefs. */
  reef?: boolean;
}

export const SEA_SPECIES: readonly Species[] = [
  { id: "sardine", name: "Sardine", band: "shallow", price: 12, size: 0.32, color: 0x7d9db4, accent: 0xd8e6ee, school: [10, 16], speed: 1.3, blurb: "Silbern, in großen Schwärmen knapp unter der Oberfläche." },
  { id: "doktor", name: "Doktorfisch", band: "shallow", price: 45, size: 0.45, color: 0x2f6fd0, accent: 0xf2c94c, school: [3, 6], speed: 1.0, blurb: "Leuchtend blau, knabbert Algen an Steinen und Korallen." },
  { id: "clown", name: "Clownfisch", band: "shallow", price: 38, size: 0.3, color: 0xf0782a, accent: 0xffffff, school: [2, 4], speed: 0.8, blurb: "Bleibt nah an Korallen und Seegras." },
  { id: "papagei", name: "Papageifisch", band: "shallow", price: 70, size: 0.7, color: 0x35b59a, accent: 0xe86fa8, school: [1, 3], speed: 0.9, blurb: "Kräftiger Schnabel, frisst Korallenkalk." },
  { id: "makrele", name: "Makrele", band: "mid", price: 28, size: 0.55, color: 0x3d6f73, accent: 0xc9d8d4, school: [8, 14], speed: 1.4, blurb: "Schnelle Schwärme im offenen Wasser." },
  { id: "dorade", name: "Dorade", band: "mid", price: 60, size: 0.6, color: 0xa9b3b8, accent: 0xe8c25a, school: [3, 6], speed: 1.0, blurb: "Goldenes Band zwischen den Augen." },
  { id: "zackenbarsch", name: "Zackenbarsch", band: "mid", price: 130, size: 1.1, color: 0x7a5a3c, accent: 0xc9a36a, school: [1, 2], speed: 0.6, blurb: "Groß und neugierig, wohnt zwischen Felsen." },
  { id: "rochen", name: "Rochen", band: "mid", price: 160, size: 1.4, color: 0x5c6670, accent: 0xd9d4c4, school: [1, 1], speed: 0.7, blurb: "Gleitet flach über den Sand." },
  { id: "kabeljau", name: "Kabeljau", band: "deep", price: 95, size: 0.95, color: 0x6e7f5a, accent: 0xdedccb, school: [2, 5], speed: 0.8, blurb: "Kühles, tiefes Wasser." },
  { id: "thunfisch", name: "Thunfisch", band: "deep", price: 240, size: 1.5, color: 0x24395a, accent: 0xc8d2da, school: [3, 5], speed: 1.6, blurb: "Der Schnellste im Meer. Schwer zu treffen." },
  { id: "seeteufel", name: "Seeteufel", band: "deep", price: 190, size: 1.0, color: 0x5a4a3a, accent: 0x8f7a5e, school: [1, 1], speed: 0.5, blurb: "Liegt getarnt am Grund des Wracks." },
  { id: "barrakuda", name: "Barrakuda", band: "shallow", price: 145, size: 1.25, color: 0x8fa3ab, accent: 0xe6eef0, school: [3, 5], speed: 1.7, blurb: "Steht wie ein Pfeil unter der Brandung am Surfriff.", reef: true },
  { id: "napoleon", name: "Napoleonfisch", band: "shallow", price: 340, size: 1.7, color: 0x2c8f8b, accent: 0xb7e06a, school: [1, 1], speed: 0.8, blurb: "Der König vom Surfriff. Zieht kräftig an der Leine.", reef: true },
];

export type FindKind = "amphore" | "truhe" | "glocke" | "perle" | "longboard";

export const FINDS: Record<FindKind, { name: string; price: number; blurb: string }> = {
  amphore: { name: "Amphore", price: 420, blurb: "Alte Tonkrüge, oft zwischen Felsen im flachen Wasser." },
  truhe: { name: "Schatztruhe", price: 1600, blurb: "Eisenbeschlagen, mit Münzen. Liegt gern in der Tiefe." },
  glocke: { name: "Schiffsglocke", price: 3200, blurb: "Hängt noch am Wrack. Ein Stück Inselgeschichte." },
  perle: { name: "Schwarze Perle", price: 2400, blurb: "Steckt in einer Riesenmuschel am Surfriff, direkt unter der Brandung." },
  longboard: { name: "Verlorenes Longboard", price: 5200, blurb: "Balsaholz von 1961. Eine Welle hat es genommen, das Riff hat es behalten." },
};

export const speciesById = (id: string): Species | undefined => SEA_SPECIES.find((entry) => entry.id === id);

export function itemPrice(id: string): number {
  const fish = speciesById(id);
  if (fish) return fish.price;
  const find = FINDS[id as FindKind];
  return find ? find.price : 0;
}

export function itemName(id: string): string {
  return speciesById(id)?.name ?? FINDS[id as FindKind]?.name ?? id;
}

export interface Harpoon {
  /** Fish the city has to catch for it. */
  at: number;
  name: string;
  /** Seconds until the next shot. */
  reload: number;
  /** World units the spear flies, and how fast. */
  range: number;
  speed: number;
  /** Big fish come in this much faster, the line holds this much better. */
  reel: number;
  /** Hits it counts for on the sea monster. */
  power: number;
  gain: string;
}

/** Better harpoons for a city that catches fish. */
export const HARPOONS: readonly Harpoon[] = [
  { at: 0, name: "Harpune", reload: 0.65, range: 18, speed: 44, reel: 1, power: 1, gain: "" },
  { at: 10, name: "Stahlharpune", reload: 0.5, range: 21, speed: 52, reel: 1.25, power: 1, gain: "Lädt schneller und trifft weiter." },
  { at: 30, name: "Doppelharpune", reload: 0.36, range: 25, speed: 60, reel: 1.6, power: 2, gain: "Mehr Wucht: Große Fische geben schneller auf." },
  { at: 75, name: "Goldharpune", reload: 0.22, range: 30, speed: 70, reel: 2.2, power: 2, gain: "Lädt fast sofort und trifft am weitesten." },
];

/** All fish the city ever caught (finds don't count). */
export function fishCaught(city: CityState): number {
  const book = city.progress?.sea?.book ?? {};
  return SEA_SPECIES.reduce((sum, species) => sum + (book[species.id] ?? 0), 0);
}

/** Level of the city's harpoon, 0 … HARPOONS.length − 1. */
export function harpoonLevel(caught: number): number {
  let level = 0;
  while (level + 1 < HARPOONS.length && caught >= HARPOONS[level + 1]!.at) level += 1;
  return level;
}

/** Hold for what is found while diving at `boat`: the diver's own boat, or this one if they have none. */
function holdFor(city: CityState, sea: SeaState, boat: ResearchBoat, into: number | undefined): string[] {
  const own = into === undefined ? undefined : sea.boats.find((entry) => entry.id === into);
  return own && boatReady(city, own) ? own.hold : boat.hold;
}

export const hasSeaworld = (city: CityState): boolean => city.services.includes(SEAWORLD);

/** The Meereswelt opens once the city knows this many kinds of fish. */
export const SEAWORLD_SPECIES = 4;

export function speciesCaught(city: CityState): number {
  const book = city.progress?.sea?.book ?? {};
  return SEA_SPECIES.filter((species) => (book[species.id] ?? 0) > 0).length;
}

/** Tickets sold every 2 s: people come for variety. */
export function seaworldIncome(city: CityState): number {
  const tank = city.progress?.sea?.tank;
  if (!tank || tank.length === 0 || !hasSeaworld(city)) return 0;
  return new Set(tank.map((fish) => fish.species)).size * 12 + tank.length * 2;
}

// ------------------------------------------------------------------ geometry

/** Distance to the nearest land per water cell (in cells, 1 = right at the shore); 0 on land. */
export function shoreDistance(city: CityState): Uint8Array {
  const count = city.width * city.height;
  const out = new Uint8Array(count);
  const queue: number[] = [];
  for (let index = 0; index < count; index += 1) {
    if (city.terrain[index] !== WATER) continue;
    const x = index % city.width;
    const y = (index / city.width) | 0;
    let shore = false;
    for (let dy = -1; dy <= 1 && !shore; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        if (city.terrain[ny * city.width + nx] !== WATER) {
          shore = true;
          break;
        }
      }
    }
    if (shore) {
      out[index] = 1;
      queue.push(index);
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head]!;
    const x = index % city.width;
    const y = (index / city.width) | 0;
    const next = out[index]! + 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const n = ny * city.width + nx;
      if (city.terrain[n] !== WATER || out[n] !== 0) continue;
      out[n] = Math.min(250, next);
      queue.push(n);
    }
  }
  // Water touching the map edge is open sea: treat it as deep.
  for (let index = 0; index < count; index += 1) {
    if (city.terrain[index] !== WATER) continue;
    const x = index % city.width;
    const y = (index / city.width) | 0;
    const edge = Math.min(x, y, city.width - 1 - x, city.height - 1 - y);
    if (edge < 3) out[index] = Math.max(out[index]!, 5 + (3 - edge) * 2);
  }
  return out;
}

/** Seabed depth (world units below the surface) for a shore distance. */
export function depthFor(shore: number): number {
  if (shore <= 0) return 0;
  return Math.min(17, 2.2 + (shore - 1) * 2.6);
}

export function bandFor(depth: number): Band {
  return depth < 5 ? "shallow" : depth < 9.5 ? "mid" : "deep";
}

function isWaterAt(city: CityState, x: number, z: number): boolean {
  const cx = Math.floor(x / CELL_SIZE + city.width / 2);
  const cy = Math.floor(z / CELL_SIZE + city.height / 2);
  if (cx < 0 || cy < 0 || cx >= city.width || cy >= city.height) return false;
  return city.terrain[cy * city.width + cx] === WATER;
}

/** Water cell under a world point, or −1. */
export function waterCellAt(city: CityState, x: number, z: number): number {
  const cx = Math.floor(x / CELL_SIZE + city.width / 2);
  const cy = Math.floor(z / CELL_SIZE + city.height / 2);
  if (cx < 0 || cy < 0 || cx >= city.width || cy >= city.height) return -1;
  const index = cy * city.width + cx;
  return city.terrain[index] === WATER ? index : -1;
}

/** World center of a grid cell. */
function waterCellWorld(city: CityState, index: number): { x: number; z: number } {
  const cx = index % city.width;
  const cy = (index / city.width) | 0;
  return {
    x: (cx + 0.5 - city.width / 2) * CELL_SIZE,
    z: (cy + 0.5 - city.height / 2) * CELL_SIZE,
  };
}

/** Find the nearest WATER cell around grid coords (cx, cy) within maxRadius cells, or -1. */
export function nearestWaterCell(city: CityState, cx: number, cy: number, maxRadius: number): number {
  const baseX = Math.max(0, Math.min(city.width - 1, cx));
  const baseY = Math.max(0, Math.min(city.height - 1, cy));
  const direct = baseY * city.width + baseX;
  if (city.terrain[direct] === WATER) return direct;
  let best = -1;
  let bestDist2 = Infinity;
  for (let r = 1; r <= maxRadius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = baseX + dx;
        const ny = baseY + dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        const idx = ny * city.width + nx;
        if (city.terrain[idx] !== WATER) continue;
        const d2 = (nx - cx) * (nx - cx) + (ny - cy) * (ny - cy);
        if (d2 < bestDist2) {
          bestDist2 = d2;
          best = idx;
        }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

/**
 * 0.177: Resolve a water tap target for research boat movement.
 * - Direct WATER cell inside the 64×64 grid -> exact (x, z).
 * - Outside the 64×64 grid (visible open sea beyond the map border) -> clamped to the nearest WATER edge cell.
 * - Just across the shoreline/harbor rim (within 0.65 cells of a WATER cell) -> snapped to that WATER cell.
 * - Real land tap inside the map -> null (closes the boat panel so normal inspect works).
 */
export function clampSeaTarget(city: CityState, x: number, z: number): { x: number; z: number; cell: number; clamped: boolean } | null {
  const fx = x / CELL_SIZE + city.width / 2;
  const fy = z / CELL_SIZE + city.height / 2;
  const cx = Math.floor(fx);
  const cy = Math.floor(fy);
  const outside = cx < 0 || cy < 0 || cx >= city.width || cy >= city.height;
  if (!outside) {
    const idx = cy * city.width + cx;
    if (city.terrain[idx] === WATER) return { x, z, cell: idx, clamped: false };
    // Allow slight shoreline/pier tolerance (0.65 cell from an adjacent WATER cell center)
    let best = -1;
    let bestDist = Infinity;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        const nIdx = ny * city.width + nx;
        if (city.terrain[nIdx] !== WATER) continue;
        const d = Math.hypot(fx - (nx + 0.5), fy - (ny + 0.5));
        if (d <= 0.95 && d < bestDist) {
          bestDist = d;
          best = nIdx;
        }
      }
    }
    if (best >= 0) {
      const pos = waterCellWorld(city, best);
      return { x: pos.x, z: pos.z, cell: best, clamped: true };
    }
    return null;
  }
  const edge = nearestWaterCell(city, cx, cy, 10);
  if (edge < 0) return null;
  const pos = waterCellWorld(city, edge);
  return { x: pos.x, z: pos.z, cell: edge, clamped: true };
}

/** Straight segment stays on water (sampled every 2.5 units, with a little side clearance). */
export function clearWater(city: CityState, x0: number, z0: number, x1: number, z1: number): boolean {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(1, Math.ceil(len / 2.5));
  const nx = len > 0 ? -(z1 - z0) / len : 0;
  const nz = len > 0 ? (x1 - x0) / len : 0;
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const px = x0 + (x1 - x0) * t;
    const pz = z0 + (z1 - z0) * t;
    if (!isWaterAt(city, px, pz) || !isWaterAt(city, px + nx * 2, pz + nz * 2) || !isWaterAt(city, px - nx * 2, pz - nz * 2)) return false;
  }
  return true;
}

/** Water path from a world point to a world point: BFS over water cells, then string-pulled. Null = unreachable. */
export function waterPath(city: CityState, fromX: number, fromZ: number, toX: number, toZ: number): number[] | null {
  let start = waterCellAt(city, fromX, fromZ);
  if (start < 0) {
    const scx = Math.floor(fromX / CELL_SIZE + city.width / 2);
    const scy = Math.floor(fromZ / CELL_SIZE + city.height / 2);
    start = nearestWaterCell(city, scx, scy, 3);
  }
  let goal = waterCellAt(city, toX, toZ);
  let gx = toX;
  let gz = toZ;
  if (goal < 0) {
    const gcx = Math.floor(toX / CELL_SIZE + city.width / 2);
    const gcy = Math.floor(toZ / CELL_SIZE + city.height / 2);
    goal = nearestWaterCell(city, gcx, gcy, 2);
    if (goal >= 0) {
      const pos = waterCellWorld(city, goal);
      gx = pos.x;
      gz = pos.z;
    }
  }
  if (start < 0 || goal < 0) return null;
  if (start === goal) return [gx, gz];
  const count = city.width * city.height;
  const prev = new Int32Array(count).fill(-1);
  prev[start] = start;
  const queue = [start];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  let found = false;
  for (let head = 0; head < queue.length && !found; head += 1) {
    const index = queue[head]!;
    const x = index % city.width;
    const y = (index / city.width) | 0;
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const n = ny * city.width + nx;
      if (prev[n] !== -1 || city.terrain[n] !== WATER) continue;
      // Diagonals only when both sides are water (no corner cutting through land).
      if (dx !== 0 && dy !== 0 && (city.terrain[y * city.width + nx] !== WATER || city.terrain[ny * city.width + x] !== WATER)) continue;
      prev[n] = index;
      if (n === goal) {
        found = true;
        break;
      }
      queue.push(n);
    }
  }
  if (!found) return null;
  const cells: number[] = [];
  for (let at = goal; at !== start; at = prev[at]!) cells.push(at);
  cells.reverse();
  const points: [number, number][] = cells.map((index) => {
    const world = cellToWorld(city, index % city.width, (index / city.width) | 0);
    return [world.x, world.z];
  });
  points[points.length - 1] = [toX, toZ];
  // String pulling: skip waypoints while the straight line stays on water.
  const out: number[] = [];
  let ax = fromX;
  let az = fromZ;
  let i = 0;
  while (i < points.length) {
    let far = i;
    for (let j = points.length - 1; j > i; j -= 1) {
      if (clearWater(city, ax, az, points[j]![0], points[j]![1])) {
        far = j;
        break;
      }
    }
    out.push(points[far]![0], points[far]![1]);
    ax = points[far]![0];
    az = points[far]![1];
    i = far + 1;
  }
  return out;
}

// ------------------------------------------------------------------ deterministic spots

export interface FishSpot {
  x: number;
  z: number;
  species: string;
  count: number;
  depth: number;
}

export interface TreasureSpot {
  id: string;
  kind: FindKind;
  x: number;
  z: number;
  depth: number;
  /** Wrecks carry the bell; their chest lies beside them. */
  wreck?: boolean;
  heading: number;
}

export interface SeaSpots {
  fish: FishSpot[];
  treasure: TreasureSpot[];
  wrecks: { x: number; z: number; heading: number; depth: number }[];
  shore: Uint8Array;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const spotCache = new WeakMap<CityState, { sig: number; spots: SeaSpots }>();

function waterSignature(city: CityState): number {
  let sig = city.width * 131 + city.height;
  for (let index = 0; index < city.terrain.length; index += 1) {
    if (city.terrain[index] === WATER) sig = (Math.imul(sig, 31) + index) | 0;
  }
  return sig;
}

/** Fish schools, treasure and wrecks for this map (same on every client and the server). */
export function seaSpots(city: CityState): SeaSpots {
  const sig = waterSignature(city);
  const cached = spotCache.get(city);
  if (cached && cached.sig === sig) return cached.spots;
  const shore = shoreDistance(city);
  const rand = mulberry(((city.gen?.seed ?? 7) * 2654435761) ^ sig);
  const water: number[] = [];
  for (let index = 0; index < shore.length; index += 1) if (shore[index]! > 0) water.push(index);
  const at = (index: number, jitter = 0.6) => {
    const world = cellToWorld(city, index % city.width, (index / city.width) | 0);
    return { x: world.x + (rand() - 0.5) * CELL_SIZE * jitter, z: world.z + (rand() - 0.5) * CELL_SIZE * jitter };
  };
  const pick = (list: number[]) => list[Math.floor(rand() * list.length)]!;
  const fish: FishSpot[] = [];
  const treasure: TreasureSpot[] = [];
  const wrecks: SeaSpots["wrecks"] = [];
  if (water.length > 0) {
    const deep = water.filter((index) => shore[index]! >= 4);
    const mid = water.filter((index) => shore[index]! >= 2 && shore[index]! <= 4);
    const shallow = water.filter((index) => shore[index]! <= 2);
    // Wrecks: on deeper sand, away from each other.
    const wreckCount = Math.min(3, Math.max(deep.length > 0 ? 1 : 0, Math.floor(water.length / 260)));
    for (let k = 0; k < wreckCount && deep.length > 0; k += 1) {
      for (let tries = 0; tries < 20; tries += 1) {
        const cell = pick(deep);
        const spot = at(cell, 0.3);
        if (wrecks.some((w) => Math.hypot(w.x - spot.x, w.z - spot.z) < 90)) continue;
        const depth = depthFor(shore[cell]!);
        const heading = rand() * Math.PI * 2;
        wrecks.push({ x: spot.x, z: spot.z, heading, depth });
        treasure.push({ id: `g${k}`, kind: "glocke", x: spot.x + Math.cos(heading) * 3.2, z: spot.z - Math.sin(heading) * 3.2, depth, wreck: true, heading });
        treasure.push({ id: `w${k}`, kind: "truhe", x: spot.x + Math.sin(heading) * 5.5, z: spot.z + Math.cos(heading) * 5.5, depth, heading: rand() * 6.28 });
        break;
      }
    }
    // Chests: deep or mid water.
    const chestPool = deep.length > 0 ? deep : mid;
    const chests = Math.min(5, Math.floor(water.length / 140));
    for (let k = 0; k < chests && chestPool.length > 0; k += 1) {
      const cell = pick(chestPool);
      const spot = at(cell);
      treasure.push({ id: `c${k}`, kind: "truhe", x: spot.x, z: spot.z, depth: depthFor(shore[cell]!), heading: rand() * 6.28 });
    }
    // Amphorae: shallow/mid, near the rocky shore.
    const amphPool = shallow.length > 0 ? shallow : water;
    const amph = Math.min(10, Math.max(2, Math.floor(water.length / 55)));
    for (let k = 0; k < amph; k += 1) {
      const cell = pick(amphPool);
      const spot = at(cell);
      treasure.push({ id: `a${k}`, kind: "amphore", x: spot.x, z: spot.z, depth: depthFor(shore[cell]!), heading: rand() * 6.28 });
    }
    // Fish schools by depth band.
    const schools = Math.min(16, Math.max(3, Math.floor(water.length / 34)));
    for (let k = 0; k < schools; k += 1) {
      const cell = pick(water);
      const depth = depthFor(shore[cell]!);
      const band = bandFor(depth);
      const options = SEA_SPECIES.filter((entry) => entry.band === band && entry.id !== "seeteufel" && !entry.reef);
      const species = options[Math.floor(rand() * options.length)]!;
      const spot = at(cell);
      fish.push({ x: spot.x, z: spot.z, species: species.id, count: species.school[0] + Math.floor(rand() * (species.school[1] - species.school[0] + 1)), depth });
    }
    // Big seas have more schools; own dice, so that everything above and below stays where it was
    const more = mulberry(sig ^ 0x5ea15);
    for (let k = schools, n = Math.min(44, Math.floor(water.length / 90)); k < n; k += 1) {
      const cell = water[Math.floor(more() * water.length)]!;
      const depth = depthFor(shore[cell]!);
      const options = SEA_SPECIES.filter((entry) => entry.band === bandFor(depth) && entry.id !== "seeteufel" && !entry.reef);
      const species = options[Math.floor(more() * options.length)]!;
      const mid = cellToWorld(city, cell % city.width, (cell / city.width) | 0);
      fish.push({ x: mid.x, z: mid.z, species: species.id, count: species.school[0] + Math.floor(more() * (species.school[1] - species.school[0] + 1)), depth });
    }
    for (const wreck of wrecks) fish.push({ x: wreck.x + 4, z: wreck.z - 3, species: "seeteufel", count: 1, depth: wreck.depth });
  }
  // Surf reefs: the best finds lie where the waves break
  if (water.length > 0) {
    findSurfSpots(city).forEach((reef, r) => {
      const put = (id: string, kind: FindKind, along: number, depth: number): void => {
        // Nearest place that is really on the reef
        let best = { along, depth, v: -1 };
        for (let d = -reef.zoneDepth * 0.35; d <= reef.zoneDepth * 0.45; d += 3) {
          const v = reefDepthAt(reef, along, d) - Math.abs(d - depth) * 0.004;
          if (v > best.v) best = { along, depth: d, v };
        }
        const w = surfLocalToWorld(reef, best.along, best.depth);
        const cell = waterCellAt(city, w.x, w.z);
        if (cell < 0) return;
        treasure.push({ id, kind, x: w.x, z: w.z, depth: 5, heading: rand() * 6.28 });
      };
      for (let k = 0; k < 3; k += 1) put(`r${r}p${k}`, "perle", (k - 1 + (rand() - 0.5) * 0.6) * reef.zoneLength * 0.26, (rand() - 0.5) * 24);
      put(`r${r}b`, "longboard", (rand() - 0.5) * reef.zoneLength * 0.5, reef.zoneDepth * 0.2);
    });
  }
  const spots = { fish, treasure, wrecks, shore };
  spotCache.set(city, { sig, spots });
  return spots;
}

// ------------------------------------------------------------------ state

export function freshSea(): SeaState {
  return { seq: 1, boats: [], taken: {}, book: {}, tank: [], earned: 0 };
}

const n = (value: unknown, fallback = 0): number => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const s = (value: unknown, max = 24): string => (typeof value === "string" ? value.slice(0, max) : "");

export function cloneSea(raw: unknown): SeaState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<SeaState>;
  const boats = Array.isArray(r.boats)
    ? r.boats.slice(0, BOATS_MAX).map((b) => ({
      id: n(b?.id) | 0,
      owner: s(b?.owner),
      home: n(b?.home) | 0,
      x: n(b?.x),
      z: n(b?.z),
      heading: n(b?.heading),
      path: Array.isArray(b?.path) ? b.path.slice(0, 256).map((v) => n(v)) : [],
      readyAt: n(b?.readyAt) | 0,
      hold: Array.isArray(b?.hold) ? b.hold.slice(0, HOLD_MAX).map((v) => s(v, 16)).filter((v) => itemPrice(v) > 0) : [],
      divers: (Array.isArray(b?.divers) ? b.divers : [(b as { diver?: unknown } | null)?.diver]).slice(0, 8).map((v) => s(v)).filter(Boolean),
      lastCatch: n(b?.lastCatch) | 0,
      lastBounty: n(b?.lastBounty) | 0,
    }))
    : [];
  const taken: Record<string, number> = {};
  if (r.taken && typeof r.taken === "object") for (const [key, value] of Object.entries(r.taken).slice(0, 64)) taken[key.slice(0, 8)] = n(value) | 0;
  const book: Record<string, number> = {};
  if (r.book && typeof r.book === "object") for (const [key, value] of Object.entries(r.book).slice(0, 40)) if (itemPrice(key) > 0) book[key] = Math.max(0, n(value) | 0);
  const tank = Array.isArray(r.tank)
    ? r.tank.slice(0, TANK_MAX).map((f) => ({ id: n(f?.id) | 0, species: s(f?.species, 16), by: s(f?.by) })).filter((f) => f.id > 0 && speciesById(f.species))
    : [];
  const photos: AnimalPhotos = {};
  for (const kind of SEA_ANIMALS) {
    const p = r.photos?.[kind];
    if (p && n(p.n) > 0) photos[kind] = { n: n(p.n) | 0, tick: n(p.tick) | 0 };
  }
  return { seq: Math.max(1, n(r.seq, 1) | 0), boats, taken, book, tank, earned: Math.max(0, n(r.earned)), ...(Object.keys(photos).length > 0 ? { photos } : {}) };
}

function seaOf(city: CityState): SeaState | null {
  const progress = city.progress;
  if (!progress) return null;
  if (!progress.sea) progress.sea = freshSea();
  return progress.sea;
}

const fail = (reason: string): ApplyResult => ({ ok: false, reason, spent: 0, applied: [], rejected: [] });
const done = (spent = 0): ApplyResult => ({ ok: true, spent, applied: [], rejected: [] });

/** Water next to a harbour where a new boat floats (world point), or null. */
export function boatBerth(city: CityState, harbor: number): { x: number; z: number } | null {
  const hx = harbor % city.width;
  const hy = (harbor / city.width) | 0;
  let best = null as { x: number; z: number; d: number } | null;
  for (let r = 1; r <= 3; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const x = hx + dx;
        const y = hy + dy;
        if (x < 0 || y < 0 || x >= city.width || y >= city.height) continue;
        if (city.terrain[y * city.width + x] !== WATER) continue;
        const d = Math.hypot(dx, dy);
        if (!best || d < best.d) {
          const world = cellToWorld(city, x, y);
          best = { x: world.x, z: world.z, d };
        }
      }
    }
    if (best) break;
  }
  return best ? { x: best.x, z: best.z } : null;
}

/**
 * 0.139.2: where a new research boat appears — 2–3 tiles out on free open water, seaward of the
 * berth, so it is easy to see and tap instead of hiding next to the quay. Falls back to a closer
 * spot, then to the berth, if there is no room (and stays within selling range of the harbour).
 */
export function boatSpawnSpot(city: CityState, harbor: number, ignoreBoat = -1): { x: number; z: number } | null {
  const berth = boatBerth(city, harbor);
  if (!berth) return null;
  const hw = cellToWorld(city, harbor % city.width, (harbor / city.width) | 0);
  let dx = berth.x - hw.x;
  let dz = berth.z - hw.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return berth;
  dx /= len;
  dz /= len;
  const sea = city.progress?.sea;
  const others = (sea?.boats ?? []).filter((b) => b.id !== ignoreBoat);
  const water = (x: number, z: number) => waterCellAt(city, x, z) >= 0;
  const open = (x: number, z: number) => {
    // centre and a ring of 4 units around it on water, and the straight line from the berth clear
    if (!water(x, z)) return false;
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      if (!water(x + Math.cos(a) * 4, z + Math.sin(a) * 4)) return false;
    }
    if (!clearWater(city, berth.x, berth.z, x, z)) return false;
    if (others.some((b) => Math.hypot(b.x - x, b.z - z) < 7)) return false;
    return Math.hypot(x - berth.x, z - berth.z) <= SELL_RANGE - 4;
  };
  const angles = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05];
  for (const dist of [26, 22, 30, 18, 14]) {
    for (const a of angles) {
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const x = berth.x + (dx * ca - dz * sa) * dist;
      const z = berth.z + (dx * sa + dz * ca) * dist;
      if (open(x, z)) return { x, z };
    }
  }
  return berth;
}

/** Why a boat can't be built here (null = it can). */
export function boatBlockReason(city: CityState, harbor: number): string | null {
  if (city.services[harbor] !== HARBOR) return "Nur am Hafen.";
  const sea = city.progress?.sea;
  const here = sea?.boats.filter((boat) => boat.home === harbor).length ?? 0;
  if (here >= BOATS_PER_HARBOR) return `Dieser Hafen hat schon ${BOATS_PER_HARBOR} Boote.`;
  if ((sea?.boats.length ?? 0) >= BOATS_MAX) return `Höchstens ${BOATS_MAX} Forschungsboote pro Stadt.`;
  if (!boatBerth(city, harbor)) return "Kein Wasser am Steg.";
  if (city.funds < BOAT_COST) return "Zu wenig Geld.";
  return null;
}

/** Nearest harbour to a world point and its distance. */
export function nearestHarbor(city: CityState, x: number, z: number): { cell: number; dist: number; berth: { x: number; z: number } } | null {
  let best: { cell: number; dist: number; berth: { x: number; z: number } } | null = null;
  for (let index = 0; index < city.services.length; index += 1) {
    if (city.services[index] !== HARBOR) continue;
    const berth = boatBerth(city, index);
    if (!berth) continue;
    const dist = Math.hypot(berth.x - x, berth.z - z);
    if (!best || dist < best.dist) best = { cell: index, dist, berth };
  }
  return best;
}

export function boatReady(city: CityState, boat: ResearchBoat): boolean {
  return city.tick >= boat.readyAt;
}

export function applySea(city: CityState, op: SeaOp): ApplyResult {
  const sea = seaOf(city);
  if (!sea) return fail("rejected");
  if (op.op === "build") {
    const reason = boatBlockReason(city, op.harbor);
    if (reason) return fail(reason === "Zu wenig Geld." ? "funds" : "sea_boat");
    const berth = boatSpawnSpot(city, op.harbor) ?? boatBerth(city, op.harbor)!;
    city.funds -= BOAT_COST;
    sea.boats.push({ id: sea.seq++, owner: op.who.slice(0, 24) || "Crew", home: op.harbor, x: berth.x, z: berth.z, heading: 0, path: [], readyAt: city.tick + BOAT_BUILD_TICKS, hold: [], divers: [], lastCatch: 0, lastBounty: 0 });
    city.revision += 1;
    return done(BOAT_COST);
  }
  if (op.op === "photo") {
    const price = photoValue(sea.photos, op.kind, city.tick);
    const known = sea.photos?.[op.kind];
    sea.photos = { ...sea.photos, [op.kind]: { n: (known?.n ?? 0) + 1, tick: price > 0 ? city.tick : known!.tick } };
    city.funds = Math.min(50_000_000, city.funds + price);
    sea.earned += price;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [], bonus: price };
  }
  if (op.op === "untank") {
    const fish = sea.tank.find((entry) => entry.id === op.fish);
    if (!fish) return fail("rejected");
    const price = itemPrice(fish.species);
    sea.tank = sea.tank.filter((entry) => entry !== fish);
    city.funds = Math.min(50_000_000, city.funds + price);
    sea.earned += price;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [], bonus: price };
  }
  const boat = sea.boats.find((entry) => entry.id === op.boat);
  if (!boat) return fail("sea_gone");
  if (op.op === "scrap") {
    if (boat.divers.length > 0) return fail("sea_diving");
    sea.boats = sea.boats.filter((entry) => entry !== boat);
    city.funds = Math.min(50_000_000, city.funds + Math.round(BOAT_COST / 2));
    city.revision += 1;
    return done();
  }
  if (!boatReady(city, boat)) return fail("sea_building");
  if (op.op === "move" || op.op === "home") {
    if (boat.divers.length > 0) return fail("sea_diving");
    let tx: number;
    let tz: number;
    if (op.op === "home") {
      const harbor = nearestHarbor(city, boat.x, boat.z);
      if (!harbor) return fail("sea_no_harbor");
      tx = harbor.berth.x;
      tz = harbor.berth.z;
    } else {
      tx = op.x;
      tz = op.z;
    }
    const path = waterPath(city, boat.x, boat.z, tx, tz);
    if (!path) return fail("sea_unreachable");
    boat.path = path.slice(0, 256);
    return done();
  }
  if (op.op === "dive") {
    const who = op.who.slice(0, 24) || "Taucher";
    if (op.on && boat.path.length > 0) return fail("sea_moving");
    boat.divers = boat.divers.filter((name) => name !== who);
    if (op.on) boat.divers.push(who);
    return done();
  }
  if (op.op === "catch") {
    const species = speciesById(op.species);
    const hold = holdFor(city, sea, boat, op.into);
    if (!species || boat.divers.length === 0) return fail("rejected");
    if (hold.length >= HOLD_MAX) return fail("sea_hold");
    // Two divers may well hit something at the same moment
    if (boat.divers.length === 1 && city.tick - boat.lastCatch < 2 && boat.lastCatch > 0) return fail("sea_slow");
    boat.lastCatch = city.tick;
    hold.push(species.id);
    sea.book[species.id] = (sea.book[species.id] ?? 0) + 1;
    return done();
  }
  if (op.op === "bounty") {
    if (boat.divers.length === 0 || (boat.lastBounty > 0 && city.tick - boat.lastBounty < 30)) return fail("rejected");
    boat.lastBounty = city.tick;
    city.funds = Math.min(50_000_000, city.funds + MONSTER_BOUNTY);
    return done();
  }
  if (op.op === "find") {
    if (boat.divers.length === 0) return fail("rejected");
    const hold = holdFor(city, sea, boat, op.into);
    if (hold.length >= HOLD_MAX) return fail("sea_hold");
    const spot = seaSpots(city).treasure.find((entry) => entry.id === op.id);
    if (!spot) return fail("rejected");
    if ((sea.taken[spot.id] ?? 0) > city.tick) return fail("sea_taken_find");
    if (Math.hypot(spot.x - boat.x, spot.z - boat.z) > DIVE_RADIUS + 10) return fail("sea_far");
    sea.taken[spot.id] = city.tick + TREASURE_RESPAWN;
    hold.push(spot.kind);
    sea.book[spot.kind] = (sea.book[spot.kind] ?? 0) + 1;
    return done();
  }
  if (op.op === "keep") {
    if (!hasSeaworld(city)) return fail("sea_no_world");
    if (op.species.length === 0) return fail("rejected");
    if (sea.tank.length + op.species.length > TANK_MAX) return fail("sea_tank");
    const hold = [...boat.hold];
    for (const id of op.species) {
      const at = speciesById(id) ? hold.indexOf(id) : -1;
      if (at < 0) return fail("rejected");
      hold.splice(at, 1);
    }
    boat.hold = hold;
    for (const id of op.species) sea.tank.push({ id: sea.seq++, species: id, by: op.who.slice(0, 24) });
    return done();
  }
  if (op.op === "sell") {
    if (boat.hold.length === 0) return fail("sea_empty");
    const harbor = nearestHarbor(city, boat.x, boat.z);
    if (!harbor || harbor.dist > SELL_RANGE) return fail("sea_not_home");
    const total = boat.hold.reduce((sum, id) => sum + itemPrice(id), 0);
    boat.hold = [];
    city.funds = Math.min(50_000_000, city.funds + total);
    sea.earned += total;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [], bonus: total };
  }
  return fail("rejected");
}

/** Metres in this tick: calm near the goal, up to four times as fast on a long way. */
function boatPace(boat: { x: number; z: number; path: readonly number[] }): number {
  let [x, z, left] = [boat.x, boat.z, 0];
  for (let i = 0; i + 1 < boat.path.length; i += 2) {
    left += Math.hypot(boat.path[i]! - x, boat.path[i + 1]! - z);
    [x, z] = [boat.path[i]!, boat.path[i + 1]!];
  }
  return BOAT_SPEED * Math.min(4, Math.max(1, left / 90));
}

/** Sail boats along their paths and let treasure come back. Called every sim tick. */
export function stepSea(city: CityState): void {
  const sea = city.progress?.sea;
  if (!sea) return;
  for (const boat of sea.boats) {
    if (boat.path.length >= 2) {
      let budget = boatPace(boat);
      while (budget > 0 && boat.path.length >= 2) {
        const tx = boat.path[0]!;
        const tz = boat.path[1]!;
        const dx = tx - boat.x;
        const dz = tz - boat.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.01) boat.heading = Math.atan2(dx, dz);
        if (dist <= budget) {
          boat.x = tx;
          boat.z = tz;
          boat.path.splice(0, 2);
          budget -= dist;
        } else {
          boat.x += (dx / dist) * budget;
          boat.z += (dz / dist) * budget;
          budget = 0;
        }
      }
    } else if (boat.path.length > 0) {
      boat.path = [];
    }
    // Land was built under the boat (fill) — check both moving and parked boats so none strand on land.
    if (boat.divers.length === 0 && waterCellAt(city, boat.x, boat.z) < 0) {
      const berth = boatBerth(city, boat.home) ?? nearestHarbor(city, boat.x, boat.z)?.berth;
      if (berth) {
        boat.x = berth.x;
        boat.z = berth.z;
        boat.path = [];
      }
    }
  }
  if (city.tick % 20 === 0) {
    for (const [id, until] of Object.entries(sea.taken)) if (until <= city.tick) delete sea.taken[id];
    // Boats whose harbour is gone stay, but a missing harbour can't sell — nothing else to clean.
  }
}
