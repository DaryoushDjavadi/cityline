/** Wakeboard cable park: a boat route whose points are masts. A rope runs around them and pulls riders over the water. */
import { smoothPath, type SmoothPath } from "./smoothPath.ts";
import { routePath, type BoatRoute } from "./boatRoutes.ts";

export interface CableSetup {
  /** Index in CABLE_SPEEDS. */
  speed: number;
  /** Ticket for one visit with several laps. */
  price: number;
}

export const CABLE_SPEEDS = [
  { name: "Gemütlich", speed: 12.5 },
  { name: "Normal", speed: 15.5 },
  { name: "Schnell", speed: 19 },
] as const;
export const CABLE_MASTS = { min: 3, max: 8 } as const;
export const CABLE_LENGTH = { min: 180, max: 1400 } as const;
export const CABLE_PRICE = { min: 0, max: 60, start: 15 } as const;
/** Height of the rope above the water, and length of the line down to the rider. */
export const CABLE_HEIGHT = 8.6;
export const CABLE_LINE = 16;
/** Metres between two carriers. */
export const CABLE_GAP = 42;
/** Least distance from the foot of a mast to the rope in the bend. */
const ROPE_IN = 6;
const COSTS = { base: 2400, mast: 260, metre: 3 } as const;

export function cleanCable(raw: unknown): CableSetup | null {
  if (!raw || typeof raw !== "object") return null;
  const { speed, price } = raw as Record<string, unknown>;
  if (!Number.isInteger(speed) || !CABLE_SPEEDS[speed as number] || !Number.isInteger(price)) return null;
  if ((price as number) < CABLE_PRICE.min || (price as number) > CABLE_PRICE.max) return null;
  return { speed: speed as number, price: price as number };
}

const ropes = new WeakMap<readonly number[], SmoothPath>();

/** The rope: straight from mast to mast, in a wide bend around each. `marks` are the bends. */
export function cablePath(points: readonly number[]): SmoothPath {
  const known = ropes.get(points);
  if (known) return known;
  const n = points.length / 2;
  const masts = points;
  // Which way round: the inside of the park lies there
  let area = 0;
  for (let i = 0; i < n; i += 1) {
    const j = ((i + 1) % n) * 2;
    area += masts[i * 2]! * masts[j + 1]! - masts[j]! * masts[i * 2 + 1]!;
  }
  const turn = area > 0 ? -1 : 1;
  // The masts stand outside: the bend passes well inside of each
  points = Array.from({ length: n }, (_, i) => {
    const [x, z] = [masts[i * 2]!, masts[i * 2 + 1]!];
    const to = (k: number): [number, number, number] => {
      const j = ((k % n) + n) % n;
      const [dx, dz] = [masts[j * 2]! - x, masts[j * 2 + 1]! - z];
      const len = Math.max(0.01, Math.hypot(dx, dz));
      return [dx / len, dz / len, Math.min(22, len * 0.42)];
    };
    const [a, b] = [to(i - 1), to(i + 1)];
    const [sx, sz] = [a[0] + b[0], a[1] + b[1]];
    const sum = Math.hypot(sx, sz);
    const inward = Math.max(0, ROPE_IN - (Math.min(a[2], b[2]) * sum) / 4);
    if (sum < 0.05) return [x + (b[1] * ROPE_IN) * turn, z - (b[0] * ROPE_IN) * turn];
    return [x + (sx / sum) * inward, z + (sz / sum) * inward];
  }).flat();
  const fine: number[] = [];
  const middles: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const [x, z] = [points[i * 2]!, points[i * 2 + 1]!];
    const side = (k: number): { x: number; z: number; len: number; cut: number } => {
      const j = ((k % n) + n) % n;
      const [dx, dz] = [points[j * 2]! - x, points[j * 2 + 1]! - z];
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const cut = Math.min(22, len * 0.42);
      return { x: x + (dx / len) * cut, z: z + (dz / len) * cut, len, cut };
    };
    const [a, b] = [side(i - 1), side(i + 1)];
    for (let p = 0; p <= 6; p += 1) {
      const t = p / 6;
      if (p === 3) middles.push(fine.length / 2);
      fine.push((1 - t) ** 2 * a.x + 2 * t * (1 - t) * x + t * t * b.x, (1 - t) ** 2 * a.z + 2 * t * (1 - t) * z + t * t * b.z);
    }
    const next = ((i + 1) % n) * 2;
    const [ex, ez] = [points[next]!, points[next + 1]!];
    // Keeps the long stretch between two bends dead straight
    const free = b.len - b.cut * 2;
    if (free > 12) for (const share of [0.15, 0.5, 0.85]) {
      const along = (b.cut + free * share) / b.len;
      fine.push(x + (ex - x) * along, z + (ez - z) * along);
    }
  }
  const path = smoothPath(fine, true, 3);
  path.marks = middles.map((i) => path.marks[i]!);
  ropes.set(masts, path);
  return path;
}

/** Way of the boat or of the rope. */
export const wayPath = (points: readonly number[], cable: boolean): SmoothPath => (cable ? cablePath(points) : routePath(points));
export const routeWay = (route: Pick<BoatRoute, "points" | "cable">): SmoothPath => wayPath(route.points, !!route.cable);

export function cableCost(points: readonly number[]): number {
  return points.length < CABLE_MASTS.min * 2 ? COSTS.base : Math.round((COSTS.base + (points.length / 2) * COSTS.mast + cablePath(points).length * COSTS.metre) / 10) * 10;
}

/** Start: in the middle of the longest straight, metres along the rope. */
export function cableStart(points: readonly number[]): number {
  const path = cablePath(points);
  let [best, at] = [-1, 0];
  path.marks.forEach((mark, i) => {
    const gap = (path.marks[(i + 1) % path.marks.length]! - mark + path.length) % path.length;
    if (gap > best) [best, at] = [gap, (mark + gap * 0.42) % path.length];
  });
  return at;
}

export const cableCarriers = (points: readonly number[]): number => Math.max(3, Math.min(20, Math.floor(cablePath(points).length / CABLE_GAP)));
