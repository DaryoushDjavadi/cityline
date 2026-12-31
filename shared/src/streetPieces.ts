/**
 * Skate ramps, rails and curbs standing anywhere in the city, without a skate park.
 * Same pieces as in the park, only that x and z are metres of the world and each one follows the ground below it.
 */
import { isRoad, isWater } from "./city.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import { cellIndex, inBounds, worldToCell } from "./grid.ts";
import { isRail } from "./monorail.ts";
import { ServiceKind, type CityState } from "./types.ts";
import { edgeMaterial, isPierStreet, isWakeStreet, pieceTurn, SKATE_SHAPES, shapeHeight, type SkateLine, type SkatePiece } from "./skatePieces.ts";
import { customRailBoxHeight, customRailSkateLines, sampleCustomRail } from "./customRails.ts";
import { nearWaveBeach } from "./pier.ts";

/** Corners, middles of the sides and the centre of a piece in the world. */
export function pieceSpots(piece: SkatePiece): { x: number; z: number }[] {
  const { w, d } = SKATE_SHAPES[piece.k];
  const { sin, cos } = pieceTurn(piece);
  const out: { x: number; z: number }[] = [];
  for (const u of [-w / 2, 0, w / 2]) for (const v of d > 10 ? [-d / 2, -d / 4, 0, d / 4, d / 2] : [-d / 2, 0, d / 2]) out.push({ x: piece.x + u * cos + v * sin, z: piece.z - u * sin + v * cos });
  return out;
}

/** Why a piece cannot stand there, or null. */
export function streetProblem(city: CityState, piece: SkatePiece): string | null {
  if (isPierStreet(piece.k) && !nearWaveBeach(city, piece.x, piece.z)) return "Nur am Wellenstrand baubar.";
  for (const at of pieceSpots(piece)) {
    const c = worldToCell(city, at.x, at.z);
    if (!c || !inBounds(city, c.x, c.y)) return "Hier hört die Insel auf.";
    const i = cellIndex(city, c.x, c.y);
    if (isWater(city, i) && !isRoad(city, i) && SKATE_SHAPES[piece.k].dirt) return "Auf dem Wasser hält das nicht.";
    if (isRail(city, i)) return "Hier fährt die Bahn.";
    const service = city.services[i]!;
    if (service === ServiceKind.Skatepark || service === ServiceKind.SkateparkPart) return "Im Skatepark baust du mit „Umbauen“.";
    if (city.zones[i] !== 0 || (service !== ServiceKind.None && service !== ServiceKind.Parking && service !== ServiceKind.Lamp)) return "Hier steht schon etwas.";
  }
  return null;
}

interface StreetSet {
  revision: number;
  saved: unknown;
  terrain: number;
  pieces: SkatePiece[];
  cells: Map<number, SkatePiece[]>;
}
const known = new WeakMap<CityState, StreetSet>();
const NONE: StreetSet = { revision: -1, saved: null, terrain: -1, pieces: [], cells: new Map() };

/** Pieces with free ground below them. One that a new house swallowed comes back when the house goes. */
function streetSet(city: CityState): StreetSet {
  const saved = city.progress?.street;
  if (!saved || saved.length === 0) return NONE;
  let set = known.get(city);
  const terrain = city.terrainDeltas?.rev ?? 0;
  if (set && set.revision === city.revision && set.saved === saved && set.terrain === terrain) return set;
  const pieces = saved.filter((p) => streetProblem(city, p) === null);
  set = { revision: city.revision, saved, terrain, pieces, cells: new Map() };
  for (const piece of pieces) {
    for (const cell of new Set(pieceSpots(piece).map((at) => cellAt(city, at.x, at.z)))) {
      const list = set.cells.get(cell);
      if (list) list.push(piece);
      else set.cells.set(cell, [piece]);
    }
  }
  known.set(city, set);
  return set;
}

function cellAt(city: CityState, x: number, z: number): number {
  const c = worldToCell(city, x, z);
  return c && inBounds(city, c.x, c.y) ? cellIndex(city, c.x, c.y) : -1;
}

export const streetPieces = (city: CityState): readonly SkatePiece[] => streetSet(city).pieces;

/** Cells with a piece on them: nothing grows there. */
export const streetCells = (city: CityState): number[] => [...streetSet(city).cells.keys()];

const NOTHING: readonly SkatePiece[] = [];
export const streetPiecesOn = (city: CityState, x: number, z: number): readonly SkatePiece[] => {
  const set = streetSet(city);
  return set.pieces.length === 0 ? NOTHING : set.cells.get(cellAt(city, x, z)) ?? NOTHING;
};

/** How far a ramp lifts board, wheels and shoes over the ground, 0 beside it. */
export function streetTop(city: CityState, x: number, z: number): number {
  let top = 0;
  for (const piece of streetPiecesOn(city, x, z)) {
    if (isPierStreet(piece.k)) continue;
    const { sin, cos } = pieceTurn(piece);
    const dx = x - piece.x;
    const dz = z - piece.z;
    top = Math.max(top, shapeHeight(piece.k, dx * cos - dz * sin, dx * sin + dz * cos));
  }
  const rails = city.progress?.customRails;
  if (rails && rails.length > 0) top = Math.max(top, customRailBoxHeight(rails, x, z));
  return top;
}

/** Edges to grind on, laid on the ground below. */
export function streetLines(city: CityState, ground: (x: number, z: number) => number): SkateLine[] {
  const out: SkateLine[] = [];
  for (const piece of streetPieces(city)) {
    if (isPierStreet(piece.k)) continue;
    const { sin, cos } = pieceTurn(piece);
    const wet = !isWakeStreet(piece.k) && onWater(city, piece.x, piece.z);
    for (const [u1, y1, v1, u2, y2, v2] of SKATE_SHAPES[piece.k].edges) {
      const a = { x: piece.x + u1 * cos + v1 * sin, z: piece.z - u1 * sin + v1 * cos };
      const b = { x: piece.x + u2 * cos + v2 * sin, z: piece.z - u2 * sin + v2 * cos };
      const ga = wet ? 0.26 : ground(a.x, a.z);
      const gb = wet ? 0.26 : ground(b.x, b.z);
      out.push({ ax: a.x, ay: ga + y1, az: a.z, bx: b.x, by: gb + y2, bz: b.z, ...edgeMaterial(piece.k) });
    }
  }
  for (const rail of city.progress?.customRails ?? []) {
    out.push(...customRailSkateLines(rail, ground));
  }
  return out;
}

/** Height a free wakeboard obstacle on land adds over the ground, 0 beside it. Pieces on the water do not count. */
export function wakeStreetTop(city: CityState, x: number, z: number): number {
  let top = 0;
  for (const piece of streetPiecesOn(city, x, z)) {
    if (!isWakeStreet(piece.k) || onWater(city, piece.x, piece.z)) continue;
    const { sin, cos } = pieceTurn(piece);
    const dx = x - piece.x;
    const dz = z - piece.z;
    top = Math.max(top, shapeHeight(piece.k, dx * cos - dz * sin, dx * sin + dz * cos));
  }
  const rails = city.progress?.customRails;
  if (rails && rails.length > 0 && !onWater(city, x, z)) top = Math.max(top, customRailBoxHeight(rails, x, z));
  return top;
}

export function onWater(city: CityState, x: number, z: number): boolean {
  const c = worldToCell(city, x, z);
  if (!c || !inBounds(city, c.x, c.y)) return false;
  const i = cellIndex(city, c.x, c.y);
  return isWater(city, i) && !isRoad(city, i);
}

/** Grind lines of free wakeboard and street rail/box obstacles on land, for snowboard and ski. */
export function wakeStreetGrinds(city: CityState): { x: number; y: number; z: number; yaw: number; len: number; rise: number; id: number }[] {
  const out: { x: number; y: number; z: number; yaw: number; len: number; rise: number; id: number }[] = [];
  const streetGrindable = (k: SkatePiece["k"]): boolean =>
    (isWakeStreet(k) && k !== "wake_kicker" && k !== "wake_big") ||
    k === "rail" || k === "slant" || k === "rainbow" || k === "ledge" || k === "bench" || k === "funbox";
  streetPieces(city).forEach((piece, index) => {
    if (!streetGrindable(piece.k) || onWater(city, piece.x, piece.z)) return;
    const { sin, cos } = pieceTurn(piece);
    const edges = SKATE_SHAPES[piece.k].edges;
    edges.forEach((e, n) => {
      const [u1, y1, v1, u2, y2, v2] = e;
      const a = { x: piece.x + u1 * cos + v1 * sin, z: piece.z - u1 * sin + v1 * cos };
      const b = { x: piece.x + u2 * cos + v2 * sin, z: piece.z - u2 * sin + v2 * cos };
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.2) return;
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      const ground = sampleLiveTerrainHeight(city, mx, mz);
      out.push({ x: mx, y: ground + (y1 + y2) / 2, z: mz, yaw: Math.atan2(b.x - a.x, b.z - a.z), len, rise: (y2 - y1) / len, id: -(index * 40 + n + 1) });
    });
  });
  (city.progress?.customRails ?? []).forEach((rail, rIndex) => {
    const pts = sampleCustomRail(rail);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      if (onWater(city, mx, mz)) continue;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.2) continue;
      const ground = sampleLiveTerrainHeight(city, mx, mz);
      out.push({ x: mx, y: ground + (a.h + b.h) / 2, z: mz, yaw: Math.atan2(b.x - a.x, b.z - a.z), len, rise: (b.h - a.h) / len, id: -(10000 + rIndex * 80 + i + 1) });
    }
  });
  return out;
}
