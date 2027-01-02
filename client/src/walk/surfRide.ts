/**
 * 0.210: Wellenreiten vor der Insel — Paddeln, Pop-up, Carving entlang brechender Wellen,
 * 3P/1P-Kamera, Bewohner-Avatar auf detailliertem 3D-Surfbrett, Gischt-Partikel & Mobil-HUD.
 *
 * Pure physics core (createSurfPhysicsState, stepSurfPhysics) is exported for headless unit tests.
 */
import { stickSize } from "../ui/stickLook.ts";
import { sportLevel } from "./sportLevel.ts";
import { BoardStick, BoardTurn, GrindMoves, grindName } from "./boardStick.ts";
import { keepTouch, PadStick } from "./padStick.ts";
import { coastName } from "../render/surfForecast.ts";
import { sportGoals } from "./sportGoals.ts";
import { wearBoard } from "./boardStyles.ts";
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import * as THREE from "three";
import type { OutsideVisibility } from "./replayModels.ts";
import { EyeCam } from "./eyeCam.ts";
import {
  cellIndex,
  inBounds,
  isWater,
  pierPylons,
  pierSurfPass,
  worldToCell,
  type CityState,
  type PierPylon,
} from "../../../shared/src/index.ts";
import { playSfx, setAudioMode, unlockAudio, updateSurfAudio } from "../audio/sfx.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { BoardTrail } from "./wakeTrail.ts";
import { RiderAnimator } from "../render/riderRig.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { TowLine } from "../render/towLine.ts";
import { jetHook, JetTowCard, ropeHand, TowedBoard, type JetTowHost } from "./jetTow.ts";
import {
  faceWidth,
  SURF_WATER_Y,
  SurfWaveSim,
  type SurfBreakSpot,
  type SurfSectionKind,
  type SurfSurfaceSample,
} from "../render/surfWaves.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { softDotTexture } from "../render/softDot.ts";
import { RideCam } from "./rideCam.ts";
import { SurfGuideMarks, makeSurfGuide, pictureAngle, readSurfGuide, surfGuideText } from "./surfGuide.ts";

/** Views while surfing, in the order of the camera button. */
export const SURF_VIEWS = ["hinten", "seite", "oben", "strand", "ich"] as const;
export type SurfView = (typeof SURF_VIEWS)[number];
const VIEW_NAMES: Record<SurfView, string> = { hinten: "Hinten", seite: "Schräg oben", oben: "Drohne", strand: "Strand", ich: "Ich-Sicht" };
const VIEW_KEY = "cityline-surfview2";

/** "★★★☆☆" */
export function surfStars(stars: number): string {
  return "★".repeat(stars) + "☆".repeat(5 - stars);
}

/** Low on the face the wave hardly pushes yet, right under the lip it is steep. */
export type TakeoffTiming = "early" | "perfect" | "late";
export const takeoffTiming = (relDepth: number): TakeoffTiming => (relDepth < -2.7 ? "early" : relDepth < -0.9 ? "perfect" : "late");

export type SurfTrick = "" | "top" | "snap" | "cutback" | "air" | "tube" | "grind";
export type SurfGrab = "" | "indy" | "melon" | "nose" | "tail";

export type SurfModeState = "paddling" | "surfing" | "wipeout";

export interface SurfRideHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  city: CityState;
  sim: SurfWaveSim;
  /** All breaks of the island, for the spot button. */
  sims?: readonly SurfWaveSim[];
  /** Start paddling at this place on the water. */
  startAt?: { x: number; z: number };
  /** Caveman jump off the pier: leap from deck height onto the surfboard right into the wave! */
  caveman?: { x: number; y: number; z: number; dirX: number; dirZ: number };
  /** Place in the line-up when friends surf together, 0 = right at the peak. */
  seat?: number;
  harborCell: number;
  riderConfig?: AvatarConfig;
  /** Jetski of a friend close by, to be pulled into the wave. */
  tow?: JetTowHost;
  onExit: (x: number, z: number) => void;
}

export interface SurfPublicState {
  active: boolean;
  mode: SurfModeState;
  camMode: "3p" | "1p";
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  score: number;
  waveCount: number;
  inPocket: boolean;
  inBarrel: boolean;
  onFace: boolean;
}

export interface SurfPhysicsInput {
  /** -1 (left) .. +1 (right) */
  steer: number;
  /** -1 (back/brake) .. +1 (forward paddle / high trim) */
  throttle: number;
  /** True on the frame the action button / Space is pressed or held */
  actionHeld: boolean;
  /** True on the frame action was newly pressed */
  actionPressed: boolean;
  /** Push the board under the water while paddling. */
  diveHeld?: boolean;
  /** Where the surfer wants to go on the wave: along the peel (-1 back, 1 ahead) and up the face (-1 down, 1 up). */
  aim?: { along: number; up: number };
  /** Bent knees 0..1: the board turns tighter and gets more out of every pump. */
  crouch?: number;
  /** How far the board lies across under the feet, 0..1: a grind like that is worth more. */
  across?: number;
  /** Ollie in this step, 0..1 strong. */
  pop?: number;
  /** In the air: hand on the board. */
  grab?: SurfGrab;
  /** In the air: -1 forward … 1 backward roll. */
  roll?: number;
  /** Take-off pressed in this step. Leave it out and the surfer stands up by itself. */
  takeoff?: boolean;
}

export interface SurfPhysicsState {
  mode: SurfModeState;
  x: number;
  y: number;
  z: number;
  /** Heading in radians: 0 = +Z, +PI/2 = +X. */
  yaw: number;
  vx: number;
  vz: number;
  speed: number;
  carveLean: number;
  /** Seconds of wobble left after bouncing off a pier pylon. */
  wobble: number;
  impactVx: number;
  impactVz: number;
  standBlend: number;
  paddlePhase: number;
  score: number;
  rideScore: number;
  waveCount: number;
  rideTime: number;
  offWaveTimer: number;
  /** Grace timer while standing at low speed before dropping back to prone/paddling. */
  slowStandTimer: number;
  whitewaterTimer: number;
  wipeoutTimer: number;
  boostCooldown: number;
  boostTimer: number;
  cutbackCooldown: number;
  /** Seconds in the tube without a break. */
  barrelTime: number;
  inBarrel: boolean;
  section: SurfSectionKind;
  /** Speed of the board along its own nose; the wave adds its push to it. */
  trim: number;
  /** 0 = on the water, 1 = board and surfer fully pushed under. */
  dive: number;
  diveAir: number;
  diveLock: boolean;
  /** Where the wave crest was during this dive (negative = still coming). */
  diveRel: number;
  washCooldown: number;
  /** Turning speed of the board: a rail needs a moment to bite and to let go. */
  yawRate: number;
  /** The turn that is being carved: how far round, how high on the wave it was hardest, how far from the lip. */
  turned: number;
  turnPeak: number;
  turnRel: number;
  turnDist: number;
  /** Last finished manoeuvre, its points and how many different ones hang together. */
  trick: SurfTrick;
  trickPoints: number;
  chain: number;
  chainTime: number;
  /** Sideways speed of the board: how far the rail has let go. */
  slide: number;
  /** Launched off the lip. */
  air: boolean;
  vy: number;
  airYaw: number;
  airCooldown: number;
  /** Rolled so far in this air, and the whole flips of the last landed one. */
  flip: number;
  airFlips: number;
  grab: SurfGrab;
  grabTime: number;
  /** Knees bent right now, 0..1. */
  duck: number;
  /** Sliding along the lip. */
  grind: boolean;
  grindTime: number;
  grindCooldown: number;
  /** Stood up without a wave that pushes. */
  weak: boolean;
  /** Points of the last landed air and how far it was turned. */
  airPoints: number;
  airTurn: number;
  /** A take-off pressed a moment too soon still counts when the wave lifts the board. */
  takeoffWish: number;
  /** Where on the face the carried board should be: it moves up towards the lip. */
  takeoffRel: number;
  /** The wave carries the lying surfer right now: a take-off would work. */
  takeoffOpen: boolean;
  inPocket: boolean;
  onFace: boolean;
  /** Optional event fired on this step for HUD callouts & SFX. */
  event: "" | "catch" | "pocket" | "turn" | "kickout" | "wipeout" | "wave_end" | "barrel" | "barrel_exit" | "section" | "dive" | "dive_ok" | "washed" | "air" | "ollie" | "air_land" | "grind" | "grind_end" | "popup" | "lie_down" | "takeoff_early" | "takeoff_missed" | "pier_hit" | "pier_bump" | "pier_pass";
  /** How well the last take-off was timed. */
  takeoff: TakeoffTiming;
}

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapAngle(a: number): number {
  if (!Number.isFinite(a)) return 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Seconds a surfer stays under during a duck dive. */
/** Seconds a take-off pressed too soon keeps counting. */
const TAKEOFF_WISH = 0.4;
/** Metres per second the wave catches up with the lying surfer it carries. */
const TAKEOFF_DRIFT = 1.05;
export const DIVE_AIR = 2.4;
const DIVE_DEPTH = 1.35;
const AIR_GRAVITY = 9.2;
/** Pull down the face, a little stronger than on Earth: the rides are short. */
const SURF_GRAVITY = 15;
/** Water drag of a planing board, grows with the square of the speed (slightly higher so passive gliding bleeds speed). */
const SURF_DRAG = 0.029;
/** Grace period (seconds) a standing surfer keeps standing at low speed before dropping back to paddling. */
const SLOW_STAND_GRACE = 1.35;
/** Below this speed on the wave, the standing grace timer counts up unless the surfer pumps/catches speed again. */
const SLOW_STAND_SPEED = 2.8;
/** The board climbs over the edge this fast: the lip throws it into the air. */
const AIR_CLIMB = 3.5;
/** Height on the wave where a surfer who does nothing runs along. */
const TRIM_LINE = -1.9;

/** Create initial physics state positioned in calm water near the surf break facing the lineup. */
export function createSurfPhysicsState(spot: SurfBreakSpot): SurfPhysicsState {
  const dx = spot.lineupX - spot.launchX;
  const dz = spot.lineupZ - spot.launchZ;
  const yaw = Math.atan2(dx, dz);
  return {
    mode: "paddling",
    x: spot.launchX,
    y: SURF_WATER_Y,
    z: spot.launchZ,
    yaw,
    vx: 0,
    vz: 0,
    speed: 0,
    carveLean: 0,
    wobble: 0,
    impactVx: 0,
    impactVz: 0,
    standBlend: 0,
    paddlePhase: 0,
    score: 0,
    rideScore: 0,
    waveCount: 0,
    rideTime: 0,
    offWaveTimer: 0,
    slowStandTimer: 0,
    whitewaterTimer: 0,
    wipeoutTimer: 0,
    boostCooldown: 0,
    boostTimer: 0,
    cutbackCooldown: 0,
    barrelTime: 0,
    inBarrel: false,
    trim: 0,
    section: "takeoff",
    dive: 0,
    diveAir: DIVE_AIR,
    diveLock: false,
    diveRel: 99,
    washCooldown: 0,
    yawRate: 0,
    turned: 0,
    turnPeak: 0,
    turnRel: 0,
    turnDist: 0,
    trick: "",
    trickPoints: 0,
    chain: 0,
    chainTime: 0,
    slide: 0,
    air: false,
    vy: 0,
    airYaw: 0,
    airCooldown: 0,
    airPoints: 0,
    airTurn: 0,
    flip: 0,
    airFlips: 0,
    grab: "",
    grabTime: 0,
    duck: 0,
    grind: false,
    grindTime: 0,
    grindCooldown: 0,
    weak: false,
    takeoffWish: 0,
    takeoffRel: 0,
    takeoffOpen: false,
    takeoff: "perfect",
    inPocket: false,
    onFace: false,
    event: "",
  };
}

/**
 * Step the pure surfing physics state machine by dt seconds.
 * Handles paddling out, catching a peeling wave (auto or manual pop-up),
 * bottom turns / pocket speed / top-turn cutbacks, kick-out, wipeout, and wave-end recovery.
 */
export function stepSurfPhysics(
  st: SurfPhysicsState,
  sim: SurfWaveSim,
  input: SurfPhysicsInput,
  dt: number,
  isWaterAt?: (wx: number, wz: number) => boolean,
  pylons?: readonly PierPylon[],
): SurfSurfaceSample {
  const cdt = Math.min(0.05, Math.max(0.001, dt));
  st.impactVx = st.vx;
  st.impactVz = st.vz;
  st.event = "";
  st.boostCooldown = Math.max(0, st.boostCooldown - cdt);
  st.boostTimer = Math.max(0, st.boostTimer - cdt);
  st.cutbackCooldown = Math.max(0, st.cutbackCooldown - cdt);
  st.washCooldown = Math.max(0, st.washCooldown - cdt);
  st.airCooldown = Math.max(0, st.airCooldown - cdt);
  st.grindCooldown = Math.max(0, st.grindCooldown - cdt);
  st.duck = lerp(st.duck, st.mode === "surfing" ? clamp(input.crouch ?? 0, 0, 1) : 0, Math.min(1, cdt * 12));

  const spot = sim.spot;
  const sample = sim.sampleSurface(st.x, st.z);
  st.inPocket = sample.inPocket;
  st.onFace = sample.onFace;
  st.inBarrel = st.mode === "surfing" && sample.inBarrel;

  const steer = clamp(input.steer, -1, 1);
  const throttle = clamp(input.throttle, -1, 1);

  if (st.mode === "wipeout") {
    st.wipeoutTimer -= cdt;
    st.standBlend = lerp(st.standBlend, 0, Math.min(1, cdt * 10));
    st.dive = lerp(st.dive, 0, Math.min(1, cdt * 5));
    st.carveLean = lerp(st.carveLean, 0, Math.min(1, cdt * 8));
    // Drift gently shoreward with the whitewater while recovering
    st.vx = lerp(st.vx, spot.shoreDirX * 1.4, Math.min(1, cdt * 3));
    st.vz = lerp(st.vz, spot.shoreDirZ * 1.4, Math.min(1, cdt * 3));
    if (st.wipeoutTimer <= 0) {
      st.mode = "paddling";
      st.inBarrel = false;
      st.barrelTime = 0;
      st.whitewaterTimer = 0;
    }
  } else if (st.mode === "paddling") {
    st.standBlend = lerp(st.standBlend, 0, Math.min(1, cdt * 8));
    st.carveLean = lerp(st.carveLean, steer * 0.18, Math.min(1, cdt * 7));

    // Duck dive: hold to push the board under the wave, let go to come up behind it
    if (!input.diveHeld) st.diveLock = false;
    const wantDive = !!input.diveHeld && !st.diveLock && st.diveAir > 0;
    if (wantDive) {
      if (st.dive < 0.05) {
        st.event = "dive";
        st.diveRel = 99;
      }
      st.diveAir -= cdt;
      if (st.diveAir <= 0) st.diveLock = true;
    } else {
      st.diveAir = Math.min(DIVE_AIR, st.diveAir + cdt * 1.6);
    }
    st.dive = clamp(st.dive + (wantDive ? 3.6 : -3) * cdt, 0, 1);
    // What the water does up there hardly reaches the surfer down here
    const exposed = 1 - 0.95 * smooth01(st.dive * 1.5);
    if (st.dive > 0.5 && sample.waveIndex >= 0 && sample.y > SURF_WATER_Y + 0.5) {
      if (st.diveRel < 0 && sample.relDepth >= 0) {
        st.event = "dive_ok";
        st.score += 25;
        st.boostTimer = 0.5;
      }
      st.diveRel = sample.relDepth;
    }

    // Steering while prone on the board
    st.yawRate = lerp(st.yawRate, -steer * 2.6, Math.min(1, cdt * 8));
    st.yaw = wrapAngle(st.yaw + st.yawRate * cdt);

    // Sprint paddle boost on Space/Action
    if (input.actionPressed && st.boostCooldown <= 0 && !sample.onFace) {
      st.boostTimer = 0.65;
      st.boostCooldown = 1.4;
    }

    const fwdX = Math.sin(st.yaw);
    const fwdZ = Math.cos(st.yaw);
    const boostMul = st.boostTimer > 0 ? 1.55 : 1.0;
    const paddleThrust = throttle >= 0 ? throttle * 6.8 * boostMul : throttle * 3.2;

    // Wave face gravity & push when lined up on an incoming wave!
    const shoreAlign = fwdX * spot.shoreDirX + fwdZ * spot.shoreDirZ;
    let wavePushX = 0;
    let wavePushZ = 0;
    if (sample.onFace && shoreAlign > -0.2) {
      // The flat water in front of a big wave does not push yet
      const slopeBoost = (4.2 + sample.faceSlope * 7.5) * smooth01((sample.relDepth + 5.4) / 1.6);
      wavePushX = spot.shoreDirX * slopeBoost * 0.6 + spot.alongDirX * spot.peelDir * slopeBoost * 0.55;
      wavePushZ = spot.shoreDirZ * slopeBoost * 0.6 + spot.alongDirZ * spot.peelDir * slopeBoost * 0.55;
    }
    if (sample.foam > 0.4) {
      // Whitewater takes everything along that stays on top. Once its crest is past there is only foam left
      const roll = 13 * sample.foam * (1 - 0.9 * smooth01((sample.relDepth + 0.4) / 1.6)) *
        // Who keeps paddling out gets through after the first shove instead of riding it all the way to the beach
        (shoreAlign < 0 && st.washCooldown > 0 && st.washCooldown < 3.4 ? 0.25 : 1);
      wavePushX = spot.shoreDirX * roll;
      wavePushZ = spot.shoreDirZ * roll;
      st.whitewaterTimer = st.dive < 0.4 && shoreAlign < 0 && sample.relDepth < 0 ? st.whitewaterTimer + cdt : 0;
      if (st.whitewaterTimer > 0.4 && st.washCooldown <= 0) {
        st.event = "washed";
        st.washCooldown = 5;
      }
    }
    wavePushX *= exposed;
    wavePushZ *= exposed;

    const drag = Math.exp(-2.3 * cdt);
    st.vx = st.vx * drag + (fwdX * paddleThrust + wavePushX) * cdt * 2.4;
    st.vz = st.vz * drag + (fwdZ * paddleThrust + wavePushZ) * cdt * 2.4;

    // Out on the open sea a steady rhythm covers ground
    const where = sim.worldToLocal(st.x, st.z);
    const open = Math.abs(where.along) > spot.zoneLength * 0.75 || Math.abs(where.depth) > spot.zoneDepth * 0.8;
    const maxPaddleSpd = sample.onFace || sample.foam > 0.4 ? lerp(5.6, 9.5, exposed) : (open ? 9 : 5.6) * boostMul;
    const curSpd = Math.hypot(st.vx, st.vz);
    // Nobody outruns the wave that comes from behind: it catches up and lifts the board
    const limit = shoreAlign > 0.25 && sample.foam < 0.4 && (!sample.onFace || sample.relDepth < -3.4) ? Math.min(maxPaddleSpd, lerp(2.5, maxPaddleSpd, smooth01((sim.waveBehind(where.along, where.depth) - 9) / 11))) : maxPaddleSpd;
    if (curSpd > limit) {
      const s = limit / curSpd;
      st.vx *= s;
      st.vz *= s;
    }
    if (input.takeoff !== undefined && st.takeoffOpen && sample.onFace && shoreAlign > -0.25) {
      // Lying on the face the wave carries the board along and slowly catches up: that is the time to stand up
      st.takeoffRel = Math.max(st.takeoffRel, sample.relDepth - 0.6) + TAKEOFF_DRIFT * cdt;
      const toShore = clamp(sample.waveSpeed - TAKEOFF_DRIFT + (sample.relDepth - st.takeoffRel) * 5, 0, 16);
      const hold = Math.min(1, cdt * 9);
      st.vx = lerp(st.vx, spot.shoreDirX * toShore + spot.alongDirX * sample.peelSpeed * 0.95, hold);
      st.vz = lerp(st.vz, spot.shoreDirZ * toShore + spot.alongDirZ * sample.peelSpeed * 0.95, hold);
    }
    st.speed = Math.hypot(st.vx, st.vz);

    if (Math.abs(throttle) > 0.08 || st.boostTimer > 0) {
      st.paddlePhase += cdt * (st.boostTimer > 0 ? 11.5 : 7.8);
    }

    // The surfer decides when to stand up. Without that input (scripted rides) it happens by itself
    const byHand = input.takeoff !== undefined;
    if (input.takeoff) st.takeoffWish = TAKEOFF_WISH;
    const wasOpen = st.takeoffOpen;
    st.takeoffOpen =
      st.dive < 0.15 &&
      sample.onFace &&
      sample.waveIndex >= 0 &&
      // Over the crest it is gone
      (!byHand || sample.relDepth < (st.takeoffOpen ? 0.5 : -0.2)) &&
      // Flat open-sea swell only lifts the board
      sample.waveProgress > -0.06 &&
      sample.waveProgress < 1 &&
      shoreAlign > -0.25 &&
      // On the face, not on the flat water in front of it: standing up too early means riding away from the wave
      ((st.speed >= 3 && sample.relDepth > -3.5) || ((byHand || input.actionPressed) && sample.relDepth > -4.3)) &&
      (sample.y > SURF_WATER_Y + 0.4 || sample.relDepth > -2.8 || byHand || input.actionPressed) &&
      // Behind the breaking point there is only white water
      sample.distToPeel > -2;

    if (st.takeoffOpen && !wasOpen) st.takeoffRel = sample.relDepth;
    if (byHand && wasOpen && !st.takeoffOpen && sample.relDepth >= 0.5) st.event = "takeoff_missed";
    // Standing up works everywhere. Without the push of a wave it only lasts a moment
    if (input.takeoff && !st.takeoffOpen && st.dive < 0.15) {
      st.mode = "surfing";
      st.weak = true;
      st.takeoffWish = 0;
      st.rideTime = 0;
      st.rideScore = 0;
      st.offWaveTimer = 0;
      st.slowStandTimer = 0;
      st.whitewaterTimer = 0;
      st.barrelTime = 0;
      st.trim = Math.max(3.2, st.speed);
      st.event = "popup";
      return finishStep(st, sim, cdt, isWaterAt, pylons);
    }
    const stands = st.takeoffOpen && (!byHand || st.takeoffWish > 0);
    st.takeoffWish = Math.max(0, st.takeoffWish - cdt);

    if (stands) {
      catchWave(st, spot, sample, byHand);
    }
  } else {
    // --- SURFING (standing on the board, carving along the peeling wave face!) ---
    st.rideTime += cdt;
    st.standBlend = lerp(st.standBlend, 1, Math.min(1, cdt * 7.5));

    if (st.weak) {
      // A wave that comes in this moment still takes the surfer along
      if (sample.onFace && sample.waveProgress > -0.06 && sample.relDepth > -3.4 && sample.relDepth < 0.2 && sample.faceSlope > 0.2 && sample.distToPeel > -2) catchWave(st, spot, sample, true);
    }
    if (st.air && !input.actionPressed) {
      stepAir(st, sim, sample, input, steer, cdt);
    } else if (st.grind && !input.actionPressed) {
      stepGrind(st, sim, sample, input, steer, throttle, cdt);
    } else if (input.actionPressed && st.rideTime > (input.takeoff === undefined ? 0.45 : 1)) {
      st.mode = "paddling";
      st.air = false;
      st.grind = false;
      st.weak = false;
      st.score += Math.round(st.rideScore);
      st.rideScore = 0;
      // Turn back offshore ready to paddle out!
      st.yaw = Math.atan2(-spot.shoreDirX, -spot.shoreDirZ);
      st.vx = -spot.shoreDirX * 2.8;
      st.vz = -spot.shoreDirZ * 2.8;
      st.speed = 2.8;
      st.event = "kickout";
    } else {
      carveWave(st, sim, sample, input, steer, throttle, cdt);

      // Tube & Score accumulation
      st.inBarrel = sample.inBarrel;
      const waveEnding = sample.waveIndex >= 0 && sample.waveProgress > 1.08;
      if (sample.onFace && !st.weak && !waveEnding) {
        st.offWaveTimer = Math.max(0, st.offWaveTimer - cdt * 2.5);
        // Short standing grace period when slowing down: stay standing and let the surfer pump back up to speed
        if (st.speed < SLOW_STAND_SPEED && st.rideTime > 0.45) {
          st.slowStandTimer += cdt;
        } else {
          st.slowStandTimer = Math.max(0, st.slowStandTimer - cdt * 2.5);
        }
        finishTurn(st, sim, sample, cdt);
        const mult = (0.7 + sim.surf.stars * 0.1) * (sample.inBarrel ? 5 + clamp(-3 - sample.distToPeel, 0, 9) * 0.6 : sample.inPocket ? 2.4 : 1.0);
        st.rideScore += (12 + st.speed * 2.2) * mult * cdt;
        if (st.event === "" && !sample.inBarrel && sample.inPocket && st.rideTime > 1.0 && Math.floor(st.rideTime * 0.25) !== Math.floor((st.rideTime - cdt) * 0.25)) {
          st.event = "pocket";
        }
      } else {
        // Off the face or wave fading: keep standing through the grace period so the surfer can still catch speed again
        const here = sim.worldToLocal(st.x, st.z);
        const waveComing = !waveEnding && (sample.relDepth < 0 || sim.waveBehind(here.along, here.depth) < 12);
        st.offWaveTimer += waveComing ? cdt * 0.55 : cdt;
        if (st.speed < SLOW_STAND_SPEED) st.slowStandTimer += cdt;
      }

      // Tube ride: the longer inside, the better the exit
      if (sample.inBarrel) {
        const before = st.barrelTime;
        st.barrelTime += cdt;
        if (before < 0.2 && st.barrelTime >= 0.2) st.event = "barrel";
      } else if (st.barrelTime > 0) {
        if (st.barrelTime > 0.6 && sample.foam < 0.6) {
          st.rideScore += (120 + st.barrelTime * 160) * chainUp(st, "tube");
          st.event = "barrel_exit";
        }
        st.barrelTime = 0;
      }
      if (sample.onFace && sample.section !== st.section) {
        st.section = sample.section;
        if (st.rideTime > 0.8 && st.event === "") st.event = "section";
      }

      // Check wipeout in heavy churning whitewater behind the lip
      if (sample.foam > 0.72 && sample.distToPeel < -3.6) {
        st.whitewaterTimer += cdt;
      } else {
        st.whitewaterTimer = Math.max(0, st.whitewaterTimer - cdt * 1.5);
      }

      if (st.whitewaterTimer > 1.7 * sportLevel.ease) {
        st.mode = "wipeout";
        st.wipeoutTimer = 1.15;
        st.score += Math.round(st.rideScore * 0.5);
        st.rideScore = 0;
        st.event = "wipeout";
      } else if (st.offWaveTimer > SLOW_STAND_GRACE || st.slowStandTimer > SLOW_STAND_GRACE) {
        st.offWaveTimer = 0;
        st.slowStandTimer = 0;
        if (input.takeoff !== undefined) {
          // A player stays on the feet until the button says otherwise. The ride is counted, the next wave starts a new one
          if (!st.weak && !(sample.onFace && !waveEnding)) {
            st.score += Math.round(st.rideScore);
            st.rideScore = 0;
            st.event = "wave_end";
            st.weak = true;
          }
        } else {
          st.mode = "paddling";
          st.score += Math.round(st.rideScore);
          st.rideScore = 0;
          st.event = st.weak ? "lie_down" : "wave_end";
          st.weak = false;
        }
      }
    }
  }
  return finishStep(st, sim, cdt, isWaterAt, pylons);
}

/** The wave takes the board: from here on it is a ride. */
function catchWave(st: SurfPhysicsState, spot: SurfBreakSpot, sample: SurfSurfaceSample, byHand: boolean): void {
  st.mode = "surfing";
  st.weak = false;
  st.takeoffOpen = false;
  st.takeoffWish = 0;
  st.rideTime = 0;
  st.rideScore = 0;
  st.offWaveTimer = 0;
  st.slowStandTimer = 0;
  st.whitewaterTimer = 0;
  st.waveCount += 1;
  st.barrelTime = 0;
  st.section = sample.section;
  // Align gently into the peeling line along the wave face
  const idealX = spot.alongDirX * spot.peelDir * 0.78 + spot.shoreDirX * 0.62;
  const idealZ = spot.alongDirZ * spot.peelDir * 0.78 + spot.shoreDirZ * 0.62;
  st.yaw = wrapAngle(st.yaw + wrapAngle(Math.atan2(idealX, idealZ) - st.yaw) * 0.45);
  // Too early the wave hardly pushes yet, in the steep part right under the lip it throws the board down the face
  st.takeoff = takeoffTiming(sample.relDepth);
  const launchSpd = Math.max(st.speed, byHand ? { early: 5.8, perfect: 8.2, late: 7.2 }[st.takeoff] : 6.4);
  if (byHand) st.rideScore = { early: 0, perfect: 60, late: 30 }[st.takeoff];
  st.vx = Math.sin(st.yaw) * launchSpd;
  st.vz = Math.cos(st.yaw) * launchSpd;
  st.speed = launchSpd;
  st.event = "catch";
}

/** Move the board and put it on the water. */
function finishStep(st: SurfPhysicsState, sim: SurfWaveSim, cdt: number, isWaterAt?: (wx: number, wz: number) => boolean, pylons?: readonly PierPylon[]): SurfSurfaceSample {
  const { spot } = sim;
  // Integrate position with soft shoreline collision guard & surf-zone leash
  const inVx = st.impactVx;
  const inVz = st.impactVz;
  const nextX = st.x + st.vx * cdt;
  const nextZ = st.z + st.vz * cdt;
  const local = sim.worldToLocal(nextX, nextZ);
  // Nobody is held back while paddling: the whole sea is free
  const maxAlong = st.mode === "surfing" ? Math.max(spot.zoneLength * 0.72, Math.abs(sim.worldToLocal(st.x, st.z).along)) : Infinity;
  const pierDepthCap = spot.zoneDepth * Math.max(0.78, sim.runOut * 0.55 + 0.25);
  const maxDepth = st.mode === "surfing" ? Math.max(pierDepthCap, Math.abs(sim.worldToLocal(st.x, st.z).depth)) : Infinity;
  const clampedAlong = clamp(local.along, -maxAlong, maxAlong);
  const clampedDepth = clamp(local.depth, -maxDepth, maxDepth);
  const clampedW = sim.localToWorld(clampedAlong, clampedDepth);

  if (!isWaterAt || isWaterAt(clampedW.x, clampedW.z)) {
    st.x = clampedW.x;
    st.z = clampedW.z;
  } else {
    // Reached shallow beach — gently bounce offshore & drop to paddling
    st.vx *= -0.35;
    st.vz *= -0.35;
    if (st.mode === "surfing") {
      st.air = false;
      st.grind = false;
      st.weak = false;
      st.mode = "paddling";
      st.score += Math.round(st.rideScore);
      st.rideScore = 0;
      st.event = "wave_end";
    }
  }

  // Pier pylon collision: surfing into a pylon causes a wipeout; paddling slides around it
  if (pylons && pylons.length > 0) {
    const riderR = 0.55;
    for (const py of pylons) {
      const dx = st.x - py.x;
      const dz = st.z - py.z;
      const minDist = py.r + riderR;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDist * minDist) {
        const d = Math.sqrt(d2) || 0.001;
        const nx = dx / d;
        const nz = dz / d;
        st.x = py.x + nx * (minDist + 0.05);
        st.z = py.z + nz * (minDist + 0.05);
        if (st.mode === "surfing") {
          const speed = Math.hypot(inVx, inVz);
          const closing = -(inVx * nx + inVz * nz);
          const frontal = speed > 0.2 ? closing / speed : 0;
          
          // Only a hard, fast, head-on crash wipes out. Glancing or slow contact bounces off.
          const hard = closing > 8.2 && frontal > 0.72 && speed > 8.2;
          if (hard) {
            st.mode = "wipeout";
            st.wipeoutTimer = 1.6;
            st.air = false;
            st.grind = false;
            st.weak = false;
            st.vx = nx * 2.4;
            st.vz = nz * 2.4;
            st.rideScore = 0;
            st.event = "pier_hit";
          } else {
            if (closing > 0) {
              st.vx += closing * nx * 1.45;
              st.vz += closing * nz * 1.45;
            }
            st.vx *= 0.78;
            st.vz *= 0.78;
            st.speed = Math.hypot(st.vx, st.vz);
            st.wobble = 0.65;
            st.event = "pier_bump";
          }
        } else {
          const dot = st.vx * nx + st.vz * nz;
          if (dot < 0) {
            st.vx -= dot * nx * 1.2;
            st.vz -= dot * nz * 1.2;
          }
        }
        break;
      }
    }
  }
  if (st.wobble > 0) {
    st.wobble = Math.max(0, st.wobble - cdt);
    st.carveLean = Math.sin(st.wobble * 26) * 0.42 * Math.min(1, st.wobble / 0.25);
  }
  const finalSample = sim.sampleSurface(st.x, st.z);
  if (st.air || st.grind) return finalSample;
  if (st.mode === "surfing") {
    // Over a steep edge the board falls instead of sticking to the water: weightless for a moment, then it lands
    const fall = st.vy - AIR_GRAVITY * cdt;
    const y = Math.min(st.y + fall * cdt, finalSample.y + 0.6);
    st.vy = y > finalSample.y ? fall : clamp((finalSample.y - st.y) / cdt, -5, 2.5);
    st.y = Math.max(y, finalSample.y);
  } else {
    st.y = finalSample.y - st.dive * DIVE_DEPTH;
    st.vy = 0;
  }
  return finalSample;
}

/** Different manoeuvres in a row count more and more. */
function chainUp(st: SurfPhysicsState, trick: SurfTrick): number {
  if (st.chainTime <= 0) st.chain = 0;
  if (trick !== st.trick || st.chain === 0) st.chain = Math.min(8, st.chain + 1);
  st.trick = trick;
  st.chainTime = 5;
  return 1 + (st.chain - 1) * 0.25;
}

/** A carve is over when the board runs straight again or swings the other way: look at what it was. */
function finishTurn(st: SurfPhysicsState, sim: SurfWaveSim, sample: SurfSurfaceSample, dt: number): void {
  st.chainTime = Math.max(0, st.chainTime - dt);
  const rate = st.yawRate;
  const same = st.turned === 0 || Math.sign(rate) === Math.sign(st.turned);
  if (Math.abs(rate) > 0.8 && same && !st.air) {
    st.turned += rate * dt;
    if (Math.abs(rate) * st.trim > st.turnPeak) {
      st.turnPeak = Math.abs(rate) * st.trim;
      st.turnRel = sample.relDepth;
      st.turnDist = sample.distToPeel;
    }
    return;
  }
  const angle = Math.abs(st.turned);
  const hard = st.turnPeak;
  const { turnRel: rel, turnDist: dist } = st;
  st.turned = 0;
  st.turnPeak = 0;
  if (angle < 0.8 || hard < 8 || st.rideTime < 0.8 || st.air) return;
  const trick = angle > 2 && dist > 2.5 ? "cutback" : rel > -1.7 ? (angle > 1.35 ? "snap" : "top") : "bottom";
  // Hard, far round and close to the breaking lip: that is what the judges want to see
  // A bottom turn sets up the next one, on its own it is nothing
  if (trick === "bottom") {
    if (st.chainTime > 0) st.chainTime = Math.max(st.chainTime, 3);
    return;
  }
  const base = { top: 35, snap: 60, cutback: 80 }[trick] * (0.5 + angle / 2) * (0.5 + hard / 24) * (dist < 5 ? 1.4 : 1) * (0.7 + sim.surf.stars * 0.1);
  st.trickPoints = Math.round(base * chainUp(st, trick));
  st.rideScore += st.trickPoints;
  if (st.event === "") st.event = "turn";
}

/**
 * Riding the wave, the way it really works: the wave runs under the board, gravity pulls down the face, the rail
 * holds the board on its line through the water, and the water itself is drawn up the wall. So a drop gives speed,
 * a climb costs it, and to stay at one height the nose points a little towards the beach.
 */
function carveWave(st: SurfPhysicsState, sim: SurfWaveSim, sample: SurfSurfaceSample, input: SurfPhysicsInput, steer: number, throttle: number, dt: number): void {
  const { spot } = sim;
  const wave = sample.waveIndex >= 0 ? sim.waves[sample.waveIndex]! : null;
  const rel = wave ? sample.relDepth : -6;
  if (st.rideTime <= dt * 1.5) st.trim = clamp(st.speed, 5, 9);

  // The crest is bent: t runs along it in peel direction, u straight up the face (both seen from above)
  const here = sim.worldToLocal(st.x, st.z);
  const m = wave ? (sim.crestDepth(wave, here.along + 1) - sim.crestDepth(wave, here.along - 1)) / 2 : 0;
  const q = Math.hypot(1, m);
  const dir = spot.peelDir;
  const tx = (spot.alongDirX + spot.shoreDirX * m) * (dir / q);
  const tz = (spot.alongDirZ + spot.shoreDirZ * m) * (dir / q);
  const ux = (spot.alongDirX * m - spot.shoreDirX) / q;
  const uz = (spot.alongDirZ * m - spot.shoreDirZ) / q;
  const crest = sample.waveIndex >= 0 ? sample.waveSpeed / q : 0;
  // Water in the trough stands still, near the lip it is thrown forward, foam rolls with the wave
  // The lip itself takes a slow board along, only speed carries it over the edge
  const carried = 0.36 + 0.26 * smooth01((rel + 1) / 0.9) * (1 - smooth01((st.trim - 6) / 3));
  const flow = crest * Math.max(rel > 0 ? carried * Math.exp(-rel * 0.8) : carried * smooth01((rel + 3.4) / 3), sample.foam * 0.95);

  // 1. Where does the surfer want to go on the wave?
  const aim = input.aim;
  const push = aim ? Math.min(1, Math.hypot(aim.along, aim.up)) : 0;
  const byRail = !aim && Math.abs(steer) > 0.06;
  let want: number;
  if (push > 0.18) want = Math.atan2(aim!.up, aim!.along);
  // Under the lip the line runs closer to the wall, that is where the push is
  // Hands off: the board keeps its height and runs along. Only at the very edge it eases back down
  else if (aim) want = sample.inBarrel ? clamp((TRIM_LINE + 0.7 - rel) * 0.3, -0.6, 0.5) : Math.min(0, (-0.9 - rel) * 0.5);
  else want = clamp((TRIM_LINE + (sample.inBarrel ? 0.7 : 0) - rel) * 0.3, -0.6, 0.5);
  // Too slow for a jump the surfer turns along under the lip instead of slipping off the back,
  // and out on the flat water comes round to the wave again
  const fast = smooth01((st.trim - 6) / 1.5);
  const roof = lerp(smooth01((-0.5 - rel) / 1.1) * 1.4 - 0.12, Math.PI, fast);
  if (want > roof && want < Math.PI - 0.3) want = roof;
  // Stick straight ahead without turning: the board holds its course, only a little help keeps it on the wall
  const holds = !aim && !byRail && throttle > 0.3;
  // Slipped over the edge: turn back in while the wave is still there
  if (rel > 0.15) want = -0.9;
  const foot = clamp((-3.7 - rel) * 0.55, -Math.PI, aim ? 0 : 0.5);
  if (rel < -2.6 && want < foot && want > -2.2) want = foot;

  // 2. Which way must the nose point for that? The wave lifts the board all the time, the nose holds against it
  const lift = (crest - flow) / Math.max(1.5, st.trim);
  const hp = clamp(-Math.cos(want) * lift, -0.94, 0.94);
  const ha = Math.sqrt(1 - hp * hp);
  const ht = Math.cos(want) * ha - Math.sin(want) * hp;
  const hu = Math.sin(want) * ha + Math.cos(want) * hp;
  let off = wrapAngle(Math.atan2(tx * ht + ux * hu, tz * ht + uz * hu) - st.yaw);
  // Straight round: over the beach side, away from the lip
  if (Math.abs(off) > 2.5) {
    const half = st.yaw + off / 2;
    if (Math.sin(half) * ux + Math.cos(half) * uz > 0.2) off -= Math.sign(off) * Math.PI * 2;
  }

  // 3. The rail bites: fast boards draw wider arcs, up at the lip the fins come free
  const lip = smooth01((rel + 1.9) / 1.1);
  const most = lerp(4.6, 3, smooth01((st.trim - 4) / 8)) * (1 + 0.3 * lip) * (1 + 0.55 * st.duck);
  let rate = byRail ? -steer * most * 0.74 : clamp(off * 5.5, -most, most) * (push > 0.18 ? 0.45 + 0.55 * push : holds ? (rel < -3 || rel > -0.7 ? 0.6 : 0.4) : 0.55);
  // Down in the flat water a turn towards the beach would only end the ride: the board comes round slowly there
  if (byRail && rel < -2.8) {
    const nose = Math.sin(st.yaw) * ux + Math.cos(st.yaw) * uz;
    const next = Math.sin(st.yaw + Math.sign(rate) * 0.1) * ux + Math.cos(st.yaw + Math.sign(rate) * 0.1) * uz;
    if (nose < -0.2 && next < nose) rate *= 0.3;
  }
  // Turning up without speed would end behind the wave: the board comes round under the lip
  if (byRail && rel > -0.9 && st.trim < 6.5 && Math.sin(want) < 0.2 && Math.sin(st.yaw) * ux + Math.cos(st.yaw) * uz > 0.35) rate = clamp(off * 4, -most, most);
  st.yawRate = lerp(st.yawRate, rate, Math.min(1, dt * (11 + 6 * st.duck)));
  st.yaw = wrapAngle(st.yaw + st.yawRate * dt);
  st.carveLean = lerp(st.carveLean, clamp((-st.yawRate * Math.max(4, st.trim)) / 26, -0.95, 0.95), Math.min(1, dt * 10));
  const fx = Math.sin(st.yaw);
  const fz = Math.cos(st.yaw);

  // 4. Speed: gravity along the board, drag, and what the legs do
  // A higher wall is a longer drop: more speed, and turns that reach from the foot to the lip again
  const power = 1 + 0.4 * (wave ? Math.max(0, faceWidth(Math.max(wave.peakHeight, sim.lipHeight(wave, here.along))) - 1) : 0);
  const down = SURF_GRAVITY * Math.sqrt(power) * sample.ny * (sample.nx * fx + sample.nz * fz);
  const turning = Math.abs(st.yawRate);
  const low = smooth01((-1.7 - rel) / 1);
  // Pressing through bottom & mid-face carves pumps the board; without carving you gradually fall behind
  const pumpZone = 0.25 + 0.75 * low;
  const legs = st.trim < 12.5 * Math.sqrt(power) ? pumpZone * Math.min(3, turning) * (4.1 + 1.8 * st.duck) * power : 0;
  const scrub = (1 - low) * turning * st.trim * 0.055 * (1 - 0.55 * st.duck);
  const ahead = push > 0.18 ? aim!.along * push : throttle;
  // A surfer who does nothing waits for the lip instead of running out onto the flat shoulder
  const pace = Math.hypot(sample.peelSpeed, crest);
  const late = smooth01((sample.distToPeel - 4) / 4);
  const waits = push <= 0.18 && Math.abs(throttle) < 0.2 ? Math.max(0, st.trim - pace * (1 - 0.1 * late)) * 1.6 * late : 0;
  const brake = throttle < -0.2 ? -throttle * 6.5 : 0;
  // In the tube the surfer gets gentle trim help, still needing speed/line to stay deep
  const tube = sample.inBarrel && push <= 0.18 && Math.abs(throttle) < 0.2 ? (pace * (1 + clamp((-5.5 - sample.distToPeel) * 0.05, -0.2, 0.3)) - st.trim) * 1.8 :
    // Weight back: stall and let the lip run on, deeper and deeper, in the end the foam ball catches up
    sample.inBarrel && ahead < -0.2 ? (pace * (1 + clamp((-10 - st.barrelTime * 1.1 - sample.distToPeel) * 0.07, -0.3, 0.35)) - st.trim) * 3 :
    // Full speed ahead gets out of it again
    ahead > 0.6 && rel < 0 && sample.distToPeel < -1.8 && sample.foam < 0.6 ? Math.max(0, pace * (1.15 + clamp((-4 - sample.distToPeel) * 0.03, 0, 0.25)) - st.trim) * 3 : 0;
  // Without the push of a wave the board sinks in
  const sinks = sample.onFace ? 0 : 1.2 + 0.12 * st.trim;
  const floor = sample.onFace && sample.foam < 0.5 ? (brake > 0 ? 1.6 : 2.2) : 1.0;
  // White water shoves everything forward: a chance to get back to the open wall
  const shove = sample.foam > 0.4 && sample.distToPeel < 0 && ahead > -0.2 ? 5 * sample.foam : 0;
  st.trim += (down + legs + tube + shove - scrub - SURF_DRAG * (ahead > 0.6 ? 0.8 : 1) / power * st.trim * st.trim - waits - brake - sinks) * dt;
  st.trim = clamp(st.trim, floor, 15 * Math.sqrt(power));

  // 5. The tail slides a little in hard turns and grips again
  const grip = lerp(8, 4, smooth01((turning - 2) / 2) * smooth01((st.trim - 6) / 5));
  st.slide = clamp((st.slide - st.yawRate * st.trim * 0.32 * dt) * Math.exp(-grip * dt), -4, 4);
  st.vx = fx * st.trim + fz * st.slide + spot.shoreDirX * flow;
  st.vz = fz * st.trim - fx * st.slide + spot.shoreDirZ * flow;
  st.speed = Math.hypot(st.vx, st.vz);

  // 6. Fast up the face and over the edge
  const climb = st.vx * ux + st.vz * uz + crest;
  // Turning at the lip is a top turn; straight on with speed goes over it
  const wants = aim ? push > 0.18 && aim.up > 0.2 : input.takeoff === undefined || (throttle > 0.6 && st.trim > 7 && Math.abs(steer) < 0.6);
  if (
    wants && sample.onFace && !sample.inBarrel && climb > AIR_CLIMB && st.rideTime > 0.9 && st.airCooldown <= 0 &&
    rel > -1.2 && rel < 0.9 && sample.distToPeel > -1.5 && sample.y > SURF_WATER_Y + 1.1
  ) {
    st.y = sample.y;
    leap(st, sample, spot, clamp(1.7 + climb * 0.52, 3.2, 6.6) + (input.pop ? 0.8 + input.pop : 0));
    st.event = "air";
    return;
  }

  // 7. Ollie: from anywhere, out of bent knees and near the lip a lot higher
  if (input.pop && st.rideTime > 0.35 && st.airCooldown <= 0 && !sample.inBarrel) {
    st.y = sample.y;
    leap(st, sample, spot, 2.5 + 1.9 * input.pop + 1.3 * lip + clamp(climb, 0, 6) * 0.22);
    st.event = "ollie";
    return;
  }

  // 8. Up on the lip with bent knees and the nose along the wave: the board slides on the edge
  const nose = Math.abs(wrapAngle(Math.atan2(tx, tz) - st.yaw));
  if (st.duck > 0.5 && wave && rel > -1.15 && rel < 0.8 && nose < 0.75 && st.trim > 4.5) startGrind(st, sim, sample);
}

/** Off the water with this much lift. */
function leap(st: SurfPhysicsState, sample: SurfSurfaceSample, spot: SurfBreakSpot, vy: number): void {
  const dir = spot.peelDir;
  st.air = true;
  st.grind = false;
  st.vy = vy;
  st.airYaw = 0;
  st.flip = 0;
  st.grab = "";
  st.grabTime = 0;
  st.turned = 0;
  st.turnPeak = 0;
  // On flat water the board just goes on
  if (!sample.onFace) return;
  // The wave travels on below, the board keeps its way along it and comes down on the face again
  const along = Math.max(Math.abs(sample.peelSpeed) * 0.9, Math.min(9, st.vx * spot.alongDirX * dir + st.vz * spot.alongDirZ * dir)) * dir;
  const land = Math.min(-1.7, sample.relDepth * 0.9);
  const shore = sample.waveSpeed + ((sample.relDepth - land) * faceWidth(sample.y) * AIR_GRAVITY) / (2 * st.vy + 1);
  st.vx = spot.alongDirX * along + spot.shoreDirX * shore;
  st.vz = spot.alongDirZ * along + spot.shoreDirZ * shore;
}

/** Can the lip carry a board here? Green and just about to throw: not the white water, not the flat shoulder. */
function lipHolds(sim: SurfWaveSim, sample: SurfSurfaceSample): boolean {
  if (sample.waveIndex < 0 || sample.foam > 0.6 || sample.distToPeel < -4.5 || sample.distToPeel > 34) return false;
  const here = sim.waves[sample.waveIndex]!;
  return here.progress > 0 && here.progress < 1 && here.peakHeight * here.envelope > 1.2;
}

function startGrind(st: SurfPhysicsState, sim: SurfWaveSim, sample: SurfSurfaceSample): boolean {
  if (st.grindCooldown > 0 || st.weak || !lipHolds(sim, sample)) return false;
  st.air = false;
  st.grind = true;
  st.grindTime = 0;
  st.vy = 0;
  st.flip = 0;
  st.turned = 0;
  st.turnPeak = 0;
  st.carveLean = 0;
  st.trim = Math.max(st.trim, Math.abs(sample.peelSpeed));
  st.event = "grind";
  return true;
}

/** Along the edge of the wave: the board sits on the lip and runs with it until an ollie, a drop or the end of the lip. */
function stepGrind(st: SurfPhysicsState, sim: SurfWaveSim, sample: SurfSurfaceSample, input: SurfPhysicsInput, steer: number, throttle: number, dt: number): void {
  const { spot } = sim;
  const wave = sample.waveIndex >= 0 ? sim.waves[sample.waveIndex]! : null;
  st.offWaveTimer = 0;
  st.inBarrel = false;
  const over = !wave || !lipHolds(sim, sample) || st.grindTime > 7;
  if (over || (input.pop ?? 0) > 0 || (throttle < -0.7 && st.grindTime > 0.3)) {
    st.grind = false;
    st.grindCooldown = 0.9;
    st.chainTime = Math.max(st.chainTime, 0.01);
    if (st.grindTime > 0.25) {
      st.trickPoints = Math.round((40 + st.grindTime * 95) * chainUp(st, "grind") * (0.7 + sim.surf.stars * 0.1));
      st.rideScore += st.trickPoints;
      st.event = "grind_end";
    }
    // Nose back along the wave, then down onto the face
    st.yaw = wrapAngle(Math.atan2(spot.alongDirX * spot.peelDir * 0.85 + spot.shoreDirX * 0.53, spot.alongDirZ * spot.peelDir * 0.85 + spot.shoreDirZ * 0.53));
    // Leaning to a side jumps off that way
    st.yaw = wrapAngle(st.yaw - steer * 0.6);
    leap(st, sample, spot, input.pop ? 3.4 + 1.9 * input.pop : 1.1);
    st.vx -= Math.sin(st.yaw + Math.PI / 2) * steer * 2.2;
    st.vz -= Math.cos(st.yaw + Math.PI / 2) * steer * 2.2;
    return;
  }
  st.grindTime += dt;
  const dir = spot.peelDir;
  const here = sim.worldToLocal(st.x, st.z);
  // The stick shifts the weight: a little faster or slower than the breaking point
  const pace = Math.abs(sample.peelSpeed);
  const room = clamp((sample.distToPeel - 5) * 0.09, -0.3, 0.25);
  st.trim = lerp(st.trim, clamp(pace * (1 - room + 0.35 * throttle), 3, 16), Math.min(1, dt * 1.6));
  const along = here.along + st.trim * dir * dt;
  const to = sim.localToWorld(along, sim.crestDepth(wave, along) - 0.1);
  const most = 22;
  const vx = (to.x - st.x) / dt;
  const vz = (to.z - st.z) / dt;
  // Jumping onto it from beside the edge slides over softly
  const k = Math.min(1, most / Math.max(0.01, Math.hypot(vx, vz)));
  st.vx = vx * k;
  st.vz = vz * k;
  st.speed = Math.hypot(st.vx, st.vz);
  const top = SURF_WATER_Y + sim.lipHeight(wave, along);
  st.y = lerp(st.y, top, Math.min(1, dt * 16));
  // The board itself turns under the feet (right stick), the way goes on along the lip
  const line = Math.atan2(st.vx - spot.shoreDirX * sample.waveSpeed, st.vz - spot.shoreDirZ * sample.waveSpeed);
  const off = wrapAngle(line - steer * 0.25 - st.yaw);
  st.yawRate = clamp(off * 9, -9, 9);
  st.yaw = wrapAngle(st.yaw + st.yawRate * dt);
  st.carveLean = lerp(st.carveLean, 0.12 * Math.sin(st.grindTime * 5), Math.min(1, dt * 8));
  st.rideScore += (30 + 25 * (input.across ?? 0)) * dt;
}

/** Flight off the lip: the stick turns the board, it must point along the wave again before it touches the water. */
function stepAir(st: SurfPhysicsState, sim: SurfWaveSim, sample: SurfSurfaceSample, input: SurfPhysicsInput, steer: number, dt: number): void {
  const { spot } = sim;
  const line = Math.atan2(
    spot.alongDirX * spot.peelDir * 0.85 + spot.shoreDirX * 0.53,
    spot.alongDirZ * spot.peelDir * 0.85 + spot.shoreDirZ * 0.53,
  );
  const off = wrapAngle(line - st.yaw);
  const turn = Math.abs(steer) > 0.15 ? -steer * 7.4 * dt : off * Math.min(1, dt * 3.4);
  st.yaw = wrapAngle(st.yaw + turn);
  st.airYaw += turn;
  const roll = input.roll ?? 0;
  if (Math.abs(roll) > 0.15) st.flip += roll * 7.6 * dt;
  else {
    // The stick is free: the body stretches out, a roll that is nearly round finishes by itself
    const rest = Math.round(st.flip / (Math.PI * 2)) * Math.PI * 2 - st.flip;
    if (Math.abs(rest) < 1.7) st.flip += clamp(rest, -4.5 * dt, 4.5 * dt);
  }
  if (input.grab) {
    if (st.grab !== input.grab) st.grab = input.grab;
    st.grabTime += dt;
  }
  st.carveLean = lerp(st.carveLean, steer * 0.5, Math.min(1, dt * 8));
  st.vy -= AIR_GRAVITY * dt;
  st.y += st.vy * dt;
  st.inBarrel = false;
  st.offWaveTimer = 0;
  // Coming down on the edge with bent knees: grind it
  if (st.vy < 0.5 && (input.crouch ?? 0) > 0.5 && !input.grab && Math.abs(Math.sin(st.flip / 2)) < 0.35 && sample.relDepth > -1.7 && sample.relDepth < 1.6 && sample.waveIndex >= 0) {
    const w = sim.waves[sample.waveIndex]!;
    if (st.y < SURF_WATER_Y + sim.lipHeight(w, sim.worldToLocal(st.x, st.z).along) + 0.35) {
      const before = st.airPoints;
      scoreAir(st);
      const plain = st.airPoints;
      if (startGrind(st, sim, sample)) {
        if (st.airTurn || st.airFlips || st.grabTime > 0.25) st.rideScore += plain;
        return;
      }
      st.airPoints = before;
    }
  }
  if (st.vy > 0 || st.y > sample.y) return;
  st.air = false;
  st.airCooldown = 0.5;
  st.y = sample.y;
  if (Math.abs(wrapAngle(line - st.yaw)) > 1.25 * sportLevel.ease || Math.abs(Math.sin(st.flip / 2)) > 0.5 * sportLevel.ease) {
    st.mode = "wipeout";
    st.wipeoutTimer = 1.3;
    st.score += Math.round(st.rideScore * 0.5);
    st.rideScore = 0;
    st.event = "wipeout";
    return;
  }
  st.vy = 0;
  scoreAir(st);
  st.flip = 0;
  st.trim = Math.max(st.trim, 7);
  // A little hop over flat water is no manoeuvre
  if (st.weak || (!sample.onFace && st.airTurn === 0 && st.airFlips === 0)) return;
  st.airPoints = Math.round(st.airPoints * chainUp(st, "air"));
  st.rideScore += st.airPoints;
  st.event = "air_land";
}

function scoreAir(st: SurfPhysicsState): void {
  st.airTurn = Math.floor((Math.abs(st.airYaw) + 1.3) / (Math.PI * 2)) * 360;
  st.airFlips = Math.round(Math.abs(st.flip) / (Math.PI * 2));
  st.airPoints = 90 + (st.airTurn / 360) * 140 + st.airFlips * 220 + Math.min(1.6, st.grabTime) * 90;
}

interface SurferRig {
  root: THREE.Group;
  boardPivot: THREE.Group;
  avatar: THREE.Group;
  animator: RiderAnimator;
}

/** Build a detailed 3D shortboard/funboard + polished resident avatar (NEVER a placeholder human). */
export function buildSurferRig(riderConfig?: AvatarConfig): SurferRig {
  const root = new THREE.Group();
  const boardPivot = new THREE.Group();
  root.add(boardPivot);

  // Sculpted 3D surfboard shape (aligned along +Z forward, ~2.08m long, ~0.54m wide)
  const boardShape = new THREE.Shape();
  boardShape.moveTo(0, 1.06); // pointed nose
  boardShape.bezierCurveTo(0.24, 0.84, 0.30, 0.35, 0.27, -0.22);
  boardShape.bezierCurveTo(0.24, -0.66, 0.16, -0.94, 0.08, -1.02);
  boardShape.lineTo(-0.08, -1.02); // squash tail
  boardShape.bezierCurveTo(-0.16, -0.94, -0.24, -0.66, -0.27, -0.22);
  boardShape.bezierCurveTo(-0.30, 0.35, -0.24, 0.84, 0, 1.06);

  const deckGeo = new THREE.ExtrudeGeometry(boardShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 14,
  });
  deckGeo.rotateX(Math.PI * 0.5);
  // The picture of a design lies along the whole board, nose on top
  const deckAt = deckGeo.getAttribute("position");
  const deckUv = deckGeo.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < deckAt.count; i += 1) deckUv.setXY(i, deckAt.getX(i) / 0.62 + 0.5, deckAt.getZ(i) / 2.14 + 0.49);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xf6f0de, roughness: 0.26, metalness: 0.06 });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, 0.075, 0);
  deck.castShadow = true;
  deck.userData.sheet = true;
  boardPivot.add(deck);

  // Center wood stringer + sunset-teal & coral racing stripes
  const stringerMat = new THREE.MeshStandardMaterial({ color: 0x7c4b24, roughness: 0.55, metalness: 0.04 });
  const tealMat = new THREE.MeshStandardMaterial({ color: 0x1e8f9e, roughness: 0.3, metalness: 0.08 });
  const coralMat = new THREE.MeshStandardMaterial({ color: 0xe85d3c, roughness: 0.32, metalness: 0.08 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0x182624, roughness: 0.4, metalness: 0.14 });
  const waxMat = new THREE.MeshStandardMaterial({ color: 0xeae5d3, roughness: 0.9, metalness: 0.0 });

  const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 1.88), stringerMat);
  stringer.position.set(0, 0.095, 0.02);
  stringer.userData.plain = true;
  boardPivot.add(stringer);

  for (const side of [-1, 1] as const) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.007, 1.32), side === 1 ? tealMat : coralMat);
    stripe.position.set(side * 0.14, 0.094, 0.04);
    stripe.userData.plain = true;
    boardPivot.add(stripe);
  }

  // Tail traction pad + wax deck accent
  // 0.303.44: Griffpolster in Pflaume statt fast Schwarz (Stil: kein Schwarz)
  const padMat = new THREE.MeshStandardMaterial({ color: 0x5b4c58, roughness: 0.85, metalness: 0.0 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.01, 0.36), padMat);
  pad.position.set(0, 0.096, -0.68);
  const wax = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.006, 0.62), waxMat);
  wax.position.set(0, 0.095, 0.08);
  wax.userData.plain = true;
  boardPivot.add(pad, wax);

  // 3 Thruster fins underneath tail
  const centerFin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.13, 0.16), finMat);
  centerFin.position.set(0, -0.05, -0.82);
  boardPivot.add(centerFin);
  for (const side of [-1, 1] as const) {
    const sideFin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.11, 0.14), finMat);
    sideFin.position.set(side * 0.13, -0.04, -0.68);
    sideFin.rotation.z = side * 0.18;
    boardPivot.add(sideFin);
  }

  // Elaborated resident character model (beachwear + sunglasses, NEVER placeholder boxes!)
  const baseCfg = riderConfig ?? defaultAvatarForSeed("surf-rider-210");
  const surfCfg: AvatarConfig = {
    ...baseCfg,
    shirtStyle: baseCfg.shirtStyle === "suit" || baseCfg.shirtStyle === "jacket" ? "tee" : baseCfg.shirtStyle,
    bottomStyle: "shorts",
    accessory: baseCfg.accessory === "none" ? "sunglasses" : baseCfg.accessory,
  };
  const avatar = buildAvatarRig(surfCfg, { articulated: true });
  avatar.scale.setScalar(0.92);
  boardPivot.add(avatar);

  return {
    root,
    boardPivot,
    avatar,
    animator: new RiderAnimator(avatar, { front: 1, footY: 0.015, stance: 0.33, scale: 0.92 }),
  };
}

const BOARD_SPRAY_COUNT = 480;

/**
 * Interactive 3D Surfing Mode controller (Paddling, Wave Catch, Carving, 3P/1P Camera, Mobile HUD, Audio).
 */
export class SurfRide {
  private host: SurfRideHost | null = null;
  private rig: SurferRig | null = null;
  private phys: SurfPhysicsState | null = null;
  private view: SurfView = "seite";
  private readonly cams = new Map<SurfView, RideCam>();
  private readonly eyes = new EyeCam();
  private readonly pivot = new THREE.Vector3();
  private diveHeld = false;
  private airHeld = true;
  private spotCheck = 0;
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private camReady = false;
  private tube = 0;
  private onWave = 0;
  private inside = false;

  // Board carve spray particles
  private sprayGeo: THREE.BufferGeometry | null = null;
  private sprayPos = new Float32Array(BOARD_SPRAY_COUNT * 3);
  private sprayVel = new Float32Array(BOARD_SPRAY_COUNT * 3);
  private sprayLife = new Float32Array(BOARD_SPRAY_COUNT);
  private sprayPoints: THREE.Points | null = null;
  private sprayCursor = 0;
  private trail: BoardTrail | null = null;
  private readonly guide = makeSurfGuide();
  private marks: SurfGuideMarks | null = null;
  private guideEl: HTMLElement | null = null;
  private guideTitleEl: HTMLElement | null = null;
  private guideNoteEl: HTMLElement | null = null;
  private guideSecEl: HTMLElement | null = null;
  private stickMarkEl: HTMLElement | null = null;
  private labelEls: HTMLElement[] = [];
  private labelTurn = "";

  // Input state
  private readonly keys = new Set<string>();
  private stickX = 0;
  private stickY = 0;
  private stickPointerId: number | null = null;
  private actionHeld = false;
  private actionPressed = false;
  private takeoffPressed = false;
  /** Right stick: knees, ollie, grabs. The same as on skateboard and snowboard. */
  private board: PadStick | null = null;
  /** Right stick: only the board. */
  private readonly boardMove = new BoardStick();
  private readonly turn = new BoardTurn();
  private readonly moves = new GrindMoves();
  private grabBtn = false;
  /** Seconds the stick has been held down for the current dive: coming up again is no take-off. */
  private stickDive = 0;
  private popNow = 0;
  /** Seconds the space bar bends the knees, -1 = not pressed. */
  private kneesAt = -1;
  private grabKey: SurfGrab = "";
  private boardEl: HTMLElement | null = null;
  private baseFov = 50;
  private calloutTimer = 0;
  private pierPassCooldown = 0;

  // HUD elements
  private hud: HTMLDivElement | null = null;
  private modeChipEl: HTMLElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private speedEl: HTMLElement | null = null;
  private calloutEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;
  private takeoffBtnEl: HTMLButtonElement | null = null;
  private takeoffAt = -1;
  private grabBtnEl: HTMLButtonElement | null = null;
  /** What the right stick is labelled for right now. */
  private boardFor = "";
  private underEl: HTMLElement | null = null;
  private spotEl: HTMLElement | null = null;
  private actionBtnEl: HTMLButtonElement | null = null;
  private stickBaseEl: HTMLElement | null = null;
  private stickKnobEl: HTMLElement | null = null;

  get active(): boolean {
    return this.host !== null && this.phys !== null;
  }

  /** For the other players: where the board lies and how it leans. */
  private readonly replayList: THREE.Object3D[] = [];
  get replayModels(): THREE.Object3D[] {
    const out = this.replayList;
    out.length = 0;
    if (this.rig) out.push(this.rig.root);
    if (this.rope) out.push(this.rope.line);
    return out;
  }
  outsideView(v: OutsideVisibility): void { v.set(this.rig?.avatar, true); }

  get pose(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; trick: string; grinding: boolean; airborne: boolean; lookSeed: number; gear: "surf"; tow?: { x: number; z: number; yaw: number; host: string } } | null {
    const p = this.phys;
    const rig = this.rig;
    if (!p || !rig) return null;
    const tilt = rig.boardPivot.rotation;
    return { x: p.x, y: p.y + 0.04, z: p.z, yaw: p.yaw, pitch: tilt.x, roll: tilt.z, speed: p.speed, trick: p.mode === "wipeout" ? "STURZ" : p.mode === "paddling" ? "PADDELT" : "", grinding: false, airborne: p.air, lookSeed: 1, gear: "surf", ...(this.towed ? { tow: { x: p.x, z: p.z, yaw: p.yaw, host: this.towed } } : {}) };
  }

  get state(): SurfPublicState {
    const p = this.phys;
    return {
      active: this.active,
      mode: p?.mode ?? "paddling",
      camMode: this.view === "ich" ? "1p" : "3p",
      x: p?.x ?? 0,
      y: p?.y ?? SURF_WATER_Y,
      z: p?.z ?? 0,
      yaw: p?.yaw ?? 0,
      speed: p?.speed ?? 0,
      score: Math.round((p?.score ?? 0) + (p?.rideScore ?? 0)),
      waveCount: p?.waveCount ?? 0,
      inPocket: p?.inPocket ?? false,
      inBarrel: p?.inBarrel ?? false,
      onFace: p?.onFace ?? false,
    };
  }

  start(host: SurfRideHost, initialCam?: "3p" | "1p"): void {
    if (this.active) this.stop(false);
    this.host = host;
    this.baseFov = host.camera.fov;
    const kept = localStorage.getItem(VIEW_KEY) as SurfView | null;
    this.view = initialCam === "1p" ? "ich" : kept && SURF_VIEWS.includes(kept) ? kept : "hinten";
    this.diveHeld = false;
    this.spotCheck = 0;
    this.camReady = false;
    this.keys.clear();
    this.stickX = 0;
    this.stickY = 0;
    this.actionHeld = false;
    this.actionPressed = false;

    this.phys = createSurfPhysicsState(host.sim.spot);
    this.phys.x += this.aside(host).x;
    this.phys.z += this.aside(host).z;
    if (host.startAt) {
      this.phys.x = host.startAt.x;
      this.phys.z = host.startAt.z;
      this.phys.yaw = Math.atan2(host.sim.spot.lineupX - host.startAt.x, host.sim.spot.lineupZ - host.startAt.z);
    }
    if (host.caveman) {
      const cm = host.caveman;
      const len = Math.hypot(cm.dirX, cm.dirZ) || 1;
      const dx = cm.dirX / len;
      const dz = cm.dirZ / len;
      this.phys.x = cm.x;
      this.phys.y = cm.y;
      this.phys.z = cm.z;
      this.phys.mode = "surfing";
      this.phys.air = true;
      this.phys.standBlend = 1;
      this.phys.vy = 2.8;
      this.phys.vx = dx * 7.8;
      this.phys.vz = dz * 7.8;
      this.phys.speed = 7.8;
      this.phys.trim = 7.8;
      this.phys.yaw = Math.atan2(dx, dz);
      this.phys.airYaw = 0;
      this.phys.score += 200;
      this.phys.waveCount += 1;
    }
    this.rig = buildSurferRig(host.riderConfig);
    host.scene.add(this.rig.root);

    // Spray particle system for carves & pop-ups
    this.sprayPos.fill(-999);
    this.sprayVel.fill(0);
    this.sprayLife.fill(0);
    this.sprayGeo = new THREE.BufferGeometry();
    this.sprayGeo.setAttribute("position", new THREE.BufferAttribute(this.sprayPos, 3));
    const sprayMat = new THREE.PointsMaterial({
      color: 0xf4fbff,
      size: 0.17,
      map: softDotTexture(),
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    this.sprayPoints = new THREE.Points(this.sprayGeo, sprayMat);
    this.sprayPoints.frustumCulled = false;
    this.sprayPoints.renderOrder = 6;
    host.scene.add(this.sprayPoints);

    this.trail = new BoardTrail();
    this.marks = new SurfGuideMarks();
    host.scene.add(this.trail.mesh, this.marks.group);

    document.body.classList.add("surf-mode");
    this.mountHud();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    unlockAudio();
    setAudioMode("normal");
    this.camFor()?.attach();
    if (host.caveman) {
      this.showCallout("CAVEMAN VOM PIER! +200");
      playSfx("whoosh");
    } else {
      this.showCallout(this.spotTitle());
    }
    this.step(0.016);
  }

  stop(notifyExit = true): void {
    if (!this.host) return;
    const host = this.host;
    const exitX = this.phys?.x ?? host.sim.spot.originX;
    const exitZ = this.phys?.z ?? host.sim.spot.originZ;

    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.camFor()?.detach();
    this.unmountHud();
    document.body.classList.remove("surf-mode");
    updateSurfAudio(null);
    host.camera.fov = this.baseFov;
    host.camera.updateProjectionMatrix();

    if (this.rig) {
      host.scene.remove(this.rig.root);
      disposeObject3D(this.rig.root);
      this.rig = null;
    }
    if (this.trail) {
      host.scene.remove(this.trail.mesh);
      this.trail.dispose();
      this.trail = null;
    }
    this.marks?.dispose();
    this.marks = null;
    this.towed = "";
    this.towCard.hide();
    if (this.rope) {
      host.scene.remove(this.rope.line);
      this.rope.dispose();
      this.rope = null;
    }
    if (this.sprayPoints) {
      host.scene.remove(this.sprayPoints);
      disposeObject3D(this.sprayPoints);
      this.sprayPoints = null;
      this.sprayGeo = null;
    }

    this.host = null;
    this.phys = null;
    if (notifyExit) host.onExit(exitX, exitZ);
  }

  /** Next view, or a certain one. */
  toggleCamera(mode?: SurfView | "3p" | "1p"): void {
    this.camFor()?.detach();
    this.view = mode === "1p" ? "ich" : mode === "3p" ? "hinten" : mode ?? SURF_VIEWS[(SURF_VIEWS.indexOf(this.view) + 1) % SURF_VIEWS.length]!;
    try {
      localStorage.setItem(VIEW_KEY, this.view);
    } catch {
      // storage full or blocked
    }
    this.camReady = false;
    this.camFor()?.attach();
    setRideButton(this.camBtnEl, "Kamera: " + VIEW_NAMES[this.view]);
    if (this.rig) this.rig.avatar.visible = this.view !== "ich";
  }

  /** Paddle at the next reef of the island. */
  nextSpot(): void {
    const host = this.host;
    const sims = host?.sims;
    if (!host || !this.phys || !sims || sims.length < 2) return;
    const order = sims.filter((sim) => !sim.calm || sim === host.sim).sort((a, b) => b.surf.stars - a.surf.stars || b.surf.height - a.surf.height);
    host.sim = order[(order.indexOf(host.sim) + 1) % order.length]!;
    const kept = this.phys;
    this.phys = { ...createSurfPhysicsState(host.sim.spot), score: kept.score + Math.round(kept.rideScore), waveCount: kept.waveCount };
    this.warpToLineup();
    this.showCallout(this.spotTitle());
  }

  /** Friends sit next to each other, not on top. */
  private aside(host: SurfRideHost): { x: number; z: number } {
    const step = (host.seat ?? 0) * 5 * host.sim.spot.peelDir;
    return { x: host.sim.spot.alongDirX * step, z: host.sim.spot.alongDirZ * step };
  }

  /** Jump straight to the lineup buoys if the player surfed far down the beach. */
  warpToLineup(): void {
    if (!this.host || !this.phys) return;
    const spot = this.host.sim.spot;
    this.phys.mode = "paddling";
    this.phys.x = spot.lineupX + this.aside(this.host).x;
    this.phys.z = spot.lineupZ + this.aside(this.host).z;
    this.phys.vx = 0;
    this.phys.vz = 0;
    this.phys.speed = 0;
    this.phys.air = false;
    this.phys.dive = 0;
    // Face shoreward/along peel ready to catch the next set wave!
    this.phys.yaw = Math.atan2(
      spot.shoreDirX * 0.75 + spot.alongDirX * spot.peelDir * 0.66,
      spot.shoreDirZ * 0.75 + spot.alongDirZ * spot.peelDir * 0.66,
    );
    this.camReady = false;
    this.showCallout("IM LINEUP — WARTE AUF DIE NÄCHSTE WELLE");
  }

  private grabRope(): void {
    const p = this.phys;
    const lead = !this.towed && p?.mode === "paddling" ? this.host?.tow?.near(p.x, p.z) : null;
    if (!lead) return;
    this.towed = lead.id;
    this.waveHere = this.towLean = 0;
    this.towYaw = p!.yaw;
    this.towBoard.reset();
    this.showCallout("FESTHALTEN! " + lead.name.toUpperCase() + " ZIEHT DICH");
    playSfx("whoosh");
  }

  /** Player whose jetski pulls, "" = free. */
  private towed = "";
  private dropRope = false;
  private towWait = 0;
  private towYaw = 0;
  private towLean = 0;
  /** Seconds since a wave that carries was last under the board on the rope. */
  private waveHere = 0;
  private readonly towBoard = new TowedBoard();
  private rope: TowLine | null = null;
  private readonly towCard = new JetTowCard();
  private readonly hookAt = new THREE.Vector3();
  private readonly handAt = new THREE.Vector3();
  private readonly gripAt = new THREE.Vector3();

  /** Behind the jetski of a friend: fast enough for the giants. Letting go is up to the surfer, then the wave takes over. */
  private pullAlong(dt: number, steer: number, letGo: boolean, sample: SurfSurfaceSample, ducked: boolean): void {
    const p = this.phys!;
    const tow = this.host!.tow;
    if (!tow) return;
    if (!this.towed) {
      if ((this.towWait -= dt) > 0) return;
      this.towWait = 0.3;
      const near = p.mode === "paddling" ? tow.near(p.x, p.z) : null;
      this.towCard.show(near ? "offer" : "", near?.name ?? "", false, () => this.grabRope());
      return;
    }
    const lead = tow.at(this.towed);
    const caught = p.mode === "surfing" && !p.weak;
    const far = lead ? Math.hypot(lead.x - p.x, lead.z - p.z) : 0;
    if (!lead || letGo || far > 45 || p.mode === "wipeout") {
      this.towed = "";
      this.towWait = 1.5;
      this.towCard.hide();
      if (this.rope) this.rope.line.visible = false;
      if (letGo) this.showCallout(caught || this.waveHere > 0 ? "LEINE LOS: DIE WELLE GEHÖRT DIR!" : "LEINE LOS!");
      return;
    }
    if (caught && this.waveHere <= 0) this.showCallout("DIE WELLE IST DA: LOSLASSEN!");
    this.waveHere = caught ? 0.8 : this.waveHere - dt;
    this.towCard.show("on", lead.name, this.waveHere > 0, () => { this.dropRope = true; });
    const fx = Math.sin(lead.yaw);
    const fz = Math.cos(lead.yaw);
    const k = 1 - Math.exp(-dt * 3.2);
    let dx = (lead.x - fx * 11 - fz * steer * 6 - p.x) * k;
    let dz = (lead.z - fz * 11 + fx * steer * 6 - p.z) * k;
    // Somebody lying far off is drawn in, not thrown
    const most = ((Math.abs(lead.speed) + 9) * dt) / (Math.hypot(dx, dz) || 1);
    if (most < 1) {
      dx *= most;
      dz *= most;
    }
    p.x += dx;
    p.z += dz;
    const sim = this.host!.sim;
    const shore = sim.spot;
    const against = -(fx * shore.shoreDirX + fz * shore.shoreDirZ);
    const water = sim.heightAt(p.x, p.z);
    const sea = this.towBoard.step(dt, water, sample.foam, sample.relDepth, water - SURF_WATER_Y, against, ducked, sportLevel.ease);
    p.y = this.towBoard.y;
    if (sample.foam > 0.45 && !this.towBoard.air && sample.relDepth < 1.1) {
      // The white water holds the board back while the rope goes on
      const shove = 9 * sample.foam * dt * (ducked ? 0.5 : 1);
      p.x += shore.shoreDirX * shove;
      p.z += shore.shoreDirZ * shove;
    }
    if (sea === "jump" && this.towBoard.vy > 3) this.showCallout("ABGEHOBEN!");
    else if (sea === "land" || sea === "hit") {
      this.burstSpray(p.x, p.y + 0.3, p.z, sea === "hit" ? 26 : 14, sea === "hit" ? 4.2 : 3);
      playSfx(sea === "hit" ? "splash" : "whoosh");
      if (sea === "hit" && !ducked) this.showCallout("WEISSWASSER: IN DIE KNIE!");
    } else if (sea === "thrown") {
      // Too much white water: off the board, the jetski goes on alone
      this.towed = "";
      this.towWait = 2.5;
      this.towCard.hide();
      if (this.rope) this.rope.line.visible = false;
      p.mode = "wipeout";
      p.weak = false;
      p.wipeoutTimer = 1.15;
      p.rideScore = 0;
      p.event = "wipeout";
      return;
    }
    // The rope steers the board, not the slope of the water
    this.towYaw += wrapAngle(lead.yaw - steer * 0.4 - this.towYaw) * Math.min(1, dt * 4);
    this.towLean += (steer * 0.45 - this.towLean) * Math.min(1, dt * 6);
    p.yaw = this.towYaw;
    p.yawRate = 0;
    p.carveLean = this.towLean;
    p.speed = p.trim = Math.max(3, Math.abs(lead.speed));
    p.vx = fx * p.speed;
    p.vz = fz * p.speed;
    if (!this.rope) this.host!.scene.add((this.rope = new TowLine()).line);
    this.rope.line.visible = true;
    this.rope.set(jetHook(lead, this.hookAt), ropeHand(p, this.hookAt, this.handAt), Math.max(0, Math.min(0.6, (12 - far) * 0.15)), () => -99);
  }

  /** What the stick means on the wave: up and down the face, left and right as seen in the picture. */
  private onTheWave(steer: number, throttle: number): { along: number; up: number } {
    const { spot } = this.host!.sim;
    const look = this.host!.camera.getWorldDirection(this.lookDir);
    const flat = Math.max(0.001, Math.hypot(look.x, look.z));
    // Right in the picture, seen from the line of the wave and from the sea
    const [rx, rz] = [-look.z / flat, look.x / flat];
    const along = (rx * spot.alongDirX + rz * spot.alongDirZ) * spot.peelDir;
    const up = -(rx * spot.shoreDirX + rz * spot.shoreDirZ);
    if (this.view === "ich") return { along: steer * along, up: clamp(throttle + steer * up, -1, 1) };
    // Hardly changes its mind while the camera looks straight along the wave
    if (Math.abs(along) > 0.15) this.rightIs = Math.sign(along);
    return { along: steer * this.rightIs, up: throttle };
  }
  private rightIs = 1;

  step(dt: number): void {
    if (!this.host || !this.phys || !this.rig) return;
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    const host = this.host;
    const p = this.phys;

    // Combine keyboard + touch joystick
    let steer = this.stickX;
    let throttle = -this.stickY; // stick up = negative dy = forward
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) steer -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) steer += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) throttle += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) throttle -= 1;
    steer = clamp(steer, -1, 1);
    throttle = clamp(throttle, -1, 1);
    // On the wave the stick belongs to the board in every view: up = where the surfer looks, left and right = the rails.
    // Fine near the middle, the full turn at the edge
    if (p.mode === "surfing") steer = Math.abs(steer) < 0.12 ? 0 : Math.sign(steer) * ((Math.abs(steer) - 0.12) / 0.88) ** 1.25;
    if (this.steersByPicture && p.mode !== "surfing") {
      // The board goes where the stick points in the picture
      const push = Math.min(1, Math.hypot(steer, throttle));
      const look = host.camera.getWorldDirection(this.lookDir);
      const flat = Math.max(0.001, Math.hypot(look.x, look.z));
      const fx = look.x / flat;
      const fz = look.z / flat;
      let wx = fx * throttle - fz * steer;
      let wz = fz * throttle + fx * steer;
      if (push <= 0.18) {
        steer = 0;
        throttle = 0;
      } else {
        const off = wrapAngle(Math.atan2(wx, wz) - p.yaw);
        steer = clamp(-off * 2.4, -1, 1);
        throttle = push * Math.max(0.25, Math.cos(off));
      }
    }
    // The turn up the wave goes on in the hand: only a new push of the stick spins the board in the air
    if (!p.air) this.airHeld = true;
    else if (Math.abs(steer) < 0.2 && Math.abs(throttle) < 0.3) this.airHeld = false;
    let roll = 0;
    if (p.air) {
      if (this.airHeld) steer = 0;
      // Only a clear push up or down rolls, a spin never tips over by accident
      else if (Math.abs(throttle) > 0.45 && Math.abs(throttle) > Math.abs(steer) * 1.2) {
        roll = -throttle;
        steer = 0;
      }
    }
    if (this.kneesAt >= 0) this.kneesAt += cdt;
    const surfing = p.mode === "surfing";
    const crouch = surfing && (this.boardMove.knees || this.kneesAt >= 0) ? 1 : 0;
    const grab = p.air ? this.grabKey || this.stickGrab() : "";
    const pop = surfing ? this.popNow : 0;
    this.popNow = 0;
    // Weight on the tail: slow down and let the tube catch up
    if (this.diveHeld && p.mode === "surfing" && !p.air) throttle = -1;
    // Paddling: the right stick pushes the nose under
    const under = p.mode === "paddling" && this.boardMove.y < -0.45;
    if (under) this.stickDive += cdt;
    else if (this.boardMove.y === 0) this.stickDive = 0;
    const push = p.air || p.grind ? (this.keys.has("KeyL") ? 1 : 0) - (this.keys.has("KeyJ") ? 1 : 0) || this.boardMove.x : 0;
    this.turn.step(cdt, push);

    const isWaterAt = (wx: number, wz: number): boolean => {
      const c = worldToCell(host.city, wx, wz);
      // The sea goes on around the map, but not forever
      if (!c || !inBounds(host.city, c.x, c.y)) return Math.abs(wx) < host.city.width * 5 + 180 && Math.abs(wz) < host.city.height * 5 + 180;
      return isWater(host.city, cellIndex(host.city, c.x, c.y));
    };

    if (this.towed) {
      p.mode = "surfing";
      p.weak = true;
      p.offWaveTimer = 0;
      p.rideTime = Math.max(p.rideTime, 0.1);
    }
    const letGo = this.towed !== "" && (this.takeoffPressed || this.actionPressed || this.dropRope);
    this.dropRope = false;
    if (this.towed) this.takeoffPressed = this.actionPressed = false;
    if (p.mode === "surfing" && this.takeoffPressed) {
      // The button that stood up gets off again
      this.takeoffPressed = false;
      this.actionPressed = true;
    }
    const way = p.mode === "surfing" && !this.towed && !p.air && !p.grind ? this.onTheWave(steer, this.diveHeld ? 0 : throttle) : null;
    const prevX = p.x;
    const prevZ = p.z;
    const pylons = pierPylons(host.city);
    const sample = stepSurfPhysics(
      p,
      host.sim,
      {
        steer,
        // On the wave up and down are directions, only the weight on the tail brakes
        throttle: way ? (this.diveHeld ? -1 : 0) : throttle,
        ...(way ? { aim: way } : {}),
        actionHeld: this.actionHeld,
        actionPressed: this.actionPressed,
        diveHeld: this.diveHeld || under,
        across: Math.abs(Math.sin(this.turn.angle)),
        takeoff: this.takeoffPressed,
        crouch,
        pop,
        grab,
        roll,
      },
      cdt,
      isWaterAt,
      pylons,
    );
    this.pierPassCooldown = Math.max(0, this.pierPassCooldown - cdt);
    if (p.mode === "surfing" && this.pierPassCooldown <= 0 && pierSurfPass(host.city, prevX, prevZ, p.x, p.z)) {
      this.pierPassCooldown = 2.5;
      p.rideScore += 150;
      if (p.event === "") p.event = "pier_pass";
    }
    this.actionPressed = false;
    this.takeoffPressed = false;
    this.findBreak(cdt);
    this.pullAlong(cdt, steer, letGo, sample, crouch > 0);

    // Handle physics events (callouts + spray bursts + cues)
    if (p.event) this.countGoals(p);
    if (p.event === "catch") {
      this.showCallout({ early: "TAKE-OFF! ETWAS FRÜH", perfect: "PERFEKTER TAKE-OFF! +60", late: "SPÄTER DROP! +30" }[p.takeoff]);
      this.burstSpray(p.x, p.y + 0.15, p.z, 10, 2.4);
      playSfx("click");
    } else if (p.event === "takeoff_early") {
      this.showCallout(sample.waveIndex >= 0 && sample.relDepth > 0 ? "ZU SPÄT — DIE NÄCHSTE KOMMT GLEICH" : "ZU FRÜH — WARTE, BIS DIE WELLE DICH HEBT");
    } else if (p.event === "pier_bump") {
      this.showCallout("PFOSTEN – ABGEPRALLT");
      this.burstSpray(p.x, p.y + 0.15, p.z, 8, 2.2);
      playSfx("click");
    } else if (p.event === "pier_hit") {
      this.showCallout("PFOSTEN GETROFFEN! WIPEOUT");
      this.burstSpray(p.x, p.y + 0.2, p.z, 16, 3.4);
      playSfx("reject");
    } else if (p.event === "pier_pass") {
      this.showCallout("DURCH DEN PIER! +150");
      this.burstSpray(p.x, p.y + 0.15, p.z, 12, 2.8);
      playSfx("click");
    } else if (p.event === "takeoff_missed") {
      this.showCallout("WELLE VERPASST — DRÜCK FRÜHER TAKE-OFF");
    } else if (p.event === "turn") {
      const name = { "": "", top: "TOP-TURN", snap: "LIP-SNAP!", cutback: "CUTBACK!", air: "", tube: "", grind: "" }[p.trick];
      this.showCallout(name + (p.chain > 1 ? " ×" + (1 + (p.chain - 1) * 0.25).toFixed(2).replace(/0$/, "").replace(".", ",") : "") + " +" + p.trickPoints);
      this.burstSpray(p.x, p.y + 0.25, p.z, p.trick === "top" ? 14 : 34, p.trick === "top" ? 3.2 : 5, this.fanX, this.fanZ);
      if (p.trick !== "top") playSfx("cash");
    } else if (p.event === "pocket") {
      this.showCallout("IN DER POCKET ×2.4");
    } else if (p.event === "barrel") {
      this.showCallout("DU BIST IN DER TUBE! ×5");
      playSfx("whoosh");
    } else if (p.event === "barrel_exit") {
      this.showCallout("RAUS AUS DER TUBE — STARK!");
      this.burstSpray(p.x, p.y + 0.4, p.z, 34, 3.6);
      playSfx("cash");
    } else if (p.event === "section") {
      const text = ({ takeoff: "", wall: "OFFENE WAND — RUNTER, RAUF UND ÜBER DIE LIPPE!", barrel: "TUBE KOMMT — BLEIB NAH AN DER LIPPE!", bowl: "LETZTER ABSCHNITT — EIN TURN GEHT NOCH!" } as Record<SurfSectionKind, string>)[p.section];
      if (text) this.showCallout(text);
    } else if (p.event === "dive") {
      this.burstSpray(p.x, p.y + 0.3, p.z, 8, 1.4);
      playSfx("whoosh");
    } else if (p.event === "dive_ok") {
      this.showCallout("SAUBER DURCHGETAUCHT! +25");
      this.burstSpray(p.x, p.y + DIVE_DEPTH, p.z, 12, 1.8);
    } else if (p.event === "washed") {
      this.showCallout("WEISSWASSER! NÄCHSTES MAL DUCKDIVE");
      this.burstSpray(p.x, p.y + 0.3, p.z, 16, 2.6);
      playSfx("whoosh");
    } else if (p.event === "air") {
      this.showCallout("AIR! ZUM LANDEN NACH VORN DREHEN");
      this.burstSpray(p.x, p.y + 0.2, p.z, 22, 3.4);
      playSfx("whoosh");
    } else if (p.event === "ollie") {
      this.burstSpray(p.x, p.y + 0.15, p.z, 12, 2.6);
      playSfx("whoosh");
    } else if (p.event === "grind") {
      this.showCallout("GRIND AUF DER LIPPE!");
      this.moves.start("50-50");
      this.burstSpray(p.x, p.y + 0.1, p.z, 18, 3);
      playSfx("whoosh");
    } else if (p.event === "grind_end") {
      this.showCallout("LIPPEN-GRIND " + p.grindTime.toFixed(1).replace(".", ",") + " s +" + p.trickPoints);
      playSfx("cash");
    } else if (p.event === "popup") {
      this.burstSpray(p.x, p.y + 0.1, p.z, 6, 1.4);
    } else if (p.event === "lie_down") {
      this.showCallout("ZU WENIG KRAFT IN DER WELLE");
    } else if (p.event === "air_land") {
      const flips = p.airFlips ? (p.airFlips > 1 ? p.airFlips + "FACH-" : "") + "FLIP" : "";
      const grabbed = p.grabTime > 0.25 && p.grab ? { indy: "INDY", melon: "MELON", nose: "NOSE-GRAB", tail: "TAIL-GRAB" }[p.grab] : "";
      this.showCallout(([p.airTurn ? p.airTurn : "", flips, grabbed].filter(Boolean).join(" ") || "AIR") + " GELANDET! +" + p.airPoints);
      this.burstSpray(p.x, p.y + 0.2, p.z, 20, 3);
      playSfx("cash");
    } else if (p.event === "kickout") {
      this.showCallout("KICK-OUT — RAUSPADDELN");
      this.burstSpray(p.x, p.y + 0.2, p.z, 8, 2.0);
    } else if (p.event === "wipeout") {
      this.showCallout("WIPEOUT! KURZ DURCHATMEN...");
      this.burstSpray(p.x, p.y + 0.3, p.z, 18, 3.5);
    } else if (p.event === "wave_end") {
      this.showCallout("WELLE VORBEI — WARTE AUF DIE NÄCHSTE ODER STEIG AB");
    }

    if (p.grind) {
      const change = this.moves.step(cdt, grindName(this.turn.angle, throttle, host.sim.spot.peelDir > 0, false));
      if (change) {
        if (change.fresh) p.rideScore += 60;
        this.showCallout(change.name.toUpperCase() + (change.fresh ? " +60" : ""));
      }
    }
    if (p.grind) this.burstSpray(p.x - Math.sin(p.yaw) * 0.5, p.y + 0.05, p.z - Math.cos(p.yaw) * 0.5, 3, 2.2);

    // Continuous carve spray when turning sharply at speed
    if (p.mode === "surfing" && !p.air && Math.abs(p.yawRate) > 1.1 && p.trim > 4.5) {
      // The rail throws a fan of water to the outside of the turn, a sliding tail even more
      const out = -Math.sign(p.yawRate);
      this.fanX = Math.cos(p.yaw) * out;
      this.fanZ = -Math.sin(p.yaw) * out;
      const hard = Math.abs(p.yawRate) * p.trim;
      const tailX = p.x - Math.sin(p.yaw) * 0.7;
      const tailZ = p.z - Math.cos(p.yaw) * 0.7;
      this.burstSpray(tailX, p.y + 0.1, tailZ, Math.min(7, 1 + Math.round(hard * 0.2)), 1.4 + hard * 0.11 + Math.abs(p.slide) * 0.3, this.fanX, this.fanZ);
    }

    this.updateRigPose(p, sample, cdt);
    this.updateSpray(cdt);
    this.trail?.update(cdt, p.x, p.z, p.speed > 2 && p.mode !== "wipeout" && !p.air && p.dive < 0.3, clamp(Math.abs(p.carveLean) * 1.6, 0, 1), (x, z) => host.sim.heightAt(x, z),
      p.mode === "surfing" && sample.onFace ? { x: host.sim.spot.shoreDirX * sample.waveSpeed * 0.86, z: host.sim.spot.shoreDirZ * sample.waveSpeed * 0.86, life: 1.15 } : undefined);
    this.updateCamera(p, sample, cdt);
    this.updateGuide(p, sample, cdt);
    this.updateHud(p, sample, cdt);

    // Procedural ocean surf + wave crash + carve hiss audio
    updateSurfAudio({
      speed: clamp(p.speed / 12, 0, 1),
      carve: p.mode === "surfing" ? clamp(Math.abs(p.carveLean) * 1.35, 0, 1) : 0,
      waveEnergy: clamp((sample.y - SURF_WATER_Y) / 4 + sample.foam * 0.6 + (sample.inBarrel ? 0.55 : 0), 0, 1),
      paddling: p.mode === "paddling",
    });
  }

  /** For the trick list: names as in TRICKS.surf. */
  private countTricks(p: SurfPhysicsState): void {
    if (p.event === "ollie") sportGoals.tried("Ollie");
    else if (p.event === "wipeout") sportGoals.failed();
    else if (p.event === "catch" && p.takeoff === "perfect") sportGoals.did("Perfekter Take-off");
    else if (p.event === "dive_ok") sportGoals.did("Duckdive");
    else if (p.event === "barrel_exit") sportGoals.did("Tube");
    else if (p.event === "turn") sportGoals.did(p.trick === "snap" ? "Snap" : p.trick === "cutback" ? "Cutback" : "Top Turn");
    else if (p.event === "grind_end") sportGoals.did(...this.moves.names);
    else if (p.event === "air_land") {
      const grab = p.grabTime > 0.25 && p.grab ? { indy: "Indy", melon: "Melon", nose: "Nose-Grab", tail: "Tail-Grab" }[p.grab] : "";
      sportGoals.did("Air", `${p.airTurn}°`, p.airFlips > 0 ? "Flip" : "", grab);
    }
  }

  private countGoals(p: SurfPhysicsState): void {
    if (p.event === "catch") {
      sportGoals.hit("catch");
      if (p.takeoff === "perfect") sportGoals.hit("perfect");
    } else if (p.event === "turn") {
      sportGoals.hit("turn");
      if (p.trick === "snap" || p.trick === "cutback") sportGoals.hit(p.trick);
    } else if (p.event === "barrel_exit") sportGoals.hit("tube");
    else if (p.event === "air_land") sportGoals.hit("air");
    else if (p.event === "dive_ok") sportGoals.hit("duck");
    else if (p.event === "grind_end") sportGoals.hit("lip");
    if (p.event === "air_land" && p.airTurn > 0) sportGoals.hit("spin");
    this.countTricks(p);
    if (p.event === "turn" || p.event === "barrel_exit" || p.event === "air_land" || p.event === "grind_end") sportGoals.hit("chain", p.chain);
    sportGoals.points(p.score + p.rideScore);
  }

  private updateRigPose(p: SurfPhysicsState, sample: SurfSurfaceSample, dt: number): void {
    const rig = this.rig;
    if (!rig) return;

    rig.root.position.set(p.x, p.y + 0.04, p.z);
    rig.root.rotation.set(0, p.yaw, 0);

    // Compute board pitch & roll from exact wave surface normal in board-local frame
    const cosY = Math.cos(p.yaw);
    const sinY = Math.sin(p.yaw);
    const nLocalX = sample.nx * cosY - sample.nz * sinY;
    const nLocalZ = sample.nx * sinY + sample.nz * cosY;
    const surfPitch = Math.atan2(nLocalZ, Math.max(0.25, sample.ny));
    const surfRoll = -Math.atan2(nLocalX, Math.max(0.25, sample.ny));

    const wipeSpin = p.mode === "wipeout" ? Math.sin(p.wipeoutTimer * 10) * 0.85 : 0;
    rig.boardPivot.rotation.set(
      p.air ? clamp(-p.vy * 0.09, -0.5, 0.5) - p.flip : p.grind ? 0.03 : clamp(surfPitch, -0.68, 0.68) + (p.mode === "paddling" ? -0.06 + Math.sin(p.dive * Math.PI) * 0.5 : 0.04),
      this.turn.angle,
      p.air ? -p.carveLean * 0.4 : p.grind ? p.carveLean : clamp(surfRoll - p.carveLean * 0.55 + wipeSpin, -0.95, 0.95),
    );

    // Smoothly blend resident avatar between prone paddling (standBlend=0) and surf stance (standBlend=1)
    const sb = p.standBlend;
    const avatar = rig.avatar;
    avatar.visible = this.view !== "ich";

    // Prone pose: lying along +Z on the deck, chest slightly up; Standing pose: sideways surf stance
    avatar.position.set(
      0,
      lerp(0.075, 0.09, sb),
      lerp(-0.56, -0.1, sb),
    );
    avatar.rotation.set(
      lerp(Math.PI * 0.47, 0, sb),
      lerp(0, -Math.PI * 0.5, sb),
      0,
    );

    // Body, arms, knees and gaze come from the procedural rider rig
    if (this.towed) {
      rig.avatar.updateWorldMatrix(true, false);
      rig.avatar.worldToLocal(this.gripAt.copy(this.handAt));
    }
    rig.animator.update(Math.max(0.001, dt), {
      handle: this.towed ? this.gripAt : null,
      mode: p.mode === "wipeout" ? "crash" : "ride",
      boardY: p.y,
      lean: clamp(p.carveLean * 1.1, -1, 1),
      roll: rig.boardPivot.rotation.z,
      speed: clamp(p.speed / 14, 0, 1),
      // Low stance in the pocket
      throttle: p.inBarrel || p.duck > 0.5 ? -1 : p.inPocket ? -0.6 : 0,
      load: p.air ? 0 : p.duck,
      grab: p.air ? p.grab || "none" : "none",
      grinding: p.grind,
      spinRate: p.air ? p.yawRate : 0,
      across: this.turn.angle,
      vy: p.vy,
      aheadRise: p.inBarrel ? 0.9 : 0,
      airborne: p.air,
      stand: p.mode === "wipeout" ? 1 : sb,
      paddle: p.paddlePhase,
      paddling: p.mode === "paddling" && p.speed > 0.4,
    });
  }

  private updateCamera(p: SurfPhysicsState, sample: SurfSurfaceSample, dt: number): void {
    if (!this.host) return;
    const cam = this.host.camera;
    const fwdX = Math.sin(p.yaw);
    const fwdZ = Math.cos(p.yaw);
    const spot = this.host.sim.spot;
    // The camera does not follow the surfer under water
    const bodyY = p.y + p.dive * DIVE_DEPTH;
    this.pivot.set(p.x, bodyY + 0.8, p.z);
    const line = this.camLine;
    line.x += (spot.alongDirX * spot.peelDir - line.x) * Math.min(1, dt * 2);
    line.z += (spot.alongDirZ * spot.peelDir - line.z) * Math.min(1, dt * 2);
    // In front of a giant the camera steps back, otherwise the picture shows nothing but wall
    const wave = sample.waveIndex >= 0 && sample.onFace ? this.host.sim.waves[sample.waveIndex]! : null;
    const far = wave ? clamp(1 + (faceWidth(wave.peakHeight * wave.envelope) - 1.7) * 0.55, 1, 2.1) : 1;
    this.roomy += (far - this.roomy) * Math.min(1, dt * 1.5);
    const roomy = this.roomy;

    if (this.view === "ich") {
      // Surfer-eye view right over the surfboard nose!
      const eyeH = lerp(0.55, 1.48, p.standBlend);
      const desiredPos = new THREE.Vector3(
        p.x + fwdX * 0.18,
        // Under a wave the eyes stay at the water line, the HUD tints the picture
        Math.max(p.y + eyeH, p.y + p.dive * DIVE_DEPTH + 0.3),
        p.z + fwdZ * 0.18,
      );
      this.tube += ((p.inBarrel ? 1 : 0) - this.tube) * Math.min(1, dt * 6);
      this.widen(cam);
      const lookDist = 11;
      const desiredLook = new THREE.Vector3(
        p.x + fwdX * lookDist,
        p.y + eyeH * 0.72 + (sample.onFace ? -0.55 : 0.1),
        p.z + fwdZ * lookDist,
      );
      if (!this.camReady) {
        this.camPos.copy(desiredPos);
        this.camLook.copy(desiredLook);
        this.camReady = true;
      } else {
        const k = Math.min(1, dt * 16);
        this.camPos.lerp(desiredPos, k);
        this.camLook.lerp(desiredLook, k);
      }
      cam.position.copy(this.camPos);
      cam.lookAt(this.camLook);
      this.eyes.apply(cam, dt, this.pivot.set(this.camPos.x, this.camPos.y - 0.75, this.camPos.z), p.yaw, { turn: 0, flip: p.air ? -p.flip : 0, roll: p.mode === "surfing" ? -p.carveLean * 0.22 : 0 });
      return;
    }

    // In the tube every view ducks in behind the surfer and stays there until the surfer is really out again
    if (p.inBarrel) this.inside = true;
    else if (p.mode !== "surfing" || sample.distToPeel > 0.8 || sample.foam > 0.8) this.inside = false;
    this.tube += ((this.inside ? 1 : 0) - this.tube) * Math.min(1, dt * 6);
    this.widen(cam);

    if (this.view !== "hinten") {
      // Fixed to the coast, not to the board: turns stay easy to read
      const [back, beach, up, ahead] = ({ seite: [5.2, 11.2, 8.2, 3], oben: [2, 6, 25, 1.5], strand: [-4, 25, 6.5, 0] } as const)[this.view as "seite" | "oben" | "strand"];
      const pos = new THREE.Vector3(p.x - line.x * back * roomy + spot.shoreDirX * beach * roomy, bodyY + up * roomy, p.z - line.z * back * roomy + spot.shoreDirZ * beach * roomy);
      // An upright phone shows little to the sides: the surfer stays in the middle there
      const lead = cam.aspect < 0.8 ? 0 : ahead;
      const look = new THREE.Vector3(p.x + line.x * lead, bodyY + 0.8, p.z + line.z * lead);
      this.tubeCamera(p, sample, bodyY, pos, look);
      this.settleCamera(pos, look, dt, lerp(5, 16, this.tube));
      return;
    }

    // 3P follow camera: on the wave it stays on the beach side of the crest, so wall and lip fill the picture.
    this.onWave += ((p.mode === "surfing" && sample.onFace ? 1 : 0) - this.onWave) * Math.min(1, dt * 2.6);
    const lineX = spot.alongDirX * spot.peelDir;
    const lineZ = spot.alongDirZ * spot.peelDir;
    const aimX = lerp(fwdX, lineX, this.onWave * 0.72);
    const aimZ = lerp(fwdZ, lineZ, this.onWave * 0.72);
    const aim = Math.max(0.2, Math.hypot(aimX, aimZ));
    // The lip falls between a camera far behind and the surfer: the closer it gets, the more the view comes from the side
    const lead = clamp(sample.distToPeel, 0, 7);
    const dist = lerp(lerp(7.4, 2.4 + lead * 0.68, this.onWave) * roomy, 3.9, this.tube);
    const height = lerp(lerp(3.2, 1.2, this.onWave) * roomy, 0.75, this.tube);
    const beach = this.onWave * lerp((7.4 - lead * 0.45) * roomy, 0.35, this.tube);
    const camX = p.x - (aimX / aim) * dist + spot.shoreDirX * beach;
    const camZ = p.z - (aimZ / aim) * dist + spot.shoreDirZ * beach;
    const floor = this.host!.sim.heightAt(camX, camZ) + lerp(1.1, 0.55, this.tube);
    const desiredPos = new THREE.Vector3(camX, Math.max(floor, bodyY + height), camZ);
    // An upright phone shows little to the sides: the surfer stays near the middle there
    const narrow = clamp((1 - this.host!.camera.aspect) * 2.2, 0, 1);
    const ahead = lerp(lerp(4.5, 2.6, this.onWave), 6.5, this.tube) * lerp(1, 0.3, narrow * this.onWave);
    const desiredLook = new THREE.Vector3(
      p.x + (aimX / aim) * ahead - spot.shoreDirX * this.onWave * 0.9 * (1 - narrow * lerp(0.6, 1.5, this.tube)),
      bodyY + lerp(0.9, 1.35, this.onWave),
      p.z + (aimZ / aim) * ahead - spot.shoreDirZ * this.onWave * 0.9 * (1 - narrow * lerp(0.6, 1.5, this.tube)),
    );

    this.tubeCamera(p, sample, bodyY, desiredPos, desiredLook);
    this.settleCamera(desiredPos, desiredLook, dt, lerp(6.5, 16, this.tube));
  }

  /** The tube needs a wide lens: only then lip, wall and exit are in the picture together. */
  private widen(cam: THREE.PerspectiveCamera): void {
    const base = this.view === "ich" ? Math.max(this.baseFov, 78) : this.baseFov;
    const want = base + (Math.max(base, 84) - base) * this.tube;
    if (Math.abs(cam.fov - want) < 0.05) return;
    cam.fov = want;
    cam.updateProjectionMatrix();
  }

  /** Right behind the surfer under the lip, looking out of the tube. */
  private tubeCamera(p: SurfPhysicsState, sample: SurfSurfaceSample, bodyY: number, desiredPos: THREE.Vector3, desiredLook: THREE.Vector3): void {
    const { spot } = this.host!.sim;
    const wave = this.tube > 0.02 && sample.waveIndex >= 0 ? this.host!.sim.waves[sample.waveIndex]! : null;
    if (wave) {
      // Right behind the surfer inside the tube, on the same line under the lip and never back in the foam
      const sim = this.host!.sim;
      const here = sim.worldToLocal(p.x, p.z);
      const under = sim.crestDepth(wave, here.along) - here.depth;
      const back = clamp(sample.distToPeel + 14, 2.4, 4.8);
      const at = (ahead: number, out: THREE.Vector3, up: number): THREE.Vector3 => {
        const along = here.along + ahead * spot.peelDir;
        const w = sim.localToWorld(along, sim.crestDepth(wave, along) - under);
        return out.set(w.x, Math.max(sim.heightAt(w.x, w.z) + 0.45, bodyY + up), w.z);
      };
      desiredPos.lerp(at(-back, new THREE.Vector3(), 1.15), this.tube);
      desiredLook.lerp(at(7, new THREE.Vector3(), 1.25), this.tube);
    }
  }

  /** Apply the player's own zoom and angle, stay above the water and move there softly. */
  private settleCamera(pos: THREE.Vector3, look: THREE.Vector3, dt: number, speed: number): void {
    const host = this.host!;
    if (this.tube < 0.4) this.camFor()?.apply(pos, look, this.pivot, SURF_WATER_Y + 0.5);
    pos.y = Math.max(pos.y, host.sim.heightAt(pos.x, pos.z) + lerp(0.55, 0.3, this.tube));
    // White water between camera and surfer must not hide the surfer: look over it
    if (this.tube < 0.3 && this.phys) {
      const over = host.sim.heightAt((pos.x + this.phys.x) / 2, (pos.z + this.phys.z) / 2) + 0.5 - (pos.y + this.phys.y + 1) / 2;
      if (over > 0) pos.y += over * 2;
    }
    if (!this.camReady) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
      this.camReady = true;
    } else {
      const k = Math.min(1, dt * speed);
      this.camPos.lerp(pos, k);
      this.camLook.lerp(look, Math.min(1, k * 1.2));
    }
    host.camera.position.copy(this.camPos);
    host.camera.lookAt(this.camLook);
  }

  /** How far the camera steps back, 1 = normal wave. */
  private roomy = 1;
  private fanX = 0;
  private fanZ = 0;
  private readonly camLine = { x: 0, z: 0 };
  private readonly lookDir = new THREE.Vector3();

  /**
   * From the side and from above left and right of the board mean little, there the stick points the way.
   * The same when the player turned the camera behind the board far to the side.
   */
  private get steersByPicture(): boolean {
    if (this.view === "ich") return false;
    return this.view !== "hinten" || Math.abs(this.camFor()?.yaw ?? 0) > 0.85;
  }


  /** Zoom and angle are remembered for every view on its own. */
  private camFor(): RideCam | null {
    if (this.view === "ich") return null;
    let cam = this.cams.get(this.view);
    if (!cam) this.cams.set(this.view, (cam = new RideCam("cityline-surfcam-" + this.view)));
    return cam;
  }

  /** Paddling along the coast: the closest break becomes the current one. */
  private findBreak(dt: number): void {
    const host = this.host!;
    const p = this.phys!;
    this.spotCheck -= dt;
    if (this.spotCheck > 0 || p.mode !== "paddling" || !host.sims) return;
    this.spotCheck = 0.5;
    const away = (sim: SurfWaveSim): number => Math.hypot(sim.spot.originX - p.x, sim.spot.originZ - p.z);
    let best = host.sim;
    for (const sim of host.sims) if (!sim.calm && away(sim) < away(best) - 15) best = sim;
    if (best === host.sim) return;
    host.sim = best;
    this.showCallout(this.spotTitle());
  }

  /** "TUBE-RIFF · NORDKÜSTE · 2,4 M · ★★★★☆" */
  private spotTitle(): string {
    const { spot } = this.host!.sim;
    return `${spot.style.name} · ${Math.round(this.host!.sim.metres)} m`.toUpperCase();
  }

  /** `outX`/`outZ`: the rail throws the water to that side, without them it splashes all around. */
  private burstSpray(wx: number, wy: number, wz: number, count: number, power: number, outX = 0, outZ = 0): void {
    const fan = outX !== 0 || outZ !== 0;
    // Many fine drops instead of a few big ones
    for (let i = 0; i < count * 3; i += 1) {
      const idx = this.sprayCursor;
      this.sprayCursor = (this.sprayCursor + 1) % BOARD_SPRAY_COUNT;
      const p3 = idx * 3;
      const far = power * (0.35 + Math.random() * 0.9);
      const wild = fan ? 0.5 : 1.6;
      this.sprayPos[p3] = wx + (Math.random() - 0.5) * 0.45;
      this.sprayPos[p3 + 1] = wy + Math.random() * 0.2;
      this.sprayPos[p3 + 2] = wz + (Math.random() - 0.5) * 0.45;
      this.sprayVel[p3] = (Math.random() - 0.5) * power * wild + outX * far;
      this.sprayVel[p3 + 1] = fan ? far * (0.7 + Math.random() * 0.35) : power * (0.65 + Math.random() * 0.6);
      this.sprayVel[p3 + 2] = (Math.random() - 0.5) * power * wild + outZ * far;
      this.sprayLife[idx] = 0.35 + Math.random() * (fan ? 0.55 : 0.35);
    }
  }

  private updateSpray(dt: number): void {
    if (!this.sprayGeo) return;
    for (let i = 0; i < BOARD_SPRAY_COUNT; i += 1) {
      if (this.sprayLife[i]! <= 0) {
        this.sprayPos[i * 3 + 1] = -999;
        continue;
      }
      this.sprayLife[i] = this.sprayLife[i]! - dt;
      const p3 = i * 3;
      this.sprayVel[p3 + 1] = this.sprayVel[p3 + 1]! - 7.5 * dt;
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

  private showCallout(text: string): void {
    if (!this.calloutEl) return;
    this.calloutEl.textContent = text;
    this.calloutEl.classList.add("show");
    this.calloutTimer = 2.6;
  }

  /** Where the next wave comes from, when it is here and which way to paddle: on the water, in the panel and at the stick. */
  private updateGuide(p: SurfPhysicsState, sample: SurfSurfaceSample, dt: number): void {
    const host = this.host!;
    const on = p.mode === "paddling" && p.dive < 0.5;
    const { spot } = host.sim;
    const g = readSurfGuide(this.guide, host.sim, p.x, p.z, sample.onFace && sample.relDepth > -4.3);
    host.camera.updateMatrixWorld();
    this.marks?.update(dt, host.sim, on ? g : null, p.x, p.z, p.yaw, host.camera);
    this.updateStickLabels(p);
    const el = this.guideEl;
    if (!el) return;
    if (el.hidden === on) el.hidden = !on;
    const go = on && g.phase !== "wait" && g.phase !== "up" ? pictureAngle(host.camera, g.goX, g.goZ) : null;
    if (this.stickMarkEl) {
      this.stickMarkEl.hidden = go === null;
      // With the camera behind the board "back" is the brake, so the way round is left or right
      if (go !== null) this.stickMarkEl.style.transform = `rotate(${(this.steersByPicture ? go : clamp(go, -Math.PI / 2, Math.PI / 2)).toFixed(2)}rad)`;
    }
    if (!on) return;
    el.dataset.phase = p.takeoffOpen ? "up" : g.phase === "up" ? "wait" : g.phase;
    el.style.setProperty("--from", `${pictureAngle(host.camera, -spot.shoreDirX, -spot.shoreDirZ).toFixed(2)}rad`);
    el.style.setProperty("--soon", String(g.eta < 0 ? 0 : Math.round(clamp(1 - g.eta / 10, 0, 1) * 100) / 100));
    const { title, note } = p.takeoffOpen
      ? { title: "Take-off!", note: { early: "Gleich ist es so weit", perfect: "Jetzt drücken", late: "Letzte Chance" }[takeoffTiming(sample.relDepth)] }
      : g.phase === "up"
        // On the wave, but not in a place to stand up: it has just rolled through or the board points out to sea
        ? sample.relDepth > 0 ? { title: "Vorbei", note: "Die nächste kommt gleich" } : { title: "Zum Strand drehen", note: "Dann trägt dich die Welle" }
        : surfGuideText(g);
    const sec = g.eta < 0 || (g.phase === "up" && !p.takeoffOpen) ? "–" : String(Math.ceil(g.eta));
    if (this.guideTitleEl!.textContent !== title) this.guideTitleEl!.textContent = title;
    if (this.guideNoteEl!.textContent !== note) this.guideNoteEl!.textContent = note;
    if (this.guideSecEl!.textContent !== sec) this.guideSecEl!.textContent = sec;
  }

  /** The words around the stick follow the camera: they stand where that direction is in the picture. */
  private updateStickLabels(p: SurfPhysicsState): void {
    const { spot } = this.host!.sim;
    const cam = this.host!.camera;
    const surfing = p.mode === "surfing";
    let words: (string | undefined)[];
    // On the wave the stick belongs to the board: up is where the surfer looks
    if (surfing && p.air) words = ["Frontflip", "Spin", "Backflip", "Spin"];
    else if (surfing) words = ["Hoch", "Rechts", "Runter", "Links"];
    else if (this.steersByPicture) {
      const quarter = (dx: number, dz: number): number => (Math.round(pictureAngle(cam, dx, dz) / (Math.PI / 2)) + 4) % 4;
      const sea = quarter(-spot.shoreDirX, -spot.shoreDirZ);
      words = ["", "", "", ""];
      words[sea] = "Meer";
      words[(sea + 2) % 4] = "Strand";
    } else words = ["Vor", "Rechts", "Zurück", "Links"];
    const key = words.join();
    if (key === this.labelTurn) return;
    this.labelTurn = key;
    this.labelEls.forEach((el, i) => { el.textContent = words[i] ?? ""; });
  }

  private updateHud(p: SurfPhysicsState, sample: SurfSurfaceSample, dt: number): void {
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0 && this.calloutEl) {
        this.calloutEl.classList.remove("show");
      }
    }
    if (this.scoreEl) {
      this.scoreEl.textContent = `${Math.round(p.score + p.rideScore)} Pkt`;
    }
    if (this.speedEl) {
      const kmh = Math.round(p.speed * 3.6);
      this.speedEl.textContent = `${kmh} km/h`;
    }
    if (this.modeChipEl) {
      const label =
        p.mode === "wipeout"
          ? "WIPEOUT"
          : p.mode === "surfing"
            ? (p.air ? "AIR" : p.grind ? "GRIND" : p.inBarrel ? "TUBE" : sample.inPocket ? "POCKET" : "SURFEN")
            : p.dive > 0.3 ? "UNTER WASSER" : sample.onFace ? "WELLE DA!" : "PADDELN";
      this.modeChipEl.textContent = label;
      this.modeChipEl.dataset.state = p.mode === "surfing" && sample.inPocket ? "pocket" : p.mode;
    }
    // White water rolls at the paddler: now is the moment to go under
    const incoming = p.mode === "paddling" && this.guide.phase === "dive" && this.guide.eta < 2.2;
    const use = p.mode === "surfing" ? "surf" : incoming ? "dive" : "paddle";
    if (this.boardEl && this.boardFor !== use) {
      this.boardFor = use;
      this.boardEl.dataset.use = use;
      this.boardEl.querySelector(".t")!.textContent = use === "surf" ? "Ollie" : "Take-off";
      this.boardEl.querySelector(".b")!.textContent = use === "surf" ? "Knie" : "Duckdive";
      if (this.grabBtnEl) this.grabBtnEl.hidden = use !== "surf";
    }
    if (this.underEl) this.underEl.style.opacity = this.view === "ich" ? String(Math.round(p.dive * 80) / 100) : "0";
    if (this.spotEl && this.host) {
      const { spot, surf } = this.host.sim;
      const away = Math.hypot(spot.originX - p.x, spot.originZ - p.z);
      const text = away > spot.zoneLength * 0.9 ? `Welle ${Math.round(away / 10) * 10} m` : `${coastName(spot)} ${surfStars(surf.stars)}`;
      if (this.spotEl.textContent !== text) this.spotEl.textContent = text;
    }
    if (this.actionBtnEl) {
      this.actionBtnEl.hidden = p.mode === "surfing";
    }
    const up = this.takeoffBtnEl;
    if (up) {
      // The same button gets off again
      up.hidden = p.mode === "wipeout" || this.towed !== "";
      const off = p.mode === "surfing";
      if (up.classList.contains("off") !== off) {
        up.classList.toggle("off", off);
        up.querySelector("b")!.textContent = off ? "Absteigen" : "Take-off";
      }
      const now = p.takeoffOpen ? takeoffTiming(sample.relDepth) : "off";
      if (up.dataset.now !== now) up.dataset.now = now;
      // The bar runs from the foot of the wave to the lip, the bright part is the best moment
      const at = p.takeoffOpen ? Math.round(clamp((sample.relDepth + 4) / 4.5, 0, 1) * 100) : 0;
      if (this.takeoffAt !== at) {
        this.takeoffAt = at;
        up.style.setProperty("--at", `${at}%`);
      }
    }
  }

  private mountHud(): void {
    this.unmountHud();
    const hud = document.createElement("div");
    hud.id = "surf-hud";
    hud.className = "wakeboard-hud surf-hud";
    hud.innerHTML = [
      '<div class="wb-top">',
      '  <div class="wb-badge">',
      '    <span class="wb-title">SURFEN</span>',
      '    <span class="wb-stat wb-score" data-role="score">0 Pkt</span>',
      '    <span class="wb-stat" data-role="speed">0 km/h</span>',
      '    <span class="wb-chip" data-role="mode">PADDELN</span>',
      '    <span class="wb-stat surf-spot" data-role="spot"></span>',
      '  </div>',
      '  <div class="wb-actions">',
      '    <button type="button" class="wb-btn" data-act="spot"' + ((this.host?.sims?.length ?? 0) > 1 ? "" : " hidden") + ' aria-label="Nächster Spot">' + rideButtonInner("spot", "Nächster Spot") + "</button>",
      '    <button type="button" class="wb-btn" data-act="lineup" aria-label="Zum Lineup">' + rideButtonInner("lineup", "Lineup") + "</button>",
      '    <button type="button" class="wb-btn" data-act="cam" aria-label="Kamera wechseln">' + rideButtonInner("camera", "Kamera: " + VIEW_NAMES[this.view]) + "</button>",
      '    <span class="wb-zoom" role="group" aria-label="Kameraabstand">',
      '      <button type="button" class="wb-btn" data-act="near" aria-label="Kamera näher">−</button>',
      '      <button type="button" class="wb-btn" data-act="far" aria-label="Kamera weiter weg">+</button>',
      '    </span>',
      '    <button type="button" class="wb-btn wb-btn-exit" data-act="exit" aria-label="Beenden">' + rideButtonInner("exit", "Beenden") + "</button>",
      '  </div>',
      '</div>',
      '<div class="surf-under" data-role="under"></div>',
      '<div class="wb-callout" data-role="callout" aria-live="polite"></div>',
      '<div class="surf-guide" data-role="guide" hidden>',
      '  <span class="surf-guide-dial"><i class="surf-guide-from"></i><b data-role="gsec"></b></span>',
      '  <span class="surf-guide-text"><strong data-role="gtitle"></strong><small data-role="gnote"></small></span>',
      '</div>',
      '<div class="sk-keys"><span><kbd>W S</kbd> Welle hoch, runter</span><span><kbd>A D</kbd> links, rechts</span><span><kbd>Leertaste</kbd> Take-off, auf der Welle halten: Knie, loslassen: Ollie</span><span><kbd>Umschalt</kbd> Duckdive</span><span>in der Luft:</span><span><kbd>A D</kbd> Spin</span><span><kbd>W S</kbd> Flip</span><span><kbd>E I K</kbd> Grab</span><span><kbd>J L</kbd> Brett quer</span><span><kbd>X</kbd> Absteigen</span><span><kbd>C</kbd> Kamera</span></div>',
      '<div class="wb-bottom">',
      '  <div class="wb-stick-wrap">',
      '    <div class="wb-stick-base" data-role="stick" aria-label="Paddeln & Carven Joystick">',
      '      <i class="surf-stick-mark" data-role="mark" hidden></i>',
      ...["u", "r", "d", "l"].map((side) => `      <span class="wb-stick-lbl wb-lbl-${side}"></span>`),
      '      <div class="wb-stick-knob" data-role="knob"></div>',
      '    </div>',
      '  </div>',
      '  <div class="wb-trick-pad">',
      '    <button type="button" class="wb-trick-btn surf-grab-btn" data-act="grab" hidden>Grab</button>',
      '    <button type="button" class="wb-trick-btn surf-action-btn" data-act="action">Paddel-Boost</button>',
      '    <div class="sk-stick sk-tricks surf-board-stick" data-role="board" aria-label="Das Brett: beim Paddeln runter für Duckdive, auf der Welle runter und hoch schnippen für Ollie, zur Seite querstellen"><i></i><span class="t">Take-off</span><span class="l">Quer</span><span class="r">Quer</span><span class="b">Duckdive</span></div>',
      '    <button type="button" class="wb-trick-btn wb-jump-btn surf-takeoff-btn" data-act="takeoff"><b>Take-off</b><i></i></button>',
      '  </div>',
      '</div>',
    ].join("");
    document.body.appendChild(hud);
    sportGoals.begin("surf", (design) => this.rig && wearBoard(this.rig.root, design));
    this.hud = hud;
    this.scoreEl = hud.querySelector('[data-role="score"]');
    this.speedEl = hud.querySelector('[data-role="speed"]');
    this.modeChipEl = hud.querySelector('[data-role="mode"]');
    this.calloutEl = hud.querySelector('[data-role="callout"]');
    this.camBtnEl = hud.querySelector('[data-act="cam"]');
    this.actionBtnEl = hud.querySelector('[data-act="action"]');
    this.stickBaseEl = hud.querySelector('[data-role="stick"]');
    this.stickKnobEl = hud.querySelector('[data-role="knob"]');

    this.guideEl = hud.querySelector('[data-role="guide"]');
    this.guideTitleEl = hud.querySelector('[data-role="gtitle"]');
    this.guideNoteEl = hud.querySelector('[data-role="gnote"]');
    this.guideSecEl = hud.querySelector('[data-role="gsec"]');
    this.stickMarkEl = hud.querySelector('[data-role="mark"]');
    this.labelEls = [...hud.querySelectorAll<HTMLElement>(".wb-stick-lbl")];
    this.labelTurn = "";
    this.grabBtnEl = hud.querySelector('[data-act="grab"]');
    this.underEl = hud.querySelector('[data-role="under"]');
    this.spotEl = hud.querySelector('[data-role="spot"]');
    this.grabBtnEl?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.grabBtn = true;
    });
    for (const up of ["pointerup", "pointercancel", "pointerleave"]) this.grabBtnEl?.addEventListener(up, () => { this.grabBtn = false; });
    hud.querySelector('[data-act="near"]')?.addEventListener("click", () => this.camFor()?.zoomBy(1 / 1.22));
    hud.querySelector('[data-act="far"]')?.addEventListener("click", () => this.camFor()?.zoomBy(1.22));
    hud.querySelector('[data-act="exit"]')?.addEventListener("click", () => this.stop(true));
    hud.querySelector('[data-act="cam"]')?.addEventListener("click", () => this.toggleCamera());
    hud.querySelector('[data-act="spot"]')?.addEventListener("click", () => this.nextSpot());
    hud.querySelector('[data-act="lineup"]')?.addEventListener("click", () => this.warpToLineup());
    this.boardEl = hud.querySelector('[data-role="board"]');
    this.board = new PadStick(this.boardEl!, () => {
      const pad = this.board;
      if (!pad) return;
      if (pad.x === 0 && pad.y === 0) {
        this.boardMove.reset();
        return;
      }
      const pop = this.boardMove.move(pad.x, pad.y, performance.now() / 1000);
      if (!pop) return;
      if (this.phys?.mode === "paddling") {
        // Flicking up stands up; coming up from a dive does not
        if (this.stickDive < 0.25 && !pop.nollie) this.takeoffPressed = true;
      } else this.popNow = pop.power;
    });
    this.takeoffBtnEl = hud.querySelector('[data-act="takeoff"]');
    this.takeoffAt = -1;
    this.takeoffBtnEl?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.takeoffPressed = true;
    });
    hud.querySelector('[data-act="action"]')?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.actionHeld = true;
      this.actionPressed = true;
    });
    hud.querySelector('[data-act="action"]')?.addEventListener("pointerup", () => {
      this.actionHeld = false;
    });
    hud.querySelector('[data-act="action"]')?.addEventListener("pointercancel", () => {
      this.actionHeld = false;
    });

    if (this.stickBaseEl) {
      this.stickBaseEl.addEventListener("pointerdown", this.onStickDown);
      keepTouch(this.stickBaseEl);
      this.stickBaseEl.addEventListener("pointermove", this.onStickMove);
      this.stickBaseEl.addEventListener("pointerup", this.onStickUp);
      this.stickBaseEl.addEventListener("pointercancel", this.onStickUp);
    }
  }

  private unmountHud(): void {
    sportGoals.end();
    if (this.stickBaseEl) {
      this.stickBaseEl.removeEventListener("pointerdown", this.onStickDown);
      this.stickBaseEl.removeEventListener("pointermove", this.onStickMove);
      this.stickBaseEl.removeEventListener("pointerup", this.onStickUp);
      this.stickBaseEl.removeEventListener("pointercancel", this.onStickUp);
    }
    this.hud?.remove();
    this.hud = null;
    this.scoreEl = null;
    this.speedEl = null;
    this.modeChipEl = null;
    this.calloutEl = null;
    this.camBtnEl = null;
    this.grabBtnEl = null;
    this.grabBtn = false;
    this.stickDive = 0;
    this.boardFor = "";
    this.board = null;
    this.boardEl = null;
    this.boardMove.reset();
    this.turn.reset();
    this.popNow = 0;
    this.kneesAt = -1;
    this.grabKey = "";
    this.takeoffBtnEl = null;
    this.underEl = null;
    this.spotEl = null;
    this.guideEl = this.guideTitleEl = this.guideNoteEl = this.guideSecEl = this.stickMarkEl = null;
    this.labelEls = [];
    this.actionBtnEl = null;
    this.stickBaseEl = null;
    this.stickKnobEl = null;
    this.stickPointerId = null;
  }

  private readonly onStickDown = (e: PointerEvent): void => {
    if (!this.stickBaseEl) return;
    e.preventDefault();
    this.stickPointerId = e.pointerId;
    this.stickBaseEl.setPointerCapture(e.pointerId);
    this.updateStickFromEvent(e);
  };

  private readonly onStickMove = (e: PointerEvent): void => {
    if (this.stickPointerId !== e.pointerId) return;
    e.preventDefault();
    this.updateStickFromEvent(e);
  };

  private readonly onStickUp = (e: PointerEvent): void => {
    if (this.stickPointerId !== e.pointerId) return;
    this.stickPointerId = null;
    this.stickX = 0;
    this.stickY = 0;
    if (this.stickKnobEl) {
      this.stickKnobEl.style.transform = "translate(-50%, -50%)";
    }
  };

  /** Grab button: the way the right stick points picks the grab, without it an indy. */
  private stickGrab(): SurfGrab {
    if (!this.grabBtn) return "";
    const pad = this.board;
    if (!pad || Math.hypot(pad.x, pad.y) < 0.5) return "indy";
    return Math.abs(pad.x) > Math.abs(pad.y) ? (pad.x > 0 ? "indy" : "melon") : pad.y > 0 ? "nose" : "tail";
  }

  private updateStickFromEvent(e: PointerEvent): void {
    if (!this.stickBaseEl) return;
    const rect = this.stickBaseEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > maxR && len > 0.001) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    this.stickX = clamp(dx / Math.max(1, maxR), -1, 1);
    this.stickY = clamp(dy / Math.max(1, maxR), -1, 1);
    if (this.stickKnobEl) {
      this.stickKnobEl.style.transform = `translate(calc(-50% + ${(dx / stickSize()).toFixed(1)}px), calc(-50% + ${(dy / stickSize()).toFixed(1)}px))`;
    }
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (e.code === "Escape") {
      e.preventDefault();
      this.stop(true);
      return;
    }
    if (e.code === "KeyC" || e.code === "KeyV") {
      e.preventDefault();
      this.toggleCamera();
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      if (!this.actionHeld) {
        // One key for both: near the wave it stands up, elsewhere it paddles harder
        const g = this.guide;
        const p = this.phys;
        if (p?.mode === "surfing" && p.weak && p.rideTime > 1) this.takeoffPressed = true;
        else if (p?.mode === "surfing") this.kneesAt = 0;
        else if (p?.mode === "paddling" && (p.takeoffOpen || g.phase === "up" || (g.phase === "paddle" && g.eta < 0.7))) this.takeoffPressed = true;
        else this.actionPressed = true;
      }
      this.actionHeld = true;
      return;
    }
    if (e.code === "KeyF") return this.grabRope();
    const hand = ({ KeyE: "indy", KeyI: "nose", KeyK: "tail" } as Record<string, SurfGrab>)[e.code];
    if (hand && this.phys?.mode === "surfing") {
      e.preventDefault();
      this.grabKey = hand;
      return;
    }
    if (e.code === "KeyX" && !e.repeat && this.phys?.mode === "surfing") {
      e.preventDefault();
      this.actionPressed = true;
      return;
    }
    if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyE") {
      e.preventDefault();
      this.diveHeld = true;
      return;
    }
    if (e.key === "+" || e.key === "-" || e.code === "NumpadAdd" || e.code === "NumpadSubtract") {
      e.preventDefault();
      this.camFor()?.zoomBy(e.key === "-" || e.code === "NumpadSubtract" ? 1.12 : 1 / 1.12);
      return;
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === "Space") {
      this.actionHeld = false;
      if (this.kneesAt >= 0) this.popNow = clamp(0.35 + this.kneesAt * 1.6, 0.35, 1);
      this.kneesAt = -1;
      return;
    }
    if (["KeyE", "KeyI", "KeyK"].includes(e.code)) this.grabKey = "";
    if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyE") {
      this.diveHeld = false;
      return;
    }
    this.keys.delete(e.code);
  };
}
