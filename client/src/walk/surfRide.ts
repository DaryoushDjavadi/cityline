/**
 * 0.210: Wellenreiten vor der Insel — Paddeln, Pop-up, Carving entlang brechender Wellen,
 * 3P/1P-Kamera, Bewohner-Avatar auf detailliertem 3D-Surfbrett, Gischt-Partikel & Mobil-HUD.
 *
 * Pure physics core (createSurfPhysicsState, stepSurfPhysics) is exported for headless unit tests.
 */
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import * as THREE from "three";
import {
  cellIndex,
  inBounds,
  isWater,
  worldToCell,
  type CityState,
} from "../../../shared/src/index.ts";
import { playSfx, setAudioMode, unlockAudio, updateSurfAudio } from "../audio/sfx.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { BoardTrail } from "./wakeTrail.ts";
import { RiderAnimator } from "../render/riderRig.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import {
  SURF_WATER_Y,
  SurfWaveSim,
  type SurfBreakSpot,
  type SurfSectionKind,
  type SurfSurfaceSample,
} from "../render/surfWaves.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { softDotTexture } from "../render/softDot.ts";
import { compassName } from "../../../shared/src/swell.ts";
import { RideCam } from "./rideCam.ts";
import { SurfGuideMarks, makeSurfGuide, pictureAngle, readSurfGuide, surfGuideText } from "./surfGuide.ts";

/** Views while surfing, in the order of the camera button. */
export const SURF_VIEWS = ["hinten", "seite", "oben", "strand", "ich"] as const;
export type SurfView = (typeof SURF_VIEWS)[number];
const VIEW_NAMES: Record<SurfView, string> = { hinten: "Hinten", seite: "Schräg oben", oben: "Drohne", strand: "Strand", ich: "Ich-Sicht" };
const VIEW_KEY = "cityline-surfview";

/** "★★★☆☆" */
export function surfStars(stars: number): string {
  return "★".repeat(stars) + "☆".repeat(5 - stars);
}

/** Name of the coast a break lies on: "Nordküste". */
export function coastName(spot: SurfBreakSpot): string {
  return compassName(-spot.shoreDirX, spot.shoreDirZ).replace(/en$/, "") + "küste";
}

/** Low on the face the wave hardly pushes yet, right under the lip it is steep. */
export type TakeoffTiming = "early" | "perfect" | "late";
export const takeoffTiming = (relDepth: number): TakeoffTiming => (relDepth < -2.7 ? "early" : relDepth < -0.9 ? "perfect" : "late");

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
  harborCell: number;
  riderConfig?: AvatarConfig;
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
  standBlend: number;
  paddlePhase: number;
  score: number;
  rideScore: number;
  waveCount: number;
  rideTime: number;
  offWaveTimer: number;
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
  /** Last clear direction on the face: -1 down, 1 up. Down and up again pumps speed. */
  pumpDir: number;
  pumpCooldown: number;
  /** Sideways speed of the board: how far the rail has let go. */
  slide: number;
  /** Launched off the lip. */
  air: boolean;
  vy: number;
  airYaw: number;
  airCooldown: number;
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
  event: "" | "catch" | "pocket" | "cutback" | "kickout" | "wipeout" | "wave_end" | "barrel" | "barrel_exit" | "section" | "dive" | "dive_ok" | "washed" | "air" | "air_land" | "takeoff_early" | "takeoff_missed";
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
/** Pull down the face (a little stronger than on Earth: the waves are small and the rides short). */
const SURF_GRAVITY = 14;
/** The water itself runs up the face and takes the board along: climbing costs less than dropping gives. */
const SURF_CLIMB = 7.5;
/** Speed that is enough to fly over the lip. */
const AIR_SPEED = 5.4;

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
    standBlend: 0,
    paddlePhase: 0,
    score: 0,
    rideScore: 0,
    waveCount: 0,
    rideTime: 0,
    offWaveTimer: 0,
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
    pumpDir: 0,
    pumpCooldown: 0,
    slide: 0,
    air: false,
    vy: 0,
    airYaw: 0,
    airCooldown: 0,
    airPoints: 0,
    airTurn: 0,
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
): SurfSurfaceSample {
  const cdt = Math.min(0.05, Math.max(0.001, dt));
  st.event = "";
  st.boostCooldown = Math.max(0, st.boostCooldown - cdt);
  st.boostTimer = Math.max(0, st.boostTimer - cdt);
  st.cutbackCooldown = Math.max(0, st.cutbackCooldown - cdt);
  st.washCooldown = Math.max(0, st.washCooldown - cdt);
  st.airCooldown = Math.max(0, st.airCooldown - cdt);
  st.pumpCooldown = Math.max(0, st.pumpCooldown - cdt);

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
      const slopeBoost = 4.2 + sample.faceSlope * 7.5;
      wavePushX = spot.shoreDirX * slopeBoost * 0.6 + spot.alongDirX * spot.peelDir * slopeBoost * 0.55;
      wavePushZ = spot.shoreDirZ * slopeBoost * 0.6 + spot.alongDirZ * spot.peelDir * slopeBoost * 0.55;
    }
    if (sample.foam > 0.4) {
      // Whitewater takes everything along that stays on top. Once its crest is past there is only foam left
      const roll = 13 * sample.foam * (1 - 0.9 * smooth01((sample.relDepth + 0.4) / 1.6));
      wavePushX = spot.shoreDirX * roll;
      wavePushZ = spot.shoreDirZ * roll;
      if (st.dive < 0.4 && shoreAlign < 0 && sample.relDepth < 0 && st.washCooldown <= 0) {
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
      sample.waveProgress < 0.88 &&
      shoreAlign > -0.25 &&
      // On the face, not on the flat water in front of it: standing up too early means riding away from the wave
      ((st.speed >= 3 && sample.relDepth > -3.5) || ((byHand || input.actionPressed) && sample.relDepth > -4.3)) &&
      (sample.y > SURF_WATER_Y + 0.4 || sample.relDepth > -2.8 || byHand || input.actionPressed) &&
      // Behind the breaking point there is only white water
      sample.distToPeel > -2;

    if (st.takeoffOpen && !wasOpen) st.takeoffRel = sample.relDepth;
    if (byHand && wasOpen && !st.takeoffOpen && sample.relDepth >= 0.5) st.event = "takeoff_missed";
    if (byHand && !st.takeoffOpen && st.takeoffWish > 0 && st.takeoffWish <= cdt) st.event = "takeoff_early";
    const stands = st.takeoffOpen && (!byHand || st.takeoffWish > 0);
    st.takeoffWish = Math.max(0, st.takeoffWish - cdt);

    if (stands) {
      st.mode = "surfing";
      st.takeoffOpen = false;
      st.takeoffWish = 0;
      st.rideTime = 0;
      st.rideScore = 0;
      st.offWaveTimer = 0;
      st.whitewaterTimer = 0;
      st.waveCount += 1;
      st.barrelTime = 0;
      st.section = sample.section;
      // Align gently into the peeling line along the wave face
      const idealX = spot.alongDirX * spot.peelDir * 0.78 + spot.shoreDirX * 0.62;
      const idealZ = spot.alongDirZ * spot.peelDir * 0.78 + spot.shoreDirZ * 0.62;
      const idealYaw = Math.atan2(idealX, idealZ);
      st.yaw = wrapAngle(st.yaw + wrapAngle(idealYaw - st.yaw) * 0.45);
      // Too early the wave hardly pushes yet, in the steep part right under the lip it throws the board down the face
      st.takeoff = takeoffTiming(sample.relDepth);
      const launchSpd = Math.max(st.speed, byHand ? { early: 5.8, perfect: 8.2, late: 7.2 }[st.takeoff] : 6.4);
      if (byHand) st.rideScore = { early: 0, perfect: 60, late: 30 }[st.takeoff];
      st.vx = Math.sin(st.yaw) * launchSpd;
      st.vz = Math.cos(st.yaw) * launchSpd;
      st.speed = launchSpd;
      st.event = "catch";
    }
  } else {
    // --- SURFING (standing on the board, carving along the peeling wave face!) ---
    st.rideTime += cdt;
    st.standBlend = lerp(st.standBlend, 1, Math.min(1, cdt * 7.5));

    if (st.air && !input.actionPressed) {
      stepAir(st, sample, spot, steer, cdt);
    } else if (input.actionPressed && st.rideTime > (input.takeoff === undefined ? 0.45 : 1)) {
      st.mode = "paddling";
      st.air = false;
      st.score += Math.round(st.rideScore);
      st.rideScore = 0;
      // Turn back offshore ready to paddle out!
      st.yaw = Math.atan2(-spot.shoreDirX, -spot.shoreDirZ);
      st.vx = -spot.shoreDirX * 2.8;
      st.vz = -spot.shoreDirZ * 2.8;
      st.speed = 2.8;
      st.event = "kickout";
    } else {
      // Carving turn rate & rail lean
      // Slow boards pivot, fast ones draw a wider arc
      const turnRate = lerp(3.5, 2.7, smooth01((st.trim - 3) / 10));
      let turn = -steer * turnRate;
      if (sample.onFace) {
        // Hands off the board runs along the wall at half height. Near the top the wave holds a slow board back,
        // so nobody slips off the back by accident
        const free = 1 - smooth01((Math.abs(steer) - 0.05) / 0.3);
        const slow = st.trim < AIR_SPEED ? smooth01((sample.relDepth + 1.1) / 0.8) : 0;
        const rise = clamp((-1.9 - sample.relDepth) * 0.34, -0.7, 0.6);
        const line = Math.atan2(
          spot.alongDirX * spot.peelDir - spot.shoreDirX * rise,
          spot.alongDirZ * spot.peelDir - spot.shoreDirZ * rise,
        );
        // At the bottom the board turns along the wave by itself instead of running out onto the flat water
        const down = Math.sin(st.yaw) * spot.shoreDirX + Math.cos(st.yaw) * spot.shoreDirZ;
        const low = down > -0.1 ? smooth01((-2.7 - sample.relDepth) / 1) : 0;
        turn = turn * (1 - low) + clamp(wrapAngle(line - st.yaw) * 3, -2.4, 2.4) * Math.max(free, slow, low);
      }
      st.yawRate = lerp(st.yawRate, turn, Math.min(1, cdt * 9));
      st.yaw = wrapAngle(st.yaw + st.yawRate * cdt);
      const targetLean = clamp(steer * (0.48 + Math.min(0.32, st.speed * 0.03)), -0.78, 0.78);
      st.carveLean = lerp(st.carveLean, targetLean, Math.min(1, cdt * 9));

      const fwdX = Math.sin(st.yaw);
      const fwdZ = Math.cos(st.yaw);

      if (st.rideTime <= cdt * 1.5) st.trim = Math.max(5, Math.min(9, st.speed));
      // The wave sets the pace: next to the lip there is the most drive, far out on the shoulder it runs dry.
      // So letting go settles in the pocket, pumping beats a fast section and stalling lets the tube come over you.
      const peel = Math.max(3, Math.abs(sample.peelSpeed));
      const drive = lerp(1.2, 0.7, smooth01((sample.distToPeel + 1) / 13)) * (throttle > 0 ? 1 + 0.36 * throttle : 1 + 0.52 * throttle);
      // Out on the flat water in front of the wave the board sinks in and slows down until the face is there again
      const here = sim.worldToLocal(st.x, st.z);
      const ahead = sample.waveIndex < 0 || sample.relDepth < (sample.onFace ? -3.9 : 0);
      const waits = ahead && sim.waveBehind(here.along, here.depth) < 12;
      const target = waits ? 1.6 : sample.onFace ? peel * drive : 2;
      // Down the face is fast, up the face costs speed
      const slope = -(sample.nx * fwdX + sample.nz * fwdZ);
      const climb = -(fwdX * spot.shoreDirX + fwdZ * spot.shoreDirZ);
      // A bottom turn keeps the speed of the drop, a hard turn up high scrubs it off
      const carveDrag = Math.abs(steer) * (sample.relDepth < -2 ? 0.35 : 1);
      if (sample.onFace) {
        if (climb < -0.18) st.pumpDir = -1;
        else if (climb > 0.12 && st.pumpDir < 0) {
          st.pumpDir = 1;
          if (st.pumpCooldown <= 0) {
            st.trim += 3;
            st.pumpCooldown = 0.7;
          }
        }
      }
      // Speed won in a turn fades slowly, lost speed comes back quickly (braking works at once)
      const pull = clamp(target - st.trim, -7, 7) * (waits ? 2.4 : !sample.onFace ? 0.7 : st.trim > target && throttle > -0.2 ? 0.42 : 1.4);
      // Gravity along the board, water drag that grows with the speed, and a sliding board loses speed
      const steep = slope / Math.hypot(1, slope);
      const drag = 0.02 * Math.max(0, st.trim - 9) ** 2;
      // Weight on the tail or a hand in the wall holds back even where the wave pushes
      const brake = throttle < -0.2 && st.trim > target ? -throttle * 6 : 0;
      st.trim = clamp(st.trim + (pull - steep * (steep > 0 ? SURF_CLIMB : SURF_GRAVITY) - drag - brake - carveDrag - Math.abs(st.slide) * 0.25) * cdt, 1.6, 17);

      // The wave carries the board towards the beach: straight along the wall keeps its height.
      // Too far in front the push gets weaker, so the face catches up again.
      const push = waits ? 0.3 : !sample.onFace ? 0.35 : sample.relDepth > 0.3 ? 0.7 : lerp(1, 0.6, clamp((-sample.relDepth - 3.2) / 2.6, 0, 1));
      const carry = sample.waveIndex >= 0 ? sample.waveSpeed * push : 0;
      // The rail kills sideways speed. Turned hard at full speed it lets go a little and the tail slides
      const oldX = st.vx - spot.shoreDirX * carry;
      const oldZ = st.vz - spot.shoreDirZ * carry;
      const grip = lerp(9, 4.6, Math.abs(steer) * smooth01((st.trim - 5) / 7));
      st.slide = clamp((oldX * fwdZ - oldZ * fwdX) * Math.exp(-grip * cdt), -7, 7);
      const ahead0 = lerp(oldX * fwdX + oldZ * fwdZ, st.trim, Math.min(1, cdt * 12));
      st.vx = fwdX * ahead0 + fwdZ * st.slide + spot.shoreDirX * carry;
      st.vz = fwdZ * ahead0 - fwdX * st.slide + spot.shoreDirZ * carry;
      st.speed = Math.hypot(st.vx, st.vz);

      // Fast up the face and over the edge: the lip throws the board into the air
      const up = -(fwdX * spot.shoreDirX + fwdZ * spot.shoreDirZ);
      if (
        sample.onFace && !sample.inBarrel && up > 0.28 && st.trim > AIR_SPEED && st.rideTime > 0.9 && st.airCooldown <= 0 &&
        sample.relDepth > -1.5 && sample.relDepth < 0.9 && sample.distToPeel > -1.5 && sample.y > SURF_WATER_Y + 1.1
      ) {
        st.air = true;
        st.vy = clamp(2.5 + up * st.trim * 0.42, 3.2, 6.2);
        st.airYaw = 0;
        st.y = sample.y;
        // Keeps flying with the wave, so the landing is on the face again
        const along = Math.max(3, Math.abs(sample.peelSpeed)) * spot.peelDir;
        st.vx = spot.alongDirX * along + spot.shoreDirX * sample.waveSpeed * 1.22;
        st.vz = spot.alongDirZ * along + spot.shoreDirZ * sample.waveSpeed * 1.22;
        st.event = "air";
      }

      // Tube & Score accumulation
      st.inBarrel = sample.inBarrel;
      if (sample.onFace) {
        st.offWaveTimer = 0;
        const mult = (0.7 + sim.surf.stars * 0.1) * (sample.inBarrel ? 5 : sample.inPocket ? 2.4 : 1.0);
        st.rideScore += (12 + st.speed * 2.2) * mult * cdt;
        // Cutback / Lip-Carve detection: hard carve high on the wave face!
        if (Math.abs(steer) > 0.72 && st.speed > 6.5 && sample.y > SURF_WATER_Y + 0.95 && st.cutbackCooldown <= 0 && !st.air) {
          st.rideScore += 65;
          st.cutbackCooldown = 2.4;
          st.event = "cutback";
        } else if (!sample.inBarrel && sample.inPocket && st.rideTime > 1.0 && Math.floor(st.rideTime * 0.5) !== Math.floor((st.rideTime - cdt) * 0.5)) {
          st.event = "pocket";
        }
      } else {
        st.offWaveTimer += waits ? cdt * 0.45 : cdt;
      }

      // Tube ride: the longer inside, the better the exit
      if (sample.inBarrel) {
        const before = st.barrelTime;
        st.barrelTime += cdt;
        if (before < 0.2 && st.barrelTime >= 0.2) st.event = "barrel";
      } else if (st.barrelTime > 0) {
        if (st.barrelTime > 0.6 && sample.foam < 0.6) {
          st.rideScore += 120 + st.barrelTime * 160;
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

      if (st.whitewaterTimer > 0.75) {
        st.mode = "wipeout";
        st.wipeoutTimer = 1.15;
        st.score += Math.round(st.rideScore * 0.5);
        st.rideScore = 0;
        st.event = "wipeout";
      } else if (st.offWaveTimer > 1.65 || (sample.waveIndex >= 0 && sample.waveProgress > 0.96)) {
        st.mode = "paddling";
        st.score += Math.round(st.rideScore);
        st.rideScore = 0;
        st.event = "wave_end";
      }
    }
  }

  // Integrate position with soft shoreline collision guard & surf-zone leash
  const nextX = st.x + st.vx * cdt;
  const nextZ = st.z + st.vz * cdt;
  const local = sim.worldToLocal(nextX, nextZ);
  // Nobody is held back while paddling: the whole sea is free
  const maxAlong = st.mode === "surfing" ? Math.max(spot.zoneLength * 0.72, Math.abs(sim.worldToLocal(st.x, st.z).along)) : Infinity;
  const maxDepth = st.mode === "surfing" ? Math.max(spot.zoneDepth * 0.78, Math.abs(sim.worldToLocal(st.x, st.z).depth)) : Infinity;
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
      st.mode = "paddling";
      st.score += Math.round(st.rideScore);
      st.rideScore = 0;
      st.event = "wave_end";
    }
  }

  const finalSample = sim.sampleSurface(st.x, st.z);
  if (st.air) return finalSample;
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

/** Flight off the lip: the stick turns the board, it must point along the wave again before it touches the water. */
function stepAir(st: SurfPhysicsState, sample: SurfSurfaceSample, spot: SurfBreakSpot, steer: number, dt: number): void {
  const line = Math.atan2(
    spot.alongDirX * spot.peelDir * 0.85 + spot.shoreDirX * 0.53,
    spot.alongDirZ * spot.peelDir * 0.85 + spot.shoreDirZ * 0.53,
  );
  const off = wrapAngle(line - st.yaw);
  const turn = Math.abs(steer) > 0.15 ? -steer * 7.4 * dt : off * Math.min(1, dt * 3.4);
  st.yaw = wrapAngle(st.yaw + turn);
  st.airYaw += turn;
  st.carveLean = lerp(st.carveLean, steer * 0.5, Math.min(1, dt * 8));
  st.vy -= AIR_GRAVITY * dt;
  st.y += st.vy * dt;
  st.inBarrel = false;
  st.offWaveTimer = 0;
  if (st.vy > 0 || st.y > sample.y) return;
  st.air = false;
  st.airCooldown = 1.1;
  st.y = sample.y;
  if (Math.abs(wrapAngle(line - st.yaw)) > 1.25) {
    st.mode = "wipeout";
    st.wipeoutTimer = 1.3;
    st.score += Math.round(st.rideScore * 0.5);
    st.rideScore = 0;
    st.event = "wipeout";
    return;
  }
  st.airTurn = Math.floor((Math.abs(st.airYaw) + 1.3) / (Math.PI * 2)) * 360;
  st.vy = 0;
  st.airPoints = 90 + (st.airTurn / 360) * 140;
  st.rideScore += st.airPoints;
  st.trim = Math.max(st.trim, 7);
  st.event = "air_land";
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
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xf6f0de, roughness: 0.26, metalness: 0.06 });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, 0.075, 0);
  deck.castShadow = true;
  boardPivot.add(deck);

  // Center wood stringer + sunset-teal & coral racing stripes
  const stringerMat = new THREE.MeshStandardMaterial({ color: 0x7c4b24, roughness: 0.55, metalness: 0.04 });
  const tealMat = new THREE.MeshStandardMaterial({ color: 0x1e8f9e, roughness: 0.3, metalness: 0.08 });
  const coralMat = new THREE.MeshStandardMaterial({ color: 0xe85d3c, roughness: 0.32, metalness: 0.08 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0x182624, roughness: 0.4, metalness: 0.14 });
  const waxMat = new THREE.MeshStandardMaterial({ color: 0xeae5d3, roughness: 0.9, metalness: 0.0 });

  const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 1.88), stringerMat);
  stringer.position.set(0, 0.095, 0.02);
  boardPivot.add(stringer);

  for (const side of [-1, 1] as const) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.007, 1.32), side === 1 ? tealMat : coralMat);
    stripe.position.set(side * 0.14, 0.094, 0.04);
    boardPivot.add(stripe);
  }

  // Tail traction pad + wax deck accent
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.01, 0.36), finMat);
  pad.position.set(0, 0.096, -0.68);
  const wax = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.006, 0.62), waxMat);
  wax.position.set(0, 0.095, 0.08);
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

const BOARD_SPRAY_COUNT = 180;

/**
 * Interactive 3D Surfing Mode controller (Paddling, Wave Catch, Carving, 3P/1P Camera, Mobile HUD, Audio).
 */
export class SurfRide {
  private host: SurfRideHost | null = null;
  private rig: SurferRig | null = null;
  private phys: SurfPhysicsState | null = null;
  private view: SurfView = "seite";
  private readonly cams = new Map<SurfView, RideCam>();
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
  private calloutTimer = 0;

  // HUD elements
  private hud: HTMLDivElement | null = null;
  private modeChipEl: HTMLElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private speedEl: HTMLElement | null = null;
  private calloutEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;
  private takeoffBtnEl: HTMLButtonElement | null = null;
  private takeoffAt = -1;
  private diveBtnEl: HTMLButtonElement | null = null;
  private underEl: HTMLElement | null = null;
  private spotEl: HTMLElement | null = null;
  private actionBtnEl: HTMLButtonElement | null = null;
  private stickBaseEl: HTMLElement | null = null;
  private stickKnobEl: HTMLElement | null = null;

  get active(): boolean {
    return this.host !== null && this.phys !== null;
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
    const kept = localStorage.getItem(VIEW_KEY) as SurfView | null;
    this.view = initialCam === "1p" ? "ich" : kept && SURF_VIEWS.includes(kept) ? kept : "seite";
    this.diveHeld = false;
    this.spotCheck = 0;
    this.camReady = false;
    this.keys.clear();
    this.stickX = 0;
    this.stickY = 0;
    this.actionHeld = false;
    this.actionPressed = false;

    this.phys = createSurfPhysicsState(host.sim.spot);
    if (host.startAt) {
      this.phys.x = host.startAt.x;
      this.phys.z = host.startAt.z;
      this.phys.yaw = Math.atan2(host.sim.spot.lineupX - host.startAt.x, host.sim.spot.lineupZ - host.startAt.z);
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
    this.showCallout(this.spotTitle());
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

  /** Jump straight to the lineup buoys if the player surfed far down the beach. */
  warpToLineup(): void {
    if (!this.host || !this.phys) return;
    const spot = this.host.sim.spot;
    this.phys.mode = "paddling";
    this.phys.x = spot.lineupX;
    this.phys.z = spot.lineupZ;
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
    if (this.steersByPicture && !p.air) {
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
      } else if (p.mode === "surfing") {
        // On the wave: across the picture's wave line up and down the face, along it faster and slower
        const { spot } = host.sim;
        const lineX = spot.alongDirX * spot.peelDir;
        const lineZ = spot.alongDirZ * spot.peelDir;
        const along = wx * lineX + wz * lineZ;
        const up = clamp(-(wx * spot.shoreDirX + wz * spot.shoreDirZ), -1, 1);
        const a = up * (along < -0.35 && Math.abs(up) > 0.45 ? 1.75 : 1.15);
        wx = lineX * Math.cos(a) - spot.shoreDirX * Math.sin(a);
        wz = lineZ * Math.cos(a) - spot.shoreDirZ * Math.sin(a);
        const off = wrapAngle(Math.atan2(wx, wz) - p.yaw);
        steer = Math.abs(up) > 0.2 ? clamp(-off * 2.4, -1, 1) : 0;
        throttle = Math.abs(along) > 0.3 ? along : 0;
      } else {
        const off = wrapAngle(Math.atan2(wx, wz) - p.yaw);
        steer = clamp(-off * 2.4, -1, 1);
        throttle = push * Math.max(0.25, Math.cos(off));
      }
    }
    // The turn up the wave goes on in the hand: only a new push of the stick spins the board in the air
    if (!p.air) this.airHeld = true;
    else if (Math.abs(steer) < 0.2) this.airHeld = false;
    if (p.air && this.airHeld) steer = 0;
    // Weight on the tail: slow down and let the tube catch up
    if (this.diveHeld && p.mode === "surfing" && !p.air) throttle = -1;

    const isWaterAt = (wx: number, wz: number): boolean => {
      const c = worldToCell(host.city, wx, wz);
      // The sea goes on around the map, but not forever
      if (!c || !inBounds(host.city, c.x, c.y)) return Math.abs(wx) < host.city.width * 5 + 180 && Math.abs(wz) < host.city.height * 5 + 180;
      return isWater(host.city, cellIndex(host.city, c.x, c.y));
    };

    const sample = stepSurfPhysics(
      p,
      host.sim,
      {
        steer,
        throttle,
        actionHeld: this.actionHeld,
        actionPressed: this.actionPressed,
        diveHeld: this.diveHeld,
        takeoff: this.takeoffPressed,
      },
      cdt,
      isWaterAt,
    );
    this.actionPressed = false;
    this.takeoffPressed = false;
    this.findBreak(cdt);

    // Handle physics events (callouts + spray bursts + cues)
    if (p.event === "catch") {
      this.showCallout({ early: "TAKE-OFF! ETWAS FRÜH", perfect: "PERFEKTER TAKE-OFF! +60", late: "SPÄTER DROP! +30" }[p.takeoff]);
      this.burstSpray(p.x, p.y + 0.15, p.z, 10, 2.4);
      playSfx("click");
    } else if (p.event === "takeoff_early") {
      this.showCallout(sample.waveIndex >= 0 && sample.relDepth > 0 ? "ZU SPÄT — DIE NÄCHSTE KOMMT GLEICH" : "ZU FRÜH — WARTE, BIS DIE WELLE DICH HEBT");
    } else if (p.event === "takeoff_missed") {
      this.showCallout("WELLE VERPASST — DRÜCK FRÜHER TAKE-OFF");
    } else if (p.event === "cutback") {
      this.showCallout("LIP-CARVE! +65");
      this.burstSpray(p.x, p.y + 0.25, p.z, 14, 3.2);
      playSfx("cash");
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
    } else if (p.event === "air_land") {
      this.showCallout((p.airTurn ? p.airTurn + "-AIR" : "AIR") + " GELANDET! +" + p.airPoints);
      this.burstSpray(p.x, p.y + 0.2, p.z, 20, 3);
      playSfx("cash");
    } else if (p.event === "kickout") {
      this.showCallout("KICK-OUT — RAUSPADDELN");
      this.burstSpray(p.x, p.y + 0.2, p.z, 8, 2.0);
    } else if (p.event === "wipeout") {
      this.showCallout("WIPEOUT! KURZ DURCHATMEN...");
      this.burstSpray(p.x, p.y + 0.3, p.z, 18, 3.5);
    } else if (p.event === "wave_end") {
      this.showCallout("WELLE BEENDET — PADDLE WIEDER RAUS!");
    }

    // Continuous carve spray when turning sharply at speed
    if (p.mode === "surfing" && !p.air && Math.abs(steer) > 0.35 && p.speed > 4.5) {
      // A sliding tail throws a fan of water
      this.burstSpray(p.x, p.y + 0.1, p.z, 3 + Math.round(Math.abs(p.slide) * 1.6), 1.8 + Math.abs(steer) * 1.4 + Math.abs(p.slide) * 0.35);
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
      waveEnergy: clamp((sample.y - SURF_WATER_Y) / 2.2 + sample.foam * 0.6 + (sample.inBarrel ? 0.55 : 0), 0, 1),
      paddling: p.mode === "paddling",
    });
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
      p.air ? clamp(-p.vy * 0.09, -0.5, 0.5) : clamp(surfPitch, -0.68, 0.68) + (p.mode === "paddling" ? -0.06 + Math.sin(p.dive * Math.PI) * 0.5 : 0.04),
      0,
      clamp(surfRoll - p.carveLean * 0.55 + wipeSpin, -0.95, 0.95),
    );

    // Smoothly blend resident avatar between prone paddling (standBlend=0) and surf stance (standBlend=1)
    const sb = p.standBlend;
    const avatar = rig.avatar;
    avatar.visible = this.view !== "ich";

    // Prone pose: lying along +Z on the deck, chest slightly up; Standing pose: sideways surf stance
    avatar.position.set(
      0,
      lerp(0.24, 0.09, sb),
      lerp(-0.48, -0.1, sb),
    );
    avatar.rotation.set(
      lerp(Math.PI * 0.44, 0, sb),
      lerp(0, -Math.PI * 0.5, sb),
      0,
    );

    // Body, arms, knees and gaze come from the procedural rider rig
    rig.animator.update(Math.max(0.001, dt), {
      mode: p.mode === "wipeout" ? "crash" : "ride",
      boardY: p.y,
      lean: clamp(p.carveLean * 1.1, -1, 1),
      roll: rig.boardPivot.rotation.z,
      speed: clamp(p.speed / 14, 0, 1),
      // Low stance in the pocket
      throttle: p.inBarrel ? -1 : p.inPocket ? -0.6 : 0,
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

    if (this.view === "ich") {
      // Surfer-eye view right over the surfboard nose!
      const eyeH = lerp(0.55, 1.48, p.standBlend);
      const desiredPos = new THREE.Vector3(
        p.x + fwdX * 0.18,
        // Under a wave the eyes stay at the water line, the HUD tints the picture
        Math.max(p.y + eyeH, p.y + p.dive * DIVE_DEPTH + 0.3),
        p.z + fwdZ * 0.18,
      );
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
      return;
    }

    if (this.view !== "hinten") {
      // Fixed to the coast, not to the board: turns stay easy to read
      const [back, beach, up, ahead] = ({ seite: [7.5, 9.5, 8.2, 2.2], oben: [2, 6, 25, 1.5], strand: [-4, 25, 6.5, 0] } as const)[this.view as "seite" | "oben" | "strand"];
      const pos = new THREE.Vector3(p.x - line.x * back + spot.shoreDirX * beach, bodyY + up, p.z - line.z * back + spot.shoreDirZ * beach);
      // An upright phone shows little to the sides: the surfer stays in the middle there
      const lead = cam.aspect < 0.8 ? 0 : ahead;
      const look = new THREE.Vector3(p.x + line.x * lead, bodyY + 0.8, p.z + line.z * lead);
      this.settleCamera(pos, look, dt, 5);
      return;
    }

    // 3P follow camera: on the wave it stays on the beach side of the crest, so wall and lip fill the picture.
    // In the tube it ducks in behind the surfer.
    // Stay inside until the surfer is really out again, then slip through the lip quickly
    if (p.inBarrel) this.inside = true;
    else if (p.mode !== "surfing" || sample.distToPeel > 0.8 || sample.foam > 0.8) this.inside = false;
    this.tube += ((this.inside ? 1 : 0) - this.tube) * Math.min(1, dt * 6);
    this.onWave += ((p.mode === "surfing" && sample.onFace ? 1 : 0) - this.onWave) * Math.min(1, dt * 2.6);
    const lineX = spot.alongDirX * spot.peelDir;
    const lineZ = spot.alongDirZ * spot.peelDir;
    const aimX = lerp(fwdX, lineX, this.onWave * 0.72);
    const aimZ = lerp(fwdZ, lineZ, this.onWave * 0.72);
    const aim = Math.max(0.2, Math.hypot(aimX, aimZ));
    // The lip falls between a camera far behind and the surfer: the closer it gets, the more the view comes from the side
    const lead = clamp(sample.distToPeel, 0, 7);
    const dist = lerp(lerp(7.4, 2.4 + lead * 0.68, this.onWave), 3.9, this.tube);
    const height = lerp(lerp(3.2, 1.2, this.onWave), 0.75, this.tube);
    const beach = this.onWave * lerp(7.4 - lead * 0.45, 0.35, this.tube);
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

    this.settleCamera(desiredPos, desiredLook, dt, 6.5);
  }

  /** Apply the player's own zoom and angle, stay above the water and move there softly. */
  private settleCamera(pos: THREE.Vector3, look: THREE.Vector3, dt: number, speed: number): void {
    const host = this.host!;
    this.camFor()?.apply(pos, look, this.pivot, SURF_WATER_Y + 0.5);
    pos.y = Math.max(pos.y, host.sim.heightAt(pos.x, pos.z) + 0.55);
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
    const { spot, surf } = this.host!.sim;
    return `${spot.style.name} · ${(surf.height * 2.6).toFixed(1).replace(".", ",")} m`.toUpperCase();
  }

  private burstSpray(wx: number, wy: number, wz: number, count: number, power: number): void {
    // Many fine drops instead of a few big ones
    for (let i = 0; i < count * 3; i += 1) {
      const idx = this.sprayCursor;
      this.sprayCursor = (this.sprayCursor + 1) % BOARD_SPRAY_COUNT;
      const p3 = idx * 3;
      this.sprayPos[p3] = wx + (Math.random() - 0.5) * 0.45;
      this.sprayPos[p3 + 1] = wy + Math.random() * 0.2;
      this.sprayPos[p3 + 2] = wz + (Math.random() - 0.5) * 0.45;
      this.sprayVel[p3] = (Math.random() - 0.5) * power * 1.6;
      this.sprayVel[p3 + 1] = power * (0.65 + Math.random() * 0.6);
      this.sprayVel[p3 + 2] = (Math.random() - 0.5) * power * 1.6;
      this.sprayLife[idx] = 0.35 + Math.random() * 0.35;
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
    this.marks?.update(dt, host.sim, on ? g : null, p.x, p.z, host.camera);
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
    if (this.steersByPicture) {
      const quarter = (dx: number, dz: number): number => (Math.round(pictureAngle(cam, dx, dz) / (Math.PI / 2)) + 4) % 4;
      const sea = quarter(-spot.shoreDirX, -spot.shoreDirZ);
      const line = quarter(spot.alongDirX * spot.peelDir, spot.alongDirZ * spot.peelDir);
      words = ["", "", "", ""];
      words[sea] = surfing ? "Rauf" : "Meer";
      words[(sea + 2) % 4] = surfing ? "Runter" : "Strand";
      if (surfing && line % 2 !== sea % 2) {
        words[line] = "Schnell";
        words[(line + 2) % 4] = "Bremse";
      }
    } else if (surfing) {
      // Riding along the wall the sea is on one side of the board
      const right = pictureAngle(cam, -spot.shoreDirX, -spot.shoreDirZ) > 0;
      words = ["Schnell", right ? "Rauf" : "Runter", "Bremse", right ? "Runter" : "Rauf"];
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
            ? (p.air ? "AIR" : p.inBarrel ? "TUBE" : sample.inPocket ? "POCKET" : "SURFEN")
            : p.dive > 0.3 ? "UNTER WASSER" : sample.onFace ? "WELLE DA!" : "PADDELN";
      this.modeChipEl.textContent = label;
      this.modeChipEl.dataset.state = p.mode === "surfing" && sample.inPocket ? "pocket" : p.mode;
    }
    // White water rolls at the paddler: now is the moment to go under
    const incoming = p.mode === "paddling" && this.guide.phase === "dive" && this.guide.eta < 2.2;
    if (this.diveBtnEl) {
      this.diveBtnEl.hidden = p.mode === "wipeout";
      const label = p.mode === "surfing" ? "Bremsen" : "Duckdive";
      if (this.diveBtnEl.textContent !== label) this.diveBtnEl.textContent = label;
      this.diveBtnEl.dataset.now = incoming ? "on" : "off";
    }
    if (this.underEl) this.underEl.style.opacity = this.view === "ich" ? String(Math.round(p.dive * 80) / 100) : "0";
    if (this.spotEl && this.host) {
      const { spot, surf } = this.host.sim;
      const away = Math.hypot(spot.originX - p.x, spot.originZ - p.z);
      const text = away > spot.zoneLength * 0.9 ? `Welle ${Math.round(away / 10) * 10} m` : `${coastName(spot)} ${surfStars(surf.stars)}`;
      if (this.spotEl.textContent !== text) this.spotEl.textContent = text;
    }
    if (this.actionBtnEl) {
      const label = p.mode === "surfing" ? "Kick-out" : "Paddel-Boost";
      if (this.actionBtnEl.textContent !== label) this.actionBtnEl.textContent = label;
    }
    const up = this.takeoffBtnEl;
    if (up) {
      up.hidden = p.mode !== "paddling";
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
      '<div class="wb-bottom">',
      '  <div class="wb-stick-wrap">',
      '    <div class="wb-stick-base" data-role="stick" aria-label="Paddeln & Carven Joystick">',
      '      <i class="surf-stick-mark" data-role="mark" hidden></i>',
      ...["u", "r", "d", "l"].map((side) => `      <span class="wb-stick-lbl wb-lbl-${side}"></span>`),
      '      <div class="wb-stick-knob" data-role="knob"></div>',
      '    </div>',
      '    <span class="wb-hint">WASD Paddeln/Carven · Leertaste Take-off/Boost/Kick-out · Umschalt Duckdive/Bremsen · C Kamera, Ziehen/Mausrad Blick</span>',
      '  </div>',
      '  <div class="wb-trick-pad">',
      '    <button type="button" class="wb-trick-btn surf-dive-btn" data-act="dive">Duckdive</button>',
      '    <button type="button" class="wb-trick-btn surf-action-btn" data-act="action">Paddel-Boost</button>',
      '    <button type="button" class="wb-trick-btn wb-jump-btn surf-takeoff-btn" data-act="takeoff"><b>Take-off</b><i></i></button>',
      '  </div>',
      '</div>',
    ].join("");
    document.body.appendChild(hud);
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
    this.diveBtnEl = hud.querySelector('[data-act="dive"]');
    this.underEl = hud.querySelector('[data-role="under"]');
    this.spotEl = hud.querySelector('[data-role="spot"]');
    this.diveBtnEl?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.diveHeld = true;
    });
    for (const up of ["pointerup", "pointercancel", "pointerleave"]) this.diveBtnEl?.addEventListener(up, () => { this.diveHeld = false; });
    hud.querySelector('[data-act="near"]')?.addEventListener("click", () => this.camFor()?.zoomBy(1 / 1.22));
    hud.querySelector('[data-act="far"]')?.addEventListener("click", () => this.camFor()?.zoomBy(1.22));
    hud.querySelector('[data-act="exit"]')?.addEventListener("click", () => this.stop(true));
    hud.querySelector('[data-act="cam"]')?.addEventListener("click", () => this.toggleCamera());
    hud.querySelector('[data-act="spot"]')?.addEventListener("click", () => this.nextSpot());
    hud.querySelector('[data-act="lineup"]')?.addEventListener("click", () => this.warpToLineup());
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
      this.stickBaseEl.addEventListener("pointermove", this.onStickMove);
      this.stickBaseEl.addEventListener("pointerup", this.onStickUp);
      this.stickBaseEl.addEventListener("pointercancel", this.onStickUp);
    }
  }

  private unmountHud(): void {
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
    this.diveBtnEl = null;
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
      this.stickKnobEl.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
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
        if (p?.mode === "paddling" && (p.takeoffOpen || g.phase === "up" || (g.phase === "paddle" && g.eta < 0.7))) this.takeoffPressed = true;
        else this.actionPressed = true;
      }
      this.actionHeld = true;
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
      return;
    }
    if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyE") {
      this.diveHeld = false;
      return;
    }
    this.keys.delete(e.code);
  };
}
