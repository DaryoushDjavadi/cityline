/** 0.207: Interactive 3D Snowboard Mode (1P & 3P) — authentic downhill carving, snow spray, Funpark Kickers/Rails/Boxes/Pipes, Tricks & Combos, optional skippable Sessellift ride, WebAudio & Multiplayer pose broadcast. */

import * as THREE from "three";
import { disposeObject3D } from "../render/dispose3d.ts";
import {
  CELL_SIZE,
  ServiceKind,
  collectFunparkObstacles,
  computeSkiRunRoute,
  formatSnowDepth,
  localSnowDepthMeters,
  sampleLiveTerrainHeight,
  snowVisualLiftAt,
  type CityState,
  type FunparkObstacle,
  type SkiRunRoute,
  type SnowboardPosePayload,
} from "../../../shared/src/index.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { addWinterGearToRig, makeWinterAvatarConfig } from "../render/skiResortLayer.ts";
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

const MAX_SPRAY = 150;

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
  private trickSpinYaw = 0;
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
    if (k === "KeyQ") {
      e.preventDefault();
      this.triggerTrick("spin360");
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
    const avatarRig = buildAvatarRig(baseAvatar);
    this.avatarRig = avatarRig;
    this.riderGroup = addWinterGearToRig(avatarRig, 0xd9452c, true);
    this.boardMeshGroup = (this.riderGroup.children[0] as THREE.Group) ?? null;
    this.riderGroup.scale.setScalar(1.38);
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
    // Lowered safety bar across lap + footrest bar beneath boots
    const safetyBar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.78, 8), barMat);
    safetyBar.rotation.z = Math.PI / 2;
    safetyBar.position.set(0, 1.06, 0.48);
    const barDropL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), steelMat);
    barDropL.position.set(-0.84, 1.28, 0.26);
    barDropL.rotation.x = 0.72;
    const barDropR = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), steelMat);
    barDropR.position.set(0.84, 1.28, 0.26);
    barDropR.rotation.x = 0.72;
    const footRest = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.56, 8), steelMat);
    footRest.rotation.z = Math.PI / 2;
    footRest.position.set(0, -0.18, 0.54);
    chairGrp.add(hanger, grip, topArm, seat, backrest, armL, armR, safetyBar, barDropL, barDropR, footRest);
    chairGrp.visible = false;
    this.liftChairGroup = chairGrp;

    this.root.clear();
    this.root.add(this.boardPivot, chairGrp);

    // Snow-spray & rail-grind spark particle pool
    const geo = new THREE.IcosahedronGeometry(0.24, 0);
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
    this.sprayMesh.instanceMatrix.needsUpdate = true;
    this.sprayMesh.instanceColor.needsUpdate = true;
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
    this.trickSpinYaw = 0;
    this.trickFlipPitch = 0;
    this.trickLabel = "";
    this.pendingPoints = 0;

    // Place rider slightly beside the summit station on the marked piste corridor facing downhill
    const perpX = Math.cos(this.route.upYaw);
    const perpZ = -Math.sin(this.route.upYaw);
    this.x = this.route.summit.x + perpX * 12;
    this.z = this.route.summit.z + perpZ * 12;
    this.y = sampleLiveTerrainHeight(this.city, this.x, this.z);
    this.yaw = this.route.downYaw;
    this.speed = 11;
    this.vx = Math.sin(this.yaw) * this.speed;
    this.vz = Math.cos(this.yaw) * this.speed;
    this.vy = 0;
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
    const legL = rig.userData.leftLeg as THREE.Group | undefined;
    const legR = rig.userData.rightLeg as THREE.Group | undefined;
    const armL = rig.userData.leftArm as THREE.Group | undefined;
    const armR = rig.userData.rightArm as THREE.Group | undefined;
    if (seated) {
      // Face straight uphill (+Z), hips resting on bench (bench top y=0.60, hip y=0.56*1.38)
      rig.rotation.set(0, 0, 0);
      rig.position.set(0, -0.04, 0.02);
      if (legL) legL.rotation.x = -Math.PI * 0.44;
      if (legR) legR.rotation.x = -Math.PI * 0.44;
      if (armL) armL.rotation.x = -0.58;
      if (armR) armR.rotation.x = -0.58;
      // Snowboard attached cleanly to the dangling boots below the chair footrest
      if (board) {
        board.position.set(0, -0.04, 0.42);
        board.rotation.set(0.28, Math.PI * 0.42, 0);
      }
    } else {
      // Restore authentic sideways snowboarding stance
      rig.rotation.set(0, Math.PI * 0.42, 0);
      rig.position.set(0, 0.06, 0);
      if (legL) legL.rotation.x = 0;
      if (legR) legR.rotation.x = 0;
      if (armL) armL.rotation.x = 0;
      if (armR) armR.rotation.x = 0;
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
    if (!this.active || this.ridingLift) return false;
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

  triggerTrick(kind: SnowboardTrickKind): boolean {
    if (!this.active || this.ridingLift) return false;
    // Allow triggering a trick right off a quick hop if on snow!
    if (!this.airborne && !this.grinding) {
      this.vy = 10.4;
      this.airborne = true;
      this.airTime = 0;
    }
    if (this.grinding) {
      this.finishGrind(true);
      this.vy = 10.5;
      this.airborne = true;
      this.airTime = 0;
    }
    if (this.trickKind && this.trickTimer < this.trickDuration * 0.65) return false;
    this.trickKind = kind;
    this.trickTimer = 0;
    this.trickDuration = kind === "grab" ? 0.58 : 0.74;
    this.combo += 1;
    if (kind === "spin360") {
      this.trickLabel = "360° SPIN";
      this.pendingPoints += 220;
    } else if (kind === "grab") {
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

    // Refresh Funpark obstacles occasionally if city changed
    this.obstacles = collectFunparkObstacles(this.city);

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
      const groundY = sampleLiveTerrainHeight(this.city, this.x, this.z) + snowVisualLiftAt(this.city, this.x, this.z);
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

    // Local snow depth (in meters) drives glide, carving grip, spray, and bare-ground braking!
    const bareGroundY = sampleLiveTerrainHeight(this.city, this.x, this.z);
    const snowMeters = localSnowDepthMeters(this.city, this.x, this.z, bareGroundY);
    this.snowDepthCm = snowMeters * 100;
    const onGoodSnow = snowMeters >= 0.15;
    const onThinSnow = snowMeters >= 0.03 && snowMeters < 0.15;
    const onBareGround = snowMeters < 0.03;
    const snowFactor = onBareGround ? 0.12 : onThinSnow ? 0.48 : Math.min(1.05, 0.72 + snowMeters * 0.25);
    if (this.noSnowHintCooldown > 0) this.noSnowHintCooldown = Math.max(0, this.noSnowHintCooldown - safeDt);

    // 3. Grinding on Rail or Funbox
    if (this.grinding && this.grindObs) {
      this.grindTime += safeDt;
      const axisX = Math.sin(this.grindObs.yaw) * this.grindDir;
      const axisZ = Math.cos(this.grindObs.yaw) * this.grindDir;
      const grindSpeed = Math.max(12, this.speed);
      this.x += axisX * grindSpeed * safeDt;
      this.z += axisZ * grindSpeed * safeDt;
      this.y = this.grindObs.y + 1.42;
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
        const minSpeed = onBareGround ? 0 : onThinSnow ? 1.2 : 4.2;
        this.speed = Math.max(minSpeed, Math.min(onBareGround ? 14 : 34, this.speed));
        if (onBareGround && this.speed < 0.35 && throttle <= 0.2) this.speed = 0;

        if (onBareGround && this.noSnowHintCooldown <= 0) {
          this.showCallout("Kein Schnee! Schneekanone im Tal bauen");
          this.noSnowHintCooldown = 3.2;
        } else if (onThinSnow && this.noSnowHintCooldown <= 0 && this.speed > 5) {
          this.showCallout("Wenig Schnee — Schneekanone hilft!");
          this.noSnowHintCooldown = 4.0;
        }

        // Subtle lateral edge drift when carving hard
        const targetVx = fwdX * this.speed;
        const targetVz = fwdZ * this.speed;
        const grip = Math.min(1, safeDt * (5.2 + snowFactor * 4.2));
        this.vx += (targetVx - this.vx) * grip;
        this.vz += (targetVz - this.vz) * grip;

        const targetRoll = this.speed < 0.5 ? 0 : -steer * (0.48 + Math.min(0.22, this.speed * 0.008));
        this.carveRoll += (targetRoll - this.carveRoll) * Math.min(1, safeDt * 10);
        this.slopePitch += (Math.atan(-downSlope) * 0.7 - this.slopePitch) * Math.min(1, safeDt * 8);

        // Emit white snow spray on snow, or dark dirt/grass scrape particles when grinding to a halt on bare ground!
        const sprayIntensity = Math.abs(steer) * 0.9 + (throttle < 0 ? 1.1 : 0.18);
        if (onBareGround && this.speed > 1.2) {
          this.emitSpray(2, false, true);
        } else if (onGoodSnow && sprayIntensity > 0.25 && this.speed > 5.5) {
          const count = Math.min(4, Math.ceil(sprayIntensity * 2.6 * Math.min(1, snowFactor)));
          if (count > 0) this.emitSpray(count, false, false);
        } else if (onThinSnow && sprayIntensity > 0.25 && this.speed > 3.5) {
          this.emitSpray(2, false, Math.random() < 0.45);
        }
      } else {
        this.airTime += safeDt;
        this.vy -= 21.5 * safeDt;
        this.carveRoll *= 1 - Math.min(1, safeDt * 4);
      }

      // Advance world position & keep inside island bounds
      const halfWorld = (this.city.width * CELL_SIZE) / 2 - CELL_SIZE * 2;
      this.x = Math.max(-halfWorld, Math.min(halfWorld, this.x + this.vx * safeDt));
      this.z = Math.max(-halfWorld, Math.min(halfWorld, this.z + this.vz * safeDt));
      const groundY = sampleLiveTerrainHeight(this.city, this.x, this.z);

      if (this.airborne) {
        this.y += this.vy * safeDt;
        if (this.y <= groundY) {
          this.y = groundY;
          this.vy = 0;
          this.airborne = false;
          this.trickKind = null;
          this.trickSpinYaw = 0;
          this.trickFlipPitch = 0;
          this.trickLabel = "";
          this.emitSpray(8, false);
          if (this.pendingPoints > 0) {
            this.bankCombo("SAUBERE LANDUNG");
          }
        }
      } else {
        this.y = groundY;
      }

      // 5. Check Funpark Obstacles (Kicker, Pipe, Rail, Funbox)
      this.checkFunparkInteractions();
    }

    // 6. Animate airborne trick rotation
    if (this.trickKind) {
      this.trickTimer += safeDt;
      const t = Math.min(1, this.trickTimer / this.trickDuration);
      if (this.trickKind === "spin360") {
        this.trickSpinYaw = t * Math.PI * 2;
        this.trickFlipPitch = 0;
      } else if (this.trickKind === "backflip") {
        this.trickFlipPitch = -t * Math.PI * 2;
        this.trickSpinYaw = 0;
      } else {
        // Indy Grab: stylized mid-air tweak
        const env = Math.sin(t * Math.PI);
        this.trickSpinYaw = env * 0.55;
        this.trickFlipPitch = env * 0.25;
      }
      if (t >= 1) {
        this.trickKind = null;
        this.trickSpinYaw = 0;
        this.trickFlipPitch = 0;
      }
    }

    // 7. Update 3D snowboarder transform & particles
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.set(0, this.yaw, 0);
    const boardslideYaw = this.grinding ? 0.65 : 0;
    this.boardPivot.rotation.set(this.slopePitch + this.trickFlipPitch, this.trickSpinYaw + boardslideYaw, this.carveRoll);

    this.updateSpray(safeDt);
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
        yaw: this.yaw + this.trickSpinYaw + boardslideYaw,
        pitch: this.slopePitch + this.trickFlipPitch,
        roll: this.carveRoll,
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
      p.scale = spark ? 0.38 : 0.55 + Math.random() * 0.45;
      p.spark = spark;
      p.dirt = dirt;
      spawned += 1;
    }
  }

  private updateSpray(dt: number): void {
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
    this.sprayMesh.instanceMatrix.needsUpdate = true;
    if (this.sprayMesh.instanceColor) this.sprayMesh.instanceColor.needsUpdate = true;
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

    // 3P chase camera
    const backDist = 9.5 + Math.min(3.2, this.speed * 0.1);
    const camHeight = 4.6 + (this.airborne ? 1.1 : 0);
    const targetPos = this.tmpCamTarget.set(this.x - fwdX * backDist, this.y + camHeight, this.z - fwdZ * backDist);
    const targetLook = this.tmpLookTarget.set(this.x + fwdX * 8, this.y + 1.7, this.z + fwdZ * 8);

    if (!this.camInit) {
      this.camPos.copy(targetPos);
      this.camLook.copy(targetLook);
      this.camInit = true;
    } else {
      const blend = Math.min(1, dt * 7.5);
      this.camPos.lerp(targetPos, blend);
      this.camLook.lerp(targetLook, blend);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.fov += (58 + Math.min(10, this.speed * 0.28) - this.camera.fov) * Math.min(1, dt * 6);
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
      '    <button type="button" class="sb-trick-btn" data-sb-spin>360°</button>',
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
    this.camBtnEl?.addEventListener("click", () => this.toggleCamera());
    el.querySelector("[data-sb-reset]")?.addEventListener("click", () => this.resetToSummit());
    el.querySelector("[data-sb-exit]")?.addEventListener("click", () => this.stop(true));
    el.querySelector("[data-sb-jump]")?.addEventListener("pointerdown", (e) => { e.preventDefault(); this.triggerJump(); });
    el.querySelector("[data-sb-spin]")?.addEventListener("pointerdown", (e) => { e.preventDefault(); this.triggerTrick("spin360"); });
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
      if (this.sprayMesh) {
        this.scene.remove(this.sprayMesh);
        this.sprayMesh.geometry.dispose();
        (this.sprayMesh.material as THREE.Material).dispose();
        this.sprayMesh.dispose();
        this.sprayMesh = null;
      }
    }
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
