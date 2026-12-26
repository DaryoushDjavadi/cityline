/**
 * Flat rides (Karussell, Riesenrad, Autoscooter): a 2×2 footprint, a queue and a ticket
 * price, no track editor. They share RideRef with roller coasters so economy, queues and
 * visitors stay on the same server-authoritative sim.
 */
import { DEFAULT_RIDE_PRICE, rideRefs, type Coaster } from "./coaster.ts";
import { pitbikeRideRef, type PitbikeTrack } from "./pitbike.ts";
import {
  TILE,
  PARK_TILES,
  inPark,
  parkIndex,
  parkXY,
  occupancy,
  type ParkHabitatRef,
  type ParkState,
  type RideRef,
  type RideState,
} from "./park.ts";
import { cleanRideCare, isBroken, type RideCare } from "./maint.ts";

export type FlatKind = "carousel" | "wheel" | "bumper" | "tower";
export const FLAT_KINDS: FlatKind[] = ["carousel", "wheel", "bumper", "tower"];
export const FLAT_SIZE = 2;
export const MAX_FLATS = 12;
export const FLAT_QUEUE_COST = 15;
export const MAX_FLAT_QUEUE = 12;

export const FLAT_INFO: Record<FlatKind, {
  name: string;
  blurb: string;
  cost: number;
  /** Base ratings (0–10), like a proven coaster layout — no test run. */
  excitement: number;
  intensity: number;
  nausea: number;
  /** Seconds per cycle. */
  lap: number;
  cars: number;
  price: number;
}> = {
  carousel: {
    name: "Karussell",
    blurb: "Ein klassisches Karussell (2×2). An einen Weg setzen; Besucher stellen sich an und zahlen den Ticketpreis, den du festlegst.",
    cost: 1400,
    excitement: 3.6,
    intensity: 1.4,
    nausea: 1.1,
    lap: 36,
    cars: 3,
    price: 4,
  },
  wheel: {
    name: "Riesenrad",
    blurb: "Ein Riesenrad (2×2) mit langsam drehender Scheibe. An einen Weg setzen, Preis festlegen und öffnen.",
    cost: 2400,
    excitement: 4.8,
    intensity: 2.2,
    nausea: 1.6,
    lap: 48,
    cars: 2,
    price: 5,
  },
  bumper: {
    name: "Autoscooter",
    blurb: "Autoscooter (2×2) in einer kleinen Bahn. An einen Weg setzen; Gäste stehen Schlange und zahlen deinen Preis.",
    cost: 1800,
    excitement: 4.2,
    intensity: 3.6,
    nausea: 2.7,
    lap: 28,
    cars: 2,
    price: 4,
  },
  tower: {
    name: "Aussichtsplattform",
    blurb: "Ein hoher Aussichtsturm (2×2) mit gläserner Kabine, die langsam nach oben fährt. Je mehr Gehege und Grün ringsum, desto schöner die Aussicht. An einen Weg setzen.",
    cost: 3200,
    excitement: 3.2,
    intensity: 0.8,
    nausea: 0.4,
    lap: 44,
    cars: 4,
    price: 5,
  },
};

/** Tiles around a tower within which habitats count for the view. */
export const TOWER_VIEW_RADIUS = 9;

export interface FlatRide extends RideCare {
  id: number;
  kind: FlatKind;
  name: string;
  /** Top-left tile of the 2×2 footprint. */
  tile: number;
  state: RideState;
  price: number;
  queue?: number[];
  riders: number;
  revenue: number;
  excitement: number;
  intensity: number;
  nausea: number;
  /** 0.138: facing in 90° steps (0 = as built before 0.138). */
  rot?: number;
}

export const flatTiles = (tile: number): number[] => {
  if (!Number.isInteger(tile) || tile < 0 || tile >= PARK_TILES) return [];
  const { x, y } = parkXY(tile);
  if (!inPark(x + 1, y + 1)) return [];
  return [parkIndex(x, y), parkIndex(x + 1, y), parkIndex(x, y + 1), parkIndex(x + 1, y + 1)];
};

export const flatFits = (tile: number): boolean => flatTiles(tile).length === FLAT_SIZE * FLAT_SIZE;

const NEIGHBOURS: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Grass tiles directly beside the 2×2 (queue heads). */
export function flatSides(tile: number): number[] {
  const body = new Set(flatTiles(tile));
  const out: number[] = [];
  for (const foot of body) {
    const { x, y } = parkXY(foot);
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inPark(nx, ny)) continue;
      const next = parkIndex(nx, ny);
      if (!body.has(next)) out.push(next);
    }
  }
  return [...new Set(out)];
}

export function flatAtTile(flats: FlatRide[] | undefined, tile: number): FlatRide | null {
  for (const flat of flats ?? []) if (flatTiles(flat.tile).includes(tile)) return flat;
  return null;
}

/**
 * Why a 2×2 ride cannot go here (null = fine). Grid must already include other rides and habitats.
 * 0.139: a path is no longer required to place it (Daryoush: build freely, connect later) — see flatHasPath.
 */
export function flatProblem(grid: Uint8Array, tile: number): string | null {
  const tiles = flatTiles(tile);
  if (tiles.length !== 4) return "flat_edge";
  if (tiles.some((entry) => grid[entry] !== TILE.grass)) return "flat_blocked";
  return null;
}

/** 0.139: does a path (or the gate) touch the ride? Only for the gentle "no path yet" hint. */
export function flatHasPath(grid: Uint8Array, tile: number): boolean {
  return flatSides(tile).some((entry) => {
    const code = grid[entry];
    return code === TILE.path || code === TILE.entrance;
  });
}

export function rateFlat(kind: FlatKind, scenery = 0, view = 0): { excitement: number; intensity: number; nausea: number } {
  const info = FLAT_INFO[kind];
  // The tower sells the view: every habitat within reach adds to the excitement.
  const bonus = Math.min(1.2, scenery * 0.1) + (kind === "tower" ? Math.min(2.4, view * 0.4) : 0);
  const clamp10 = (value: number) => Math.round(Math.max(0, Math.min(10, value)) * 10) / 10;
  return {
    excitement: clamp10(info.excitement + bonus),
    intensity: clamp10(info.intensity),
    nausea: clamp10(info.nausea),
  };
}

/** Habitats within TOWER_VIEW_RADIUS tiles of the footprint (the view from the Aussichtsplattform). */
export function viewFromTower(habitats: ParkHabitatRef[], tile: number): number {
  const mid = flatTiles(tile)[0];
  if (mid === undefined) return 0;
  const a = parkXY(mid);
  let n = 0;
  for (const habitat of habitats) {
    const b = parkXY(habitat.cell);
    if (Math.hypot(b.x + 2.5 - (a.x + 1), b.y + 2.5 - (a.y + 1)) <= TOWER_VIEW_RADIUS) n += 1;
  }
  return n;
}

/** Decor (trees, flowers) around the footprint, same idea as coaster scenery. */
export function sceneryNearFlat(grid: Uint8Array, tile: number): number {
  const body = new Set(flatTiles(tile));
  let n = 0;
  const seen = new Set<number>();
  for (const foot of body) {
    const { x, y } = parkXY(foot);
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        if (!inPark(x + dx, y + dy)) continue;
        const at = parkIndex(x + dx, y + dy);
        if (body.has(at) || seen.has(at)) continue;
        seen.add(at);
        const code = grid[at];
        if (code === TILE.tree || code === TILE.flowers) n += 1;
      }
    }
  }
  return n;
}

export function flatRideRefs(flats: FlatRide[] | undefined): RideRef[] {
  return (flats ?? []).map((flat) => {
    const info = FLAT_INFO[flat.kind];
    const tiles = flatTiles(flat.tile);
    return {
      id: flat.id,
      station: tiles,
      track: tiles.map((tile) => ({ tile, high: false })),
      state: isBroken(flat) ? "closed" : flat.state,
      price: flat.price,
      excitement: flat.excitement,
      intensity: flat.intensity,
      nausea: flat.nausea,
      queue: flat.queue ?? [],
      lap: info.lap,
      cars: info.cars,
      ...(flat.photo && flat.photo.price > 0 ? { photo: flat.photo.price } : {}),
      ...(isBroken(flat) ? { broken: true } : {}),
    };
  });
}

/** All rides the park sim should know about (coasters + flats + pitbike tracks). */
export function parkRides(zoo: { coasters?: Coaster[]; flats?: FlatRide[]; pitbikes?: PitbikeTrack[] } | null | undefined): RideRef[] {
  return [...rideRefs(zoo?.coasters), ...flatRideRefs(zoo?.flats), ...(zoo?.pitbikes?.map(pitbikeRideRef) ?? [])];
}

function queueGrid(park: ParkState, habitats: ParkHabitatRef[], rides: RideRef[], flat: FlatRide): Uint8Array {
  const others = rides.filter((ride) => ride.id !== flat.id);
  const grid = occupancy(park, habitats, others);
  for (const tile of flatTiles(flat.tile)) grid[tile] = TILE.coaster;
  const mine = flat.queue ?? [];
  for (const tile of mine) if (grid[tile] === TILE.path) grid[tile] = TILE.grass;
  return grid;
}

export function flatQueueProblem(park: ParkState, habitats: ParkHabitatRef[], rides: RideRef[], flat: FlatRide, tiles: number[]): string | null {
  if (tiles.length === 0) return null;
  if (tiles.length > MAX_FLAT_QUEUE) return "queue_long";
  const grid = queueGrid(park, habitats, rides, flat);
  if (new Set(tiles).size !== tiles.length) return "queue_blocked";
  for (const tile of tiles) if (!Number.isInteger(tile) || tile < 0 || tile >= PARK_TILES || grid[tile] !== TILE.grass) return "queue_blocked";
  if (!flatSides(flat.tile).includes(tiles[0])) return "queue_head";
  for (let k = 1; k < tiles.length; k += 1) {
    const a = parkXY(tiles[k - 1]);
    const b = parkXY(tiles[k]);
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) return "queue_chain";
  }
  const tail = parkXY(tiles[tiles.length - 1]);
  const touches = NEIGHBOURS.some(([dx, dy]) => {
    const x = tail.x + dx;
    const y = tail.y + dy;
    return inPark(x, y) && park.tiles && /* path in stored park */ true;
  });
  // Touch a real path tile in the stored park (not the queue itself).
  const walk = occupancy(park, habitats, rides);
  const ok = NEIGHBOURS.some(([dx, dy]) => {
    const x = tail.x + dx;
    const y = tail.y + dy;
    if (!inPark(x, y)) return false;
    const at = parkIndex(x, y);
    return !tiles.includes(at) && (walk[at] === TILE.path || walk[at] === TILE.entrance);
  });
  void touches;
  return ok ? null : "queue_no_path";
}

/** A short queue from a tile beside the ride to the nearest path (3–8 tiles), or null. */
export function autoFlatQueue(park: ParkState, habitats: ParkHabitatRef[], rides: RideRef[], flat: FlatRide): number[] | null {
  const grid = queueGrid(park, habitats, rides, flat);
  const walk = occupancy(park, habitats, rides);
  const nextToPath = (tile: number) => {
    const { x, y } = parkXY(tile);
    return NEIGHBOURS.some(([dx, dy]) => inPark(x + dx, y + dy) && (walk[parkIndex(x + dx, y + dy)] === TILE.path || walk[parkIndex(x + dx, y + dy)] === TILE.entrance));
  };
  let best: number[] | null = null;
  for (const head of flatSides(flat.tile)) {
    if (grid[head] !== TILE.grass) continue;
    const prev = new Map<number, number>([[head, -1]]);
    const depth = new Map<number, number>([[head, 0]]);
    const open = [head];
    let found = -1;
    for (let i = 0; i < open.length && found < 0; i += 1) {
      const tile = open[i];
      const d = depth.get(tile)!;
      if (d >= 2 && nextToPath(tile)) {
        found = tile;
        break;
      }
      if (d >= 7) continue;
      const { x, y } = parkXY(tile);
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inPark(nx, ny)) continue;
        const next = parkIndex(nx, ny);
        if (prev.has(next) || grid[next] !== TILE.grass) continue;
        prev.set(next, tile);
        depth.set(next, d + 1);
        open.push(next);
      }
    }
    if (found < 0) continue;
    const chain: number[] = [];
    for (let at = found; at >= 0; at = prev.get(at)!) chain.push(at);
    chain.reverse();
    if (!best || chain.length < best.length) best = chain;
  }
  return best;
}

export function cleanFlatName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length < 1 || name.length > 24) return fallback;
  return name;
}

export function cleanFlats(raw: unknown, park: ParkState | undefined, habitats: ParkHabitatRef[], coasters: Coaster[]): FlatRide[] {
  if (!Array.isArray(raw) || !park) return [];
  const out: FlatRide[] = [];
  const taken = new Set<number>();
  const rides: RideRef[] = rideRefs(coasters);
  const grid = occupancy(park, habitats, rides);
  for (const entry of raw.slice(0, MAX_FLATS)) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Partial<FlatRide>;
    if (!FLAT_KINDS.includes(r.kind as FlatKind)) continue;
    const kind = r.kind as FlatKind;
    const tile = typeof r.tile === "number" && Number.isInteger(r.tile) ? r.tile : -1;
    const tiles = flatTiles(tile);
    if (tiles.length !== 4 || tiles.some((t) => taken.has(t) || (grid[t] !== TILE.grass && grid[t] !== TILE.coaster))) continue;
    const id = typeof r.id === "number" && Number.isInteger(r.id) && r.id >= 0 ? r.id : -1;
    if (id < 0 || out.some((flat) => flat.id === id) || coasters.some((coaster) => coaster.id === id)) continue;
    const info = FLAT_INFO[kind];
    const ratings = rateFlat(kind, sceneryNearFlat(grid, tile), viewFromTower(habitats, tile));
    const state: RideState = r.state === "open" || r.state === "test" ? "open" : "closed";
    const price = typeof r.price === "number" && Number.isFinite(r.price) ? Math.max(0, Math.min(30, Math.round(r.price))) : info.price ?? DEFAULT_RIDE_PRICE;
    const flat: FlatRide = {
      id,
      kind,
      name: cleanFlatName(r.name, info.name),
      tile,
      state,
      price,
      riders: Math.max(0, Math.round(typeof r.riders === "number" ? r.riders : 0)),
      revenue: Math.max(0, typeof r.revenue === "number" ? r.revenue : 0),
      excitement: typeof r.excitement === "number" ? ratings.excitement : ratings.excitement,
      intensity: typeof r.intensity === "number" ? ratings.intensity : ratings.intensity,
      nausea: typeof r.nausea === "number" ? ratings.nausea : ratings.nausea,
    };
    if (typeof r.rot === "number" && Number.isInteger(r.rot) && r.rot >= 1 && r.rot <= 3) flat.rot = r.rot;
    // Always refresh ratings from kind + scenery (layout never changes).
    flat.excitement = ratings.excitement;
    flat.intensity = ratings.intensity;
    flat.nausea = ratings.nausea;
    if (Array.isArray(r.queue)) {
      const queue = (r.queue as unknown[]).filter((t): t is number => typeof t === "number" && Number.isInteger(t)).slice(0, MAX_FLAT_QUEUE);
      if (queue.length && !flatQueueProblem(park, habitats, [...rides, ...flatRideRefs([flat])], flat, queue)) flat.queue = queue;
    }
    Object.assign(flat, cleanRideCare(r, 0));
    if (flat.photo) flat.photo.at = 0;
    for (const t of tiles) taken.add(t);
    out.push(flat);
    rides.push(...flatRideRefs([flat]));
  }
  return out;
}

export const FLAT_WHY: Record<string, string> = {
  flat_edge: "Das 2×2-Feld muss ganz im Park liegen.",
  flat_blocked: "Hier ist schon etwas — nur auf freier Wiese neben einem Weg.",
  flat_no_path: "Setze das Geschäft direkt an einen Weg, damit Gäste anstehen können.",
  flat_max: "Mehr Flachfahrgeschäfte passen gerade nicht in den Park.",
  flat_gone: "Dieses Geschäft gibt es nicht mehr.",
};
