/**
 * Where cliffs, sea stacks, arches, dunes and beach life belong. Worked out once per coastline and always the same
 * for everybody: rough rocks towards the north, soft sand and people towards the south, and plenty of plain beach between.
 */
import { openSea } from "./currents.ts";
import { CELL_SIZE, ServiceKind, TERRAIN_BEACH, cellIndex, cellToWorld, findSurfSpots, inBounds, oceanMask, vertexHeight, type CityState } from "../../../shared/src/index.ts";

export type CoastKind = "cliff" | "needle" | "stack" | "arch" | "grotto" | "boulders" | "pool" | "dune" | "finds" | "towels" | "castle" | "volley";

export interface CoastSpot {
  kind: CoastKind;
  /** Cell it stands on; rocks in the sea do not mind buildings. */
  cell: number;
  x: number;
  z: number;
  yaw: number;
  size: number;
  /** 0 … 1, for colours and rhythm. */
  dice: number;
  /** 1 rough north … 0 tropical south. */
  north: number;
}

export interface CoastPlan {
  spots: CoastSpot[];
  /** Beach cells taken by a spot. */
  claimed: Set<number>;
  /** What a boat runs into, by cell. */
  rocks: Map<number, { x: number; z: number; r: number }[]>;
}

/** Half the way between the feet of an arch, and how thick they are (at size 1). */
export const ARCH_LEG = 6.6;
const ARCH_FOOT = 2.3;
const MAX_ARCHES = 5;

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 1 at the northern edge of the map, 0 in the south. The sea shader mixes its colours the same way. */
export const northness = (z: number, half: number): number => 1 - smooth((z / half + 0.95) / 1.5);

function dice(x: number, y: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function stretch(x: number, y: number, seed: number): number {
  const [u, v] = [x / 9, y / 9];
  const [ix, iy] = [Math.floor(u), Math.floor(v)];
  const [fx, fy] = [smooth(u - ix), smooth(v - iy)];
  const a = dice(ix, iy, seed) * (1 - fx) + dice(ix + 1, iy, seed) * fx;
  const b = dice(ix, iy + 1, seed) * (1 - fx) + dice(ix + 1, iy + 1, seed) * fx;
  return a * (1 - fy) + b * fy;
}

function build(city: CityState, sea: Uint8Array): CoastPlan {
  const { width: w, height: h, terrain } = city;
  const seed = (city.gen?.seed ?? 1) & 0xffff;
  const half = (h * CELL_SIZE) / 2;
  const breaks = findSurfSpots(city);
  const spots: CoastSpot[] = [];
  const claimed = new Set<number>();
  const rocks: CoastPlan["rocks"] = new Map();
  const open = openSea(city);
  // Cells to the next land, at most 5
  const away = new Uint8Array(w * h).fill(9);
  let ring: number[] = [];
  for (let i = 0; i < w * h; i += 1) if (!sea[i]) { away[i] = 0; ring.push(i); }
  for (let d = 1; d <= 5; d += 1) {
    const next: number[] = [];
    for (const i of ring) {
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || away[j]! <= d) continue;
        away[j] = d;
        next.push(j);
      }
    }
    ring = next;
  }
  const quiet = (x: number, z: number): boolean => breaks.every((s) => Math.hypot(s.originX - x, s.originZ - z) > s.zoneLength * 0.62 + 34);
  const harbours: { x: number; y: number }[] = [];
  for (let i = 0; i < w * h; i += 1) if (city.services[i] === ServiceKind.Harbor) harbours.push({ x: i % w, y: Math.floor(i / w) });
  const rock = (x: number, z: number, r: number): void => {
    for (let cy = Math.floor((z - r - 5) / CELL_SIZE + h / 2); cy <= Math.floor((z + r + 5) / CELL_SIZE + h / 2); cy += 1) {
      for (let cx = Math.floor((x - r - 5) / CELL_SIZE + w / 2); cx <= Math.floor((x + r + 5) / CELL_SIZE + w / 2); cx += 1) {
        if (!inBounds(city, cx, cy)) continue;
        const key = cellIndex(city, cx, cy);
        const list = rocks.get(key);
        if (list) list.push({ x, z, r });
        else rocks.set(key, [{ x, z, r }]);
      }
    }
  };
  let arches = 0;
  const big: { x: number; y: number }[] = [];
  const roomy = (x: number, y: number, gap: number): boolean => big.every((b) => Math.hypot(b.x - x, b.y - y) >= gap);
  for (let y = 2; y < h - 2; y += 1) {
    for (let x = 2; x < w - 2; x += 1) {
      const i = y * w + x;
      const at = cellToWorld(city, x, y);
      const north = northness(at.z, half);
      const mood = stretch(x, y, seed) + north * 0.42 - 0.12;
      const d = dice(x, y, seed + 7);
      const e = dice(x, y, seed + 31);
      if (sea[i]) {
        const far = away[i]!;
        if (far < 1 || far > 4 || open[i]! < 0.6 || mood < 0.5 || !quiet(at.x, at.z)) continue;
        if (harbours.some((p) => Math.hypot(p.x - x, p.y - y) < 11)) continue;
        if (far >= 3 && arches < MAX_ARCHES && d < 0.1 && roomy(x, y, 13)) {
          arches += 1;
          big.push({ x, y });
          const yaw = e * Math.PI;
          const size = 1 + dice(x, y, seed + 3) * 0.3;
          spots.push({ kind: arches % 2 ? "arch" : "grotto", cell: i, x: at.x, z: at.z, yaw, size, dice: e, north });
          const deep = arches % 2 ? [0] : [-4, 0, 4];
          for (const side of [-1, 1]) for (const back of deep) {
            const a = side * ARCH_LEG * size;
            const b = back * size;
            rock(at.x + Math.cos(yaw) * a + Math.sin(yaw) * b, at.z - Math.sin(yaw) * a + Math.cos(yaw) * b, ARCH_FOOT * size);
          }
          continue;
        }
        if (far >= 2 && d > 0.9 && roomy(x, y, 4)) {
          big.push({ x, y });
          const needle = e < 0.5;
          const size = 0.7 + dice(x, y, seed + 5) * 0.7;
          spots.push({ kind: needle ? "needle" : "stack", cell: i, x: at.x, z: at.z, yaw: e * 40, size, dice: e, north });
          rock(at.x, at.z, (needle ? 2.4 : 3.6) * size);
          continue;
        }
        if (far <= 2 && d > 0.66 && d < 0.74 && roomy(x, y, 2)) {
          const px = at.x + (e - 0.5) * 5;
          const pz = at.z + (dice(x, y, seed + 13) - 0.5) * 5;
          const size = 0.9 + e * e * 1.1;
          spots.push({ kind: "boulders", cell: i, x: px, z: pz, yaw: d * 40, size, dice: e, north });
          rock(px, pz, 2.2 * size);
        }
        continue;
      }
      if (terrain[i] !== TERRAIN_BEACH) continue;
      // Towards the open water: the mean of all wet neighbours
      let sx = 0;
      let sz = 0;
      let wide = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (sea[i + dy * w + dx]) { sx += dx; sz += dy; wide = Math.max(wide, open[i + dy * w + dx]!); }
      const len = Math.hypot(sx, sz);
      if (len < 0.5 || wide < 0.6) continue;
      sx /= len;
      sz /= len;
      const yaw = Math.atan2(sx, sz);
      const add = (kind: CoastKind, out: number, size = 1, turn = 0): void => {
        spots.push({ kind, cell: i, x: at.x + sx * out, z: at.z + sz * out, yaw: yaw + turn, size, dice: e, north });
        claimed.add(i);
      };
      const free = quiet(at.x, at.z);
      // A cliff stands on level ground only, on a steep corner it would hang in the air
      const flat = Math.max(vertexHeight(city, x, y), vertexHeight(city, x + 1, y), vertexHeight(city, x, y + 1), vertexHeight(city, x + 1, y + 1)) < 1.6;
      if (mood > 0.68 && free && flat && d < 0.72) add("cliff", 0.6, 0.72 + e * 0.5, (d - 0.36) * 0.3);
      else if (mood > 0.56 && d < 0.34) add("pool", 2.4, 0.85 + e * 0.35);
      else if (mood > 0.4 && mood < 0.62 && d < 0.6) add("dune", -1.6, 0.8 + e * 0.5, (d - 0.3) * 0.8);
      else if (mood < 0.36 && north < 0.75 && d < 0.42) {
        const kind = d < 0.26 ? "towels" : d < 0.37 ? "castle" : "volley";
        add(kind, kind === "castle" ? 1.4 : -0.6, 1, (e - 0.5) * 0.7);
      } else if (d > 0.72) add("finds", 1.2 + e * 1.4, 0.9 + e * 0.3, e * 20);
    }
  }
  return { spots, claimed, rocks };
}

const plans = new WeakMap<Uint8Array, CoastPlan>();

/** The sea is remembered until a cell of it changes, and so is the plan. */
export function coastPlan(city: CityState): CoastPlan {
  const sea = oceanMask(city);
  let plan = plans.get(sea);
  if (!plan) plans.set(sea, (plan = build(city, sea)));
  return plan;
}

/** A rock of the coast reaches to within `margin` of this point. The gate of an arch stays open. */
export function rockAt(city: CityState, wx: number, wz: number, margin: number): boolean {
  const list = coastPlan(city).rocks.get(Math.floor(wz / CELL_SIZE + city.height / 2) * city.width + Math.floor(wx / CELL_SIZE + city.width / 2));
  if (!list) return false;
  for (const { x, z, r } of list) if (Math.hypot(x - wx, z - wz) < r + Math.min(margin, 4.5)) return true;
  return false;
}
