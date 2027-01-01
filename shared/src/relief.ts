/**
 * Island generator 2 (0.218). First come the valleys, then the mountains grow beside them, and rivers and lakes lie on
 * the valley floors. So there is always flat ground for towns, even between high Alps.
 *
 * Heights are not stored in a city but computed from `city.gen`. Islands made before 0.218 have no `v` and keep the old
 * generator in terrain.ts forever: their ground must never move. The same goes for `v` 2 (this file) since new islands
 * come from relief3.ts (`v` 3): nothing in makePlan may change any more.
 */
import { makePlan3 } from "./relief3.ts";
import { fbm, mulberry } from "./noise.ts";
import type { MapGen } from "./types.ts";

export interface Valley { pts: Array<[number, number]>; floor: number }
export interface Isle { x: number; y: number; r: number; top: number }
export interface Peak { x: number; y: number; r: number; top: number; ribs: number; turn: number }
export interface Cone { x: number; y: number; r: number; top: number; crater: number }

export interface ReliefPlan {
  width: number;
  height: number;
  /** Height of every cell in metres, before the shore is pulled down to the water. */
  field: Float64Array;
  /** Cells to the outer coast, negative = sea. Rivers and lakes do not count. */
  coast: Float32Array;
  /** 1 = river or lake. */
  wet: Uint8Array;
  /** Highest point in metres. */
  top: number;
}

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (t: number): number => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** True for islands with valleys (relief.ts and relief3.ts). */
export function hasRelief(gen: MapGen | undefined): boolean {
  return gen?.v === 2 || gen?.v === 3;
}

/** Everything the ground depends on, as one text: caches compare it. */
export function genKey(gen: MapGen | undefined): string {
  if (!gen) return "-";
  const old = `${gen.seed >>> 0}:${gen.biome}`;
  return hasRelief(gen) ? `${old}:${gen.v}:${gen.water}:${gen.lakes}:${gen.rivers}:${gen.mountains ?? 0}:${gen.relief ?? 0}:${gen.hills ?? 0}` : old;
}

/** End of the "Höhe" slider. Up to 100 an island looks as it always did; beyond that mountains grow taller and wider. */
export const RELIEF_MAX = 200;

/** 0 up to relief 100, then rising to 1 at the end of the slider. */
export const beyond = (relief: number): number => clamp01(relief / 100 - 1);

/** Height of the summit the "Berghöhe" slider stands for. */
export function summitHeight(relief: number): number {
  return 8 + Math.max(0, Math.min(RELIEF_MAX / 100, relief / 100)) * 104;
}

/** Snow line of a new island in metres. 0 = never any snow. */
export function reliefSnowLine(gen: MapGen): number {
  const snow = gen.snow ?? 0;
  // On giant mountains it starts higher, so there is still forest and rock below
  return snow <= 2 ? 400 : mix(96, 6, Math.pow(snow / 100, 0.85)) * (1 + beyond(gen.relief ?? 0) * 0.7);
}

const plans: Array<{ key: string; plan: ReliefPlan }> = [];
let lastGen: MapGen | null = null;
let lastWidth = 0;
let lastHeight = 0;
let lastPlan: ReliefPlan | null = null;

export function reliefPlan(gen: MapGen, width: number, height: number): ReliefPlan {
  if (lastGen === gen && lastWidth === width && lastHeight === height) return lastPlan!;
  const key = `${genKey(gen)}:${width}x${height}`;
  let entry = plans.find((p) => p.key === key);
  if (!entry) {
    entry = { key, plan: gen.v === 3 ? makePlan3(gen, width, height) : makePlan(gen, width, height) };
    plans.unshift(entry);
    plans.length = Math.min(plans.length, 6);
  }
  lastGen = gen;
  lastWidth = width;
  lastHeight = height;
  lastPlan = entry.plan;
  return entry.plan;
}

export function makeValleys(size: number, cx: number, cy: number, floor: number, r: () => number): Valley[] {
  const axis = r() * Math.PI * 2;
  const ux = Math.cos(axis);
  const uy = Math.sin(axis);
  const shift = (r() - 0.5) * 0.14 * size;
  const bend = (0.05 + r() * 0.06) * size;
  const phase = r() * Math.PI * 2;
  const main: Array<[number, number]> = [];
  for (let i = -14; i <= 14; i += 1) {
    const t = i / 14;
    const side = shift + Math.sin(t * Math.PI * 1.3 + phase) * bend;
    main.push([cx + ux * t * size * 0.52 - uy * side, cy + uy * t * size * 0.52 + ux * side]);
  }
  const out: Valley[] = [{ pts: main, floor }];
  const sides = 2;
  for (let i = 0; i < sides; i += 1) {
    const from = main[Math.round(14 + (i - (sides - 1) / 2) * 9 + (r() - 0.5) * 2)]!;
    const hand = i % 2 === 0 ? 1 : -1;
    let heading = axis + hand * (Math.PI / 2 + (r() - 0.5) * 0.7);
    const turn = (r() - 0.5) * 0.09;
    const pts: Array<[number, number]> = [[from[0], from[1]]];
    for (let step = 0; step < 13; step += 1) {
      const last = pts[pts.length - 1]!;
      pts.push([last[0] + Math.cos(heading) * size * 0.042, last[1] + Math.sin(heading) * size * 0.042]);
      heading += turn;
    }
    out.push({ pts, floor: floor * 0.62 });
  }
  return out;
}

/** Cells outside the flat valley floor (0 = on the floor), nearest valley first. */
export function besideValley(valleys: Valley[], x: number, y: number): number {
  let best = 1e9;
  for (const valley of valleys) {
    const { pts } = valley;
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      const abx = b[0] - a[0];
      const aby = b[1] - a[1];
      const t = clamp01(((x - a[0]) * abx + (y - a[1]) * aby) / (abx * abx + aby * aby || 1));
      const dx = x - a[0] - abx * t;
      const dy = y - a[1] - aby * t;
      const d = Math.sqrt(dx * dx + dy * dy) - valley.floor;
      if (d < best) best = d;
    }
  }
  return Math.max(0, best);
}

function makePlan(gen: MapGen, width: number, height: number): ReliefPlan {
  const seed = gen.seed >>> 0;
  const biome = gen.biome;
  const r = mulberry((seed ^ 0x2b992ddf) >>> 0);
  const size = Math.min(width, height);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const mountains = clamp01((gen.mountains ?? 0) / 100);
  const hills = clamp01((gen.hills ?? 0) / 100);
  const top = summitHeight(gen.relief ?? 0);
  const giant = beyond(gen.relief ?? 0);
  const broad = 1 + giant * 0.45;
  const count = width * height;
  const field = new Float64Array(count);
  const coast = new Float32Array(count);
  const wet = new Uint8Array(count);

  const stretchX = 0.92 + r() * 0.2;
  const stretchY = 0.92 + r() * 0.2;
  const shore = 0.84 - (gen.water / 100) * 0.42;
  const valleys = makeValleys(size, cx, cy, mix(12, biome === "alpine" ? 6 : 5.5, mountains), r);

  // Single islands of the archipelago: one main island, the others around it in a loose ring
  const isles: Isle[] = [];
  if (biome === "archipelago") {
    const shrink = 1.18 - gen.water / 210;
    const ring = 5 + Math.floor(r() * 3);
    const start = r() * Math.PI * 2;
    isles.push({ x: cx + (r() - 0.5) * size * 0.12, y: cy + (r() - 0.5) * size * 0.12, r: size * 0.22 * shrink, top: 1 });
    for (let i = 0; i < ring; i += 1) {
      const a = start + (i / ring) * Math.PI * 2 + (r() - 0.5) * 0.4;
      const far = size * (0.32 + r() * 0.05);
      isles.push({ x: cx + Math.cos(a) * far, y: cy + Math.sin(a) * far, r: size * (0.07 + r() * 0.055) * shrink, top: 0.35 + r() * 0.4 });
    }
  }

  // Volcanoes stand beside the main valley
  const cones: Cone[] = [];
  if (biome === "tropical") {
    const at = valleys[0]!.pts;
    const n = mountains > 0.72 ? 3 : mountains > 0.38 ? 2 : 1;
    for (let i = 0; i < n; i += 1) {
      const p = at[[12, 18, 9][i]!]!;
      const q = at[[13, 19, 10][i]!]!;
      const hand = i % 2 === 0 ? 1 : -1;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const off = size * (0.17 + r() * 0.03) * hand;
      const radius = size * mix(0.16, 0.42, mountains) * (1 + giant * 0.2) * (i === 0 ? 1 : 0.72);
      cones.push({ x: p[0] - ((q[1] - p[1]) / len) * off, y: p[1] + ((q[0] - p[0]) / len) * off, r: radius, top: i === 0 ? 1 : 0.5 + r() * 0.2, crater: i === 0 ? 0.15 : 0 });
    }
  } else if (biome === "archipelago") {
    for (const isle of isles) cones.push({ x: isle.x, y: isle.y, r: isle.r * mix(0.6, 1.15, mountains), top: isle.top, crater: isle === isles[0] ? 0.14 : 0 });
  }

  // Single summits, the highest first, never on a valley floor
  const peaks: Peak[] = [];
  if (mountains > 0.02 && (biome === "alpine" || biome === "temperate")) {
    const alpine = biome === "alpine";
    const want = Math.max(1, Math.round((alpine ? 18 : 13) * mountains));
    for (let attempt = 0; attempt < 700 && peaks.length < want; attempt += 1) {
      const a = r() * Math.PI * 2;
      const far = Math.sqrt(r()) * size * (shore * 0.5 - (alpine ? 0.05 : 0.08));
      const p = { x: cx + Math.cos(a) * far, y: cy + Math.sin(a) * far };
      const big = peaks.length === 0;
      if (besideValley(valleys, p.x, p.y) < (big ? 12 : 7) - attempt * 0.006) continue;
      if (peaks.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < (alpine ? 9.5 : 11) - attempt * 0.005)) continue;
      peaks.push({
        ...p,
        r: size * (alpine ? 0.185 + r() * 0.06 : 0.14 + r() * 0.07) * (big ? 1.15 : 1) * broad,
        top: big ? 1 : (alpine ? 0.46 : 0.34) + r() * 0.44,
        ribs: 3 + Math.floor(r() * 3),
        turn: r() * 6,
      });
    }
  }

  let highest = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const edgeNoise = fbm(x, y, seed, 0.055);
      const bays = fbm(x, y, seed + 9, 0.13);
      let far: number;
      if (isles.length > 0) {
        far = -99;
        for (const isle of isles) far = Math.max(far, isle.r * (0.94 + (edgeNoise - 0.5) * 0.75 + (bays - 0.5) * 0.2) - Math.hypot(x - isle.x, y - isle.y));
      } else {
        const nx = ((x - cx) / (width * 0.5)) * stretchX;
        const ny = ((y - cy) / (height * 0.5)) * stretchY;
        far = (shore + (edgeNoise - 0.5) * 0.34 + (bays - 0.5) * 0.1 - Math.sqrt(nx * nx + ny * ny)) * size * 0.5;
      }
      // Always open sea around the island
      const qx = Math.abs(x - cx) / (width * 0.5);
      const qy = Math.abs(y - cy) / (height * 0.5);
      far = Math.min(far, (0.88 + (bays - 0.5) * 0.3 - Math.pow(Math.pow(qx, 5) + Math.pow(qy, 5), 0.2)) * size * 0.5);
      coast[i] = far;
      if (far <= 0) continue;

      const beside = isles.length > 0 ? 99 : besideValley(valleys, x, y);
      let rock = 0;
      if (mountains > 0.02) {
        if (cones.length > 0) {
          for (const cone of cones) {
            const dx = x - cone.x;
            const dy = y - cone.y;
            const d = Math.hypot(dx, dy) / cone.r;
            if (d >= 1) continue;
            const ribs = Math.abs(Math.sin(Math.atan2(dy, dx) * 4.5 + (edgeNoise - 0.5) * 7));
            let c = Math.pow(1 - d, 1.5) * (1 - (1 - ribs) * 0.36 * smooth(d * 3) * (1 - d * 0.5));
            if (d < cone.crater) c -= (cone.crater - d) * 1.1;
            rock = Math.max(rock, c * cone.top);
          }
          if (isles.length === 0) rock *= smooth(beside / 9);
        } else {
          if (biome === "arid") {
            // Table mountains: flat tops, steep edges, wide steps
            const mass = fbm(x, y, seed + 301, 0.021);
            const there = smooth((mass - mix(0.72, 0.12, Math.sqrt(mountains))) / 0.15);
            if (there > 0) {
              const raw = there * smooth((beside - 2) / 4) * smooth((fbm(x, y, seed + 77, 0.052) - 0.36) / 0.3) * 1.05;
              const bands = 3;
              const band = Math.floor(raw * bands);
              rock = (band + smooth((raw * bands - band - 0.62) / 0.3)) / bands;
            }
          } else {
            const bent = (fbm(x, y, seed + 201, 0.06) - 0.5) * 0.5;
            const sharp = biome === "alpine" ? 2 : 1.45;
            for (const peak of peaks) {
              const dx = x - peak.x;
              const dy = y - peak.y;
              const flat = Math.hypot(dx, dy) / peak.r;
              if (flat >= 1.3) continue;
              // Ridges run down from the summit, hollows between them
              const ribs = Math.abs(Math.sin(Math.atan2(dy, dx) * peak.ribs * 0.5 + peak.turn + bent * 5));
              const d = flat * (0.8 + (1 - ribs) * 0.46) + bent * 0.3 * smooth(flat * 3);
              if (d >= 1) continue;
              const up = biome === "alpine" ? Math.pow(1 - d, sharp) : smooth(1 - d) * 0.55 + Math.pow(1 - d, sharp) * 0.45;
              const c = up * peak.top;
              const gap = Math.max(0.1 - Math.abs(rock - c), 0) / 0.1;
              rock = Math.max(rock, c) + gap * gap * 0.025;
            }
            // Valley walls rise steadily instead of cutting the mountain off
            const wall = beside * (biome === "alpine" ? 0.075 : 0.06) + smooth(beside / 5) * 0.05;
            if (rock > wall) rock = wall + (rock - wall) * 0.5;
            // Small ridges and gullies
            const fine = 1 - Math.abs(fbm(x, y, seed + 517, 0.13) * 2 - 1);
            const edge = 1 - Math.abs(fbm(x, y, seed + 523, 0.24) * 2 - 1);
            rock *= biome === "alpine" ? 0.42 + fine * 0.5 + edge * 0.28 : 0.72 + fine * 0.26 + edge * 0.1;
          }
        }
        rock *= smooth((far - 2) / (biome === "alpine" ? 9 : biome === "arid" ? 5 : 10));
      }
      highest = Math.max(highest, rock);
      field[i] = rock;
      const roll = fbm(x, y, seed + 411, 0.036) * 0.68 + fbm(x, y, seed + 77, 0.085) * 0.32;
      const open = isles.length > 0 ? 1 : mix(biome === "alpine" ? 0.05 : 0.22, 1, smooth(beside / 6));
      const knoll = Math.max(0, roll - 0.36) * 24 * hills * open * smooth((far - 1) / 6);
      // Kept apart until the mountains are scaled to their final height
      coast[i] = far;
      hillTmp[i] = 0.3 + knoll + (fbm(x, y, seed + 619, 0.19) - 0.5) * 0.5 * open * (0.3 + hills);
    }
  }

  const scale = highest > 0.04 ? top / highest : 0;
  let max = 0;
  for (let i = 0; i < count; i += 1) {
    if (coast[i]! <= 0) continue;
    const rock = biome === "arid" ? field[i]! * scale : crags(field[i]! * scale, i % width, (i / width) | 0, seed, biome === "alpine" ? 1 : 0.7, 1 + giant);
    // Hills fade out under the mountains instead of adding up
    const h = Math.min(114 * (1 + giant), Math.max(0.16, rock + hillTmp[i]! * (1 - 0.8 * clamp01(rock / 14))));
    field[i] = h;
    if (h > max) max = h;
  }
  pourWater(gen, width, height, valleys, isles.length > 0, field, coast, wet, r);
  // Crumbs of land between river arms and lakes would only stick out as single diamonds
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      if (coast[i]! <= 0 || wet[i] === 1) continue;
      let water = 0;
      for (const j of [i - 1, i + 1, i - width, i + width]) if (coast[j]! <= 0 || wet[j] === 1) water += 1;
      if (water >= 3) wet[i] = 1;
    }
  }
  return { width, height, field, coast, wet, top: max };
}

const hillTmp = new Float64Array(256 * 256);

/** 0..1: how rocky a place is. Rocky parts break into walls and ledges, the rest stays smooth slope for forest and skiing. */
export function rockiness(x: number, y: number, seed: number): number {
  return smooth((fbm(x, y, seed + 733, 0.07) - 0.5) / 0.14);
}

export function crags(h: number, x: number, y: number, seed: number, strength: number, size: number): number {
  if (h < 5) return h;
  const rocky = rockiness(x, y, seed) * strength * smooth((h - 5) / 8);
  if (rocky <= 0) return h;
  const step = 11 * size;
  const tilt = (fbm(x, y, seed + 877, 0.09) - 0.5) * 10 * size;
  const band = Math.floor((h + tilt) / step);
  const part = (h + tilt) / step - band;
  // Ledge, then a wall
  const ledge = (band + smooth((part - 0.42) / 0.42)) * step - tilt;
  const teeth = (fbm(x, y, seed + 991, 0.31) - 0.5) * 11 * size;
  return Math.max(4, mix(h, ledge + teeth, rocky * 0.8));
}

function pourWater(gen: MapGen, width: number, height: number, valleys: Valley[], single: boolean, field: Float64Array, coast: Float32Array, wet: Uint8Array, r: () => number): void {
  const stamp = (x: number, y: number) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix > 0 && iy > 0 && ix < width - 1 && iy < height - 1) wet[iy * width + ix] = 1;
  };
  const wide = gen.rivers > 62;

  /** A river along a piece of a valley, winding on its floor. */
  const river = (pts: Array<[number, number]>, floor: number, broad: boolean) => {
    const phase = r() * 6;
    const swing = Math.max(0.6, floor * 0.42);
    let px = NaN;
    let py = NaN;
    let along = 0;
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len;
      const ny = (b[0] - a[0]) / len;
      const steps = Math.ceil(len * 2);
      for (let s = 0; s < steps; s += 1) {
        const t = s / steps;
        along += len / steps;
        const off = Math.sin(along * 0.23 + phase) * swing * smooth(along / 6);
        const x = Math.round(a[0] + (b[0] - a[0]) * t + nx * off);
        const y = Math.round(a[1] + (b[1] - a[1]) * t + ny * off);
        if (x === px && y === py) continue;
        // No diagonal gaps
        if (px === px && x !== px && y !== py) stamp(x, py);
        stamp(x, y);
        const at = y * width + x;
        const mouth = x >= 0 && y >= 0 && x < width && y < height && coast[at]! < 6;
        if (broad || mouth) stamp(x + Math.round(nx), y + Math.round(ny));
        if (mouth && broad) stamp(x - Math.round(nx), y - Math.round(ny));
        px = x;
        py = y;
      }
    }
  };

  if (!single) {
    const rivers = gen.rivers < 10 ? 0 : gen.rivers < 42 ? 1 : gen.rivers < 72 ? 2 : 4;
    const main = valleys[0]!;
    const mid = 14;
    const flip = r() < 0.5;
    const halves = [main.pts.slice(mid), main.pts.slice(0, mid + 1).reverse()];
    if (rivers >= 1) river(halves[flip ? 1 : 0]!, main.floor, wide);
    if (rivers >= 2) river(valleys[1]!.pts, valleys[1]!.floor, false);
    if (rivers >= 3) river(halves[flip ? 0 : 1]!, main.floor, wide);
    if (rivers >= 4 && valleys[2]) river(valleys[2].pts, valleys[2].floor, false);
  }

  const lakes = Math.round(gen.lakes / 21);
  const shoreLakes = gen.biome === "tropical";
  let made = 0;
  for (let attempt = 0; attempt < 90 && made < lakes; attempt += 1) {
    let x: number;
    let y: number;
    let heading = r() * Math.PI;
    if (!single && !shoreLakes && attempt < 60) {
      const valley = valleys[Math.floor(r() * valleys.length)]!;
      const at = 1 + Math.floor(r() * (valley.pts.length - 2));
      const p = valley.pts[at]!;
      const q = valley.pts[at + 1]!;
      heading = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const side = (r() - 0.5) * valley.floor * 0.8;
      x = p[0] - Math.sin(heading) * side;
      y = p[1] + Math.cos(heading) * side;
    } else {
      x = 8 + r() * (width - 16);
      y = 8 + r() * (height - 16);
    }
    const at = Math.round(y) * width + Math.round(x);
    const far = coast[at] ?? 0;
    if (far < (shoreLakes ? 4 : 7) || (shoreLakes && far > 13) || field[at]! > 4) continue;
    const a = (2.2 + r() * 1.6 + gen.lakes / 34) * (single ? 0.6 : 1);
    const b = a * (gen.biome === "alpine" ? 0.5 : 0.66);
    for (let dy = -8; dy <= 8; dy += 1) {
      for (let dx = -8; dx <= 8; dx += 1) {
        const lx = (dx * Math.cos(heading) + dy * Math.sin(heading)) / a;
        const ly = (-dx * Math.sin(heading) + dy * Math.cos(heading)) / b;
        const rim = 1 + (fbm(x + dx, y + dy, gen.seed + 44, 0.2) - 0.5) * 0.7;
        if (lx * lx + ly * ly > rim) continue;
        const i = (Math.round(y) + dy) * width + Math.round(x) + dx;
        if ((coast[i] ?? 0) > 2.5) wet[i] = 1;
      }
    }
    made += 1;
  }
}

/** The widest dry, flat place near the middle: where the camera looks first and a town can begin. */
export function townSpot(gen: MapGen, width: number, height: number): { x: number; y: number } {
  const plan = reliefPlan(gen, width, height);
  const reach = 6;
  let best = -1e9;
  const spot = { x: width >> 1, y: height >> 1 };
  for (let y = reach + 2; y < height - reach - 2; y += 2) {
    for (let x = reach + 2; x < width - reach - 2; x += 2) {
      if (plan.coast[y * width + x]! < 5) continue;
      // The spot itself is dry and flat too (older islands keep the spot they always had)
      if (gen.v === 3 && (plan.wet[y * width + x] !== 0 || plan.field[y * width + x]! >= 4)) continue;
      let good = 0;
      for (let dy = -reach; dy <= reach; dy += 2) {
        for (let dx = -reach; dx <= reach; dx += 2) {
          const i = (y + dy) * width + x + dx;
          if (plan.coast[i]! > 1 && plan.wet[i] === 0 && plan.field[i]! < 4) good += 1;
        }
      }
      const score = good - Math.hypot(x - width / 2, y - height / 2) * 0.35;
      if (score > best) {
        best = score;
        spot.x = x;
        spot.y = y;
      }
    }
  }
  return spot;
}
