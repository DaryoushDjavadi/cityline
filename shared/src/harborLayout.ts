import { CELL_SIZE, cellCoords, cellIndex, cellToWorld, worldToCell } from "./grid.ts";
import { isWater } from "./city.ts";
import { waterDir } from "./terrain.ts";
import type { CityState } from "./types.ts";

/**
 * Kenney harbor model, measured along its local +z (sea) axis after bakeHarbor()
 * pinned the land edge: land edge ≈ −1.2, pier tip ≈ +14.3, outer side-dock edge ≈ ±5.1.
 */
export const HARBOR_MODEL_LAND_EDGE = -1.2;
export const HARBOR_MODEL_PIER_TIP = 14.3;
export const HARBOR_PIER_HALF_WIDTH = 5.1;

/**
 * Shift of the harbor model along waterDir from its land cell centre.
 * Negative = inland: the quay / boat houses sit on the harbor's own land cell so a road
 * on the inland neighbour visually reaches the harbor, while the pier still runs out
 * over the water (tip ≈ +11.5 from the cell centre, shoreline at +CELL_SIZE/2 = +5).
 */
export const HARBOR_SEA_PUSH = -2.8;

/** World distance from the harbor cell centre to the pier tip along waterDir. */
export const HARBOR_PIER_TIP_ALONG = HARBOR_MODEL_PIER_TIP + HARBOR_SEA_PUSH;

export type BoatKind = "cargo" | "fish" | "ferry";

/** Kenney Watercraft hull sizes (length along the bow axis, beam across). */
export const BOAT_HULL: Record<BoatKind, { length: number; beam: number }> = {
  cargo: { length: 9.8, beam: 3.64 },
  fish: { length: 3.4, beam: 1.57 },
  ferry: { length: 8.4, beam: 2.63 },
};

/** Gap between the pier edge and the boat hull when moored. */
const BERTH_GAP = 0.6;
/** Gap between the stern and the shoreline for boats moored along the pier. */
const SHORE_GAP = 0.3;

/**
 * Berth beside the pier, in the harbor's local frame:
 * `along` = distance seaward from the harbor cell centre, `side` = lateral offset (+ = right of waterDir).
 * The boat lies parallel to the pier (bow to sea), its inner hull BERTH_GAP from the pier edge,
 * and its stern at least SHORE_GAP off the shoreline (cell edge at +CELL_SIZE/2).
 */
export function harborBerth(kind: BoatKind, lane = 0): { along: number; side: number } {
  const hull = BOAT_HULL[kind];
  const side = berthSideOffset(kind);
  if (kind === "fish") {
    // Small boats moor at the side docks, alternating sides.
    const along = Math.max(CELL_SIZE / 2 + SHORE_GAP + hull.length / 2, HARBOR_SEA_PUSH + 9.2);
    return { along, side: lane % 2 === 0 ? side : -side };
  }
  const shore = CELL_SIZE / 2;
  const minAlong = shore + SHORE_GAP + hull.length / 2;
  // Outer third of the pier; never let the stern touch the shore.
  const along = Math.max(minAlong, HARBOR_PIER_TIP_ALONG - hull.length / 2 + 1.2);
  return { along, side };
}

/** Lateral distance from the pier centre line to a moored boat's centre. */
export function berthSideOffset(kind: BoatKind): number {
  return HARBOR_PIER_HALF_WIDTH + BERTH_GAP + BOAT_HULL[kind].beam / 2;
}

/** Local-frame point → world. */
export function harborLocalToWorld(
  city: CityState,
  cell: number,
  along: number,
  side: number,
): { x: number; z: number; wx: number; wz: number } {
  const { x, y } = cellCoords(city, cell);
  const origin = cellToWorld(city, x, y);
  const dir = waterDir(city, x, y);
  return {
    x: origin.x + dir.dx * along + dir.dy * side,
    z: origin.z + dir.dy * along - dir.dx * side,
    wx: dir.dx,
    wz: dir.dy,
  };
}

/**
 * Pick the pier side with open water for this boat: preferred side first, then the other,
 * each tried at the berth and up to ~4 units further out along the pier. Returns local
 * { along, side } — falls back to the preferred berth if nothing is clear (caller hides it).
 */
export function harborBerthFor(
  city: CityState,
  cell: number,
  kind: BoatKind,
  lane = 0,
): { along: number; side: number } {
  const base = harborBerth(kind, lane);
  const offset = berthSideOffset(kind);
  // Permanent freighter (lane 0) and the ferry on the right; visiting freighters on the left.
  let prefer = Math.sign(base.side) || 1;
  const along0 = base.along;
  if (kind === "cargo" && lane > 0) prefer = -prefer;
  for (const extra of [0, 1.5, 3, 4.5, 6]) {
    for (const sign of [prefer, -prefer]) {
      const along = along0 + extra;
      const side = sign * offset;
      const w = harborLocalToWorld(city, cell, along, side);
      if (boatHullOnWater(city, w.x, w.z, w.wx, w.wz, kind)) return { along, side };
    }
  }
  return { along: along0, side: prefer * offset };
}

/** World position of a berth for the harbor at `cell`. */
export function harborBerthWorld(city: CityState, cell: number, kind: BoatKind, lane = 0): { x: number; z: number; wx: number; wz: number } {
  const { x, y } = cellCoords(city, cell);
  const origin = cellToWorld(city, x, y);
  const dir = waterDir(city, x, y);
  const berth = harborBerth(kind, lane);
  return {
    x: origin.x + dir.dx * berth.along + dir.dy * berth.side,
    z: origin.z + dir.dy * berth.along - dir.dx * berth.side,
    wx: dir.dx,
    wz: dir.dy,
  };
}


/**
 * Oriented hull check: the boat rectangle (length along bow (bx,bz), beam across) must be
 * fully on water — no land, beach or off-map. Unlike a disk, a long boat moored parallel
 * to the pier may sit close to the shore sideways.
 */
export function boatHullOnWater(
  city: CityState,
  x: number,
  z: number,
  bx: number,
  bz: number,
  kind: BoatKind,
): boolean {
  const len = Math.hypot(bx, bz) || 1;
  const ux = bx / len;
  const uz = bz / len;
  const px = -uz;
  const pz = ux;
  const halfL = BOAT_HULL[kind].length / 2 + 0.2;
  const halfB = BOAT_HULL[kind].beam / 2 + 0.2;
  for (const a of [-1, -0.5, 0, 0.5, 1]) {
    for (const s of [-1, 0, 1]) {
      const qx = x + ux * halfL * a + px * halfB * s;
      const qz = z + uz * halfL * a + pz * halfB * s;
      const cell = worldToCell(city, qx, qz);
      if (!cell) return false;
      if (!isWater(city, cellIndex(city, cell.x, cell.y))) return false;
    }
  }
  return true;
}
