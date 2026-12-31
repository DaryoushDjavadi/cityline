/**
 * Runs as free lines: a few anchor points from the summit down to the valley, a smooth curve through them,
 * and the snow that is piled up until the curve goes down gently. Planned once when a lift is built, then
 * the player moves the points.
 */
import { cellCoords, cellIndex, CELL_SIZE, cellToWorld, inBounds, worldToCell } from "./grid.ts";
import { cellsWith } from "./cells.ts";
import { computeSkiRunRoute, distanceToLiftLine, liftRuns, isFunparkService, isOnRun, legacyRunPoints, type SkiRunRoute } from "./ski.ts";
import { withStillTerrain } from "./terrain.ts";
import {
  ensureTerrainDeltas, groundSubVertexHeight, isTileTerrainProtected, sampleGroundHeight, sampleLiveTerrainHeight, subGridCols, subGridRows,
  TERRAIN_DELTA_STEP, TERRAIN_SUB_DIV, TERRAIN_WATER_LEVEL,
} from "./terraforming.ts";
import { ensureProgress, MORE_RUNS } from "./progressState.ts";
import { ServiceKind, type CityState } from "./types.ts";

/** Half the width of the groomed snow. */
export const RUN_HALF = 9.6;
/** Metres between two samples of the curve. */
export const RUN_STEP = 2.5;
export const RUN_MAX_POINTS = 24;
/** How much snow a point may carry, and how far it may be dug in. */
export const RUN_MAX_UP = 30;
export const RUN_MIN_UP = -20;
/** Start and goal stay this close to their stations. */
export const RUN_LEASH = 60;
const SHOULDER = 9;
/** So much snow lies on every run, also down in the green valley. */
const GROOMED = 0.45;
/** Steepness every run aims for (rise per metre). */
const GENTLE = 0.27;

/** The curve, sampled from the valley (0) to the summit. `yaw` looks down the hill. */
export interface RunPath {
  length: number;
  x: Float64Array;
  z: Float64Array;
  yaw: Float64Array;
}

/** Points are stored flat, summit first: x, z, extra snow in metres, x, z, … */
export type RunPoints = number[];

export function cleanRunPoints(raw: unknown): RunPoints | null {
  if (!Array.isArray(raw) || raw.length < 6 || raw.length % 3 !== 0 || raw.length > RUN_MAX_POINTS * 3) return null;
  const out: RunPoints = [];
  for (let i = 0; i < raw.length; i += 3) {
    const [x, z, up] = [raw[i], raw[i + 1], raw[i + 2]] as unknown[];
    if (typeof x !== "number" || typeof z !== "number" || typeof up !== "number" || !Number.isFinite(x + z + up)) return null;
    if (Math.abs(x) > 2000 || Math.abs(z) > 2000) return null;
    const at = [Math.round(x * 10) / 10, Math.round(z * 10) / 10] as const;
    const n = out.length;
    // Two points in one place have no direction
    if (n && Math.hypot(at[0] - out[n - 3]!, at[1] - out[n - 2]!) < 4) continue;
    out.push(at[0], at[1], Math.round(Math.max(RUN_MIN_UP, Math.min(RUN_MAX_UP, up)) * 10) / 10);
  }
  return out.length >= 6 ? out : null;
}

/** Tightest bend of a run, measured in its middle: the inner edge still has a radius of its own. */
const TIGHTEST = 13;

/** Takes the kinks out of the curve: bends that nobody could ride become wider, everything else stays as it is. */
function roundOff(x: number[], z: number[]): void {
  const n = x.length;
  const sharp = new Uint8Array(n);
  for (let pass = 0; pass < 240; pass += 1) {
    sharp.fill(0);
    let any = false;
    for (let i = 2; i < n - 2; i += 1) {
      const ax = x[i]! - x[i - 2]!;
      const az = z[i]! - z[i - 2]!;
      const bx = x[i + 2]! - x[i]!;
      const bz = z[i + 2]! - z[i]!;
      const turn = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
      if (turn * TIGHTEST <= (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2 + 1e-9) continue;
      any = true;
      for (let k = Math.max(1, i - 5); k <= Math.min(n - 2, i + 5); k += 1) sharp[k] = 1;
    }
    if (!any) return;
    let px = x[0]!;
    let pz = z[0]!;
    for (let i = 1; i < n - 1; i += 1) {
      const [cx, cz] = [x[i]!, z[i]!];
      if (sharp[i]) {
        x[i] = cx * 0.4 + (px + x[i + 1]!) * 0.3;
        z[i] = cz * 0.4 + (pz + z[i + 1]!) * 0.3;
      }
      [px, pz] = [cx, cz];
    }
  }
}

/** False when the line runs into itself or still has a kink. */
export function runIsSmooth(points: RunPoints): boolean {
  const { x, z, yaw } = runPath(points);
  const apart = Math.ceil((Math.PI * TIGHTEST) / RUN_STEP) + 2;
  for (let i = 0; i < x.length; i += 1) {
    if (i > 0 && Math.abs(Math.atan2(Math.sin(yaw[i]! - yaw[i - 1]!), Math.cos(yaw[i]! - yaw[i - 1]!))) > RUN_STEP / 8) return false;
    for (let k = i + apart; k < x.length; k += 1) if ((x[i]! - x[k]!) ** 2 + (z[i]! - z[k]!) ** 2 < (RUN_HALF * 2) ** 2) return false;
  }
  return true;
}

const paths = new WeakMap<RunPoints, RunPath>();

/** Smooth curve through the points (worked out once per list). */
export function runPath(points: RunPoints): RunPath {
  const known = paths.get(points);
  if (known) return known;
  const n = points.length / 3;
  const px = (i: number): number => points[Math.max(0, Math.min(n - 1, i)) * 3]!;
  const pz = (i: number): number => points[Math.max(0, Math.min(n - 1, i)) * 3 + 1]!;
  // Fine points first, then evenly spaced ones
  const fx: number[] = [];
  const fz: number[] = [];
  for (let i = n - 1; i > 0; i -= 1) {
    const parts = Math.max(4, Math.ceil(Math.hypot(px(i) - px(i - 1), pz(i) - pz(i - 1)) / 1.5));
    const d0 = Math.sqrt(Math.max(1, Math.hypot(px(i + 1) - px(i), pz(i + 1) - pz(i))));
    const d1 = Math.sqrt(Math.max(1, Math.hypot(px(i) - px(i - 1), pz(i) - pz(i - 1))));
    const d2 = Math.sqrt(Math.max(1, Math.hypot(px(i - 1) - px(i - 2), pz(i - 1) - pz(i - 2))));
    const bend = (a: number, b: number, c: number, d: number, t: number): number => {
      // Centripetal Catmull-Rom: no loops, however uneven the points are
      let m1 = i === n - 1 ? c - b : d1 * ((b - a) / d0 - (c - a) / (d0 + d1) + (c - b) / d1);
      let m2 = i === 1 ? c - b : d1 * ((c - b) / d1 - (d - b) / (d1 + d2) + (d - c) / d2);
      if (i === n - 1) m1 = (3 * (c - b) - m2) / 2;
      if (i === 1) m2 = (3 * (c - b) - m1) / 2;
      const t2 = t * t;
      const t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2;
    };
    for (let k = i === n - 1 ? 0 : 1; k <= parts; k += 1) {
      fx.push(bend(px(i + 1), px(i), px(i - 1), px(i - 2), k / parts));
      fz.push(bend(pz(i + 1), pz(i), pz(i - 1), pz(i - 2), k / parts));
    }
  }
  roundOff(fx, fz);
  const way = [0];
  for (let i = 1; i < fx.length; i += 1) way.push(way[i - 1]! + Math.hypot(fx[i]! - fx[i - 1]!, fz[i]! - fz[i - 1]!));
  const length = way[way.length - 1]!;
  const count = Math.max(2, Math.floor(length / RUN_STEP) + 1);
  const path: RunPath = { length: (count - 1) * RUN_STEP, x: new Float64Array(count), z: new Float64Array(count), yaw: new Float64Array(count) };
  for (let i = 0, k = 1; i < count; i += 1) {
    const at = Math.min(length, i * RUN_STEP);
    while (k < way.length - 1 && way[k]! < at) k += 1;
    const t = (at - way[k - 1]!) / Math.max(1e-6, way[k]! - way[k - 1]!);
    path.x[i] = fx[k - 1]! + (fx[k]! - fx[k - 1]!) * t;
    path.z[i] = fz[k - 1]! + (fz[k]! - fz[k - 1]!) * t;
  }
  for (let i = 0; i < count; i += 1) {
    const a = Math.max(0, i - 1);
    const b = Math.min(count - 1, i + 1);
    path.yaw[i] = Math.atan2(path.x[a]! - path.x[b]!, path.z[a]! - path.z[b]!);
  }
  paths.set(points, path);
  return path;
}

/** Which way the run leads down at this point (0 = +Z). */
export function pisteDownYaw({ path }: SkiRunRoute, along: number): number {
  const k = Math.max(0, Math.min(path.x.length - 1.001, along / RUN_STEP));
  const i = Math.floor(k);
  const a = path.yaw[i]!;
  const turn = path.yaw[i + 1]! - a;
  return a + Math.atan2(Math.sin(turn), Math.cos(turn)) * (k - i);
}

/** World position on the run, `along` metres above its lower end; `side` metres to the right when looking uphill. */
export function pistePoint(route: SkiRunRoute, along: number, side = 0): { x: number; z: number } {
  const { path } = route;
  const k = Math.max(0, Math.min(path.x.length - 1.001, along / RUN_STEP));
  const i = Math.floor(k);
  const yaw = pisteDownYaw(route, along);
  // Beyond both ends it goes on straight
  const over = along - Math.max(0, Math.min(path.length, along));
  return {
    x: path.x[i]! + (path.x[i + 1]! - path.x[i]!) * (k - i) - Math.sin(yaw) * over - Math.cos(yaw) * side,
    z: path.z[i]! + (path.z[i + 1]! - path.z[i]!) * (k - i) - Math.cos(yaw) * over + Math.sin(yaw) * side,
  };
}

/** Nearest place on the run. With `from` only the neighbourhood of that place is searched. */
export function pisteNear({ path }: SkiRunRoute, x: number, z: number, from?: number): { along: number; dist: number } {
  let best = Infinity;
  let at = 0;
  const lo = from === undefined ? 0 : Math.max(0, Math.floor(from / RUN_STEP) - 10);
  const hi = from === undefined ? path.x.length - 1 : Math.min(path.x.length - 1, Math.ceil(from / RUN_STEP) + 10);
  for (let i = lo; i <= hi; i += 1) {
    const d = (path.x[i]! - x) ** 2 + (path.z[i]! - z) ** 2;
    if (d < best) {
      best = d;
      at = i;
    }
  }
  return { along: at * RUN_STEP, dist: Math.sqrt(best) };
}

/** Something stands here that no run may cross. */
function inTheWay(city: CityState, x: number, z: number): boolean {
  const cx = Math.floor(x / CELL_SIZE + city.width / 2);
  const cy = Math.floor(z / CELL_SIZE + city.height / 2);
  if (!inBounds(city, cx, cy) || cx < 2 || cy < 2 || cx > city.width - 3 || cy > city.height - 3) return true;
  const i = cellIndex(city, cx, cy);
  const service = city.services[i]!;
  return city.terrain[i] === 1 || city.roads[i]! !== 0 || city.zones[i]! !== 0 || city.levels[i]! > 0 || city.rail[i]! !== 0
    || (service !== ServiceKind.None && service !== ServiceKind.SnowCannon && !isFunparkService(service));
}

const WAYS = 16;
/** Steps of the search: sixteen directions, each about twenty metres. */
const STEPS = Array.from({ length: WAYS }, (_, k) => [Math.round(Math.sin((k / WAYS) * Math.PI * 2) * 2.2), Math.round(Math.cos((k / WAYS) * Math.PI * 2) * 2.2)] as const);
const REACH = 13;

/**
 * The most comfortable way down from the summit to the valley station: no steep slopes, nothing in the way, wide turns.
 * Null when there is none.
 */
export function planRun(city: CityState, route: SkiRunRoute): RunPoints | null {
  return withStillTerrain(city, () => {
    let best: RunPoints | null = null;
    let gentlest = Infinity;
    // Steep mountains need a longer way round: ask again with less patience for steep slopes
    for (const strict of [1.5, 5, 16]) {
      const points = plan(city, route, strict);
      if (!points) break;
      const path = runPath(points);
      const { steepest } = profile(city, { ...route, path }, points);
      // Gentle is good, but nobody wants to wander round the whole mountain
      const score = steepest + path.length * 0.0008;
      if (score < gentlest) {
        gentlest = score;
        best = points;
      }
      if (steepest < 0.36) break;
    }
    return best;
  });
}

function plan(city: CityState, route: SkiRunRoute, strict: number): RunPoints | null {
  const { valley, summit } = route;
  const sin = Math.sin(route.upYaw);
  const cos = Math.cos(route.upYaw);
  const x0 = Math.floor(Math.min(valley.x, summit.x) / CELL_SIZE) - REACH;
  const z0 = Math.floor(Math.min(valley.z, summit.z) / CELL_SIZE) - REACH;
  const cols = Math.floor(Math.max(valley.x, summit.x) / CELL_SIZE) + REACH - x0 + 1;
  const rows = Math.floor(Math.max(valley.z, summit.z) / CELL_SIZE) + REACH - z0 + 1;
  const total = cols * rows;
  const wx = (i: number): number => (x0 + (i % cols) + 0.5) * CELL_SIZE;
  const wz = (i: number): number => (z0 + Math.floor(i / cols) + 0.5) * CELL_SIZE;
  const others = cellsWith(city.services, ServiceKind.SkiLift).filter((cell) => cell !== route.liftCell).flatMap((cell) => liftRuns(city, cell));
  const height = new Float32Array(total).fill(NaN);
  const heightAt = (i: number): number => (height[i] === height[i] ? height[i]! : (height[i] = sampleGroundHeight(city, wx(i), wz(i))));
  /** Price of a cell: 0 = free, Infinity = closed. */
  const prices = new Float32Array(total).fill(NaN);
  const beside = (r: SkiRunRoute, x: number, z: number): number => distanceToLiftLine(r, x, z);
  const priceAt = (i: number): number => {
    const known = prices[i]!;
    if (known === known) return known;
    const x = wx(i);
    const z = wz(i);
    let price = 0;
    if (inTheWay(city, x, z) || beside(route, x, z) < 13) price = Infinity;
    else {
      for (const [dx, dz] of [[9, 0], [-9, 0], [0, 9], [0, -9]] as const) if (inTheWay(city, x + dx, z + dz)) price += 1.5;
      for (const other of others) {
        if (beside(other, x, z) < 14) price += 3;
        if (pisteNear(other, x, z).dist < 24) price += 2.5;
      }
    }
    return (prices[i] = price);
  };
  const goals = [-1, 1].map((side) => ({ x: valley.x + sin * 2 + cos * 16 * side, z: valley.z + cos * 2 - sin * 16 * side }));
  const starts = [-1, 1].map((side) => ({ x: summit.x + cos * 16 * side, z: summit.z - sin * 16 * side }));
  const cost = new Float32Array(total * WAYS).fill(Infinity);
  const from = new Int32Array(total * WAYS).fill(-1);
  const left = (i: number): number => Math.min(...goals.map((g) => Math.hypot(g.x - wx(i), g.z - wz(i))));
  // Binary heap of [estimate, state]
  const keys: number[] = [];
  const states: number[] = [];
  const push = (key: number, state: number): void => {
    let i = keys.length;
    keys.push(key);
    states.push(state);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (keys[up]! <= key) break;
      keys[i] = keys[up]!;
      states[i] = states[up]!;
      i = up;
    }
    keys[i] = key;
    states[i] = state;
  };
  const pop = (): number => {
    const out = states[0]!;
    const key = keys.pop()!;
    const state = states.pop()!;
    const n = keys.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1]! < keys[c]!) c += 1;
        if (keys[c]! >= key) break;
        keys[i] = keys[c]!;
        states[i] = states[c]!;
        i = c;
      }
      keys[i] = key;
      states[i] = state;
    }
    return out;
  };
  const cellOf = (x: number, z: number): number => (Math.floor(z / CELL_SIZE) - z0) * cols + Math.floor(x / CELL_SIZE) - x0;
  for (const start of starts) {
    // The cell beside the station may belong to the narrow strip along the lift: step out of it
    for (const out of [0, 8]) {
      const side = start === starts[0] ? -1 : 1;
      const cell = cellOf(start.x + cos * out * side, start.z - sin * out * side);
      if (priceAt(cell) === Infinity) continue;
      for (let way = 0; way < WAYS; way += 1) {
        cost[cell * WAYS + way] = 0;
        push(left(cell), cell * WAYS + way);
      }
      break;
    }
  }
  const done = new Uint8Array(total * WAYS);
  let end = -1;
  while (keys.length > 0) {
    const state = pop();
    if (done[state]) continue;
    done[state] = 1;
    const cell = Math.floor(state / WAYS);
    if (left(cell) < 14) {
      end = state;
      break;
    }
    const way = state % WAYS;
    const cx = cell % cols;
    const cz = Math.floor(cell / cols);
    for (let turn = -2; turn <= 2; turn += 1) {
      const next = (way + turn + WAYS) % WAYS;
      const [dx, dz] = STEPS[next]!;
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
      const to = nz * cols + nx;
      const mid = (cz + Math.round(dz / 2)) * cols + cx + Math.round(dx / 2);
      const price = priceAt(to) + priceAt(mid);
      if (price === Infinity) continue;
      const d = Math.hypot(dx, dz) * CELL_SIZE;
      const half = d / 2;
      let rough = 0;
      for (const drop of [heightAt(cell) - heightAt(mid), heightAt(mid) - heightAt(to)]) {
        const steep = Math.max(0, drop / half - GENTLE + 0.03);
        rough += 0.5 * (strict * (10 * steep + 40 * steep * steep) + 30 * Math.max(0, -drop / half));
      }
      const sum = cost[state]! + d * (1 + rough + price * 0.5) + (turn === 0 ? 0 : Math.abs(turn) === 1 ? 3 : 10);
      const key = to * WAYS + next;
      if (sum >= cost[key]!) continue;
      cost[key] = sum;
      from[key] = state;
      push(sum + left(to), key);
    }
  }
  if (end < 0) return null;
  const line: { x: number; z: number }[] = [];
  for (let state = end; state >= 0; state = from[state]!) line.push({ x: wx(Math.floor(state / WAYS)), z: wz(Math.floor(state / WAYS)) });
  line.reverse();
  const last = line[line.length - 1]!;
  const goal = goals.reduce((a, b) => (Math.hypot(a.x - last.x, a.z - last.z) < Math.hypot(b.x - last.x, b.z - last.z) ? a : b));
  const first = starts.reduce((a, b) => (Math.hypot(a.x - line[0]!.x, a.z - line[0]!.z) < Math.hypot(b.x - line[0]!.x, b.z - line[0]!.z) ? a : b));
  // A handful of points is enough, the curve does the rest
  const inner = line.slice(1, -1);
  const every = Math.max(2, Math.ceil(inner.length / 12));
  const kept = inner.filter((_, i) => i % every === every - 1 && i < inner.length - 1);
  return cleanRunPoints([first, ...kept, goal].flatMap((p) => [p.x, p.z, 0]));
}

/** Height of the finished snow per sample of the run, summit last. */
function profile(city: CityState, route: SkiRunRoute, points: RunPoints, lying: ((x: number, z: number) => number) | null = null, crossed: (x: number, z: number) => boolean = () => false): { y: Float64Array; tilt: Float64Array; steepest: number } {
  const { path } = route;
  const n = path.x.length;
  const base = new Float64Array(n);
  const tilt = new Float64Array(n);
  // Snow the player put on the points, carried on softly between them
  const marks: { along: number; up: number }[] = [];
  for (let i = 0; i < points.length; i += 3) marks.push({ along: pisteNear(route, points[i]!, points[i + 1]!, marks.length ? marks[marks.length - 1]!.along - 25 : path.length).along, up: points[i + 2]! });
  marks.sort((a, b) => a.along - b.along);
  for (let i = 0; i < n; i += 1) {
    const along = i * RUN_STEP;
    const at = (side: number): number => {
      const p = pistePoint(route, along, side);
      return sampleGroundHeight(city, p.x, p.z) + (lying ? lying(p.x, p.z) : 0);
    };
    const low = at(-7);
    const high = at(7);
    const lean = Math.max(-0.16, Math.min(0.16, (high - low) / 14));
    tilt[i] = lean;
    let k = 0;
    while (k < marks.length - 2 && marks[k + 1]!.along < along) k += 1;
    const a = marks[k]!;
    const b = marks[k + 1]!;
    const t = Math.max(0, Math.min(1, (along - a.along) / Math.max(1, b.along - a.along)));
    base[i] = Math.max(at(0), low + lean * 7, high - lean * 7) + a.up + (b.up - a.up) * t * t * (3 - 2 * t);
  }
  // Towards a point the player has raised the hollow before it may fill up as far
  // Where it crosses an earlier run it lies level with that one; the stretches between are laid one by one
  const fixed = Array.from(path.x, (x, i) => crossed(x, path.z[i]!));
  const fill = (lying ? 45 : 18) + Math.max(0, ...marks.map((m) => m.up));
  const y = new Float64Array(n);
  const lay = (steepest: number, from: number, to: number): number => {
    for (let i = from; i <= to; i += 1) y[i] = base[i]!;
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = to - 1; i >= from; i -= 1) y[i] = Math.max(y[i]!, y[i + 1]! - steepest * RUN_STEP);
      // Hollows are filled so nobody has to push uphill, very deep ones only partly
      for (let i = from + 1; i <= to; i += 1) y[i] = Math.max(y[i]!, Math.min(base[i]! + fill, y[i - 1]! + 0.03 * RUN_STEP));
    }
    return y[from]! - base[from]!;
  };
  // As gentle as the drop allows: the snow has to meet the ground again at the valley station
  let steepest = GENTLE;
  for (let from = 0; from < n; ) {
    let to = from;
    while (to < n - 1 && fixed[to + 1] === fixed[from]) to += 1;
    if (fixed[from]) for (let i = from; i <= to; i += 1) y[i] = base[i]!;
    else {
      let own = GENTLE;
      // The first metre of the crossing belongs to the stretch below and above it
      const a = Math.max(0, from - 1);
      const b = Math.min(n - 1, to + 1);
      while (lay(own, a, b) > 0.4 && own < 1.6) own += 0.02;
      steepest = Math.max(steepest, own);
    }
    from = to + 1;
  }
  // Round off the kinks
  const soft = new Float64Array(n);
  const wide = 4;
  for (let i = 0; i < n; i += 1) {
    const w = Math.min(wide, i, n - 1 - i);
    let sum = 0;
    for (let k = -w; k <= w; k += 1) sum += y[i + k]!;
    soft[i] = sum / (2 * w + 1);
  }
  return { y: soft, tilt, steepest };
}

/** Works out the snow of all runs anew. */
function pileSnow(city: CityState): void {
  const cols = subGridCols(city);
  const rows = subGridRows(city);
  const before = city.terrainDeltas?.s ?? {};
  const snow: Record<string, number> = {};
  const lifts = city.progress?.skiLifts ?? {};
  // The first run of every lift, then the added ones, which respect what lies there already
  const routes = Object.keys(lifts).filter((key) => lifts[Number(key)]!.run).flatMap((key) => liftRuns(city, Number(key))).sort((p, q) => (p.run ?? 0) - (q.run ?? 0));
  /** Distance to the middle of the runs laid so far. */
  const groomed = new Map<number, number>();
  const step = CELL_SIZE / TERRAIN_SUB_DIV;
  const spotAt = (x: number, z: number): number => Math.round(z / step + (city.height * TERRAIN_SUB_DIV) / 2) * cols + Math.round(x / step + (city.width * TERRAIN_SUB_DIV) / 2);
  for (const route of routes) {
    const span = lifts[route.liftCell]!;
    const run = route.run ? span.more![route.run - 1]! : span.run!;
    const { path } = route;
    // A run that crosses an earlier one leads over its snow instead of ending at its wall
    const lying = (x: number, z: number): number => Math.max(0, snow[spotAt(x, z)] ?? 0) * TERRAIN_DELTA_STEP;
    const crossed = (x: number, z: number): boolean => (groomed.get(spotAt(x, z)) ?? 99) < RUN_HALF + 1;
    const { y, tilt } = route.run ? profile(city, route, run, lying, crossed) : profile(city, route, run);
    const dug = digs(run);
    const near = new Map<number, { d: number; i: number }>();
    const reach = RUN_HALF + 2 + SHOULDER;
    const sub = CELL_SIZE / TERRAIN_SUB_DIV;
    for (let i = 0; i < path.x.length; i += 1) {
      const gx = path.x[i]! / sub + (city.width * TERRAIN_SUB_DIV) / 2;
      const gz = path.z[i]! / sub + (city.height * TERRAIN_SUB_DIV) / 2;
      const r = reach / sub;
      for (let sy = Math.max(2, Math.ceil(gz - r)); sy <= Math.min(rows - 3, gz + r); sy += 1) {
        for (let sx = Math.max(2, Math.ceil(gx - r)); sx <= Math.min(cols - 3, gx + r); sx += 1) {
          const d = Math.hypot(sx - gx, sy - gz) * sub;
          if (d > reach) continue;
          const at = sy * cols + sx;
          const known = near.get(at);
          if (known && known.d <= d) continue;
          near.set(at, { d, i });
        }
      }
    }
    for (const [at, { d, i }] of near) {
      const sx = at % cols;
      const sy = Math.floor(at / cols);
      const x = (sx - (city.width * TERRAIN_SUB_DIV) / 2) * sub;
      const z = (sy - (city.height * TERRAIN_SUB_DIV) / 2) * sub;
      const down = path.yaw[i]!;
      const side = -(x - path.x[i]!) * Math.cos(down) + (z - path.z[i]!) * Math.sin(down);
      const goal = y[i]! + tilt[i]! * Math.max(-RUN_HALF, Math.min(RUN_HALF, side));
      const edge = Math.max(0, Math.min(1, (reach - d) / SHOULDER));
      const room = clearance(city, sx, sy);
      const baseY = groundSubVertexHeight(city, sx, sy);
      const more = Math.round(((goal - baseY) * edge * room) / TERRAIN_DELTA_STEP);
      // Only digging in on purpose goes below the ground, never punching below water level
      const least = Math.round((GROOMED * Math.min(1, Math.max(0, (RUN_HALF + 6 - d) / 6)) * room) / TERRAIN_DELTA_STEP);
      const waterFloor = Math.ceil((TERRAIN_WATER_LEVEL + 0.5 - baseY) / TERRAIN_DELTA_STEP);
      const minSteps = Math.max(Math.round(RUN_MIN_UP / TERRAIN_DELTA_STEP), waterFloor);
      const deep = more < 0 && dug ? Math.max(more, minSteps) : Math.max(more, least);
      if (Math.abs(deep) < 2) continue;
      if (!(at in snow)) snow[at] = deep;
      else if (deep > snow[at]!) {
        // The groomed snow of an earlier run stays as it is, only beside it more may be piled up
        const free = route.run ? Math.max(0, Math.min(1, ((groomed.get(at) ?? 99) - RUN_HALF) / 6)) : 1;
        snow[at] = Math.round(snow[at]! + (deep - snow[at]!) * free);
      }
    }
    for (const [at, { d }] of near) groomed.set(at, Math.min(d, groomed.get(at) ?? 99));
  }
  const changed = Object.keys(before).length !== Object.keys(snow).length || Object.keys(snow).some((key) => snow[key] !== before[key]);
  if (!changed) return;
  const deltas = ensureTerrainDeltas(city);
  if (Object.keys(snow).length > 0) deltas.s = snow;
  else delete deltas.s;
  deltas.rev = ((deltas.rev + 1) >>> 0) || 1;
}

function digs(run: RunPoints): boolean {
  for (let i = 2; i < run.length; i += 3) if (run[i]! < 0) return true;
  return false;
}

/** Houses, roads and stations keep their ground: 0 on them, 1 with room to spare. Snow park pieces ride along. */
function clearance(city: CityState, sx: number, sy: number): number {
  let room = 1;
  for (let ty = Math.floor((sy - 2) / TERRAIN_SUB_DIV); ty <= Math.floor((sy + 1) / TERRAIN_SUB_DIV); ty += 1) {
    for (let tx = Math.floor((sx - 2) / TERRAIN_SUB_DIV); tx <= Math.floor((sx + 1) / TERRAIN_SUB_DIV); tx += 1) {
      if (!inBounds(city, tx, ty)) return 0;
      const i = cellIndex(city, tx, ty);
      if (city.terrain[i] === 1) return 0;
      const service = city.services[i]!;
      if (service === ServiceKind.SnowCannon || isFunparkService(service) || !isTileTerrainProtected(city, tx, ty)) continue;
      const touches = sx >= tx * TERRAIN_SUB_DIV && sx <= (tx + 1) * TERRAIN_SUB_DIV && sy >= ty * TERRAIN_SUB_DIV && sy <= (ty + 1) * TERRAIN_SUB_DIV;
      if (touches) return 0;
      room = 0.5;
    }
  }
  return room;
}

/** Everything the snow of the runs depends on. */
export function runSignature(city: CityState): string {
  let out = "";
  for (const cell of cellsWith(city.services, ServiceKind.SkiLift)) {
    const span = city.progress?.skiLifts?.[cell];
    out += cell + ":" + (span?.summitCell ?? "") + ":" + (span?.run?.join(",") ?? "-") + (span?.more ?? []).map((run) => "+" + run.join(",")).join("") + ";";
  }
  return out;
}

/** Every lift gets its run (where the player has not drawn one) and all runs their snow. */
export function layRuns(city: CityState): void {
  const cells = cellsWith(city.services, ServiceKind.SkiLift);
  if (cells.length === 0 && !city.terrainDeltas?.s) return;
  withStillTerrain(city, () => {
    for (const cell of cells) {
      if (city.progress?.skiLifts?.[cell]?.run) continue;
      const route = computeSkiRunRoute(city, cell, true);
      const lifts = (ensureProgress(city).skiLifts ??= {});
      // Lifts from old saves do not know their summit yet
      const top = worldToCell(city, route.summit.x, route.summit.z);
      const span = (lifts[cell] ??= { summitCell: top ? cellIndex(city, top.x, top.y) : cell });
      const old = legacyRunPoints(city, route);
      // A snow park that already stands on the old run keeps it
      const park = [ServiceKind.FunparkKicker, ServiceKind.FunparkRail, ServiceKind.FunparkBox, ServiceKind.FunparkPipe]
        .some((kind) => cellsWith(city.services, kind).some((i) => isOnRun(city, [{ ...route, path: runPath(old) }], i)));
      span.run = (park ? null : planRun(city, route)) ?? old;
    }
    pileSnow(city);
  });
}

/** Length of a run and how steep it lies now: on average and at its steepest stretch of thirty metres. */
export function runFacts(city: CityState, route: SkiRunRoute): { length: number; mean: number; steepest: number } {
  const { length } = route.path;
  const at = (along: number): number => {
    const { x, z } = pistePoint(route, along);
    return sampleLiveTerrainHeight(city, x, z);
  };
  let steepest = 0;
  for (let along = 30; along <= length; along += 5) steepest = Math.max(steepest, (at(along) - at(along - 30)) / 30);
  return { length, mean: Math.max(0, (at(length) - at(0)) / length), steepest };
}

/** A new line for a run of this lift. `run` 0 = the first (null plans it anew), others can be added at the end and taken away with null. */
export function setRun(city: CityState, cell: number, points: RunPoints | null, run = 0): boolean {
  const lifts = city.progress?.skiLifts;
  const span = lifts?.[cell];
  if (!span || city.services[cell] !== ServiceKind.SkiLift) return false;
  const next = points ? cleanRunPoints(points) : null;
  if (points && !next) return false;
  if (next) {
    const at = cellCoords(city, cell);
    const valley = cellToWorld(city, at.x, at.y);
    const limit = (Math.max(city.width, city.height) / 2 - 3) * CELL_SIZE;
    // The run belongs to this lift and stays on the map
    for (let i = 0; i < next.length; i += 3) if (Math.max(Math.abs(next[i]!), Math.abs(next[i + 1]!)) > limit) return false;
    const n = next.length;
    if (Math.hypot(next[n - 3]! - valley.x, next[n - 2]! - valley.z) > RUN_LEASH + 5) return false;
    const top = cellCoords(city, span.summitCell);
    const summit = cellToWorld(city, top.x, top.y);
    if (Math.hypot(next[0]! - summit.x, next[1]! - summit.z) > RUN_LEASH + 5) return false;
  }
  if (run > 0) {
    const more = [...(span.more ?? [])];
    if (run > more.length + (next ? 1 : 0) || run > MORE_RUNS) return false;
    if (next) more[run - 1] = next;
    else more.splice(run - 1, 1);
    if (more.length > 0) span.more = more;
    else delete span.more;
  } else if (next) span.run = next;
  else delete span.run;
  return true;
}

/**
 * Keep a player's custom piste when a lift's summit station moves/extends:
 * if the old start is already close enough, keep it; otherwise prepend a point beside the new summit
 * (or shift the first point if at max point count). Returns null if the run cannot be cleanly kept.
 */
/** A drawn piste still fits when it starts near the summit station and ends near the valley station. */
export function runFitsStations(city: CityState, valleyCell: number, summitCell: number, points: RunPoints): boolean {
  if (points.length < 6) return false;
  const sc = cellCoords(city, summitCell);
  const vc = cellCoords(city, valleyCell);
  const summit = cellToWorld(city, sc.x, sc.y);
  const valley = cellToWorld(city, vc.x, vc.y);
  const start = Math.hypot(points[0]! - summit.x, points[1]! - summit.z);
  const end = Math.hypot(points[points.length - 3]! - valley.x, points[points.length - 2]! - valley.z);
  return start <= RUN_LEASH && end <= RUN_LEASH;
}

export function adaptRunForSummit(city: CityState, newSummitCell: number, points: RunPoints): RunPoints | null {
  const sc = cellCoords(city, newSummitCell);
  const summit = cellToWorld(city, sc.x, sc.y);
  const dx = points[0]! - summit.x;
  const dz = points[1]! - summit.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= RUN_LEASH) return points;
  const ux = dist > 1e-4 ? dx / dist : 1;
  const uz = dist > 1e-4 ? dz / dist : 0;
  const startX = Math.round((summit.x + ux * 16) * 10) / 10;
  const startZ = Math.round((summit.z + uz * 16) * 10) / 10;
  if (points.length + 3 <= RUN_MAX_POINTS * 3) {
    return cleanRunPoints([startX, startZ, 0, ...points]);
  }
  const shifted = [...points];
  shifted[0] = startX;
  shifted[1] = startZ;
  shifted[2] = 0;
  return cleanRunPoints(shifted);
}
