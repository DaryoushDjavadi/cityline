/** Walking surface of the tramway summit restaurant. Derived from existing lifts; nothing is saved. */
import { cellCoords, cellToWorld } from "./grid.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import { ServiceKind, type CityState } from "./types.ts";

export const SUMMIT_RESTAURANT = { x0: 1.2, x1: 12.4, z0: -6.0, z1: 4.6, doorX: 6.8, doorHalf: 1.25, floor: 0.36, wallTop: 4.3 } as const;
const R = SUMMIT_RESTAURANT;
export const RESTAURANT_LANDING = 6.0;
export const RESTAURANT_RAMP_HALF = 1.6;

export interface SummitRestaurant {
  cell: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  c: number;
  s: number;
  /** How far the restaurant stands above the summit station, over the hillside. */
  rise: number;
  /** Absolute floor height. */
  floor: number;
  /** Absolute bottom of the foundation. */
  bottom: number;
  rampLength: number;
  rampEnd: number;
  /** Stairs from the station side down to the tram platform. */
  sideLength: number;
  sideEnd: number;
}

interface Cache {
  revision: number;
  terrain: number;
  lifts: unknown;
  sig: string;
  list: SummitRestaurant[];
}
const cache = new WeakMap<CityState, Cache>();
const none: SummitRestaurant[] = [];

export function restaurantWorld(r: Pick<SummitRestaurant, "x" | "z" | "c" | "s">, lx: number, lz: number): { x: number; z: number } {
  return { x: r.x + lx * r.c + lz * r.s, z: r.z - lx * r.s + lz * r.c };
}

function signature(city: CityState): string {
  const lifts = city.progress?.skiLifts;
  let sig = "";
  for (const key in lifts) {
    const l = lifts[Number(key)]!;
    if (l.model === 4) sig += key + ":" + l.summitCell + ":" + city.services[Number(key)] + ":" + (l.nodes?.join(",") ?? "") + ";";
  }
  return sig;
}

export function summitRestaurants(city: CityState): readonly SummitRestaurant[] {
  const lifts = city.progress?.skiLifts;
  if (!lifts) return none;
  const terrain = city.terrainDeltas?.rev ?? 0;
  const old = cache.get(city);
  if (old && old.revision === city.revision && old.terrain === terrain && old.lifts === lifts) return old.list;
  const sig = signature(city);
  if (old && old.sig === sig && old.terrain === terrain) {
    old.revision = city.revision;
    old.lifts = lifts;
    return old.list;
  }
  const list: SummitRestaurant[] = [];
  for (const key in lifts) {
    const cell = Number(key);
    const l = lifts[cell]!;
    if (l.model !== 4 || city.services[cell] !== ServiceKind.SkiLift) continue;
    if (!Number.isInteger(l.summitCell) || l.summitCell < 0 || l.summitCell >= city.width * city.height) continue;
    const vc = cellCoords(city, cell);
    const sc = cellCoords(city, l.summitCell);
    const v = cellToWorld(city, vc.x, vc.y);
    const p = cellToWorld(city, sc.x, sc.y);
    const n = l.nodes;
    const hasNodes = !!n && n.length >= 3 && n.length % 3 === 0;
    const px = hasNodes ? n![n!.length - 3]! : v.x;
    const pz = hasNodes ? n![n!.length - 2]! : v.z;
    const yaw = Math.atan2(p.x - px, p.z - pz) + Math.PI;
    const base = { x: p.x, z: p.z, c: Math.cos(yaw), s: Math.sin(yaw) };
    const y = sampleLiveTerrainHeight(city, p.x, p.z);
    const ground = (lx: number, lz: number): number => {
      const w = restaurantWorld(base, lx, lz);
      return sampleLiveTerrainHeight(city, w.x, w.z);
    };
    let hi = y;
    let lo = y;
    for (let ix = 0; ix <= 12; ix++) {
      for (let iz = 0; iz <= 12; iz++) {
        const h = ground(R.x0 - 0.6 + (ix / 12) * (R.x1 - R.x0 + 1.2), R.z0 - 0.6 + (iz / 12) * (RESTAURANT_LANDING - R.z0 + 0.6));
        hi = Math.max(hi, h);
        lo = Math.min(lo, h);
      }
    }
    const floor = Math.max(y + R.floor, hi + 0.2);
    const rise = floor - y - R.floor;

    // Front ramp down towards the valley
    let rampLength = 2;
    let rampEnd = ground(R.doorX, RESTAURANT_LANDING + rampLength);
    for (let d = 2; d <= 80; d += 1) {
      rampLength = d;
      let h = -Infinity;
      for (const off of [-RESTAURANT_RAMP_HALF, 0, RESTAURANT_RAMP_HALF]) h = Math.max(h, ground(R.doorX + off, RESTAURANT_LANDING + d));
      rampEnd = h;
      if (floor - h <= d * 0.42) break;
    }
    if (rampEnd > floor) rampEnd = floor - 0.3;

    // Connecting stairs from the side door to the station platform
    const sideEnd = Math.max(y + 0.35, ground(-1.5, -0.5));
    const sideLength = Math.max(1.2, Math.min(8.5, (floor - sideEnd) / 0.5));

    for (const d of [0.25, 0.5, 0.75, 1]) lo = Math.min(lo, ground(R.doorX, RESTAURANT_LANDING + rampLength * d));
    list.push({ cell, ...base, y, yaw, rise, floor, bottom: Math.min(lo, rampEnd, sideEnd) - 1.5, rampLength, rampEnd, sideLength, sideEnd: Math.min(sideEnd, floor) });
  }
  const result = list.length ? list : none;
  cache.set(city, { revision: city.revision, terrain, lifts, sig, list: result });
  return result;
}

export function summitRestaurantOf(city: CityState, cell: number): SummitRestaurant | undefined {
  return summitRestaurants(city).find((r) => r.cell === cell);
}

export function restaurantLocal(r: SummitRestaurant, x: number, z: number): { x: number; z: number } {
  const dx = x - r.x;
  const dz = z - r.z;
  return { x: dx * r.c - dz * r.s, z: dx * r.s + dz * r.c };
}

const inRange = (v: number, a: number, b: number) => v >= a && v <= b;

/** Floor, landing or access ramp height at this point; null outside. */
export function summitRestaurantY(city: CityState, x: number, z: number): number | null {
  const list = summitRestaurants(city);
  for (let i = 0; i < list.length; i++) {
    const r = list[i]!;
    const dx = x - r.x;
    const dz = z - r.z;
    const reach = 30 + r.rampLength;
    if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
    const lx = dx * r.c - dz * r.s;
    const lz = dx * r.s + dz * r.c;
    if (inRange(lx, R.x0 - 0.3, R.x1 + 0.3) && inRange(lz, R.z0 - 0.3, RESTAURANT_LANDING)) return r.floor;
    if (inRange(lx, R.doorX - RESTAURANT_RAMP_HALF, R.doorX + RESTAURANT_RAMP_HALF) && lz > RESTAURANT_LANDING && lz <= RESTAURANT_LANDING + r.rampLength) {
      const t = (lz - RESTAURANT_LANDING) / r.rampLength;
      return Math.max(r.floor + (r.rampEnd - r.floor) * t, sampleLiveTerrainHeight(city, x, z));
    }
    if (inRange(lz, -2.4, 1.4) && lx < R.x0 && lx >= R.x0 - r.sideLength) {
      const t = (R.x0 - lx) / r.sideLength;
      return Math.max(r.floor + (r.sideEnd - r.floor) * t, sampleLiveTerrainHeight(city, x, z));
    }
  }
  return null;
}

/** true = wall, false = free floor or way in, null = not part of a summit restaurant. */
export function summitRestaurantBlocked(city: CityState, x: number, z: number): boolean | null {
  const list = summitRestaurants(city);
  if (list.length === 0) return null;
  if (summitRestaurantY(city, x, z) === null) return null;
  for (const r of list) {
    if (Math.abs(x - r.x) > 30 + r.rampLength || Math.abs(z - r.z) > 30 + r.rampLength) continue;
    const p = restaurantLocal(r, x, z);
    const lx = p.x, lz = p.z;
    if (!inRange(lx, R.x0 - 0.3, R.x1 + 0.3) || !inRange(lz, R.z0 - 0.3, RESTAURANT_LANDING)) continue;
    if (inRange(lx, R.x0, R.x1) && inRange(lz, R.z0, R.z0 + 0.32)) return true;
    if (inRange(lx, R.x1 - 0.32, R.x1) && inRange(lz, R.z0, R.z1)) return true;
    if (inRange(lx, R.x0, R.x1) && inRange(lz, R.z1 - 0.32, R.z1) && Math.abs(lx - R.doorX) > R.doorHalf) return true;
    if (inRange(lx, R.x0, R.x0 + 0.32) && inRange(lz, R.z0, R.z1) && !inRange(lz, -2.4, 1.4)) return true;
    // Counter and stove
    if (inRange(lx, 1.6, 5.2) && inRange(lz, R.z0, R.z0 + 1.82)) return true;
    if (inRange(lx, R.x1 - 2.1, R.x1 - 1.1) && inRange(lz, R.z0, R.z0 + 2.1)) return true;
    return false;
  }
  return false;
}

export function insideSummitRestaurant(city: CityState, x: number, z: number): boolean {
  for (const r of summitRestaurants(city)) {
    if (Math.abs(x - r.x) > 30 || Math.abs(z - r.z) > 30) continue;
    const p = restaurantLocal(r, x, z);
    if (p.x > R.x0 && p.x < R.x1 && p.z > R.z0 && p.z < R.z1) return true;
  }
  return false;
}
