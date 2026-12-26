/**
 * 0.210: Coastal Breaking & Peeling Waves (KSPS / WaveSystem-inspired).
 *
 * Pure math & simulation core (findSurfBreakSpot, SurfWaveSim, sampleSurfSurface)
 * plus a zero-churn 3D renderer (SurfWavesLayer) attached to CityRenderer so the
 * breaking coastal waves are alive in City view, Walk mode, and Surfing mode.
 */
import * as THREE from "three";
import {
  CELL_SIZE,
  cellCoords,
  cellIndex,
  cellToWorld,
  inBounds,
  isWater,
  worldToCell,
  type CityState,
} from "../../../shared/src/index.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { softDotTexture } from "./softDot.ts";

/** Visible water surface Y matching Cityline's sea plane without z-fighting. */
export const SURF_WATER_Y = 0.14;

/** Number of pre-allocated wave mesh slots (zero geometry churn per frame). */
const WAVE_SLOTS = 3;
const SEG_ALONG = 64;
const SEG_CROSS = 24;
const SPRAY_COUNT = 136;

/** Local cross-section depth span of a single wave ribbon (front trough to back). */
const WAVE_CROSS_MIN = -8.5;
const WAVE_CROSS_MAX = 11.5;
const WAVE_CROSS_SPAN = WAVE_CROSS_MAX - WAVE_CROSS_MIN;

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
}

export interface SurfWaveInstance {
  active: boolean;
  /** Normalized lifecycle progress 0 (building offshore) -> 1 (dying on beach). */
  progress: number;
  /** Peak height of this wave (world units, ~1.9..2.6). */
  peakHeight: number;
  /** Current depth coordinate along shoreDir (from -zoneDepth*0.52 to +zoneDepth*0.48). */
  depthLocal: number;
  /** Current breaking lip lateral coordinate along alongDir. */
  peelAlong: number;
  /** Current lateral peel speed (world units/sec, signed by peelDir). */
  peelSpeed: number;
  /** Forward shoreward travel speed (world units/sec). */
  travelSpeed: number;
  /** Overall amplitude envelope 0..1 (builds offshore, stays strong mid-zone, subsides near beach). */
  envelope: number;
}

export interface SurfSurfaceSample {
  /** Water surface Y in world coordinates. */
  y: number;
  /** Surface normal (unit vector). */
  nx: number;
  ny: number;
  nz: number;
  /** Steepness of the wave face at this point (0..1). */
  faceSlope: number;
  /** Whitewater / broken foam intensity (0..1). */
  foam: number;
  /** True when inside the high-energy curling pocket right ahead of the breaking lip. */
  inPocket: boolean;
  /** True when on a rideable open green wave face. */
  onFace: boolean;
  /** Local curling lip intensity (0..1). */
  lipCurl: number;
  /** Active wave travel speed toward shore (world units/sec). */
  waveSpeed: number;
  /** Active wave peel speed along coast (world units/sec, signed). */
  peelSpeed: number;
  /** Index of dominant wave slot (-1 if flat water). */
  waveIndex: number;
  /** Progress 0..1 of dominant wave. */
  waveProgress: number;
  /** Signed lateral distance from the breaking peak in peelDir (+ = open shoulder, - = whitewater). */
  distToPeel: number;
  /** Local cross-section coordinate relative to dominant wave crest (negative = front trough/face). */
  relDepth: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * KSPS / WaveSystem-inspired open surfable face cross-section.
 * s in [0..1] runs from front trough (0, shore-side) up the steep green face to the crest (~0.42)
 * and smoothly down the offshore back (1.0).
 */
export function crossOpenProfile(s: number): { y: number; z: number } {
  const t = clamp01(s);
  const z = WAVE_CROSS_MIN + t * WAVE_CROSS_SPAN;
  if (t < 0.08) {
    return { y: 0.02 * (t / 0.08), z };
  }
  if (t < 0.46) {
    // Rising concave green face
    const u = (t - 0.08) / 0.38;
    const rise = Math.pow(u, 1.55);
    return { y: 0.02 + 0.98 * rise, z };
  }
  // Smooth tapering offshore back
  const u = (t - 0.46) / 0.54;
  const back = Math.cos(u * Math.PI * 0.5);
  return { y: Math.max(0, back * back), z };
}

/**
 * KSPS / WaveSystem-inspired curling lip / barrel cross-section.
 * Folds z forward (toward the shore/trough) right over the crest so the lip visibly curls!
 */
export function crossBarrelProfile(s: number): { y: number; z: number; lip: number } {
  const t = clamp01(s);
  // Keyframes: [s, normalizedY, localZOffsetFromBase, lipHighlight]
  const keys: readonly [number, number, number, number][] = [
    [0.0, 0.0, -8.5, 0.0],
    [0.12, 0.04, -5.8, 0.0],
    [0.24, 0.24, -3.4, 0.04],
    [0.35, 0.68, -1.65, 0.18],
    [0.44, 1.02, -0.65, 0.62],
    [0.50, 1.14, -1.35, 0.96], // Steep Mundaka-style overhanging curling crest!
    [0.56, 1.04, -2.55, 1.0],  // Lip pitching cleanly forward over hollow pocket
    [0.62, 0.80, -2.25, 0.82], // Plunging lip tip above the trough
    [0.68, 0.66, -0.25, 0.28],
    [0.78, 0.42, 3.2, 0.06],
    [0.90, 0.14, 7.4, 0.0],
    [1.0, 0.0, 11.5, 0.0],
  ];
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1]![0]) i += 1;
  const a = keys[i]!;
  const b = keys[i + 1]!;
  const u = smoothstep((t - a[0]) / Math.max(1e-6, b[0] - a[0]));
  return {
    y: lerp(a[1], b[1], u),
    z: lerp(a[2], b[2], u),
    lip: lerp(a[3], b[3], u),
  };
}

/**
 * Evaluate a single wave's local height, curl displacement, foam, and pocket factor
 * at lateral coordinate `along` and cross-section parameter `s` (0..1).
 */
function evalWaveCrossVertex(
  wave: SurfWaveInstance,
  zoneLength: number,
  peelDir: 1 | -1,
  along: number,
  s: number,
): { y: number; localDepth: number; foam: number; lip: number; pocket: number } {
  const halfLen = zoneLength * 0.5;
  // Taper ends cleanly into flat ocean
  const endFade = 1 - smoothstep((Math.abs(along) - halfLen * 0.76) / Math.max(1, halfLen * 0.24));
  const amp = wave.peakHeight * wave.envelope * endFade;
  if (amp <= 0.01) {
    return { y: 0, localDepth: WAVE_CROSS_MIN + s * WAVE_CROSS_SPAN, foam: 0, lip: 0, pocket: 0 };
  }

  // Signed distance along coast from breaking peel point:
  // distPeel < 0 => broken whitewater section; ~0 => curling lip/pocket; > 0 => clean open shoulder
  const distPeel = (along - wave.peelAlong) * peelDir;

  const open = crossOpenProfile(s);
  const barrel = crossBarrelProfile(s);

  // Barrel curl strongest right around distPeel in [-3.5 .. +4.5]
  const barrelWeight = Math.exp(-Math.pow((distPeel - 0.5) / 4.2, 2)) * clamp01(wave.envelope * 1.15);

  // Broken whitewater bore behind the peel point
  const brokenMask = smoothstep((-distPeel - 0.6) / 4.5);
  // Shoulder gradually mellows further away from the pocket
  const shoulderScale = distPeel > 4 ? clamp(1 - (distPeel - 4) / (zoneLength * 0.85), 0.34, 1) : 1;

  // Height & cross-section Z blend
  let hNorm = lerp(open.y, barrel.y, barrelWeight) * shoulderScale;
  let zCross = lerp(open.z, barrel.z, barrelWeight);

  // In the broken whitewater section, the crest collapses into a churning foaming bore
  if (brokenMask > 0.01) {
    const boreProfile = Math.exp(-Math.pow((s - 0.38) / 0.24, 2));
    const chop = 0.08 * Math.sin(along * 0.75 + s * 14 + wave.progress * 26);
    const brokenH = (0.48 * boreProfile + Math.max(0, chop) * boreProfile);
    hNorm = lerp(hNorm, brokenH, brokenMask * 0.85);
    zCross = lerp(zCross, open.z - 0.45 * boreProfile, brokenMask * 0.85);
  }

  // Near the very end of the wave lifecycle (wash onto beach), soften into whitewater wash
  const washMask = smoothstep((wave.progress - 0.80) / 0.20);
  const foam = clamp01(
    Math.max(
      brokenMask * smoothstep(1 - Math.abs(s - 0.36) / 0.38) * 0.95,
      barrel.lip * barrelWeight * 0.9,
      washMask * smoothstep(1 - Math.abs(s - 0.38) / 0.42) * 0.85,
    ),
  );
  const lip = clamp01(barrel.lip * barrelWeight * (1 - brokenMask * 0.6));
  const pocket = clamp01(Math.exp(-Math.pow((distPeel - 2.6) / 4.5, 2)) * (1 - brokenMask * 0.7));

  return {
    y: Math.max(0, hNorm * amp),
    localDepth: zCross,
    foam,
    lip,
    pocket,
  };
}

/**
 * Auto-detect ONE great coastal surf break spot off the island on any map (new or existing save).
 * Looks for an open coastal stretch with clean offshore water so waves roll cleanly along the coast.
 */
export function findSurfBreakSpot(city: CityState, preferredHarborCell = -1): SurfBreakSpot {
  const w = city.width;
  const h = city.height;

  // Locate preferred harbor (or any harbor on the map) as a soft proximity preference
  let harborWorld: { x: number; z: number } | null = null;
  if (preferredHarborCell >= 0 && preferredHarborCell < w * h) {
    const hc = cellCoords(city, preferredHarborCell);
    harborWorld = cellToWorld(city, hc.x, hc.y);
  } else {
    for (let i = 0; i < city.services.length; i += 1) {
      if (city.services[i] === 5 /* harbor */) {
        const hc = cellCoords(city, i);
        harborWorld = cellToWorld(city, hc.x, hc.y);
        break;
      }
    }
  }

  let bestScore = -1e9;
  let bestSpot: SurfBreakSpot | null = null;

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
      for (let a = -36; a <= 36; a += 9) {
        for (let d = -24; d <= 14; d += 9.5) {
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
      const mapCenterX = (w * CELL_SIZE) * 0.5;
      const mapCenterZ = (h * CELL_SIZE) * 0.5;
      const distCenter = Math.hypot(originX - mapCenterX, originZ - mapCenterZ);

      let score = openRatio * 120 + beachNearHits * 8 - distCenter * 0.12;
      if (harborWorld) {
        const dHarbor = Math.hypot(originX - harborWorld.x, originZ - harborWorld.z);
        // Prefer a surf break reasonably close to the harbor (~30..90u away)
        score += Math.max(0, 65 - Math.abs(dHarbor - 48) * 0.65);
      }

      if (score > bestScore) {
        bestScore = score;
        const zoneLength = 76;
        const zoneDepth = 46;
        const peelDir: 1 | -1 = 1;
        bestSpot = {
          originX,
          originZ,
          shoreDirX,
          shoreDirZ,
          alongDirX,
          alongDirZ,
          peelDir,
          zoneLength,
          zoneDepth,
          lineupX: originX + alongDirX * (-zoneLength * 0.16) + shoreDirX * (-zoneDepth * 0.18),
          lineupZ: originZ + alongDirZ * (-zoneLength * 0.16) + shoreDirZ * (-zoneDepth * 0.18),
          launchX: originX + alongDirX * (zoneLength * 0.08) + shoreDirX * (zoneDepth * 0.12),
          launchZ: originZ + alongDirZ * (zoneLength * 0.08) + shoreDirZ * (zoneDepth * 0.12),
        };
      }
    }
  }

  if (bestSpot) return bestSpot;

  // Safe fallback for exotic/all-water maps: south coast of the map
  const cx = (w * CELL_SIZE) * 0.5;
  const cz = (h * CELL_SIZE) * 0.82;
  return {
    originX: cx,
    originZ: cz,
    shoreDirX: 0,
    shoreDirZ: -1,
    alongDirX: 1,
    alongDirZ: 0,
    peelDir: 1,
    zoneLength: 76,
    zoneDepth: 46,
    lineupX: cx - 8,
    lineupZ: cz + 7,
    launchX: cx + 4,
    launchZ: cz - 4,
  };
}

/**
 * Pure deterministic simulation of periodic coastal breaking wave sets.
 * Can be stepped in Node unit tests or in the Three.js render loop.
 */
export class SurfWaveSim {
  readonly spot: SurfBreakSpot;
  readonly waves: SurfWaveInstance[];
  time = 0;
  private setTimer = 0;
  private wavesInCurrentSet = 0;
  private inLull = false;
  private nextSlot = 0;
  private waveCounter = 0;

  constructor(spot: SurfBreakSpot) {
    this.spot = spot;
    this.waves = Array.from({ length: WAVE_SLOTS }, () => ({
      active: false,
      progress: 0,
      peakHeight: 2.35,
      depthLocal: -spot.zoneDepth * 0.5,
      peelAlong: -spot.zoneLength * 0.32 * spot.peelDir,
      peelSpeed: 4.5 * spot.peelDir,
      travelSpeed: 3.4,
      envelope: 0,
    }));

    // Pre-seed two live waves so the coastline is immediately breaking & surfable!
    this.spawnWave(0.18, 3.05);
    this.spawnWave(0.56, 2.8);
    this.wavesInCurrentSet = 2;
    this.setTimer = 4.0;
  }

  private spawnWave(initialProgress = 0, customHeight?: number): void {
    const slot = this.waves[this.nextSlot % WAVE_SLOTS]!;
    this.nextSlot = (this.nextSlot + 1) % WAVE_SLOTS;
    this.waveCounter += 1;

    // Mundaka-inspired sculptural wave height variation (2.75..3.35 world units)
    const hVar = 2.75 + 0.6 * (0.5 + 0.5 * Math.sin(this.waveCounter * 1.9));
    slot.active = true;
    slot.progress = initialProgress;
    slot.peakHeight = customHeight ?? hVar;
    slot.travelSpeed = 3.25 + (slot.peakHeight - 2.2) * 0.45;
    slot.peelSpeed = (4.4 + (slot.peakHeight - 2.2) * 0.5) * this.spot.peelDir;
    this.syncWaveKinematics(slot);
  }

  private syncWaveKinematics(w: SurfWaveInstance): void {
    const p = clamp01(w.progress);
    const halfD = this.spot.zoneDepth * 0.5;
    w.depthLocal = lerp(-halfD * 1.05, halfD * 0.95, p);

    // Peel point moves smoothly along the coast from -0.34*L to +0.38*L in peelDir
    const peelT = smoothstep(clamp01((p - 0.12) / 0.76));
    const startAlong = -this.spot.zoneLength * 0.34 * this.spot.peelDir;
    const endAlong = this.spot.zoneLength * 0.38 * this.spot.peelDir;
    w.peelAlong = lerp(startAlong, endAlong, peelT);

    // Build smoothly offshore (0..0.18), stay full-power mid-break, subside gently at beach (0.82..1)
    const build = smoothstep(p / 0.18);
    const subside = 1 - smoothstep((p - 0.80) / 0.20);
    w.envelope = build * subside;
  }

  /** Advance wave sets by dt seconds. */
  step(dt: number): void {
    const cdt = Math.min(0.08, Math.max(0, dt));
    this.time += cdt;

    // Periodic sets: 3 waves spaced 9.5s apart, then 8.5s calm lull for easy paddling back out
    this.setTimer -= cdt;
    if (this.setTimer <= 0) {
      if (this.inLull) {
        this.inLull = false;
        this.wavesInCurrentSet = 0;
        this.spawnWave(0);
        this.wavesInCurrentSet = 1;
        this.setTimer = 9.5;
      } else if (this.wavesInCurrentSet < 3) {
        this.spawnWave(0);
        this.wavesInCurrentSet += 1;
        this.setTimer = this.wavesInCurrentSet >= 3 ? 8.5 : 9.5;
        if (this.wavesInCurrentSet >= 3) this.inLull = true;
      } else {
        this.inLull = true;
        this.setTimer = 8.5;
      }
    }

    const totalDist = this.spot.zoneDepth * 1.0;
    for (const w of this.waves) {
      if (!w.active) continue;
      w.progress += (w.travelSpeed / Math.max(1, totalDist)) * cdt;
      if (w.progress >= 1) {
        w.active = false;
        w.envelope = 0;
        continue;
      }
      this.syncWaveKinematics(w);
    }
  }

  /** Convert world (wx, wz) into local surf-zone coordinates (along, depth). */
  worldToLocal(wx: number, wz: number): { along: number; depth: number } {
    const dx = wx - this.spot.originX;
    const dz = wz - this.spot.originZ;
    return {
      along: dx * this.spot.alongDirX + dz * this.spot.alongDirZ,
      depth: dx * this.spot.shoreDirX + dz * this.spot.shoreDirZ,
    };
  }

  /** Convert local surf-zone (along, depth) back to world (x, z). */
  localToWorld(along: number, depth: number): { x: number; z: number } {
    return {
      x: this.spot.originX + this.spot.alongDirX * along + this.spot.shoreDirX * depth,
      z: this.spot.originZ + this.spot.alongDirZ * along + this.spot.shoreDirZ * depth,
    };
  }

  /** Raw wave elevation at world (wx, wz) without normal finite-difference. */
  private sampleHeightRaw(wx: number, wz: number): {
    y: number;
    foam: number;
    lip: number;
    pocket: number;
    waveIndex: number;
    waveSpeed: number;
    peelSpeed: number;
    waveProgress: number;
    distToPeel: number;
    relDepth: number;
  } {
    const { along, depth } = this.worldToLocal(wx, wz);
    // Gentle background ocean swell so water feels alive even during lulls
    const bgSwell =
      0.06 * Math.sin(depth * 0.22 - this.time * 1.45) +
      0.03 * Math.cos(along * 0.14 + this.time * 0.9);

    let yAdd = 0;
    let maxFoam = 0;
    let maxLip = 0;
    let maxPocket = 0;
    let domIdx = -1;
    let domScore = 0;
    let domSpeed = 0;
    let domPeel = 0;
    let domProg = 0;
    let domDistPeel = 0;
    let domRelDepth = 99;

    const halfLen = this.spot.zoneLength * 0.54;
    if (Math.abs(along) <= halfLen) {
      for (let i = 0; i < this.waves.length; i += 1) {
        const w = this.waves[i]!;
        if (!w.active || w.envelope <= 0.01) continue;
        // relDepth < 0 is in front of the crest (shore-side face/trough), > 0 is offshore back
        // Note: wave travels in +shoreDir, so shore-side front is depth > w.depthLocal!
        // Map front-of-wave (depth = w.depthLocal + 6.5) -> s = 0, back (depth = w.depthLocal - 8.5) -> s = 1
        const relShore = w.depthLocal - depth; // -6.5 (front trough) .. +8.5 (offshore back)
        if (relShore < WAVE_CROSS_MIN || relShore > WAVE_CROSS_MAX) continue;
        const s = (relShore - WAVE_CROSS_MIN) / WAVE_CROSS_SPAN;
        const v = evalWaveCrossVertex(w, this.spot.zoneLength, this.spot.peelDir, along, s);
        yAdd += v.y;
        if (v.foam > maxFoam) maxFoam = v.foam;
        if (v.lip > maxLip) maxLip = v.lip;
        if (v.pocket > maxPocket) maxPocket = v.pocket;
        if (v.y > domScore) {
          domScore = v.y;
          domIdx = i;
          domSpeed = w.travelSpeed;
          domPeel = w.peelSpeed;
          domProg = w.progress;
          domDistPeel = (along - w.peelAlong) * this.spot.peelDir;
          domRelDepth = relShore;
        }
      }
    }

    return {
      y: SURF_WATER_Y + bgSwell + yAdd,
      foam: maxFoam,
      lip: maxLip,
      pocket: maxPocket,
      waveIndex: domIdx,
      waveSpeed: domSpeed,
      peelSpeed: domPeel,
      waveProgress: domProg,
      distToPeel: domDistPeel,
      relDepth: domRelDepth,
    };
  }

  /**
   * Sample exact wave surface height, normal, face steepness, foam & pocket flags at world (wx, wz).
   */
  sampleSurface(wx: number, wz: number): SurfSurfaceSample {
    const c = this.sampleHeightRaw(wx, wz);
    const eps = 0.55;
    const hx = this.sampleHeightRaw(wx + eps, wz).y - this.sampleHeightRaw(wx - eps, wz).y;
    const hz = this.sampleHeightRaw(wx, wz + eps).y - this.sampleHeightRaw(wx, wz - eps).y;
    const dx = -hx / (2 * eps);
    const dz = -hz / (2 * eps);
    const inv = 1 / Math.hypot(dx, 1, dz);
    const nx = dx * inv;
    const ny = inv;
    const nz = dz * inv;

    // Slope pointing shoreward (+shoreDir) indicates the rideable front wave face!
    const shoreSlope = nx * this.spot.shoreDirX + nz * this.spot.shoreDirZ;
    const faceSlope = clamp01(shoreSlope * 1.65);
    const onFace =
      c.waveIndex >= 0 &&
      c.relDepth < 1.2 &&
      c.relDepth > -6.0 &&
      (faceSlope > 0.14 || c.y > SURF_WATER_Y + 0.35);
    const inPocket = onFace && c.pocket > 0.42 && c.foam < 0.72;

    return {
      y: c.y,
      nx,
      ny,
      nz,
      faceSlope,
      foam: c.foam,
      inPocket,
      onFace,
      lipCurl: c.lip,
      waveSpeed: c.waveSpeed,
      peelSpeed: c.peelSpeed,
      waveIndex: c.waveIndex,
      waveProgress: c.waveProgress,
      distToPeel: c.distToPeel,
      relDepth: c.relDepth,
    };
  }
}

/**
 * Zero-churn 3D renderer for the coastal breaking waves, spray particles, and lineup buoys.
 * Added directly to CityRenderer's scene so waves roll visibly along the coast at all times.
 */
export interface SurfOceanUniforms {
  deep: THREE.Color;
  mid: THREE.Color;
  shallow: THREE.Color;
  lagoon: THREE.Color;
  night: number;
  sunDir: THREE.Vector3;
  time: number;
}

export class SurfWavesLayer {
  readonly group = new THREE.Group();
  sim: SurfWaveSim | null = null;

  private readonly waveMeshes: THREE.Mesh[] = [];
  private readonly wavePos: THREE.BufferAttribute[] = [];
  private readonly waveCol: THREE.BufferAttribute[] = [];
  private readonly waveAlpha: THREE.BufferAttribute[] = [];
  private readonly waveData: THREE.BufferAttribute[] = [];
  private readonly waveUniforms = {
    uWaveTime: { value: 0 },
    uWaveNight: { value: 0 },
    uWaveDeep: { value: new THREE.Color(0x17608c) },
    uWaveMid: { value: new THREE.Color(0x2176a4) },
    uWaveLagoon: { value: new THREE.Color(0x4fd4c4) },
    uWaveSunDir: { value: new THREE.Vector3(0.55, 0.35, -0.4) },
  };
  private readonly sprayMat: THREE.PointsMaterial;
  private readonly sprayGeo: THREE.BufferGeometry;
  private readonly sprayPos: Float32Array;
  private readonly sprayVel: Float32Array;
  private readonly sprayLife: Float32Array;
  private readonly sprayPoints: THREE.Points;
  private sprayCursor = 0;

  private readonly buoys: THREE.Group[] = [];
  private mapSeedKey = "";

  constructor() {
    this.group.name = "surf-waves-layer";

    const waveMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.20,
      metalness: 0.06,
      transparent: true,
      opacity: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wu = this.waveUniforms;
    waveMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaveTime = wu.uWaveTime;
      shader.uniforms.uWaveNight = wu.uWaveNight;
      shader.uniforms.uWaveDeep = wu.uWaveDeep;
      shader.uniforms.uWaveMid = wu.uWaveMid;
      shader.uniforms.uWaveLagoon = wu.uWaveLagoon;
      shader.uniforms.uWaveSunDir = wu.uWaveSunDir;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           attribute float aWaveAlpha;
           attribute vec3 aWaveData;
           varying float vWaveAlpha;
           varying vec3 vWaveData;
           varying vec3 vWaveWorld;
           varying vec3 vWaveNorm;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           vWaveAlpha = aWaveAlpha;
           vWaveData = aWaveData;
           vWaveWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
           vWaveNorm = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
           uniform float uWaveTime;
           uniform float uWaveNight;
           uniform vec3 uWaveDeep;
           uniform vec3 uWaveMid;
           uniform vec3 uWaveLagoon;
           uniform vec3 uWaveSunDir;
           varying float vWaveAlpha;
           varying vec3 vWaveData;
           varying vec3 vWaveWorld;
           varying vec3 vWaveNorm;
           float wHash(vec2 p) {
             return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
           }
           float wNoise(vec2 p) {
             vec2 i = floor(p);
             vec2 f = fract(p);
             vec2 u = f * f * (3.0 - 2.0 * f);
             return mix(
               mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
               mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x),
               u.y
             );
           }`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
           float wFoam = vWaveData.x;
           float wLip = vWaveData.y;
           float wFace = vWaveData.z;
           vec2 wp = vWaveWorld.xz;
           // Animated dual-layer ocean ripples & lacy whitewater froth (WaveSystem-inspired)
           float rip1 = wNoise(wp * 0.42 + vec2(uWaveTime * 0.65, -uWaveTime * 0.42));
           float rip2 = wNoise(wp * 1.15 - vec2(uWaveTime * 0.85, uWaveTime * 0.55) + rip1 * 1.4);
           float froth = wNoise(wp * 1.85 + vec2(uWaveTime * 1.35, uWaveTime * 0.75) + rip2 * 1.2);
           // Base water matches live ocean time-of-day color (dark navy at night, deep ocean blue by day)
           vec3 deepCol = mix(uWaveDeep * 0.88, uWaveMid, 0.35 + rip1 * 0.25);
           // Translucent emerald-turquoise subsurface glow on thin steep face & barrel lip
           vec3 sssCol = mix(uWaveMid, uWaveLagoon * vec3(0.86, 1.06, 0.96), 0.72) * mix(1.08, 0.42, uWaveNight);
           float sssMask = smoothstep(0.18, 0.92, wFace) * (0.45 + 0.55 * rip2) * (1.0 - wFoam * 0.65);
           vec3 waterCol = mix(deepCol, sssCol, clamp(sssMask + wLip * 0.35, 0.0, 1.0));
           // Subtle ripple specular/crest modulation
           waterCol *= 0.92 + 0.16 * rip2;
           // Crisp textured whitewater foam & curling lip streaks (dimmed gently at night so never neon)
           float foamTex = smoothstep(0.22, 0.76, wFoam * 0.85 + froth * 0.42 * clamp(wFoam * 1.5 + wLip, 0.0, 1.0));
           float lipStreaks = smoothstep(0.32, 0.82, wLip * 0.9 + rip2 * 0.38) * 0.88;
           float totalFoam = clamp(max(foamTex, lipStreaks), 0.0, 1.0);
           vec3 foamCol = mix(vec3(0.95, 0.98, 1.0), vec3(0.42, 0.50, 0.64), uWaveNight * 0.78);
           diffuseColor.rgb = mix(waterCol, foamCol, totalFoam);
           // Smooth 4-edge alpha feathering to 0 so the wave emerges organically from the ocean with zero seam
           float edgeAlpha = clamp(vWaveAlpha, 0.0, 1.0);
           diffuseColor.a = smoothstep(0.0, 1.0, edgeAlpha) * mix(0.88, 0.98, totalFoam);
           if (diffuseColor.a < 0.01) discard;`,
        )
        .replace(
          "#include <opaque_fragment>",
          `vec3 wView = normalize(vViewPosition);
           float wFres = pow(1.0 - abs(dot(normal, wView)), 2.8);
           outgoingLight += mix(vec3(0.10, 0.20, 0.26), vec3(0.03, 0.05, 0.10), uWaveNight) * wFres * 0.45 * (1.0 - vWaveData.x * 0.7);
           #include <opaque_fragment>`,
        );
    };
    waveMat.customProgramCacheKey = () => "cityline-surf-wave-mundaka-v1";

    const vCount = (SEG_ALONG + 1) * (SEG_CROSS + 1);
    const indices: number[] = [];
    for (let ia = 0; ia < SEG_ALONG; ia += 1) {
      for (let ic = 0; ic < SEG_CROSS; ic += 1) {
        const a = ia * (SEG_CROSS + 1) + ic;
        const b = a + 1;
        const c = a + (SEG_CROSS + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    for (let slot = 0; slot < WAVE_SLOTS; slot += 1) {
      const geo = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(vCount * 3), 3);
      const col = new THREE.BufferAttribute(new Float32Array(vCount * 3), 3);
      const alpha = new THREE.BufferAttribute(new Float32Array(vCount), 1);
      const data = new THREE.BufferAttribute(new Float32Array(vCount * 3), 3);
      geo.setAttribute("position", pos);
      geo.setAttribute("color", col);
      geo.setAttribute("aWaveAlpha", alpha);
      geo.setAttribute("aWaveData", data);
      geo.setIndex(indices);
      const mesh = new THREE.Mesh(geo, waveMat);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.waveMeshes.push(mesh);
      this.wavePos.push(pos);
      this.waveCol.push(col);
      this.waveAlpha.push(alpha);
      this.waveData.push(data);
    }

    // Lip spray particles
    this.sprayPos = new Float32Array(SPRAY_COUNT * 3);
    this.sprayVel = new Float32Array(SPRAY_COUNT * 3);
    this.sprayLife = new Float32Array(SPRAY_COUNT);
    this.sprayGeo = new THREE.BufferGeometry();
    this.sprayGeo.setAttribute("position", new THREE.BufferAttribute(this.sprayPos, 3));
    this.sprayMat = new THREE.PointsMaterial({
      color: 0xf4fbff,
      size: 0.72,
      map: softDotTexture(),
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    });
    this.sprayPoints = new THREE.Points(this.sprayGeo, this.sprayMat);
    this.sprayPoints.frustumCulled = false;
    this.sprayPoints.renderOrder = 5;
    this.group.add(this.sprayPoints);

    // Two subtle floating lineup buoys marking the surf break
    const buoyRedMat = new THREE.MeshStandardMaterial({ color: 0xe65232, roughness: 0.45, metalness: 0.08 });
    const buoyWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e1, roughness: 0.5, metalness: 0.05 });
    for (let i = 0; i < 2; i += 1) {
      const buoy = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.38, 10), buoyRedMat);
      base.position.y = 0.08;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.24, 10), buoyWhiteMat);
      stripe.position.y = 0.34;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.52, 6), buoyWhiteMat);
      mast.position.y = 0.68;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.04), buoyRedMat);
      flag.position.set(0.17, 0.84, 0);
      buoy.add(base, stripe, mast, flag);
      buoy.visible = false;
      this.group.add(buoy);
      this.buoys.push(buoy);
    }
  }

  /** Sync surf break placement when city map/seed changes. */
  sync(city: CityState): void {
    const key = `${city.gen?.seed ?? 0}:${city.width}x${city.height}`;
    if (key === this.mapSeedKey && this.sim) return;
    this.mapSeedKey = key;
    const spot = findSurfBreakSpot(city);
    this.sim = new SurfWaveSim(spot);
    for (const b of this.buoys) b.visible = true;
    this.updateMeshes(0);
  }

  /** Advance waves & update pre-allocated vertex buffers in-place, matching live ocean time-of-day colors. */
  update(dt: number, ocean?: SurfOceanUniforms): void {
    if (ocean) {
      this.waveUniforms.uWaveDeep.value.copy(ocean.deep);
      this.waveUniforms.uWaveMid.value.copy(ocean.mid);
      this.waveUniforms.uWaveLagoon.value.copy(ocean.lagoon);
      this.waveUniforms.uWaveNight.value = ocean.night;
      this.waveUniforms.uWaveSunDir.value.copy(ocean.sunDir);
      this.waveUniforms.uWaveTime.value = ocean.time;
      const sprayBri = lerp(0.97, 0.45, ocean.night);
      this.sprayMat.color.setRGB(sprayBri * 0.96, sprayBri * 0.99, sprayBri);
      this.sprayMat.opacity = lerp(0.76, 0.42, ocean.night);
    }
    if (!this.sim) return;
    this.sim.step(dt);
    this.updateMeshes(dt);
  }

  private emitSpray(wx: number, wy: number, wz: number, vx: number, vy: number, vz: number): void {
    const idx = this.sprayCursor;
    this.sprayCursor = (this.sprayCursor + 1) % SPRAY_COUNT;
    const p3 = idx * 3;
    this.sprayPos[p3] = wx;
    this.sprayPos[p3 + 1] = wy;
    this.sprayPos[p3 + 2] = wz;
    this.sprayVel[p3] = vx;
    this.sprayVel[p3 + 1] = vy;
    this.sprayVel[p3 + 2] = vz;
    this.sprayLife[idx] = 0.55 + Math.random() * 0.45;
  }

  private updateMeshes(dt: number): void {
    const sim = this.sim;
    if (!sim) return;
    const spot = sim.spot;
    const halfLen = spot.zoneLength * 0.5;

    for (let slot = 0; slot < WAVE_SLOTS; slot += 1) {
      const wave = sim.waves[slot]!;
      const mesh = this.waveMeshes[slot]!;
      if (!wave.active || wave.envelope <= 0.015) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;

      const posAttr = this.wavePos[slot]!;
      const colAttr = this.waveCol[slot]!;
      const alphaAttr = this.waveAlpha[slot]!;
      const dataAttr = this.waveData[slot]!;
      const pArr = posAttr.array as Float32Array;
      const cArr = colAttr.array as Float32Array;
      const aArr = alphaAttr.array as Float32Array;
      const dArr = dataAttr.array as Float32Array;

      let ptr = 0;
      let vIdx = 0;
      for (let ia = 0; ia <= SEG_ALONG; ia += 1) {
        const uAlong = ia / SEG_ALONG;
        const along = lerp(-halfLen, halfLen, uAlong);
        // Smooth lateral edge feathering to 0 at both left & right ends
        const alongEdge = smoothstep(Math.min(uAlong, 1 - uAlong) / 0.16);
        for (let ic = 0; ic <= SEG_CROSS; ic += 1) {
          const s = ic / SEG_CROSS;
          // Smooth front & back cross-section feathering to 0 at s=0 and s=1
          const crossEdge = smoothstep(Math.min(s, 1 - s) / 0.16);
          const v = evalWaveCrossVertex(wave, spot.zoneLength, spot.peelDir, along, s);
          const edgeMask = alongEdge * crossEdge;
          const depth = wave.depthLocal - v.localDepth;
          const wx = spot.originX + spot.alongDirX * along + spot.shoreDirX * depth;
          const wz = spot.originZ + spot.alongDirZ * along + spot.shoreDirZ * depth;
          const hVal = v.y * edgeMask;
          const wy = SURF_WATER_Y + hVal - 0.03 * (1 - clamp01(hVal * 1.8));

          pArr[ptr] = wx;
          pArr[ptr + 1] = wy;
          pArr[ptr + 2] = wz;

          const faceT = clamp01(hVal / Math.max(0.5, wave.peakHeight));
          cArr[ptr] = 1;
          cArr[ptr + 1] = 1;
          cArr[ptr + 2] = 1;

          dArr[ptr] = v.foam * edgeMask;
          dArr[ptr + 1] = v.lip * edgeMask;
          dArr[ptr + 2] = faceT;

          // Alpha smoothly reaches 0 at all 4 perimeter edges and where wave is flat
          const riseVis = clamp01(hVal * 1.65 + v.foam * 0.95);
          aArr[vIdx] = edgeMask * clamp01(wave.envelope * 1.1) * Math.max(riseVis, edgeMask * 0.45);
          ptr += 3;
          vIdx += 1;
        }
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      dataAttr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();

      // Emit crisp white sea-spray right off the peeling lip!
      if (dt > 0 && wave.envelope > 0.35) {
        const lipWorld = sim.localToWorld(wave.peelAlong, wave.depthLocal + 1.5);
        const lipY = SURF_WATER_Y + wave.peakHeight * wave.envelope * 0.92;
        for (let k = 0; k < 2; k += 1) {
          this.emitSpray(
            lipWorld.x + (Math.random() - 0.5) * 1.6,
            lipY + (Math.random() - 0.5) * 0.3,
            lipWorld.z + (Math.random() - 0.5) * 1.6,
            -spot.shoreDirX * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.2,
            1.4 + Math.random() * 1.8,
            -spot.shoreDirZ * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.2,
          );
        }
      }
    }

    // Update spray particles
    if (dt > 0) {
      for (let i = 0; i < SPRAY_COUNT; i += 1) {
        if (this.sprayLife[i]! <= 0) {
          this.sprayPos[i * 3 + 1] = -999;
          continue;
        }
        this.sprayLife[i] = this.sprayLife[i]! - dt;
        const p3 = i * 3;
        this.sprayVel[p3 + 1] = this.sprayVel[p3 + 1]! - 5.8 * dt;
        this.sprayPos[p3] = this.sprayPos[p3]! + this.sprayVel[p3]! * dt;
        this.sprayPos[p3 + 1] = this.sprayPos[p3 + 1]! + this.sprayVel[p3 + 1]! * dt;
        this.sprayPos[p3 + 2] = this.sprayPos[p3 + 2]! + this.sprayVel[p3 + 2]! * dt;
        if (this.sprayPos[p3 + 1]! < SURF_WATER_Y) {
          this.sprayLife[i] = 0;
          this.sprayPos[p3 + 1] = -999;
        }
      }
      (this.sprayGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    }

    // Bob the two lineup buoys gently on the swell
    const buoyCoords = [
      sim.localToWorld(-spot.zoneLength * 0.28, -spot.zoneDepth * 0.24),
      sim.localToWorld(spot.zoneLength * 0.26, -spot.zoneDepth * 0.24),
    ];
    for (let i = 0; i < this.buoys.length; i += 1) {
      const b = this.buoys[i]!;
      const p = buoyCoords[i]!;
      const sample = sim.sampleSurface(p.x, p.z);
      b.position.set(p.x, sample.y, p.z);
      b.rotation.z = Math.sin(sim.time * 1.9 + i * 1.7) * 0.14;
      b.rotation.x = Math.cos(sim.time * 1.5 + i * 1.1) * 0.12;
    }
  }

  dispose(): void {
    disposeObject3D(this.group);
  }
}
