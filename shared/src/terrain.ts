import { DIRS, ROAD_FLAG, cellIndex, inBounds } from "./grid.ts";
import { fbm, hash2, mulberry, valueNoise } from "./noise.ts";
import { RELIEF_MAX, genKey, hasRelief, reliefPlan, reliefSnowLine } from "./relief.ts";
import { sameBytes } from "./sameBytes.ts";
import { ServiceKind, type BiomeId, type CityState, type MapGen } from "./types.ts";

export const TERRAIN_LAND = 0;
export const TERRAIN_WATER = 1;
export const TERRAIN_BEACH = 2;

export type { BiomeId, MapGen };
export { mulberry };
export { RELIEF_MAX, summitHeight } from "./relief.ts";

export interface MapGenOptions {
  seed?: number;
  biome?: BiomeId;
  water?: number;
  lakes?: number;
  forest?: number;
  rivers?: number;
  /** 3 = new islands (relief3.ts), 2 = finished show towns (relief.ts). Levels and old towns stay on the first one. */
  v?: 2 | 3;
  mountains?: number;
  relief?: number;
  hills?: number;
  snow?: number;
}

export interface BiomePreset {
  id: BiomeId;
  label: string;
  blurb: string;
  water: number;
  lakes: number;
  forest: number;
  rivers: number;
  /** Sliders of generator 2. Fixed: the show towns stand on these islands. */
  land: Sliders;
  /** Sliders of generator 3: where the "new island" screen starts. */
  isle: Sliders;
}

interface Sliders {
  water: number; lakes: number; forest: number; rivers: number; mountains: number; relief: number; hills: number; snow: number;
}

export const BIOMES: BiomePreset[] = [
  { id: "temperate", label: "Gemäßigt", blurb: "Bewaldete Mittelgebirge, breite Flusstäler, Wiesen und sonnige Buchten.", water: 40, lakes: 46, forest: 54, rivers: 60, land: { water: 34, lakes: 42, forest: 54, rivers: 58, mountains: 58, relief: 62, hills: 52, snow: 34 }, isle: { water: 34, lakes: 42, forest: 54, rivers: 55, mountains: 58, relief: 62, hills: 52, snow: 34 } },
  { id: "arid", label: "Trocken", blurb: "Rote Tafelberge mit steilen Kanten, weite Ebenen dazwischen und grüne Oasen am Fluss.", water: 52, lakes: 18, forest: 16, rivers: 28, land: { water: 38, lakes: 22, forest: 18, rivers: 30, mountains: 62, relief: 40, hills: 30, snow: 0 }, isle: { water: 36, lakes: 24, forest: 18, rivers: 30, mountains: 62, relief: 42, hills: 40, snow: 0 } },
  { id: "alpine", label: "Alpin", blurb: "Hohe Gipfel wie in der Schweiz: oben Fels und Schnee, darunter Nadelwald, in den grünen Tälern Platz für Orte an See und Fluss.", water: 38, lakes: 52, forest: 70, rivers: 76, land: { water: 26, lakes: 46, forest: 66, rivers: 66, mountains: 80, relief: 96, hills: 34, snow: 45 }, isle: { water: 28, lakes: 46, forest: 66, rivers: 60, mountains: 80, relief: 100, hills: 34, snow: 45 } },
  { id: "tropical", label: "Tropisch", blurb: "Ein Vulkan mit Krater, zerfurchte Dschungelhänge, Lagunen und heller Korallensand.", water: 38, lakes: 76, forest: 86, rivers: 52, land: { water: 38, lakes: 62, forest: 84, rivers: 48, mountains: 72, relief: 74, hills: 46, snow: 0 }, isle: { water: 38, lakes: 56, forest: 84, rivers: 48, mountains: 70, relief: 76, hills: 46, snow: 0 } },
  { id: "archipelago", label: "Archipel", blurb: "Eine große Insel und viele kleine drumherum, jede mit eigenem Hügel, dazwischen seichtes Meer.", water: 70, lakes: 24, forest: 44, rivers: 20, land: { water: 44, lakes: 18, forest: 46, rivers: 0, mountains: 62, relief: 58, hills: 40, snow: 0 }, isle: { water: 40, lakes: 35, forest: 46, rivers: 50, mountains: 62, relief: 58, hills: 45, snow: 0 } },
];

export function biomePreset(id: BiomeId): BiomePreset {
  return BIOMES.find((entry) => entry.id === id) ?? BIOMES[0];
}

export function resolveMapGen(opts: MapGenOptions = {}): MapGen {
  const biome = opts.biome && BIOMES.some((entry) => entry.id === opts.biome) ? opts.biome : "temperate";
  const preset = biomePreset(biome);
  if (opts.v === 2 || opts.v === 3) {
    const land = opts.v === 3 ? preset.isle : preset.land;
    return {
      seed: normalizeSeed(opts.seed),
      biome,
      v: opts.v,
      water: clamp(opts.water ?? land.water, 0, 100),
      lakes: clamp(opts.lakes ?? land.lakes, 0, 100),
      forest: clamp(opts.forest ?? land.forest, 0, 100),
      rivers: clamp(opts.rivers ?? land.rivers, 0, 100),
      mountains: clamp(opts.mountains ?? land.mountains, 0, 100),
      relief: clamp(opts.relief ?? land.relief, 0, RELIEF_MAX),
      hills: clamp(opts.hills ?? land.hills, 0, 100),
      snow: clamp(opts.snow ?? land.snow, 0, 100),
    };
  }
  return {
    seed: normalizeSeed(opts.seed),
    biome,
    water: clamp(opts.water ?? preset.water, 0, 100),
    lakes: clamp(opts.lakes ?? preset.lakes, 0, 100),
    forest: clamp(opts.forest ?? preset.forest, 0, 100),
    rivers: clamp(opts.rivers ?? preset.rivers, 0, 100),
  };
}

export function normalizeSeed(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return ((Math.random() * 0x100000000) >>> 0) || 1;
  return (n >>> 0) || 1;
}

export function randomSeed(): number {
  return ((Math.random() * 0x100000000) >>> 0) || 1;
}

export interface MountainPeak {
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
  height: number;
}

export interface MountainMassif {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
  peakHeight: number;
  peaks: MountainPeak[];
}

function smoothMax(a: number, b: number, k = 4.5): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

/**
 * 0.211.2: Deterministic multi-peak alpine massif for every generated island.
 * Builds a dramatic main summit plus 3 varied secondary peaks, connecting ridges,
 * glacial bowls, and long smooth ski/snowboard flanks down into the valley.
 */
export function islandMountainMassif(city: Pick<CityState, "width" | "height" | "gen">): MountainMassif {
  const seed = (city.gen?.seed ?? 1) >>> 0;
  const biome = city.gen?.biome ?? "temperate";
  const r = mulberry((seed ^ 0x51f2a9c3) >>> 0);
  const quadrantAngle = r() * Math.PI * 2;
  const scale = Math.min(city.width, city.height);
  const offsetDist = (0.21 + r() * 0.05) * scale;
  const cx = Math.max(city.width * 0.23, Math.min(city.width * 0.77, city.width * 0.5 + Math.cos(quadrantAngle) * offsetDist));
  const cy = Math.max(city.height * 0.23, Math.min(city.height * 0.77, city.height * 0.5 + Math.sin(quadrantAngle) * offsetDist));
  const rx = scale * (0.25 + r() * 0.04);
  const ry = scale * (0.21 + r() * 0.04);
  const angle = quadrantAngle + (r() - 0.5) * 0.9;
  const peakHeight =
    biome === "alpine"
      ? 44 + r() * 7
      : biome === "temperate"
        ? 42 + r() * 7
        : biome === "arid"
          ? 38 + r() * 6
          : biome === "tropical"
            ? 38 + r() * 6
            : 37 + r() * 6;

  const clampX = (v: number) => Math.max(city.width * 0.14, Math.min(city.width * 0.86, v));
  const clampY = (v: number) => Math.max(city.height * 0.14, Math.min(city.height * 0.86, v));

  // Secondary peak 1: strong ridge-line partner peak (72-82% of main summit)
  const a1 = angle + (r() - 0.5) * 0.35;
  const d1 = rx * (0.36 + r() * 0.09);
  const p1: MountainPeak = {
    x: clampX(cx + Math.cos(a1) * d1),
    y: clampY(cy + Math.sin(a1) * d1),
    rx: rx * (0.62 + r() * 0.08),
    ry: ry * (0.56 + r() * 0.08),
    angle: a1 + (r() - 0.5) * 0.4,
    height: peakHeight * (0.72 + r() * 0.1),
  };

  // Secondary peak 2: opposite angled wing peak forming a glacial ski bowl (58-69%)
  const a2 = angle + 2.35 + r() * 0.45;
  const d2 = rx * (0.35 + r() * 0.09);
  const p2: MountainPeak = {
    x: clampX(cx + Math.cos(a2) * d2),
    y: clampY(cy + Math.sin(a2) * d2),
    rx: rx * (0.56 + r() * 0.08),
    ry: ry * (0.52 + r() * 0.08),
    angle: a2 + (r() - 0.5) * 0.4,
    height: peakHeight * (0.58 + r() * 0.11),
  };

  // Shoulder peak 3: gentler sub-peak on the valley flank for varied intermediate runs (41-52%)
  const a3 = angle - 1.45 - r() * 0.45;
  const d3 = ry * (0.42 + r() * 0.1);
  const p3: MountainPeak = {
    x: clampX(cx + Math.cos(a3) * d3),
    y: clampY(cy + Math.sin(a3) * d3),
    rx: rx * (0.5 + r() * 0.08),
    ry: ry * (0.48 + r() * 0.08),
    angle: a3 + (r() - 0.5) * 0.5,
    height: peakHeight * (0.41 + r() * 0.11),
  };

  const mainPeak: MountainPeak = { x: cx, y: cy, rx: rx * 0.88, ry: ry * 0.84, angle, height: peakHeight };
  return { cx, cy, rx, ry, angle, peakHeight, peaks: [mainPeak, p1, p2, p3] };
}

function peakContribution(p: MountainPeak, x: number, y: number, warp: number): number {
  const dx = x - p.x;
  const dy = y - p.y;
  const ca = Math.cos(p.angle);
  const sa = Math.sin(p.angle);
  const lx = (dx * ca + dy * sa) / p.rx;
  const ly = (-dx * sa + dy * ca) / p.ry;
  const dist = Math.sqrt(lx * lx + ly * ly);
  if (dist >= 1.24) return 0;
  const d = Math.max(0, dist + warp * 0.85);
  if (d >= 1.12) return 0;
  const norm = Math.max(0, 1 - d / 1.12);
  // Smooth, long skiable lower/mid flanks + crisp sculpted alpine peak crest (no flat cap!)
  const skiFlank = Math.pow(norm, 1.55) * 0.54;
  const alpinePeak = Math.pow(norm, 2.55) * 0.48;
  return (skiFlank + alpinePeak) * p.height;
}

function ridgeSegmentContribution(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  ridgeHeight: number,
  halfWidth: number,
  x: number,
  y: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  if (len2 < 1e-4) return 0;
  const t = Math.max(0, Math.min(1, ((x - ax) * abx + (y - ay) * aby) / len2));
  const px = ax + abx * t;
  const py = ay + aby * t;
  const d = Math.hypot(x - px, y - py) / halfWidth;
  if (d >= 1) return 0;
  const saddle = 1 - Math.sin(t * Math.PI) * 0.22;
  return Math.pow(1 - d, 1.9) * ridgeHeight * saddle;
}

function massifElevationAt(city: CityState, x: number, y: number): number {
  if (!city.gen) return 0;
  const m = islandMountainMassif(city);
  // Quick bounding-box reject for lowland cells far from the massif
  const maxSpan = Math.max(m.rx, m.ry) * 1.85;
  if (Math.abs(x - m.cx) > maxSpan || Math.abs(y - m.cy) > maxSpan) return 0;

  const seed = city.gen.seed >>> 0;
  const warp = (fbm(x, y, seed + 913, 0.042) - 0.5) * 0.22;

  let h = 0;
  for (let i = 0; i < m.peaks.length; i += 1) {
    const ph = peakContribution(m.peaks[i]!, x, y, warp);
    if (ph > 0) h = h > 0 ? smoothMax(h, ph, 4.2) : ph;
  }
  if (h <= 0.02) return 0;

  // Natural connecting alpine saddles / ridge crests between main summit & secondary peaks
  const main = m.peaks[0]!;
  const p1 = m.peaks[1]!;
  const p2 = m.peaks[2]!;
  const r1 = ridgeSegmentContribution(main.x, main.y, p1.x, p1.y, p1.height * 0.68, Math.min(m.rx, m.ry) * 0.42, x, y);
  const r2 = ridgeSegmentContribution(main.x, main.y, p2.x, p2.y, p2.height * 0.62, Math.min(m.rx, m.ry) * 0.38, x, y);
  if (r1 > 0) h = smoothMax(h, r1, 3.8);
  if (r2 > 0) h = smoothMax(h, r2, 3.8);

  // Subtle alpine rock-rib & cirque texture scaled gently by altitude (never jagged, always skiable)
  const ridgeNoise = 1 - Math.abs(fbm(x, y, seed + 1307, 0.062) * 2 - 1);
  const altRatio = Math.min(1, h / m.peakHeight);
  const ribDelta = Math.pow(altRatio, 1.15) * (ridgeNoise - 0.46) * (m.peakHeight * 0.14);
  return Math.max(0, h + ribDelta);
}

/** Fill city.terrain from options; stores city.gen and resets rng to seed. */
export function pourTerrain(city: CityState, opts: MapGenOptions = {}): void {
  const gen = resolveMapGen(opts);
  city.gen = gen;
  city.terrain.fill(0);
  if (hasRelief(gen)) {
    const plan = reliefPlan(gen, city.width, city.height);
    for (let i = 0; i < city.terrain.length; i += 1) if (plan.coast[i]! <= 0 || plan.wet[i] === 1) city.terrain[i] = TERRAIN_WATER;
    ensureBeaches(city);
    city.rng = gen.seed >>> 0;
    return;
  }
  const random = mulberry(gen.seed);

  if (gen.biome === "archipelago") carveArchipelago(city, gen, random);
  else carveContinent(city, gen, random);

  const riverBudget = gen.rivers < 18 ? 0 : gen.rivers < 45 ? 1 : gen.rivers < 75 ? 1 + (random() < 0.55 ? 1 : 0) : 2 + (random() < 0.4 ? 1 : 0);
  for (let index = 0; index < riverBudget; index += 1) carveRiver(city, random, gen);

  const lakeTries = Math.max(0, Math.round(gen.lakes / 14));
  for (let index = 0; index < lakeTries; index += 1) {
    if (random() < 0.35 + gen.lakes / 140) carveLake(city, random, gen);
  }

  if (gen.biome === "tropical") carveWetlands(city, gen, random);
  if (gen.biome === "arid") etchAridSpots(city, gen, random);

  // Soft coastal bays after rivers/lakes for organic edges.
  if (gen.biome !== "arid") etchBays(city, gen, random);

  // 0.211.2: Guarantee the multi-peak alpine massif footprint stays solid land for long ski runs.
  const massif = islandMountainMassif(city);
  for (const pk of massif.peaks) {
    const prx = pk.rx * 0.74;
    const pry = pk.ry * 0.74;
    const pRad = Math.max(prx, pry);
    const minMx = Math.max(3, Math.floor(pk.x - pRad));
    const maxMx = Math.min(city.width - 4, Math.ceil(pk.x + pRad));
    const minMy = Math.max(3, Math.floor(pk.y - pRad));
    const maxMy = Math.min(city.height - 4, Math.ceil(pk.y + pRad));
    for (let my = minMy; my <= maxMy; my += 1) {
      for (let mx = minMx; mx <= maxMx; mx += 1) {
        const mdx = (mx - pk.x) / prx;
        const mdy = (my - pk.y) / pry;
        if (mdx * mdx + mdy * mdy <= 1.0) {
          city.terrain[cellIndex(city, mx, my)] = TERRAIN_LAND;
        }
      }
    }
  }

  ensureBeaches(city);
  city.rng = gen.seed >>> 0;
}

function carveContinent(city: CityState, gen: MapGen, random: () => number): void {
  const cx = (city.width - 1) / 2;
  const cy = (city.height - 1) / 2;
  // High water → smaller landmass.
  const shore = 0.78 - (gen.water / 100) * 0.4;
  const stretchX = 0.92 + random() * 0.22;
  const stretchY = 0.92 + random() * 0.22;
  for (let y = 0; y < city.height; y += 1) {
    for (let x = 0; x < city.width; x += 1) {
      const nx = ((x - cx) / (city.width * 0.5)) * stretchX;
      const ny = ((y - cy) / (city.height * 0.5)) * stretchY;
      const radial = Math.sqrt(nx * nx + ny * ny);
      const noise = fbm(x, y, gen.seed, gen.biome === "alpine" ? 0.11 : 0.09);
      const ridge = gen.biome === "alpine" ? Math.abs(noise - 0.5) * 0.55 : 0;
      const edge = shore + (noise - 0.5) * 0.38 - ridge;
      if (radial > edge) city.terrain[cellIndex(city, x, y)] = 1;
    }
  }
}

function carveArchipelago(city: CityState, gen: MapGen, random: () => number): void {
  const islands = 3 + Math.floor(random() * 3);
  const massif = islandMountainMassif(city);
  const centers: { x: number; y: number; r: number }[] = [
    { x: massif.cx, y: massif.cy, r: 0.34 * (1.15 - gen.water / 260) },
    { x: city.width - massif.cx, y: city.height - massif.cy, r: 0.28 * (1.15 - gen.water / 240) },
  ];
  for (let index = 0; index < islands; index += 1) {
    centers.push({
      x: Math.round(city.width * 0.12) + random() * (city.width * 0.76),
      y: Math.round(city.height * 0.12) + random() * (city.height * 0.76),
      r: (0.16 + random() * 0.14) * (1.15 - gen.water / 220),
    });
  }
  // Start as ocean, raise land near nuclei.
  city.terrain.fill(1);
  for (let y = 0; y < city.height; y += 1) {
    for (let x = 0; x < city.width; x += 1) {
      const noise = fbm(x, y, gen.seed + 9, 0.1);
      let land = false;
      for (const island of centers) {
        const nx = (x - island.x) / (city.width * island.r);
        const ny = (y - island.y) / (city.height * island.r);
        if (nx * nx + ny * ny < 0.85 + (noise - 0.5) * 0.55) land = true;
      }
      if (land && noise > 0.28) city.terrain[cellIndex(city, x, y)] = 0;
    }
  }
}

function carveRiver(city: CityState, random: () => number, gen: MapGen): void {
  let x = city.width * (0.35 + random() * 0.3);
  let y = city.height * (0.35 + random() * 0.3);
  // Prefer starting inland on higher ground.
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const sx = Math.round(10 + random() * (city.width - 20));
    const sy = Math.round(10 + random() * (city.height - 20));
    if (!isWaterCell(city, sx, sy)) {
      x = sx;
      y = sy;
      break;
    }
  }
  // Flow generally outward toward the coast with gentle organic meandering.
  const outAngle = Math.atan2(y - city.height * 0.5, x - city.width * 0.5) + (random() - 0.5) * 1.4;
  let heading = outAngle;
  const meanderFreq = 0.14 + random() * 0.1;
  const meanderPhase = random() * Math.PI * 2;
  const meanderAmp = gen.biome === "alpine" ? 0.36 : 0.28;
  const steps = Math.round(city.width * (0.62 + gen.rivers / 165));
  const wide = gen.rivers > 65 && random() < 0.5;
  let prevX = Math.round(x);
  let prevY = Math.round(y);
  for (let step = 0; step < steps; step += 1) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (!inBounds(city, ix, iy)) break;
    // Avoid diagonal pinches by bridging orthogonal step when both axes advance.
    if (step > 0 && ix !== prevX && iy !== prevY) {
      stampWater(city, ix, prevY, 0);
    }
    stampWater(city, ix, iy, 0);
    // Natural gentle widening along river normal (and slight estuary widening near the end).
    const progress = step / Math.max(1, steps - 1);
    const nx = -Math.sin(heading);
    const ny = Math.cos(heading);
    if (wide || progress > 0.72) {
      const side = (step & 1) === 0 ? 1 : -1;
      stampWater(city, Math.round(ix + nx * side), Math.round(iy + ny * side), 0);
    }
    if (progress > 0.86) {
      stampWater(city, Math.round(ix - nx), Math.round(iy - ny), 0);
    }
    prevX = ix;
    prevY = iy;
    const bend = Math.sin(step * meanderFreq + meanderPhase) * meanderAmp * 0.32 + (random() - 0.5) * 0.24;
    heading += bend;
    x += Math.cos(heading) * 0.82;
    y += Math.sin(heading) * 0.82;
  }
}

function carveLake(city: CityState, random: () => number, gen: MapGen): void {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const cx = 8 + Math.floor(random() * (city.width - 16));
    const cy = 8 + Math.floor(random() * (city.height - 16));
    if (isWaterCell(city, cx, cy)) continue;
    const radius = 2 + Math.floor(random() * (2 + gen.lakes / 40));
    for (let dy = -radius - 1; dy <= radius + 1; dy += 1) {
      for (let dx = -radius - 1; dx <= radius + 1; dx += 1) {
        const wobble = (fbm(cx + dx, cy + dy, gen.seed + 44, 0.2) - 0.5) * 1.4;
        if (dx * dx + dy * dy <= (radius + wobble) * (radius + wobble)) stampWater(city, cx + dx, cy + dy, 0);
      }
    }
    return;
  }
}

function carveWetlands(city: CityState, gen: MapGen, random: () => number): void {
  const pools = 2 + Math.floor(gen.lakes / 30);
  for (let index = 0; index < pools; index += 1) {
    const cx = 10 + Math.floor(random() * (city.width - 20));
    const cy = 10 + Math.floor(random() * (city.height - 20));
    if (isWaterCell(city, cx, cy)) continue;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        if (Math.abs(dx) + Math.abs(dy) > 3) continue;
        if (random() < 0.55) stampWater(city, cx + dx, cy + dy, 0);
      }
    }
  }
}

function etchAridSpots(city: CityState, gen: MapGen, random: () => number): void {
  // Fill small inland puddles — deserts keep rare oases only.
  for (let y = 2; y < city.height - 2; y += 1) {
    for (let x = 2; x < city.width - 2; x += 1) {
      if (!isWaterCell(city, x, y)) continue;
      let land = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          if (!isWaterCell(city, x + dx, y + dy)) land += 1;
        }
      }
      if (land >= 6 && random() > gen.lakes / 180) city.terrain[cellIndex(city, x, y)] = 0;
    }
  }
}

function etchBays(city: CityState, gen: MapGen, random: () => number): void {
  const bites = 4 + Math.floor(random() * 5) + Math.floor(gen.water / 35);
  for (let index = 0; index < bites; index += 1) {
    const cx = Math.floor(random() * city.width);
    const cy = Math.floor(random() * city.height);
    if (!isWaterCell(city, cx, cy)) continue;
    const radius = 1 + Math.floor(random() * 3);
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(city, nx, ny)) continue;
        // Nibble land next to water for fjord/bay feel.
        if (!isWaterCell(city, nx, ny) && random() < 0.55) city.terrain[cellIndex(city, nx, ny)] = 1;
      }
    }
  }
}

function stampWater(city: CityState, x: number, y: number, extra: number): void {
  for (let dy = -extra; dy <= extra; dy += 1) {
    for (let dx = -extra; dx <= extra; dx += 1) {
      if (!inBounds(city, x + dx, y + dy)) continue;
      city.terrain[cellIndex(city, x + dx, y + dy)] = 1;
    }
  }
}

function isWaterCell(city: CityState, x: number, y: number): boolean {
  if (!inBounds(city, x, y)) return true;
  return city.terrain[cellIndex(city, x, y)] === TERRAIN_WATER;
}

export function isBeach(city: CityState, index: number): boolean {
  return index >= 0 && index < city.terrain.length && city.terrain[index] === TERRAIN_BEACH;
}

type OceanMemo = { land: Uint8Array; ocean: Uint8Array };
const oceanMemo = new WeakMap<object, OceanMemo>();

/**
 * Water connected to the map edge (sea), not inland lakes.
 * Remembered per terrain and only searched again once a cell has really changed: callers ask for single cells.
 * The result is shared, so never write into it.
 */
export function oceanMask(city: CityState): Uint8Array {
  const { terrain, width, height } = city;
  const known = oceanMemo.get(terrain);
  // Nothing changes during a draw pass: one look at the cells is enough
  if (known && stillCity === city && stillOcean === known.ocean) return known.ocean;
  if (known && known.ocean.length === width * height && sameCells(known.land, terrain)) return stillCity === city ? (stillOcean = known.ocean) : known.ocean;
  const ocean = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let tail = 0;
  const enqueue = (index: number): void => {
    if (ocean[index] || terrain[index] !== TERRAIN_WATER) return;
    ocean[index] = 1;
    queue[tail++] = index;
  };
  const last = width * (height - 1);
  for (let x = 0; x < width; x += 1) {
    enqueue(x);
    enqueue(last + x);
  }
  for (let y = 0; y < height; y += 1) {
    enqueue(y * width);
    enqueue(y * width + width - 1);
  }
  for (let head = 0; head < tail; head += 1) {
    const index = queue[head]!;
    const x = index % width;
    if (x > 0) enqueue(index - 1);
    if (x < width - 1) enqueue(index + 1);
    if (index >= width) enqueue(index - width);
    if (index < last) enqueue(index + width);
  }
  oceanMemo.set(terrain, { land: Uint8Array.from(terrain), ocean });
  return ocean;
}

function sameCells(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/** Unit step from a land cell toward adjacent water (grid axes). */
export function waterDir(city: CityState, x: number, y: number): { dx: number; dy: number } {
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(city, nx, ny) || city.terrain[cellIndex(city, nx, ny)] === TERRAIN_WATER) {
      return { dx: dir.dx, dy: dir.dy };
    }
  }
  return { dx: 0, dy: 1 };
}

export function adjacentToOcean(city: CityState, index: number, ocean?: Uint8Array): boolean {
  const mask = ocean ?? oceanMask(city);
  const x = index % city.width;
  const y = (index / city.width) | 0;
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(city, nx, ny)) continue;
    if (mask[cellIndex(city, nx, ny)]) return true;
  }
  return false;
}

/** Land or sand with an orthogonal edge on the open sea. */
export function isCoastalLand(city: CityState, index: number, ocean?: Uint8Array): boolean {
  if (index < 0 || index >= city.terrain.length) return false;
  if (city.terrain[index] === TERRAIN_WATER) return false;
  return adjacentToOcean(city, index, ocean);
}

/**
 * Old packed cities (stride 8/9) stored no water. Paint a sea ring on empty
 * edge cells so a harbor can still sit on a coast, then refresh beaches.
 */
export function restoreMissingCoast(city: CityState): boolean {
  for (let index = 0; index < city.terrain.length; index += 1) {
    if (city.terrain[index] === TERRAIN_WATER) {
      ensureBeaches(city);
      return false;
    }
  }
  if (city.gen) {
    ensureBeaches(city);
    return false;
  }
  const ring = 3;
  for (let y = 0; y < city.height; y += 1) {
    for (let x = 0; x < city.width; x += 1) {
      if (x >= ring && y >= ring && x < city.width - ring && y < city.height - ring) continue;
      const index = cellIndex(city, x, y);
      if (city.levels[index] > 0 || city.zones[index] !== 0) continue;
      if (city.services[index] !== ServiceKind.None && city.services[index] !== ServiceKind.Lamp) continue;
      if ((city.roads[index] & ROAD_FLAG) !== 0) continue;
      city.terrain[index] = TERRAIN_WATER;
    }
  }
  ensureBeaches(city);
  return true;
}

function beachBlocked(city: CityState, index: number): boolean {
  if (city.levels[index] > 0 || city.zones[index] !== 0) return true;
  const service = city.services[index];
  return service !== ServiceKind.None && service !== ServiceKind.Harbor && service !== ServiceKind.Lamp;
}

/** Paint empty coastal land as Strand. Occupied cells, old buildings and reclaimed landfill stay buildable land. */
export function ensureBeaches(city: CityState): void {
  const ocean = oceanMask(city);
  for (let index = 0; index < city.terrain.length; index += 1) {
    if (city.terrain[index] === TERRAIN_WATER) continue;
    const reclaimed = isReclaimed(city, index);
    const coastal = adjacentToOcean(city, index, ocean);
    if (city.terrain[index] === TERRAIN_BEACH) {
      if (reclaimed || (!coastal && city.services[index] !== ServiceKind.Harbor)) city.terrain[index] = TERRAIN_LAND;
      continue;
    }
    if (coastal && !reclaimed && !beachBlocked(city, index)) city.terrain[index] = TERRAIN_BEACH;
  }
}

/** Building on the sand makes it building ground; once the last thing on it is gone the beach comes back. */
export function settleShore(city: CityState, cells: readonly number[]): void {
  for (const index of cells) {
    const kind = city.terrain[index];
    if (kind === TERRAIN_BEACH) {
      if (beachBlocked(city, index)) city.terrain[index] = TERRAIN_LAND;
    } else if (kind === TERRAIN_LAND && !beachBlocked(city, index) && !isReclaimed(city, index) && adjacentToOcean(city, index)) {
      city.terrain[index] = TERRAIN_BEACH;
    }
  }
}

/** Manual flatten flag in city.sculpt. */
export const SCULPT_FLAT = 0b1;
/** Raise steps stored in bits 1–3 (0–7). */
export const SCULPT_RAISE_SHIFT = 1;
export const SCULPT_RAISE_MASK = 0b1110;
export const SCULPT_RAISE_MAX = 7;
/** Natural shore pier / rustic wooden bridge cleared by bulldoze or building (bit 4). */
export const SCULPT_CLEARED = 0b10000;
/** 0.191: Cell reclaimed from water via Aufschütten (bit 5); stays buildable land even at the ocean edge. */
export const SCULPT_RECLAIMED = 0b100000;
/**
 * New land piled up with a terrain brush (bit 6, together with the two above). Its whole height is in the terrain deltas,
 * the ground below still counts as water, so the hills beside it stay exactly as they were.
 */
export const SCULPT_SHAPED = 0b1000000;
/** World units per raise step. */
export const SCULPT_RAISE_STEP = 1.45;

export function sculptRaise(value: number): number {
  return (value & SCULPT_RAISE_MASK) >> SCULPT_RAISE_SHIFT;
}

export function sculptIsFlat(value: number): boolean {
  return (value & SCULPT_FLAT) !== 0;
}

export function isNatureCleared(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.sculpt.length) return false;
  return ((city.sculpt[index] ?? 0) & SCULPT_CLEARED) !== 0;
}

export function isReclaimed(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.sculpt.length) return false;
  return ((city.sculpt[index] ?? 0) & SCULPT_RECLAIMED) !== 0;
}

export function cellFlattened(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.roads.length) return false;
  if ((city.sculpt[index] ?? 0) & SCULPT_FLAT) return true;
  if ((city.roads[index] & ROAD_FLAG) !== 0) return true;
  if (city.levels[index] > 0) return true;
  const service = city.services[index];
  return (
    service !== ServiceKind.None &&
    service !== ServiceKind.Lamp &&
    service !== ServiceKind.SnowCannon &&
    service !== ServiceKind.FunparkKicker &&
    service !== ServiceKind.FunparkRail &&
    service !== ServiceKind.FunparkBox &&
    service !== ServiceKind.FunparkPipe
  );
}

function touchesWater(city: CityState, x: number, y: number): boolean {
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(city, nx, ny) || sunk(city, cellIndex(city, nx, ny))) return true;
  }
  return false;
}

/** Generator 2: the planned height, pulled down to the water over the last three cells. */
function reliefHill(city: CityState, x: number, y: number, index: number): number {
  const planned = reliefPlan(city.gen!, city.width, city.height).field[index]!;
  if (city.terrain[index] === TERRAIN_BEACH) return 0.08 + Math.min(0.14, planned * 0.03);
  // Filled-up sea has no planned height
  const land = Math.max(0.24, planned);
  const inland = waterDistance(city, x, y);
  if (inland <= 1) return touchesWater(city, x, y) ? Math.min(0.55, 0.12 + land * 0.12) : land * 0.3;
  return inland === 2 ? Math.min(land, 0.3 + land * 0.42) : inland === 3 ? Math.min(land, 0.3 + land * 0.78) : land;
}

/** Raw hill height in world units. Old saves without gen stay flat. */
function computeHill(city: CityState, x: number, y: number, index: number, inland: number): number {
  if (!city.gen) return 0;
  const seed = city.gen.seed >>> 0;
  const biome = city.gen.biome;
  const roll = fbm(x, y, seed + 411, 0.022);
  const n = fbm(x, y, seed + 77, 0.048);
  const ridgeRaw = fbm(x, y, seed + 201, 0.088);
  const ridge = 1 - Math.abs(ridgeRaw * 2 - 1);
  const micro = (fbm(x, y, seed + 619, 0.19) - 0.5) * 0.52;
  const coastRamp = 0.12 + Math.min(1, inland / 5.5) * 1.68;

  let height = 0;
  if (biome === "alpine") {
    const peak = Math.max(0, (n - 0.14) * 6.8 + Math.pow(ridge, 1.5) * 5.2 + (roll - 0.34) * 8.4);
    height = ((peak * coastRamp + Math.max(0, inland - 2) * 0.52) * 1.24) * 0.62 + micro * 1.05;
    // 0.209: Dramatic high alpine summits while keeping valley floors & coasts buildable
    if (height > 5.2) height += Math.pow(height - 5.2, 1.38) * 0.85;
  } else if (biome === "arid") {
    const rawMesa = Math.max(0, (n - 0.18) * 5.8 + (ridge - 0.42) * 3.6 + (roll - 0.36) * 7.2) * coastRamp;
    // Soft stepped sandstone plateaus / canyon terraces
    const step = 1.65;
    const band = Math.floor(rawMesa / step);
    const frac = (rawMesa - band * step) / step;
    const terraced = (band + smoothstep(0.32, 0.72, frac)) * step;
    const dune = (valueNoise(x * 0.14, y * 0.07, seed + 887) - 0.5) * 0.45;
    height = (terraced * 0.86 + Math.max(0, inland - 2) * 0.28) * 0.64 + dune + micro * 0.5;
    if (height > 6.2) height += Math.pow(height - 6.2, 1.25) * 0.55;
  } else if (biome === "tropical") {
    const mound = Math.max(0, (n - 0.16) * 6.2 + ridge * 3.4 + (roll - 0.4) * 7.4);
    height = (mound * coastRamp * 0.88 + Math.max(0, inland - 2) * 0.32) * 0.58 + micro * 0.75;
    if (height > 6.2) height += Math.pow(height - 6.2, 1.25) * 0.55;
  } else if (biome === "archipelago") {
    const dome = Math.max(0, (n - 0.14) * 5.6 + ridge * 2.8 + (roll - 0.36) * 6.4);
    height = (dome * (0.14 + Math.min(1, inland / 4.2) * 1.45) + Math.max(0, inland - 1) * 0.26) * 0.58 + micro * 0.7;
    if (height > 6.2) height += Math.pow(height - 6.2, 1.25) * 0.55;
  } else {
    const lift = Math.max(0, (n - 0.12) * 6.8 + (ridge - 0.32) * 3.9 + (roll - 0.36) * 8.2);
    height = (lift * coastRamp + Math.max(0, inland - 2) * 0.38) * 0.56 + micro * 0.9;
    // 0.209: Real mountains on high inland ridges while keeping wide green lowlands
    if (height > 5.6) height += Math.pow(height - 5.6, 1.32) * 0.72;
  }

  // 0.211: Blend guaranteed mountain massif with natural biome terrain (smoothly tapers near water)
  const massifH = massifElevationAt(city, x, y) * Math.min(1, inland / 3.5);
  height = Math.max(height, massifH) + Math.min(height, massifH) * 0.22;

  if (city.terrain[index] === TERRAIN_BEACH) height = 0.05 + n * 0.14 + Math.max(0, micro * 0.18);
  else if (touchesWater(city, x, y)) height = Math.max(0.06, height * 0.16 + Math.max(0, micro * 0.2));
  return Math.max(0, Math.min(66.0, height));
}

/**
 * The hill of an inland cell only depends on seed, biome, map size and its distance to water, but costs a lot of
 * noise. One rebuild asks for the same cells hundreds of thousands of times, so remember it per island. The water
 * distance is part of the lookup: filling up water or digging gives a fresh value without any invalidation.
 * Beach and shore cells also depend on their neighbours and are always computed.
 */
interface HillCache { key: string; inland: Uint8Array; hill: Float64Array }
const hillCaches: HillCache[] = [];
let hillSeed = -1;
let hillBiome = "";
let hillWidth = 0;
let hillHeight = 0;
let hillCurrent: HillCache | null = null;

function hillCacheFor(city: CityState): HillCache {
  const seed = city.gen!.seed >>> 0;
  const biome = city.gen!.biome;
  if (hillCurrent && hillSeed === seed && hillBiome === biome && hillWidth === city.width && hillHeight === city.height) return hillCurrent;
  const key = `${seed}:${biome}:${city.width}x${city.height}`;
  let cache = hillCaches.find((entry) => entry.key === key);
  if (!cache) {
    const size = city.width * city.height;
    cache = { key, inland: new Uint8Array(size), hill: new Float64Array(size) };
    hillCaches.unshift(cache);
    hillCaches.length = Math.min(hillCaches.length, 6);
  }
  hillSeed = seed;
  hillBiome = biome;
  hillWidth = city.width;
  hillHeight = city.height;
  hillCurrent = cache;
  return cache;
}

/** Water, or land a brush has piled up on it. */
function sunk(city: CityState, index: number): boolean {
  return city.terrain[index] === TERRAIN_WATER || ((city.sculpt[index] ?? 0) & SCULPT_SHAPED) !== 0;
}

export function rawHill(city: CityState, x: number, y: number): number {
  if (!city.gen || !inBounds(city, x, y)) return 0;
  const index = cellIndex(city, x, y);
  if (sunk(city, index)) return -0.14;
  if (hasRelief(city.gen)) return reliefHill(city, x, y, index);
  const inland = waterDistance(city, x, y);
  if (inland < 2 || city.terrain[index] === TERRAIN_BEACH) return computeHill(city, x, y, index, inland);
  const cache = hillCacheFor(city);
  if (cache.inland[index] === inland) return cache.hill[index]!;
  const hill = computeHill(city, x, y, index, inland);
  cache.inland[index] = inland;
  cache.hill[index] = hill;
  return hill;
}

const WATER_SCAN_RADIUS = 14;

/** Steps to the nearest water or map edge along the eight directions (nearest ring first), 10 when none is close. */
function waterDistance(city: CityState, x: number, y: number): number {
  const { width, height } = city;
  // Every direction leaves the map at the latest here, so no bounds test is needed inside the loop.
  const edge = Math.min(x + 1, width - x, y + 1, height - y);
  const last = Math.min(WATER_SCAN_RADIUS, edge - 1);
  const at = y * width + x;
  for (let radius = 1, down = width; radius <= last; radius += 1, down += width) {
    if (
      sunk(city, at + radius) || sunk(city, at - radius) ||
      sunk(city, at + down) || sunk(city, at - down) ||
      sunk(city, at + down + radius) || sunk(city, at - down + radius) ||
      sunk(city, at + down - radius) || sunk(city, at - down - radius)
    ) return radius;
  }
  return edge <= WATER_SCAN_RADIUS ? edge : 10;
}

/** 0 = grass, 1 = sand. Narrow noisy strip at the waterline. */
export function vertexSand(city: CityState, vx: number, vy: number): number {
  if (stillCity !== city || vx < 0 || vy < 0 || vx > city.width || vy > city.height) return cornerSand(city, vx, vy);
  const slot = vy * (city.width + 1) + vx;
  const known = stillSands![slot]!;
  if (known === known) return known;
  return (stillSands![slot] = cornerSand(city, vx, vy));
}

function cornerSand(city: CityState, vx: number, vy: number): number {
  let water = 80;
  for (let y = vy - 2; y <= vy + 1; y += 1) {
    for (let x = vx - 2; x <= vx + 1; x += 1) {
      const wet = !inBounds(city, x, y) || city.terrain[cellIndex(city, x, y)] === TERRAIN_WATER;
      if (!wet) continue;
      const dx = vx < x ? x - vx : vx > x + 1 ? vx - (x + 1) : 0;
      const dy = vy < y ? y - vy : vy > y + 1 ? vy - (y + 1) : 0;
      water = Math.min(water, Math.hypot(dx, dy) * 10);
    }
  }
  let beach = 0;
  for (let y = vy - 1; y <= vy; y += 1) {
    for (let x = vx - 1; x <= vx; x += 1) {
      if (!inBounds(city, x, y)) continue;
      if (city.terrain[cellIndex(city, x, y)] === TERRAIN_BEACH) beach += 1;
    }
  }
  const dither = (hash2(vx, vy, (city.gen?.seed ?? 1) + 91) - 0.5) * 4.6;
  const shore = 1 - smoothstep(0.2, 9.4, water + dither);
  const dune = beach * 0.22 + (hash2(vx + 3, vy - 2, (city.gen?.seed ?? 1) + 44) - 0.35) * 0.18;
  return Math.max(0, Math.min(1, Math.max(shore, dune)));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Anchor of the skate park on this cell, or -1. Its first sixteen cells reach from one before to two behind the anchor. */
export function skateAnchor(city: CityState, x: number, y: number): number {
  const kind = city.services[cellIndex(city, x, y)];
  if (kind === ServiceKind.Skatepark) return cellIndex(city, x, y);
  if (kind !== ServiceKind.SkateparkPart) return -1;
  for (let dy = -2; dy <= 1; dy += 1) {
    for (let dx = -2; dx <= 1; dx += 1) {
      if (inBounds(city, x + dx, y + dy) && city.services[cellIndex(city, x + dx, y + dy)] === ServiceKind.Skatepark) return cellIndex(city, x + dx, y + dy);
    }
  }
  // Cells added later
  const parks = city.progress?.skateparks;
  for (const key in parks) {
    const ext = parks[Number(key)]?.ext;
    if (!ext) continue;
    const ax = Number(key) % city.width;
    const ay = Math.floor(Number(key) / city.width);
    if (x >= ax - 1 - ext[0] && x <= ax + 2 + ext[2] && y >= ay - 1 - ext[1] && y <= ay + 2 + ext[3] && city.services[Number(key)] === ServiceKind.Skatepark) return Number(key);
  }
  return -1;
}

/** Height a skate park levels its plot to, always that of its first sixteen cells (what stands stays put when it grows): as much ground is cut away uphill as is filled in downhill. */
export function skateLevel(city: CityState, anchor: number): number {
  const ax = anchor % city.width;
  const ay = Math.floor(anchor / city.width);
  let sum = 0;
  for (let dy = -1; dy <= 2; dy += 1) for (let dx = -1; dx <= 2; dx += 1) sum += plotHeight(city, ax + dx, ay + dy, inBounds(city, ax + dx, ay + dy) ? cellIndex(city, ax + dx, ay + dy) : -1);
  return sum / 16;
}

/** Anchor of the big airfield on this cell, or -1: three cells wide, two deep, the anchor in the middle of the northern row. */
function airfieldAnchor(city: CityState, x: number, y: number): number {
  const kind = city.services[cellIndex(city, x, y)];
  if (kind === ServiceKind.Airport) return cellIndex(city, x, y);
  if (kind !== ServiceKind.AirportPart) return -1;
  for (let dy = -1; dy <= 0; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (inBounds(city, x + dx, y + dy) && city.services[cellIndex(city, x + dx, y + dy)] === ServiceKind.Airport) return cellIndex(city, x + dx, y + dy);
    }
  }
  return -1;
}

/** One height for the whole airfield, otherwise the runway disappears in the slope. Old airports of a single cell stand as they did. */
export function airfieldLevel(city: CityState, anchor: number, planned = false): number {
  const ax = anchor % city.width;
  const ay = Math.floor(anchor / city.width);
  let sum = 0;
  let count = 0;
  for (let dy = 0; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!inBounds(city, ax + dx, ay + dy)) continue;
      const cell = cellIndex(city, ax + dx, ay + dy);
      if (!planned && cell !== anchor && city.services[cell] !== ServiceKind.AirportPart) continue;
      sum += plotHeight(city, ax + dx, ay + dy, cell);
      count += 1;
    }
  }
  return count > 0 ? sum / count : 0;
}

/** Centre of the Meereswelt on this cell, or -1. */
function seaworldCentre(city: CityState, x: number, y: number): number {
  const kind = city.services[cellIndex(city, x, y)];
  if (kind === ServiceKind.Seaworld) return cellIndex(city, x, y);
  if (kind !== ServiceKind.SeaworldPart) return -1;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (inBounds(city, x + dx, y + dy) && city.services[cellIndex(city, x + dx, y + dy)] === ServiceKind.Seaworld) return cellIndex(city, x + dx, y + dy);
    }
  }
  return -1;
}

/** One height for all nine cells of the Meereswelt. */
export function seaworldLevel(city: CityState, centre: number): number {
  const ax = centre % city.width;
  const ay = Math.floor(centre / city.width);
  let sum = 0;
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) sum += plotHeight(city, ax + dx, ay + dy, inBounds(city, ax + dx, ay + dy) ? cellIndex(city, ax + dx, ay + dy) : -1);
  return sum / 9;
}

/** Height of a big plot that is levelled as a whole, or null. */
function lotLevel(city: CityState, x: number, y: number): number | null {
  const skate = skateAnchor(city, x, y);
  if (skate >= 0) return skateLevel(city, skate);
  const world = seaworldCentre(city, x, y);
  if (world >= 0) return seaworldLevel(city, world);
  const airfield = airfieldAnchor(city, x, y);
  return airfield >= 0 ? airfieldLevel(city, airfield) : null;
}

/** `pad`: treat this cell as if a building already stood on it. */
export function cellHeight(city: CityState, x: number, y: number, pad = -1): number {
  if (!inBounds(city, x, y)) return 0;
  return lotLevel(city, x, y) ?? plotHeight(city, x, y, pad);
}

function plotHeight(city: CityState, x: number, y: number, pad: number): number {
  if (!inBounds(city, x, y)) return 0;
  const index = cellIndex(city, x, y);
  const raw = rawHill(city, x, y);
  // 0.175: Auto-flattening creates a clean terraced pad at natural hillside elevation instead of digging a deep pit.
  let height = raw;
  if (hasRelief(city.gen)) {
    // Houses and roads stand on the slope as it is, each on a level pad: villages and hairpin roads up the mountain
    height = Math.max(0.16, raw);
  } else if (index === pad || cellFlattened(city, index)) {
    const manualFlat = index !== pad && ((city.sculpt[index] ?? 0) & SCULPT_FLAT) !== 0;
    if (manualFlat && (city.roads[index] & ROAD_FLAG) === 0 && city.levels[index] === 0 && city.services[index] === ServiceKind.None) {
      height = 0.16 * 0.88 + raw * 0.12;
    } else {
      height = raw <= 0.55 ? 0.16 + raw * 0.28 : Math.min(3.8, 0.314 + (raw - 0.55) * 0.5);
    }
  }
  height += sculptRaise(city.sculpt[index] ?? 0) * SCULPT_RAISE_STEP;
  return Math.max(0, Math.min(hasRelief(city.gen) ? 240.0 : 68.0, height));
}

/** Shared-vertex height: pads flatten their corners so buildings sit level. */
/** Corner heights of a city and the map they were calculated from. */
interface HeightMemory {
  heights: Float64Array;
  /** Sand share per corner (vertexSand): only the coast shapes it, so it lives as long as the coast. */
  sands: Float64Array;
  ground: string;
  terrain: Uint8Array;
  sculpt: Uint8Array;
  roads: Uint8Array;
  levels: Uint8Array;
  services: Uint8Array;
}
const heightMemory = new WeakMap<CityState, HeightMemory>();
let stillCity: CityState | null = null;
/** Sea mask that was already compared during this pass. */
let stillOcean: Uint8Array | null = null;
let stillHeights: Float64Array | null = null;
let stillSands: Float64Array | null = null;

/** Known corner heights of `city`; corners next to changed cells are forgotten. */
function rememberedHeights(city: CityState): HeightMemory {
  const ground = city.width + ":" + city.height + ":" + genKey(city.gen);
  const known = heightMemory.get(city);
  if (!known || known.ground !== ground) {
    const heights = new Float64Array((city.width + 1) * (city.height + 1)).fill(NaN);
    const fresh: HeightMemory = {
      heights, sands: heights.slice(), ground, terrain: city.terrain.slice(), sculpt: city.sculpt.slice(), roads: city.roads.slice(), levels: city.levels.slice(), services: city.services.slice(),
    };
    heightMemory.set(city, fresh);
    return fresh;
  }
  const { terrain, sculpt, roads, levels, services, heights, sands } = known;
  const row = city.width + 1;
  // The distance to the water shapes the hills around a changed shore, as far as waterDistance looks
  const reach = (hasRelief(city.gen) ? 4 : WATER_SCAN_RADIUS) + 1;
  if (!sameBytes(terrain, city.terrain)) for (let i = 0; i < terrain.length; i += 1) {
    if (terrain[i] === city.terrain[i]) continue;
    terrain[i] = city.terrain[i]!;
    const x = i % city.width;
    const y = Math.floor(i / city.width);
    for (let vy = Math.max(0, y - reach); vy <= Math.min(city.height, y + reach + 1); vy += 1) {
      const from = vy * row + Math.max(0, x - reach);
      const to = vy * row + Math.min(city.width, x + reach + 1) + 1;
      heights.fill(NaN, from, to);
      sands.fill(NaN, from, to);
    }
  }
  if (sameBytes(roads, city.roads) && sameBytes(levels, city.levels) && sameBytes(services, city.services) && sameBytes(sculpt, city.sculpt)) return known;
  for (let i = 0; i < roads.length; i += 1) {
    if (roads[i] === city.roads[i] && levels[i] === city.levels[i] && services[i] === city.services[i] && sculpt[i] === city.sculpt[i]) continue;
    roads[i] = city.roads[i]!;
    levels[i] = city.levels[i]!;
    services[i] = city.services[i]!;
    sculpt[i] = city.sculpt[i]!;
    const corner = Math.floor(i / city.width) * row + (i % city.width);
    heights[corner] = heights[corner + 1] = heights[corner + row] = heights[corner + row + 1] = NaN;
  }
  return known;
}

/**
 * Run `work` while nothing changes the terrain or the buildings of `city` (one draw pass of the renderer): every grid
 * corner is then computed once and stays known until something is built next to it. Must not be used around code that
 * edits the city.
 */
export function withStillTerrain<T>(city: CityState, work: () => T): T {
  if (stillCity) return work();
  const memory = rememberedHeights(city);
  stillHeights = memory.heights;
  stillSands = memory.sands;
  stillCity = city;
  try {
    return work();
  } finally {
    stillCity = null;
    stillOcean = null;
  }
}

export function vertexHeight(city: CityState, vx: number, vy: number): number {
  if (stillCity === city && vx >= 0 && vy >= 0 && vx <= city.width && vy <= city.height && Number.isInteger(vx) && Number.isInteger(vy)) {
    const slot = vy * (city.width + 1) + vx;
    const known = stillHeights![slot]!;
    if (known === known) return known;
    return (stillHeights![slot] = cornerHeight(city, vx, vy));
  }
  return cornerHeight(city, vx, vy);
}

function cornerHeight(city: CityState, vx: number, vy: number, pad = -1): number {
  let sum = 0;
  let count = 0;
  let flatSum = 0;
  let flatCount = 0;
  for (const [dx, dy] of [[-1, -1], [-1, 0], [0, -1], [0, 0]] as const) {
    const x = vx + dx;
    const y = vy + dy;
    if (!inBounds(city, x, y)) continue;
    const index = cellIndex(city, x, y);
    // The slab stays level up to its edge, also next to a street that lies higher or lower
    const level = lotLevel(city, x, y);
    if (level !== null) return level;
    const height = cellHeight(city, x, y, pad);
    sum += height;
    count += 1;
    if (index === pad || cellFlattened(city, index)) {
      flatSum += height;
      flatCount += 1;
    }
  }
  if (flatCount > 0) return flatSum / flatCount;
  return count > 0 ? sum / count : 0;
}

/** Ground height a building gets on this cell once its level pad is cut into the slope. Previews use it. */
export function padHeight(city: CityState, index: number): number {
  const x = index % city.width;
  const y = Math.floor(index / city.width);
  return (cornerHeight(city, x, y, index) + cornerHeight(city, x + 1, y, index) + cornerHeight(city, x, y + 1, index) + cornerHeight(city, x + 1, y + 1, index)) / 4;
}

export function occupancyStamp(city: CityState): number {
  let hash = 2166136261;
  for (let index = 0; index < city.roads.length; index += 1) {
    const bit = cellFlattened(city, index) ? 1 : 0;
    hash ^= bit + city.terrain[index] * 3 + (city.sculpt[index] ?? 0) * 17;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** O(N) precomputed vertex heights ((width+1)*(height+1)), mathematically identical to vertexHeight(). */
export function computeVertexHeights(city: CityState): Float32Array {
  const cols = city.width + 1;
  const rows = city.height + 1;
  const out = new Float32Array(cols * rows);
  withStillTerrain(city, () => {
    for (let vy = 0; vy < rows; vy += 1) for (let vx = 0; vx < cols; vx += 1) out[vy * cols + vx] = vertexHeight(city, vx, vy);
  });
  return out;
}

/** O(N) precomputed vertex sand weights ((width+1)*(height+1)), matching vertexSand(). */
export function computeVertexSands(city: CityState): Float32Array {
  const cols = city.width + 1;
  const rows = city.height + 1;
  const out = new Float32Array(cols * rows);
  for (let vy = 0; vy < rows; vy += 1) {
    for (let vx = 0; vx < cols; vx += 1) {
      out[vy * cols + vx] = vertexSand(city, vx, vy);
    }
  }
  return out;
}

/** Smooth 0..1 deterministic multi-octave terrain noise for natural ground & biome shading. */
export function terrainNoise(x: number, y: number, seed: number, scale = 0.08): number {
  return fbm(x, y, seed >>> 0, scale);
}

/** Smooth 0..1 organic grove/clearing field for clustered trees, wildflowers, ferns & rocks. */
export function natureCluster(x: number, y: number, seed: number): number {
  const macro = fbm(x, y, (seed >>> 0) + 131, 0.085);
  const detail = valueNoise(x * 0.22, y * 0.22, (seed >>> 0) + 317);
  return Math.max(0, Math.min(1, macro * 0.72 + detail * 0.28));
}

/** Stable 0–99 roll for vegetation, seed-aware. */
export function vegetationRoll(x: number, y: number, seed: number): number {
  let hash = Math.imul(x + 1, 374761393) ^ Math.imul(y + 3, 668265263) ^ Math.imul(seed, 1274126177);
  hash = Math.imul(hash ^ (hash >>> 13), 2246822519);
  return ((hash ^ (hash >>> 16)) >>> 0) % 100;
}

function natureHash(x: number, y: number, seed: number): number {
  let h = Math.imul(x + 17, 374761393) ^ Math.imul(y + 29, 668265263) ^ Math.imul(seed + 7, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 2246822519);
  return (h ^ (h >>> 16)) >>> 0;
}

function cellFreeForNature(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.terrain.length) return false;
  if ((city.roads[index] & ROAD_FLAG) !== 0) return false;
  if (city.levels[index] > 0 || city.zones[index] !== 0) return false;
  if (city.services[index] !== ServiceKind.None) return false;
  if (isNatureCleared(city, index)) return false;
  return true;
}

function dryBankReady(city: CityState, x: number, y: number): boolean {
  if (!inBounds(city, x, y)) return false;
  const idx = cellIndex(city, x, y);
  if (city.terrain[idx] === TERRAIN_WATER) return false;
  // 0.199.1: no footbridges onto sand spits / beach tongues.
  if (city.terrain[idx] === TERRAIN_BEACH) return false;
  if (!cellFreeForNature(city, idx)) return false;
  return true;
}

function rusticBridgePrimaryCheck(city: CityState, x: number, y: number): { horizontal: boolean; span: 1 | 2; otherIndex?: number } | null {
  if (!inBounds(city, x, y)) return null;
  const idx = cellIndex(city, x, y);
  if (city.terrain[idx] !== TERRAIN_WATER) return null;
  const seed = city.gen?.seed ?? 1;
  // Deterministic spacing: at most one candidate per 6x6 region so rustic bridges stay charming and well-spaced.
  const h = natureHash(x, y, seed + 503);
  // 0.199.1: rustic footbridges are rare (about a quarter of the former candidates).
  if ((h % 100) >= 9 || !cellFreeForNature(city, idx)) return null;
  // Keep clear of nearby player roads/bridges/harbors
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!inBounds(city, x + dx, y + dy)) continue;
      const ni = cellIndex(city, x + dx, y + dy);
      if ((city.roads[ni] & ROAD_FLAG) !== 0 || city.services[ni] === ServiceKind.Harbor) return null;
    }
  }
  // Check East–West crossing (water runs roughly N–S)
  if (dryBankReady(city, x - 1, y)) {
    if (dryBankReady(city, x + 1, y)) {
      if ((x + y * 3) % 4 === 0 || (h % 100) < 22) {
        return { horizontal: true, span: 1 };
      }
    } else if (inBounds(city, x + 1, y) && inBounds(city, x + 2, y)) {
      const idx2 = cellIndex(city, x + 1, y);
      if (city.terrain[idx2] === TERRAIN_WATER && cellFreeForNature(city, idx2) && dryBankReady(city, x + 2, y)) {
        if ((h % 100) < 24) {
          return { horizontal: true, span: 2, otherIndex: idx2 };
        }
      }
    }
  }
  // Check North–South crossing (water runs roughly E–W)
  if (dryBankReady(city, x, y - 1)) {
    if (dryBankReady(city, x, y + 1)) {
      if ((x * 3 + y) % 4 === 0 || (h % 100) < 22) {
        return { horizontal: false, span: 1 };
      }
    } else if (inBounds(city, x, y + 1) && inBounds(city, x, y + 2)) {
      const idx2 = cellIndex(city, x, y + 1);
      if (city.terrain[idx2] === TERRAIN_WATER && cellFreeForNature(city, idx2) && dryBankReady(city, x, y + 2)) {
        if ((h % 100) < 24) {
          return { horizontal: false, span: 2, otherIndex: idx2 };
        }
      }
    }
  }
  return null;
}

export interface RusticBridgeInfo {
  horizontal: boolean;
  span: 1 | 2;
  isPrimary: boolean;
  primaryIndex: number;
  otherIndex?: number;
}

/** 0.175: Deterministic natural rustic wooden footbridge over narrow 1–2 tile streams (bulldozable via SCULPT_CLEARED). */
export function hasRusticBridgeAt(city: CityState, index: number, checkSecondary = true): RusticBridgeInfo | null {
  if (index < 0 || index >= city.terrain.length) return null;
  if (city.terrain[index] !== TERRAIN_WATER) return null;
  const x = index % city.width;
  const y = (index / city.width) | 0;
  // Asked for every water cell on every build: most of them can never carry a bridge
  const seed = (city.gen?.seed ?? 1) + 503;
  if (natureHash(x, y, seed) % 100 >= 9 && (!checkSecondary || (natureHash(x - 1, y, seed) % 100 >= 9 && natureHash(x, y - 1, seed) % 100 >= 9))) return null;
  if (!cellFreeForNature(city, index)) return null;
  const own = rusticBridgePrimaryCheck(city, x, y);
  if (own) {
    // Reject if a nearby cell with lower index also has a primary rustic bridge (prevents clustering)
    for (let dy = -8; dy <= 8; dy += 1) {
      for (let dx = -8; dx <= 8; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!inBounds(city, nx, ny)) continue;
        const ni = cellIndex(city, nx, ny);
        if (ni < index && rusticBridgePrimaryCheck(city, nx, ny) !== null) return null;
      }
    }
    return { ...own, isPrimary: true, primaryIndex: index };
  }
  if (!checkSecondary) return null;
  // Check if this water cell is the 2nd tile of a 2-tile bridge whose primary is West or North
  if (x > 0) {
    const leftIdx = cellIndex(city, x - 1, y);
    const left = hasRusticBridgeAt(city, leftIdx, false);
    if (left && left.isPrimary && left.horizontal && left.span === 2 && left.otherIndex === index) {
      return { horizontal: true, span: 2, isPrimary: false, primaryIndex: leftIdx, otherIndex: leftIdx };
    }
  }
  if (y > 0) {
    const upIdx = cellIndex(city, x, y - 1);
    const up = hasRusticBridgeAt(city, upIdx, false);
    if (up && up.isPrimary && !up.horizontal && up.span === 2 && up.otherIndex === index) {
      return { horizontal: false, span: 2, isPrimary: false, primaryIndex: upIdx, otherIndex: upIdx };
    }
  }
  return null;
}

export interface ShorePierInfo {
  dx: number;
  dy: number;
  waterIndex: number;
}

function shorePierCandidate(city: CityState, x: number, y: number): ShorePierInfo | null {
  if (!inBounds(city, x, y)) return null;
  const idx = cellIndex(city, x, y);
  if (city.terrain[idx] === TERRAIN_WATER || !cellFreeForNature(city, idx)) return null;
  const onBeach = city.terrain[idx] === TERRAIN_BEACH;
  const seed = city.gen?.seed ?? 1;
  const roll = natureHash(x * 13 + 7, y * 19 + 3, seed + 109) % 100;
  // 0.199.1: shoreline piers about a quarter as often as before.
  if (roll >= (onBeach ? 3 : 5)) return null;
  let dir: { dx: number; dy: number } | null = null;
  for (const d of DIRS) {
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (inBounds(city, nx, ny) && city.terrain[cellIndex(city, nx, ny)] === TERRAIN_WATER) {
      dir = d;
      break;
    }
  }
  if (!dir) return null;
  const wx = x + dir.dx;
  const wy = y + dir.dy;
  const waterIdx = cellIndex(city, wx, wy);
  if (!cellFreeForNature(city, waterIdx)) return null;
  if (rusticBridgePrimaryCheck(city, wx, wy) !== null) return null;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (!inBounds(city, x + dx, y + dy)) continue;
      const ni = cellIndex(city, x + dx, y + dy);
      if (city.services[ni] === ServiceKind.Harbor || (city.roads[ni] & ROAD_FLAG) !== 0) return null;
    }
  }
  return { dx: dir.dx, dy: dir.dy, waterIndex: waterIdx };
}

/** 0.175: Deterministic larger wooden shoreline pier (bulldozable via SCULPT_CLEARED on land or water cell). */
export function hasShorePierAt(city: CityState, index: number): ShorePierInfo | null {
  if (index < 0 || index >= city.terrain.length) return null;
  const x = index % city.width;
  const y = (index / city.width) | 0;
  const cand = shorePierCandidate(city, x, y);
  if (!cand) return null;
  for (let dy = -8; dy <= 8; dy += 1) {
    for (let dx = -8; dx <= 8; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(city, nx, ny)) continue;
      const ni = cellIndex(city, nx, ny);
      if (ni < index && shorePierCandidate(city, nx, ny) !== null) return null;
    }
  }
  return cand;
}

/** If a water cell is occupied by an adjacent shoreline pier, returns that pier's land anchor cell index. */
export function shorePierOverWater(city: CityState, waterIndex: number): number | null {
  if (waterIndex < 0 || waterIndex >= city.terrain.length) return null;
  if (city.terrain[waterIndex] !== TERRAIN_WATER) return null;
  const wx = waterIndex % city.width;
  const wy = (waterIndex / city.width) | 0;
  for (const dir of DIRS) {
    const lx = wx + dir.dx;
    const ly = wy + dir.dy;
    if (!inBounds(city, lx, ly)) continue;
    const landIdx = cellIndex(city, lx, ly);
    const pier = hasShorePierAt(city, landIdx);
    if (pier && pier.waterIndex === waterIndex) return landIdx;
  }
  return null;
}

/** Height in metres above which snow lies, for one island. */
export function snowLineOf(gen: MapGen | undefined): number {
  if (gen && hasRelief(gen)) return reliefSnowLine(gen);
  if (gen?.biome === "alpine") return 18.0;
  if (gen?.biome === "arid" || gen?.biome === "tropical" || gen?.biome === "archipelago") return 23.0;
  return 21.0;
}
