/**
 * Island generator 3: bigger islands with more varied ground. Same idea as relief.ts (valleys first, mountains beside
 * them), then rain washes gullies and side valleys into the slopes, and every slider shows over its whole range.
 *
 * Islands are computed from `city.gen`, also on phones with another browser than the server. The washing out therefore
 * starts from rounded heights and uses only + - * / and square roots: these give the same result everywhere.
 */
import { fbm, mulberry } from "./noise.ts";
import { besideValley, beyond, clamp01, crags, makeValleys, mix, smooth, summitHeight, type Cone, type Isle, type Peak, type ReliefPlan, type Valley } from "./relief.ts";
import type { MapGen } from "./types.ts";

type Line = Array<[number, number]>;

/** Small islands off the coast. */
const ISLETS: Record<MapGen["biome"], number> = { temperate: 3, arid: 2, alpine: 2, tropical: 6, archipelago: 0 };
/** How strongly rain cuts into the slopes. */
const RAIN: Record<MapGen["biome"], number> = { temperate: 0.03, arid: 0.02, alpine: 0.034, tropical: 0.04, archipelago: 0.03 };

export function makePlan3(gen: MapGen, width: number, height: number): ReliefPlan {
  const seed = gen.seed >>> 0;
  const biome = gen.biome;
  const r = mulberry((seed ^ 0x6d13c9b5) >>> 0);
  const size = Math.min(width, height);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const mountains = clamp01((gen.mountains ?? 0) / 100);
  const hills = clamp01((gen.hills ?? 0) / 100);
  const top = summitHeight(gen.relief ?? 0);
  const giant = beyond(gen.relief ?? 0);
  const count = width * height;
  const field = new Float64Array(count);
  const coast = new Float32Array(count);
  const wet = new Uint8Array(count);
  const single = biome === "archipelago";
  const alpine = biome === "alpine";

  const stretchX = 0.94 + r() * 0.14;
  const stretchY = 0.94 + r() * 0.14;
  const shore = 1.02 - (gen.water / 100) * 0.56;
  const valleys = makeValleys(size, cx, cy, mix(12, alpine ? 6.5 : 6, mountains), r);

  const isles: Isle[] = [];
  const ringOf = (n: number, near: number, small: number, more: number): void => {
    const start = r() * Math.PI * 2;
    for (let i = 0; i < n; i += 1) {
      const a = start + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5;
      const far = size * (near + r() * 0.05);
      isles.push({ x: cx + Math.cos(a) * far, y: cy + Math.sin(a) * far, r: size * (small + r() * more), top: 0.35 + r() * 0.4 });
    }
  };
  const shrink = 1.3 - gen.water / 170;
  if (single) {
    isles.push({ x: cx + (r() - 0.5) * size * 0.1, y: cy + (r() - 0.5) * size * 0.1, r: size * 0.245 * shrink, top: 1 });
    ringOf(6 + Math.floor(r() * 3), 0.345, 0.075 * shrink, 0.06 * shrink);
  } else ringOf(ISLETS[biome], Math.min(0.44, shore * 0.5 + 0.045), 0.02, 0.026);

  const cones: Cone[] = [];
  if (biome === "tropical") {
    const at = valleys[0]!.pts;
    const n = mountains > 0.72 ? 3 : mountains > 0.38 ? 2 : 1;
    for (let i = 0; i < n; i += 1) {
      const p = at[[12, 18, 9][i]!]!;
      const q = at[[13, 19, 10][i]!]!;
      const hand = i % 2 === 0 ? 1 : -1;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const off = size * (0.19 + r() * 0.03) * hand;
      cones.push({
        x: p[0] - ((q[1] - p[1]) / len) * off, y: p[1] + ((q[0] - p[0]) / len) * off,
        r: size * mix(0.16, 0.46, mountains) * (1 + giant * 0.2) * (i === 0 ? 1 : 0.72), top: i === 0 ? 1 : 0.5 + r() * 0.2, crater: i === 0 ? 0.15 : 0,
      });
    }
  } else if (single) for (const isle of isles) cones.push({ x: isle.x, y: isle.y, r: isle.r * mix(0.55, 1.15, mountains), top: isle.top, crater: isle === isles[0] ? 0.14 : 0 });

  const peaks: Peak[] = [];
  if (mountains > 0.02 && (alpine || biome === "temperate")) {
    const want = Math.max(1, Math.round((alpine ? 24 : 18) * mountains));
    for (let attempt = 0; attempt < 900 && peaks.length < want; attempt += 1) {
      const a = r() * Math.PI * 2;
      const far = Math.sqrt(r()) * size * (shore * 0.5 - (alpine ? 0.05 : 0.08));
      const p = { x: cx + Math.cos(a) * far, y: cy + Math.sin(a) * far };
      const big = peaks.length === 0;
      if (besideValley(valleys, p.x, p.y) < (big ? 13 : 7) - attempt * 0.005) continue;
      if (peaks.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < (alpine ? 9.5 : 11) - attempt * 0.004)) continue;
      peaks.push({
        ...p,
        r: size * (alpine ? 0.19 + r() * 0.07 : 0.15 + r() * 0.07) * (big ? 1.15 : 1) * (1 + giant * 0.45),
        top: big ? 1 : (alpine ? 0.46 : 0.34) + r() * 0.44,
        ribs: 3 + Math.floor(r() * 3),
        turn: r() * 6,
      });
    }
  }

  const ground = new Float64Array(count);
  let highest = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const edge = fbm(x, y, seed, 0.05) - 0.5;
      const bays = fbm(x, y, seed + 9, 0.12) - 0.5;
      let far = -99;
      if (!single) {
        const nx = Math.abs((x - cx) / (width * 0.5)) * stretchX;
        const ny = Math.abs((y - cy) / (height * 0.5)) * stretchY;
        // Between circle and square: the corners of the map become land too. Alps reach into the sea with deep bays.
        far = (shore + edge * (alpine ? 0.46 : 0.38) + bays * (biome === "tropical" ? 0.2 : 0.14) - Math.pow(Math.pow(nx, 2.5) + Math.pow(ny, 2.5), 0.4)) * size * 0.5;
      }
      for (const isle of isles) far = Math.max(far, isle.r * (0.94 + edge * 0.75 + bays * 0.3) - Math.hypot(x - isle.x, y - isle.y));
      // Always open sea around the island
      const qx = Math.abs(x - cx) / (width * 0.5);
      const qy = Math.abs(y - cy) / (height * 0.5);
      far = Math.min(far, (0.9 + bays * 0.1 - Math.pow(Math.pow(qx, 7) + Math.pow(qy, 7), 1 / 7)) * size * 0.5);
      coast[i] = far;
      if (far <= 0) continue;

      const beside = single ? 99 : besideValley(valleys, x, y);
      if (mountains > 0.02) {
        // Slightly bent lines: no slope runs dead straight
        const bx = x + (fbm(x, y, seed + 151, 0.09) - 0.5) * 7;
        const by = y + (fbm(x, y, seed + 157, 0.09) - 0.5) * 7;
        let rock = cones.length > 0 ? volcano(cones, bx, by, edge) * (single ? 1 : smooth(beside / 9))
          : biome === "arid" ? mesa(x, y, seed, mountains, beside)
            : massif(peaks, bx, by, x, y, seed, beside, alpine);
        rock *= smooth((far - 2) / (alpine ? 9 : biome === "arid" ? 5 : 10));
        highest = Math.max(highest, rock);
        field[i] = rock;
      }
      // Round hills outside the valleys; only the upper end of the slider sends them across the valley floor
      const open = single ? 1 : mix(0.06 + 0.5 * hills * hills, 1, smooth(beside / 7));
      const dome = smooth((fbm(x, y, seed + 411, 0.052) - 0.37) / 0.32) * (0.6 + fbm(x, y, seed + 77, 0.12) * 0.8);
      let hill = dome * 27 * Math.pow(hills, 1.3) * open * smooth((far - 1) / 7);
      if (biome === "arid") {
        // Dunes: long waves of sand, all from the same wind
        const wave = 0.5 + 0.5 * Math.sin(x * 0.52 + y * 0.3 + (fbm(x, y, seed + 887, 0.06) - 0.5) * 9);
        hill = hill * 0.55 + wave * wave * (0.5 + 4.5 * hills) * open * smooth((far - 3) / 6);
      }
      ground[i] = 0.3 + hill + (fbm(x, y, seed + 619, 0.19) - 0.5) * (0.3 + hills * 1.4) * open;
    }
  }

  const scale = highest > 0.04 ? top / highest : 0;
  for (let i = 0; i < count; i += 1) {
    if (coast[i]! <= 0) continue;
    const rock = field[i]! * scale;
    // Hills fade out under the mountains instead of adding up
    field[i] = Math.max(0.16, rock + ground[i]! * (1 - 0.8 * clamp01(rock / 14)));
  }
  washOut(field, coast, width, height, RAIN[biome], scale > 0 ? top : 0);
  let max = 0;
  const limit = 114 * (1 + giant);
  for (let i = 0; i < count; i += 1) {
    if (coast[i]! <= 0) {
      field[i] = 0;
      continue;
    }
    const h = biome === "arid" ? field[i]! : crags(field[i]!, i % width, (i / width) | 0, seed, alpine ? 0.85 : 0.5, 1 + giant);
    field[i] = Math.min(limit, Math.max(0.16, h));
  }
  pourWater3(gen, width, height, valleys, isles, field, coast, wet, r);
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
  slopeToWater(field, coast, wet, width, height);
  for (let i = 0; i < count; i += 1) if (wet[i] === 0 && field[i]! > max) max = field[i]!;
  return { width, height, field, coast, wet, top: max };
}

function volcano(cones: Cone[], x: number, y: number, edge: number): number {
  let rock = 0;
  for (const cone of cones) {
    const dx = x - cone.x;
    const dy = y - cone.y;
    const d = Math.hypot(dx, dy) / cone.r;
    if (d >= 1) continue;
    const ribs = Math.abs(Math.sin(Math.atan2(dy, dx) * 4.5 + edge * 7));
    let c = Math.pow(1 - d, 1.5) * (1 - (1 - ribs) * 0.3 * smooth(d * 3) * (1 - d * 0.5));
    if (d < cone.crater) c -= (cone.crater - d) * 1.1;
    rock = Math.max(rock, c * cone.top);
  }
  return rock;
}

/** Table mountains: flat tops, steep edges, wide steps, single rock towers in front of them. */
function mesa(x: number, y: number, seed: number, mountains: number, beside: number): number {
  const there = smooth((fbm(x, y, seed + 301, 0.021) - mix(0.72, 0.12, Math.sqrt(mountains))) / 0.15);
  const clear = smooth((beside - 2) / 4);
  const raw = there * clear * smooth((fbm(x, y, seed + 77, 0.052) - 0.36) / 0.3) * 1.05;
  const bands = 4;
  const band = Math.floor(raw * bands);
  const table = (band + smooth((raw * bands - band - 0.62) / 0.3)) / bands;
  const tower = smooth((fbm(x, y, seed + 331, 0.15) - 0.69) / 0.05) * clear * mountains * 0.5;
  return Math.max(table, tower);
}

function massif(peaks: Peak[], bx: number, by: number, x: number, y: number, seed: number, beside: number, alpine: boolean): number {
  let rock = 0;
  const bent = (fbm(x, y, seed + 201, 0.06) - 0.5) * 0.5;
  const sharp = alpine ? 1.9 : 1.45;
  for (const peak of peaks) {
    const dx = bx - peak.x;
    const dy = by - peak.y;
    const flat = Math.hypot(dx, dy) / peak.r;
    if (flat >= 1.3) continue;
    // Ridges run down from the summit, hollows between them
    const ribs = Math.abs(Math.sin(Math.atan2(dy, dx) * peak.ribs * 0.5 + peak.turn + bent * 5));
    const d = flat * (0.8 + (1 - ribs) * 0.4) + bent * 0.3 * smooth(flat * 3);
    if (d >= 1) continue;
    const up = alpine ? Math.pow(Math.max(0, 1 - d), sharp) : smooth(1 - d) * 0.55 + Math.pow(Math.max(0, 1 - d), sharp) * 0.45;
    const c = up * peak.top;
    const gap = Math.max(0.1 - Math.abs(rock - c), 0) / 0.1;
    rock = Math.max(rock, c) + gap * gap * 0.025;
  }
  // Valley walls rise steadily instead of cutting the mountain off
  const wall = beside * (alpine ? 0.075 : 0.06) + smooth(beside / 5) * 0.05;
  if (rock > wall) rock = wall + (rock - wall) * 0.5;
  // Small ridges and gullies
  const fine = 1 - Math.abs(fbm(x, y, seed + 517, 0.13) * 2 - 1);
  const edge = 1 - Math.abs(fbm(x, y, seed + 523, 0.24) * 2 - 1);
  return rock * (alpine ? 0.5 + fine * 0.45 + edge * 0.22 : 0.74 + fine * 0.24 + edge * 0.1);
}

const AROUND = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [1, 1, 1.4142]] as const;

/** Rain: every cell drains to its steepest neighbour; the more water comes together, the deeper it cuts. */
function washOut(field: Float64Array, coast: Float32Array, width: number, height: number, rain: number, top: number): void {
  const land: number[] = [];
  for (let i = 0; i < field.length; i += 1) {
    if (coast[i]! <= 0) {
      field[i] = 0;
      continue;
    }
    field[i] = Math.round(field[i]! * 256) / 256;
    land.push(i);
  }
  const to = new Int32Array(field.length);
  const way = new Float64Array(field.length);
  const water = new Float64Array(field.length);
  for (let round = 0; round < 4; round += 1) {
    land.sort((a, b) => field[b]! - field[a]! || a - b);
    water.fill(1);
    for (const i of land) {
      let steep = 0;
      to[i] = -1;
      for (const [dx, dy, d] of AROUND) {
        const j = i + dy * width + dx;
        const fall = (field[i]! - field[j]!) / d;
        if (fall <= steep) continue;
        steep = fall;
        to[i] = j;
        way[i] = d;
      }
      if (to[i]! >= 0) water[to[i]!]! += water[i]!;
    }
    for (let n = land.length - 1; n >= 0; n -= 1) {
      const i = land[n]!;
      if (to[i]! < 0) continue;
      const cut = (rain * Math.sqrt(Math.min(400, water[i]!) - 1)) / way[i]!;
      field[i] = (field[i]! + cut * field[to[i]!]!) / (1 + cut);
    }
  }
  // Gullies get sloping sides
  const sharp = Float64Array.from(field);
  let high = 0;
  for (const i of land) {
    let sum = 0;
    for (const [dx, dy, d] of AROUND) sum += d === 1 ? sharp[i + dy * width + dx]! * 2 : sharp[i + dy * width + dx]!;
    const mean = sum / 12;
    // Summits and ridges stay pointed
    field[i] = sharp[i]! + (mean - sharp[i]!) * (mean > sharp[i]! ? 0.45 : 0.16);
    if (field[i]! > high) high = field[i]!;
  }
  if (top <= 0 || high <= 0) return;
  // The summit keeps the height of the slider
  const lift = top / high - 1;
  for (const i of land) field[i]! *= 1 + lift * smooth((field[i]! / high) * 2);
}

function pourWater3(gen: MapGen, width: number, height: number, valleys: Valley[], isles: Isle[], field: Float64Array, coast: Float32Array, wet: Uint8Array, r: () => number): void {
  const single = gen.biome === "archipelago";
  const stamp = (x: number, y: number): void => {
    if (x > 0 && y > 0 && x < width - 1 && y < height - 1) wet[y * width + x] = 1;
  };
  const wide = gen.rivers > 62;

  /** A river along a line, winding. `part` of its length counted from the mouth. */
  const river = (pts: Line, swing: number, broad: boolean, part: number): void => {
    const phase = r() * 6;
    let along = 0;
    let px = NaN;
    let py = NaN;
    const first = 1 + Math.floor((1 - part) * (pts.length - 2));
    for (let i = first; i < pts.length; i += 1) {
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
        if (px === px && x !== px && y !== py) stamp(x, py); // No diagonal gaps
        stamp(x, y);
        const mouth = x >= 0 && y >= 0 && x < width && y < height && coast[y * width + x]! < 6;
        if (broad || mouth) stamp(x + Math.round(nx), y + Math.round(ny));
        if (mouth && broad) stamp(x - Math.round(nx), y - Math.round(ny));
        px = x;
        py = y;
      }
    }
  };

  const arms: Array<{ pts: Line; swing: number; broad: boolean }> = [];
  if (single) {
    // From the foot of the volcano in all directions down to the sea
    const main = isles[0]!;
    const start = r() * Math.PI * 2;
    for (let i = 0; i < 4; i += 1) {
      const a = start + (i * 2.4) + (r() - 0.5) * 0.5;
      const bend = (r() - 0.5) * 0.9;
      arms.push({ pts: Array.from({ length: 9 }, (_, n): [number, number] => {
        const far = main.r * (0.34 + n * 0.13);
        return [main.x + Math.cos(a + bend * n * 0.1) * far, main.y + Math.sin(a + bend * n * 0.1) * far];
      }), swing: 1.6, broad: wide });
    }
  } else {
    const main = valleys[0]!;
    const halves: Line[] = [main.pts.slice(14), main.pts.slice(0, 15).reverse()];
    if (r() < 0.5) halves.reverse();
    const swing = (v: Valley): number => Math.max(0.6, v.floor * 0.42);
    arms.push({ pts: halves[0]!, swing: swing(main), broad: wide }, { pts: valleys[1]!.pts, swing: swing(valleys[1]!), broad: false });
    arms.push({ pts: halves[1]!, swing: swing(main), broad: wide }, { pts: valleys[2]!.pts, swing: swing(valleys[2]!), broad: false });
  }
  // The slider makes one river after the other grow from the sea up into the land
  const total = (gen.rivers / 100) * arms.length;
  for (let i = 0; i < arms.length && total - i > 0.1; i += 1) river(arms[i]!.pts, arms[i]!.swing, arms[i]!.broad, Math.min(1, total - i));

  const lakes = Math.ceil(gen.lakes / 11);
  const lagoons = gen.biome === "tropical";
  let made = 0;
  for (let attempt = 0; attempt < 260 && made < lakes; attempt += 1) {
    let x: number;
    let y: number;
    let heading = r() * Math.PI;
    if (!single && !lagoons && attempt % 3 !== 2) {
      const valley = valleys[Math.floor(r() * valleys.length)]!;
      const at = 1 + Math.floor(r() * (valley.pts.length - 2));
      const p = valley.pts[at]!;
      const q = valley.pts[at + 1]!;
      heading = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const side = (r() - 0.5) * valley.floor * 1.5;
      x = p[0] - Math.sin(heading) * side;
      y = p[1] + Math.cos(heading) * side;
    } else {
      x = 8 + r() * (width - 16);
      y = 8 + r() * (height - 16);
    }
    const at = Math.round(y) * width + Math.round(x);
    const far = coast[at] ?? 0;
    if (far < (single || lagoons ? 4 : 7) || (lagoons && far > 15) || field[at]! > (single ? 18 : 8) || wet[at] === 1) continue;
    const a = (2 + r() * 1.6 + gen.lakes / 32) * (single ? 0.6 : 1);
    const b = a * (gen.biome === "alpine" ? 0.52 : 0.68);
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

/** Ground beside rivers and lakes rises in a bowl, not as a wall. */
function slopeToWater(field: Float64Array, coast: Float32Array, wet: Uint8Array, width: number, height: number): void {
  const reach = 6;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (wet[y * width + x] !== 1 || coast[y * width + x]! <= 0) continue;
      for (let dy = -reach; dy <= reach; dy += 1) {
        for (let dx = -reach; dx <= reach; dx += 1) {
          const i = (y + dy) * width + x + dx;
          if (x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height || field[i]! < 1.4) continue;
          const far = dx * dx + dy * dy;
          if (far > reach * reach) continue;
          const most = 0.6 + far * 0.9;
          if (field[i]! > most) field[i] = most;
        }
      }
    }
  }
}
