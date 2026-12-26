/**
 * 0.210: Wellenreiten vor der Insel — Paddeln, Pop-up, Carving entlang brechender Wellen,
 * 3P/1P-Kamera, Bewohner-Avatar auf detailliertem 3D-Surfbrett, Gischt-Partikel & Mobil-HUD.
 *
 * Pure physics core (createSurfPhysicsState, stepSurfPhysics) is exported for headless unit tests.
 */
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

export type SurfModeState = "paddling" | "surfing" | "wipeout";

export interface SurfRideHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  city: CityState;
  sim: SurfWaveSim;
  /** All breaks of the island, for the spot button. */
  sims?: readonly SurfWaveSim[];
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
  inPocket: boolean;
  onFace: boolean;
  /** Optional event fired on this step for HUD callouts & SFX. */
  event: "" | "catch" | "pocket" | "cutback" | "kickout" | "wipeout" | "wave_end" | "barrel" | "barrel_exit" | "section";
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

    // Steering while prone on the board
    st.yaw = wrapAngle(st.yaw - steer * 2.35 * cdt);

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
    } else if (sample.foam > 0.45) {
      // Gentle whitewater push shoreward
      wavePushX = spot.shoreDirX * 2.4 * sample.foam;
      wavePushZ = spot.shoreDirZ * 2.4 * sample.foam;
    }

    const drag = Math.exp(-2.3 * cdt);
    st.vx = st.vx * drag + (fwdX * paddleThrust + wavePushX) * cdt * 2.4;
    st.vz = st.vz * drag + (fwdZ * paddleThrust + wavePushZ) * cdt * 2.4;

    const maxPaddleSpd = sample.onFace ? 9.5 : 5.6 * boostMul;
    const curSpd = Math.hypot(st.vx, st.vz);
    if (curSpd > maxPaddleSpd) {
      const s = maxPaddleSpd / curSpd;
      st.vx *= s;
      st.vz *= s;
    }
    st.speed = Math.hypot(st.vx, st.vz);

    if (Math.abs(throttle) > 0.08 || st.boostTimer > 0) {
      st.paddlePhase += cdt * (st.boostTimer > 0 ? 11.5 : 7.8);
    }

    // Check wave catch -> Pop-up into standing surfing!
    const canCatch =
      sample.onFace &&
      sample.waveIndex >= 0 &&
      sample.waveProgress < 0.88 &&
      shoreAlign > -0.25 &&
      (st.speed >= 3.75 || (input.actionPressed && sample.y > SURF_WATER_Y + 0.32));

    if (canCatch) {
      st.mode = "surfing";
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
      const launchSpd = Math.max(st.speed, 6.4);
      st.vx = Math.sin(st.yaw) * launchSpd;
      st.vz = Math.cos(st.yaw) * launchSpd;
      st.speed = launchSpd;
      st.event = "catch";
    }
  } else {
    // --- SURFING (standing on the board, carving along the peeling wave face!) ---
    st.rideTime += cdt;
    st.standBlend = lerp(st.standBlend, 1, Math.min(1, cdt * 7.5));

    // Kick-out over the back of the wave on Space/Action
    if (input.actionPressed && st.rideTime > 0.45) {
      st.mode = "paddling";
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
      const turnRate = 2.15 + Math.min(1, st.speed / 12) * 0.65;
      st.yaw = wrapAngle(st.yaw - steer * turnRate * cdt);
      const targetLean = clamp(steer * (0.48 + Math.min(0.32, st.speed * 0.03)), -0.78, 0.78);
      st.carveLean = lerp(st.carveLean, targetLean, Math.min(1, cdt * 9));

      const fwdX = Math.sin(st.yaw);
      const fwdZ = Math.cos(st.yaw);

      if (st.rideTime <= cdt * 1.5) st.trim = Math.max(5, Math.min(9, st.speed));
      // The wave sets the pace: next to the lip there is the most drive, far out on the shoulder it runs dry.
      // So letting go settles in the pocket, pumping beats a fast section and stalling lets the tube come over you.
      const peel = Math.max(3, Math.abs(sample.peelSpeed));
      const drive = lerp(1.2, 0.7, smooth01((sample.distToPeel + 1) / 13)) * (throttle > 0 ? 1 + 0.36 * throttle : 1 + 0.42 * throttle);
      const target = sample.onFace ? peel * drive : 2;
      // Down the face is fast, up the face costs speed
      const slope = -(sample.nx * fwdX + sample.nz * fwdZ);
      const carveDrag = Math.abs(steer) * 0.9;
      const pull = clamp(target - st.trim, -7, 7) * (sample.onFace ? 1.5 : 0.7);
      st.trim = clamp(st.trim + (pull + clamp(-slope, -0.7, 0.7) * 5 - carveDrag) * cdt, 1.6, 16);

      // The wave carries the board towards the beach: straight along the wall keeps its height.
      // Too far in front the push gets weaker, so the face catches up again.
      const push = !sample.onFace ? 0.35 : sample.relDepth > 0.3 ? 0.7 : lerp(1, 0.6, clamp((-sample.relDepth - 3.2) / 2.6, 0, 1));
      const carry = sample.waveIndex >= 0 ? sample.waveSpeed * push : 0;
      const grip = Math.min(1, cdt * 7.5);
      st.vx = lerp(st.vx, fwdX * st.trim + spot.shoreDirX * carry, grip);
      st.vz = lerp(st.vz, fwdZ * st.trim + spot.shoreDirZ * carry, grip);
      st.speed = Math.hypot(st.vx, st.vz);

      // Tube & Score accumulation
      st.inBarrel = sample.inBarrel;
      if (sample.onFace) {
        st.offWaveTimer = 0;
        const mult = sample.inBarrel ? 5 : sample.inPocket ? 2.4 : 1.0;
        st.rideScore += (12 + st.speed * 2.2) * mult * cdt;
        // Cutback / Lip-Carve detection: hard carve high on the wave face!
        if (Math.abs(steer) > 0.72 && st.speed > 6.5 && sample.y > SURF_WATER_Y + 0.95 && st.cutbackCooldown <= 0) {
          st.rideScore += 65;
          st.cutbackCooldown = 2.4;
          st.event = "cutback";
        } else if (!sample.inBarrel && sample.inPocket && st.rideTime > 1.0 && Math.floor(st.rideTime * 0.5) !== Math.floor((st.rideTime - cdt) * 0.5)) {
          st.event = "pocket";
        }
      } else {
        st.offWaveTimer += cdt;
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
      if (sample.foam > 0.85 && sample.distToPeel < -3.6) {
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
  const maxAlong = spot.zoneLength * 0.72;
  const maxDepth = spot.zoneDepth * 0.78;
  const clampedAlong = clamp(local.along, -maxAlong, maxAlong);
  const clampedDepth = clamp(local.depth, -maxDepth, maxDepth);
  const clampedW = sim.localToWorld(clampedAlong, clampedDepth);

  if (!isWaterAt || isWaterAt(clampedW.x, clampedW.z)) {
    st.x = clampedW.x;
    st.z = clampedW.z;
  } else {
    // Reached shallow beach — gently bounce offshore & drop to paddling
    st.vx = -spot.shoreDirX * 2.2;
    st.vz = -spot.shoreDirZ * 2.2;
    if (st.mode === "surfing") {
      st.mode = "paddling";
      st.score += Math.round(st.rideScore);
      st.rideScore = 0;
      st.event = "wave_end";
    }
  }

  const finalSample = sim.sampleSurface(st.x, st.z);
  st.y = finalSample.y;
  return finalSample;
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
  private camMode: "3p" | "1p" = "3p";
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

  // Input state
  private readonly keys = new Set<string>();
  private stickX = 0;
  private stickY = 0;
  private stickPointerId: number | null = null;
  private actionHeld = false;
  private actionPressed = false;
  private calloutTimer = 0;

  // HUD elements
  private hud: HTMLDivElement | null = null;
  private modeChipEl: HTMLElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private speedEl: HTMLElement | null = null;
  private calloutEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;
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
      camMode: this.camMode,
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

  start(host: SurfRideHost, initialCam: "3p" | "1p" = "3p"): void {
    if (this.active) this.stop(false);
    this.host = host;
    this.camMode = initialCam;
    this.camReady = false;
    this.keys.clear();
    this.stickX = 0;
    this.stickY = 0;
    this.actionHeld = false;
    this.actionPressed = false;

    this.phys = createSurfPhysicsState(host.sim.spot);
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
    host.scene.add(this.trail.mesh);

    document.body.classList.add("surf-mode");
    this.mountHud();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    unlockAudio();
    setAudioMode("normal");
    this.showCallout(host.sim.spot.style.name.toUpperCase() + " — RAUSPADDELN UND WELLE ERWISCHEN!");
    this.step(0.016);
  }

  stop(notifyExit = true): void {
    if (!this.host) return;
    const host = this.host;
    const exitX = this.phys?.x ?? host.sim.spot.originX;
    const exitZ = this.phys?.z ?? host.sim.spot.originZ;

    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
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

  toggleCamera(mode?: "3p" | "1p"): void {
    this.camMode = mode ?? (this.camMode === "3p" ? "1p" : "3p");
    this.camReady = false;
    if (this.camBtnEl) {
      this.camBtnEl.textContent = this.camMode === "3p" ? "1P-Sicht" : "3P-Sicht";
    }
    if (this.rig) {
      this.rig.avatar.visible = this.camMode === "3p";
    }
  }

  /** Paddle at the next reef of the island. */
  nextSpot(): void {
    const host = this.host;
    const sims = host?.sims;
    if (!host || !this.phys || !sims || sims.length < 2) return;
    host.sim = sims[(sims.indexOf(host.sim) + 1) % sims.length]!;
    const kept = this.phys;
    this.phys = { ...createSurfPhysicsState(host.sim.spot), score: kept.score + Math.round(kept.rideScore), waveCount: kept.waveCount };
    this.warpToLineup();
    this.showCallout("SPOT: " + host.sim.spot.style.name.toUpperCase());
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

    const isWaterAt = (wx: number, wz: number): boolean => {
      const c = worldToCell(host.city, wx, wz);
      if (!c || !inBounds(host.city, c.x, c.y)) return true;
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
      },
      cdt,
      isWaterAt,
    );
    this.actionPressed = false;

    // Handle physics events (callouts + spray bursts + cues)
    if (p.event === "catch") {
      this.showCallout("WELLE ERWISCHT — CARVE DIE WAND!");
      this.burstSpray(p.x, p.y + 0.15, p.z, 10, 2.4);
      playSfx("click");
    } else if (p.event === "cutback") {
      this.showCallout("LIP-CARVE! +65");
      this.burstSpray(p.x, p.y + 0.25, p.z, 14, 3.2);
      playSfx("cash");
    } else if (p.event === "pocket") {
      this.showCallout("IN DER POCKET ×2.4");
    } else if (p.event === "barrel") {
      this.showCallout("DU BIST IN DER RÖHRE! ×5");
      playSfx("whoosh");
    } else if (p.event === "barrel_exit") {
      this.showCallout("RAUS AUS DER RÖHRE — STARK!");
      this.burstSpray(p.x, p.y + 0.4, p.z, 34, 3.6);
      playSfx("cash");
    } else if (p.event === "section") {
      const text = ({ takeoff: "", wall: "OFFENE WAND — ZIEH DEINE TURNS!", barrel: "RÖHRE KOMMT — BLEIB NAH AN DER LIPPE!", bowl: "LETZTER ABSCHNITT — EIN TURN GEHT NOCH!" } as Record<SurfSectionKind, string>)[p.section];
      if (text) this.showCallout(text);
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
    if (p.mode === "surfing" && Math.abs(steer) > 0.35 && p.speed > 4.5) {
      this.burstSpray(p.x, p.y + 0.1, p.z, 4, 1.8 + Math.abs(steer) * 1.8);
    }

    this.updateRigPose(p, sample, cdt);
    this.updateSpray(cdt);
    this.trail?.update(cdt, p.x, p.z, p.speed > 2 && p.mode !== "wipeout", clamp(Math.abs(p.carveLean) * 1.6, 0, 1), (x, z) => host.sim.heightAt(x, z),
      p.mode === "surfing" && sample.onFace ? { x: host.sim.spot.shoreDirX * sample.waveSpeed * 0.86, z: host.sim.spot.shoreDirZ * sample.waveSpeed * 0.86, life: 1.15 } : undefined);
    this.updateCamera(p, sample, cdt);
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
      clamp(surfPitch, -0.68, 0.68) + (p.mode === "paddling" ? -0.06 : 0.04),
      0,
      clamp(surfRoll - p.carveLean * 0.55 + wipeSpin, -0.95, 0.95),
    );

    // Smoothly blend resident avatar between prone paddling (standBlend=0) and surf stance (standBlend=1)
    const sb = p.standBlend;
    const avatar = rig.avatar;
    avatar.visible = this.camMode === "3p";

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
      airborne: false,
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

    if (this.camMode === "1p") {
      // Surfer-eye view right over the surfboard nose!
      const eyeH = lerp(0.55, 1.48, p.standBlend);
      const desiredPos = new THREE.Vector3(
        p.x + fwdX * 0.18,
        p.y + eyeH,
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
    const dist = lerp(lerp(7.4, 2.4 + lead * 0.68, this.onWave), 4.6, this.tube);
    const height = lerp(lerp(3.2, 1.2, this.onWave), 0.75, this.tube);
    const beach = this.onWave * lerp(7.4 - lead * 0.45, 0.35, this.tube);
    const camX = p.x - (aimX / aim) * dist + spot.shoreDirX * beach;
    const camZ = p.z - (aimZ / aim) * dist + spot.shoreDirZ * beach;
    const floor = this.host!.sim.heightAt(camX, camZ) + lerp(1.1, 0.55, this.tube);
    const desiredPos = new THREE.Vector3(camX, Math.max(floor, p.y + height), camZ);
    const ahead = lerp(lerp(4.5, 2.6, this.onWave), 6.5, this.tube);
    const desiredLook = new THREE.Vector3(
      p.x + (aimX / aim) * ahead - spot.shoreDirX * this.onWave * 0.9,
      p.y + lerp(0.9, 1.35, this.onWave),
      p.z + (aimZ / aim) * ahead - spot.shoreDirZ * this.onWave * 0.9,
    );

    if (!this.camReady) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camReady = true;
    } else {
      const k = Math.min(1, dt * 6.5);
      this.camPos.lerp(desiredPos, k);
      this.camLook.lerp(desiredLook, k * 1.2);
    }
    cam.position.copy(this.camPos);
    cam.lookAt(this.camLook);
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
            ? (p.inBarrel ? "RÖHRE" : sample.inPocket ? "POCKET" : "SURFEN")
            : (sample.onFace ? "WELLE DA!" : "PADDELN");
      this.modeChipEl.textContent = label;
      this.modeChipEl.dataset.state = p.mode === "surfing" && sample.inPocket ? "pocket" : p.mode;
    }
    if (this.actionBtnEl) {
      this.actionBtnEl.textContent =
        p.mode === "surfing"
          ? "Kick-out"
          : sample.onFace
            ? "Aufstehen!"
            : "Paddel-Boost";
    }
  }

  private mountHud(): void {
    this.unmountHud();
    const hud = document.createElement("div");
    hud.id = "surf-hud";
    hud.className = "wakeboard-hud surf-hud";
    const camLabel = this.camMode === "3p" ? "1P-Sicht" : "3P-Sicht";
    hud.innerHTML = [
      '<div class="wb-top">',
      '  <div class="wb-badge">',
      '    <span class="wb-title">SURFEN</span>',
      '    <span class="wb-stat wb-score" data-role="score">0 Pkt</span>',
      '    <span class="wb-stat" data-role="speed">0 km/h</span>',
      '    <span class="wb-chip" data-role="mode">PADDELN</span>',
      '  </div>',
      '  <div class="wb-actions">',
      '    <button type="button" class="wb-btn" data-act="spot"' + ((this.host?.sims?.length ?? 0) > 1 ? "" : " hidden") + '>Nächster Spot</button>',
      '    <button type="button" class="wb-btn" data-act="lineup">Lineup</button>',
      '    <button type="button" class="wb-btn" data-act="cam">' + camLabel + '</button>',
      '    <button type="button" class="wb-btn wb-btn-exit" data-act="exit">Beenden</button>',
      '  </div>',
      '</div>',
      '<div class="wb-callout" data-role="callout" aria-live="polite"></div>',
      '<div class="wb-bottom">',
      '  <div class="wb-stick-wrap">',
      '    <div class="wb-stick-base" data-role="stick" aria-label="Paddeln & Carven Joystick">',
      '      <span class="wb-stick-lbl wb-lbl-l">L</span>',
      '      <span class="wb-stick-lbl wb-lbl-r">R</span>',
      '      <span class="wb-stick-lbl wb-lbl-u">VOR</span>',
      '      <span class="wb-stick-lbl wb-lbl-d">ZUR</span>',
      '      <div class="wb-stick-knob" data-role="knob"></div>',
      '    </div>',
      '    <span class="wb-hint">WASD Paddeln/Carven · Leertaste Boost/Aufstehen/Kick-out · V/C Sicht</span>',
      '  </div>',
      '  <div class="wb-trick-pad">',
      '    <button type="button" class="wb-trick-btn wb-jump-btn surf-action-btn" data-act="action">Paddel-Boost</button>',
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

    hud.querySelector('[data-act="exit"]')?.addEventListener("click", () => this.stop(true));
    hud.querySelector('[data-act="cam"]')?.addEventListener("click", () => this.toggleCamera());
    hud.querySelector('[data-act="spot"]')?.addEventListener("click", () => this.nextSpot());
    hud.querySelector('[data-act="lineup"]')?.addEventListener("click", () => this.warpToLineup());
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
      if (!this.actionHeld) this.actionPressed = true;
      this.actionHeld = true;
      return;
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === "Space") {
      this.actionHeld = false;
      return;
    }
    this.keys.delete(e.code);
  };
}
