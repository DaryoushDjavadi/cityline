/**
 * Pier at a wave beach (Santa Monica style): dragged to any length along the surf coast,
 * stored in progress.street as `pier_seg` + `pier_end` without a new save field.
 * Cached per city revision so neither rendering nor walking nor surfing recomputes per frame.
 */
import { isRoad, isWater } from "./city.ts";
import { cellIndex, inBounds, worldToCell } from "./grid.ts";
import { isPierStreet, pieceTurn, SKATE_SHAPES, type SkatePiece } from "./skatePieces.ts";
import { streetPieces, streetProblem } from "./streetPieces.ts";
import { findSurfSpots, type SurfBreakSpot } from "./surf.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import type { CityState } from "./types.ts";

/** Dimensions of the pier in world metres. */
export const PIER_SEG_LEN = 12;
export const PIER_SEG_WIDTH = 6.4;
export const PIER_END_SIZE = 14;
/** Height of the wooden deck above y = 0 (high enough for breaking waves underneath). */
export const PIER_DECK_Y = 5.0;
/**
 * Deck height chosen while building, stored in the existing paint field `c` of each pier piece
 * (cleanStreetPieces keeps integers 0..7, so no save-format change). 0 = Mittel (existing piers).
 */
export const PIER_HEIGHTS: readonly { c: number; id: string; name: string; y: number }[] = [
  { c: 1, id: "low", name: "Niedrig", y: 3.6 },
  { c: 0, id: "mid", name: "Mittel", y: PIER_DECK_Y },
  { c: 2, id: "high", name: "Hoch", y: 7.6 },
];
/** Deck surface height of one pier piece. */
export function pierPieceDeckY(piece: { c: number }): number {
  if (piece.c === 1) return 3.6;
  if (piece.c === 2) return 7.6;
  return PIER_DECK_Y;
}
/** Underside of the deck structure (beams), the ceiling waves must stay below. */
export const PIER_UNDERSIDE = 0.9;
/** Pylon collision radius (metres). */
export const PIER_PYLON_RADIUS = 0.48;
/** Lateral offset of each pylon pair on a deck segment. */
export const PIER_PYLON_SIDE = 2.7;
/** Minimum and maximum number of deck segments before the end plaza. */
export const PIER_MIN_SEGS = 2;
export const PIER_MAX_SEGS = 18;
/** Santa Monica Ferris wheel geometry on `pier_end` (local offsets & world dimensions). */
export const PIER_WHEEL_RADIUS = 6.4;
export const PIER_WHEEL_HUB_OVER_DECK = 9.2;
/** Local offset of the Ferris wheel centre on `pier_end` (toward the seaward end). */
export const PIER_WHEEL_LOCAL_V = 2.4;

export interface PierPylon {
  x: number;
  z: number;
  r: number;
}

export interface PierWheel {
  /** World centre of the Ferris wheel base. */
  x: number;
  z: number;
  /** World yaw of the pier (wheel plane is aligned along/across the pier). */
  yaw: number;
  /** Deck height under the wheel. */
  deckY: number;
  /** Hub Y in world coordinates. */
  hubY: number;
  radius: number;
  /** Safe disembark point on the pier deck beside the wheel. */
  exitX: number;
  exitZ: number;
}

export interface PierGroup {
  pieces: SkatePiece[];
  segs: SkatePiece[];
  end: SkatePiece | null;
  /** First segment (closest to shore) for ramp rendering & deck entry. */
  shoreSeg: SkatePiece | null;
  dir: number;
}

export interface PierPlan {
  pieces: SkatePiece[];
  dir: number;
  segs: number;
  lengthMetres: number;
  cost: number;
  ok: boolean;
  reason: string | null;
}

/** Find the wave beach covering (x, z), or null if outside all surf coasts. */
export function waveBeachAt(city: CityState, x: number, z: number): SurfBreakSpot | null {
  const spots = findSurfSpots(city);
  let best: SurfBreakSpot | null = null;
  let bestDist = Infinity;
  for (const spot of spots) {
    const dx = x - spot.originX;
    const dz = z - spot.originZ;
    const along = dx * spot.alongDirX + dz * spot.alongDirZ;
    const depth = dx * spot.shoreDirX + dz * spot.shoreDirZ;
    // Covers from behind the beach shoreline out past the outer reef
    if (Math.abs(along) <= spot.zoneLength * 0.72 && depth >= -spot.zoneDepth * 0.65 && depth <= spot.zoneDepth * 1.55 + 45) {
      const dist = Math.hypot(along, Math.max(0, Math.abs(depth) - spot.zoneDepth * 0.4));
      if (dist < bestDist) {
        bestDist = dist;
        best = spot;
      }
    }
  }
  return best;
}

/** True when (x, z) lies on or right next to a surf-wave beach. */
export const nearWaveBeach = (city: CityState, x: number, z: number): boolean => waveBeachAt(city, x, z) !== null;

/** Nearest 45° piece direction (0..7, where 0 = +z, 2 = +x) for a vector (dx, dz). */
export function dirForVector(dx: number, dz: number): number {
  const angle = Math.atan2(dx, dz);
  return ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
}

/** Unit vector for a SkatePiece direction r (0..7). */
export function dirVector(r: number): { sin: number; cos: number } {
  const a = ((((r % 8) + 8) % 8) * Math.PI) / 4;
  return { sin: Math.sin(a), cos: Math.cos(a) };
}

/** Plan a dragged pier from (startX, startZ) toward (endX, endZ). */
export function planPier(
  city: CityState,
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  forcedDir?: number,
  heightC = 0,
): PierPlan {
  const spot = waveBeachAt(city, startX, startZ) ?? waveBeachAt(city, endX, endZ);
  const dx = endX - startX;
  const dz = endZ - startZ;
  const dragLen = Math.hypot(dx, dz);
  // Default seaward direction is opposite shoreDir (out into the waves)
  const dir = forcedDir !== undefined
    ? ((forcedDir % 8) + 8) % 8
    : dragLen >= 4
      ? dirForVector(dx, dz)
      : spot
        ? dirForVector(-spot.shoreDirX, -spot.shoreDirZ)
        : 0;
  const { sin, cos } = dirVector(dir);
  const projected = dragLen >= 4 ? Math.max(0, dx * sin + dz * cos) : PIER_SEG_LEN * 4;
  const segs = Math.max(PIER_MIN_SEGS, Math.min(PIER_MAX_SEGS, Math.round(projected / PIER_SEG_LEN)));
  const pieces: SkatePiece[] = [];
  for (let i = 0; i < segs; i += 1) {
    const dist = PIER_SEG_LEN * (i + 0.5);
    pieces.push({
      k: "pier_seg",
      x: Math.round((startX + sin * dist) * 100) / 100,
      z: Math.round((startZ + cos * dist) * 100) / 100,
      r: dir,
      c: heightC,
    });
  }
  const endDist = PIER_SEG_LEN * segs + PIER_END_SIZE / 2;
  const endPiece: SkatePiece = {
    k: "pier_end",
    x: Math.round((startX + sin * endDist) * 100) / 100,
    z: Math.round((startZ + cos * endDist) * 100) / 100,
    r: dir,
    c: heightC,
  };
  pieces.push(endPiece);

  const lengthMetres = segs * PIER_SEG_LEN + PIER_END_SIZE;
  const cost = segs * SKATE_SHAPES.pier_seg.cost + SKATE_SHAPES.pier_end.cost;

  if (!spot) {
    return { pieces, dir, segs, lengthMetres, cost, ok: false, reason: "Nur am Wellenstrand baubar." };
  }

  let hasWater = false;
  let hasShoreOrNear = false;
  for (const p of pieces) {
    const problem = streetProblem(city, p);
    if (problem) return { pieces, dir, segs, lengthMetres, cost, ok: false, reason: problem };
    const c = worldToCell(city, p.x, p.z);
    if (c && inBounds(city, c.x, c.y)) {
      const idx = cellIndex(city, c.x, c.y);
      if (isWater(city, idx) && !isRoad(city, idx)) hasWater = true;
      else hasShoreOrNear = true;
    }
  }
  // Also allow starting right at the water's edge if the start point is on land or within 12 m of land
  if (!hasShoreOrNear) {
    const c0 = worldToCell(city, startX, startZ);
    if (c0 && inBounds(city, c0.x, c0.y) && !isWater(city, cellIndex(city, c0.x, c0.y))) hasShoreOrNear = true;
    else {
      for (const d of [-6, -12]) {
        const cb = worldToCell(city, startX + sin * d, startZ + cos * d);
        if (cb && inBounds(city, cb.x, cb.y) && !isWater(city, cellIndex(city, cb.x, cb.y))) {
          hasShoreOrNear = true;
          break;
        }
      }
    }
  }
  if (!hasWater) {
    return { pieces, dir, segs, lengthMetres, cost, ok: false, reason: "Zieh den Pier hinaus aufs Wasser." };
  }
  if (!hasShoreOrNear) {
    return { pieces, dir, segs, lengthMetres, cost, ok: false, reason: "Starte am Ufer des Wellenstrands." };
  }
  return { pieces, dir, segs, lengthMetres, cost, ok: true, reason: null };
}

interface PierCache {
  revision: number;
  saved: unknown;
  terrain: number;
  pieces: SkatePiece[];
  segs: SkatePiece[];
  ends: SkatePiece[];
  pylons: PierPylon[];
  wheels: PierWheel[];
  groups: PierGroup[];
  shoreSet: Set<SkatePiece>;
}

const cache = new WeakMap<CityState, PierCache>();
const EMPTY: PierCache = {
  revision: -1,
  saved: null,
  terrain: -1,
  pieces: [],
  segs: [],
  ends: [],
  pylons: [],
  wheels: [],
  groups: [],
  shoreSet: new Set(),
};

function pierCache(city: CityState): PierCache {
  const saved = city.progress?.street;
  if (!saved || saved.length === 0) return EMPTY;
  const terrain = city.terrainDeltas?.rev ?? 0;
  const existing = cache.get(city);
  if (existing && existing.revision === city.revision && existing.saved === saved && existing.terrain === terrain) {
    return existing;
  }

  const pieces = streetPieces(city).filter((p) => isPierStreet(p.k));
  if (pieces.length === 0) {
    const empty: PierCache = { ...EMPTY, revision: city.revision, saved, terrain, shoreSet: new Set() };
    cache.set(city, empty);
    return empty;
  }

  const segs: SkatePiece[] = [];
  const ends: SkatePiece[] = [];
  const pylons: PierPylon[] = [];
  const wheels: PierWheel[] = [];

  for (const p of pieces) {
    const { sin, cos } = pieceTurn(p);
    if (p.k === "pier_seg") {
      segs.push(p);
      // One pylon pair at v = 0 -> full 12 m clear gap between consecutive pairs for shooting the pier!
      for (const u of [-PIER_PYLON_SIDE, PIER_PYLON_SIDE]) {
        pylons.push({
          x: p.x + u * cos,
          z: p.z - u * sin,
          r: PIER_PYLON_RADIUS,
        });
      }
    } else if (p.k === "pier_end") {
      ends.push(p);
      // 4 sturdy corner pylons under the Santa Monica end plaza
      for (const u of [-5.8, 5.8]) {
        for (const v of [-5.8, 5.8]) {
          pylons.push({
            x: p.x + u * cos + v * sin,
            z: p.z - u * sin + v * cos,
            r: PIER_PYLON_RADIUS * 1.15,
          });
        }
      }
      const wx = p.x + PIER_WHEEL_LOCAL_V * sin;
      const wz = p.z + PIER_WHEEL_LOCAL_V * cos;
      // Exit right in front of the Ferris wheel on the plaza deck
      const exitV = PIER_WHEEL_LOCAL_V - 5.2;
      wheels.push({
        x: wx,
        z: wz,
        yaw: (p.r * Math.PI) / 4,
        deckY: pierPieceDeckY(p),
        hubY: pierPieceDeckY(p) + PIER_WHEEL_HUB_OVER_DECK,
        radius: PIER_WHEEL_RADIUS,
        exitX: p.x + exitV * sin,
        exitZ: p.z + exitV * cos,
      });
    }
  }

  // Group connected pier pieces (for bulldozing a whole pier and identifying shore ramp segment)
  const visited = new Set<number>();
  const groups: PierGroup[] = [];
  const shoreSet = new Set<SkatePiece>();

  for (let i = 0; i < pieces.length; i += 1) {
    if (visited.has(i)) continue;
    const queue = [i];
    visited.add(i);
    const list: SkatePiece[] = [];
    while (queue.length > 0) {
      const idx = queue.pop()!;
      const cur = pieces[idx]!;
      list.push(cur);
      for (let j = 0; j < pieces.length; j += 1) {
        if (visited.has(j)) continue;
        const other = pieces[j]!;
        if (Math.hypot(other.x - cur.x, other.z - cur.z) <= PIER_SEG_LEN + PIER_END_SIZE * 0.65) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    const gSegs = list.filter((p) => p.k === "pier_seg");
    const gEnd = list.find((p) => p.k === "pier_end") ?? null;
    const dir = (gEnd ?? gSegs[0] ?? list[0])!.r;
    const { sin, cos } = dirVector(dir);
    // Shore segment = segment with smallest projection along pier direction
    let shoreSeg: SkatePiece | null = null;
    let minProj = Infinity;
    for (const s of gSegs) {
      const proj = s.x * sin + s.z * cos;
      if (proj < minProj) {
        minProj = proj;
        shoreSeg = s;
      }
    }
    if (shoreSeg) shoreSet.add(shoreSeg);
    groups.push({ pieces: list, segs: gSegs, end: gEnd, shoreSeg, dir });
  }

  const next: PierCache = { revision: city.revision, saved, terrain, pieces, segs, ends, pylons, wheels, groups, shoreSet };
  cache.set(city, next);
  return next;
}

export const pierPieces = (city: CityState): readonly SkatePiece[] => pierCache(city).pieces;
export const pierPylons = (city: CityState): readonly PierPylon[] => pierCache(city).pylons;
export const pierWheels = (city: CityState): readonly PierWheel[] => pierCache(city).wheels;
export const pierGroups = (city: CityState): readonly PierGroup[] => pierCache(city).groups;
export const pierCount = (city: CityState): number => pierCache(city).ends.length;

/** Recurring city income from pier food stands and Ferris wheel(s). */
export function pierIncome(city: CityState): number {
  const c = pierCache(city);
  if (c.ends.length === 0) return 0;
  return c.ends.length * 160 + c.segs.length * 12;
}

/** Number of tourists attracted by piers (feeds UI & crowd size). */
export function pierTourists(city: CityState): number {
  const c = pierCache(city);
  if (c.ends.length === 0) return 0;
  return c.ends.length * 18 + c.segs.length * 3;
}

/** Height of the pier deck at world (x, z), or null when not on any pier. */
export function pierDeckY(city: CityState, x: number, z: number): number | null {
  const c = pierCache(city);
  if (c.pieces.length === 0) return null;
  for (const p of c.pieces) {
    const s = SKATE_SHAPES[p.k];
    const dx = x - p.x;
    const dz = z - p.z;
    const reach = (s.w + s.d) * 0.55;
    if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
    const { sin, cos } = pieceTurn(p);
    const u = dx * cos - dz * sin;
    const v = dx * sin + dz * cos;
    if (Math.abs(u) <= s.w / 2 + 0.15 && Math.abs(v) <= s.d / 2 + 0.15) {
      // Smooth entry ramp on the shore-side 4.5 m of the first segment
      if (p.k === "pier_seg" && c.shoreSet.has(p) && v < -s.d / 2 + 7.5) {
        const t = Math.max(0, Math.min(1, (v + s.d / 2) / 7.5));
        const shoreY = Math.max(0.25, sampleLiveTerrainHeight(city, p.x - sin * (s.d / 2), p.z - cos * (s.d / 2)));
        return shoreY + (pierPieceDeckY(p) - shoreY) * t;
      }
      return pierPieceDeckY(p);
    }
  }
  return null;
}

/** Find the pier group covering world (x, z), or null. */
export function pierAt(city: CityState, x: number, z: number): PierGroup | null {
  const c = pierCache(city);
  for (const g of c.groups) {
    for (const p of g.pieces) {
      const s = SKATE_SHAPES[p.k];
      const { sin, cos } = pieceTurn(p);
      const dx = x - p.x;
      const dz = z - p.z;
      const u = dx * cos - dz * sin;
      const v = dx * sin + dz * cos;
      if (Math.abs(u) <= s.w / 2 + 0.8 && Math.abs(v) <= s.d / 2 + 0.8) return g;
    }
  }
  return null;
}

/** True when a surfer's step from (px, pz) to (x, z) cleanly crossed a pier deck segment between pylons ("shooting the pier"). */
export function pierSurfPass(city: CityState, px: number, pz: number, x: number, z: number): boolean {
  const c = pierCache(city);
  if (c.segs.length === 0) return false;
  for (const p of c.segs) {
    const dx = x - p.x;
    const dz = z - p.z;
    if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
    const { sin, cos } = pieceTurn(p);
    const u0 = (px - p.x) * cos - (pz - p.z) * sin;
    const u1 = dx * cos - dz * sin;
    if ((u0 < 0 && u1 >= 0) || (u0 > 0 && u1 <= 0)) {
      const v1 = dx * sin + dz * cos;
      if (Math.abs(v1) <= PIER_SEG_LEN * 0.55) return true;
    }
  }
  return false;
}

/**
 * Highest water surface allowed at (x, z) so waves never cut through a pier deck.
 * Null when no pier covers this spot. Includes a small margin beside the deck for the curling lip.
 */
export function pierWaveCeiling(city: CityState, x: number, z: number): number | null {
  const c = pierCache(city);
  if (c.pieces.length === 0) return null;
  let ceiling: number | null = null;
  for (const p of c.pieces) {
    const s = SKATE_SHAPES[p.k];
    const dx = x - p.x;
    const dz = z - p.z;
    const reach = (s.w + s.d) * 0.55 + 8.5;
    if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
    const { sin, cos } = pieceTurn(p);
    const u = dx * cos - dz * sin;
    const v = dx * sin + dz * cos;
    const halfW = s.w / 2 + 0.9;
    const halfD = s.d / 2 + 0.9;
    const feather = 6.5;
    const overU = Math.max(0, Math.abs(u) - halfW);
    const overV = Math.max(0, Math.abs(v) - halfD);
    if (overU >= feather || overV >= feather) continue;
    let deck = pierPieceDeckY(p);
    if (p.k === "pier_seg" && c.shoreSet.has(p) && v < -s.d / 2 + 7.5) {
      const t = Math.max(0, Math.min(1, (v + s.d / 2) / 7.5));
      const shoreY = Math.max(0.25, sampleLiveTerrainHeight(city, p.x - sin * (s.d / 2), p.z - cos * (s.d / 2)));
      deck = shoreY + (deck - shoreY) * t;
    }
    // Smoothly feather the ceiling outward beside the deck so waves duck under naturally instead of a sharp vertical chop
    const edgeT = Math.min(1, Math.hypot(overU, overV) / feather);
    const smooth = edgeT * edgeT * (3 - 2 * edgeT);
    const under = deck - PIER_UNDERSIDE + smooth * 4.2;
    ceiling = ceiling === null ? under : Math.min(ceiling, under);
  }
  return ceiling;
}
