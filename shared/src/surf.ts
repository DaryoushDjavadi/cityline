/** Surf breaks and their reefs: same places for every client and the server (reefs also hold finds for divers). */
import { CELL_SIZE, cellCoords, cellIndex, cellToWorld, inBounds } from "./grid.ts";
import type { CityState } from "./types.ts";

// Plain check on purpose: importing city.ts here would be an import cycle (types → progressState → sea → surf).
const isWater = (city: CityState, index: number): boolean => city.terrain[index] === 1;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smoothstep = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

/** At most this many breaks around the island. */
export const MAX_SURF_SPOTS = 4;

export type SurfSectionKind = "takeoff" | "wall" | "barrel" | "bowl";

/** Part of the reef: decides how the wave breaks there. */
export interface SurfSection {
  kind: SurfSectionKind;
  /** End of the section as a share of the ride (0..1). */
  until: number;
  /** 0 = crumbles softly, 1 = throws a full tube. */
  hollow: number;
  /** Height factor. */
  height: number;
  /** Speed factor of the breaking point. */
  pace: number;
}

export interface SurfSpotStyle {
  name: string;
  sections: readonly SurfSection[];
}

/** Every reef has its own character. */
export const SURF_STYLES: readonly SurfSpotStyle[] = [
  {
    name: "Korallenriff",
    sections: [
      { kind: "takeoff", until: 0.16, hollow: 0.74, height: 1.04, pace: 0.8 },
      { kind: "wall", until: 0.46, hollow: 0.84, height: 0.98, pace: 0.95 },
      { kind: "barrel", until: 0.78, hollow: 1, height: 1.14, pace: 1.18 },
      { kind: "bowl", until: 1, hollow: 0.78, height: 0.86, pace: 0.9 },
    ],
  },
  {
    // After Skeleton Bay in Namibia: a sand bank that runs along the coast for ever, tube after tube. Here it is higher
    name: "Skelettbucht",
    sections: [
      { kind: "takeoff", until: 0.07, hollow: 0.72, height: 1.3, pace: 0.86 },
      { kind: "barrel", until: 0.44, hollow: 1.12, height: 1.42, pace: 1.04 },
      { kind: "wall", until: 0.52, hollow: 0.86, height: 1.34, pace: 0.94 },
      { kind: "barrel", until: 0.93, hollow: 1.12, height: 1.46, pace: 1.06 },
      { kind: "bowl", until: 1, hollow: 0.6, height: 1.2, pace: 0.9 },
    ],
  },
  {
    name: "Tube-Riff",
    sections: [
      { kind: "takeoff", until: 0.14, hollow: 0.9, height: 1.12, pace: 0.85 },
      { kind: "barrel", until: 0.52, hollow: 1, height: 1.2, pace: 1.12 },
      { kind: "wall", until: 0.7, hollow: 0.84, height: 1, pace: 0.9 },
      { kind: "barrel", until: 1, hollow: 0.95, height: 1.05, pace: 1.1 },
    ],
  },
  {
    name: "Lange Wand",
    sections: [
      { kind: "takeoff", until: 0.12, hollow: 0.45, height: 0.95, pace: 0.85 },
      { kind: "wall", until: 0.72, hollow: 0.5, height: 0.9, pace: 1.02 },
      { kind: "bowl", until: 1, hollow: 0.95, height: 1, pace: 0.95 },
    ],
  },
];

/** One beach of every island: deep water runs straight at this reef, nothing slows the swell down before it. */
export const MONSTER_STYLE: SurfSpotStyle = {
  name: "Monsterriff",
  sections: [
    { kind: "takeoff", until: 0.2, hollow: 0.74, height: 1, pace: 0.85 },
    { kind: "wall", until: 0.44, hollow: 0.78, height: 0.96, pace: 1 },
    { kind: "barrel", until: 0.78, hollow: 1, height: 1.08, pace: 1.1 },
    { kind: "wall", until: 1, hollow: 0.8, height: 0.92, pace: 0.95 },
  ],
};

export interface SurfBreakSpot {
  /** Center of the surf break zone in world coordinates. */
  originX: number;
  originZ: number;
  /** Unit vector pointing from offshore toward the beach (wave travel direction). */
  shoreDirX: number;
  shoreDirZ: number;
  /** Unit vector running laterally along the beach coastline. */
  alongDirX: number;
  alongDirZ: number;
  /** +1 or -1: direction the breaking lip peels along alongDir. */
  peelDir: 1 | -1;
  /** Length of the surfable wave crest along the coast (world units). */
  zoneLength: number;
  /** Offshore-to-beach travel distance of each wave (world units). */
  zoneDepth: number;
  /** Ideal lineup waiting spot just outside the breaking peak. */
  lineupX: number;
  lineupZ: number;
  /** Calm inside launch point for starting a surf session. */
  launchX: number;
  launchZ: number;
  /** Character of the reef: name and sections. */
  style: SurfSpotStyle;
}

/** Section values at a point of the ride, blended softly into the next section. */
export function sectionAt(style: SurfSpotStyle, ride: number): { kind: SurfSectionKind; hollow: number; height: number; pace: number } {
  const u = clamp01(ride);
  const list = style.sections;
  let i = 0;
  while (i < list.length - 1 && u > list[i]!.until) i += 1;
  const a = list[i]!;
  const b = list[Math.min(i + 1, list.length - 1)]!;
  const k = smoothstep((u - (a.until - 0.09)) / 0.09) * 0.5;
  const prev = list[Math.max(0, i - 1)]!;
  const start = i > 0 ? prev.until : 0;
  const kp = i > 0 ? (1 - smoothstep((u - start) / 0.09)) * 0.5 : 0;
  const mix = (x: number, y: number, z: number): number => x + (y - x) * k + (z - x) * kp;
  return {
    kind: a.kind,
    hollow: mix(a.hollow, b.hollow, prev.hollow),
    height: mix(a.height, b.height, prev.height),
    pace: mix(a.pace, b.pace, prev.pace),
  };
}

/** The reef slows the middle of the wave, so the ends run ahead and the wave bends into a bowl. */
export function crestBend(spot: SurfBreakSpot, along: number): number {
  const u = along / (spot.zoneLength * 0.5);
  return 6.5 * u * u + 0.9 * Math.sin(along * 0.085 + 0.7);
}

/** 0..1: how shallow the reef is. The waves break exactly along its outer edge. */
export function reefDepthAt(spot: SurfBreakSpot, along: number, depth: number): number {
  const L = spot.zoneLength;
  const D = spot.zoneDepth;
  // The breaking point walks along the coast while the wave comes in, so the reef edge runs diagonally
  const ride = clamp01((along * spot.peelDir + L * 0.36) / (L * 0.76));
  const edge = lerp(-D * 0.3, D * 0.26, ride) + 2.2 * Math.sin(along * 0.21) + 1.1 * Math.sin(along * 0.53 + 2);
  const inside = smoothstep((depth - edge + 9) / 13) * (1 - smoothstep((depth - edge - 15) / 15));
  const ends = 1 - smoothstep((Math.abs(along) - L * 0.36) / (L * 0.13));
  return clamp01(inside * ends);
}

/** World point of a place in the zone (`depth` grows toward the beach). */
export function surfLocalToWorld(spot: SurfBreakSpot, along: number, depth: number): { x: number; z: number } {
  return { x: spot.originX + spot.alongDirX * along + spot.shoreDirX * depth, z: spot.originZ + spot.alongDirZ * along + spot.shoreDirZ * depth };
}

/** 0..1 reef at a world point. */
export function reefAt(spot: SurfBreakSpot, x: number, z: number): number {
  const dx = x - spot.originX;
  const dz = z - spot.originZ;
  return reefDepthAt(spot, dx * spot.alongDirX + dz * spot.alongDirZ, dx * spot.shoreDirX + dz * spot.shoreDirZ);
}

/** The break closest to a harbour, or simply the best one. */
export function findSurfBreakSpot(city: CityState, preferredHarborCell = -1): SurfBreakSpot {
  const spots = findSurfSpots(city);
  if (preferredHarborCell < 0) return spots[0]!;
  const hc = cellCoords(city, preferredHarborCell);
  const at = cellToWorld(city, hc.x, hc.y);
  return spots.reduce((a, b) => (Math.hypot(b.originX - at.x, b.originZ - at.z) < Math.hypot(a.originX - at.x, a.originZ - at.z) ? b : a));
}

/** Build a spot from its centre and the direction to the beach. */
function makeSpot(originX: number, originZ: number, shoreDirX: number, shoreDirZ: number, zoneLength: number, zoneDepth: number, peelDir: 1 | -1, style: SurfSpotStyle): SurfBreakSpot {
  const alongDirX = -shoreDirZ;
  const alongDirZ = shoreDirX;
  const at = (along: number, depth: number): { x: number; z: number } => ({
    x: originX + alongDirX * along * peelDir + shoreDirX * depth,
    z: originZ + alongDirZ * along * peelDir + shoreDirZ * depth,
  });
  // A few metres in front of the place where the waves begin to break
  const lineup = at(-zoneLength * 0.36 + 21, zoneDepth * -0.335 + 9);
  const launch = at(zoneLength * 0.16, zoneDepth * 0.02);
  return { originX, originZ, shoreDirX, shoreDirZ, alongDirX, alongDirZ, peelDir, zoneLength, zoneDepth, lineupX: lineup.x, lineupZ: lineup.z, launchX: launch.x, launchZ: launch.z, style };
}

/** Way of a wave over the reef: the longer, the longer the ride. Narrow waters get the short one. */
const ZONE_DEPTHS = [156, 124, 96, 66];
/** Nothing of the break comes closer to the beach than this (world units = metres). Small maps fall back to less. */
export const SURF_SHORE_DISTANCE = 100;

/** Distance to the next land for every cell, in cells (two-pass chamfer). */
function landDistance(city: CityState): Float32Array {
  const w = city.width;
  const h = city.height;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i += 1) d[i] = isWater(city, i) ? 1e6 : 0;
  const D = Math.SQRT2;
  const relax = (i: number, x: number, y: number, dx: number, dy: number, cost: number): void => {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
    const via = d[ny * w + nx]! + cost;
    if (via < d[i]!) d[i] = via;
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      relax(i, x, y, -1, 0, 1);
      relax(i, x, y, 0, -1, 1);
      relax(i, x, y, -1, -1, D);
      relax(i, x, y, 1, -1, D);
    }
  }
  for (let y = h - 1; y >= 0; y -= 1) {
    for (let x = w - 1; x >= 0; x -= 1) {
      const i = y * w + x;
      relax(i, x, y, 1, 0, 1);
      relax(i, x, y, 0, 1, 1);
      relax(i, x, y, 1, 1, D);
      relax(i, x, y, -1, 1, D);
    }
  }
  return d;
}

/** Bit in city.sculpt: this land was filled up by players (SCULPT_RECLAIMED in terrain.ts, no import: cycle). */
const FILLED = 0b100000;

/** Changes whenever land becomes water or water becomes land. */
export function coastKey(city: CityState): number {
  const known = coastKeys.get(city);
  if (known && known.revision === city.revision && known.terrain === city.terrain) return known.key;
  let key = 17;
  for (let i = 0; i < city.terrain.length; i += 1) if (city.terrain[i] !== 1) key = (Math.imul(key, 31) + i) | 0;
  coastKeys.set(city, { revision: city.revision, terrain: city.terrain, key });
  return key;
}
const coastKeys = new WeakMap<CityState, { revision: number; terrain: Uint8Array; key: number }>();
const surfSpotCache = new WeakMap<CityState, { coast: number; limit: number; spots: SurfBreakSpot[] }>();

/**
 * The breaks of the island. They are looked for along the coast nature made, so none of them jumps to another beach when
 * somebody fills up a cell. Where new land comes closer, the break moves straight out to sea until it has its distance again.
 */
export function findSurfSpots(city: CityState, limit = MAX_SURF_SPOTS): SurfBreakSpot[] {
  const coast = coastKey(city);
  const hit = surfSpotCache.get(city);
  if (hit && hit.coast === coast && hit.limit === limit) return hit.spots;
  let natural: Uint8Array | null = null;
  for (let i = 0; i < city.terrain.length; i += 1) {
    if (city.terrain[i] === 1 || ((city.sculpt[i] ?? 0) & FILLED) === 0) continue;
    natural ??= city.terrain.slice();
    natural[i] = 1;
  }
  let spots = computeSurfSpots(natural ? { ...city, terrain: natural } : city, limit);
  if (natural) {
    const before = landDistance({ ...city, terrain: natural });
    const now = landDistance(city);
    spots = spots.map((spot) => backOff(city, spot, before, now));
  }
  surfSpotCache.set(city, { coast, limit, spots });
  return spots;
}

/** Metres to the next land. Outside the map: from the nearest cell of the edge. */
function metresToLand(city: CityState, land: Float32Array, wx: number, wz: number): number {
  const x = wx / CELL_SIZE + city.width / 2;
  const y = wz / CELL_SIZE + city.height / 2;
  const cx = Math.max(0, Math.min(city.width - 1, Math.floor(x)));
  const cy = Math.max(0, Math.min(city.height - 1, Math.floor(y)));
  return (land[cy * city.width + cx]! + Math.hypot(Math.max(0, -x, x - city.width), Math.max(0, -y, y - city.height))) * CELL_SIZE;
}

/** Smallest distance of a whole break to the land, when it lies `out` metres further off the beach. */
function roomAround(city: CityState, land: Float32Array, spot: SurfBreakSpot, out: number): number {
  let min = Infinity;
  for (let a = -4; a <= 4; a += 1) {
    for (const d of [-0.5, 0, 0.5]) {
      const at = surfLocalToWorld(spot, (a / 8) * spot.zoneLength, d * spot.zoneDepth - out);
      min = Math.min(min, metresToLand(city, land, at.x, at.z));
    }
  }
  return min;
}

/** Filled-up land came closer: the break goes out to sea, as far as the map allows. */
function backOff(city: CityState, spot: SurfBreakSpot, before: Float32Array, now: Float32Array): SurfBreakSpot {
  const want = Math.min(SURF_SHORE_DISTANCE, roomAround(city, before, spot, 0));
  let best = 0;
  let most = roomAround(city, now, spot, 0);
  for (let out = CELL_SIZE; most < want && out <= 300; out += CELL_SIZE) {
    const mid = surfLocalToWorld(spot, 0, -out);
    if (Math.abs(mid.x) > (city.width * CELL_SIZE) / 2 || Math.abs(mid.z) > (city.height * CELL_SIZE) / 2) break;
    const room = roomAround(city, now, spot, out);
    if (room <= most) continue;
    most = room;
    best = out;
  }
  if (best === 0) return spot;
  const mid = surfLocalToWorld(spot, 0, -best);
  return makeSpot(mid.x, mid.z, spot.shoreDirX, spot.shoreDirZ, spot.zoneLength, spot.zoneDepth, spot.peelDir, spot.style);
}

/** Good breaks all around the island: far outside in open water, land behind them, room between them. */
function computeSurfSpots(city: CityState, limit: number): SurfBreakSpot[] {
  const w = city.width;
  const h = city.height;

  const candidates: { score: number; x: number; z: number; sx: number; sz: number; length: number; deep: number }[] = [];
  const spots: SurfBreakSpot[] = [];
  /** Take the best of this round: room between the breaks, and not twice the same beach. */
  const pick = (): void => {
    candidates.sort((a, b) => b.score - a.score || a.x - b.x || a.z - b.z);
    for (const c of candidates) {
      if (spots.length >= limit) break;
      if (spots.some((o) => Math.hypot(o.originX - c.x, o.originZ - c.z) < Math.max(150, (o.zoneLength + c.length) * 0.6 + 12))) continue;
      const n = spots.length;
      spots.push(makeSpot(c.x, c.z, c.sx, c.sz, c.length, c.deep, n % 2 === 0 ? 1 : -1, SURF_STYLES[n % SURF_STYLES.length]!));
    }
    candidates.length = 0;
  };

  const land = landDistance(city);
  const shoreDistance = (wx: number, wz: number): number => metresToLand(city, land, wx, wz);

  for (const [keep, deep] of [SURF_SHORE_DISTANCE, 60, 24].flatMap((k) => ZONE_DEPTHS.map((d) => [k, d] as const))) {
    // The long rides first, then shorter breaks where a bay has no room for them. Close to the land only if there is nothing else
    if (spots.length >= limit || (keep < SURF_SHORE_DISTANCE && spots.length > 0)) break;
    // Sample every 2nd grid cell along the coastline for fast deterministic detection
    for (let gy = 3; gy < h - 3; gy += 2) {
      for (let gx = 3; gx < w - 3; gx += 2) {
        const idx = cellIndex(city, gx, gy);
        if (!isWater(city, idx)) continue;

        // Must be near land (within 3 tiles) so waves actually roll along the island beach
        let landVecX = 0;
        let landVecZ = 0;
        let landCount = 0;
        for (let dy = -3; dy <= 3; dy += 1) {
          for (let dx = -3; dx <= 3; dx += 1) {
            if (dx === 0 && dy === 0) continue;
            const nx = gx + dx;
            const ny = gy + dy;
            if (!inBounds(city, nx, ny)) continue;
            if (!isWater(city, cellIndex(city, nx, ny))) {
              const dist = Math.hypot(dx, dy);
              landVecX += dx / dist;
              landVecZ += dy / dist;
              landCount += 1;
            }
          }
        }
        if (landCount < 4 || landCount > 32) continue;

        const len = Math.hypot(landVecX, landVecZ);
        if (len < 0.8) continue;

        // shoreDir points from offshore water toward the beach/land
        const shoreDirX = landVecX / len;
        const shoreDirZ = landVecZ / len;
        const alongDirX = -shoreDirZ;
        const alongDirZ = shoreDirX;

        const baseW = cellToWorld(city, gx, gy);
        // The inner end of the zone has to keep its distance, along the whole length of the wave
        const offshore = keep + deep * 0.5 + 6;
        const originX = baseW.x - shoreDirX * offshore;
        const originZ = baseW.z - shoreDirZ * offshore;
        const edgeX = (w * CELL_SIZE) / 2 - 40;
        const edgeZ = (h * CELL_SIZE) / 2 - 40;
        if (Math.abs(originX) > edgeX || Math.abs(originZ) > edgeZ) continue;

        const clear = (half: number): number => {
          let min = Infinity;
          for (let a = -half; a <= half; a += half / 4) {
            for (const d of [-deep * 0.5, 0, deep * 0.5]) {
              min = Math.min(min, shoreDistance(originX + alongDirX * a + shoreDirX * d, originZ + alongDirZ * a + shoreDirZ * d));
            }
          }
          return min;
        };
        // The longest wall that fits here
        let length = 0;
        let gap = 0;
        for (const long of [292, 256, 220, 184, 156, 132, 108, 84]) {
          if (long < deep * 1.25) break;
          gap = clear(long / 2);
          if (gap < keep) continue;
          length = long;
          break;
        }
        if (length === 0) continue;

        // Land behind the wave, so it rolls towards a beach and not past a headland
        let beachBehind = 0;
        for (let a = -45; a <= 45; a += 9) {
          const reach = offshore + 30;
          if (shoreDistance(originX + alongDirX * a + shoreDirX * reach, originZ + alongDirZ * a + shoreDirZ * reach) < CELL_SIZE) beachBehind += 1;
        }
        // As close as the rule allows: visible from the beach, not lost at the edge of the map
        const score = beachBehind * 8 - (gap - keep) * 0.6 - Math.hypot(originX, originZ) * 0.05 + (length - 84) * 0.5;
        candidates.push({ score, x: originX, z: originZ, sx: shoreDirX, sz: shoreDirZ, length, deep });
      }
    }
    pick();
  }
  if (spots.length > 0) return spots;

  // Safe fallback for exotic/all-water maps: south coast of the map
  return [makeSpot(0, h * CELL_SIZE * 0.32, 0, -1, 84, 66, 1, SURF_STYLES[0]!)];
}
