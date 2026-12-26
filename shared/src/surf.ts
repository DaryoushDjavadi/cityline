/** Surf breaks and their reefs: same places for every client and the server (reefs also hold finds for divers). */
import { CELL_SIZE, cellCoords, cellIndex, cellToWorld, inBounds, worldToCell } from "./grid.ts";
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
      { kind: "takeoff", until: 0.16, hollow: 0.62, height: 1.04, pace: 0.8 },
      { kind: "wall", until: 0.46, hollow: 0.34, height: 0.92, pace: 0.95 },
      { kind: "barrel", until: 0.78, hollow: 1, height: 1.14, pace: 1.18 },
      { kind: "bowl", until: 1, hollow: 0.55, height: 0.86, pace: 0.9 },
    ],
  },
  {
    name: "Lange Wand",
    sections: [
      { kind: "takeoff", until: 0.12, hollow: 0.45, height: 0.95, pace: 0.85 },
      { kind: "wall", until: 0.72, hollow: 0.26, height: 0.9, pace: 1.02 },
      { kind: "bowl", until: 1, hollow: 0.72, height: 1, pace: 0.95 },
    ],
  },
  {
    name: "Röhrenriff",
    sections: [
      { kind: "takeoff", until: 0.14, hollow: 0.9, height: 1.12, pace: 0.85 },
      { kind: "barrel", until: 0.52, hollow: 1, height: 1.2, pace: 1.12 },
      { kind: "wall", until: 0.7, hollow: 0.4, height: 0.95, pace: 0.9 },
      { kind: "barrel", until: 1, hollow: 0.95, height: 1.05, pace: 1.1 },
    ],
  },
  {
    name: "Sandbank",
    sections: [
      { kind: "takeoff", until: 0.2, hollow: 0.3, height: 0.8, pace: 0.8 },
      { kind: "wall", until: 0.8, hollow: 0.2, height: 0.78, pace: 0.88 },
      { kind: "bowl", until: 1, hollow: 0.4, height: 0.72, pace: 0.85 },
    ],
  },
];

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
function makeSpot(originX: number, originZ: number, shoreDirX: number, shoreDirZ: number, zoneLength: number, peelDir: 1 | -1, style: SurfSpotStyle): SurfBreakSpot {
  const alongDirX = -shoreDirZ;
  const alongDirZ = shoreDirX;
  const zoneDepth = 54;
  const at = (along: number, depth: number): { x: number; z: number } => ({
    x: originX + alongDirX * along * peelDir + shoreDirX * depth,
    z: originZ + alongDirZ * along * peelDir + shoreDirZ * depth,
  });
  const lineup = at(-zoneLength * 0.2, -zoneDepth * 0.2);
  const launch = at(zoneLength * 0.16, zoneDepth * 0.02);
  return { originX, originZ, shoreDirX, shoreDirZ, alongDirX, alongDirZ, peelDir, zoneLength, zoneDepth, lineupX: lineup.x, lineupZ: lineup.z, launchX: launch.x, launchZ: launch.z, style };
}

/**
 * Find good breaks all around the island: open water, beach behind it, far enough from each other.
 */
export function findSurfSpots(city: CityState, limit = MAX_SURF_SPOTS): SurfBreakSpot[] {
  const w = city.width;
  const h = city.height;

  const candidates: { score: number; x: number; z: number; sx: number; sz: number; length: number }[] = [];

  const isWorldWater = (wx: number, wz: number): boolean => {
    const c = worldToCell(city, wx, wz);
    if (!c || !inBounds(city, c.x, c.y)) return true; // beyond map edge is open ocean!
    return isWater(city, cellIndex(city, c.x, c.y));
  };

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
      // Place break center well offshore in open ocean so waves break cleanly away from cliffs
      const originX = baseW.x - shoreDirX * 34;
      const originZ = baseW.z - shoreDirZ * 34;

      // Verify generous open-water corridor along the break so waves & surfer have wide room
      let waterHits = 0;
      let totalChecks = 0;
      let beachNearHits = 0;
      for (let a = -45; a <= 45; a += 9) {
        for (let d = -28; d <= 20; d += 9.6) {
          const wx = originX + alongDirX * a + shoreDirX * d;
          const wz = originZ + alongDirZ * a + shoreDirZ * d;
          totalChecks += 1;
          if (isWorldWater(wx, wz)) waterHits += 1;
        }
        // Check that land/beach exists shoreward (+34..+46) along this coastal stretch
        const bx = originX + alongDirX * a + shoreDirX * 40;
        const bz = originZ + alongDirZ * a + shoreDirZ * 40;
        if (!isWorldWater(bx, bz)) beachNearHits += 1;
      }

      const openRatio = waterHits / Math.max(1, totalChecks);
      if (openRatio < 0.90) continue; // Reject tight coves

      // Keep break comfortably visible near the island (not way out past the map corner)
      // (the map is centred on the world origin)
      const distCenter = Math.hypot(originX, originZ);

      let score = openRatio * 120 + beachNearHits * 8 - distCenter * 0.12;
      candidates.push({ score, x: originX, z: originZ, sx: shoreDirX, sz: shoreDirZ, length: openRatio > 0.985 ? 104 : 84 });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.x - b.x || a.z - b.z);
  const spots: SurfBreakSpot[] = [];
  for (const c of candidates) {
    if (spots.length >= limit) break;
    // Room between the breaks, and not twice the same beach
    if (spots.some((o) => Math.hypot(o.originX - c.x, o.originZ - c.z) < 150)) continue;
    const n = spots.length;
    spots.push(makeSpot(c.x, c.z, c.sx, c.sz, c.length, n % 2 === 0 ? 1 : -1, SURF_STYLES[n % SURF_STYLES.length]!));
  }
  if (spots.length > 0) return spots;

  // Safe fallback for exotic/all-water maps: south coast of the map
  return [makeSpot(0, h * CELL_SIZE * 0.32, 0, -1, 84, 1, SURF_STYLES[0]!)];
}
