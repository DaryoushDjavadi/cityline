/**
 * 0.210: Coastal Breaking & Peeling Waves (KSPS / WaveSystem-inspired).
 *
 * Pure math & simulation core (findSurfBreakSpot, SurfWaveSim, sampleSurfSurface)
 * plus a zero-churn 3D renderer (SurfWavesLayer) attached to CityRenderer so the
 * breaking coastal waves are alive in City view, Walk mode, and Surfing mode.
 */
import { islandPlace, monsterSurf, seaState, spotSurf, WAVE_METRES, type IslandPlace, type SwellState, type SpotSurf } from "../../../shared/src/swell.ts";
import * as THREE from "three";
import { CELL_SIZE,
  ServiceKind,
  cellCoords,
  cellToWorld,
  crestBend,
  MONSTER_STYLE,
  SURF_STYLES,
  WAVE_KINDS,
  reefKind,
  plainWave,
  type WaveTune,
  type SurfSpotStyle,
  coastKey,
  findSurfSpots,
  pierPieces,
  pierWaveCeiling,
  sectionAt,
  type CityState,
  type SurfBreakSpot,
  type SurfSectionKind,
} from "../../../shared/src/index.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { softDotTexture } from "./softDot.ts";
import { REEF_TILE, reefFloorTexture } from "./reefFloor.ts";

import { buildCoastReef, reefFloor } from "./coastReef.ts";
import { WaveDebugOverlay } from "./waveDebug.ts";
export { findSurfBreakSpot, findSurfSpots, type SurfBreakSpot, type SurfSectionKind } from "../../../shared/src/index.ts";

/** Visible water surface Y matching Cityline's sea plane without z-fighting. */
export const SURF_WATER_Y = 0.14;

/** Number of pre-allocated wave mesh slots per spot (zero geometry churn per frame). */
export const WAVE_SLOTS = 8;
/** The swell is visible this long (share of a run) before it reaches the reef. */
export const LEAD = 0.72;
/** Behind the reef it rolls on as white water until here. */
export const RUN_OUT = 1.32;
/** Share of a wave's way it breaks along: from the first lip to the last bit of open wall. */
const GAIT = 17;
const BREAKS = { from: 0.14, over: 0.8 };
/** The swell line is longer than the part that breaks: its ends fade out in the open sea. */
const REACH = 1.7;
/** Places along a wave where the way to the land is measured. */
const LAND_STEPS = 96;
/** Over these last metres a wave runs out on the beach. */
const RUN_UP = 24;
export const SEG_ALONG = 88;
export const SEG_CROSS = 34;
const DROPS = 420;
const MIST = 130;
/** Local cross-section depth span of a single wave ribbon (front trough to back). */
export const WAVE_CROSS_MIN = -9;
export const WAVE_CROSS_MAX = 12;
export const WAVE_CROSS_SPAN = WAVE_CROSS_MAX - WAVE_CROSS_MIN;


export interface SurfWaveInstance {
  active: boolean;
  /** Normalized lifecycle progress 0 (building offshore) -> 1 (dying on beach). */
  progress: number;
  /** Peak height of this wave (metres, about 3..8, on the monster reef 10..16). */
  peakHeight: number;
  /** Current depth coordinate along shoreDir (from -zoneDepth*0.52 to +zoneDepth*0.48). */
  depthLocal: number;
  /** Current breaking lip lateral coordinate along alongDir. */
  peelAlong: number;
  /** Current lateral peel speed (world units/sec, signed by peelDir). */
  peelSpeed: number;
  /** Forward shoreward travel speed over the reef (world units/sec). */
  travelSpeed: number;
  /** Speed right now: the open sea is deep, there the same wave runs faster. */
  speedNow: number;
  /** Share of the ride 0..1 where the breaking point is now. */
  ride: number;
  /** Every wave is a bit different: where it peaks, how it lies and bends, how hollow it is. */
  shift: number;
  skew: number;
  bend: number;
  hollow: number;
  /** Its character, worked out from the numbers above so that friends see the same wave. */
  mood: WaveMood;
  /** Overall amplitude envelope 0..1 (builds offshore, stays strong mid-zone, subsides near beach). */
  envelope: number;
  /** Smooth visual opacity envelope 0..1 for pop-free fade-in offshore and fade-out at beach. */
  fade: number;
  /** Progressive breaking readiness 0..1 so offshore swells never throw a lip prematurely. */
  breakGate: number;
}

export type WavePhaseKind = "swell" | "steepen" | "breaking" | "whitewater" | "decay";

export function wavePhaseOf(w: SurfWaveInstance): WavePhaseKind {
  if (w.progress < 0.02) return "swell";
  if (w.progress < 0.16) return "steepen";
  if (w.progress < 0.88) return "breaking";
  if (w.progress < 1.04) return "whitewater";
  return "decay";
}

/** No two waves are alike: some stand up as a peak, others as one long wall, some are bumpy, some clean as glass. */
export interface WaveMood {
  phase: number;
  /** 0 clean … 1 bumpy: uneven crest, softer and harder pieces. */
  lump: number;
  /** 0 long wall … 1 short steep peak with quickly falling shoulders. */
  peak: number;
  /** Face shorter and steeper (< 1) or long and leaning (> 1). */
  lean: number;
  /** The breaking point hurries and hesitates. */
  gait: number;
}

const calmMood = (): WaveMood => ({ phase: 0, lump: 0.4, peak: 0.4, lean: 1, gait: 0 });

function moodOf(shift: number, skew: number): WaveMood {
  const a = Math.round(shift * 1e4);
  const b = Math.round(skew * 1e4);
  const dice = (k: number): number => {
    let h = (Math.imul(a + 7919 * k, 374761393) + Math.imul(b + 104729, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return { phase: dice(1) * Math.PI * 2, lump: 0.25 + 0.75 * dice(2), peak: dice(3), lean: 0.88 + 0.28 * dice(4), gait: dice(5) * 2.6 };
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
  /** Signed lateral distance from the breaking peak in peelDir (+ = open shoulder, - = whitewater), in metres of a normal wave. */
  distToPeel: number;
  /** Place on the wave: 0 at the crest, about -4 at the foot of the face whatever its size, positive on the back. */
  relDepth: number;
  /** Under the throwing lip. */
  inBarrel: boolean;
  /** Section the breaking point is in. */
  section: SurfSectionKind;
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

function smootherstep(t: number): number {
  const c = clamp01(t);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/*
 * Cross section as 15 control points [z, y], from the flat water in front (shore side) up the face,
 * along the ceiling to the tip of the lip (9), over the top and down the back. z < 0 is in front of the crest.
 */
export const CP = 15;
type Cross = readonly (readonly [number, number])[];
/** Round open-sea swell. */
const SWELL: Cross = [[-9, 0], [-7, 0.05], [-5.3, 0.18], [-4, 0.38], [-2.9, 0.59], [-2, 0.77], [-1.4, 0.88], [-0.9, 0.95], [-0.5, 0.985], [-0.2, 0.998], [0.1, 1], [0.5, 0.99], [1.2, 0.94], [4, 0.5], [12, 0]];
/** The reef holds its foot back: hollow face, sharp crest. */
const STEEP: Cross = [[-9, 0], [-6.3, -0.03], [-4.1, -0.01], [-2.7, 0.12], [-1.7, 0.35], [-1.05, 0.62], [-0.72, 0.83], [-0.6, 0.95], [-0.56, 1.01], [-0.5, 1.05], [-0.28, 1.08], [0.15, 1.07], [0.9, 1], [3.6, 0.5], [12, 0]];
/** Thrown lip around an almond-shaped tube. */
const TUBE: Cross = [[-9, 0], [-7, -0.03], [-4.3, -0.06], [-1.7, 0.01], [0.05, 0.19], [0.85, 0.52], [0.4, 0.87], [-1.05, 1.06], [-3.05, 0.98], [-4.95, -0.05], [-4.65, 0.48], [-2.8, 1.15], [-0.3, 1.22], [3.6, 0.56], [12, 0]];
const BORE: Cross = [[-9, 0], [-6.8, 0], [-5.8, 0.07], [-5.25, 0.26], [-4.8, 0.43], [-4.2, 0.54], [-3.5, 0.61], [-2.8, 0.64], [-2.1, 0.64], [-1.4, 0.62], [-0.7, 0.585], [0.1, 0.54], [1.2, 0.46], [4, 0.23], [12, 0]];
/** How fast each point follows the throw: the tip falls like a thrown body, the ceiling just bends after it. */
const FALL: readonly number[] = [1, 1, 1, 1, 1, 1, 1, 1.1, 1.5, 2, 1.7, 1.25, 1, 1, 1];
/** How much of the white lip sits at each control point: the edge, not the glassy sheet behind it. */
const LIP: readonly number[] = [0, 0, 0, 0, 0, 0, 0.03, 0.1, 0.42, 1, 0.85, 0.42, 0.12, 0, 0];

export interface WaveColumn {
  /** Control points, height already in world units. */
  z: Float64Array;
  y: Float64Array;
  /** 0..1 how far the lip has been thrown. */
  thrown: number;
  /** 0..1 collapsed to whitewater. */
  broken: number;
  /** Lip highlight strength. */
  lip: number;
  height: number;
  /** How much longer than a 3 m wave the face is, and the back. */
  width: number;
  back: number;
}

export function makeWaveColumn(): WaveColumn {
  return { z: new Float64Array(CP), y: new Float64Array(CP), thrown: 0, broken: 0, lip: 0, height: 0, width: 1, back: 1 };
}

/** A higher wave also has the longer wall. */
export const faceWidth = (height: number): number => (height < 5.1 ? Math.max(0.72, height / 3) : 1.7 + (height - 5.1) * 0.21);
const backWidth = (height: number): number => clamp(height / 5.5, 1, 2.6);
/** Along the crest a big wave needs more room for the same shape: a longer tube, a wider pocket. */
export const crestScale = (height: number): number => clamp(height / 6, 1, 2.2);

/** How far behind the breaking point the tube stays open, in lengths of a wave of up to 6 m. */
export const tubeLength = (hollow: number): number => {
  const h = clamp01(hollow);
  return 0.6 + h * 9 + 28 * smootherstep((h - 0.32) / 0.4);
};

/**
 * Build one slice of the wave. `ahead` is the distance to the breaking point:
 * > 0 open shoulder, ~0 the lip starts to throw, < 0 tube, then whitewater.
 * `breakGate` (0..1) eases breaking in smoothly as the swell reaches the reef.
 */
export function shapeWaveColumn(
  out: WaveColumn,
  ahead: number,
  height: number,
  hollow: number,
  zoneLength: number,
  time: number,
  along: number,
  breakGate = 1,
  tubeHollow?: number,
): void {
  const gate = clamp01(breakGate);
  const hClamped = clamp01(hollow);
  const hTube = tubeHollow === undefined ? hClamped : clamp01(tubeHollow);
  // Extra hollowness (> 1 on giant/super-hollow reefs) widens the barrel cleanly without ever extrapolating past TUBE
  const extraHollow = clamp01((hollow - 0.95) / 0.55);
  const steep = smootherstep((19 - ahead) / 15) * lerp(0.45, 1, gate);
  const shoulder = ahead > 5 ? lerp(1, 0.34, smootherstep((ahead - 5) / (zoneLength * 0.46))) : 1;
  // Progressive lip throw: larger waves pitch a broader, steadier arc forward from the pocket
  const throwSpan = 6.2 + Math.max(0, height - 6) * 0.24;
  const throwing = clamp01((2.4 - ahead) / throwSpan);
  const throwProg = clamp01(lerp(throwing, smootherstep(throwing), 0.72) * gate);
  const thrown = clamp01(throwProg * hClamped);
  // Any hollow breaking wave drops its lip tip all the way onto the water surface (no floating gap at 60–90% hollow)
  const lipDrop = clamp01(lerp(thrown, throwProg, smoothstep((hClamped - 0.32) / 0.26)));
  // Soft sections crumble at once, hollow ones stay open smoothly along the peel (monotonic via hTube)
  const broken = smootherstep((-ahead - tubeLength(hTube)) / (3.4 + hTube * 5.2)) * gate;
  // Collapse the overhang monotonically before BORE completes so k=8..10 never fold into a secondary tunnel
  const curlKeep = 1 - smootherstep(broken / 0.58);
  const tired = lerp(1, 0.52, smootherstep((-ahead - 14) / 48));
  const width = faceWidth(height);
  const back = backWidth(height);
  const h = height * shoulder;
  const boilGate = broken * broken;
  for (let k = 0; k < CP; k += 1) {
    const sw = SWELL[k]!;
    const st = STEEP[k]!;
    const tu = TUBE[k]!;
    const bo = BORE[k]!;
    let z = lerp(sw[0], st[0], steep);
    let y = lerp(sw[1], st[1], steep);
    const activeThrow = thrown * curlKeep;
    const activeDrop = lipDrop * curlKeep;
    if (activeThrow > 0 || activeDrop > 0) {
      let tz = tu[0];
      let ty = tu[1];
      if (extraHollow > 0) {
        // Deepen the pocket wall slightly and keep the barrel roof proud while the tip stays grounded on the trough
        if (k === 5 || k === 6) tz += 0.22 * extraHollow;
        if (k === 7 || k === 8 || k === 11) ty += 0.05 * extraHollow;
      }
      const zMix = k === 9 || k === 10 ? lerp(activeThrow, activeDrop, 0.55) : activeThrow;
      const yBase = k === 9 || k === 10 ? activeDrop : activeThrow;
      z = lerp(z, tz, zMix);
      y = lerp(y, ty, FALL[k] === 1 ? yBase : Math.pow(yBase, FALL[k]!));
    }
    if (broken > 0) {
      // Smooth, low-frequency rolling bore turbulence strictly in broken whitewater (never jitters the open tube)
      const churn = k > 1 && k < 13
        ? 0.065 * Math.sin(along * 0.28 + k * 0.35 + time * 1.45) + 0.045 * Math.sin(along * 0.56 - k * 0.25 - time * 2.05)
        : 0;
      const boil = churn * boilGate;
      const boreMix = smootherstep(broken);
      z = lerp(z, bo[0] + boil * 2.2, boreMix);
      y = lerp(y, Math.max(0.02, bo[1] * tired + boil * tired), boreMix);
    }
    const front = z < 0 ? width : back;
    out.z[k] = z * front;
    out.y[k] = y * h;
  }
  out.thrown = thrown * (1 - broken);
  out.broken = broken;
  out.lip = clamp01(steep * 0.35 * smoothstep((5 - ahead) / 6) + Math.max(thrown, lipDrop) * 1.15) * (1 - broken);
  out.height = h;
  out.width = width;
  out.back = back;
}

/** Catmull-Rom weights for the fixed rows of the wave mesh. */
export function crossWeights(t: number): { k: number; w: [number, number, number, number] } {
  const f = clamp01(t) * (CP - 1);
  const k = Math.min(CP - 2, Math.floor(f));
  const u = f - k;
  const u2 = u * u;
  const u3 = u2 * u;
  return {
    k,
    w: [-0.5 * u3 + u2 - 0.5 * u, 1.5 * u3 - 2.5 * u2 + 1, -1.5 * u3 + 2 * u2 + 0.5 * u, 0.5 * u3 - 0.5 * u2],
  };
}

export function mixPoints(p: Float64Array, c: { k: number; w: [number, number, number, number] }): number {
  const { k, w } = c;
  return p[Math.max(0, k - 1)]! * w[0] + p[k]! * w[1] + p[k + 1]! * w[2] + p[Math.min(CP - 1, k + 2)]! * w[3];
}

export const ROWS = Array.from({ length: SEG_CROSS + 1 }, (_, i) => crossWeights(i / SEG_CROSS));
const ROW_LIP = ROWS.map((c) => {
  const p = Float64Array.from(LIP);
  return clamp01(mixPoints(p, c));
});

/** Height of the water a surfer rides on: the face below the lip, never the top of the lip. */
function columnHeightAt(col: WaveColumn, z: number): number {
  let z0 = mixPoints(col.z, ROWS[0]!);
  let y0 = mixPoints(col.y, ROWS[0]!);
  if (z <= z0) return 0;
  for (let i = 1; i <= SEG_CROSS; i += 1) {
    const z1 = mixPoints(col.z, ROWS[i]!);
    const y1 = mixPoints(col.y, ROWS[i]!);
    if (z >= z0 && z < z1) return y0 + ((y1 - y0) * (z - z0)) / Math.max(1e-6, z1 - z0);
    z0 = z1;
    y0 = y1;
  }
  return 0;
}

const probe = makeWaveColumn();

/** Open, steep face without a thrown lip. s runs from the front trough (0) to the back (1). */
export function crossOpenProfile(s: number): { y: number; z: number } {
  shapeWaveColumn(probe, 3, 3, 1, 90, 0, 0);
  const c = crossWeights(s);
  return { y: mixPoints(probe.y, c) / 3, z: mixPoints(probe.z, c) };
}

/** Hollow section: the lip is thrown over the trough and forms a tube. */
export function crossBarrelProfile(s: number): { y: number; z: number; lip: number } {
  shapeWaveColumn(probe, -3, 3, 1, 90, 0, 0);
  const c = crossWeights(s);
  return { y: mixPoints(probe.y, c) / 3, z: mixPoints(probe.z, c), lip: clamp01(mixPoints(Float64Array.from(LIP), c)) * probe.lip };
}

/** Deep water carries a wave faster than the shallow reef: it slows down and piles up before it breaks. */
function deepPace(p: number): number {
  return 1.6 - 0.6 * smoothstep((p + 0.75) / 0.7);
}

/** Bigger waves run faster, but the giants stay slow enough to be surfed to the end. */
const travelPace = (height: number): number => 2.8 + clamp(height - 3, -1, 3) * 0.2 + Math.max(0, height - 6) * 0.11;

/**
 * Pure deterministic simulation of periodic coastal breaking wave sets.
 * Can be stepped in Node unit tests or in the Three.js render loop.
 */
export class SurfWaveSim {
  /** Extended shoreward wave run-out when a pier stands at this wave beach. */
  runOut = RUN_OUT;
  /** Local pier footprint on this wave beach: keeps waves breaking along the full pier and under the deck. */
  pierSpan: { along: number; minDepth: number; maxDepth: number } | null = null;
  /** Deck underside above this spot, or null. Waves are kept below it. */
  ceilingAt: ((x: number, z: number) => number | null) | null = null;
  /** Depth of the first land in the way of the wave, for evenly spaced places along it. */
  private readonly landDepth = new Float32Array(LAND_STEPS + 1).fill(1e4);
  readonly spot: SurfBreakSpot;
  /** The one beach with the giants. */
  monster = false;
  private readonly reefStyle: SurfSpotStyle;
  /** Dev menu: what everybody in the room turned on. */
  tune: Readonly<WaveTune> = plainWave();
  /** No waves here (ships pass by). The reef stays. */
  calm = false;
  readonly waves: SurfWaveInstance[];
  time = 0;
  /** Swell of the day at this break. */
  surf: SpotSurf = { height: 1, clean: 1, period: 9.4, skew: 0, stars: 3 };
  /** Post-storm / storm wave height multiplier (1 = normal). */
  stormBoost = 1;
  private nextIn = 0;
  private nextSlot = 0;
  private waveCounter = 0;
  private dice: number;
  /** Ride share by time, so fast and slow sections really feel different. */
  private readonly rideTable: Float64Array;

  constructor(spot: SurfBreakSpot) {
    this.spot = spot;
    this.reefStyle = spot.style;
    this.dice = (Math.round(spot.originX * 31 + spot.originZ * 17) ^ 0x5bd1e995) >>> 0;
    this.rideTable = new Float64Array(97);
    this.timeRide();
    this.waves = Array.from({ length: WAVE_SLOTS }, () => ({
      active: false,
      progress: 0,
      peakHeight: 4.5,
      depthLocal: -spot.zoneDepth * 0.5,
      peelAlong: -spot.zoneLength * 0.32 * spot.peelDir,
      peelSpeed: 4.5 * spot.peelDir,
      travelSpeed: 3.4,
      speedNow: 3.4,
      envelope: 0,
      fade: 0,
      breakGate: 0,
      ride: 0,
      shift: 0,
      skew: 0,
      bend: 1,
      hollow: 1,
      mood: calmMood(),
    }));

    // Pre-seed two live waves so the coastline is immediately breaking & surfable!
    this.spawnWave(0.56, 4.7);
    this.spawnWave(0.18, 5.1);
    this.spawnWave(-0.42);
    this.nextIn = 1.5;
  }

  /** Look where the land begins now: no wave runs on over it. */
  readCoast(city: CityState): void {
    const { zoneLength, zoneDepth } = this.spot;
    const half = zoneLength * 0.5 * REACH;
    for (let i = 0; i <= LAND_STEPS; i += 1) {
      const along = ((i / LAND_STEPS) * 2 - 1) * half;
      this.landDepth[i] = 1e4;
      for (let depth = -zoneDepth * 1.5; depth < zoneDepth * 1.9 + 60; depth += 3) {
        const at = this.localToWorld(along, depth);
        const x = Math.floor(at.x / CELL_SIZE + city.width / 2);
        const y = Math.floor(at.z / CELL_SIZE + city.height / 2);
        if (x < 0 || y < 0 || x >= city.width || y >= city.height || city.terrain[y * city.width + x] === 1) continue;
        this.landDepth[i] = depth;
        break;
      }
    }
  }

  /** Depth where the water ends at this place along the wave. */
  landAt(along: number): number {
    const t = clamp01(along / (this.spot.zoneLength * REACH) + 0.5) * LAND_STEPS;
    const i = Math.min(LAND_STEPS - 1, Math.floor(t));
    return lerp(this.landDepth[i]!, this.landDepth[i + 1]!, t - i);
  }

  private timeRide(): void {
    // Time needed per piece of the ride, then inverted to "where is the breaking point at time t"
    const steps = this.rideTable.length - 1;
    const need = new Float64Array(steps + 1);
    for (let i = 1; i <= steps; i += 1) need[i] = need[i - 1]! + 1 / sectionAt(this.spot.style, (i - 0.5) / steps).pace;
    for (let i = 0, k = 0; i <= steps; i += 1) {
      const t = (i / steps) * need[steps]!;
      while (k < steps - 1 && need[k + 1]! < t) k += 1;
      this.rideTable[i] = (k + clamp01((t - need[k]!) / Math.max(1e-6, need[k + 1]! - need[k]!))) / steps;
    }
  }

  /** Kind the players rebuilt this reef to, -1 = natural. */
  chosen = -1;
  /** Kind somebody looks at before building. */
  trial: number | null = null;
  get natural(): string { return this.reefStyle.name; }

  /** Turn this break into the monster reef or back. Waves on their way change with it. */
  setMonster(on: boolean): void {
    const kind = this.tune.kind >= 0 ? this.tune.kind : this.trial ?? this.chosen;
    const giant = kind < 0 ? on : kind === WAVE_KINDS.length - 1;
    const style = giant ? MONSTER_STYLE : (SURF_STYLES[kind] ?? this.reefStyle);
    if (style === this.spot.style && giant === this.monster) return;
    const grow = giant === this.monster ? 1 : giant ? 2.2 : 1 / 2.2;
    this.monster = giant;
    this.spot.style = style;
    this.timeRide();
    this.resize(grow);
  }

  private resize(grow: number): void {
    for (const w of this.waves) {
      w.peakHeight *= grow;
      w.travelSpeed = travelPace(w.peakHeight) * this.tune.pace;
      if (w.active) this.syncWaveKinematics(w);
    }
  }

  /** New numbers from the dev menu. The waves on their way change at once, so one sees what a slider does. */
  setTune(tune: WaveTune): void {
    const grow = tune.height / this.tune.height;
    this.tune = { ...tune };
    this.resize(grow);
  }

  /** Send a wave that breaks in a few seconds. False = one is about to break anyway. */
  sendWave(): boolean {
    if (this.waves.some((w) => w.active && w.progress > -0.36 && w.progress < 0.08)) return false;
    const free = this.waves.findIndex((w) => !w.active);
    if (free < 0) return false;
    this.nextSlot = free;
    this.spawnWave(-0.14);
    this.nextSlot = Math.max(0, this.waves.findIndex((w) => !w.active));
    return true;
  }

  setSea(sea: SwellState): void {
    const surf = spotSurf(sea, this.spot.shoreDirX, this.spot.shoreDirZ);
    this.surf = this.monster ? monsterSurf(surf) : surf;
  }

  /** Height of an average wave here today. */
  get metres(): number {
    return this.surf.height * WAVE_METRES * this.tune.height * this.stormBoost;
  }

  private roll(): number {
    this.dice = (Math.imul(this.dice, 1664525) + 1013904223) >>> 0;
    return this.dice / 4294967296;
  }

  private spawnWave(initialProgress = -LEAD, customHeight?: number): void {
    const slot = this.waves[this.nextSlot % WAVE_SLOTS]!;
    this.nextSlot = (this.nextSlot + 1) % WAVE_SLOTS;
    this.waveCounter += 1;

    // Two swells with nearly the same period run through each other: they add up to sets and cancel out in between
    const set = 0.5 + 0.5 * Math.sin(this.waveCounter * 1.05 + 1.2);
    const { height, clean, skew } = this.surf;
    const hVar = (WAVE_METRES - 0.95 + 1.6 * set + this.roll() * 0.3) * height * this.tune.height * this.stormBoost;
    const exact = (v: number): number => Math.round(v * 1e4) / 1e4;
    slot.shift = exact((this.roll() - 0.5) * this.spot.zoneLength * 0.2);
    slot.skew = exact(skew + (this.roll() - 0.5) * 0.13);
    slot.mood = moodOf(slot.shift, slot.skew);
    slot.bend = 0.7 + this.roll() * 0.65;
    slot.hollow = clamp(clean * (0.86 + 0.14 * set + (Math.min(1.3, height) - 1) * 0.25) + this.roll() * 0.08, 0.3, 1.1);
    slot.active = true;
    slot.progress = initialProgress;
    slot.peakHeight = customHeight ?? hVar;
    slot.travelSpeed = travelPace(slot.peakHeight) * this.tune.pace;
    this.syncWaveKinematics(slot);
  }

  private syncWaveKinematics(w: SurfWaveInstance): void {
    const end = this.runOut;
    const p = Math.min(end, w.progress);
    w.speedNow = w.travelSpeed * deepPace(p);
    const halfD = this.spot.zoneDepth * 0.5;
    w.depthLocal = lerp(-halfD * 1.05, halfD * 0.95, p);

    const L = this.spot.zoneLength;
    w.ride = this.rideAt(p);
    w.peelAlong = this.peelAt(w, p);
    if (this.pierSpan) {
      const dp = 0.005;
      const dPeel = (this.peelAt(w, p + dp) - this.peelAt(w, p - dp)) / (2 * dp);
      w.peelSpeed = dPeel * (w.speedNow / this.spot.zoneDepth);
    } else {
      const k = Math.min(this.rideTable.length - 2, Math.floor(clamp01((p - BREAKS.from) / BREAKS.over) * (this.rideTable.length - 1)));
      const perSecond = ((this.rideTable[k + 1]! - this.rideTable[k]!) * (this.rideTable.length - 1)) / BREAKS.over * (w.travelSpeed / this.spot.zoneDepth);
      const sway = w.mood.gait * GAIT * Math.cos(p * GAIT + w.mood.phase) * (w.travelSpeed / this.spot.zoneDepth);
      w.peelSpeed = (L * 0.76 * perSecond + sway * smoothstep((p - BREAKS.from) / 0.1)) * this.spot.peelDir;
    }

    // Smooth 5-stage lifecycle: swell build-up -> steepening -> breaking/peeling -> whitewater -> decay
    const fadeIn = smootherstep((p + LEAD) / 0.36);
    const fadeStart = end > RUN_OUT ? end - 0.16 : 0.96;
    const fadeOut = 1 - smootherstep((p - fadeStart) / Math.max(0.18, end - fadeStart));
    w.fade = fadeIn * fadeOut;
    const build = lerp(0.34 * smootherstep((p + LEAD) / 0.52), 1, smootherstep((p + 0.14) / 0.34));
    const subside = end > RUN_OUT
      ? lerp(1, 0.88, smootherstep((p - 0.9) / Math.max(0.25, end - 1.15))) * (1 - smootherstep((p - (end - 0.16)) / 0.16))
      : 1 - smootherstep((p - 0.94) / (RUN_OUT - 0.94));
    w.envelope = build * subside;
    // Offshore swell stays clean and unbroken until it starts shoaling over the reef
    w.breakGate = smootherstep((p - 0.01) / 0.15);
  }

  /** Seconds until the wave has come this far. */
  secondsTo(w: SurfWaveInstance, progress: number): number {
    const step = (progress - w.progress) / 6;
    let sum = 0;
    for (let i = 0; i < 6; i += 1) sum += step / deepPace(w.progress + step * (i + 0.5));
    return (sum * this.spot.zoneDepth) / w.travelSpeed;
  }

  /** Active breaking span in progress units (extended to the beach when a pier stands here). */
  private breakOver(): number {
    if (!this.pierSpan) return BREAKS.over;
    return Math.max(BREAKS.over, this.runOut - 0.14 - BREAKS.from);
  }

  /** Share of the ride 0..1 at this progress. */
  private rideAt(p: number): number {
    const over = this.breakOver();
    const t = clamp01((p - BREAKS.from) / over) * (this.rideTable.length - 1);
    const k = Math.min(this.rideTable.length - 2, Math.floor(t));
    return lerp(this.rideTable[k]!, this.rideTable[k + 1]!, t - k);
  }

  /** Where along the coast this wave breaks (or will break) when it has come this far. */
  peelAt(w: SurfWaveInstance, p: number): number {
    if (this.pierSpan) {
      const halfD = this.spot.zoneDepth * 0.5;
      const breakEnd = BREAKS.from + this.breakOver();
      const pHead = clamp((this.pierSpan.minDepth / halfD + 1.05) * 0.5, BREAKS.from, breakEnd - 0.25);
      const pShore = clamp((this.pierSpan.maxDepth / halfD + 1.05) * 0.5, pHead + 0.25, breakEnd);
      const dir = this.spot.peelDir;
      // Keep the breaking peak peeling right past and across the pier along its entire length.
      // Per-wave shift varies where the lip crosses the pier (outer head, mid-pier, or inner beach break).
      const shift = clamp(w.shift * 0.55, -18, 18);
      const startAlong = this.pierSpan.along - 36 * dir + shift;
      const endAlong = this.pierSpan.along + 32 * dir + shift;
      const u = clamp01((p - pHead) / Math.max(0.25, pShore - pHead));
      const pre = p < pHead ? (p - pHead) * 38 * dir : 0;
      const post = p > pShore ? (p - pShore) * 30 * dir : 0;
      const sway = w.mood.gait * 0.55 * Math.sin(p * GAIT + w.mood.phase) * smootherstep((p - BREAKS.from) / 0.12) * dir;
      return lerp(startAlong, endAlong, u) + pre + post + sway;
    }
    const L = this.spot.zoneLength;
    const ride = this.rideAt(p);
    // Before the first break the lip glides smoothly into the takeoff pocket without lurching
    const wait = 1 - smootherstep((p + 0.04) / 0.2);
    return (lerp(-L * 0.36, L * 0.4, ride) + Math.max(0, p - BREAKS.from - BREAKS.over) * L - wait * 10 + w.mood.gait * Math.sin(p * GAIT + w.mood.phase) * smootherstep((p - BREAKS.from) / 0.12)) * this.spot.peelDir + w.shift * (1 - ride);
  }

  /** All that makes the next waves, so that friends in one room ride the same ones. */
  snapshot(): number[] {
    const r = (v: number): number => Math.round(v * 1e4) / 1e4;
    const out = [r(this.time), r(this.nextIn), this.dice, this.nextSlot, this.waveCounter];
    for (const w of this.waves) out.push(w.active ? 1 : 0, r(w.progress), r(w.peakHeight), r(w.shift), r(w.skew), r(w.bend), r(w.hollow), r(w.travelSpeed));
    return out;
  }

  /** Take over the waves of a friend. `gently`: somebody is riding here, small differences only slide over. False = not taken, try again later. */
  adopt(data: readonly number[], gently: boolean): boolean {
    if (data.length !== 5 + this.waves.length * 8) return false;
    const near = this.waves.every((w, i) => {
      const at = 5 + i * 8;
      return w.active === (data[at] === 1) && (!w.active || (Math.abs(w.progress - data[at + 1]!) < 0.05 && Math.abs(w.peakHeight - data[at + 2]!) < 0.01));
    });
    if (!near && gently) return false;
    this.time = data[0]!;
    this.nextIn = data[1]!;
    this.dice = data[2]! >>> 0;
    this.nextSlot = Math.max(0, Math.min(this.waves.length - 1, Math.round(data[3]!)));
    this.waveCounter = data[4]!;
    this.waves.forEach((w, i) => {
      const at = 5 + i * 8;
      if (near) {
        w.progress += (data[at + 1]! - w.progress) * (gently ? 0.2 : 0.6);
        return;
      }
      w.active = data[at] === 1;
      w.progress = data[at + 1]!;
      w.peakHeight = data[at + 2]!;
      w.shift = data[at + 3]!;
      w.skew = data[at + 4]!;
      w.bend = data[at + 5]!;
      w.hollow = data[at + 6]!;
      w.travelSpeed = Math.max(1, data[at + 7]!);
      w.mood = moodOf(w.shift, w.skew);
      if (w.active) this.syncWaveKinematics(w);
      else { w.envelope = 0; w.fade = 0; w.breakGate = 0; }
    });
    return true;
  }

  /** Advance wave sets by dt seconds. */
  step(dt: number): void {
    const cdt = Math.min(0.08, Math.max(0, dt));
    this.time += cdt;

    // Never exactly the same gap, and no wave may run into the one before it
    this.nextIn -= cdt;
    const slot = this.waves[this.nextSlot]!;
    if (this.nextIn <= 0 && !slot.active) {
      this.spawnWave();
      this.nextIn = Math.max(7.4 / Math.max(1, this.tune.pace), this.surf.period * this.tune.gap * (0.96 + this.roll() * 0.5));
    }

    const totalDist = this.spot.zoneDepth * 1.0;
    for (const w of this.waves) {
      if (!w.active) continue;
      // Over a long way a big fast wave would run into the small one before it: it falls in behind instead
      for (const o of this.waves) {
        if (o.active && o !== w && o.travelSpeed < w.travelSpeed && o.progress > w.progress && (o.progress - w.progress) * totalDist < 34 + 1.4 * w.peakHeight) w.travelSpeed = o.travelSpeed;
      }
      w.progress += ((w.travelSpeed * deepPace(w.progress)) / Math.max(1, totalDist)) * cdt;
      if (w.progress >= this.runOut) {
        w.active = false;
        w.envelope = 0;
        w.fade = 0;
        w.breakGate = 0;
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

  /** Shape the slice of one wave at `along` into `out`. Returns false where the wave is flat. */
  shapeColumn(w: SurfWaveInstance, along: number, out: WaveColumn): boolean {
    const spot = this.spot;
    const half = spot.zoneLength * 0.5;
    // Long tapering shoulders instead of cut-off ends
    const room = this.landAt(along) - this.crestDepth(w, along);
    if (room < -2) return false;
    const ends = 1 - smoothstep((Math.abs(along) - half * 0.66) / (half * (REACH - 0.66)));
    const ahead = (along - w.peelAlong) * spot.peelDir;
    // Smooth C1 blend across the breaking point (eliminates the seam/jump at ahead = 0)
    const ride = this.pierSpan ? w.ride : clamp01((along * spot.peelDir + spot.zoneLength * 0.36) / (spot.zoneLength * 0.76));
    // The tube belongs to the breaking point and runs along the wave with it; only the whitewater far behind keeps what the reef made of it
    const secRide = lerp(ride, lerp(w.ride, ride, 0.5), smoothstep((ahead + 62) / 46));
    const sec = sectionAt(spot.style, secRide);
    const { phase, peak } = w.mood;
    const lump = w.mood.lump * this.tune.rough;
    const lean = w.mood.lean / this.tune.steep;
    const uneven = lump * (0.065 * Math.sin(along * 0.052 + phase) + 0.04 * Math.sin(along * 0.115 + phase * 1.7));
    const height = w.peakHeight * w.envelope * ends * sec.height * (1 + uneven) * smoothstep((room + 2) / RUN_UP);
    if (height <= 0.015) return false;
    const inside = 1 - smootherstep((Math.abs(along) - half * 0.8) / (half * 0.3));
    // Out of the reef nothing breaks: ahead of the peel we bend to open swell, behind it we blend directly to SWELL (never sweeping through ahead=0!)
    const near = ahead / crestScale(w.peakHeight);
    const colHollow = Math.min(1.5, sec.hollow * w.hollow * this.tune.hollow * (1 + 0.06 * lump * Math.sin(along * 0.045 + phase * 3.1)));
    const peelHollow = Math.min(1.5, sectionAt(spot.style, w.ride).hollow * w.hollow * this.tune.hollow);
    const tubeH = near < 0 ? Math.min(colHollow, peelHollow) : colHollow;
    // At the end of the reef the rest of the wave closes out: the lip runs off along the shoulder, the tube shuts and white water rolls on
    const closing = smootherstep((w.progress - (this.runOut > RUN_OUT ? this.runOut - 0.28 : 0.92)) / 0.16);
    const shut = near - closing * 46 * smoothstep((near + 30) / 30);
    const effNear = inside < 1 && near >= 0 && near < 20 ? lerp(20, shut, inside) : shut;
    shapeWaveColumn(out, effNear, height, lerp(colHollow, Math.min(colHollow, 0.5), closing), spot.zoneLength * (1.2 - 0.6 * peak), this.time, along, w.breakGate, tubeH * (1 - closing));
    if (inside < 1 && near < 0) {
      // Smoothly melt broken whitewater/tube back into open-sea swell at the far edge of the reef without ever re-throwing a second lip
      const wF = out.width;
      const bF = out.back;
      const hS = out.height;
      for (let k = 0; k < CP; k += 1) {
        const sw = SWELL[k]!;
        const swZ = sw[0] * (sw[0] < 0 ? wF : bF);
        const swY = sw[1] * hS;
        out.z[k] = lerp(swZ, out.z[k]!, inside);
        out.y[k] = lerp(swY, out.y[k]!, inside);
      }
      out.thrown *= inside;
      out.broken *= inside;
      out.lip *= inside;
    }
    this.enliven(out, w, along, shut, tubeH * (1 - closing));
    // Open-sea swell is wide and round, the reef pushes it together smoothly
    const broad = lean * (1 + 1.1 * (1 - smootherstep((w.progress + 0.24) / 0.42)) + 0.7 * (1 - inside));
    // Soft organic foam tongues strictly in broken whitewater
    const tongues = out.broken * out.broken * (0.16 * Math.sin(along * 0.16 + phase + this.time * 0.55) + 0.09 * Math.sin(along * 0.34 - this.time * 0.85 + phase * 2));
    for (let k = 0; k < CP; k += 1) out.z[k] = out.z[k]! * (k > 0 && k < 6 ? broad * (1 + tongues) : broad);
    return true;
  }

  /**
   * Water is never cast in one piece: slow folds run along the face with the breaking point, the lip has an uneven edge,
   * and the tube is wide at its mouth, breathes, and narrows towards the foam ball. All from the shared clock, so friends see the same.
   */
  private enliven(out: WaveColumn, w: SurfWaveInstance, along: number, near: number, tubeH: number): void {
    const whole = 1 - out.broken;
    if (whole <= 0.01) return;
    const { phase, lump } = w.mood;
    const run = near * 0.21 + this.time * 0.85 + phase;
    const standing = smootherstep((24 - near) / 20) * whole;
    const fold = out.width * (0.1 + 0.07 * lump) * standing;
    for (let k = 3; k <= 7; k += 1) {
      const mask = k === 3 || k === 7 ? 0.5 : 1;
      out.z[k] = out.z[k]! + fold * mask * Math.sin(run + k * 0.8);
      out.y[k] = out.y[k]! + out.height * 0.012 * mask * standing * Math.sin(run * 1.37 - k * 0.9);
    }
    if (out.thrown <= 0.02) return;
    const q = clamp01(-near / Math.max(6, tubeLength(tubeH)));
    const open = out.thrown;
    const breath = 0.09 * Math.sin(near * 0.13 - this.time * 1.15 + phase * 2);
    const wide = (0.3 * (1 - q) * (1 - q) - 0.62 * q * q + breath) * open;
    // Back wall and ceiling draw together, the tip stays on the water
    out.z[5] = out.z[5]! + out.width * wide;
    out.z[6] = out.z[6]! + out.width * wide * 0.7;
    for (const k of [7, 8, 11, 12]) out.y[k] = out.y[k]! * (1 + (k > 8 ? 0.7 : 1) * 0.16 * wide);
    const edge = 0.2 * Math.sin(along * 0.31 + phase + this.time * 0.4) + 0.12 * Math.sin(along * 0.73 - this.time * 0.9 + phase * 2);
    out.z[8] = out.z[8]! + out.width * edge * open * 0.5;
    out.z[9] = out.z[9]! + out.width * edge * open;
    out.z[10] = out.z[10]! + out.width * edge * open * 0.9;
    // The thrown sheet is thin: its underside must never show through the top
    const gap = out.height * 0.07 * smoothstep(open / 0.25);
    for (let k = 7; k <= 8; k += 1) {
      for (let j = 10; j <= 12; j += 1) {
        const from = out.z[j]!;
        const to = out.z[j + 1]!;
        if (out.z[k]! < from || out.z[k]! >= to) continue;
        out.y[k] = Math.min(out.y[k]!, lerp(out.y[j]!, out.y[j + 1]!, (out.z[k]! - from) / Math.max(1e-6, to - from)) - gap);
        break;
      }
    }
  }

  /** Crest position across the zone at `along`. */
  crestDepth(w: SurfWaveInstance, along: number): number {
    const L = this.spot.zoneLength;
    // Bends around the reef, runs nearly straight further out
    const near = clamp(along, -L * 0.55, L * 0.55);
    const { phase } = w.mood;
    const lump = w.mood.lump * this.tune.rough;
    return w.depthLocal + crestBend(this.spot, near) * w.bend + w.skew * along + lump * (1.3 * Math.sin(near * 0.052 + phase * 1.3) + 0.45 * Math.sin(near * 0.16 + phase * 2.9));
  }

  /** Top of the wave at `along`, the edge a board can slide on. 0 = nothing there. */
  lipHeight(w: SurfWaveInstance, along: number): number {
    if (!this.shapeColumn(w, along, this.column)) return 0;
    let top = 0;
    for (let k = 7; k < CP; k += 1) top = Math.max(top, this.column.y[k]!);
    return top;
  }

  /** Distance from the next wave that rolls in behind this place (Infinity = none). */
  waveBehind(along: number, depth: number): number {
    let best = Infinity;
    for (const w of this.waves) {
      if (!w.active || w.progress < -0.1) continue;
      const gap = depth - this.crestDepth(w, along);
      if (gap > 0 && gap < best) best = gap;
    }
    return best;
  }

  private readonly column = makeWaveColumn();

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
    thrown: number;
    ride: number;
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
    let domScore = -1;
    let domSpeed = 0;
    let domPeel = 0;
    let domProg = 0;
    let domDistPeel = 0;
    let domRelDepth = 99;
    let domThrown = 0;
    let domRide = 0;

    const halfLen = this.spot.zoneLength * 0.5 * REACH;
    if (Math.abs(along) <= halfLen) {
      for (let i = 0; i < this.waves.length; i += 1) {
        const w = this.waves[i]!;
        if (!w.active || w.envelope <= 0.01) continue;
        // relDepth < 0 is in front of the crest (shore-side face/trough), > 0 is offshore back
        const relShore = this.crestDepth(w, along) - depth;
        const wide = Math.max(1, faceWidth(w.peakHeight) / 1.7);
        if (relShore < WAVE_CROSS_MIN * 2.8 * wide || relShore > WAVE_CROSS_MAX * 2.8 * wide) continue;
        const col = this.column;
        if (!this.shapeColumn(w, along, col)) continue;
        const ahead = ((along - w.peelAlong) * this.spot.peelDir) / crestScale(w.peakHeight);
        const rel = relShore / (relShore < 0 ? col.width : col.back);
        const front = Math.exp(-Math.pow((rel + 2.6) / 4.2, 2));
        const v = {
          y: columnHeightAt(col, relShore),
          foam: col.broken * smoothstep((rel + 6.6) / 1.4) * (1 - smoothstep((rel - 1) / 6)),
          lip: col.lip * Math.exp(-Math.pow((rel + 1.2) / 2.2, 2)),
          pocket: Math.exp(-Math.pow((ahead - 1.2) / 4.6, 2)) * front * (1 - col.broken),
        };
        yAdd += v.y;
        if (v.foam > maxFoam) maxFoam = v.foam;
        if (v.lip > maxLip) maxLip = v.lip;
        if (v.pocket > maxPocket) maxPocket = v.pocket;
        // Right in front of a wave the water lies lower than the calm sea, that still belongs to the wave
        if (v.y > domScore && (v.y > 0 || (rel > -7.5 && rel < 1))) {
          domScore = v.y;
          domIdx = i;
          domSpeed = w.speedNow;
          domPeel = w.peelSpeed;
          domProg = w.progress;
          domDistPeel = ahead;
          domRelDepth = rel;
          domThrown = col.thrown * (1 - col.broken);
          domRide = w.ride;
        }
      }
    }

    let y = SURF_WATER_Y + bgSwell + yAdd;
    const ceiling = this.ceilingAt?.(wx, wz) ?? null;
    if (ceiling !== null && y > ceiling) y = ceiling;
    return {
      y,
      foam: maxFoam,
      lip: maxLip,
      pocket: maxPocket,
      waveIndex: domIdx,
      waveSpeed: domSpeed,
      peelSpeed: domPeel,
      waveProgress: domProg,
      distToPeel: domDistPeel,
      relDepth: domRelDepth,
      thrown: domThrown,
      ride: domRide,
    };
  }

  /** Water height only (cheap). */
  heightAt(wx: number, wz: number): number {
    return this.sampleHeightRaw(wx, wz).y;
  }

  /**
   * Sample exact wave surface height, normal, face steepness, foam & pocket flags at world (wx, wz).
   */
  sampleSurface(wx: number, wz: number): SurfSurfaceSample {
    const c = this.sampleHeightRaw(wx, wz);
    const eps = 0.5;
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
      // The floor of a wide tube is nearly flat and still part of the wave
      (faceSlope > 0.14 || (c.thrown > 0.42 && c.foam < 0.6) || c.y > SURF_WATER_Y + 0.35);
    const inBarrel = c.thrown > 0.42 && c.relDepth < -0.4 && c.relDepth > -4.6 && c.foam < 0.6;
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
      inBarrel,
      section: sectionAt(this.spot.style, c.ride).kind,
    };
  }
}

export interface SurfOceanUniforms {
  deep: THREE.Color;
  mid: THREE.Color;
  shallow: THREE.Color;
  lagoon: THREE.Color;
  night: number;
  sunDir: THREE.Vector3;
  time: number;
  /** Decides which breaks are worth drawing in full detail. */
  camera?: THREE.Camera;
}

const NOISE_GLSL = `
  float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float wNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // Thin connected foam threads, like lace on the water
  float wLace(vec2 p) {
    float a = abs(wNoise(p) - 0.5) * 2.0;
    float b = abs(wNoise(p * 2.13 + 7.7) - 0.5) * 2.0;
    return 1.0 - min(a, b * 0.8 + 0.12);
  }`;

function makeUniforms() {
  return {
    uWaveTime: { value: 0 },
    uWaveNight: { value: 0 },
    uWaveDeep: { value: new THREE.Color(0x17608c) },
    uWaveMid: { value: new THREE.Color(0x2176a4) },
    uWaveLagoon: { value: new THREE.Color(0x4fd4c4) },
    /** Half the width of the map, for the change from the rough north to the tropical south. */
    uSeaHalf: { value: 640 },
    uWaveSunDir: { value: new THREE.Vector3(0.55, 0.35, -0.4) },
  };
}
type WaveUniforms = ReturnType<typeof makeUniforms>;

function makeWaveMaterial(wu: WaveUniforms): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.27, metalness: 0.04, transparent: true, side: THREE.DoubleSide, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wu);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aWaveAlpha;
        attribute vec3 aWaveData;
        attribute vec3 aFlow;
        varying float vWaveAlpha;
        varying vec3 vWaveData;
        varying vec3 vFlow;
        varying vec3 vWaveWorld;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vWaveAlpha = aWaveAlpha;
        vWaveData = aWaveData;
        vFlow = aFlow;
        vWaveWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uWaveTime;
        uniform float uWaveNight;
        uniform vec3 uWaveDeep;
        uniform vec3 uWaveMid;
        uniform vec3 uWaveLagoon;
        uniform vec3 uWaveSunDir;
        uniform float uSeaHalf;
        varying float vWaveAlpha;
        varying vec3 vWaveData;
        varying vec3 vFlow;
        varying vec3 vWaveWorld;
        ${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float wFoam = vWaveData.x;
        float wLip = vWaveData.y;
        float wRise = vWaveData.z;
        vec2 wp = vWaveWorld.xz;
        float rip = wNoise(wp * 0.55 + vec2(uWaveTime * 0.5, -uWaveTime * 0.35));
        // Water is drawn up the face: long streaks from the trough to the lip
        // The lines bend, part and close again instead of standing like a comb
        float sway = wNoise(vec2(vFlow.x * 0.16 - uWaveTime * 0.22, vFlow.y * 0.2 + uWaveTime * 0.3)) - 0.5;
        float lineX = vFlow.x + sway * (1.2 + vFlow.y * 0.22);
        float streak = wNoise(vec2(lineX * 1.5, vFlow.y * 0.42 - uWaveTime * 1.5));
        float fine = wNoise(vec2(lineX * 4.2, vFlow.y * 0.9 - uWaveTime * 2.4));
        vec3 deepCol = mix(uWaveDeep, uWaveMid, 0.62 + rip * 0.3) * 1.12;
        // Over the reef the light sand shines through the low parts of the wave
        deepCol = mix(deepCol, uWaveLagoon * vec3(0.3, 0.72, 0.78), smoothstep(0.1, 0.9, vFlow.z) * (1.0 - 0.45 * smoothstep(0.1, 0.8, wRise)) * 0.85);
        // Sun through the thin upper part of the wave: clear green-turquoise, strongest against the light
        vec3 toEye = normalize(cameraPosition - vWaveWorld);
        float against = 0.6 + 0.4 * clamp(dot(-toEye, normalize(uWaveSunDir)), 0.0, 1.0);
        vec3 glowCol = mix(uWaveMid, uWaveLagoon * vec3(0.72, 1.02, 0.9), 0.85) * mix(1.12, 0.36, uWaveNight);
        // Only a steep face is thin enough to let the light through: open swell keeps the colour of the sea
        vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float steepness = 1.0 - abs(dot(normalize(vNormal), upView));
        // A giant is far too thick for that down low, only its top glows
        float thick = smoothstep(5.0, 11.0, vWaveWorld.y / max(0.2, wRise));
        float glow = mix(1.0, 0.72, thick) * smoothstep(mix(0.3, 0.55, thick), mix(0.98, 1.12, thick), wRise) * smoothstep(0.06, 0.42, steepness) * against * (0.72 + 0.4 * streak);
        // The thrown sheet is only a hand thick: glassy and bright
        glow = max(glow, smoothstep(0.04, 0.5, wLip) * 0.8);
        vec3 waterCol = mix(deepCol, glowCol, clamp(glow, 0.0, 0.92));
        waterCol *= 0.9 + 0.2 * streak;
        // Thin foam threads are pulled up a steep face
        float thread = smoothstep(0.8, 0.98, 1.0 - abs(wNoise(vec2(lineX * 0.85, vFlow.y * 0.16 - uWaveTime * 0.55)) - 0.5) * 2.0);
        waterCol = mix(waterCol, vec3(0.78, 0.92, 0.95) * mix(1.0, 0.4, uWaveNight), thread * smoothstep(0.3, 0.7, steepness) * smoothstep(0.12, 0.4, wRise) * (0.16 + 0.2 * fine));
        // Same colours as the sea around it: grey-green Atlantic in the north
        float north = 1.0 - smoothstep(-0.95, 0.55, wp.y / uSeaHalf);
        float grey = dot(waterCol, vec3(0.3, 0.5, 0.2));
        waterCol = mix(waterCol, mix(waterCol, vec3(grey) * vec3(0.66, 1.0, 1.04), 0.5) * 0.76, north);
        // Reworked whitewater: rolling turbulent bore front, soft aerated turquoise halo, delicate trailing lace
        vec2 fFlow = vec2(vFlow.x * 0.55, vFlow.y * 0.38 - uWaveTime * 1.15);
        float billow = wNoise(wp * 0.75 + vec2(uWaveTime * 0.95, -uWaveTime * 0.65));
        float churn = wNoise(wp * 1.95 + vec2(uWaveTime * 1.55, uWaveTime * 0.85) + vec2(billow * 0.8));
        float micro = wNoise(fFlow * 2.8 + vec2(-uWaveTime * 1.4, uWaveTime * 0.9));
        float boil = billow * 0.4 + churn * 0.38 + micro * 0.22;
        float lace = wLace(wp * 0.62 + vec2(billow * 0.55, uWaveTime * 0.22));
        float foamMask = smoothstep(0.03, 0.95, wFoam);
        // Subsurface aerated turquoise-white glow around the whitewater edges
        float aerated = smoothstep(0.04, 0.52, wFoam * (0.7 + 0.55 * billow));
        vec3 aeratedCol = mix(waterCol, mix(uWaveLagoon * vec3(0.84, 1.06, 1.02), vec3(0.44, 0.56, 0.66), uWaveNight * 0.75), 0.55);
        waterCol = mix(waterCol, aeratedCol, aerated * 0.65);
        // Soft turbulent foam body + feathered trailing lace
        float white = smoothstep(0.28, 0.78, foamMask * 0.96 + (boil - 0.46) * 0.62 * step(0.02, wFoam));
        float web = smoothstep(0.66, 0.95, lace) * smoothstep(0.05, 0.48, wFoam) * (0.55 + 0.35 * micro);
        white = clamp(max(white, web * 0.82), 0.0, 1.0);
        // Falling lip: crisp delicate water threads toward the throwing edge (zero vertex jitter needed)
        float drip = wNoise(vec2(vFlow.x * 2.2 + 0.5 * sin(vFlow.y), vFlow.y * 0.48 - uWaveTime * 1.85)) * 0.6 + fine * 0.4;
        float curtain = smoothstep(0.58, 1.08, wLip * 0.88 + drip * 0.48) * smoothstep(0.10, 0.56, wLip);
        float totalFoam = clamp(max(white, curtain * 0.94), 0.0, 1.0);
        vec3 foamBase = mix(vec3(0.86, 0.94, 0.98), vec3(0.98, 0.99, 1.0), smoothstep(0.32, 0.82, boil));
        vec3 foamCol = mix(foamBase * (0.84 + 0.22 * billow), vec3(0.40, 0.48, 0.62), uWaveNight * 0.8);
        diffuseColor.rgb = mix(waterCol, foamCol, totalFoam);
        diffuseColor.a = smoothstep(0.0, 1.0, clamp(vWaveAlpha, 0.0, 1.0)) * mix(max(mix(0.5, 0.95, smoothstep(0.12, 0.6, wRise)), smoothstep(0.9, 2.4, vWaveWorld.y)), 1.0, totalFoam);
        if (diffuseColor.a < 0.01) discard;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.9, totalFoam);`)
      .replace("#include <opaque_fragment>", `float wFres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
        outgoingLight += mix(vec3(0.16, 0.26, 0.32), vec3(0.03, 0.05, 0.10), uWaveNight) * wFres * 0.5 * (1.0 - totalFoam);
        outgoingLight += waterCol * wRise * 0.16 * (1.0 - totalFoam) * (1.0 - uWaveNight);
        // Whitewater scatters light on its own: stays white in shade, blue in the hollows
        vec3 foamLit = foamCol * (0.8 + 0.2 * clamp(normalize(vWaveWorld - cameraPosition).y + 1.0, 0.0, 1.0)) * mix(1.0, 0.55, uWaveNight);
        outgoingLight = mix(outgoingLight, foamLit, totalFoam * 0.78);
        #include <opaque_fragment>`)
      // A wave face is never a mirror: the sun breaks up into glints that run with the ripples instead of one big white patch
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        float glint = wNoise(vec2(lineX * 2.6, vFlow.y * 1.9 - uWaveTime * 1.7)) * 0.6 + wNoise(wp * 2.3 + vec2(-uWaveTime * 1.1, uWaveTime * 0.8)) * 0.4;
        reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(1.4)) * (0.07 + 0.75 * smoothstep(0.6, 0.78, glint)) * (1.0 - totalFoam);`);
  };
  mat.customProgramCacheKey = () => "cityline-surf-wave-v8";
  return mat;
}

/** Reef below the surface and the foam carpet that broken waves leave behind. */
function makeReefMaterial(wu: WaveUniforms, part: "FLOOR" | "FOAM"): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: { [part]: 1 },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: part === "FLOOR" ? { ...wu, uReefFloor: { value: reefFloorTexture() } } : wu,
    vertexShader: `
      #ifdef FLOOR
      attribute float aReef;
      attribute float aShelf;
      #else
      attribute float aFoam;
      #endif
      varying float vReef;
      varying float vShelf;
      varying float vFoam;
      varying vec3 vPos;
      void main() {
        #ifdef FLOOR
        vReef = aReef;
        vShelf = aShelf;
        vFoam = 0.0;
        #else
        vReef = 0.0;
        vShelf = 0.0;
        vFoam = aFoam;
        #endif
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float uWaveTime;
      uniform float uWaveNight;
      uniform vec3 uWaveDeep;
      uniform vec3 uWaveMid;
      uniform vec3 uWaveLagoon;
      uniform vec3 uWaveSunDir;
      uniform sampler2D uReefFloor;
      uniform float uSeaHalf;
      varying float vReef;
      varying float vShelf;
      varying float vFoam;
      varying vec3 vPos;
      ${NOISE_GLSL}
      const float TILE = 1.0 / ${REEF_TILE.toFixed(1)};
      void main() {
        vec2 p = vPos.xz;
        vec2 wob = vec2(sin(p.y * 0.6 + uWaveTime * 1.1), cos(p.x * 0.55 - uWaveTime * 0.9)) * 0.1;
        #ifdef FLOOR
        // The look goes on through the surface, bent downwards, until it meets coral or sand
        vec3 eye = normalize(vPos - cameraPosition);
        vec3 ray = normalize(vec3(eye.x * 0.75, min(-0.42, eye.y), eye.z * 0.75));
        vec2 run = ray.xz / -ray.y;
        float uneven = wNoise(p * 0.06 + 4.0) - 0.5;
        float ground = mix(mix(9.0, 2.3, smoothstep(0.0, 0.92, vShelf)), 0.5, smoothstep(0.95, 1.3, vShelf)) + uneven * 1.3 * smoothstep(1.3, 0.9, vShelf);
        float grow = 1.75 * smoothstep(0.12, 0.6, vReef + uneven * 0.35);
        float top = ground - grow;
        // Sharpness from the flat surface: beside each other the look meets different heads, that gave coarse blocks
        vec2 sharpX = dFdx(p) * TILE;
        vec2 sharpY = dFdy(p) * TILE;
        vec2 q = p + wob + run * top;
        float down = top;
        vec4 floorTex = vec4(0.0);
        float above = 0.0;
        for (int i = 0; i < 6; i++) {
          floorTex = texture2DGradEXT(uReefFloor, q * TILE, sharpX, sharpY);
          float gap = ground - floorTex.a * grow - down;
          if (grow < 0.06) break;
          if (gap <= 0.0) {
            // Between the last two steps lies the real place, otherwise the heads look like stacked plates
            if (i > 0) {
              float low = down;
              float up = down - grow / 5.0;
              for (int k = 0; k < 2; k++) {
                down = mix(up, low, clamp(above / max(0.001, above - gap), 0.05, 0.95));
                q = p + wob + run * down;
                floorTex = texture2DGradEXT(uReefFloor, q * TILE, sharpX, sharpY);
                float now = ground - floorTex.a * grow - down;
                if (now <= 0.0) { low = down; gap = now; } else { up = down; above = now; }
              }
            }
            break;
          }
          above = gap;
          down += grow / 5.0;
          q = p + wob + run * down;
        }
        down = min(down, ground);
        float high = floorTex.a * step(0.01, grow);
        // Light from the side gives every head a bright and a dark flank
        vec2 sun = normalize(uWaveSunDir.xz + 0.001) * 0.32;
        float flank = texture2DGradEXT(uReefFloor, (q - sun) * TILE, sharpX, sharpY).a - texture2DGradEXT(uReefFloor, (q + sun) * TILE, sharpX, sharpY).a;
        float coral = smoothstep(0.03, 0.12, high) * smoothstep(0.05, 0.4, grow);
        vec3 sandCol = vec3(0.80, 0.74, 0.52) * (0.94 + 0.05 * sin(q.x * 0.9 + q.y * 1.5 + 5.0 * uneven + 9.0 * wNoise(q * 0.16)) * smoothstep(0.35, 0.7, wNoise(q * 0.09 + 21.0)) * (1.0 - smoothstep(40.0, 190.0, length(vPos - cameraPosition))));
        vec3 bottom = mix(sandCol, floorTex.rgb * floorTex.rgb * 1.05, coral);
        bottom *= clamp(1.0 - flank * grow * 0.6, 0.5, 1.3);
        // Moving light net on the bottom
        float net = pow(wLace(q * 0.42 + vec2(uWaveTime * 0.12, uWaveTime * 0.08)), 7.0);
        bottom += vec3(0.5, 0.6, 0.5) * net * 0.2 * (1.0 - uWaveNight);
        // Water swallows red first and the bottom with depth
        float way = down * mix(1.0, length(vec3(run, 1.0)), 0.5);
        vec3 water = mix(uWaveMid, uWaveLagoon * vec3(0.36, 0.84, 0.88), smoothstep(0.05, 0.85, vShelf));
        vec3 col = mix(water, bottom, exp(-way * vec3(0.34, 0.15, 0.13)));
        // Same colours as the sea around it: grey-green Atlantic in the north
        float north = 1.0 - smoothstep(-0.95, 0.55, p.y / uSeaHalf);
        float grey = dot(col, vec3(0.3, 0.5, 0.2));
        col = mix(col, mix(col, vec3(grey) * vec3(0.66, 1.0, 1.04), 0.5) * 0.76, north);
        col *= mix(1.0, 0.4, uWaveNight);
        float alpha = smoothstep(0.0, 0.8, vShelf);
        alpha *= alpha * 0.4 + 0.56;
        // At the beach the little waves of the sea run over it
        alpha *= 1.0 - 0.72 * smoothstep(1.0, 1.28, vShelf);
        // Flat over the water the sky lies on it, not the bottom
        float flatLook = pow(1.0 - min(1.0, abs(eye.y)), 5.0);
        alpha *= 1.0 - flatLook * 0.45;
        #else
        if (vFoam < 0.015) discard;
        // Soft, turbulent trailing whitewater carpet: dense aerated wake that drifts and feathers into lace
        float drift = wNoise(p * 0.14 + vec2(uWaveTime * 0.08, -uWaveTime * 0.05) + 3.0);
        float lace = wLace(p * 0.46 + vec2(uWaveTime * 0.07, -uWaveTime * 0.05) + wob * 1.5 + vec2(drift * 0.45));
        float fine = wNoise(p * 2.4 + vec2(uWaveTime * 0.22, -uWaveTime * 0.16));
        float f0 = vFoam * (0.52 + 0.68 * drift);
        float denseBody = smoothstep(0.36, 0.86, f0 + (fine - 0.5) * 0.28) * 0.72;
        float web = smoothstep(0.96 - f0 * 0.78, 1.18 - f0 * 0.65, lace * 0.82 + fine * 0.24) * smoothstep(0.015, 0.24, vFoam);
        float foam = clamp(max(denseBody, web), 0.0, 1.0);
        vec3 bubbleTint = mix(uWaveLagoon * vec3(0.84, 1.04, 1.02), vec3(0.96, 0.98, 1.0), smoothstep(0.18, 0.72, foam));
        vec3 foamCol = mix(bubbleTint, vec3(0.38, 0.46, 0.6), uWaveNight * 0.8);
        vec3 col = foamCol;
        float alpha = foam * smoothstep(0.015, 0.18, vFoam) * 0.86;
        #endif
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Simple pool of soft round points. */
export class PointPool {
  readonly points: THREE.Points;
  readonly mat: THREE.PointsMaterial;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private cursor = 0;
  /** Drops in the air. Without any there is nothing to move, send or draw. */
  private alive = 0;

  constructor(private readonly count: number, size: number, opacity: number, private readonly gravity: number, private readonly drag: number, private readonly floorY = SURF_WATER_Y - 0.1) {
    this.pos = new Float32Array(count * 3).fill(-999);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({ color: 0xf4fbff, size, map: softDotTexture(), transparent: true, opacity, depthWrite: false });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number): void {
    const i = this.cursor;
    this.alive = 1;
    this.cursor = (i + 1) % this.count;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = life;
  }

  update(dt: number): void {
    if (this.alive === 0) return;
    const slow = Math.exp(-this.drag * dt);
    let alive = 0;
    for (let i = 0; i < this.count; i += 1) {
      const k = i * 3;
      if (this.life[i]! <= 0) continue;
      this.life[i] = this.life[i]! - dt;
      this.vel[k] = this.vel[k]! * slow;
      this.vel[k + 1] = this.vel[k + 1]! * slow - this.gravity * dt;
      this.vel[k + 2] = this.vel[k + 2]! * slow;
      this.pos[k] = this.pos[k]! + this.vel[k]! * dt;
      this.pos[k + 1] = this.pos[k + 1]! + this.vel[k + 1]! * dt;
      this.pos[k + 2] = this.pos[k + 2]! + this.vel[k + 2]! * dt;
      if (this.life[i]! <= 0 || this.pos[k + 1]! < this.floorY) {
        this.life[i] = 0;
        this.pos[k + 1] = -999;
      } else alive += 1;
    }
    this.alive = alive;
    this.points.visible = alive > 0;
    (this.points.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  }
}

const REEF_A = 96;
const REEF_D = 60;
/** Extent of the reef mesh as a share of the zone. */
const REEF_HALF = 0.66;
const REEF_OUT = -0.86;
const REEF_IN = 1;

/** Triangles of one wave ribbon. */
export function waveIndices(step = 1): THREE.BufferAttribute {
  const out: number[] = [];
  for (let ia = 0; ia < SEG_ALONG; ia += step) {
    for (let ic = 0; ic < SEG_CROSS; ic += step) {
      const a = ia * (SEG_CROSS + 1) + ic;
      const c = a + step * (SEG_CROSS + 1);
      out.push(a, a + step, c + step, a, c + step, c);
    }
  }
  return new THREE.BufferAttribute(new Uint16Array(out), 1);
}

/** One break: three wave meshes, the reef with its foam carpet, and two buoys. */
/** Normals of the wave grid straight from the neighbours: same result as computeVertexNormals, several times faster. */
function gridNormals(P: Float32Array, N: Float32Array, step = 1): void {
  const row = SEG_CROSS + 1;
  for (let a = 0; a <= SEG_ALONG; a += step) {
    const back = a > 0 ? -row * 3 * step : 0;
    const next = a < SEG_ALONG ? row * 3 * step : 0;
    for (let c = 0; c < row; c += step) {
      const i = (a * row + c) * 3;
      const l = c > 0 ? i - 3 * step : i;
      const r = c < SEG_CROSS ? i + 3 * step : i;
      const ax = P[i + next]! - P[i + back]!;
      const ay = P[i + next + 1]! - P[i + back + 1]!;
      const az = P[i + next + 2]! - P[i + back + 2]!;
      const bx = P[r]! - P[l]!;
      const by = P[r + 1]! - P[l + 1]!;
      const bz = P[r + 2]! - P[l + 2]!;
      const nx = ay * bz - az * by;
      const ny = az * bx - ax * bz;
      const nz = ax * by - ay * bx;
      const inv = WINDING / Math.max(1e-9, Math.sqrt(nx * nx + ny * ny + nz * nz));
      N[i] = nx * inv;
      N[i + 1] = ny * inv;
      N[i + 2] = nz * inv;
    }
  }
}
/** Direction of the index order in `waveIndices`. */
const WINDING = -1;

export class SurfSpotView {
  readonly group = new THREE.Group();
  private readonly waves: { mesh: THREE.Mesh; pos: THREE.BufferAttribute; alpha: THREE.BufferAttribute; normal: THREE.BufferAttribute; data: THREE.BufferAttribute; flow: THREE.BufferAttribute; /** 2 = far away: only every second corner is worked out and drawn. */ step: number }[] = [];
  private reefFoam: THREE.BufferAttribute | null = null;
  private readonly reefGrid: { along: number; depth: number }[] = [];
  private readonly buoys: THREE.Group[] = [];
  private shelf: Float32Array | null = null;
  private readonly col = makeWaveColumn();
  private debt = 0;
  private round = 0;
  private spitIn = 0;

  constructor(readonly sim: SurfWaveSim, waveMat: THREE.Material, reefMat: THREE.Material | null, indices = waveIndices()) {
    const n = (SEG_ALONG + 1) * (SEG_CROSS + 1);
    for (let i = 0; i < WAVE_SLOTS; i += 1) {
      const geo = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
      const alpha = new THREE.BufferAttribute(new Float32Array(n), 1);
      const data = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
      const flow = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
      const normal = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
      geo.setAttribute("position", pos);
      geo.setAttribute("normal", normal);
      geo.setAttribute("aWaveAlpha", alpha);
      geo.setAttribute("aWaveData", data);
      geo.setAttribute("aFlow", flow);
      geo.setIndex(indices);
      const mesh = new THREE.Mesh(geo, waveMat);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.waves.push({ mesh, pos, alpha, normal, data, flow, step: 1 });
    }

    if (!reefMat) return;
    // Foam carpet; the reef below it belongs to the whole coast
    const spot = sim.spot;
    const count = (REEF_A + 1) * (REEF_D + 1);
    const rp = new Float32Array(count * 3);
    const shelf = (this.shelf = new Float32Array(count));
    const idx: number[] = [];
    for (let a = 0; a <= REEF_A; a += 1) {
      for (let d = 0; d <= REEF_D; d += 1) {
        const along = lerp(-REEF_HALF, REEF_HALF, a / REEF_A) * spot.zoneLength;
        const depth = lerp(REEF_OUT, REEF_IN, d / REEF_D) * spot.zoneDepth;
        const i = a * (REEF_D + 1) + d;
        const w = sim.localToWorld(along, depth);
        rp.set([w.x, SURF_WATER_Y - 0.015, w.z], i * 3);
        shelf[i] = reefFloor(spot, w.x, w.z).shelf;
        this.reefGrid.push({ along, depth });
        if (a < REEF_A && d < REEF_D) idx.push(i, i + 1, i + REEF_D + 2, i, i + REEF_D + 2, i + REEF_D + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(rp, 3));
    this.reefFoam = new THREE.BufferAttribute(new Float32Array(count), 1);
    geo.setAttribute("aFoam", this.reefFoam);
    geo.setIndex(idx);
    const reefMesh = new THREE.Mesh(geo, reefMat);
    reefMesh.renderOrder = 3;
    this.group.add(reefMesh);

    this.addBuoys();
  }

  private addBuoys(): void {
    const red = new THREE.MeshStandardMaterial({ color: 0xe65232, roughness: 0.45, metalness: 0.08 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf5f0e1, roughness: 0.5, metalness: 0.05 });
    for (let i = 0; i < 2; i += 1) {
      const buoy = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.38, 14), red);
      base.position.y = 0.08;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.24, 14), white);
      stripe.position.y = 0.34;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.52, 6), white);
      mast.position.y = 0.68;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.04), red);
      flag.position.set(0.17, 0.84, 0);
      buoy.add(base, stripe, mast, flag);
      this.group.add(buoy);
      this.buoys.push(buoy);
    }
  }

  update(dt: number, detail: boolean, drops: PointPool, mist: PointPool): void {
    this.debt += dt;
    if (this.group.visible) {
      this.round += 1;
      for (let i = 0; i < WAVE_SLOTS; i += 1) this.shapeWave(i);
      if (detail && dt > 0) this.emitWater(dt, drops, mist);
      this.placeBuoys();
    }
    // The foam carpet changes slowly
    if (this.debt >= 0.1 || dt === 0) {
      this.spreadFoam(this.debt);
      this.debt = 0;
    }
  }

  /** Shallow water under this place, from the grid of the reef. */
  private shelfOver(along: number, depth: number): number {
    if (!this.shelf) return 0;
    const { zoneLength, zoneDepth } = this.sim.spot;
    const a = ((along / zoneLength + REEF_HALF) / (2 * REEF_HALF)) * REEF_A;
    const d = ((depth / zoneDepth - REEF_OUT) / (REEF_IN - REEF_OUT)) * REEF_D;
    if (!(a > 0 && d > 0 && a < REEF_A && d < REEF_D)) return 0;
    const ia = Math.floor(a);
    const id = Math.floor(d);
    const i = ia * (REEF_D + 1) + id;
    const S = this.shelf;
    return lerp(lerp(S[i]!, S[i + 1]!, d - id), lerp(S[i + REEF_D + 1]!, S[i + REEF_D + 2]!, d - id), a - ia);
  }

  /** Which corners of the wave grid are drawn. */
  detail(fine: THREE.BufferAttribute, coarse: THREE.BufferAttribute, camera: THREE.Vector3): void {
    const { zoneLength } = this.sim.spot;
    const at = this.sim.worldToLocal(camera.x, camera.z);
    const along = clamp(at.along, -zoneLength / 2, zoneLength / 2);
    this.waves.forEach((wave, i) => {
      const state = this.sim.waves[i]!;
      const far = state.active ? Math.hypot(at.depth - this.sim.crestDepth(state, along), at.along - along, camera.y) : Infinity;
      // Two limits, so that a wave at the border does not flip to and fro
      if (far < 85) wave.step = 1;
      else if (far > 100) wave.step = 2;
      const indices = wave.step === 1 ? fine : coarse;
      if (wave.mesh.geometry.index !== indices) wave.mesh.geometry.setIndex(indices);
    });
  }

  /** Hide waves and buoys while the break rests. */
  rest(on: boolean): void {
    for (const b of this.buoys) b.visible = !on;
    if (on) for (const w of this.sim.waves) w.envelope = 0;
  }

  private shapeWave(slot: number): void {
    const sim = this.sim;
    const spot = sim.spot;
    const wave = sim.waves[slot]!;
    const view = this.waves[slot]!;
    view.mesh.visible = wave.active && wave.fade > 0.004 && wave.envelope > 0.004;
    if (!view.mesh.visible) return;
    const P = view.pos.array as Float32Array;
    const A = view.alpha.array as Float32Array;
    const D = view.data.array as Float32Array;
    const F = view.flow.array as Float32Array;
    const half = spot.zoneLength * 0.5 * REACH;
    const col = this.col;
    // More slices around the breaking point, gently concentrated so vertex spacing stays smooth
    const focus = clamp((wave.peelAlong - spot.peelDir * 14) / half, -0.82, 0.82);
    const waveAlpha = wave.fade;
    // Deterministic draw order by wave progress so overlapping transparent slots never flip frame-to-frame
    view.mesh.renderOrder = 4 + Math.round(clamp01((wave.progress + 0.5) / 2) * 3);
    const step = view.step;
    for (let ia = 0; ia <= SEG_ALONG; ia += step) {
      const t = (ia / SEG_ALONG) * 2 - 1;
      const u = t < 0
        ? focus - (focus + 1) * Math.pow(-t, 1.55)
        : focus + (1 - focus) * Math.pow(t, 1.55);
      const along = u * half;
      const alive = sim.shapeColumn(wave, along, col);
      const crest = sim.crestDepth(wave, along);
      const alongEdge = smootherstep((1 - Math.abs(u)) / 0.38);
      const land = sim.landAt(along);
      // Fresh whitewater is dense, older foam behind the bore softly tears open
      const old = smootherstep(((wave.peelAlong - along) * spot.peelDir - 38) / 85);
      const dense = (1 - 0.45 * old) * (0.92 + 0.08 * Math.sin(along * 0.24 + sim.time * 0.6));
      // Running up the beach every wave turns white
      const wash = 0.9 * (1 - smoothstep((land - crest - 8) / 16));
      const ground = (ia / step + this.round) % 3 === 0;
      for (let ic = 0; ic <= SEG_CROSS; ic += step) {
        const v = ia * (SEG_CROSS + 1) + ic;
        const row = ROWS[ic]!;
        const s = ic / SEG_CROSS;
        const y = alive ? mixPoints(col.y, row) : 0;
        const z = alive ? mixPoints(col.z, row) : WAVE_CROSS_MIN + s * WAVE_CROSS_SPAN;
        const depth = crest - z;
        const p3 = v * 3;
        P[p3] = spot.originX + spot.alongDirX * along + spot.shoreDirX * depth;
        P[p3 + 1] = SURF_WATER_Y + 0.005 + y;
        P[p3 + 2] = spot.originZ + spot.alongDirZ * along + spot.shoreDirZ * depth;
        if (sim.ceilingAt) {
          const ceiling = sim.ceilingAt(P[p3]!, P[p3 + 2]!);
          if (ceiling !== null && P[p3 + 1]! > ceiling) P[p3 + 1] = ceiling;
        }
        const edge = alongEdge * smootherstep(Math.min(s, 1 - s) / 0.14) * (1 - smoothstep((depth - land) / 5));
        const boreFoam = Math.min(1, Math.max(col.broken * 1.45, wash)) * dense * smoothstep((s - 0.08) / 0.1) * (1 - smoothstep((s - 0.68 + 0.2 * old) / 0.26));
        // Crisp whitewater splash where the falling lip touches down on the flat trough + lip tip spray
        const landStrength = smoothstep((col.thrown - 0.42) / 0.36) * (1 - col.broken * 0.45);
        const troughSplash = landStrength * 0.96 * Math.exp(-Math.pow((s - 0.16) / 0.075, 2));
        const tipSplash = landStrength * 0.72 * Math.exp(-Math.pow((s - 0.64) / 0.045, 2));
        const landing = Math.max(troughSplash, tipSplash);
        D[p3] = alive ? clamp01(Math.max(boreFoam, landing)) : 0;
        D[p3 + 1] = alive ? ROW_LIP[ic]! * col.lip : 0;
        D[p3 + 2] = alive ? clamp01(y / Math.max(0.8, wave.peakHeight)) : 0;
        F[p3] = along;
        F[p3 + 1] = s * 16;
        // The reef below hardly changes from frame to frame: a third of the slices each time
        if (ground) F[p3 + 2] = this.shelfOver(along, depth);
        // Flat skirts fade cleanly to 0 alpha (no coplanar z-fighting with reef or other wave slots)
        const liftAlpha = clamp01(Math.abs(y) * 2.2);
        A[v] = alive ? edge * waveAlpha * clamp01(Math.max(liftAlpha, D[p3]!, D[p3 + 1]! * 0.85)) : 0;
      }
    }
    view.pos.needsUpdate = true;
    view.alpha.needsUpdate = true;
    view.data.needsUpdate = true;
    view.flow.needsUpdate = true;
    gridNormals(P, view.normal.array as Float32Array, step);
    view.normal.needsUpdate = true;
  }

  /** Spray from the lip, explosion where it lands, boiling bore, and mist blown out of the tube. */
  private emitWater(dt: number, drops: PointPool, mist: PointPool): void {
    const sim = this.sim;
    const spot = sim.spot;
    const amount = Math.min(3, dt * 60);
    const some = (n: number): number => Math.floor(n * amount + Math.random());
    const r = (k = 1): number => (Math.random() - 0.5) * 2 * k;
    for (const w of sim.waves) {
      if (!w.active || w.envelope < 0.35) continue;
      const sec = sectionAt(spot.style, w.ride);
      const H = w.peakHeight * w.envelope * sec.height;
      const long = crestScale(w.peakHeight);
      const wide = faceWidth(H);
      const lots = long * long;
      const open = tubeLength(Math.min(1.1, sec.hollow * w.hollow));
      const put = (ahead: number, z: number): { x: number; z: number } => {
        const along = w.peelAlong + ahead * long * spot.peelDir;
        return sim.localToWorld(along, Math.min(sim.landAt(along) - 1, sim.crestDepth(w, along) - z * wide));
      };
      // Where it hits the shore it splashes up
      for (let i = some(3 * long); i > 0; i -= 1) {
        const along = r(spot.zoneLength * 0.6);
        const land = sim.landAt(along);
        const room = land - sim.crestDepth(w, along);
        if (room < 2 || room > 9 || Math.abs(along - w.peelAlong) > spot.zoneLength * 0.6) continue;
        const at = sim.localToWorld(along, land - 1);
        drops.emit(at.x, SURF_WATER_Y + 0.3, at.z, r(1), 2 + Math.random() * H * 0.9, r(1), 0.6 + Math.random() * 0.4);
      }
      // No lip and no mist where the breaking point has already reached the land
      if (sim.landAt(w.peelAlong) - sim.crestDepth(w, w.peelAlong) < RUN_UP * 0.5) continue;
      // Wind lifts a veil off the crest, back out to sea
      for (let i = some(1.6 * long); i > 0; i -= 1) {
        const at = put(Math.random() * 9 - 2, -0.3);
        drops.emit(at.x, SURF_WATER_Y + H * 1.02, at.z, -spot.shoreDirX * (1.5 + Math.random() * 2) + r(0.5), 0.9 + Math.random() * 1.4, -spot.shoreDirZ * (1.5 + Math.random() * 2) + r(0.5), 0.6 + Math.random() * 0.4);
      }
      // The crest feathers in gusts just before it throws
      const gust = smoothstep(Math.sin(sim.time * 1.3 + w.mood.phase) * 0.5 + 0.35);
      for (let i = some(0.5 * gust * long); i > 0; i -= 1) {
        const at = put(3 + Math.random() * 9, 0.1);
        mist.emit(at.x, SURF_WATER_Y + H * 1.03, at.z, -spot.shoreDirX * (2.4 + Math.random() * 2) + r(0.4), 0.7 + Math.random() * 0.8, -spot.shoreDirZ * (2.4 + Math.random() * 2) + r(0.4), 0.45 + Math.random() * 0.35);
      }
      // Lip hits the trough
      const boom = (0.6 + sec.hollow * 2.2) * long;
      for (let i = some(boom); i > 0; i -= 1) {
        const at = put(-4 - Math.pow(Math.random(), 1.6) * open, -4.2 + r(0.7));
        drops.emit(at.x, SURF_WATER_Y + 0.2, at.z, spot.shoreDirX * (w.travelSpeed + 1.5) + r(1.8), (2.6 + Math.random() * 3.6 * sec.hollow + 1) * long, spot.shoreDirZ * (w.travelSpeed + 1.5) + r(1.8), 0.7 + Math.random() * 0.5);
      }
      for (let i = some(0.34 * lots * (0.4 + sec.hollow)); i > 0; i -= 1) {
        const at = put(-open + r(3), -3.6 + r(1));
        mist.emit(at.x, SURF_WATER_Y + 0.7 + Math.random() * H * 0.5, at.z, spot.shoreDirX * w.travelSpeed + r(0.8), (1 + Math.random() * 1.2) * lots, spot.shoreDirZ * w.travelSpeed + r(0.8), 0.9 * long + Math.random() * 0.6);
      }
      // Bore keeps boiling
      for (let i = some(1.1 * long); i > 0; i -= 1) {
        const at = put(-open - 1 - Math.random() * 26, -4.4 + r(1.2));
        drops.emit(at.x, SURF_WATER_Y + H * 0.42, at.z, spot.shoreDirX * w.travelSpeed + r(1), 1 + Math.random() * 1.7, spot.shoreDirZ * w.travelSpeed + r(1), 0.4 + Math.random() * 0.4);
      }
      // Pressed air blows mist out of a closed tube
      if (sec.hollow > 0.85) {
        this.spitIn -= dt;
        if (this.spitIn < 0) {
          if (this.spitIn < -0.35) this.spitIn = 2.2 + Math.random() * 1.6;
          // The blast runs along the tube and out of its mouth, together with the breaking point
          for (let i = some(1.8 * long); i > 0; i -= 1) {
            const at = put(-1 - Math.random() * 5, -2.2 + r(0.7));
            const push = (w.peelSpeed * spot.peelDir + 9 + Math.random() * 5) * spot.peelDir;
            mist.emit(at.x, SURF_WATER_Y + H * (0.3 + Math.random() * 0.25), at.z, spot.alongDirX * push + r(1) + spot.shoreDirX * w.travelSpeed, 0.4 + Math.random() * 0.8, spot.alongDirZ * push + r(1) + spot.shoreDirZ * w.travelSpeed, 0.6 + Math.random() * 0.4);
          }
        }
      }
    }
  }

  private spreadFoam(dt: number): void {
    if (!this.reefFoam) return;
    const F = this.reefFoam.array as Float32Array;
    const spot = this.sim.spot;
    const fade = Math.exp(-dt * 0.24);
    const live = this.sim.waves.filter((w) => w.active && w.envelope > 0.08 && w.breakGate > 0.2);
    for (let i = 0; i < F.length; i += 1) {
      const g = this.reefGrid[i]!;
      let f = F[i]! * fade;
      for (const w of live) {
        const ahead = (g.along - w.peelAlong) * spot.peelDir;
        if (ahead > -5 || g.depth > this.sim.landAt(g.along) - 1) continue;
        const rel = this.sim.crestDepth(w, g.along) - g.depth;
        const wide = faceWidth(w.peakHeight * w.envelope);
        if (rel > -5.5 * wide && rel < 5) f = Math.max(f, 0.86 * w.envelope * smoothstep((-ahead - 5) / 3));
      }
      const a = i / (REEF_D + 1) / REEF_A;
      const d = (i % (REEF_D + 1)) / REEF_D;
      F[i] = f * smoothstep(Math.min(a, 1 - a) / 0.08) * smoothstep(Math.min(d, 1 - d) / 0.16);
    }
    this.reefFoam.needsUpdate = true;
  }

  private placeBuoys(): void {
    if (this.buoys.length === 0) return;
    const spot = this.sim.spot;
    const at = [-0.3, 0.3].map((k) => this.sim.localToWorld(spot.zoneLength * k * spot.peelDir, -spot.zoneDepth * 0.36));
    this.buoys.forEach((b, i) => {
      const p = at[i]!;
      b.position.set(p.x, this.sim.sampleSurface(p.x, p.z).y, p.z);
      b.rotation.z = Math.sin(this.sim.time * 1.9 + i * 1.7) * 0.14;
      b.rotation.x = Math.cos(this.sim.time * 1.5 + i * 1.1) * 0.12;
    });
  }
}

/** One beach gets the giants: the last one without ships, so there is always a normal wave as well. */
export function giantOf(sims: readonly SurfWaveSim[]): SurfWaveSim | null {
  const open = sims.filter((sim) => !sim.calm);
  return open.length > 1 ? open[open.length - 1]! : null;
}

/** Breaking waves, reefs and foam on every surf spot of the island. */
export class SurfWavesLayer {
  readonly group = new THREE.Group();
  /** Best spot of the island. */
  sim: SurfWaveSim | null = null;
  sims: SurfWaveSim[] = [];
  /** Toggleable 3D debug overlays (zero cost when off). */
  readonly debug = new WaveDebugOverlay();

  private views: SurfSpotView[] = [];
  private readonly uniforms = makeUniforms();
  private readonly waveMat = makeWaveMaterial(this.uniforms);
  private readonly floorMat = makeReefMaterial(this.uniforms, "FLOOR");
  private readonly foamMat = makeReefMaterial(this.uniforms, "FOAM");
  private reef: THREE.Mesh | null = null;
  private readonly drops = new PointPool(DROPS, 0.5, 0.8, 6.4, 0.5);
  private readonly mist = new PointPool(MIST, 3.4, 0.2, 1.1, 1.3);
  private readonly indices = waveIndices();
  /** Every second corner, for waves far away. */
  private readonly farIndices = waveIndices(2);
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere(new THREE.Vector3(), 80);
  /** Around the whole break with the swell on its way in. */
  private readonly wide = new THREE.Sphere(new THREE.Vector3(), 170);
  private mapSeedKey = "";
  private coast = 0;
  private city: CityState | null = null;
  /** True while somebody surfs here. */
  hold = false;
  private tune: WaveTune = plainWave();
  private seed = 0;
  private frame = 0;

  constructor() {
    this.group.name = "surf-waves-layer";
    this.group.add(this.drops.points, this.mist.points, this.debug.group);
  }

  /** Sync surf breaks when the map changes. */
  sync(city: CityState): void {
    const coast = coastKey(city);
    const spots = coast === this.coast && city === this.city ? null : findSurfSpots(city);
    if (spots) {
      // Nobody gets the wave pulled away under the board: it moves after the ride
      const same = `${city.gen?.seed ?? 0}:${city.width}x${city.height}`;
      const places = `${same}|${spots.map((spot) => `${Math.round(spot.originX)},${Math.round(spot.originZ)},${spot.zoneLength}`).join(";")}`;
      const wait = this.hold && this.mapSeedKey.startsWith(`${same}|`) && places !== this.mapSeedKey;
      if (wait) for (const sim of this.sims) sim.readCoast(city);
      else {
        this.coast = coast;
        this.city = city;
        if (places === this.mapSeedKey) for (const sim of this.sims) sim.readCoast(city);
        else this.build(city, spots, places);
      }
    }
    this.calmHarbors(city);
  }

  private build(city: CityState, spots: readonly SurfBreakSpot[], key: string): void {
    this.mapSeedKey = key;
    this.uniforms.uSeaHalf.value = (city.height * CELL_SIZE) / 2;
    for (const v of this.views) {
      this.group.remove(v.group);
      v.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    this.sims = spots.map((spot) => new SurfWaveSim(spot));
    for (const sim of this.sims) {
      sim.setTune(this.tune);
      sim.readCoast(city);
    }
    if (this.reef) {
      this.group.remove(this.reef);
      this.reef.geometry.dispose();
    }
    this.reef = buildCoastReef(city, this.sims.map((sim) => sim.spot), SURF_WATER_Y - 0.02, this.floorMat);
    this.group.add(this.reef);
    this.seed = city.gen?.seed ?? 0;
    this.readSea(this.seed);
    this.calmHarbors(city);
    this.sim = this.sims.find((entry) => !entry.calm) ?? null;
    this.views = this.sims.map((sim, i) => {
      // Different timing everywhere
      for (let k = 0; k < i * 70; k += 1) sim.step(0.05);
      const view = new SurfSpotView(sim, this.waveMat, this.foamMat, this.indices);
      this.group.add(view.group);
      view.update(0, false, this.drops, this.mist);
      return view;
    });
  }

  /** Waves rest where the ships of a harbour come and go. */
  private calmHarbors(city: CityState): void {
    const piers = pierPieces(city);
    for (const sim of this.sims) {
      sim.calm = false;
      sim.runOut = RUN_OUT;
      sim.pierSpan = null;
      sim.chosen = reefKind(city.progress?.reefs, sim.spot.originX, sim.spot.originZ);
      sim.ceilingAt = piers.length > 0 ? (x, z) => pierWaveCeiling(city, x, z) : null;
      if (piers.length > 0) {
        const sp = sim.spot;
        const halfD = sp.zoneDepth * 0.5;
        let sumAlong = 0;
        let count = 0;
        let minDepth = Infinity;
        let maxDepth = -Infinity;
        for (const p of piers) {
          const dx = p.x - sp.originX;
          const dz = p.z - sp.originZ;
          const along = dx * sp.alongDirX + dz * sp.alongDirZ;
          const depth = dx * sp.shoreDirX + dz * sp.shoreDirZ;
          if (Math.abs(along) <= sp.zoneLength * 0.72 && depth >= -sp.zoneDepth * 0.65 && depth <= sp.zoneDepth * 1.65) {
            sumAlong += along;
            count += 1;
            if (depth < minDepth) minDepth = depth;
            if (depth > maxDepth) maxDepth = depth;
          }
        }
        if (count > 0) {
          sim.pierSpan = { along: sumAlong / count, minDepth, maxDepth };
          if (maxDepth > halfD * 0.95) {
            // Reach the shore end of the pier (and a little past it) so waves roll along the whole deck.
            const needed = (maxDepth / halfD + 1.05) / 2.0 + 0.14;
            sim.runOut = Math.max(RUN_OUT, Math.min(2.35, needed));
          }
        }
      }
    }
    for (let i = 0; i < city.services.length; i += 1) {
      if (city.services[i] !== ServiceKind.Harbor) continue;
      const hc = cellCoords(city, i);
      const at = cellToWorld(city, hc.x, hc.y);
      for (const sim of this.sims) if (Math.hypot(sim.spot.originX - at.x, sim.spot.originZ - at.z) < 105) sim.calm = true;
    }
    if (this.sims.length > 0 && this.sims.every((sim) => sim.calm)) {
      // At least one place to surf: the one farthest from the ships
      this.sims[this.sims.length - 1]!.calm = false;
    }
    this.pickGiant();
  }

  private pickGiant(): void {
    const giant = giantOf(this.sims);
    for (const sim of this.sims) {
      const was = sim.monster;
      sim.setMonster(sim === giant);
      if (was !== sim.monster) sim.setSea(this.sea);
    }
  }

  /** Show another kind of wave at one beach before it is built; null shows what is there. */
  tryReef(beach: number, kind: number | null): void {
    this.sims.forEach((sim, i) => { sim.trial = i === beach ? kind : null; });
    this.pickGiant();
  }

  /** Dev menu: all beaches at once. */
  setTune(tune: WaveTune): void {
    this.tune = tune;
    for (const sim of this.sims) sim.setTune(tune);
    this.pickGiant();
  }

  /** Minimal post-storm surf wave height boost (keeps surf feel intact). */
  setStormBoost(boost: number): void {
    const next = Math.max(1, Math.min(2.0, boost));
    for (const sim of this.sims) {
      if (Math.abs(sim.stormBoost - next) > 0.01) {
        const ratio = next / sim.stormBoost;
        sim.stormBoost = next;
        for (const w of sim.waves) if (w.active) w.peakHeight *= ratio;
      }
    }
  }

  /** How much the breaking waves lift something that floats here. */
  liftAt(x: number, z: number): number {
    return Math.max(0, this.swellAt(x, z));
  }

  /** Height of the breaking waves here, over the whole length of the break and down into the trough; 0 on open sea. */
  swellAt(x: number, z: number): number {
    let best = 0;
    for (const sim of this.sims) {
      if (sim.calm) continue;
      const { spot } = sim;
      if (Math.hypot(spot.originX - x, spot.originZ - z) > spot.zoneLength + spot.zoneDepth || Math.abs(sim.worldToLocal(x, z).along) > spot.zoneLength * 0.5 * REACH) continue;
      const here = sim.heightAt(x, z) - SURF_WATER_Y;
      // Where two breaks meet the higher water counts
      if (Math.abs(here) > Math.abs(best)) best = here;
    }
    return best;
  }

  /** Closest break to a place on the map. */
  nearest(x: number, z: number): SurfWaveSim | null {
    let best: SurfWaveSim | null = null;
    let dist = Infinity;
    for (const sim of this.sims) {
      if (sim.calm) continue;
      const d = Math.hypot(sim.spot.originX - x, sim.spot.originZ - z);
      if (d < dist) {
        dist = d;
        best = sim;
      }
    }
    return best;
  }

  /** Place of the island on the globe and the sea around it right now. */
  place: IslandPlace = islandPlace(0);
  sea: SwellState = seaState(this.place, 0);

  private readSea(seed: number, hours = Date.now() / 3_600_000): void {
    this.place = islandPlace(seed);
    this.sea = seaState(this.place, hours);
    for (const sim of this.sims) sim.setSea(this.sea);
  }

  update(dt: number, ocean?: SurfOceanUniforms): void {
    // The weather out at sea changes slowly
    if (this.frame % 1800 === 1799) this.readSea(this.seed);
    if (ocean) {
      const u = this.uniforms;
      u.uWaveDeep.value.copy(ocean.deep);
      u.uWaveMid.value.copy(ocean.mid);
      u.uWaveLagoon.value.copy(ocean.lagoon);
      u.uWaveNight.value = ocean.night;
      u.uWaveSunDir.value.copy(ocean.sunDir);
      u.uWaveTime.value = ocean.time;
      const bright = lerp(0.98, 0.45, ocean.night);
      this.drops.mat.color.setRGB(bright * 0.96, bright * 0.99, bright);
      this.mist.mat.color.copy(this.drops.mat.color);
      this.drops.mat.opacity = lerp(0.8, 0.42, ocean.night);
      this.mist.mat.opacity = lerp(0.2, 0.1, ocean.night);
    }
    this.frame += 1;
    const cam = ocean?.camera;
    if (cam) this.frustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.views.forEach((view, i) => {
      const spot = view.sim.spot;
      if (!view.sim.calm) view.sim.step(dt);
      view.rest(view.sim.calm);
      if (!cam) {
        view.update(dt, i === 0, this.drops, this.mist);
        return;
      }
      this.sphere.center.set(spot.originX, 0, spot.originZ);
      this.sphere.radius = spot.zoneLength * 0.5 + 15;
      this.wide.radius = spot.zoneLength * 0.5 * REACH + 20;
      const dist = cam.position.distanceTo(this.sphere.center);
      const seen = this.frustum.intersectsSphere(this.sphere);
      this.wide.center.copy(this.sphere.center);
      view.group.visible = seen || this.frustum.intersectsSphere(this.wide);
      if (seen) view.detail(this.indices, this.farIndices, cam.position);
      // Full rate up to 380 m avoids 3-frame stutter
      const turn = dist < 380 || (this.frame + i) % 3 === 0;
      if (seen && turn) view.update(dt * (dist < 380 ? 1 : 3), dist < 420, this.drops, this.mist);
    });
    if (dt > 0) {
      this.drops.update(dt);
      this.mist.update(dt);
    }
    if (this.debug.anyActive) {
      const focusSim = cam ? this.nearest(cam.position.x, cam.position.z) : this.sim;
      this.debug.update(focusSim);
    } else if (this.debug.group.visible) {
      this.debug.group.visible = false;
    }
  }

  dispose(): void {
    disposeObject3D(this.group);
  }
}
