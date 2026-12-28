/**
 * Small roller coasters in the Tierpark (RollerCoaster-Tycoon style, kept tiny): a 3-tile station
 * and track pieces appended one by one on the park tile grid. Pure and deterministic, so the
 * server, the solo worker, coop clients and tests agree on where a coaster stands, its smooth 3D
 * track, the train physics (gravity, friction, chain lift) and the ratings
 * (Aufregung / Intensität / Übelkeit).
 *
 * Units: tile grid like park.ts; world positions like the park scene (2 units per tile, park
 * centred on 0); one world unit ≈ 1.8 m for speeds and heights shown to the player.
 */
import {
  PARK_SIZE,
  PARK_TILE,
  PARK_TILES,
  PRICE_MAX,
  tileAt,
  TILE,
  inPark,
  occupancy,
  underLevel,
  parkIndex,
  parkXY,
  type ParkHabitatRef,
  type ParkState,
  type RideRef,
  type RideState,
  type TrackTile,
} from "./park.ts";
import { cleanRideCare, isBroken, type RideCare } from "./maint.ts";

export type PieceKind = "straight" | "left" | "right" | "up" | "down" | "loop" | "rise" | "rise2" | "fall" | "plunge" | "bleft" | "bright" | "rleft" | "rright" | "fleft" | "fright" | "uleft" | "uright";
/** Old kinds first (saves and blueprints use them); the RCT-style additions follow. */
export const PIECE_KINDS: PieceKind[] = ["straight", "left", "right", "up", "down", "loop", "rise", "rise2", "fall", "plunge", "bleft", "bright", "rleft", "rright", "fleft", "fright", "uleft", "uright"];
/** Pieces that climb, and the ones that fall (levels per tile). */
export const CLIMB: Partial<Record<PieceKind, number>> = { up: 1, rise: 1, rise2: 2, rleft: 1, rright: 1, uleft: 1, uright: 1 };
export const DESCENT: Partial<Record<PieceKind, number>> = { down: 2, fall: 1, plunge: 3, fleft: 1, fright: 1 };
/** Chain lift (straight or curve): the train is pulled, and a visible chain runs on the track. */
export function isChainLift(piece: PieceKind): boolean {
  return piece === "up" || piece === "uleft" || piece === "uright";
}
/** Quarter-circle in the plan: −1 left, +1 right, 0 not a curve. */
export function curveSign(piece: PieceKind): number {
  if (piece === "right" || piece === "bright" || piece === "rright" || piece === "uright" || piece === "fright") return 1;
  if (piece === "left" || piece === "bleft" || piece === "rleft" || piece === "uleft" || piece === "fleft") return -1;
  return 0;
}

export const PIECE_INFO: Record<PieceKind, { name: string; icon: string; cost: number; blurb: string }> = {
  straight: { name: "Gerade", icon: "⬆️", cost: 60, blurb: "Ein Feld geradeaus." },
  left: { name: "Kurve links", icon: "↰", cost: 80, blurb: "Viertelkreis nach links." },
  right: { name: "Kurve rechts", icon: "↱", cost: 80, blurb: "Viertelkreis nach rechts." },
  up: { name: "Steigung", icon: "⛓️", cost: 120, blurb: "Kettenlift: zieht den Zug eine Stufe höher." },
  down: { name: "Abfahrt", icon: "⤵️", cost: 100, blurb: "Steile Abfahrt, zwei Stufen tiefer." },
  loop: { name: "Looping", icon: "➰", cost: 600, blurb: "Senkrechter Looping über zwei Felder. Braucht Schwung." },
  rise: { name: "Hügel hoch", icon: "↗", cost: 90, blurb: "Eine Stufe hoch, ohne Kette. Der Zug braucht genug Schwung von der Abfahrt davor." },
  rise2: { name: "Steil hoch", icon: "⤴️", cost: 130, blurb: "Zwei Stufen hoch, ohne Kette. Nur mit viel Schwung zu schaffen." },
  fall: { name: "Sanft runter", icon: "↘", cost: 80, blurb: "Eine Stufe tiefer, gibt dem Zug Schwung." },
  plunge: { name: "Sturzflug", icon: "⏬", cost: 120, blurb: "Drei Stufen tief: die steilste Abfahrt." },
  bleft: { name: "Schräglage links", icon: "↰", cost: 100, blurb: "Kurve links mit Schräglage: weniger Seitenkraft." },
  bright: { name: "Schräglage rechts", icon: "↱", cost: 100, blurb: "Kurve rechts mit Schräglage: weniger Seitenkraft." },
  rleft: { name: "Hügelkurve links", icon: "↰↗", cost: 110, blurb: "Kurve nach links und eine Stufe hoch, ohne Kette. Der Zug braucht genug Schwung." },
  rright: { name: "Hügelkurve rechts", icon: "↱↗", cost: 110, blurb: "Kurve nach rechts und eine Stufe hoch, ohne Kette. Der Zug braucht genug Schwung." },
  fleft: { name: "Abfahrtskurve links", icon: "↰↘", cost: 100, blurb: "Kurve nach links und eine Stufe tiefer, gibt dem Zug Schwung." },
  fright: { name: "Abfahrtskurve rechts", icon: "↱↘", cost: 100, blurb: "Kurve nach rechts und eine Stufe tiefer, gibt dem Zug Schwung." },
  uleft: { name: "Liftkurve links", icon: "⛓️↰", cost: 140, blurb: "Kettenlift in der Kurve nach links: zieht den Zug eine Stufe höher." },
  uright: { name: "Liftkurve rechts", icon: "⛓️↱", cost: 140, blurb: "Kettenlift in der Kurve nach rechts: zieht den Zug eine Stufe höher." },
};

export const STATION_COST = 1500;
/** Stahl für eine neue Station (aus dem Bergwerk). */
export const STATION_STEEL = 18;
export const STATION_LEN = 3;

/** Stahlbedarf je Schienenstück (Bergwerk → Schmelze). */
export function pieceSteel(kind: PieceKind): number {
  if (kind === "loop") return 8;
  if (kind === "up" || kind === "uleft" || kind === "uright" || kind === "rise2" || kind === "plunge") return 3;
  if (kind === "down" || kind === "rise" || kind === "bleft" || kind === "bright" || kind === "rleft" || kind === "rright") return 2;
  return 1;
}
export const MAX_PIECES = 120;
export const MAX_COASTERS = 4;
/** Highest track level (one level = LEVEL_H world units). */
export const MAX_LEVEL = 24;
export const LEVEL_H = 1.25;
/** From this level on the track is high enough to cross a path. */
export const CLEAR_LEVEL = 2;
/** Track height above the ground at level 0 (on short posts). */
export const TRACK_Y = 0.55;
export const UNIT_M = 1.8;
export const DEFAULT_RIDE_PRICE = 5;
const G = 9.81 / UNIT_M;
const LIFT_V = 2.2;
const STATION_V = 2.4;
/**
 * Looping: a teardrop whose curvature changes smoothly (like the clothoid loops of real coasters):
 * the track eases out of the level, climbs at about 45°, crosses the exit strand once in the side
 * view and tightens into an open ring over the top. The strands pass each other sideways: the whole
 * piece leans gently from the centre line to +LOOP_WEAVE at the crossing, back through the centre at
 * the top and to −LOOP_WEAVE on the way down, without a wiggle anywhere. Symmetric about the middle
 * of its two tiles; it enters and leaves on the centre line.
 */
/** Height of the loop top above the track level. */
export const LOOP_TOP = 3.4;
/** Sideways offset of each strand at the crossing: 2 × 0.45 = 0.9 between centre lines, enough for a 0.86 car beside the other rail. */
export const LOOP_WEAVE = 0.45;
const LOOP_SHAPE = (() => {
  // Curvature along the climbing half: entry arc, straight climb, ring; then blurred so it never jumps.
  const climb = Math.PI / 4;
  const ringR = 1.2;
  const entryR = 1.72;
  const parts = [{ len: 0.3, k: 0 }, { len: entryR * climb, k: 1 / entryR }, { len: 0.88, k: 0 }, { len: ringR * (Math.PI - climb), k: 1 / ringR }];
  const total = parts.reduce((sum, part) => sum + part.len, 0);
  const curvature = (s: number): number => {
    // The falling half mirrors the climbing one; before the entry the track is level.
    let d = s > total ? 2 * total - s : s;
    if (d < 0) return 0;
    for (const part of parts) {
      if (d < part.len) return part.k;
      d -= part.len;
    }
    return parts[parts.length - 1].k;
  };
  const steps = 600;
  const ds = total / steps;
  const blur = 0.3;
  const taps = 24;
  const at: { a: number; y: number; phi: number; s: number }[] = [{ a: 0, y: 0, phi: 0, s: 0 }];
  let phi = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < steps; i += 1) {
    let k = 0;
    for (let j = 0; j < taps; j += 1) k += curvature((i + 0.5) * ds + (((j + 0.5) / taps) * 2 - 1) * blur);
    const next = phi + (k / taps) * ds;
    const mid = (phi + next) / 2;
    x += Math.cos(mid) * ds;
    y += Math.sin(mid) * ds;
    phi = next;
    at.push({ a: x, y, phi, s: (i + 1) * ds });
  }
  // Exactly LOOP_TOP high and exactly upside down at the top, measured from the middle.
  const scale = LOOP_TOP / y;
  const turn = Math.PI / phi;
  return at.map((q) => ({ a: (q.a - x) * scale, y: q.y * scale, phi: q.phi * turn, s: q.s * scale }));
})();
/** Half the distance between where the loop leaves and rejoins the level track. */
export const LOOP_FOOT = -LOOP_SHAPE[0].a;
const LOOP_X = LOOP_SHAPE.find((q) => q.a >= 0 && q.phi < Math.PI / 2)!;
/** Height of the crossing above the track level. */
export const LOOP_CROSS = LOOP_X.y;
/** Half the width of the open ring. */
export const LOOP_R = Math.max(...LOOP_SHAPE.map((q) => q.a));
/** Length of the level run-up before the loop (and of the run-out after it). */
export const LOOP_LEAD = PARK_TILE - LOOP_FOOT;
/** Local profile of one loop piece, from its entry edge to its exit edge: along-track offset from the middle, height above the track level, heading (0 = forward, π = upside down at the top), sideways offset. */
export const LOOP_PROFILE: readonly { a: number; y: number; phi: number; lat: number }[] = (() => {
  const step = 0.1;
  const smooth = (x: number) => {
    const u = Math.min(1, Math.max(0, x));
    return u * u * (3 - 2 * u);
  };
  const end = LOOP_SHAPE[LOOP_SHAPE.length - 1].s;
  // Out to the crossing over the run-up and the entry, then back to the centre up to the top.
  const latAt = (s: number) => (s <= LOOP_X.s ? smooth((s + LOOP_LEAD) / (LOOP_X.s + LOOP_LEAD)) : 1 - smooth((s - LOOP_X.s) / (end - LOOP_X.s))) * LOOP_WEAVE;
  const half: { a: number; y: number; phi: number; lat: number }[] = [];
  const runs = Math.max(2, Math.ceil(LOOP_LEAD / 0.2));
  for (let i = 0; i < runs; i += 1) {
    const s = -LOOP_LEAD + (LOOP_LEAD * i) / runs;
    half.push({ a: -LOOP_FOOT + s, y: 0, phi: 0, lat: latAt(s) });
  }
  const n = Math.ceil(end / step);
  for (let i = 0; i <= n; i += 1) {
    const f = (i / n) * (LOOP_SHAPE.length - 1);
    const at = Math.min(LOOP_SHAPE.length - 2, Math.floor(f));
    const p = LOOP_SHAPE[at];
    const q = LOOP_SHAPE[at + 1];
    const u = f - at;
    const mix = (from: number, to: number) => from + (to - from) * u;
    half.push({ a: mix(p.a, q.a), y: mix(p.y, q.y), phi: mix(p.phi, q.phi), lat: i === n ? 0 : latAt(mix(p.s, q.s)) });
  }
  const mirrored = half.slice(0, -1).reverse().map((q) => ({ a: -q.a, y: q.y, phi: 2 * Math.PI - q.phi, lat: -q.lat }));
  return [...half, ...mirrored];
})();

const FORCE_SCALE = 0.22;

export interface CoasterStats {
  excitement: number;
  intensity: number;
  nausea: number;
  maxKmh: number;
  /** One lap (station to station) in seconds. */
  lapSec: number;
  /** Track length in metres. */
  length: number;
  maxHeight: number;
  maxDrop: number;
  drops: number;
  loops: number;
  turns: number;
  /** Peak vertical / lateral g. */
  maxG: number;
  latG: number;
}

export type CoasterKind = "coaster" | "rafting";

/** Coaster ride type (missing on old saves = classic steel roller coaster). */
export function coasterKind(coaster: { kind?: CoasterKind } | null | undefined): CoasterKind {
  return coaster?.kind === "rafting" ? "rafting" : "coaster";
}

/** True when a ride is a Wasserrafting (River Rapids) water ride. */
export function isRafting(coaster: { kind?: CoasterKind } | null | undefined): boolean {
  return coaster?.kind === "rafting";
}

export interface Coaster extends RideCare {
  /** Ride type: classic roller coaster (default/omitted) or Wasserrafting water channel. */
  kind?: CoasterKind;
  id: number;
  name: string;
  /** First station tile; the station runs STATION_LEN tiles in `dir`. */
  station: number;
  /** 0 = north (−y), 1 = east, 2 = south, 3 = west. */
  dir: number;
  pieces: PieceKind[];
  state: RideState;
  price: number;
  /** Queue line (tiles, head at the station first); missing on old saves. */
  queue?: number[];
  /** Ratings from the last successful test run (gone when the track changes). */
  stats?: CoasterStats;
  /** Totals. */
  riders: number;
  revenue: number;
  /** Paint scheme (palette indices); missing = the classic colours of this coaster's id. */
  paint?: CoasterPaint;
  /** Cars in the train (CARS_MIN–CARS_MAX); missing = CARS_DEFAULT (old saves). New rides set CARS_START. */
  cars?: number;
}

/** One entry of the paint palette. `rail` also colours supports and cars, `spine` is the darker centre beam. */
export interface PaintColor {
  name: string;
  rail: number;
  spine: number;
}

/** The first four are the colours the coasters have always had (by id), so old coasters look the same. */
export const PAINT_COLORS: PaintColor[] = [
  { name: "Rot", rail: 0xd9482c, spine: 0x9c3320 },
  { name: "Blau", rail: 0x3a8fc4, spine: 0x27678f },
  { name: "Grün", rail: 0x6fa844, spine: 0x4d7a30 },
  { name: "Violett", rail: 0x8f5f9e, spine: 0x643f70 },
  { name: "Gelb", rail: 0xf5b83a, spine: 0xb9822a },
  { name: "Orange", rail: 0xe8652d, spine: 0xa8451f },
  { name: "Elfenbein", rail: 0xf6ebd9, spine: 0xcdbda6 },
  { name: "Türkis", rail: 0x2f9c9c, spine: 0x226f70 },
  { name: "Rosa", rail: 0xe88fa4, spine: 0xad6277 },
  { name: "Schiefer", rail: 0x5b4c58, spine: 0x3f343d },
];
const SUPPORT_DEFAULT = 6;

/** Indices into PAINT_COLORS. */
export interface CoasterPaint {
  rail: number;
  support: number;
  train: number;
}

export const CARS_MIN = 1;
export const CARS_MAX = 5;
/** Fallback when a save has no `cars` field (pre-upgrade trains). */
export const CARS_DEFAULT = 4;
/** Brand-new stations and blueprints start with a single car. */
export const CARS_START = 1;
/** Price of a repaint (any colour change), and of every car/trailer added to the train. Fewer cars and renaming are free. */
export const PAINT_COST = 60;
export const CAR_COST = 350;

/** German label for the current train length. */
export function trainLabel(cars: number): string {
  if (cars <= 1) return "1 Wagen";
  if (cars === 2) return "2 Wagen";
  return `${cars} Wagen`;
}

const paintIndex = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < PAINT_COLORS.length ? value : fallback;

/** The paint of a coaster with the old defaults filled in. */
export function coasterPaint(coaster: { id: number; paint?: Partial<CoasterPaint> }): CoasterPaint {
  const base = Math.abs(coaster.id | 0) % 4;
  return {
    rail: paintIndex(coaster.paint?.rail, base),
    support: paintIndex(coaster.paint?.support, SUPPORT_DEFAULT),
    train: paintIndex(coaster.paint?.train, base),
  };
}

export function coasterCars(coaster: { cars?: number }): number {
  const cars = coaster.cars;
  return typeof cars === "number" && Number.isInteger(cars) && cars >= CARS_MIN && cars <= CARS_MAX ? cars : CARS_DEFAULT;
}

/** Cleans a coaster name (1–24 characters, no control characters or angle brackets); null when nothing is left. */
export function cleanCoasterName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.normalize("NFC").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 24).trim();
  return name ? name : null;
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
export const DIR_NAMES = ["Norden", "Osten", "Süden", "Westen"];

export interface Cursor {
  x: number;
  y: number;
  dir: number;
  /** Level at the start of the next piece. */
  h: number;
}

export interface CoasterLayout {
  /** Station tiles then one entry per piece tile (low = lowest track level on it). */
  tiles: { tile: number; low: number; piece: number }[];
  cursor: Cursor;
  closed: boolean;
  /** Pieces that fit (a save could hold more that no longer do). */
  valid: number;
  error: string | null;
}

export function stationTiles(station: number, dir: number): number[] {
  const { x, y } = parkXY(station);
  const out: number[] = [];
  for (let k = 0; k < STATION_LEN; k += 1) {
    const nx = x + DX[dir] * k;
    const ny = y + DY[dir] * k;
    if (!inPark(nx, ny)) return [];
    out.push(parkIndex(nx, ny));
  }
  return out;
}

/** Tiles a piece covers from a cursor and where the next piece starts, or null if it cannot go there. */
export function pieceStep(c: Cursor, kind: PieceKind): { tiles: { x: number; y: number; low: number }[]; next: Cursor } | null {
  const { x, y, dir, h } = c;
  const at = { x, y, low: h };
  switch (kind) {
    case "straight":
      return { tiles: [at], next: { x: x + DX[dir], y: y + DY[dir], dir, h } };
    case "rise":
    case "rise2": {
      const up = CLIMB[kind]!;
      if (h + up > MAX_LEVEL) return null;
      return { tiles: [at], next: { x: x + DX[dir], y: y + DY[dir], dir, h: h + up } };
    }
    case "fall":
    case "plunge": {
      if (h <= 0) return null;
      const low = Math.max(0, h - DESCENT[kind]!);
      return { tiles: [{ x, y, low }], next: { x: x + DX[dir], y: y + DY[dir], dir, h: low } };
    }
    case "left":
    case "bleft":
    case "right":
    case "bright": {
      const d = (dir + (kind === "right" || kind === "bright" ? 1 : 3)) % 4;
      return { tiles: [at], next: { x: x + DX[d], y: y + DY[d], dir: d, h } };
    }
    case "rleft":
    case "rright":
    case "uleft":
    case "uright": {
      if (h + 1 > MAX_LEVEL) return null;
      const d = (dir + (kind === "rright" || kind === "uright" ? 1 : 3)) % 4;
      return { tiles: [at], next: { x: x + DX[d], y: y + DY[d], dir: d, h: h + 1 } };
    }
    case "fleft":
    case "fright": {
      if (h <= 0) return null;
      const low = Math.max(0, h - 1);
      const d = (dir + (kind === "fright" ? 1 : 3)) % 4;
      return { tiles: [{ x, y, low }], next: { x: x + DX[d], y: y + DY[d], dir: d, h: low } };
    }
    case "up":
      if (h >= MAX_LEVEL) return null;
      return { tiles: [at], next: { x: x + DX[dir], y: y + DY[dir], dir, h: h + 1 } };
    case "down": {
      if (h <= 0) return null;
      const low = Math.max(0, h - 2);
      return { tiles: [{ x, y, low }], next: { x: x + DX[dir], y: y + DY[dir], dir, h: low } };
    }
    case "loop":
      return { tiles: [at, { x: x + DX[dir], y: y + DY[dir], low: h }], next: { x: x + 2 * DX[dir], y: y + 2 * DY[dir], dir, h } };
  }
}

/** Why a tile cannot take track at a level (null = fine). `grid` comes from blockGrid. */
export function tileBlocked(grid: Uint8Array, tile: number, low: number): string | null {
  const code = grid[tile];
  if (code === TILE.grass) return null;
  if (code === TILE.path && low >= CLEAR_LEVEL) return null;
  if (code === TILE.path) return "coaster_path_low";
  // 0.138: high track may also pass over stands, benches and decor that fit below it.
  if (code !== TILE.habitat && code !== TILE.coaster && code !== TILE.board && code !== TILE.entrance && underLevel(code) <= low) return null;
  // Elevated track may fly over a habitat (RCT3-style); supports must still find legal ground.
  if (code === TILE.habitat && low >= CLEAR_LEVEL) return null;
  if (code === TILE.habitat) return "coaster_habitat";
  if (code === TILE.coaster) return "coaster_track";
  return "coaster_blocked";
}

/** How far a support may step aside to reach grass, in tiles. A 5×5 habitat is at most 2 tiles from its edge. */
export const SUPPORT_SPAN = 3;

/** Only open grass may take a support post — not habitats, animals, paths or buildings. */
export function supportGroundOk(code: number): boolean {
  return code === TILE.grass;
}

/**
 * Tile under the track if it is grass; otherwise the nearest grass within SUPPORT_SPAN.
 * Null when no legal foot exists (the piece should not be placed).
 */
export function findSupportFoot(grid: Uint8Array, tile: number): number | null {
  if (!Number.isInteger(tile) || tile < 0 || tile >= PARK_TILES) return null;
  if (supportGroundOk(grid[tile])) return tile;
  const origin = parkXY(tile);
  let best: number | null = null;
  let bestD = Infinity;
  for (let dy = -SUPPORT_SPAN; dy <= SUPPORT_SPAN; dy += 1) {
    for (let dx = -SUPPORT_SPAN; dx <= SUPPORT_SPAN; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = origin.x + dx;
      const ny = origin.y + dy;
      if (!inPark(nx, ny)) continue;
      const at = parkIndex(nx, ny);
      if (!supportGroundOk(grid[at])) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = at;
      }
    }
  }
  return best;
}

/** Occupancy for building one coaster: everything else (habitats, objects, other coasters) blocks. */
export function blockGrid(park: ParkState, habitats: ParkHabitatRef[], coasters: Coaster[], except = -1, extraRides: RideRef[] = []): Uint8Array {
  const others = coasters.filter((coaster) => coaster.id !== except);
  const grid = occupancy(park, habitats, [...rideRefs(others), ...extraRides.filter((ride) => ride.id !== except)]);
  for (const coaster of others) for (const entry of coasterLayout(coaster).tiles) grid[entry.tile] = TILE.coaster;
  // Your own queue line keeps low track away (high track may pass over it).
  const mine = coasters.find((coaster) => coaster.id === except);
  for (const tile of mine?.queue ?? []) if (grid[tile] === TILE.grass) grid[tile] = TILE.path;
  return grid;
}

/** Can a station go here? Returns a reason or null. Paths may come later. */
export function stationProblem(grid: Uint8Array, station: number, dir: number): string | null {
  if (!Number.isInteger(station) || station < 0 || station >= PARK_TILES || !Number.isInteger(dir) || dir < 0 || dir > 3) return "coaster_blocked";
  const tiles = stationTiles(station, dir);
  if (tiles.length < STATION_LEN) return "coaster_edge";
  if (tiles.some((tile) => grid[tile] !== TILE.grass)) return "coaster_blocked";
  // The first track tile after the station must be on the park too.
  const first = parkXY(tiles[STATION_LEN - 1]);
  if (!inPark(first.x + DX[dir], first.y + DY[dir])) return "coaster_edge";
  return null;
}

/**
 * Walk the pieces from the station: tiles, the open end (cursor) and whether the circuit is closed.
 * With a grid, pieces must also fit there (building); without one only the geometry is checked.
 */
export function coasterLayout(coaster: Pick<Coaster, "station" | "dir" | "pieces">, grid?: Uint8Array): CoasterLayout {
  const station = stationTiles(coaster.station, coaster.dir);
  const tiles = station.map((tile) => ({ tile, low: 0, piece: -1 }));
  const used = new Set(station);
  const end = parkXY(station[station.length - 1] ?? coaster.station);
  let cursor: Cursor = { x: end.x + DX[coaster.dir], y: end.y + DY[coaster.dir], dir: coaster.dir, h: 0 };
  const start = parkXY(coaster.station);
  let closed = false;
  let valid = 0;
  let error: string | null = station.length < STATION_LEN ? "coaster_edge" : null;
  for (let index = 0; index < coaster.pieces.length && !error; index += 1) {
    if (closed) {
      error = "coaster_closed";
      break;
    }
    const step = pieceStep(cursor, coaster.pieces[index]);
    if (!step) {
      error = CLIMB[coaster.pieces[index]] ? "coaster_high" : "coaster_low";
      break;
    }
    for (const t of step.tiles) {
      if (!inPark(t.x, t.y)) error = "coaster_edge";
      else {
        const tile = parkIndex(t.x, t.y);
        if (used.has(tile)) error = "coaster_cross";
        else if (grid) {
          error = tileBlocked(grid, tile, t.low);
          if (!error && t.low >= CLEAR_LEVEL && findSupportFoot(grid, tile) === null) error = "coaster_support";
        }
      }
      if (error) break;
    }
    if (!error && grid && coaster.pieces[index] === "loop") {
      const soFar = { station: coaster.station, dir: coaster.dir, pieces: coaster.pieces.slice(0, index + 1) };
      if (loopSupportFeet(grid, soFar, index) === null) error = "coaster_support";
    }
    if (error) break;
    for (const t of step.tiles) {
      const tile = parkIndex(t.x, t.y);
      used.add(tile);
      tiles.push({ tile, low: t.low, piece: index });
    }
    cursor = step.next;
    valid = index + 1;
    closed = cursor.x === start.x && cursor.y === start.y && cursor.dir === coaster.dir && cursor.h === 0;
  }
  return { tiles, cursor, closed, valid, error };
}

/** Tiles a coaster takes in the park (paths may stay under high track). */
export function trackTiles(coaster: Pick<Coaster, "station" | "dir" | "pieces">): TrackTile[] {
  // 0.138: occupancy()/summarize() ask for the same layouts many times per tick and per pointer move;
  // the walk over the pieces only depends on station, direction and pieces, so keep the last results.
  const key = coaster.station + ":" + coaster.dir + ":" + coaster.pieces.join(",");
  const hit = TRACK_MEMO.get(key);
  if (hit) return hit;
  const tiles = coasterLayout(coaster).tiles.map((entry) => ({ tile: entry.tile, high: entry.low >= CLEAR_LEVEL, low: entry.low }));
  if (TRACK_MEMO.size >= 96) TRACK_MEMO.delete(TRACK_MEMO.keys().next().value as string);
  TRACK_MEMO.set(key, tiles);
  return tiles;
}
const TRACK_MEMO = new Map<string, TrackTile[]>();

export function rideRefs(coasters: Coaster[] | undefined): RideRef[] {
  return (coasters ?? []).map((coaster) => ({
    id: coaster.id,
    station: stationTiles(coaster.station, coaster.dir),
    track: trackTiles(coaster),
    state: isBroken(coaster) ? "closed" : coaster.state,
    price: coaster.price,
    excitement: coaster.stats?.excitement ?? 0,
    intensity: coaster.stats?.intensity ?? 0,
    nausea: coaster.stats?.nausea ?? 0,
    queue: coaster.queue ?? [],
    lap: coaster.stats?.lapSec ?? 20,
    cars: coasterCars(coaster),
    ...(coaster.photo && coaster.photo.price > 0 ? { photo: coaster.photo.price } : {}),
    ...(isBroken(coaster) ? { broken: true } : {}),
  }));
}

export const MAX_QUEUE = 12;
export const QUEUE_COST = 15;

/** Free tiles beside a station (not at its ends, where the track comes and goes). */
function stationSides(coaster: Pick<Coaster, "station" | "dir">): number[] {
  const tiles = stationTiles(coaster.station, coaster.dir);
  const out: number[] = [];
  for (const tile of tiles) {
    const { x, y } = parkXY(tile);
    for (const d of [(coaster.dir + 1) & 3, (coaster.dir + 3) & 3]) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (inPark(nx, ny)) out.push(parkIndex(nx, ny));
    }
  }
  return out;
}

/** The ground a queue may use: free grass, nothing of this coaster's station or track. */
function queueGrid(park: ParkState, habitats: ParkHabitatRef[], coasters: Coaster[], coaster: Coaster, extraRides: RideRef[] = []): Uint8Array {
  const grid = blockGrid(park, habitats, coasters, coaster.id, extraRides);
  for (const entry of coasterLayout(coaster).tiles) if (entry.low < CLEAR_LEVEL) grid[entry.tile] = TILE.coaster;
  const st = stationTiles(coaster.station, coaster.dir);
  for (const tile of st) grid[tile] = TILE.coaster;
  // The track comes in behind the station and leaves in front of it: keep two tiles free each way.
  if (st.length) {
    const a = parkXY(st[0]);
    const b = parkXY(st[st.length - 1]);
    for (let k = 1; k <= 2; k += 1) {
      for (const [x, y] of [[a.x - DX[coaster.dir] * k, a.y - DY[coaster.dir] * k], [b.x + DX[coaster.dir] * k, b.y + DY[coaster.dir] * k]]) if (inPark(x, y) && grid[parkIndex(x, y)] === TILE.grass) grid[parkIndex(x, y)] = TILE.coaster;
    }
  }
  const mine = coaster.queue ?? [];
  for (const tile of mine) if (grid[tile] === TILE.path && tileAt(park, tile) !== TILE.path) grid[tile] = TILE.grass;
  return grid;
}

/** Why a hand-drawn queue does not work (null = fine). */
export function queueProblem(park: ParkState, habitats: ParkHabitatRef[], coasters: Coaster[], coaster: Coaster, tiles: number[], extraRides: RideRef[] = []): string | null {
  if (tiles.length === 0) return null;
  if (tiles.length > MAX_QUEUE) return "queue_long";
  const grid = queueGrid(park, habitats, coasters, coaster, extraRides);
  if (new Set(tiles).size !== tiles.length) return "queue_blocked";
  for (const tile of tiles) if (!Number.isInteger(tile) || tile < 0 || tile >= PARK_TILES || grid[tile] !== TILE.grass) return "queue_blocked";
  if (!stationSides(coaster).includes(tiles[0])) return "queue_head";
  for (let k = 1; k < tiles.length; k += 1) {
    const a = parkXY(tiles[k - 1]);
    const b = parkXY(tiles[k]);
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) return "queue_chain";
  }
  const tail = parkXY(tiles[tiles.length - 1]);
  const touches = [0, 1, 2, 3].some((d) => inPark(tail.x + DX[d], tail.y + DY[d]) && tileAt(park, parkIndex(tail.x + DX[d], tail.y + DY[d])) === TILE.path);
  return touches ? null : "queue_no_path";
}

/** A queue from a tile beside the station to the nearest path (3–8 tiles), or null. */
export function autoQueue(park: ParkState, habitats: ParkHabitatRef[], coasters: Coaster[], coaster: Coaster, extraRides: RideRef[] = []): number[] | null {
  const grid = queueGrid(park, habitats, coasters, coaster, extraRides);
  const nextToPath = (tile: number) => {
    const { x, y } = parkXY(tile);
    return [0, 1, 2, 3].some((d) => inPark(x + DX[d], y + DY[d]) && tileAt(park, parkIndex(x + DX[d], y + DY[d])) === TILE.path);
  };
  let best: number[] | null = null;
  for (const head of stationSides(coaster)) {
    if (grid[head] !== TILE.grass) continue;
    const prev = new Map<number, number>([[head, -1]]);
    const depth = new Map<number, number>([[head, 0]]);
    const open = [head];
    let found = -1;
    for (let i = 0; i < open.length && found < 0; i += 1) {
      const tile = open[i];
      const d = depth.get(tile)!;
      if (d >= 2 && nextToPath(tile)) { found = tile; break; }
      if (d >= 7) continue;
      const { x, y } = parkXY(tile);
      for (let k = 0; k < 4; k += 1) {
        const nx = x + DX[k];
        const ny = y + DY[k];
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

/** Coaster whose station or track covers a tile. */
export function coasterAtTile(coasters: Coaster[] | undefined, tile: number): Coaster | null {
  for (const coaster of coasters ?? []) if (coasterLayout(coaster).tiles.some((entry) => entry.tile === tile)) return coaster;
  return null;
}

export function coasterCost(coaster: Pick<Coaster, "pieces">): number {
  return STATION_COST + coaster.pieces.reduce((sum, piece) => sum + PIECE_INFO[piece].cost, 0);
}

// ---------------------------------------------------------------- ready-made layouts

/** A ready-made closed circuit: station facing north at its first tile, pieces relative to it (rotate freely). */
export interface Blueprint {
  id: string;
  name: string;
  blurb: string;
  pieces: PieceKind[];
  kind?: CoasterKind;
}

const seq = (text: string): PieceKind[] =>
  [...text].map((c) => ({ S: "straight", L: "left", R: "right", U: "up", D: "down", O: "loop" } as Record<string, PieceKind>)[c]);

export const BLUEPRINTS: Blueprint[] = [
  { id: "familie", name: "Familienflitzer", blurb: "Gemütliche Runde mit einem kleinen Hügel. Für alle Besucher, wenig Nervenkitzel.", pieces: seq("SSUDRSSSRSSSSSSSRSSSR") },
  { id: "wildemaus", name: "Wilde Maus", blurb: "Schmale Zickzack-Bahn mit vielen Kurven auf wenig Platz.", pieces: seq("SUUUDLSRRSLLSRRSSRSSSSSSSSSSDRR") },
  { id: "panorama", name: "Panorama-Tour", blurb: "Zwei Hügel und lange Geraden: schnell und mit Aussicht.", pieces: seq("SSUUUDDRSUUDRSSSSSSSSSSRSSSSR") },
  { id: "berg", name: "Bergbahn", blurb: "Hoher Kettenlift, steile Abfahrt, viel Tempo. Nichts für schwache Mägen.", pieces: seq("SUUUUDDRSSSRSSSSSSSSSSRSSSR") },
  { id: "looping", name: "Looping-Blitz", blurb: "Lift, Abfahrt und ein Looping. Die aufregendste Vorlage.", pieces: seq("UUUUDDRSOSRSSSSSSSSSRSSSSR") },
  {
    id: "wildwasser",
    name: "Wildwasser-Rafting",
    blurb: "Strömende Wasserrinne mit Förderband-Lift, steilen Kurven und Spritz-Abfahrten.",
    kind: "rafting",
    pieces: [
      "straight", "up", "up", "up", "down", "fall", "straight", "bright",
      "up", "up", "down", "straight", "bright",
      "straight", "up", "fall", "straight", "straight", "straight", "straight", "straight", "straight", "straight", "bright",
      "straight", "straight", "straight", "straight", "bright",
    ],
  },
];

export function blueprintById(id: unknown): Blueprint | null {
  return BLUEPRINTS.find((entry) => entry.id === id) ?? null;
}

const bpStats = new Map<string, CoasterStats | null>();
/** Ratings of a layout on open ground (what the player sees before building; scenery adds a little). */
export function blueprintStats(bp: Blueprint): CoasterStats | null {
  if (!bpStats.has(bp.id)) bpStats.set(bp.id, rateCoaster({ station: parkIndex(PARK_SIZE >> 1, PARK_SIZE >> 1), dir: 0, pieces: bp.pieces }, 0));
  return bpStats.get(bp.id) ?? null;
}

export function blueprintSteel(bp: Blueprint): number {
  return STATION_STEEL + bp.pieces.reduce((sum, piece) => sum + pieceSteel(piece), 0);
}

export function blueprintCost(bp: Blueprint): number {
  return coasterCost(bp);
}

/** Does the whole layout fit at a station tile and direction? Reason or null. */
export function blueprintProblem(grid: Uint8Array, station: number, dir: number, bp: Blueprint): string | null {
  const problem = stationProblem(grid, station, dir);
  if (problem) return problem;
  const layout = coasterLayout({ station, dir, pieces: bp.pieces }, grid);
  if (layout.error) return layout.error;
  if (layout.valid < bp.pieces.length) return "coaster_blocked";
  return layout.closed ? null : "coaster_open";
}

// ---------------------------------------------------------------- RCT-style building rules

/** Highest speed at which a chain lift still makes sense (above it the train has momentum to spare). */
const CHAIN_MAX_V = 3.1;

/**
 * Speed along an open track from the station (same physics as a lap). `stallAt` is the first path
 * point where the train runs out of speed (−1 = it keeps going), `end` the speed at the open end.
 */
export function openRun(path: TrackPath): { stallAt: number; end: number } {
  const pts = path.points;
  let v = STATION_V;
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const p = pts[i];
    if (p.station) v = STATION_V;
    else if (p.lift) v = Math.max(v, LIFT_V);
    const q = pts[i + 1];
    const ds = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    const v2 = v * v - 2 * G * (q.y - p.y) - 2 * (0.012 * G + 0.0022 * v * v) * ds;
    if (v2 <= 0.02 && !(q.lift || q.station)) return { stallAt: i, end: 0 };
    v = Math.sqrt(Math.max(v2, 0.02));
    if (q.lift) v = Math.max(v, LIFT_V);
  }
  return { stallAt: -1, end: v };
}

/**
 * Why a piece cannot be added at the open end (null = it can): geometry and blocked ground first,
 * then the RCT rules: no valley kink right after a steep drop, no chain lift when the train still
 * has plenty of speed, and unpowered climbs need enough momentum to crest.
 */
export function pieceProblem(coaster: Pick<Coaster, "station" | "dir" | "pieces"> & { kind?: CoasterKind }, piece: PieceKind, grid?: Uint8Array): string | null {
  if (isRafting(coaster) && piece === "loop") return "rafting_no_loop";
  const next = { station: coaster.station, dir: coaster.dir, pieces: [...coaster.pieces, piece] };
  const layout = coasterLayout(next, grid);
  if (layout.valid <= coaster.pieces.length) return layout.error ?? "coaster_blocked";
  const prev = coaster.pieces[coaster.pieces.length - 1];
  if (prev && DESCENT[prev] && CLIMB[piece] && (DESCENT[prev] ?? 0) >= 2) return "coaster_steep";
  if (isChainLift(piece) || CLIMB[piece]) {
    const before = openRun(trackPath(coaster));
    if (isChainLift(piece) && before.stallAt < 0 && before.end > CHAIN_MAX_V) return "coaster_chain";
  }
  const run = openRun(trackPath(next));
  if (run.stallAt >= 0) return "coaster_slow";
  return null;
}

/** Auto-complete uses chain lifts only where the unpowered climb would not make it. */
export function softenLifts(coaster: Pick<Coaster, "station" | "dir" | "pieces">, route: PieceKind[]): PieceKind[] {
  const out = [...route];
  const ok = (pieces: PieceKind[]) => simulate(trackPath({ ...coaster, pieces: [...coaster.pieces, ...pieces] })).ok;
  if (!ok(out)) return out;
  for (let i = 0; i < out.length; i += 1) {
    const soft: Partial<Record<PieceKind, PieceKind>> = { up: "rise", uleft: "rleft", uright: "rright" };
    const alt = soft[out[i]];
    if (!alt) continue;
    const was = out[i];
    out[i] = alt;
    if (!ok(out)) out[i] = was;
  }
  return out;
}

// ---------------------------------------------------------------- closing helper

/**
 * Pieces that lead from the open end back into the station (arriving level, in its direction),
 * avoiding blocked tiles; null when there is no way (or it would need more than `max` pieces).
 */
export function closeRoute(coaster: Pick<Coaster, "station" | "dir" | "pieces">, grid: Uint8Array, max = 60): PieceKind[] | null {
  const layout = coasterLayout(coaster, grid);
  if (layout.error || layout.closed) return layout.closed ? [] : null;
  const used = new Set(layout.tiles.map((entry) => entry.tile));
  const start = parkXY(coaster.station);
  const key = (c: Cursor) => ((c.y * PARK_SIZE + c.x) * 4 + c.dir) * (MAX_LEVEL + 1) + c.h;
  const goal = key({ x: start.x, y: start.y, dir: coaster.dir, h: 0 });
  const cost = new Map<number, number>();
  const prev = new Map<number, { from: number; piece: PieceKind; cursor: Cursor }>();
  const cursors = new Map<number, Cursor>();
  const weights: Partial<Record<PieceKind, number>> = { straight: 1, left: 1.1, right: 1.1, down: 1.15, up: 1.6 };
  // At least this many pieces are still missing: search towards the station, high tracks have a lot of room
  const missing = (c: Cursor) => Math.max(Math.abs(c.x - start.x) + Math.abs(c.y - start.y), Math.ceil(c.h / 2) * 1.15);
  const startKey = key(layout.cursor);
  cost.set(startKey, 0);
  cursors.set(startKey, layout.cursor);
  // Small A* with a binary heap of [cost so far + at least missing, key].
  const heap: [number, number][] = [[missing(layout.cursor), startKey]];
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  let expanded = 0;
  while (heap.length > 0 && expanded < 40000) {
    const [rank, best] = pop();
    const bestCost = cost.get(best)!;
    if (rank > bestCost + missing(cursors.get(best)!) + 1e-6) continue;
    expanded += 1;
    if (best === goal) break;
    const at = cursors.get(best)!;
    for (const piece of ["straight", "left", "right", "down", "up"] as PieceKind[]) {
      const step = pieceStep(at, piece);
      if (!step) continue;
      if (step.tiles.some((t) => !inPark(t.x, t.y) || used.has(parkIndex(t.x, t.y)) || tileBlocked(grid, parkIndex(t.x, t.y), t.low))) continue;
      const k = key(step.next);
      // Down first: a slow train does not get far on level track high up
      const next = bestCost + weights[piece]! + step.next.h * 0.02;
      const rest = missing(step.next);
      if (next >= (cost.get(k) ?? Infinity) || next + rest > max) continue;
      cost.set(k, next);
      cursors.set(k, step.next);
      prev.set(k, { from: best, piece, cursor: step.next });
      push([next + rest, k]);
    }
  }
  if (!prev.has(goal)) return null;
  const out: PieceKind[] = [];
  let k = goal;
  while (k !== startKey) {
    const p = prev.get(k)!;
    out.push(p.piece);
    k = p.from;
  }
  out.reverse();
  // The search does not remember its own tiles: make sure the route does not cross itself.
  const check = coasterLayout({ ...coaster, pieces: [...coaster.pieces, ...out] }, grid);
  return check.closed && !check.error ? out : null;
}

/** Plain-language hint how far the open end is from the station entry. */
export function closeHint(coaster: Pick<Coaster, "station" | "dir" | "pieces">): string {
  const layout = coasterLayout(coaster);
  if (layout.closed) return "Rundkurs geschlossen.";
  const start = parkXY(coaster.station);
  // The track must arrive on the tile before the station, heading in the station direction.
  const ex = start.x - DX[coaster.dir];
  const ey = start.y - DY[coaster.dir];
  const c = layout.cursor;
  const dx = ex - c.x;
  const dy = ey - c.y;
  // Seen from the train: forward and to the right of the open end.
  const ahead = dx * DX[c.dir] + dy * DY[c.dir];
  const right = -dx * DY[c.dir] + dy * DX[c.dir];
  const parts: string[] = [];
  if (ahead) parts.push(`${Math.abs(ahead)} ${ahead > 0 ? "geradeaus" : "zurück"}`);
  if (right) parts.push(`${Math.abs(right)} nach ${right > 0 ? "rechts" : "links"}`);
  if (c.h > 0) parts.push(`${c.h} ${c.h === 1 ? "Stufe" : "Stufen"} runter`);
  return parts.length ? `Zur Station: ${parts.join(", ")}.` : "Direkt vor der Station: jetzt in ihre Richtung einfahren.";
}

// ---------------------------------------------------------------- 3D track

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  /** Arc length from the station start. */
  s: number;
  /** Unit tangent and track "up" (towards the riders' heads). */
  t: [number, number, number];
  up: [number, number, number];
  /** Station or chain lift (the train is pulled). */
  lift: boolean;
  station: boolean;
  /** Piece index (−1 = station). */
  piece: number;
}

export interface TrackPath {
  points: TrackPoint[];
  length: number;
  closed: boolean;
}

const HALF = (PARK_SIZE * PARK_TILE) / 2;
const pathCache = new Map<string, TrackPath>();

function tileCentre(x: number, y: number): { x: number; z: number } {
  return { x: (x + 0.5) * PARK_TILE - HALF, z: (y + 0.5) * PARK_TILE - HALF };
}

/** The smooth centre line of a coaster (world units), sampled about every 0.25 units. */
export function trackPath(coaster: Pick<Coaster, "station" | "dir" | "pieces">): TrackPath {
  const cacheKey = `${coaster.station}:${coaster.dir}:${coaster.pieces.join(",")}`;
  const hit = pathCache.get(cacheKey);
  if (hit) return hit;
  const layout = coasterLayout(coaster);
  const pieces = coaster.pieces.slice(0, layout.valid);
  type Raw = { x: number; y: number; z: number; fixed: boolean; lift: boolean; station: boolean; piece: number; up?: [number, number, number]; bank: number };
  const raw: Raw[] = [];
  const half = PARK_TILE / 2;
  // Station: straight, level, from the entry edge of its first tile.
  const s0 = parkXY(coaster.station);
  const c0 = tileCentre(s0.x, s0.y);
  const f0 = { x: DX[coaster.dir], z: DY[coaster.dir] };
  for (let k = 0; k < STATION_LEN * 8; k += 1) {
    const d = (k / 8) * PARK_TILE;
    raw.push({ x: c0.x - f0.x * half + f0.x * d, y: TRACK_Y, z: c0.z - f0.z * half + f0.z * d, fixed: true, lift: true, station: true, piece: -1, bank: 0 });
  }
  const end = parkXY(stationTiles(coaster.station, coaster.dir)[STATION_LEN - 1] ?? coaster.station);
  let cursor: Cursor = { x: end.x + DX[coaster.dir], y: end.y + DY[coaster.dir], dir: coaster.dir, h: 0 };
  pieces.forEach((piece, index) => {
    const step = pieceStep(cursor, piece)!;
    const c = tileCentre(cursor.x, cursor.y);
    const f = { x: DX[cursor.dir], z: DY[cursor.dir] };
    // Right-hand side in the park plane (x east, z south): north (0,−1) → east (1,0).
    const r = { x: -f.z, z: f.x };
    const e = { x: c.x - f.x * half, z: c.z - f.z * half };
    const h0 = TRACK_Y + cursor.h * LEVEL_H;
    const h1 = TRACK_Y + step.next.h * LEVEL_H;
    if (piece === "loop") {
      // The whole piece comes from LOOP_PROFILE (its last point is the next piece's first one). All
      // points are fixed, so the smoothing keeps the shape.
      for (const q of LOOP_PROFILE.slice(0, -1)) {
        const fwd = PARK_TILE + q.a;
        const up: [number, number, number] = [-f.x * Math.sin(q.phi), Math.cos(q.phi), -f.z * Math.sin(q.phi)];
        raw.push({ x: e.x + f.x * fwd + r.x * q.lat, y: h0 + q.y, z: e.z + f.z * fwd + r.z * q.lat, fixed: true, lift: false, station: false, piece: index, up, bank: 0 });
      }
    } else if (curveSign(piece)) {
      const sign = curveSign(piece);
      const banked = piece === "bleft" || piece === "bright";
      const centre = { x: e.x + r.x * half * sign, z: e.z + r.z * half * sign };
      const n = 10;
      const chain = isChainLift(piece);
      for (let k = 0; k < n; k += 1) {
        const th = (k / n) * (Math.PI / 2);
        const t = k / n;
        raw.push({
          x: centre.x - r.x * sign * half * Math.cos(th) + f.x * half * Math.sin(th),
          y: h0 + (h1 - h0) * t,
          z: centre.z - r.z * sign * half * Math.cos(th) + f.z * half * Math.sin(th),
          fixed: false,
          lift: chain,
          station: false,
          piece: index,
          bank: banked ? sign * 2.1 : sign,
        });
      }
    } else {
      const n = 8;
      for (let k = 0; k < n; k += 1) {
        const t = k / n;
        raw.push({ x: e.x + f.x * PARK_TILE * t, y: h0 + (h1 - h0) * t, z: e.z + f.z * PARK_TILE * t, fixed: false, lift: isChainLift(piece), station: false, piece: index, bank: 0 });
      }
    }
    cursor = step.next;
  });
  if (!layout.closed) {
    // Open end: one last point at the cursor's entry edge.
    const c = tileCentre(cursor.x, cursor.y);
    raw.push({ x: c.x - DX[cursor.dir] * half, y: TRACK_Y + cursor.h * LEVEL_H, z: c.z - DY[cursor.dir] * half, fixed: true, lift: false, station: false, piece: pieces.length - 1, bank: 0 });
  }
  const n = raw.length;
  const closed = layout.closed;
  // Round off the height profile (crests, valleys, lift ends); loops and the station keep their shape.
  for (let pass = 0; pass < 10; pass += 1) {
    const ys = raw.map((p) => p.y);
    for (let i = 0; i < n; i += 1) {
      if (raw[i].fixed) continue;
      const a = closed ? (i - 1 + n) % n : Math.max(0, i - 1);
      const b = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
      raw[i].y = (ys[a] + 2 * ys[i] + ys[b]) / 4;
    }
  }
  // Slopes meet the level track of a station or loop without a kink: ease out over the last stretch.
  const EASE = 4;
  const smoothed = raw.map((p) => p.y);
  for (let i = 0; i < n; i += 1) {
    if (raw[i].fixed) continue;
    for (let k = 1; k <= EASE; k += 1) {
      const a = closed ? (i - k + n) % n : i - k;
      const b = closed ? (i + k) % n : i + k;
      const level = raw[a]?.fixed ? smoothed[a] : raw[b]?.fixed ? smoothed[b] : null;
      if (level === null) continue;
      const u = 1 - k / (EASE + 1);
      raw[i].y = smoothed[i] + (level - smoothed[i]) * u * u * (3 - 2 * u);
      break;
    }
  }
  // Banking spreads a little past the curve ends, but never tilts a loop (those points stay bank 0).
  const bank = raw.map((p) => p.bank);
  for (let pass = 0; pass < 9; pass += 1) {
    const copy = [...bank];
    for (let i = 0; i < n; i += 1) {
      if (raw[i].up) continue;
      const a = closed ? (i - 1 + n) % n : Math.max(0, i - 1);
      const b = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
      bank[i] = (copy[a] + 2 * copy[i] + copy[b]) / 4;
    }
  }
  const points: TrackPoint[] = [];
  let s = 0;
  for (let i = 0; i < n; i += 1) {
    const p = raw[i];
    if (i > 0) s += Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y, p.z - raw[i - 1].z);
    const a = closed ? raw[(i - 1 + n) % n] : raw[Math.max(0, i - 1)];
    const b = closed ? raw[(i + 1) % n] : raw[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    let tz = b.z - a.z;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;
    let up: [number, number, number];
    if (p.up) up = p.up;
    else {
      // Bank into curves: tilt "up" toward the inside (the right-hand side for right turns).
      const rx = -tz;
      const rz = tx;
      const rl = Math.hypot(rx, rz) || 1;
      const k = bank[i] * 0.42;
      up = [(rx / rl) * Math.sin(k), Math.cos(k), (rz / rl) * Math.sin(k)];
    }
    const dot = up[0] * tx + up[1] * ty + up[2] * tz;
    let ux = up[0] - tx * dot;
    let uy = up[1] - ty * dot;
    let uz = up[2] - tz * dot;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul;
    uy /= ul;
    uz /= ul;
    points.push({ x: p.x, y: p.y, z: p.z, s, t: [tx, ty, tz], up: [ux, uy, uz], lift: p.lift, station: p.station, piece: p.piece });
  }
  let length = s;
  if (closed && n > 1) length += Math.hypot(raw[0].x - raw[n - 1].x, raw[0].y - raw[n - 1].y, raw[0].z - raw[n - 1].z);
  const path = { points, length, closed };
  if (pathCache.size > 48) pathCache.delete(pathCache.keys().next().value!);
  pathCache.set(cacheKey, path);
  return path;
}


/** A-frame geometry shared by the renderer and the foot check (two small frames at the ring's front and back). */
export const LOOP_FRAME_GAP = 0.44;
/** Lateral offset of a leg's head (at the ring's height) and of its intended foot, in world units. */
export const LOOP_FRAME_HEAD = 0.42;
export const LOOP_FRAME_FOOT = 1.35;
/**
 * How far an A-frame foot may step onto grass, in tiles. One tile keeps the leg a real A-frame
 * beside the loop; farther would look like a brace across a habitat, so the piece is refused.
 */
export const LOOP_LEG_SPAN = 1;

export interface LoopFrame {
  /** Ring point the frame hangs off (its widest point along the track). */
  edge: { x: number; y: number; z: number };
  /** Along-track direction (unit, horizontal) and sideways direction (right). */
  t: { x: number; z: number };
  s: { x: number; z: number };
  /** −1 = front of the ring, +1 = back. */
  out: number;
  /** Frame centre on the ground plane (a hand's width outside the ring). */
  base: { x: number; z: number };
  /** Intended foot positions, sideways −1 then +1. */
  feet: { x: number; z: number }[];
}

/** The two A-frames of one loop piece, from its path points (empty when the points are not a loop). */
export function loopFrames(own: readonly TrackPoint[]): LoopFrame[] {
  if (own.length < 4) return [];
  const first = own[0];
  const last = own[own.length - 1];
  const len = Math.hypot(last.x - first.x, last.z - first.z) || 1;
  const t = { x: (last.x - first.x) / len, z: (last.z - first.z) / len };
  const s = { x: -t.z, z: t.x };
  const along = (p: TrackPoint) => (p.x - first.x) * t.x + (p.z - first.z) * t.z;
  const ring = own.filter((p) => p.y > first.y + LOOP_CROSS + 0.9);
  if (ring.length < 4) return [];
  const front = ring.reduce((best, p) => (along(p) < along(best) ? p : best), ring[0]);
  const back = ring.reduce((best, p) => (along(p) > along(best) ? p : best), ring[0]);
  return ([[front, -1], [back, 1]] as const).map(([edge, out]) => {
    const base = { x: edge.x + t.x * out * LOOP_FRAME_GAP, z: edge.z + t.z * out * LOOP_FRAME_GAP };
    return {
      edge: { x: edge.x, y: edge.y, z: edge.z },
      t,
      s,
      out,
      base,
      feet: [-1, 1].map((sign) => ({ x: base.x + s.x * sign * LOOP_FRAME_FOOT, z: base.z + s.z * sign * LOOP_FRAME_FOOT })),
    };
  });
}

function worldToParkTile(wx: number, wz: number): number | null {
  const tx = Math.floor((wx + HALF) / PARK_TILE);
  const ty = Math.floor((wz + HALF) / PARK_TILE);
  if (!inPark(tx, ty)) return null;
  return parkIndex(tx, ty);
}

/** Intended A-frame foot positions for a loop piece (four: two per frame), same geometry the renderer uses. */
export function loopIntendedFeet(coaster: Pick<Coaster, "station" | "dir" | "pieces">, pieceIndex: number): { x: number; z: number }[] {
  const own = trackPath(coaster).points.filter((p) => p.piece === pieceIndex);
  return loopFrames(own).flatMap((frame) => frame.feet);
}

/** Keep a planted foot inside a grass tile so the 0.16 foot box does not overlap the neighbour. */
function clampToTile(wx: number, wz: number, tile: number): { x: number; z: number } {
  const at = parkXY(tile);
  const c = tileCentre(at.x, at.y);
  const pad = PARK_TILE / 2 - 0.16;
  return {
    x: Math.min(c.x + pad, Math.max(c.x - pad, wx)),
    z: Math.min(c.z + pad, Math.max(c.z - pad, wz)),
  };
}

/** Plant one A-frame foot on grass: the intended spot if it is grass, else the nearest grass within LOOP_LEG_SPAN. */
export function plantLoopFoot(grid: Uint8Array, wx: number, wz: number): { x: number; z: number; tile: number } | null {
  const tile = worldToParkTile(wx, wz);
  if (tile === null) return null;
  if (supportGroundOk(grid[tile])) return { x: wx, z: wz, tile };
  const legal = findSupportFoot(grid, tile);
  if (legal === null) return null;
  const a = parkXY(tile);
  const b = parkXY(legal);
  if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > LOOP_LEG_SPAN) return null;
  const at = clampToTile(wx, wz, legal);
  return { x: at.x, z: at.z, tile: legal };
}

/**
 * Planted A-frame feet for a loop (front frame's two feet, then the back frame's), or null if any foot has no legal grass within LOOP_LEG_SPAN.
 * An empty array means the loop geometry could not be measured (the caller should skip the check).
 */
export function loopSupportFeet(grid: Uint8Array, coaster: Pick<Coaster, "station" | "dir" | "pieces">, pieceIndex: number): { x: number; z: number; tile: number }[] | null {
  const intended = loopIntendedFeet(coaster, pieceIndex);
  if (intended.length < 4) return [];
  const out: { x: number; z: number; tile: number }[] = [];
  for (const foot of intended) {
    const planted = plantLoopFoot(grid, foot.x, foot.z);
    if (!planted) return null;
    out.push(planted);
  }
  return out;
}

/** Position on the path at arc length s (wraps on closed tracks). */
export function pointAt(path: TrackPath, s: number): { x: number; y: number; z: number; t: [number, number, number]; up: [number, number, number]; i: number } {
  const pts = path.points;
  if (pts.length === 0) return { x: 0, y: 0, z: 0, t: [0, 0, 1], up: [0, 1, 0], i: 0 };
  if (path.closed) s = ((s % path.length) + path.length) % path.length;
  else s = Math.max(0, Math.min(pts[pts.length - 1].s, s));
  // Binary search for the segment.
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].s <= s) lo = mid;
    else hi = mid - 1;
  }
  const a = pts[lo];
  const b = lo + 1 < pts.length ? pts[lo + 1] : path.closed ? pts[0] : a;
  const segEnd = lo + 1 < pts.length ? b.s : path.length;
  const k = segEnd > a.s ? (s - a.s) / (segEnd - a.s) : 0;
  const mix = (u: number, v: number) => u + (v - u) * k;
  const t: [number, number, number] = [mix(a.t[0], b.t[0]), mix(a.t[1], b.t[1]), mix(a.t[2], b.t[2])];
  const up: [number, number, number] = [mix(a.up[0], b.up[0]), mix(a.up[1], b.up[1]), mix(a.up[2], b.up[2])];
  const tl = Math.hypot(...t) || 1;
  const ul = Math.hypot(...up) || 1;
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), t: [t[0] / tl, t[1] / tl, t[2] / tl], up: [up[0] / ul, up[1] / ul, up[2] / ul], i: lo };
}

// ---------------------------------------------------------------- physics & ratings

export interface RideRun {
  ok: boolean;
  /** Why the train did not make it ("coaster_open" = not a closed circuit, "coaster_stall"). */
  reason: string | null;
  /** Speed (world units/s) at every path point. */
  speed: number[];
  lapSec: number;
  stallAt: number;
}

/**
 * One lap from the station: gravity, rolling friction and air drag; the station tyres and chain
 * lifts pull the train at a steady speed. The train stalls when it runs out of speed elsewhere.
 */
export function simulate(path: TrackPath): RideRun {
  const pts = path.points;
  const speed: number[] = new Array(pts.length).fill(0);
  if (!path.closed || pts.length < 4) return { ok: false, reason: "coaster_open", speed, lapSec: 0, stallAt: -1 };
  let v = STATION_V;
  let time = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    if (p.station) v = STATION_V;
    else if (p.lift) v = Math.max(v, LIFT_V);
    speed[i] = v;
    const q = i + 1 < pts.length ? pts[i + 1] : pts[0];
    const ds = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    const dy = q.y - p.y;
    let v2 = v * v - 2 * G * dy - 2 * (0.012 * G + 0.0022 * v * v) * ds;
    const lifted = q.lift || q.station;
    if (v2 <= 0.02 && !lifted) return { ok: false, reason: "coaster_stall", speed, lapSec: 0, stallAt: i };
    v2 = Math.max(v2, 0.02);
    const nv = Math.sqrt(v2);
    time += ds / Math.max(0.3, (v + nv) / 2);
    v = nv;
  }
  return { ok: true, reason: null, speed, lapSec: Math.round(time * 10) / 10, stallAt: -1 };
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const clamp10 = (value: number) => round2(Math.max(0, Math.min(10, value)));

/**
 * RCT-style ratings from a successful run: speed, drops, loops, curves, g-forces, height, length
 * and nearby scenery (habitats, trees and flower beds within a few tiles of the track).
 */
/** Arc-length positions where a descending piece transitions onto a flat/straight piece (splashdown!). */
export function splashSpots(coaster: Pick<Coaster, "station" | "dir" | "pieces">, path?: TrackPath): number[] {
  const p = path ?? trackPath(coaster);
  const spots: number[] = [];
  const pieces = coaster.pieces;
  for (let i = 1; i < pieces.length; i += 1) {
    const prev = pieces[i - 1];
    const curr = pieces[i];
    if (!DESCENT[prev]) continue;
    if (DESCENT[curr] || CLIMB[curr] || curr === "loop") continue;
    // Find first track point belonging to piece i
    const pt = p.points.find((q) => q.piece === i);
    if (pt) spots.push(pt.s);
  }
  return spots;
}

export function rateCoaster(coaster: Pick<Coaster, "station" | "dir" | "pieces">, scenery: number): CoasterStats | null {
  const path = trackPath(coaster);
  const run = simulate(path);
  if (!run.ok) return null;
  const pts = path.points;
  const n = pts.length;
  let maxV = 0;
  let maxG = 1;
  let latG = 0;
  let maxHeight = 0;
  for (let i = 0; i < n; i += 1) {
    const v = run.speed[i];
    maxV = Math.max(maxV, v);
    maxHeight = Math.max(maxHeight, pts[i].y);
    const a = pts[(i - 3 + n) % n];
    const b = pts[(i + 3) % n];
    const ds = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (ds < 1e-3) continue;
    // Curvature vector × v² = acceleration; felt force = acceleration + gravity reaction.
    const kx = (b.t[0] - a.t[0]) / ds;
    const ky = (b.t[1] - a.t[1]) / ds;
    const kz = (b.t[2] - a.t[2]) / ds;
    // The park is a miniature (curve radius ≈ 2 m): forces are scaled as if the track were full size.
    const fx = kx * v * v * FORCE_SCALE;
    const fy = ky * v * v * FORCE_SCALE + G;
    const fz = kz * v * v * FORCE_SCALE;
    const p = pts[i];
    const vert = (fx * p.up[0] + fy * p.up[1] + fz * p.up[2]) / G;
    const sx = p.t[1] * p.up[2] - p.t[2] * p.up[1];
    const sy = p.t[2] * p.up[0] - p.t[0] * p.up[2];
    const sz = p.t[0] * p.up[1] - p.t[1] * p.up[0];
    const lat = Math.abs(fx * sx + fy * sy + fz * sz) / G;
    maxG = Math.max(maxG, Math.min(6, vert));
    latG = Math.max(latG, Math.min(4, lat));
  }
  // Drops: continuous descents of more than ~1.5 m (loops are counted on their own).
  let drops = 0;
  let maxDrop = 0;
  let top = pts[0].y;
  let low = top;
  const descent = () => {
    const depth = (top - low) * UNIT_M;
    if (depth > 1.5) {
      drops += 1;
      maxDrop = Math.max(maxDrop, depth);
    }
  };
  for (let i = 1; i <= n; i += 1) {
    const p = pts[i % n];
    if (p.piece >= 0 && coaster.pieces[p.piece] === "loop") continue;
    const y = p.y;
    if (y < low) low = y;
    else if (y > low + 0.05) {
      descent();
      top = y;
      low = y;
    }
    if (y > top) top = low = y;
  }
  descent();
  const loops = coaster.pieces.filter((piece) => piece === "loop").length;
  const turns = coaster.pieces.filter((piece) => piece === "left" || piece === "right" || piece === "bleft" || piece === "bright").length;
  const maxKmh = maxV * UNIT_M * 3.6;
  const lengthM = path.length * UNIT_M;
  const intensity = 0.4 + maxKmh / 22 + Math.max(0, maxG - 1) * 0.9 + latG * 1.5 + loops * 0.45;
  let excitement = 0.6 + maxKmh / 25 + drops * 0.35 + loops * 0.9 + Math.min(16, turns) * 0.07 + maxDrop * 0.05 + Math.min(1.5, scenery * 0.1) + Math.min(1, lengthM / 300);
  // Way too intense rides are less fun for most visitors.
  excitement -= Math.max(0, intensity - 8.5) * 0.8;
  const nausea = 0.2 + loops * 0.75 + latG * 1.0 + Math.max(0, maxG - 2.5) * 0.5 + turns * 0.03 + intensity * 0.15;
  return {
    excitement: clamp10(excitement),
    intensity: clamp10(intensity),
    nausea: clamp10(nausea),
    maxKmh: Math.round(maxKmh),
    lapSec: run.lapSec,
    length: Math.round(lengthM),
    maxHeight: Math.round(maxHeight * UNIT_M * 10) / 10,
    maxDrop: Math.round(maxDrop * 10) / 10,
    drops,
    loops,
    turns,
    maxG: round2(maxG),
    latG: round2(latG),
  };
}

/** Scenery around a track: habitats, trees and flower beds within 3 tiles. */
export function sceneryNear(grid: Uint8Array, coaster: Coaster): number {
  const near = new Set<number>();
  for (const { tile } of coasterLayout(coaster).tiles) {
    const { x, y } = parkXY(tile);
    for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) if (inPark(x + dx, y + dy)) near.add(parkIndex(x + dx, y + dy));
  }
  let score = 0;
  let habitat = 0;
  for (const tile of near) {
    const code = grid[tile];
    if (code === TILE.tree || code === TILE.flowers) score += 1;
    else if (code === TILE.habitat) habitat += 1;
  }
  // A habitat next to the track counts like a few trees (25 tiles each, so scale down).
  return score + Math.round(habitat / 6);
}

// ---------------------------------------------------------------- sanitize

export const RIDE_STATES: RideState[] = ["closed", "test", "open"];

export function cleanPrice(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(PRICE_MAX, Math.round(value))) : fallback;
}

/**
 * Coasters from a save or the wire: known pieces only, cut at the first piece that no longer
 * fits, no overlaps with habitats, objects or each other. Ratings survive only on closed tracks.
 */
export function cleanCoasters(raw: unknown, park: ParkState | undefined, habitats: ParkHabitatRef[]): Coaster[] {
  if (!Array.isArray(raw) || !park) return [];
  const out: Coaster[] = [];
  const num = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Partial<Coaster>;
    const station = num(r.station, -1) | 0;
    const dir = num(r.dir) & 3;
    const grid = blockGrid(park, habitats, out);
    if (stationProblem(grid, station, dir)) continue;
    const kind: CoasterKind | undefined = r.kind === "rafting" ? "rafting" : undefined;
    const pieces = Array.isArray(r.pieces) ? r.pieces.filter((piece): piece is PieceKind => PIECE_KINDS.includes(piece as PieceKind) && !(kind === "rafting" && piece === "loop")).slice(0, MAX_PIECES) : [];
    const layout = coasterLayout({ station, dir, pieces }, grid);
    const kept = pieces.slice(0, layout.valid);
    const closed = coasterLayout({ station, dir, pieces: kept }).closed;
    const coaster: Coaster = {
      id: num(r.id) >>> 0,
      ...(kind ? { kind } : {}),
      name: cleanCoasterName(r.name) ?? `${kind === "rafting" ? "Wasserrafting" : "Achterbahn"} ${out.length + 1}`,
      station,
      dir,
      pieces: kept,
      state: closed && RIDE_STATES.includes(r.state as RideState) ? (r.state as RideState) : "closed",
      price: cleanPrice(r.price, DEFAULT_RIDE_PRICE),
      riders: Math.max(0, num(r.riders)),
      revenue: Math.max(0, num(r.revenue)),
    };
    if (Array.isArray(r.queue) && r.queue.length > 0) {
      const tiles = r.queue.filter((t): t is number => Number.isInteger(t));
      if (queueProblem(park, habitats, out, { ...coaster, queue: [] }, tiles) === null) coaster.queue = tiles;
    }
    const s = r.stats;
    if (closed && kept.length === pieces.length && s && typeof s === "object") {
      const keys: (keyof CoasterStats)[] = ["excitement", "intensity", "nausea", "maxKmh", "lapSec", "length", "maxHeight", "maxDrop", "drops", "loops", "turns", "maxG", "latG"];
      const stats = {} as CoasterStats;
      for (const key of keys) stats[key] = Math.max(0, Math.min(key === "excitement" || key === "intensity" || key === "nausea" ? 10 : 10_000, num(s[key])));
      coaster.stats = stats;
    }
    if (r.paint && typeof r.paint === "object") {
      const given = r.paint as Partial<CoasterPaint>;
      const paint: CoasterPaint = { rail: paintIndex(given.rail, -1), support: paintIndex(given.support, -1), train: paintIndex(given.train, -1) };
      const full = coasterPaint({ id: coaster.id, paint: { rail: paint.rail, support: paint.support, train: paint.train } });
      if (paint.rail >= 0 || paint.support >= 0 || paint.train >= 0) coaster.paint = full;
    }
    if (typeof r.cars === "number" && Number.isInteger(r.cars) && r.cars >= CARS_MIN && r.cars <= CARS_MAX) coaster.cars = r.cars;
    Object.assign(coaster, cleanRideCare(r, Math.max(0, kept.length - 1)));
    if (coaster.photo && kept.length === 0) delete coaster.photo;
    if (!coaster.stats && coaster.state === "open") coaster.state = "closed";
    if (out.some((other) => other.id === coaster.id)) coaster.id = Math.max(0, ...out.map((other) => other.id)) + 1;
    out.push(coaster);
  }
  return out;
}
