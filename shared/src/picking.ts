import { CELL_SIZE, cellCoords, cellIndex, cellToWorld, inBounds, worldToCell } from "./grid.ts";
import { isBigAirport, isBigTierpark, isWater } from "./city.ts";
import { PARK_SIZE, PARK_TILE, TILE, parkIndex, parkXY } from "./park.ts";
import { cellHeight } from "./terrain.ts";
import { TERRAIN_HEIGHT_MAX, sampleLiveTerrainHeight } from "./terraforming.ts";

const PARK_HALF = (PARK_SIZE * PARK_TILE) / 2;
import { liftMids } from "./liftBranch.ts";
import { ServiceKind, Zone, isDeco, type CityState } from "./types.ts";

/** No building is taller than this. */
const TALLEST = 34;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Aabb {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface CityPickHit {
  kind: "building" | "terrain";
  cell: { x: number; y: number };
  index: number;
  point: Vec3;
  /** Ray parameter t >= 0 (distance along normalized direction from origin). */
  t: number;
}

export interface ParkPickHit {
  kind: "object" | "ground";
  tile: number;
  x: number;
  z: number;
  t: number;
}

/** Standard ray-AABB slab intersection. Returns nearest t >= 0 or null. */
export function intersectRayAabb(origin: Vec3, dir: Vec3, box: Aabb): number | null {
  let tMin = 0;
  let tMax = Infinity;

  if (Math.abs(dir.x) < 1e-8) {
    if (origin.x < box.minX || origin.x > box.maxX) return null;
  } else {
    const inv = 1 / dir.x;
    let t1 = (box.minX - origin.x) * inv;
    let t2 = (box.maxX - origin.x) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (Math.abs(dir.y) < 1e-8) {
    if (origin.y < box.minY || origin.y > box.maxY) return null;
  } else {
    const inv = 1 / dir.y;
    let t1 = (box.minY - origin.y) * inv;
    let t2 = (box.maxY - origin.y) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (Math.abs(dir.z) < 1e-8) {
    if (origin.z < box.minZ || origin.z > box.maxZ) return null;
  } else {
    const inv = 1 / dir.z;
    let t1 = (box.minZ - origin.z) * inv;
    let t2 = (box.maxZ - origin.z) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  return tMax >= 0 ? tMin : null;
}

/** Approximate 3D visual height of the structure on a city cell (0 if empty/road/line/lamp). */
export function cityBuildingHeight(city: CityState, index: number): number {
  const service = city.services[index];
  if (service !== ServiceKind.None && service !== ServiceKind.Lamp) {
    switch (service) {
      case ServiceKind.Power: return 7.8;
      case ServiceKind.WindTurbine: return 19;
      case ServiceKind.SolarPark: return 2.6;
      case ServiceKind.WavePlant: return 4;
      case ServiceKind.HydroPlant: return 5;
      case ServiceKind.CoalPlant: return 12;
      case ServiceKind.Battery: return 3.6;
      case ServiceKind.Water: return 6.4;
      case ServiceKind.School: return 5.2;
      case ServiceKind.Clinic: return 5.8;
      case ServiceKind.Police: return 5.0;
      case ServiceKind.Fire: return 5.4;
      case ServiceKind.Park: return 2.6;
      case ServiceKind.University: return 7.0;
      case ServiceKind.Airport:
      case ServiceKind.AirportPart: return 6.2;
      case ServiceKind.Harbor: return 5.2;
      case ServiceKind.Wheel: return 16.0;
      case ServiceKind.CityHall: return 8.6;
      case ServiceKind.Tower: return 23.0;
      case ServiceKind.Skatepark:
      case ServiceKind.SkateparkPart: return 2.4;
      case ServiceKind.Tierpark:
      case ServiceKind.TierparkPart: return 7.2;
      case ServiceKind.Seaworld:
      case ServiceKind.SeaworldPart: return 8.4;
      case ServiceKind.Tourism: return 5.4;
      case ServiceKind.Parking: return 1.8;
      case ServiceKind.Logistics: return 5.6;
      case ServiceKind.Construction: return 5.4;
      case ServiceKind.Supermarket: return 4.4;
    case ServiceKind.SkiLift: return 6.2;
    case ServiceKind.SkiLodge: return 5.8;
    case ServiceKind.SkiRental: return 4.5;
    case ServiceKind.TackleShop: return 5.2;
    case ServiceKind.HuntingStand: return 7.4;
    case ServiceKind.Butcher: return 5.4;
    case ServiceKind.Dike: return 2.8;
    case ServiceKind.LightningRod: return 8.2;
    case ServiceKind.SnowCannon: return 3.4;
    case ServiceKind.FunparkKicker: return 2.8;
    case ServiceKind.FunparkRail: return 2.2;
    case ServiceKind.FunparkBox: return 2.4;
    case ServiceKind.FunparkPipe: return 4.2;
      case ServiceKind.GasStation: return 4.2;
      default: return isDeco(service) ? 2.4 : 4.6;
    }
  }
  const zone = city.zones[index];
  const level = city.levels[index];
  if (zone === Zone.None || level <= 0) return 0;
  if (zone === Zone.Residential) return level === 1 ? 4.0 : level === 2 ? 7.4 : 14.5;
  if (zone === Zone.Commercial) return level === 1 ? 4.2 : level === 2 ? 8.8 : 6.4;
  if (zone === Zone.Industrial) return level === 1 ? 4.2 : level === 2 ? 6.6 : 9.4;
  if (zone === Zone.Farm) return 4.8;
  if (zone === Zone.Mine) return 6.0;
  if (zone === Zone.Lumber) return 5.0;
  return 4.0;
}

/** World-space 3D AABB for the building on a city cell, or null if the cell has no 3D structure. */
export function cityBuildingBox(city: CityState, index: number): Aabb | null {
  const h = cityBuildingHeight(city, index);
  if (h <= 0) return null;
  const { x, y } = cellCoords(city, index);
  const world = cellToWorld(city, x, y);
  const baseY = cellHeight(city, x, y);
  const service = city.services[index];
  // Slightly inset 1x1 footprint so adjacent buildings don't overlap; multi-cell lots use full tile footprint.
  const half =
    service === ServiceKind.Tierpark || service === ServiceKind.TierparkPart ||
    service === ServiceKind.Airport || service === ServiceKind.AirportPart ||
    service === ServiceKind.Seaworld || service === ServiceKind.SeaworldPart ||
    service === ServiceKind.Skatepark || service === ServiceKind.SkateparkPart
      ? CELL_SIZE * 0.49
      : CELL_SIZE * 0.44;
  return {
    minX: world.x - half,
    minY: baseY,
    minZ: world.z - half,
    maxX: world.x + half,
    maxY: baseY + h,
    maxZ: world.z + half,
  };
}

/** Continuous terrain height at any world (wx, wz) via bilinear interpolation of neighbouring cell heights. */
export function terrainHeightAt(city: CityState, wx: number, wz: number): number {
  if (city.terrainDeltas && (city.terrainDeltas.s || Object.keys(city.terrainDeltas.h).length > 0)) {
    return sampleLiveTerrainHeight(city, wx, wz);
  }
  const fx = wx / CELL_SIZE + city.width / 2 - 0.5;
  const fy = wz / CELL_SIZE + city.height / 2 - 0.5;
  const x0 = Math.max(0, Math.min(city.width - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(city.height - 1, Math.floor(fy)));
  const x1 = Math.min(city.width - 1, x0 + 1);
  const y1 = Math.min(city.height - 1, y0 + 1);
  const tx = Math.max(0, Math.min(1, fx - x0));
  const ty = Math.max(0, Math.min(1, fy - y0));
  const h00 = isWater(city, cellIndex(city, x0, y0)) ? 0 : cellHeight(city, x0, y0);
  const h10 = isWater(city, cellIndex(city, x1, y0)) ? 0 : cellHeight(city, x1, y0);
  const h01 = isWater(city, cellIndex(city, x0, y1)) ? 0 : cellHeight(city, x0, y1);
  const h11 = isWater(city, cellIndex(city, x1, y1)) ? 0 : cellHeight(city, x1, y1);
  const top = h00 + (h10 - h00) * tx;
  const bot = h01 + (h11 - h01) * tx;
  return top + (bot - top) * ty;
}

/**
 * Height-accurate ray-terrain intersection using slab clipping + ray marching + binary refinement.
 * Handles hills, sculpted plateaus, and coasts accurately from any oblique camera angle.
 */
export function pickCityTerrainRay(
  city: CityState,
  origin: Vec3,
  dir: Vec3,
  /** Filled with the distance from which on the ray is low enough over the ground to touch a building. */
  low?: { from: number },
): { cell: { x: number; y: number }; index: number; point: Vec3; t: number } | null {
  const halfW = (city.width * CELL_SIZE) / 2;
  const halfH = (city.height * CELL_SIZE) / 2;
  const worldBox: Aabb = {
    minX: -halfW - CELL_SIZE,
    minY: -2,
    minZ: -halfH - CELL_SIZE,
    maxX: halfW + CELL_SIZE,
    // Above the highest summit: starting lower means starting inside the mountain
    maxY: TERRAIN_HEIGHT_MAX + 2,
    maxZ: halfH + CELL_SIZE,
  };
  const tEnter = intersectRayAabb(origin, dir, worldBox);
  if (tEnter === null) return null;

  // Compute exit t of the world bounding box
  let tEnd = 3000;
  if (dir.y < -1e-6) {
    const tFloor = (-2 - origin.y) / dir.y;
    if (tFloor > tEnter && tFloor < tEnd) tEnd = tFloor;
  }
  const maxMarch = tEnd;

  let tPrev = tEnter;
  let prevDiff = (origin.y + dir.y * tPrev) - terrainHeightAt(city, origin.x + dir.x * tPrev, origin.z + dir.z * tPrev);

  if (low) low.from = prevDiff < TALLEST ? tEnter : Infinity;
  if (prevDiff <= 0) {
    const px = origin.x + dir.x * tPrev;
    const pz = origin.z + dir.z * tPrev;
    const cell = worldToCell(city, px, pz);
    if (cell) {
      return {
        cell,
        index: cellIndex(city, cell.x, cell.y),
        point: { x: px, y: terrainHeightAt(city, px, pz), z: pz },
        t: tPrev,
      };
    }
  }

  for (;;) {
    // Long steps high above the ground, short ones close to it
    const tc = Math.min(maxMarch, tPrev + Math.max(1.2, Math.min(8, prevDiff * 0.2)));
    const rx = origin.x + dir.x * tc;
    const ry = origin.y + dir.y * tc;
    const rz = origin.z + dir.z * tc;
    const diff = ry - terrainHeightAt(city, rx, rz);
    if (low && low.from === Infinity && diff < TALLEST) low.from = tPrev;
    if (diff <= 0) {
      // Binary search refinement for sub-cm precision
      let lo = tPrev;
      let hi = tc;
      for (let iter = 0; iter < 7; iter += 1) {
        const mid = (lo + hi) * 0.5;
        const mx = origin.x + dir.x * mid;
        const my = origin.y + dir.y * mid;
        const mz = origin.z + dir.z * mid;
        if (my - terrainHeightAt(city, mx, mz) <= 0) hi = mid;
        else lo = mid;
      }
      const bestT = (lo + hi) * 0.5;
      const px = origin.x + dir.x * bestT;
      const py = origin.y + dir.y * bestT;
      const pz = origin.z + dir.z * bestT;
      const cell = worldToCell(city, px, pz);
      if (cell) {
        return { cell, index: cellIndex(city, cell.x, cell.y), point: { x: px, y: py, z: pz }, t: bestT };
      }
      return null;
    }
    tPrev = tc;
    prevDiff = diff;
    if (tc >= maxMarch || rx < worldBox.minX - 1 || rx > worldBox.maxX + 1 || rz < worldBox.minZ - 1 || rz > worldBox.maxZ + 1) break;
  }

  // Fallback to flat y = 0 intersection if ray missed above/edge
  if (Math.abs(dir.y) > 1e-6) {
    const t0 = -origin.y / dir.y;
    if (t0 >= 0) {
      const px = origin.x + dir.x * t0;
      const pz = origin.z + dir.z * t0;
      const cell = worldToCell(city, px, pz);
      if (cell) return { cell, index: cellIndex(city, cell.x, cell.y), point: { x: px, y: 0, z: pz }, t: t0 };
    }
  }
  return null;
}

/**
 * 0.198: Full 3D city picking.
 * - mode="inspect": tests 3D AABBs of all buildings along the ray + height-accurate terrain; closest hit to camera wins!
 * - mode="ground": height-accurate terrain only (ideal for placing roads, lines, buildings, and sculpting on hills).
 */
export function pickCityRay(
  city: CityState,
  origin: Vec3,
  dir: Vec3,
  mode: "inspect" | "ground" = "inspect",
): CityPickHit | null {
  const low = { from: 0 };
  const terrainHit = pickCityTerrainRay(city, origin, dir, low);
  if (mode === "ground") {
    return terrainHit ? { kind: "terrain", ...terrainHit } : null;
  }

  // Compute XZ cell bounds spanned by the ray from where a tower could reach it down to y = -2
  const minY = -2;
  let minCellX = 0;
  let maxCellX = city.width - 1;
  let minCellY = 0;
  let maxCellY = city.height - 1;

  if (Math.abs(dir.y) > 1e-4) {
    const tTop = Math.min(low.from, Math.max(0, (minY - origin.y) / dir.y));
    const tBot = Math.max(0, (minY - origin.y) / dir.y);
    const tLo = Math.min(tTop, tBot);
    const tHi = terrainHit ? Math.min(Math.max(tTop, tBot), terrainHit.t + CELL_SIZE * 2) : Math.max(tTop, tBot);
    const xA = origin.x + dir.x * tLo;
    const zA = origin.z + dir.z * tLo;
    const xB = origin.x + dir.x * tHi;
    const zB = origin.z + dir.z * tHi;
    const halfW = (city.width * CELL_SIZE) / 2;
    const halfH = (city.height * CELL_SIZE) / 2;
    minCellX = Math.max(0, Math.floor((Math.min(xA, xB) + halfW) / CELL_SIZE) - 2);
    maxCellX = Math.min(city.width - 1, Math.ceil((Math.max(xA, xB) + halfW) / CELL_SIZE) + 2);
    minCellY = Math.max(0, Math.floor((Math.min(zA, zB) + halfH) / CELL_SIZE) - 2);
    maxCellY = Math.min(city.height - 1, Math.ceil((Math.max(zA, zB) + halfH) / CELL_SIZE) + 2);
  }

  let bestT = terrainHit ? terrainHit.t + 0.05 : Infinity;
  let bestIndex = -1;
  let bestX = 0;
  let bestY = 0;

  for (let y = minCellY; y <= maxCellY; y += 1) {
    for (let x = minCellX; x <= maxCellX; x += 1) {
      const idx = cellIndex(city, x, y);
      const box = cityBuildingBox(city, idx);
      if (!box) continue;
      const t = intersectRayAabb(origin, dir, box);
      if (t !== null && t < bestT) {
        bestT = t;
        bestIndex = idx;
        bestX = x;
        bestY = y;
      }
    }
  }

  // The summit station is stored with its lift, not on its cell: hitting it means the lift
  const lifts = city.progress?.skiLifts;
  for (const key in lifts) {
    const valley = Number(key);
    if (city.services[valley] !== ServiceKind.SkiLift) continue;
    const top = cellCoords(city, lifts[valley]!.summitCell);
    const at = cellToWorld(city, top.x, top.y);
    const base = cellHeight(city, top.x, top.y);
    const half = CELL_SIZE * 0.44;
    const t = intersectRayAabb(origin, dir, { minX: at.x - half, minY: base, minZ: at.z - half, maxX: at.x + half, maxY: base + 6.2, maxZ: at.z + half });
    if (t === null || t >= bestT) continue;
    bestT = t;
    bestIndex = valley;
    ({ x: bestX, y: bestY } = cellCoords(city, valley));
  }
  // So are its intermediate stations
  for (const mid of liftMids(city)) {
    const base = sampleLiveTerrainHeight(city, mid.x, mid.z);
    const half = CELL_SIZE * 0.4;
    const t = intersectRayAabb(origin, dir, { minX: mid.x - half, minY: base, minZ: mid.z - half, maxX: mid.x + half, maxY: base + 6.2, maxZ: mid.z + half });
    if (t === null || t >= bestT) continue;
    bestT = t;
    bestIndex = mid.lift;
    ({ x: bestX, y: bestY } = cellCoords(city, mid.lift));
  }

  if (bestIndex >= 0) {
    return {
      kind: "building",
      cell: { x: bestX, y: bestY },
      index: bestIndex,
      point: {
        x: origin.x + dir.x * bestT,
        y: origin.y + dir.y * bestT,
        z: origin.z + dir.z * bestT,
      },
      t: bestT,
    };
  }

  return terrainHit ? { kind: "terrain", ...terrainHit } : null;
}

/** Approximate 3D height of a park tile object for orbit-camera picking. */
function parkObjectHeight(code: number): number {
  switch (code) {
    case TILE.grass:
    case TILE.path:
    case TILE.flowers:
      return 0;
    case TILE.bench:
    case TILE.bin:
      return 1.2;
    case TILE.board:
      return 2.6;
    case TILE.food:
    case TILE.drink:
    case TILE.souvenir:
    case TILE.toilet:
    case TILE.entrance:
      return 3.6;
    case TILE.tree:
      return 5.2;
    case TILE.habitat:
      return 2.8;
    case TILE.coaster:
      return 8.5;
    default:
      return 2.6;
  }
}

/**
 * 0.198: 3D AABB + ground picking for the Erlebnispark orbit camera.
 * - mode="inspect": tests 3D AABBs of stands, flat rides, habitats, coasters & decor; closest hit to camera wins!
 * - mode="ground": flat ground plane intersection (for placing paths/stands/rides).
 */
export function pickParkRay(
  grid: Uint8Array,
  origin: Vec3,
  dir: Vec3,
  mode: "inspect" | "ground" = "inspect",
): ParkPickHit | null {
  let groundHit: ParkPickHit | null = null;
  if (Math.abs(dir.y) > 1e-6) {
    const t0 = -origin.y / dir.y;
    if (t0 >= 0) {
      const hx = origin.x + dir.x * t0;
      const hz = origin.z + dir.z * t0;
      const tx = Math.floor((hx + PARK_HALF) / PARK_TILE);
      const ty = Math.floor((hz + PARK_HALF) / PARK_TILE);
      if (tx >= 0 && ty >= 0 && tx < PARK_SIZE && ty < PARK_SIZE) {
        groundHit = { kind: "ground", tile: parkIndex(tx, ty), x: hx, z: hz, t: t0 };
      }
    }
  }
  if (mode === "ground") return groundHit;

  let bestT = groundHit ? groundHit.t + 0.05 : Infinity;
  let bestTile = -1;
  let bestX = 0;
  let bestZ = 0;

  for (let tile = 0; tile < grid.length; tile += 1) {
    const h = parkObjectHeight(grid[tile]);
    if (h <= 0) continue;
    const { x: tx, y: ty } = parkXY(tile);
    const cx = -PARK_HALF + (tx + 0.5) * PARK_TILE;
    const cz = -PARK_HALF + (ty + 0.5) * PARK_TILE;
    const half = PARK_TILE * 0.45;
    const t = intersectRayAabb(origin, dir, {
      minX: cx - half,
      minY: 0,
      minZ: cz - half,
      maxX: cx + half,
      maxY: h,
      maxZ: cz + half,
    });
    if (t !== null && t < bestT) {
      bestT = t;
      bestTile = tile;
      bestX = origin.x + dir.x * t;
      bestZ = origin.z + dir.z * t;
    }
  }

  if (bestTile >= 0) {
    return { kind: "object", tile: bestTile, x: bestX, z: bestZ, t: bestT };
  }
  return groundHit;
}

/** Silence unused imports when tree-shaken in some builds. */
export const _pickingRefs = { isBigAirport, isBigTierpark, inBounds };
