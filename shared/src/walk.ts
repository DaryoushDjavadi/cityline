/**
 * First-person walk mode (Zu Fuß): where a person can stand. Pure functions over the city and the
 * Erlebnispark grids, so the client collision and the tests use the same rules. Nothing here is saved.
 */
import { CELL_SIZE, cellIndex, cellToWorld, inBounds, worldToCell } from "./grid.ts";
import { isBridge, isLine, isPipe, isRoad, isWater } from "./city.ts";
import { isBeach, vegetationRoll, vertexHeight } from "./terrain.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import { PARK_SIZE, PARK_TILE, walkable } from "./park.ts";
import { onSlab, siteHeight, skateparkAnchorOf, skateSite } from "./skatepark.ts";
import { pierDeckY } from "./pier.ts";
import { summitRestaurantBlocked, summitRestaurantY } from "./summitRestaurant.ts";
import { ServiceKind, Zone, isDeco, type CityState } from "./types.ts";

/** Person size: eye height, body radius, walking speeds (world units per second). */
export const WALK_EYE = 1.7;
export const WALK_RADIUS = 0.42;
export const CITY_WALK_SPEED = 6;
export const PARK_WALK_SPEED = 3.6;

/** Cheap integer hash for jitter (the renderer scatters trees with it, so collision matches the picture). */
export function scatterHash(x: number, y: number): number {
  let value = Math.imul(x ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(y ^ 0x85ebca6b, 0x165667b1);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return (value ^ (value >>> 16)) >>> 0;
}

/** Tree standing on a city cell (same rule as the renderer), or null. World position. */
export function cityTreeAt(city: CityState, x: number, y: number): { x: number; z: number } | null {
  if (!inBounds(city, x, y)) return null;
  const index = cellIndex(city, x, y);
  if (isRoad(city, index) || isLine(city, index) || isPipe(city, index) || city.zones[index] !== Zone.None || city.services[index] !== ServiceKind.None || isWater(city, index) || isBeach(city, index)) return null;
  const forest = city.gen?.forest ?? 50;
  const seed = city.gen?.seed ?? 1;
  if (vegetationRoll(x, y, seed) >= forest * 0.72) return null;
  const world = cellToWorld(city, x, y);
  const jx = ((scatterHash(x + 3, y) % 7) - 3) * 0.7;
  const jz = ((scatterHash(x, y + 5) % 7) - 3) * 0.7;
  return { x: world.x + jx, z: world.z + jz };
}

const TREE_R = 0.8;
/** Skate park: nobody walks up onto ramps higher than this. */
const RAMP_CLIMB = 1.95;

/** Height of the skate park above a point, or null when there is none. */
function skateGround(city: CityState, index: number, wx: number, wz: number): number | null {
  const anchor = skateparkAnchorOf(city, index);
  if (anchor < 0) return null;
  const site = skateSite(city, anchor);
  return onSlab(site, wx, wz) ? siteHeight(site, wx, wz) : null;
}

/**
 * What the drawn buildings leave free: true = something stands here, false = free part of a lot,
 * null = nothing drawn known here, a whole lot counts as solid; undefined = this city is not on screen.
 * The server draws nothing and never sets it.
 */
let drawn: ((city: CityState, wx: number, wz: number) => boolean | null | undefined) | null = null;
export function useDrawnSolids(find: typeof drawn): void {
  drawn = find;
}

/** Is this single point inside something solid? */
export function cityPointBlocked(city: CityState, wx: number, wz: number): boolean {
  const cell = worldToCell(city, wx, wz);
  if (!cell) return true;
  const index = cellIndex(city, cell.x, cell.y);
  if (pierDeckY(city, wx, wz) !== null) return false;
  const restaurant = summitRestaurantBlocked(city, wx, wz);
  if (restaurant !== null) return restaurant;
  if (isWater(city, index) && !isBridge(city, index)) return true;
  const service = city.services[index];
  if (service === ServiceKind.Skatepark || service === ServiceKind.SkateparkPart) {
    const top = skateGround(city, index, wx, wz);
    return top !== null && top > skateSite(city, skateparkAnchorOf(city, index)).y + RAMP_CLIMB;
  }
  const seen = drawn?.(city, wx, wz);
  if (seen) return true;
  if (seen !== false && service !== ServiceKind.None && service !== ServiceKind.Lamp && service !== ServiceKind.Park && service !== ServiceKind.Parking && !isDeco(service)) return true;
  if (seen !== false && city.levels[index] > 0 && city.zones[index] !== Zone.None) return true;
  // The drawn trees are already in `seen`; the rule below only guesses them
  if (seen !== undefined) return false;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const tree = cityTreeAt(city, cell.x + dx, cell.y + dy);
      if (tree && Math.hypot(tree.x - wx, tree.z - wz) < TREE_R) return true;
    }
  }
  return false;
}

/** A person (circle) at a world point: blocked by buildings, trees, water (bridges are fine) and the map edge. */
export function cityBlocked(city: CityState, wx: number, wz: number, r = WALK_RADIUS): boolean {
  const d = r * 0.72;
  return cityPointBlocked(city, wx, wz) || cityPointBlocked(city, wx + r, wz) || cityPointBlocked(city, wx - r, wz) || cityPointBlocked(city, wx, wz + r) || cityPointBlocked(city, wx, wz - r)
    || cityPointBlocked(city, wx + d, wz + d) || cityPointBlocked(city, wx - d, wz - d) || cityPointBlocked(city, wx + d, wz - d) || cityPointBlocked(city, wx - d, wz + d);
}

/** Ground (terrain, bridge deck) height under a world point. */
/** 0.143 + 0.175: crest of a bridge cell matching roadTiles.ts (flat shore deck for 1-cell bridges, ramp next to land, high span over water). */
function walkBridgeDeck(city: CityState, index: number): number {
  const x = index % city.width;
  const y = Math.floor(index / city.width);
  let touchesLandRoad = false;
  let touchesBridge = false;
  let landSum = 0;
  let landCount = 0;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const nx = x + dx;
    const ny = y + dy;
    if (!inBounds(city, nx, ny)) continue;
    const next = cellIndex(city, nx, ny);
    if (!isRoad(city, next)) continue;
    if (isBridge(city, next)) touchesBridge = true;
    else {
      touchesLandRoad = true;
      landSum += vertexHeight(city, x + (dx > 0 ? 1 : 0), y + (dy > 0 ? 1 : 0));
      landCount += 1;
    }
  }
  if (touchesLandRoad && !touchesBridge) {
    const avgLand = landCount > 0 ? landSum / landCount : 0.2;
    return Math.max(0.28, avgLand + 0.25);
  }
  if (touchesLandRoad) return 1.45 + 0.08;
  return 3.05 + 0.08;
}

/** Asked for every step of every walker: must not list all dug spots of the island. */
function hasEntries(map: object): boolean {
  for (const key in map) return key !== undefined;
  return false;
}

/** 0.143: walking surface at a grid corner — same rule as the road mesh (terrain unless only bridge decks meet). */
function walkCorner(city: CityState, vx: number, vy: number): number {
  let land = false;
  let sum = 0;
  let count = 0;
  for (let k = 0; k < 4; k += 1) {
    const x = vx - (k & 1);
    const y = vy - (k >> 1);
    if (!inBounds(city, x, y)) continue;
    const index = cellIndex(city, x, y);
    if (!isRoad(city, index)) continue;
    if (isBridge(city, index)) {
      sum += walkBridgeDeck(city, index) - 0.17;
      count += 1;
    } else land = true;
  }
  if (!land && count > 0) return sum / count;
  return vertexHeight(city, vx, vy);
}

/**
 * Ground under a walker. 0.143: follows the drawn road surface corner by corner (bridge ramps included),
 * so walking a curve next to a bridge or ramp no longer jumps to a flat deck height for one cell.
 */
export function cityGroundY(city: CityState, wx: number, wz: number): number {
  const pierY = pierDeckY(city, wx, wz);
  if (pierY !== null) return pierY;
  const restaurantY = summitRestaurantY(city, wx, wz);
  if (restaurantY !== null) return restaurantY;
  const u = wx / CELL_SIZE + city.width / 2;
  const v = wz / CELL_SIZE + city.height / 2;
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  if (inBounds(city, x0, y0)) {
    const slab = skateGround(city, cellIndex(city, x0, y0), wx, wz);
    if (slab !== null) return slab;
  }
  if (city.terrainDeltas && (city.terrainDeltas.s || hasEntries(city.terrainDeltas.h))) {
    const onBridge = inBounds(city, x0, y0) && isBridge(city, cellIndex(city, x0, y0));
    if (!onBridge) return sampleLiveTerrainHeight(city, wx, wz);
  }
  const fx = u - x0;
  const fy = v - y0;
  const h00 = walkCorner(city, x0, y0);
  const h10 = walkCorner(city, x0 + 1, y0);
  const h01 = walkCorner(city, x0, y0 + 1);
  const h11 = walkCorner(city, x0 + 1, y0 + 1);
  return (h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy;
}

/** The free spot nearest to a wanted point (roads first), or null when the whole neighbourhood is solid. */
export function cityStart(city: CityState, wx: number, wz: number): { x: number; z: number } | null {
  const center = worldToCell(city, wx, wz) ?? { x: city.width >> 1, y: city.height >> 1 };
  let best = null as { x: number; z: number; score: number } | null;
  for (let radius = 0; radius <= 14; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const x = center.x + dx;
        const y = center.y + dy;
        if (!inBounds(city, x, y)) continue;
        const at = cellToWorld(city, x, y);
        if (cityBlocked(city, at.x, at.z, WALK_RADIUS * 1.6)) continue;
        const score = Math.hypot(dx, dy) - (isRoad(city, cellIndex(city, x, y)) ? 1.2 : 0);
        if (!best || score < best.score) best = { x: at.x, z: at.z, score };
      }
    }
    if (best && radius >= Math.ceil(best.score) + 1) break;
  }
  return best ? { x: best.x, z: best.z } : null;
}

/**
 * A start on a normal street among houses: a straight road cell near a wanted point with buildings beside it
 * (houses count double), free of obstacles, looking along the street. Falls back to the nearest free spot.
 */
export function cityStreetStart(city: CityState, wx: number, wz: number, reach = 22): { x: number; z: number; yaw: number } | null {
  const center = worldToCell(city, wx, wz) ?? { x: city.width >> 1, y: city.height >> 1 };
  const solid = (x: number, y: number): number => {
    if (!inBounds(city, x, y)) return 0;
    const i = cellIndex(city, x, y);
    if (city.levels[i] > 0 && city.zones[i] !== Zone.None) return 2;
    const service = city.services[i];
    return service !== ServiceKind.None && service !== ServiceKind.Lamp && service !== ServiceKind.Park && service !== ServiceKind.Parking && !isDeco(service) ? 1 : 0;
  };
  const road = (x: number, y: number): boolean => inBounds(city, x, y) && isRoad(city, cellIndex(city, x, y));
  let best = null as { x: number; y: number; yaw: number; score: number } | null;
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) {
      const x = center.x + dx;
      const y = center.y + dy;
      if (!road(x, y) || isBridge(city, cellIndex(city, x, y))) continue;
      const alongX = road(x - 1, y) && road(x + 1, y);
      const alongY = road(x, y - 1) && road(x, y + 1);
      if (alongX === alongY) continue; // junction, corner or dead end
      const sides = alongX ? solid(x, y - 1) + solid(x, y + 1) : solid(x - 1, y) + solid(x + 1, y);
      if (sides < 1) continue;
      const at = cellToWorld(city, x, y);
      if (cityBlocked(city, at.x, at.z, WALK_RADIUS * 1.6)) continue;
      // Walk toward the longer free stretch of the street.
      const run = (sx: number, sy: number): number => { let n = 0; while (n < 12 && road(x + sx * (n + 1), y + sy * (n + 1))) n += 1; return n; };
      const forward = alongX ? (run(1, 0) >= run(-1, 0) ? { sx: 1, sy: 0 } : { sx: -1, sy: 0 }) : run(0, 1) >= run(0, -1) ? { sx: 0, sy: 1 } : { sx: 0, sy: -1 };
      const slope = Math.abs(cityGroundY(city, at.x, at.z) - cityGroundY(city, at.x + forward.sx * 8, at.z + forward.sy * 8));
      const score = Math.min(sides, 3) * -2 + Math.hypot(dx, dy) * 0.12 + slope * 0.6 - Math.min(run(forward.sx, forward.sy), 6) * 0.15;
      if (!best || score < best.score) best = { x: at.x, y: at.z, yaw: Math.atan2(-forward.sx, -forward.sy), score };
    }
  }
  if (best) return { x: best.x, z: best.y, yaw: best.yaw };
  const near = cityStart(city, wx, wz);
  return near ? { ...near, yaw: 0 } : null;
}

// ---------------------------------------------------------------- Erlebnispark

export const PARK_HALF_WORLD = (PARK_SIZE * PARK_TILE) / 2;
/** A support post of a coaster (world position). */
export interface Post {
  x: number;
  z: number;
}

/** Only path tiles (including wide paths and queue lines that occupancy marks as path) and the gate. Grass and flowers are solid. */
const parkFree = (code: number) => walkable(code);

function parkPointBlocked(grid: Uint8Array, posts: Post[], wx: number, wz: number): boolean {
  const tx = Math.floor((wx + PARK_HALF_WORLD) / PARK_TILE);
  const ty = Math.floor((wz + PARK_HALF_WORLD) / PARK_TILE);
  if (tx < 0 || ty < 0 || tx >= PARK_SIZE || ty >= PARK_SIZE) return true;
  if (!parkFree(grid[ty * PARK_SIZE + tx])) return true;
  for (const post of posts) if (Math.abs(post.x - wx) < 0.3 && Math.abs(post.z - wz) < 0.3) return true;
  return false;
}

/** A person at a world point in the park: habitats (fence line), stands, objects, coaster ground track and posts, map edge. */
export function parkBlocked(grid: Uint8Array, posts: Post[], wx: number, wz: number, r = WALK_RADIUS): boolean {
  if (Math.abs(wx) > PARK_HALF_WORLD - r || Math.abs(wz) > PARK_HALF_WORLD - r) return true;
  const d = r * 0.72;
  return parkPointBlocked(grid, posts, wx, wz) || parkPointBlocked(grid, posts, wx + r, wz) || parkPointBlocked(grid, posts, wx - r, wz) || parkPointBlocked(grid, posts, wx, wz + r) || parkPointBlocked(grid, posts, wx, wz - r)
    || parkPointBlocked(grid, posts, wx + d, wz + d) || parkPointBlocked(grid, posts, wx - d, wz - d) || parkPointBlocked(grid, posts, wx + d, wz - d) || parkPointBlocked(grid, posts, wx - d, wz + d);
}

const parkWorld = (tile: number): { x: number; z: number } => ({
  x: ((tile % PARK_SIZE) + 0.5) * PARK_TILE - PARK_HALF_WORLD,
  z: (Math.floor(tile / PARK_SIZE) + 0.5) * PARK_TILE - PARK_HALF_WORLD,
});

/** The free path (or gate) nearest to a wanted point; never grass or flowers. Null only when no path is standable. */
export function parkStart(grid: Uint8Array, posts: Post[], wx: number, wz: number): { x: number; z: number } | null {
  if (!parkBlocked(grid, posts, wx, wz, WALK_RADIUS * 1.05)) return { x: wx, z: wz };
  const cx = Math.floor((wx + PARK_HALF_WORLD) / PARK_TILE);
  const cz = Math.floor((wz + PARK_HALF_WORLD) / PARK_TILE);
  let best = null as { x: number; z: number; score: number } | null;
  for (let radius = 0; radius <= PARK_SIZE; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const tx = cx + dx;
        const ty = cz + dy;
        if (tx < 0 || ty < 0 || tx >= PARK_SIZE || ty >= PARK_SIZE) continue;
        const tile = ty * PARK_SIZE + tx;
        if (!parkFree(grid[tile])) continue;
        const at = parkWorld(tile);
        if (parkBlocked(grid, posts, at.x, at.z, WALK_RADIUS * 1.2)) continue;
        const score = Math.hypot(at.x - wx, at.z - wz);
        if (!best || score < best.score) best = { x: at.x, z: at.z, score };
      }
    }
    if (best && radius >= Math.ceil(best.score / PARK_TILE) + 1) break;
  }
  return best ? { x: best.x, z: best.z } : null;
}

/** Yaw looking along a city road at a cell (yaw 0 looks along −z). `fallback` when the cell is not a road. */
export function cityRoadYaw(city: CityState, x: number, y: number, fallback = 0): number {
  const road = (cx: number, cy: number): boolean => inBounds(city, cx, cy) && isRoad(city, cellIndex(city, cx, cy));
  const run = (sx: number, sy: number): number => {
    let n = 0;
    while (n < 12 && road(x + sx * (n + 1), y + sy * (n + 1))) n += 1;
    return n;
  };
  const alongX = road(x - 1, y) && road(x + 1, y);
  const alongY = road(x, y - 1) && road(x, y + 1);
  const pick = (sx: number, sy: number): number => Math.atan2(-sx, -sy);
  if (alongX && !alongY) return pick(run(1, 0) >= run(-1, 0) ? 1 : -1, 0);
  if (alongY && !alongX) return pick(0, run(0, 1) >= run(0, -1) ? 1 : -1);
  let best: { sx: number; sy: number; n: number } | null = null;
  for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    if (!road(x + sx, y + sy)) continue;
    const n = run(sx, sy);
    if (!best || n > best.n) best = { sx, sy, n };
  }
  return best ? pick(best.sx, best.sy) : fallback;
}

/** Stand on this city cell if the current walk rules allow it; otherwise null. Faces along the street. */
export function cityWalkAt(city: CityState, x: number, y: number, fallbackYaw = 0): { x: number; z: number; yaw: number } | null {
  if (!inBounds(city, x, y)) return null;
  const at = cellToWorld(city, x, y);
  if (cityBlocked(city, at.x, at.z, WALK_RADIUS * 1.6)) return null;
  return { x: at.x, z: at.z, yaw: cityRoadYaw(city, x, y, fallbackYaw) };
}

/** Where the view is free: on a slope nobody starts with the nose at the rock. On level ground `wanted` stays. */
function openView(city: CityState, x: number, z: number, wanted: number): number {
  const eye = cityGroundY(city, x, z) + WALK_EYE;
  const wall = (yaw: number): number => {
    let steepest = 0;
    for (const far of [3, 7, 14, 28, 50]) {
      const px = x - Math.sin(yaw) * far;
      const pz = z - Math.cos(yaw) * far;
      if (worldToCell(city, px, pz)) steepest = Math.max(steepest, (cityGroundY(city, px, pz) - eye) / far);
    }
    return steepest;
  };
  let best = wanted;
  let least = wall(wanted);
  for (let i = 1; i < 16 && least > 0.12; i += 1) {
    // To both sides in turn, so the smallest turn wins
    const yaw = wanted + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
    const now = wall(yaw);
    if (now < least - 0.02) {
      least = now;
      best = yaw;
    }
  }
  return best;
}

/**
 * Free spot as close as possible to the middle of a cell, up to two cells away. Height counts too: next to a tree
 * on a summit there is always room up there, a street would be far down in the valley.
 */
export function cityWalkNear(city: CityState, x: number, y: number, fallbackYaw = 0): { x: number; z: number; yaw: number } | null {
  const exact = cityWalkAt(city, x, y, fallbackYaw);
  if (!inBounds(city, x, y)) return exact;
  if (exact) return isRoad(city, cellIndex(city, x, y)) ? exact : { ...exact, yaw: openView(city, exact.x, exact.z, fallbackYaw) };
  const middle = cellToWorld(city, x, y);
  const top = cityGroundY(city, middle.x, middle.z);
  const step = CELL_SIZE / 4;
  let best: { x: number; z: number; far: number } | null = null;
  for (let dz = -8; dz <= 8; dz += 1) {
    for (let dx = -8; dx <= 8; dx += 1) {
      const wx = middle.x + dx * step;
      const wz = middle.z + dz * step;
      const flat = Math.hypot(dx, dz) * step;
      if (flat > CELL_SIZE * 2 || (best && flat >= best.far) || cityBlocked(city, wx, wz)) continue;
      const far = flat + Math.abs(cityGroundY(city, wx, wz) - top);
      if (!best || far < best.far) best = { x: wx, z: wz, far };
    }
  }
  return best && { x: best.x, z: best.z, yaw: openView(city, best.x, best.z, fallbackYaw) };
}

/** Yaw looking along a park path at a tile (yaw 0 looks along −z). */
export function parkPathYaw(grid: Uint8Array, tile: number, fallback = 0): number {
  const x = tile % PARK_SIZE;
  const y = Math.floor(tile / PARK_SIZE);
  const free = (cx: number, cy: number): boolean => cx >= 0 && cy >= 0 && cx < PARK_SIZE && cy < PARK_SIZE && parkFree(grid[cy * PARK_SIZE + cx]);
  const run = (sx: number, sy: number): number => {
    let n = 0;
    while (n < 12 && free(x + sx * (n + 1), y + sy * (n + 1))) n += 1;
    return n;
  };
  const alongX = free(x - 1, y) && free(x + 1, y);
  const alongY = free(x, y - 1) && free(x, y + 1);
  const pick = (sx: number, sy: number): number => Math.atan2(-sx, -sy);
  if (alongX && !alongY) return pick(run(1, 0) >= run(-1, 0) ? 1 : -1, 0);
  if (alongY && !alongX) return pick(0, run(0, 1) >= run(0, -1) ? 1 : -1);
  let best: { sx: number; sy: number; n: number } | null = null;
  for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    if (!free(x + sx, y + sy)) continue;
    const n = run(sx, sy);
    if (!best || n > best.n) best = { sx, sy, n };
  }
  return best ? pick(best.sx, best.sy) : fallback;
}

/** Stand on this park path (or gate) tile if it is free; otherwise null. Faces along the path. */
export function parkWalkAt(grid: Uint8Array, posts: Post[], tile: number, fallbackYaw = 0): { x: number; z: number; yaw: number } | null {
  if (!Number.isInteger(tile) || tile < 0 || tile >= PARK_SIZE * PARK_SIZE) return null;
  if (!parkFree(grid[tile])) return null;
  const at = parkWorld(tile);
  if (parkBlocked(grid, posts, at.x, at.z, WALK_RADIUS * 1.2)) return null;
  return { x: at.x, z: at.z, yaw: parkPathYaw(grid, tile, fallbackYaw) };
}
