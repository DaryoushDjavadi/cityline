/** 0.207: Interactive 3D Snowboard Mode (1P & 3P) — authentic downhill carving, snow spray, Funpark Kickers/Rails/Boxes/Pipes, Tricks & Combos, optional skippable Sessellift ride, WebAudio & Multiplayer pose broadcast. */

import { uploadUsed } from "../render/instanceUpload.ts";
import * as THREE from "three";
import { disposeObject3D } from "../render/dispose3d.ts";
import {
  CELL_SIZE,
  ServiceKind,
  collectFunparkObstacles,
  computeSkiRunRoute,
  formatSnowDepth,
  activeSnowCannonSprays,
  cellIndex,
  cellToWorld,
  inBounds,
  isWater,
  localSnowDepthMeters,
  worldToCell,
  type SnowCannonSpray,
  sampleLiveTerrainHeight,
  snowVisualLiftAt,
  type CityState,
  type FunparkObstacle,
  type SkiRunRoute,
  type SnowboardPosePayload,
} from "../../../shared/src/index.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { SNOW_RIDER, SNOW_RIDER_SCALE, addWinterGearToRig, makeWinterAvatarConfig } from "../render/skiResortLayer.ts";
import { LIFT_BOARD_Y, LIFT_BOARD_Z, RiderAnimator } from "../render/riderRig.ts";
import { SnowTrack, buildSnowJumps, planSnowJumps, restBoard, snowJumpHeight, type SnowJump } from "./snowTerrain.ts";
import { BoardSpin, judgeSpinLanding, spinLabel, spinPoints } from "./boardSpin.ts";
import { PowderCloud, splashLensSnow } from "./powder.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { playSfx, updateSnowboardAudio } from "../audio/sfx.ts";

export type SnowboardTrickKind = "spin360" | "grab" | "backflip";
export type SnowboardCamMode = "3p" | "1p";

export interface SnowboardRideState {
  active: boolean;
  ridingLift: boolean;
  camMode: SnowboardCamMode;
  speedKmh: number;
  snowDepthCm: number;
  airborne: boolean;
  grinding: boolean;
  score: number;
  combo: number;
  activeTrick: string;
  tricksLanded: number;
  grindsDone: number;
  x: number;
  y: number;
  z: number;
}

export interface SnowboardStartOpts {
  avatar?: AvatarConfig;
  playerName?: string;
  playerId?: string;
  rideLift?: boolean;
  onPose?: (pose: SnowboardPosePayload) => void;
  /** The rider stepped off the board here; without it the mode just ends. */
  onDismount?: (x: number, z: number, yaw: number, swam?: boolean) => void;
  onStop?: () => void;
}

interface SprayParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  spark: boolean;
  dirt?: boolean;
}

const MAX_SPRAY = 260;
/** Seconds from the fall until the rider is back on the board. */
const CRASH_SEC = 1.9;
/** Tumbling, lying in the snow, then getting up (shares of CRASH_SEC). */
const CRASH_ROLL = 0.5;
const CRASH_LIE = 0.72;
/** Free dry ground closest to a place in the water, a step in from the edge, and the way inland (0 = +Z). */
export function nearestShore(city: CityState, x: number, z: number, reach = 14): { x: number; z: number; inland: number } | null {
  const from = worldToCell(city, x, z);
  if (!from) return null;
  let best: { x: number; z: number; inland: number } | null = null;
  let bestD = Infinity;
  for (let r = 0; r <= reach; r += 1) {
    // Everything further out is farther away than what was already found
    if (best && (r - 1) * CELL_SIZE > bestD) break;
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : Math.max(1, r * 2)) {
        const cx = from.x + dx;
        const cy = from.y + dy;
        if (!inBounds(city, cx, cy)) continue;
        const i = cellIndex(city, cx, cy);
        if (isWater(city, i) || city.levels[i] || city.services[i]) continue;
        const at = cellToWorld(city, cx, cy);
        const d = Math.hypot(at.x - x, at.z - z);
        if (d >= bestD) continue;
        bestD = d;
        const out = Math.min(2.2, d);
        const k = d > 0.01 ? out / d : 0;
        best = { x: at.x + (x - at.x) * k, z: at.z + (z - at.z) * k, inland: Math.atan2(at.x - x, at.z - z) };
      }
    }
  }
  return best;
}

/** Seconds from the splash until the rider climbs out at the coast. */
const SINK_SEC = 2.6;
/** Below this speed the rider can step off (world units per second). */
const DISMOUNT_SPEED = 2.6;
/** Half the board length in world units (nose to centre). */
const BOARD_HALF = 1.18;
const GRAVITY = 21.5;

export class SnowboardRide {
  active = false;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private city: CityState | null = null;
  private route: SkiRunRoute | null = null;
  private obstacles: FunparkObstacle[] = [];
  private opts: SnowboardStartOpts = {};

  private readonly root = new THREE.Group();
  private riderGroup: THREE.Group | null = null;
  private avatarRig: THREE.Group | null = null;
  private boardMeshGroup: THREE.Group | null = null;
  private liftChairGroup: THREE.Group | null = null;
  private boardPivot = new THREE.Group();

  private sprayMesh: THREE.InstancedMesh | null = null;
  private readonly sprayPool: SprayParticle[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly sparkColor = new THREE.Color(0xffcc44);
  private readonly dirtColor = new THREE.Color(0x634b35);
  private readonly snowColor = new THREE.Color(0xf7fbff);

  // Physics state
  private x = 0;
  private y = 0;
  private z = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0;
  private speed = 0;
  private carveRoll = 0;
  private slopePitch = 0;
  private airborne = false;
  private airTime = 0;

  // Chairlift ride-up state
  private ridingLift = false;
  private liftProgress = 0;

  // Grind state
  private grinding = false;
  private grindObs: FunparkObstacle | null = null;
  private grindDir = 1;
  private grindCooldown = 0;
  private grindTime = 0;
  private grindsDone = 0;

  // Trick & Combo state
  private trickKind: SnowboardTrickKind | null = null;
  private trickTimer = 0;
  private trickDuration = 0.72;
  private readonly spin = new BoardSpin();
  /** Half turns the rider stands turned after landing (switch riding). */
  private stanceYaw = 0;
  /** Left-over angle after a landing, eases to zero instead of jumping. */
  private settleYaw = 0;
  private crashTimer = 0;
  private crashDir = 1;
  private bankRoll = 0;
  /** > 0 while the board goes down in the water. */
  private sinkTimer = 0;
  private sinkFrom = 0;
  /** Last place with enough snow under the board. */
  private safe = { x: 0, z: 0 };
  private sprays: SnowCannonSpray[] = [];
  private cityScan = 0;
  private jumps: SnowJump[] = [];
  private jumpGroup: THREE.Group | null = null;
  private track: SnowTrack | null = null;
  /** How fast the ground carries the rider up or down. */
  private groundVy = 0;
  private turnSide = 0;
  private turnHeld = 0;
  private turnChain = 0;
  private turnGap = 0;
  private topSpeed = 0;
  private runDone = false;
  private camRoll = 0;
  private camShake = 0;
  private readonly heightAt = (x: number, z: number): number =>
    this.city ? sampleLiveTerrainHeight(this.city, x, z) + snowVisualLiftAt(this.city, x, z, this.sprays) + snowJumpHeight(this.jumps, x, z) : 0;
  private rider: RiderAnimator | null = null;
  private powder: PowderCloud | null = null;
  private trickFlipPitch = 0;
  private trickLabel = "";
  private calloutText = "";
  private calloutTimer = 0;
  private score = 0;
  private pendingPoints = 0;
  private combo = 0;
  private tricksLanded = 0;
  private snowDepthCm = 68;
  private noSnowHintCooldown = 0;

  // Camera
  private camMode: SnowboardCamMode = "3p";
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly tmpCamTarget = new THREE.Vector3();
  private readonly tmpLookTarget = new THREE.Vector3();
  private camInit = false;

  // Input state
  private readonly keys = new Set<string>();
  private stickSteer = 0;
  private stickThrottle = 0;
  private scriptSteer: number | null = null;
  private scriptThrottle: number | null = null;
  private lastPoseEmitMs = 0;
  private lookSeed = 7;

  // DOM HUD
  private hudEl: HTMLDivElement | null = null;
  private speedValEl: HTMLElement | null = null;
  private noSnowEl: HTMLElement | null = null;
  private noSnowTextEl: HTMLElement | null = null;
  private offBtnEl: HTMLElement | null = null;
  private snowValEl: HTMLElement | null = null;
  private scoreValEl: HTMLElement | null = null;
  private comboValEl: HTMLElement | null = null;
  private calloutEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;
  private skipLiftBtnEl: HTMLButtonElement | null = null;
  private stickKnobEl: HTMLElement | null = null;
  private stickPointerId: number | null = null;

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!this.active) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const k = e.code;
    if (k === "Escape") {
      e.preventDefault();
      this.stop(true);
      return;
    }
    if (k === "KeyC") {
      e.preventDefault();
      this.toggleCamera();
      return;
    }
    if (k === "KeyR") {
      e.preventDefault();
      this.resetToSummit();
      return;
    }
    if (k === "Space") {
      e.preventDefault();
      if (this.ridingLift) this.skipLift();
      else this.triggerJump();
      return;
    }
    if (k === "KeyF") {
      e.preventDefault();
      if (!e.repeat) this.dismount();
      return;
    }
    if (k === "KeyQ") {
      e.preventDefault();
      if (!e.repeat) this.setSpinHeld(true);
      return;
    }
    if (k === "KeyE") {
      e.preventDefault();
      this.triggerTrick("grab");
      return;
    }
    if (k === "KeyF") {
      e.preventDefault();
      this.triggerTrick("backflip");
      return;
    }
    this.keys.add(k);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === "KeyQ") this.setSpinHeld(false);
  };

  /** Losing the window must not leave keys or the spin stuck. */
  private readonly onBlur = () => {
    this.keys.clear();
    this.setSpinHeld(false);
  };

  get state(): SnowboardRideState {
    return {
      active: this.active,
      ridingLift: this.ridingLift,
      camMode: this.camMode,
      speedKmh: Math.round(this.speed * 3.2),
      snowDepthCm: Math.round(this.snowDepthCm),
      airborne: this.airborne,
      grinding: this.grinding,
      score: Math.round(this.score),
      combo: this.combo,
      activeTrick: this.trickLabel || this.calloutText,
      tricksLanded: this.tricksLanded,
      grindsDone: this.grindsDone,
      x: this.x,
      y: this.y,
      z: this.z,
    };
  }

  start(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    city: CityState,
    anchorCell: number,
    opts: SnowboardStartOpts = {},
  ): void {
    if (this.active) this.stop(false);
    this.cityScan = 0;
    this.sprays = activeSnowCannonSprays(city);
    this.scene = scene;
    this.camera = camera;
    this.city = city;
    this.opts = opts;
    this.route = computeSkiRunRoute(city, anchorCell);
    this.obstacles = collectFunparkObstacles(city);
    this.active = true;
    this.camMode = "3p";
    this.camInit = false;
    this.score = 0;
    this.pendingPoints = 0;
    this.combo = 0;
    this.tricksLanded = 0;
    this.grindsDone = 0;
    this.trickKind = null;
    this.trickLabel = "";
    this.calloutText = "";
    this.calloutTimer = 0;
    this.scriptSteer = null;
    this.scriptThrottle = null;
    this.stickSteer = 0;
    this.stickThrottle = 0;
    this.keys.clear();

    // Build player snowboarder rig using the polished resident buildAvatarRig!
    const baseAvatar = opts.avatar
      ? { ...opts.avatar, shirtStyle: "jacket" as const, accessory: opts.avatar.accessory === "none" ? ("beanie" as const) : opts.avatar.accessory }
      : makeWinterAvatarConfig(anchorCell + 19);
    this.lookSeed = (baseAvatar.skin + baseAvatar.shirtColor * 7 + baseAvatar.hairColor * 13) | 1;

    this.boardPivot = new THREE.Group();
    const avatarRig = buildAvatarRig(baseAvatar, { articulated: true });
    this.avatarRig = avatarRig;
    this.riderGroup = addWinterGearToRig(avatarRig, 0xd9452c, true);
    this.boardMeshGroup = (this.riderGroup.children[0] as THREE.Group) ?? null;
    this.riderGroup.scale.setScalar(SNOW_RIDER_SCALE);
    this.rider = new RiderAnimator(avatarRig, SNOW_RIDER);
    this.boardPivot.add(this.riderGroup);

    // 0.211: Detailed chairlift seat around the seated player during uphill lift rides
    const chairGrp = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.48, metalness: 0.45 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x213f33, roughness: 0.62 });
    const barMat = new THREE.MeshStandardMaterial({ color: 0xd9452c, roughness: 0.5 });
    // Overhead hanger arm reaching up to the cable at y = +2.35
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.95, 8), steelMat);
    hanger.position.set(0, 1.55, -0.22);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.48), steelMat);
    grip.position.set(0, 2.52, -0.22);
    const topArm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.09), steelMat);
    topArm.position.set(0, 0.62, -0.28);
    // Padded 2-seater bench & backrest
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 0.82), padMat);
    seat.position.set(0, 0.52, 0.08);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.92, 0.14), padMat);
    backrest.position.set(0, 1.02, -0.32);
    // Side armrests
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.72), steelMat);
    armL.position.set(-0.88, 0.72, 0.06);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.72), steelMat);
    armR.position.set(0.88, 0.72, 0.06);
    // Lowered safety bar across lap
    const safetyBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.78, 8), barMat);
    safetyBar.rotation.z = Math.PI / 2;
    safetyBar.position.set(0, 1.06, 0.48);
    const barDropL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), steelMat);
    barDropL.position.set(-0.84, 1.28, 0.26);
    barDropL.rotation.x = 0.72;
    const barDropR = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), steelMat);
    barDropR.position.set(0.84, 1.28, 0.26);
    barDropR.rotation.x = 0.72;
    chairGrp.add(hanger, grip, topArm, seat, backrest, armL, armR, safetyBar, barDropL, barDropR);
    chairGrp.visible = false;
    this.liftChairGroup = chairGrp;

    this.root.clear();
    this.root.add(this.boardPivot, chairGrp);

    // Snow-spray & rail-grind spark particle pool
    this.powder = new PowderCloud(scene);
    this.jumps = planSnowJumps(city, this.route, this.obstacles);
    this.jumpGroup = buildSnowJumps(city, this.jumps);
    this.track = new SnowTrack();
    scene.add(this.jumpGroup, this.track.mesh);
    const geo = new THREE.IcosahedronGeometry(0.15, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.sprayMesh = new THREE.InstancedMesh(geo, mat, MAX_SPRAY);
    this.sprayMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPRAY * 3), 3);
    this.sprayMesh.count = MAX_SPRAY;
    this.sprayMesh.frustumCulled = false;
    this.sprayMesh.renderOrder = 7;
    this.sprayPool.length = 0;
    for (let i = 0; i < MAX_SPRAY; i += 1) {
      this.sprayPool.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, age: 1, maxAge: 0.6, scale: 0.4, spark: false });
      this.dummy.position.set(0, -99, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
      this.sprayMesh.setColorAt(i, this.snowColor);
    }
    uploadUsed(this.sprayMesh.instanceMatrix, this.sprayMesh.count);
    uploadUsed(this.sprayMesh.instanceColor!, this.sprayMesh.count);
    scene.add(this.root, this.sprayMesh);

    if (opts.rideLift) {
      this.ridingLift = true;
      this.liftProgress = 0.04;
      this.applySeatedLiftPose(true);
      this.x = this.route.valley.x;
      this.z = this.route.valley.z;
      this.y = this.route.valley.y + 3.2;
      this.yaw = this.route.upYaw;
      this.showCallout("SESSELLIFT ZUM GIPFEL");
    } else {
      this.resetToSummit();
    }

    document.body.classList.add("snowboard-active");
    this.mountHud();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    playSfx("click");
  }

  resetToSummit(): void {
    if (!this.route || !this.city) return;
    this.ridingLift = false;
    this.applySeatedLiftPose(false);
    this.grinding = false;
    this.grindObs = null;
    this.airborne = false;
    this.airTime = 0;
    this.trickKind = null;
    this.spin.reset();
    this.stanceYaw = 0;
    this.settleYaw = 0;
    this.crashTimer = 0;
    this.sinkTimer = 0;
    this.rider?.reset();
    this.trickFlipPitch = 0;
    this.trickLabel = "";
    this.pendingPoints = 0;
    this.combo = 0;

    // Place rider slightly beside the summit station on the marked piste corridor facing downhill
    const perpX = Math.cos(this.route.upYaw);
    const perpZ = -Math.sin(this.route.upYaw);
    this.x = this.route.summit.x + perpX * 12;
    this.z = this.route.summit.z + perpZ * 12;
    this.y = this.heightAt(this.x, this.z);
    this.safe = { x: this.x, z: this.z };
    this.yaw = this.route.downYaw;
    this.speed = 11;
    this.vx = Math.sin(this.yaw) * this.speed;
    this.vz = Math.cos(this.yaw) * this.speed;
    this.vy = 0;
    this.groundVy = 0;
    this.turnChain = 0;
    this.topSpeed = 0;
    this.runDone = false;
    this.track?.clear();
    this.carveRoll = 0;
    this.camInit = false;
    this.showCallout("DROP-IN AM GIPFEL!");
    if (this.skipLiftBtnEl) this.skipLiftBtnEl.hidden = true;
  }

  /** Pose the resident avatar properly seated inside the chairlift seat (or restore standing stance). */
  private applySeatedLiftPose(seated: boolean): void {
    if (this.liftChairGroup) this.liftChairGroup.visible = seated;
    const rig = this.avatarRig;
    const board = this.boardMeshGroup;
    if (!rig) return;
    if (seated) {
      // Face straight uphill (+Z), hips resting on bench (bench top y=0.60, hip y=0.56*1.38)
      rig.rotation.set(0, 0, 0);
      rig.position.set(0, -0.06, 0.12);
      // Snowboard hangs crosswise from both boots
      if (board) {
        board.position.set(0, -0.06 + LIFT_BOARD_Y, 0.12 + LIFT_BOARD_Z);
        board.rotation.set(0, Math.PI * 0.5, 0);
      }
    } else {
      // Restore authentic sideways snowboarding stance
      rig.rotation.set(0, Math.PI * 0.5, 0);
      rig.position.set(0, 0.06, 0);
      if (board) {
        board.position.set(0, 0, 0);
        board.rotation.set(0, 0, 0);
      }
    }
  }

  skipLift(): void {
    if (!this.ridingLift) return;
    this.resetToSummit();
  }

  toggleCamera(mode?: SnowboardCamMode): void {
    this.camMode = mode ?? (this.camMode === "3p" ? "1p" : "3p");
    if (this.riderGroup) this.riderGroup.visible = this.camMode === "3p";
    if (this.camBtnEl) this.camBtnEl.textContent = this.camMode === "3p" ? "1P-Sicht" : "3P-Sicht";
  }

  setScriptInput(steer: number | null, throttle: number | null = null): void {
    this.scriptSteer = steer === null ? null : Math.max(-1, Math.min(1, steer));
    this.scriptThrottle = throttle === null ? null : Math.max(-1, Math.min(1, throttle));
  }

  triggerJump(): boolean {
    if (!this.active || this.ridingLift || this.crashTimer > 0 || this.sinkTimer > 0) return false;
    if (this.grinding) {
      // Pop off rail/box with bonus!
      this.finishGrind(true);
      this.vy = 10.2;
      this.airborne = true;
      this.airTime = 0;
      playSfx("click");
      return true;
    }
    if (this.airborne) return false;
    this.vy = 9.4 + Math.min(3.5, this.speed * 0.14);
    this.airborne = true;
    this.airTime = 0;
    this.pendingPoints += 60;
    this.combo = Math.max(1, this.combo);
    this.showCallout("OLLIE!");
    playSfx("click");
    return true;
  }

  /** Leave snow or rail so a trick can start. */
  private popForTrick(): void {
    if (this.grinding) {
      this.finishGrind(true);
      this.vy = 10.5;
    } else if (!this.airborne) {
      this.vy = 10.4;
    } else {
      return;
    }
    this.airborne = true;
    this.airTime = 0;
  }

  /** Free spin: turns as long as it is held, no upper limit. Letting go stops it. */
  setSpinHeld(held: boolean): void {
    if (!held) {
      this.spin.release();
      return;
    }
    if (!this.active || this.ridingLift || this.crashTimer > 0 || this.sinkTimer > 0 || this.spin.held) return;
    this.startSpin(null);
  }

  private startSpin(autoStop: number | null): void {
    this.popForTrick();
    if (Math.abs(this.spin.angle) < 0.05) this.combo += 1;
    const steer = this.scriptSteer ?? (this.stickSteer || (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0));
    this.spin.press(Math.abs(steer) > 0.15 ? steer : 0, autoStop);
    this.trickLabel = "SPIN";
    playSfx("click");
  }

  triggerTrick(kind: SnowboardTrickKind): boolean {
    if (!this.active || this.ridingLift || this.crashTimer > 0 || this.sinkTimer > 0) return false;
    if (kind === "spin360") {
      if (this.spin.held) return false;
      this.startSpin(Math.abs(this.spin.angle) + Math.PI * 2);
      return true;
    }
    if (this.trickKind && this.trickTimer < this.trickDuration * 0.65) return false;
    // Allow triggering a trick right off a quick hop if on snow!
    this.popForTrick();
    this.trickKind = kind;
    this.trickTimer = 0;
    this.trickDuration = kind === "grab" ? 0.62 : 0.74;
    this.combo += 1;
    if (kind === "grab") {
      this.trickLabel = "INDY GRAB";
      this.pendingPoints += 180;
    } else {
      this.trickLabel = "BACKFLIP";
      this.pendingPoints += 320;
    }
    this.showCallout(this.trickLabel);
    playSfx("click");
    return true;
  }

  /** Slow enough (or stuck on grass): step off the board and walk on from here. */
  private get canDismount(): boolean {
    return this.active && !this.ridingLift && !this.airborne && !this.grinding && this.crashTimer <= 0 && this.sinkTimer <= 0 && this.speed <= DISMOUNT_SPEED;
  }

  dismount(): boolean {
    if (!this.canDismount) {
      if (this.active && !this.ridingLift && this.sinkTimer <= 0) this.showCallout("Zum Absteigen erst abbremsen");
      return false;
    }
    const at = { x: this.x, z: this.z, yaw: this.yaw };
    const go = this.opts.onDismount;
    this.stop(!go);
    go?.(at.x, at.z, at.yaw);
    return true;
  }

  private overWater(x = this.x, z = this.z): boolean {
    if (!this.city) return false;
    const cell = worldToCell(this.city, x, z);
    return cell !== null && isWater(this.city, cellIndex(this.city, cell.x, cell.y));
  }

  /** A snowboard does not float: it goes down, the rider swims ashore and walks on from there. */
  private sink(): void {
    this.sinkTimer = SINK_SEC;
    this.sinkFrom = Math.max(this.y, -0.14);
    this.airborne = false;
    this.spin.reset();
    this.settleYaw = 0;
    this.trickKind = null;
    this.trickFlipPitch = 0;
    this.pendingPoints = 0;
    this.combo = 0;
    this.turnChain = 0;
    this.trickLabel = "";
    this.vy = 0;
    this.showCallout("PLATSCH! Ein Snowboard schwimmt nicht");
    this.calloutTimer = SINK_SEC;
    this.powder?.burst(this.x, this.sinkFrom + 0.2, this.z, this.vx * 0.3, this.vz * 0.3, 40, 5.2);
    playSfx("splash");
  }

  private stepSinking(dt: number): void {
    this.sinkTimer -= dt;
    const k = Math.min(1, 1 - this.sinkTimer / SINK_SEC);
    this.speed *= Math.exp(-dt * 3.4);
    this.vx *= Math.exp(-dt * 3.4);
    this.vz *= Math.exp(-dt * 3.4);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    // Bob once, then down
    this.y = this.sinkFrom - 3.4 * Math.max(0, k - 0.12) ** 1.4 + Math.sin(k * Math.PI * 5) * 0.12 * (1 - k);
    this.slopePitch += (-0.55 - this.slopePitch) * Math.min(1, dt * 2.4);
    this.carveRoll += (0.3 - this.carveRoll) * Math.min(1, dt * 2);
    if (Math.random() < 0.3 * (1 - k)) this.powder?.burst(this.x, this.sinkFrom + 0.05, this.z, 0, 0, 1, 1.4);
    if (this.sinkTimer > 0) return;
    this.sinkTimer = 0;
    const shore = this.city && this.opts.onDismount ? nearestShore(this.city, this.x, this.z) : null;
    if (shore) {
      const go = this.opts.onDismount!;
      this.stop(false);
      go(shore.x, shore.z, shore.inland, true);
      return;
    }
    this.x = this.safe.x;
    this.z = this.safe.z;
    this.y = this.heightAt(this.x, this.z);
    this.yaw = this.route?.downYaw ?? this.yaw;
    this.speed = 0;
    this.vx = 0;
    this.vz = 0;
    this.groundVy = 0;
    this.slopePitch = 0;
    this.carveRoll = 0;
    this.camInit = false;
    this.rider?.reset();
    this.track?.clear();
    this.showCallout("ZURÜCK AUF DEM SCHNEE");
  }

  private crash(): void {
    this.crashTimer = CRASH_SEC;
    this.crashDir = Math.sign(this.spin.rate || this.spin.angle || 1);
    this.spin.reset();
    this.settleYaw = 0;
    this.trickKind = null;
    this.trickFlipPitch = 0;
    this.pendingPoints = 0;
    this.combo = 0;
    this.trickLabel = "STURZ";
    this.showCallout("STURZ!");
    this.powder?.burst(this.x, this.y + 0.3, this.z, this.vx * 0.5, this.vz * 0.5, 34, 4.6);
    this.emitSpray(40, false);
    splashLensSnow(this.camMode === "1p" ? 1 : 0.55);
    playSfx("whoosh");
  }

  /** Touch down: straight board = clean, across = fall. */
  private land(hit = 0): void {
    const flipMid = this.trickKind === "backflip" && this.trickTimer / this.trickDuration > 0.2 && this.trickTimer / this.trickDuration < 0.8;
    const spun = Math.abs(this.spin.angle) > 0.05;
    const result = judgeSpinLanding(this.spin.angle);
    const air = this.airTime;
    this.trickKind = null;
    this.trickFlipPitch = 0;
    if (flipMid || (spun && result.grade === "crash")) {
      this.crash();
      return;
    }
    if (spun) {
      if (result.flipped) this.stanceYaw = this.stanceYaw > 0.1 ? 0 : Math.PI;
      this.settleYaw = result.rest;
      this.pendingPoints += spinPoints(result.halfTurns);
      if (result.grade === "shaky") {
        this.pendingPoints = Math.round(this.pendingPoints * 0.5);
        this.speed *= 0.62;
      }
    }
    this.spin.reset();
    this.trickLabel = "";
    const soft = hit < 9;
    if (air > 0.55) {
      this.pendingPoints += Math.round(air * 110);
      // Steep landing keeps the speed, flat landing costs some
      this.speed = Math.max(5, this.speed + (soft ? 2.6 : -Math.min(7, (hit - 9) * 0.55)));
      this.camShake = Math.max(this.camShake, Math.min(1, hit / 22));
    }
    const depth = this.snowDepthCm / 100;
    const force = Math.min(1, air * 0.7 + this.speed / 60);
    this.emitSpray(Math.round(8 + 26 * force * depth), false);
    this.powder?.burst(this.x, this.y + 0.2, this.z, this.vx * 0.55, this.vz * 0.55, Math.round((6 + 22 * force) * depth), 2.4 + 2.2 * force);
    if (this.camMode === "1p" && force * depth > 0.45) splashLensSnow(force * depth);
    if (this.pendingPoints > 0) {
      const name = spun && result.halfTurns > 0 ? spinLabel(result.halfTurns) + " · " : "";
      this.bankCombo(name + (result.grade === "shaky" ? "WACKELIG" : soft && air > 0.55 ? "BUTTERWEICH" : "SAUBERE LANDUNG"));
    }
  }

  /** Linked turns: swing from edge to edge without a pause to keep the flow (and get faster). */
  private linkTurns(steer: number, dt: number): void {
    const side = Math.abs(steer) > 0.45 ? Math.sign(steer) : 0;
    this.turnGap += dt;
    if (side !== 0 && side === this.turnSide) {
      this.turnHeld += dt;
      this.turnGap = 0;
    } else if (side !== 0) {
      if (this.turnSide !== 0 && this.turnHeld > 0.3 && this.turnGap < 0.6 && this.speed > 9) {
        this.turnChain += 1;
        this.speed += 1.1;
        if (this.turnChain >= 3) {
          const pts = 20 * Math.min(10, this.turnChain);
          this.score += pts;
          this.showCallout((this.snowDepthCm > 55 ? "POWDER-FLOW ×" : "FLOW ×") + this.turnChain + "  +" + pts);
        }
      } else if (this.turnGap >= 0.6) this.turnChain = 0;
      this.turnSide = side;
      this.turnHeld = 0;
      this.turnGap = 0;
    }
    if (this.turnGap > 1.2) this.turnChain = 0;
  }

  /** Little summary at the valley station. */
  private checkRunDone(): void {
    const r = this.route;
    if (!r || this.runDone) return;
    const along = (this.x - r.summit.x) * Math.sin(r.downYaw) + (this.z - r.summit.z) * Math.cos(r.downYaw);
    if (along < r.length * 0.97) return;
    this.runDone = true;
    this.showCallout("ABFAHRT GESCHAFFT · " + Math.round(this.topSpeed * 3.2) + " km/h · STYLE " + Math.round(this.score));
    this.calloutTimer = 4;
    playSfx("achievement");
  }

  private showCallout(text: string): void {
    this.calloutText = text;
    this.calloutTimer = 1.6;
    if (this.calloutEl) {
      this.calloutEl.textContent = text;
      this.calloutEl.classList.add("show");
    }
  }

  private finishGrind(poppedOff: boolean): void {
    if (!this.grinding) return;
    const pts = Math.round(140 + this.grindTime * 190);
    this.pendingPoints += pts;
    this.grindsDone += 1;
    this.grinding = false;
    this.grindObs = null;
    this.grindCooldown = 0.45;
    this.grindTime = 0;
    if (!poppedOff) {
      this.bankCombo("SAUBERER GRIND");
    }
  }

  private bankCombo(reason: string): void {
    if (this.pendingPoints <= 0) return;
    const mult = Math.max(1, this.combo);
    const awarded = Math.round(this.pendingPoints * mult);
    this.score += awarded;
    this.tricksLanded += 1;
    this.showCallout(reason + " +" + awarded);
    this.pendingPoints = 0;
    this.combo = 0;
    playSfx("goal");
  }

  step(dt: number): void {
    if (!this.active || !this.city || !this.camera || !this.route) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (this.grindCooldown > 0) this.grindCooldown = Math.max(0, this.grindCooldown - safeDt);

    // Building or switching a cannon changes the piste: look at the whole city twice a second, not every frame
    this.cityScan -= safeDt;
    if (this.cityScan <= 0) {
      this.cityScan = 0.5;
      this.obstacles = collectFunparkObstacles(this.city);
      this.sprays = activeSnowCannonSprays(this.city);
    }

    // 1. Optional skippable chairlift ride up to the summit (player seated inside real chair!)
    if (this.ridingLift) {
      const liftRate = Math.max(0.055, Math.min(0.16, 26 / Math.max(80, this.route.length)));
      this.liftProgress += safeDt * liftRate;
      const { valley, summit, upYaw } = this.route;
      const t = Math.min(1, this.liftProgress);
      const perpX = Math.cos(upYaw);
      const perpZ = -Math.sin(upYaw);
      this.x = valley.x + (summit.x - valley.x) * t + perpX * 1.65;
      this.z = valley.z + (summit.z - valley.z) * t + perpZ * 1.65;
      const groundY = sampleLiveTerrainHeight(this.city, this.x, this.z) + snowVisualLiftAt(this.city, this.x, this.z, this.sprays);
      const cableClearance = 4.4 + Math.sin(t * Math.PI) * 1.85;
      // Chair grip sits at local y = +2.52, so seat sits comfortably below the cable above the snow
      this.y = groundY + cableClearance - 2.35;
      this.yaw = upYaw;
      this.speed = 6.5;
      this.root.position.set(this.x, this.y, this.z);
      // Gentle natural chair sway along the cable
      const sway = Math.sin(this.liftProgress * 18) * 0.035;
      this.root.rotation.set(sway, this.yaw, 0);
      this.boardPivot.rotation.set(0, 0, 0);
      this.rider?.update(safeDt, { mode: "seated", boardY: this.y, lean: 0, roll: 0, speed: 0, airborne: false });
      this.updateCamera(safeDt);
      this.updateHud();
      if (this.liftProgress >= 1) {
        this.resetToSummit();
      }
      return;
    }

    // 2. Gather steer & throttle input (keyboard + virtual 2D thumbstick + script)
    let steer = this.scriptSteer !== null ? this.scriptSteer : this.stickSteer;
    if (this.scriptSteer === null) {
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) steer += 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) steer -= 1;
    }
    steer = Math.max(-1, Math.min(1, steer));

    let throttle = this.scriptThrottle !== null ? this.scriptThrottle : this.stickThrottle;
    if (this.scriptThrottle === null) {
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) throttle += 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) throttle -= 1;
    }
    throttle = Math.max(-1, Math.min(1, throttle));
    if (this.crashTimer > 0) {
      // Slide out, then get back up
      this.crashTimer -= safeDt;
      steer = 0;
      throttle = 0;
      this.speed = Math.max(0.6, this.speed * Math.exp(-safeDt * 2.4));
      if (this.crashTimer > CRASH_SEC * (1 - CRASH_ROLL) && Math.random() < 0.6) this.powder?.burst(this.x, this.y + 0.2, this.z, this.vx * 0.4, this.vz * 0.4, 1, 1.8);
      if (this.crashTimer <= 0) {
        this.crashTimer = 0;
        this.trickLabel = "";
        if (this.snowDepthCm >= 15) this.speed = Math.max(6, this.speed);
        this.showCallout("WEITER GEHT'S!");
      }
    }

    // Local snow depth (in meters) drives glide, carving grip, spray, and bare-ground braking!
    const bareGroundY = sampleLiveTerrainHeight(this.city, this.x, this.z);
    const snowMeters = this.overWater() ? 0 : localSnowDepthMeters(this.city, this.x, this.z, bareGroundY, this.sprays);
    this.snowDepthCm = snowMeters * 100;
    const onGoodSnow = snowMeters >= 0.15;
    const onThinSnow = snowMeters >= 0.03 && snowMeters < 0.15;
    const onBareGround = snowMeters < 0.03;
    const snowFactor = onBareGround ? 0.12 : onThinSnow ? 0.48 : Math.min(1.05, 0.72 + snowMeters * 0.25);
    if (onGoodSnow && !this.airborne) this.safe = { x: this.x, z: this.z };
    if (this.noSnowHintCooldown > 0) this.noSnowHintCooldown = Math.max(0, this.noSnowHintCooldown - safeDt);

    // 3. Water, then grinding on Rail or Funbox
    if (this.sinkTimer > 0) {
      this.stepSinking(safeDt);
    } else if (this.grinding && this.grindObs) {
      this.grindTime += safeDt;
      const axisX = Math.sin(this.grindObs.yaw) * this.grindDir;
      const axisZ = Math.cos(this.grindObs.yaw) * this.grindDir;
      const grindSpeed = Math.max(12, this.speed);
      this.x += axisX * grindSpeed * safeDt;
      this.z += axisZ * grindSpeed * safeDt;
      this.y = this.grindObs.y + 1.42 + (this.x - this.grindObs.x) * this.grindObs.gx + (this.z - this.grindObs.z) * this.grindObs.gz;
      this.yaw = Math.atan2(axisX, axisZ);
      this.speed = grindSpeed;
      this.vx = axisX * grindSpeed;
      this.vz = axisZ * grindSpeed;
      this.carveRoll = Math.sin(this.grindTime * 8) * 0.14;
      this.emitSpray(2, true);

      // Exit grind when past end of rail/box (~4.5 world units from center)
      const relX = this.x - this.grindObs.x;
      const relZ = this.z - this.grindObs.z;
      const along = relX * axisX + relZ * axisZ;
      if (along > 4.4 || this.grindTime > 2.2) {
        this.finishGrind(false);
      }
    } else {
      // 4. Downhill terrain gravity + carving physics
      const eps = 1.4;
      const hL = sampleLiveTerrainHeight(this.city, this.x - eps, this.z);
      const hR = sampleLiveTerrainHeight(this.city, this.x + eps, this.z);
      const hU = sampleLiveTerrainHeight(this.city, this.x, this.z - eps);
      const hD = sampleLiveTerrainHeight(this.city, this.x, this.z + eps);
      const gradX = (hR - hL) / (eps * 2);
      const gradZ = (hD - hU) / (eps * 2);

      // Carving turn rate
      const turnRate = (this.airborne ? 1.55 : 2.35 * snowFactor) * steer;
      this.yaw += turnRate * safeDt;

      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);

      if (!this.airborne) {
        // Gravity along actual terrain slope + piste flow assist + real snow-dependent surface friction
        const downSlope = -(gradX * fwdX + gradZ * fwdZ);
        const valleyAlign = fwdX * Math.sin(this.route.downYaw) + fwdZ * Math.cos(this.route.downYaw);
        const pisteAssist = onBareGround ? 0 : Math.max(0, valleyAlign) * (onThinSnow ? 1.8 : 4.8);
        const gravAccel = downSlope * (onBareGround ? 7.5 : onThinSnow ? 18 : 28) + pisteAssist;
        const tuckAccel = throttle > 0 ? throttle * (onBareGround ? 1.2 : onThinSnow ? 5.5 : 11.5) : 0;
        const brakeDecel = throttle < 0 ? Math.abs(throttle) * 19 : 0;
        const carveDrag = Math.abs(steer) * (3.2 + (1 - Math.min(1, snowFactor)) * 2.6);
        const surfaceDrag = onBareGround
          ? 10.5 + this.speed * 1.45
          : onThinSnow
            ? 4.4 + this.speed * 0.36
            : 0.14 * this.speed;

        this.speed += (gravAccel + tuckAccel - brakeDecel - carveDrag - surfaceDrag) * safeDt;
        // On snow the board starts gliding by itself, braking brings it to a stop
        const minSpeed = onBareGround || throttle < -0.3 ? 0 : Math.min(onThinSnow ? 1.2 : 4.2, this.speed + 7 * safeDt);
        this.topSpeed = Math.max(this.topSpeed, this.speed);
        this.linkTurns(steer, safeDt);
        this.speed = this.crashTimer > 0 ? Math.min(this.speed, 14) : Math.max(minSpeed, Math.min(onBareGround ? 14 : 38, this.speed));
        if (onBareGround && this.speed < 0.35 && throttle <= 0.2) this.speed = 0;

        if (this.noSnowHintCooldown <= 0 && (onBareGround || onThinSnow) && this.speed > 5) {
          this.showCallout(onBareGround ? "KEIN SCHNEE – DAS BOARD BREMST" : "WENIG SCHNEE – DAS BOARD WIRD LANGSAM");
          this.noSnowHintCooldown = 5;
        }

        // Subtle lateral edge drift when carving hard
        const targetVx = fwdX * this.speed;
        const targetVz = fwdZ * this.speed;
        const grip = Math.min(1, safeDt * (5.2 + snowFactor * 4.2));
        this.vx += (targetVx - this.vx) * grip;
        this.vz += (targetVz - this.vz) * grip;

        const targetRoll = this.speed < 0.5 ? 0 : -steer * (0.48 + Math.min(0.22, this.speed * 0.008));
        this.carveRoll += (targetRoll - this.carveRoll) * Math.min(1, safeDt * 10);
        // (nose and tail are laid on the snow below, after the move)
        const sideSlope = gradX * fwdZ - gradZ * fwdX;
        this.bankRoll += (Math.max(-0.4, Math.min(0.4, Math.atan(sideSlope) * 0.7)) - this.bankRoll) * Math.min(1, safeDt * 9);

        // Emit white snow spray on snow, or dark dirt/grass scrape particles when grinding to a halt on bare ground!
        const sprayIntensity = Math.abs(steer) * 0.9 + (throttle < 0 ? 1.1 : 0.18);
        if (onBareGround && this.speed > 1.2) {
          this.emitSpray(2, false, true);
        } else if (onThinSnow && sprayIntensity > 0.25 && this.speed > 3.5) {
          this.emitSpray(2, false, Math.random() < 0.45);
        } else if (onGoodSnow && sprayIntensity > 0.25 && this.speed > 5.5) {
          const count = Math.min(6, Math.ceil(sprayIntensity * 3.4 * Math.min(1, snowFactor)));
          this.emitSpray(count, false);
          // Deep snow: soft plume from the loaded edge
          const plume = Math.abs(steer) * Math.min(1, this.speed / 16) * Math.min(1, snowMeters);
          if (plume > 0.2 && Math.random() < plume * 1.4) {
            const out = -Math.sign(steer) * 2.2;
            this.powder?.burst(this.x - fwdX * 0.5, this.y + 0.15, this.z - fwdZ * 0.5, this.vx * 0.35 + fwdZ * out, this.vz * 0.35 - fwdX * out, 1 + Math.round(plume), 1.3 + plume);
          }
        }
      } else {
        this.airTime += safeDt;
        this.vy -= GRAVITY * safeDt;
        this.carveRoll *= 1 - Math.min(1, safeDt * 4);
        this.bankRoll *= 1 - Math.min(1, safeDt * 3);
        const before = this.spin.halfTurns;
        this.spin.step(safeDt);
        if (this.spin.halfTurns > before && this.spin.halfTurns > 0) {
          this.trickLabel = spinLabel(this.spin.halfTurns);
          this.showCallout(this.trickLabel);
        }
      }

      // Advance world position & keep inside island bounds
      const halfWorld = (this.city.width * CELL_SIZE) / 2 - CELL_SIZE * 2;
      this.x = Math.max(-halfWorld, Math.min(halfWorld, this.x + this.vx * safeDt));
      this.z = Math.max(-halfWorld, Math.min(halfWorld, this.z + this.vz * safeDt));
      const rest = restBoard(this.heightAt, this.x, this.z, this.yaw, BOARD_HALF);
      if (this.airborne) {
        this.y += this.vy * safeDt;
        // Reach for the landing: the board turns parallel to the slope before it touches down
        const fall = Math.max(0.5, -this.vy);
        const time = Math.max(0, this.y - rest.y) / fall;
        const reach = this.vy < 2 ? 1 - Math.min(1, time / 0.75) : 0;
        const free = Math.max(-0.16, Math.min(0.24, -this.vy * 0.018));
        this.slopePitch += (free + (rest.pitch - free) * reach - this.slopePitch) * Math.min(1, safeDt * (6 + reach * 16));
        if (this.y <= rest.y) {
          // Speed into the slope, not the plain fall speed: a steep landing is soft
          const slopeVy = -Math.tan(rest.pitch) * Math.hypot(this.vx, this.vz);
          const hit = slopeVy - this.vy;
          this.y = rest.y;
          this.vy = 0;
          this.groundVy = slopeVy;
          this.slopePitch = rest.pitch;
          this.airborne = false;
          this.land(hit);
        }
      } else {
        const rise = (rest.y - this.y) / safeDt;
        // Over a lip the ground drops away faster than the rider falls: take off by yourself
        const look = 0.24;
        const aheadY = this.heightAt(this.x + this.vx * look, this.z + this.vz * look);
        const fallY = this.y + this.groundVy * look - GRAVITY * 0.5 * look * look;
        if (this.crashTimer <= 0 && this.speed > 9 && fallY - aheadY > 0.5 && rest.y < this.y + this.groundVy * safeDt + 0.02) {
          this.airborne = true;
          this.airTime = 0;
          this.vy = Math.min(13, this.groundVy + 1.2 + this.speed * 0.05);
          this.y += this.vy * safeDt;
          this.combo = Math.max(1, this.combo);
          playSfx("whoosh");
        } else {
          this.y = rest.y;
          this.groundVy += (Math.max(-26, Math.min(20, rise)) - this.groundVy) * Math.min(1, safeDt * 14);
          this.slopePitch += (rest.pitch - this.slopePitch) * Math.min(1, safeDt * 22);
        }
      }

      // 5. Water ends the ride, otherwise check Funpark Obstacles (Kicker, Pipe, Rail, Funbox)
      if (!this.airborne && this.overWater()) this.sink();
      else if (this.speed > 3) this.checkFunparkInteractions();
    }

    // 6. Animate airborne trick rotation
    if (this.trickKind) {
      this.trickTimer += safeDt;
      const t = Math.min(1, this.trickTimer / this.trickDuration);
      if (this.trickKind === "backflip") {
        // Slow take-off, fast middle, open up again before landing
        this.trickFlipPitch = -(t - Math.sin(t * Math.PI * 2) * 0.09) * Math.PI * 2;
      } else {
        this.trickFlipPitch = Math.sin(t * Math.PI) * -0.16;
      }
      if (t >= 1) {
        this.trickKind = null;
        this.trickFlipPitch = 0;
      }
    }

    // 7. Update 3D snowboarder transform & particles
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.set(0, this.yaw, 0);
    const boardslideYaw = this.grinding ? 0.65 : 0;
    this.settleYaw *= Math.exp(-safeDt * 9);
    const turned = this.stanceYaw + this.settleYaw + this.spin.angle + boardslideYaw;
    // The roll belongs to the world edge, so it flips sign when the rider stands the other way round
    const facing = Math.cos(turned);
    const roll = (this.carveRoll + this.bankRoll) * facing;
    let tumble = 0;
    if (this.crashTimer > 0) {
      const c = 1 - this.crashTimer / CRASH_SEC;
      const lying = Math.PI * 2 + 1.36;
      if (c < CRASH_ROLL) {
        const k = c / CRASH_ROLL;
        tumble = lying * (1 - (1 - k) * (1 - k));
        this.root.position.y += Math.sin(k * Math.PI) * 0.85 + 0.2 * k;
      } else {
        // Flat on the side for a moment, then a push with the arms and back on the feet
        const up = Math.max(0, (c - CRASH_LIE) / (1 - CRASH_LIE));
        const e = up * up * (3 - 2 * up);
        tumble = lying + (Math.PI * 2 - lying) * e;
        this.root.position.y += 0.2 * (1 - e);
      }
      tumble *= this.crashDir;
    }
    const pitch = this.slopePitch + this.trickFlipPitch;
    if (!this.grinding && this.crashTimer <= 0 && this.sinkTimer <= 0) {
      // Whatever the pose: neither nose, tail nor the riding edge goes into the snow
      const s0 = Math.sin(this.yaw + turned) * BOARD_HALF;
      const c0 = Math.cos(this.yaw + turned) * BOARD_HALF;
      const drop = Math.sin(pitch) * BOARD_HALF * facing;
      const dipNose = this.heightAt(this.x + s0, this.z + c0) - (this.y - drop);
      const dipTail = this.heightAt(this.x - s0, this.z - c0) - (this.y + drop);
      const dip = Math.max(0, dipNose, dipTail);
      this.root.position.y += Math.min(0.9, dip) + Math.abs(Math.sin(roll)) * 0.1 + 0.03;
    }
    this.boardPivot.rotation.set(pitch, turned + tumble * 0.35, roll + tumble);
    const eps2 = 2.2 + this.speed * 0.1;
    const aheadY = this.heightAt(this.x + Math.sin(this.yaw) * eps2, this.z + Math.cos(this.yaw) * eps2);
    const hereY = this.heightAt(this.x, this.z);
    this.rider?.update(safeDt, {
      mode: this.crashTimer > CRASH_SEC * (1 - CRASH_LIE) * 0.55 ? "crash" : "ride",
      boardY: this.y,
      // Only the part that differs from the current slope is a bump
      aheadRise: this.airborne || this.grinding ? 0 : aheadY - hereY + Math.tan(Math.max(-1, Math.min(1, this.slopePitch))) * eps2,
      lean: (-this.carveRoll / 0.66) * facing,
      roll,
      speed: Math.min(1, this.speed / 30),
      throttle,
      airborne: this.airborne,
      airTime: this.airTime,
      vy: this.vy,
      spinRate: this.airborne ? this.spin.rate : 0,
      flip: this.trickKind === "backflip" ? this.trickTimer / this.trickDuration : 0,
      grab: this.trickKind === "grab" ? "indy" : "none",
      grinding: this.grinding,
      switchStance: this.stanceYaw > 0.1,
    });

    this.updateSpray(safeDt);
    const press = this.airborne || this.grinding || this.sinkTimer > 0 ? 0 : Math.min(1, 0.45 + Math.abs(this.carveRoll) * 0.9) * Math.min(1, this.snowDepthCm / 30);
    this.track?.update(this.x, this.y, this.z, press, 0.24 + Math.abs(this.carveRoll) * 0.22, this.heightAt);
    this.checkRunDone();
    this.updateCamera(safeDt);

    // 8. Update WebAudio carving + alpine wind + grind sound
    updateSnowboardAudio({
      speed: Math.min(1, this.speed / 30),
      carve: Math.min(1, Math.abs(steer) + (throttle < 0 ? 0.65 : 0)),
      airborne: this.airborne,
      grinding: this.grinding,
      snowDepth: this.snowDepthCm / 100,
    });

    // 9. Callout timer & HUD refresh
    if (this.calloutTimer > 0) {
      this.calloutTimer -= safeDt;
      if (this.calloutTimer <= 0 && this.calloutEl) {
        this.calloutEl.classList.remove("show");
      }
    }
    this.updateHud();

    // 10. Broadcast live pose for Multiplayer Runs (~15 Hz)
    const now = performance.now();
    if (this.opts.onPose && now - this.lastPoseEmitMs >= 65) {
      this.lastPoseEmitMs = now;
      this.opts.onPose({
        playerId: this.opts.playerId ?? "",
        name: this.opts.playerName ?? "Spieler",
        x: this.x,
        y: this.y,
        z: this.z,
        yaw: this.yaw + turned + tumble * 0.35,
        pitch: Math.atan2(Math.sin(pitch * facing), Math.cos(pitch * facing)),
        roll: Math.atan2(Math.sin(roll + tumble), Math.cos(roll + tumble)),
        speed: this.speed,
        trick: this.trickLabel,
        grinding: this.grinding,
        airborne: this.airborne,
        lookSeed: this.lookSeed,
        active: true,
      });
    }
  }

  private checkFunparkInteractions(): void {
    for (const obs of this.obstacles) {
      const dx = this.x - obs.x;
      const dz = this.z - obs.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 30) continue;

      if (obs.kind === ServiceKind.FunparkKicker && !this.airborne && d2 < 14) {
        this.vy = 14.5 + Math.min(4, this.speed * 0.16);
        this.airborne = true;
        this.airTime = 0;
        this.combo += 1;
        this.pendingPoints += 240;
        this.showCallout("KICKER BIG AIR!");
        playSfx("click");
        return;
      }

      if (obs.kind === ServiceKind.FunparkPipe && !this.airborne && d2 < 20) {
        this.vy = 16.5;
        this.airborne = true;
        this.airTime = 0;
        this.combo += 1;
        this.pendingPoints += 300;
        this.showCallout("HALFPIPE BOOST!");
        playSfx("click");
        return;
      }

      if ((obs.kind === ServiceKind.FunparkRail || obs.kind === ServiceKind.FunparkBox) && !this.grinding && this.grindCooldown <= 0 && d2 < 16) {
        // Snap smoothly onto the rail/box axis!
        const axisX = Math.sin(obs.yaw);
        const axisZ = Math.cos(obs.yaw);
        const dot = this.vx * axisX + this.vz * axisZ;
        this.grindDir = dot >= 0 ? 1 : -1;
        this.grinding = true;
        this.grindObs = obs;
        this.grindTime = 0;
        this.airborne = false;
        this.vy = 0;
        this.combo += 1;
        this.trickLabel = obs.kind === ServiceKind.FunparkRail ? "50-50 RAIL GRIND" : "BOARDSLIDE FUNBOX";
        this.showCallout(this.trickLabel);
        playSfx("click");
        return;
      }
    }
  }

  private emitSpray(count: number, spark: boolean, dirt = false): void {
    if (!spark && !dirt) {
      // Snow is soft: see-through puffs off the loaded edge, with only a few fine flakes in between
      const out = (this.carveRoll >= 0 ? -1 : 1) * (1.6 + this.speed * 0.06);
      const n = Math.max(1, Math.round(count * 0.45));
      this.powder?.burst(this.x - Math.sin(this.yaw) * 0.7, this.y + 0.1, this.z - Math.cos(this.yaw) * 0.7, this.vx * 0.42 + Math.cos(this.yaw) * out, this.vz * 0.42 - Math.sin(this.yaw) * out, n, 1.1 + Math.min(1.6, count * 0.05));
      count = Math.ceil(count * 0.6);
    }
    const backX = -Math.sin(this.yaw);
    const backZ = -Math.cos(this.yaw);
    const sideX = Math.cos(this.yaw);
    const sideZ = -Math.sin(this.yaw);
    let spawned = 0;
    for (let i = 0; i < this.sprayPool.length && spawned < count; i += 1) {
      const p = this.sprayPool[i]!;
      if (p.age < p.maxAge) continue;
      p.x = this.x + (Math.random() - 0.5) * 0.7;
      p.y = this.y + (spark ? 0.15 : 0.25);
      p.z = this.z + (Math.random() - 0.5) * 0.7;
      const sideSign = this.carveRoll >= 0 ? -1 : 1;
      p.vx = backX * (3 + Math.random() * 4) + sideX * sideSign * (2.5 + Math.random() * 3.5);
      p.vy = (spark ? 2.5 : 3.2) + Math.random() * 2.8;
      p.vz = backZ * (3 + Math.random() * 4) + sideZ * sideSign * (2.5 + Math.random() * 3.5);
      p.age = 0;
      p.maxAge = spark ? 0.35 + Math.random() * 0.22 : 0.48 + Math.random() * 0.35;
      p.scale = spark ? 0.38 : dirt ? 0.22 + Math.random() * 0.26 : 0.14 + Math.random() * 0.2;
      p.spark = spark;
      p.dirt = dirt;
      spawned += 1;
    }
  }

  private updateSpray(dt: number): void {
    if (this.camera) this.powder?.update(dt, this.camera);
    if (!this.sprayMesh) return;
    for (let i = 0; i < this.sprayPool.length; i += 1) {
      const p = this.sprayPool[i]!;
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.dummy.position.set(0, -99, 0);
        this.dummy.scale.setScalar(0.001);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 9.5 * dt;
        const life = p.age / p.maxAge;
        const sc = p.scale * (1 - life * 0.65);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(Math.max(0.02, sc));
        this.sprayMesh.setColorAt(i, p.spark ? this.sparkColor : p.dirt ? this.dirtColor : this.snowColor);
      }
      this.dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
    }
    uploadUsed(this.sprayMesh.instanceMatrix, this.sprayMesh.count);
    if (this.sprayMesh.instanceColor) uploadUsed(this.sprayMesh.instanceColor, this.sprayMesh.count);
  }

  private updateCamera(dt: number): void {
    if (!this.camera) return;
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);

    if (this.camMode === "1p") {
      // Helmet-cam looking down the snowy slope
      const eyeX = this.x + fwdX * 0.35;
      const eyeY = this.y + 2.15;
      const eyeZ = this.z + fwdZ * 0.35;
      const lookX = this.x + fwdX * 18;
      const lookY = this.y + 1.15 - Math.max(0, this.slopePitch) * 3;
      const lookZ = this.z + fwdZ * 18;
      this.camera.position.set(eyeX, eyeY, eyeZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      this.camera.fov += (70 + Math.min(12, this.speed * 0.35) - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
      return;
    }

    // 3P chase camera: low and close to the snow, further back the faster it gets
    const rush = Math.min(1, this.speed / 32);
    const backDist = 6.8 + rush * 2.6 + (this.airborne ? 1.4 : 0);
    const camHeight = 2.9 + (this.airborne ? 0.7 : 0);
    // Swing to the outside of the turn, so the edge and the spray are visible
    const swing = this.carveRoll * 2.4;
    const sideX = Math.cos(this.yaw);
    const sideZ = -Math.sin(this.yaw);
    const targetPos = this.tmpCamTarget.set(this.x - fwdX * backDist + sideX * swing, this.y + camHeight, this.z - fwdZ * backDist + sideZ * swing);
    const targetLook = this.tmpLookTarget.set(this.x + fwdX * 5.5, this.y + 1.15 - Math.max(-0.4, Math.min(0.9, this.slopePitch)) * 2.6, this.z + fwdZ * 5.5);

    if (!this.camInit) {
      this.camPos.copy(targetPos);
      this.camLook.copy(targetLook);
      this.camInit = true;
    } else {
      this.camPos.lerp(targetPos, 1 - Math.exp(-dt * 7));
      this.camLook.lerp(targetLook, 1 - Math.exp(-dt * 10));
    }
    this.camPos.y = Math.max(this.camPos.y, this.heightAt(this.camPos.x, this.camPos.z) + 1.5);
    this.camShake = Math.max(0, this.camShake - dt * 2.8);
    const shake = this.camShake * this.camShake * 0.3;
    this.camera.position.copy(this.camPos);
    this.camera.position.y += Math.sin(this.camShake * 34) * shake;
    this.camera.lookAt(this.camLook);
    this.camRoll += (-this.carveRoll * 0.16 - this.camRoll) * Math.min(1, dt * 5);
    this.camera.rotateZ(this.camRoll);
    this.camera.fov += (60 + rush * rush * 16 - this.camera.fov) * Math.min(1, dt * 5);
    this.camera.updateProjectionMatrix();
  }

  private mountHud(): void {
    this.unmountHud();
    const el = document.createElement("div");
    el.className = "snowboard-hud";
    el.innerHTML = [
      '<div class="sb-top">',
      '  <div class="sb-stats">',
      '    <span class="sb-stat"><strong data-sb-speed>0</strong> km/h</span>',
      '    <span class="sb-stat">Schnee: <strong data-sb-snow>68 cm</strong></span>',
      '    <span class="sb-stat sb-score">Style <strong data-sb-score>0</strong> <em data-sb-combo></em></span>',
      '  </div>',
      '  <div class="sb-actions">',
      '    <button type="button" class="sb-btn" data-sb-skip hidden>Gipfel direkt</button>',
      '    <button type="button" class="sb-btn" data-sb-cam>1P-Sicht</button>',
      '    <button type="button" class="sb-btn" data-sb-reset>Gipfel</button>',
      '    <button type="button" class="sb-btn sb-exit" data-sb-exit>Beenden</button>',
      '  </div>',
      '</div>',
      '<div class="sb-callout" data-sb-callout></div>',
      '<div class="sb-nosnow" data-sb-nosnow hidden><i></i><span data-sb-nosnow-text></span><button type="button" data-sb-off>Absteigen <kbd>F</kbd></button></div>',
      '<div class="sb-controls">',
      '  <div class="sb-stick-zone" data-sb-stick>',
      '    <span class="sb-stick-lbl sb-lbl-top">SCHUSS</span>',
      '    <span class="sb-stick-lbl sb-lbl-bot">BREMSE</span>',
      '    <span class="sb-stick-lbl sb-lbl-left">L</span>',
      '    <span class="sb-stick-lbl sb-lbl-right">R</span>',
      '    <div class="sb-stick-knob" data-sb-knob></div>',
      '  </div>',
      '  <div class="sb-trick-pad">',
      '    <button type="button" class="sb-trick-btn sb-jump" data-sb-jump>Sprung</button>',
      '    <button type="button" class="sb-trick-btn" data-sb-spin>Spin halten</button>',
      '    <button type="button" class="sb-trick-btn" data-sb-grab>Grab</button>',
      '    <button type="button" class="sb-trick-btn" data-sb-flip>Backflip</button>',
      '  </div>',
      '</div>',
    ].join("");
    document.body.appendChild(el);
    this.hudEl = el;
    this.speedValEl = el.querySelector("[data-sb-speed]");
    this.snowValEl = el.querySelector("[data-sb-snow]");
    this.scoreValEl = el.querySelector("[data-sb-score]");
    this.comboValEl = el.querySelector("[data-sb-combo]");
    this.calloutEl = el.querySelector("[data-sb-callout]");
    this.camBtnEl = el.querySelector("[data-sb-cam]");
    this.skipLiftBtnEl = el.querySelector("[data-sb-skip]");
    this.stickKnobEl = el.querySelector("[data-sb-knob]");

    if (this.skipLiftBtnEl) {
      this.skipLiftBtnEl.hidden = !this.ridingLift;
      this.skipLiftBtnEl.addEventListener("click", () => this.skipLift());
    }
    this.noSnowEl = el.querySelector("[data-sb-nosnow]");
    this.noSnowTextEl = el.querySelector("[data-sb-nosnow-text]");
    this.offBtnEl = el.querySelector("[data-sb-off]");
    this.offBtnEl?.addEventListener("click", () => this.dismount());
    this.camBtnEl?.addEventListener("click", () => this.toggleCamera());
    el.querySelector("[data-sb-reset]")?.addEventListener("click", () => this.resetToSummit());
    el.querySelector("[data-sb-exit]")?.addEventListener("click", () => this.stop(true));
    el.querySelector("[data-sb-jump]")?.addEventListener("pointerdown", (e) => { e.preventDefault(); this.triggerJump(); });
    const spinBtn = el.querySelector("[data-sb-spin]") as HTMLElement | null;
    if (spinBtn) {
      spinBtn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        spinBtn.setPointerCapture(e.pointerId);
        this.setSpinHeld(true);
      });
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) spinBtn.addEventListener(type, () => this.setSpinHeld(false));
      spinBtn.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    el.querySelector("[data-sb-grab]")?.addEventListener("pointerdown", (e) => { e.preventDefault(); this.triggerTrick("grab"); });
    el.querySelector("[data-sb-flip]")?.addEventListener("pointerdown", (e) => { e.preventDefault(); this.triggerTrick("backflip"); });

    // Virtual 2D thumbstick
    const stick = el.querySelector("[data-sb-stick]") as HTMLElement | null;
    if (stick) {
      const updateStick = (clientX: number, clientY: number) => {
        const rect = stick.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxR = rect.width * 0.38;
        let dx = (clientX - cx) / maxR;
        let dy = (clientY - cy) / maxR;
        const len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        this.stickSteer = -dx; // left = +1, right = -1
        this.stickThrottle = -dy; // up = +1 (Schuss), down = -1 (Bremse)
        if (this.stickKnobEl) {
          this.stickKnobEl.style.transform = "translate(" + Math.round(dx * maxR) + "px, " + Math.round(dy * maxR) + "px)";
        }
      };
      const resetStick = () => {
        this.stickPointerId = null;
        this.stickSteer = 0;
        this.stickThrottle = 0;
        if (this.stickKnobEl) this.stickKnobEl.style.transform = "translate(0px, 0px)";
      };
      stick.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.stickPointerId = e.pointerId;
        stick.setPointerCapture(e.pointerId);
        updateStick(e.clientX, e.clientY);
      });
      stick.addEventListener("pointermove", (e) => {
        if (this.stickPointerId !== e.pointerId) return;
        updateStick(e.clientX, e.clientY);
      });
      stick.addEventListener("pointerup", (e) => {
        if (this.stickPointerId === e.pointerId) resetStick();
      });
      stick.addEventListener("pointercancel", resetStick);
    }
  }

  private updateHud(): void {
    if (this.speedValEl) this.speedValEl.textContent = String(Math.round(this.speed * 3.2));
    if (this.snowValEl) {
      const m = this.snowDepthCm / 100;
      this.snowValEl.textContent = m < 0.03 ? "0 cm · kein Schnee!" : formatSnowDepth(m);
      this.snowValEl.style.color = m < 0.03 ? "#ff8a7a" : m < 0.15 ? "#f5c451" : "";
    }
    if (this.noSnowEl) {
      const low = !this.ridingLift && !this.airborne && !this.grinding && this.sinkTimer <= 0 && this.crashTimer <= 0 && this.snowDepthCm < 15;
      const off = this.canDismount;
      this.noSnowEl.hidden = !low && !off;
      this.noSnowEl.dataset.level = !low ? "ok" : this.snowDepthCm < 3 ? "none" : "thin";
      const text = !low ? "Du stehst" : this.snowDepthCm < 3 ? "Kein Schnee" : "Wenig Schnee";
      if (this.noSnowTextEl && this.noSnowTextEl.textContent !== text) this.noSnowTextEl.textContent = text;
      if (this.offBtnEl) this.offBtnEl.hidden = !off;
    }
    if (this.scoreValEl) this.scoreValEl.textContent = String(Math.round(this.score));
    if (this.comboValEl) this.comboValEl.textContent = this.combo > 1 ? "×" + this.combo : "";
  }

  private unmountHud(): void {
    if (this.hudEl) {
      this.hudEl.remove();
      this.hudEl = null;
    }
  }

  stop(notify: boolean): void {
    if (!this.active) return;
    this.active = false;
    this.ridingLift = false;
    this.grinding = false;
    this.grindObs = null;
    this.keys.clear();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.body.classList.remove("snowboard-active");
    this.unmountHud();
    updateSnowboardAudio(null);

    // Notify room that we stopped snowboarding
    if (this.opts.onPose) {
      this.opts.onPose({
        playerId: this.opts.playerId ?? "",
        name: this.opts.playerName ?? "Spieler",
        x: this.x,
        y: this.y,
        z: this.z,
        yaw: this.yaw,
        pitch: 0,
        roll: 0,
        speed: 0,
        trick: "",
        grinding: false,
        airborne: false,
        lookSeed: this.lookSeed,
        active: false,
      });
    }

    if (this.scene) {
      this.scene.remove(this.root);
      if (this.jumpGroup) {
        this.scene.remove(this.jumpGroup);
        this.jumpGroup.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.jumpGroup = null;
      }
      if (this.track) {
        this.scene.remove(this.track.mesh);
        this.track.dispose();
        this.track = null;
      }
      this.jumps = [];
      if (this.sprayMesh) {
        this.scene.remove(this.sprayMesh);
        this.sprayMesh.geometry.dispose();
        (this.sprayMesh.material as THREE.Material).dispose();
        this.sprayMesh.dispose();
        this.sprayMesh = null;
      }
    }
    this.powder?.dispose();
    this.powder = null;
    this.rider = null;
    this.spin.reset();
    disposeObject3D(this.root);
    this.root.clear();
    this.riderGroup = null;

    if (this.camera) {
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
    }

    if (notify) this.opts.onStop?.();
  }
}
