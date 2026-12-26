/**
 * 0.206: Wakeboarden am Hafen — Tow-Rope Physics, Carving, V-Wake Jumps, Mid-Air Tricks,
 * 3D Wakeboarder (buildAvatarRig + sporty life vest), Spray Particles, 3P/1P Cameras,
 * Mobile-first Parkschild HUD (2D Virtual Thumbstick + Trick Buttons) & WebAudio.
 */
import * as THREE from "three";
import { disposeObject3D } from "../render/dispose3d.ts";
import type { CityState } from "../../../shared/src/index.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { playSfx, setAudioMode, unlockAudio, updateWakeboardAudio } from "../audio/sfx.ts";
import {
  AutoLoopBoatController,
  WAKE_WATER_Y,
  WakeTrail,
  buildWakeboardBoatRig,
  findOpenWaterLoop,
  isSafeOpenWater,
  type WakeBoatController,
  type WakeboardBoatRig,
} from "./wakeboardBoat.ts";

export type WakeboardTrickKind = "spin360" | "grab" | "backflip";

export interface WakeboardRideHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  city: CityState;
  harborCell: number;
  riderConfig?: AvatarConfig;
  /** Optional custom boat controller (future custom routes or 2-player co-op). */
  boatController?: WakeBoatController;
  onExit: (boatX: number, boatZ: number) => void;
}

export interface WakeboardPublicState {
  active: boolean;
  camMode: "3p" | "1p";
  boatX: number;
  boatZ: number;
  boatSpeedKmh: number;
  riderX: number;
  riderY: number;
  riderZ: number;
  ropeAngle: number;
  airborne: boolean;
  wipedOut: boolean;
  stylePoints: number;
  comboCount: number;
  lastTrick: string;
  tricksLanded: number;
}

interface SprayParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

interface WakeboardRiderRig {
  root: THREE.Group;
  boardPivot: THREE.Group;
  avatar: THREE.Group;
  handleAnchor: THREE.Object3D;
}

function buildWakeboardRiderRig(riderConfig?: AvatarConfig): WakeboardRiderRig {
  const root = new THREE.Group();
  const boardPivot = new THREE.Group();
  root.add(boardPivot);

  const boardDarkMat = new THREE.MeshStandardMaterial({ color: 0x10201b, roughness: 0.28, metalness: 0.14 });
  const boardRedMat = new THREE.MeshStandardMaterial({ color: 0xe2452b, roughness: 0.3, metalness: 0.1 });
  const boardGoldMat = new THREE.MeshStandardMaterial({ color: 0xf2b33d, roughness: 0.32, metalness: 0.25 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1d2623, roughness: 0.65, metalness: 0.08 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xe2452b, roughness: 0.56, metalness: 0.04 });
  const vestTrimMat = new THREE.MeshStandardMaterial({ color: 0x10201b, roughness: 0.7, metalness: 0.08 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xf2b33d, roughness: 0.35, metalness: 0.35 });

  // Detailed 3D twin-tip wakeboard aligned along +Z (forward)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 1.38), boardDarkMat);
  deck.position.set(0, 0.04, 0);
  deck.castShadow = true;
  boardPivot.add(deck);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.012, 1.12), boardRedMat);
  stripe.position.set(0, 0.066, 0);
  boardPivot.add(stripe);

  const goldAccent = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.86), boardGoldMat);
  goldAccent.position.set(0, 0.068, 0);
  boardPivot.add(goldAccent);

  for (const dir of [-1, 1] as const) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.28), boardRedMat);
    tip.position.set(0, 0.085, dir * 0.78);
    tip.rotation.x = -dir * 0.34;
    boardPivot.add(tip);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.08, 0.16), boardGoldMat);
    fin.position.set(0, -0.015, dir * 0.56);
    boardPivot.add(fin);
  }

  for (const dir of [-1, 1] as const) {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.16), bootMat);
    boot.position.set(0, 0.14, dir * 0.26);
    boot.rotation.y = dir * 0.22;
    boardPivot.add(boot);
  }

  // Elaborated resident character model (NEVER placeholder human boxes!)
  const baseCfg = riderConfig ?? defaultAvatarForSeed("wake-rider-206");
  const sportyCfg: AvatarConfig = {
    ...baseCfg,
    shirtStyle: "tee",
    accessory: baseCfg.accessory === "none" ? "sunglasses" : baseCfg.accessory,
  };
  const avatar = buildAvatarRig(sportyCfg);
  avatar.scale.setScalar(0.92);
  avatar.position.set(0, 0.07, 0);
  avatar.rotation.set(-0.08, -1.12, 0.04);
  boardPivot.add(avatar);

  // Sporty high-visibility life vest (Schwimmweste) layered cleanly around torso
  const vest = new THREE.Group();
  const vestFront = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.14), vestMat);
  vestFront.position.set(0, 0.9, 0.11);
  const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.12), vestMat);
  vestBack.position.set(0, 0.9, -0.1);
  vest.add(vestFront, vestBack);
  for (const side of [-1, 1] as const) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.28), vestMat);
    strap.position.set(side * 0.13, 1.1, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.045, 0.28), vestTrimMat);
    buckle.position.set(0, 0.8 + side * 0.08, 0);
    vest.add(strap, buckle);
  }
  avatar.add(vest);

  // Tow handle bar held forward in front of the wakeboarder
  const handleGroup = new THREE.Group();
  handleGroup.position.set(0.0, 0.96, 0.56);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.42, 10), handleMat);
  bar.rotation.z = Math.PI * 0.5;
  handleGroup.add(bar);
  for (const side of [-1, 1] as const) {
    const bridle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.32, 6), vestTrimMat);
    bridle.position.set(side * 0.095, 0, 0.13);
    bridle.rotation.x = Math.PI * 0.5;
    bridle.rotation.z = side * 0.58;
    handleGroup.add(bridle);
  }
  const handleAnchor = new THREE.Object3D();
  handleAnchor.position.set(0, 0, 0.27);
  handleGroup.add(handleAnchor);
  boardPivot.add(handleGroup);

  return { root, boardPivot, avatar, handleAnchor };
}

export class WakeboardRide {
  private host: WakeboardRideHost | null = null;
  private boatController: WakeBoatController | null = null;
  private boatRig: WakeboardBoatRig | null = null;
  private wakeTrail: WakeTrail | null = null;
  private riderRig: WakeboardRiderRig | null = null;
  private ropeSegments: THREE.Mesh[] = [];
  private ropeGeo: THREE.CylinderGeometry | null = null;
  private ropeMat: THREE.MeshStandardMaterial | null = null;
  private sprayMesh: THREE.InstancedMesh | null = null;
  private readonly sprayGeo = new THREE.SphereGeometry(0.088, 6, 5);
  private readonly sprayMat = new THREE.MeshStandardMaterial({
    color: 0xeefbff,
    roughness: 0.35,
    metalness: 0.02,
    transparent: true,
    opacity: 0.78,
  });
  private readonly particles: SprayParticle[] = [];
  private readonly maxParticles = 140;
  private readonly dummy = new THREE.Object3D();

  private elapsed = 0;
  private ropeLength = 13.5;
  private ropeAngle = 0;
  private angVel = 0;
  private riderX = 0;
  private riderY = WAKE_WATER_Y;
  private riderZ = 0;
  private riderVy = 0;
  private airborne = false;
  private airTime = 0;
  private edgeRoll = 0;
  private boardYaw = 0;
  private prevCrestFactor = 0;
  private jumpCooldown = 0;

  private activeTrick: WakeboardTrickKind | null = null;
  private trickProgress = 0;
  private trickDuration = 0.65;
  private trickSpinYaw = 0;
  private trickFlipPitch = 0;
  private trickGrabRoll = 0;
  private airCombo = 0;
  private airPoints = 0;
  private stylePoints = 0;
  private tricksLanded = 0;
  private lastTrickLabel = "";
  private calloutTimer = 0;
  private wipedOut = false;
  private wipeoutTimer = 0;

  private camMode: "3p" | "1p" = "3p";
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpMid = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  private readonly keys = new Set<string>();
  private stickX = 0;
  private stickY = 0;
  private scriptSteer: number | null = null;

  private hud: HTMLDivElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private speedEl: HTMLElement | null = null;
  private airBadgeEl: HTMLElement | null = null;
  private calloutEl: HTMLElement | null = null;
  private camBtnEl: HTMLButtonElement | null = null;
  private stickPointerId: number | null = null;
  private stickBaseEl: HTMLElement | null = null;
  private stickKnobEl: HTMLElement | null = null;

  get active(): boolean {
    return this.host !== null;
  }

  get state(): WakeboardPublicState {
    const b = this.boatController?.state;
    return {
      active: this.active,
      camMode: this.camMode,
      boatX: b ? b.x : 0,
      boatZ: b ? b.z : 0,
      boatSpeedKmh: b ? Math.round(b.speed * 2.15) : 0,
      riderX: this.riderX,
      riderY: this.riderY,
      riderZ: this.riderZ,
      ropeAngle: this.ropeAngle,
      airborne: this.airborne,
      wipedOut: this.wipedOut,
      stylePoints: this.stylePoints,
      comboCount: this.airCombo,
      lastTrick: this.lastTrickLabel,
      tricksLanded: this.tricksLanded,
    };
  }

  start(host: WakeboardRideHost, initialCam: "3p" | "1p" = "3p"): void {
    if (this.active) this.stop(false);
    this.host = host;
    this.camMode = initialCam;
    this.elapsed = 0;
    this.ropeAngle = 0.08;
    this.angVel = 0;
    this.riderVy = 0;
    this.airborne = false;
    this.airTime = 0;
    this.edgeRoll = 0;
    this.activeTrick = null;
    this.trickProgress = 0;
    this.trickSpinYaw = 0;
    this.trickFlipPitch = 0;
    this.trickGrabRoll = 0;
    this.airCombo = 0;
    this.airPoints = 0;
    this.stylePoints = 0;
    this.tricksLanded = 0;
    this.lastTrickLabel = "";
    this.calloutTimer = 0;
    this.wipedOut = false;
    this.wipeoutTimer = 0;
    this.jumpCooldown = 0;
    this.prevCrestFactor = 0;
    this.stickX = 0;
    this.stickY = 0;
    this.scriptSteer = null;
    this.particles.length = 0;

    if (host.boatController) {
      this.boatController = host.boatController;
    } else {
      const loop = findOpenWaterLoop(host.city, host.harborCell);
      this.boatController = new AutoLoopBoatController(loop, 16.5);
    }
    const boat = this.boatController.state;

    this.boatRig = buildWakeboardBoatRig();
    this.boatRig.root.position.set(boat.x, boat.y, boat.z);
    this.boatRig.root.rotation.set(0, boat.yaw, 0);
    host.scene.add(this.boatRig.root);

    this.wakeTrail = new WakeTrail();
    this.wakeTrail.reset(boat);
    host.scene.add(this.wakeTrail.mesh);

    this.riderRig = buildWakeboardRiderRig(host.riderConfig);
    host.scene.add(this.riderRig.root);

    this.ropeGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 6);
    this.ropeMat = new THREE.MeshStandardMaterial({
      color: 0xf6eed8,
      emissive: 0x3b3424,
      roughness: 0.45,
      metalness: 0.05,
    });
    this.ropeSegments = [];
    for (let i = 0; i < 8; i += 1) {
      const seg = new THREE.Mesh(this.ropeGeo, this.ropeMat);
      seg.frustumCulled = false;
      host.scene.add(seg);
      this.ropeSegments.push(seg);
    }

    this.sprayMesh = new THREE.InstancedMesh(this.sprayGeo, this.sprayMat, this.maxParticles);
    this.sprayMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sprayMesh.frustumCulled = false;
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxParticles; i += 1) {
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;
    host.scene.add(this.sprayMesh);

    this.syncRiderWorldFromRope(boat, 0);
    this.riderY = WAKE_WATER_Y;
    this.snapCamera(boat);

    document.body.classList.add("wakeboard-mode");
    this.mountHud();
    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    window.addEventListener("keyup", this.onKeyUp);

    unlockAudio();
    setAudioMode("normal");
    this.showCallout("WAKEBOARD BEREIT — CARVE ÜBER DIE WELLE!");
  }

  stop(notifyHost = true): void {
    const host = this.host;
    if (!host) return;
    const bx = this.boatController?.state.x ?? 0;
    const bz = this.boatController?.state.z ?? 0;

    this.host = null;
    this.boatController = null;
    this.keys.clear();
    this.scriptSteer = null;

    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    document.body.classList.remove("wakeboard-mode");
    this.unmountHud();

    if (this.boatRig) {
      host.scene.remove(this.boatRig.root);
      disposeObject3D(this.boatRig.root);
      this.boatRig = null;
    }
    if (this.wakeTrail) {
      host.scene.remove(this.wakeTrail.mesh);
      this.wakeTrail.dispose();
      this.wakeTrail = null;
    }
    if (this.riderRig) {
      host.scene.remove(this.riderRig.root);
      disposeObject3D(this.riderRig.root);
      this.riderRig = null;
    }
    for (const seg of this.ropeSegments) host.scene.remove(seg);
    this.ropeSegments = [];
    this.ropeGeo?.dispose();
    this.ropeMat?.dispose();
    this.ropeGeo = null;
    this.ropeMat = null;

    if (this.sprayMesh) {
      host.scene.remove(this.sprayMesh);
      this.sprayMesh.dispose();
      this.sprayMesh = null;
    }

    updateWakeboardAudio(null);
    setAudioMode("normal");

    if (notifyHost) {
      host.onExit(bx, bz);
    }
  }

  toggleCamera(mode?: "3p" | "1p"): void {
    if (!this.active) return;
    this.camMode = mode ?? (this.camMode === "3p" ? "1p" : "3p");
    if (this.camBtnEl) {
      this.camBtnEl.textContent = this.camMode === "3p" ? "1P-Sicht" : "3P-Sicht";
    }
    if (this.boatController) {
      this.snapCamera(this.boatController.state);
    }
  }

  setScriptSteer(value: number | null): void {
    this.scriptSteer = value === null ? null : Math.max(-1, Math.min(1, value));
  }

  triggerJump(): boolean {
    if (!this.active || this.wipedOut || this.airborne || this.jumpCooldown > 0) return false;
    const boat = this.boatController!.state;
    const wake = this.wakeTrail!.sampleAt(this.riderX, this.riderZ, boat);
    const carveBoost = Math.min(1.6, Math.abs(this.angVel) * 1.45);
    const wakeBoost = wake.crestFactor * 3.1;
    this.riderVy = 6.6 + wakeBoost + carveBoost;
    this.airborne = true;
    this.airTime = 0;
    this.airCombo = 0;
    this.airPoints = 0;
    this.jumpCooldown = 0.25;
    this.spawnSprayBurst(this.riderX, this.riderY + 0.1, this.riderZ, 16, 4.2);
    playSfx("splash");
    if (wake.crestFactor > 0.35) {
      this.showCallout("BIG WAKE JUMP!");
    }
    return true;
  }

  triggerTrick(kind: WakeboardTrickKind): boolean {
    if (!this.active || this.wipedOut) return false;
    if (!this.airborne) {
      this.triggerJump();
    }
    if (this.activeTrick) return false;

    this.activeTrick = kind;
    this.trickProgress = 0;
    this.trickDuration = kind === "backflip" ? 0.68 : kind === "spin360" ? 0.56 : 0.48;
    const basePts = kind === "backflip" ? 400 : kind === "spin360" ? 250 : 200;
    this.airCombo += 1;
    const pts = Math.round(basePts * (1 + (this.airCombo - 1) * 0.5));
    this.airPoints += pts;

    const label = kind === "backflip" ? "BACKFLIP" : kind === "spin360" ? "360° SPIN" : "INDY GRAB";
    this.lastTrickLabel = label + " +" + pts;
    this.showCallout(this.airCombo > 1 ? this.airCombo + "× COMBO · " + label + " +" + pts : label + " +" + pts);
    playSfx("whoosh");
    return true;
  }

  step(dt: number): void {
    const host = this.host;
    if (!host || !this.boatController || !this.boatRig || !this.wakeTrail || !this.riderRig) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += clampedDt;
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - clampedDt);

    let throttleInput = this.stickY;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) throttleInput = 1;
    else if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) throttleInput = -1;
    this.boatController.setSpeedFactor?.(1.0 + throttleInput * 0.24);

    const boat = this.boatController.step(clampedDt, this.elapsed);
    this.boatRig.root.position.set(boat.x, boat.y, boat.z);
    this.boatRig.root.rotation.set(0, boat.yaw, 0);
    this.boatRig.hull.rotation.set(-boat.pitch, 0, boat.roll);
    this.boatRig.propeller.rotation.z += clampedDt * 22;
    this.wakeTrail.update(boat, clampedDt, this.elapsed);

    if (Math.random() < 0.72) {
      const sinY = Math.sin(boat.yaw);
      const cosY = Math.cos(boat.yaw);
      const side = (Math.random() - 0.5) * 1.4;
      this.spawnParticle(
        boat.x - sinY * 2.7 + cosY * side,
        WAKE_WATER_Y + 0.14,
        boat.z - cosY * 2.7 - sinY * side,
        -sinY * 3.5 + cosY * side * 1.8,
        1.2 + Math.random() * 1.5,
        -cosY * 3.5 - sinY * side * 1.8,
        0.42 + Math.random() * 0.25,
        0.95 + Math.random() * 0.65,
      );
    }

    let steer = this.stickX;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) steer = -1;
    else if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) steer = 1;
    if (this.scriptSteer !== null) steer = this.scriptSteer;

    if (this.wipedOut) {
      this.wipeoutTimer -= clampedDt;
      this.ropeAngle *= Math.max(0, 1 - clampedDt * 2.4);
      this.angVel *= 0.85;
      if (this.wipeoutTimer <= 0) {
        this.wipedOut = false;
        this.showCallout("WIEDER AUF DEM BOARD!");
      }
    } else {
      const carveForce = this.airborne ? steer * 1.15 : steer * 6.2;
      const pendulumRestore = -Math.sin(this.ropeAngle) * (this.airborne ? 0.6 : 1.9);
      const centrifugal = -boat.turnRate * 0.55;
      this.angVel += (carveForce + pendulumRestore + centrifugal) * clampedDt;
      this.angVel *= Math.exp(-(this.airborne ? 1.2 : 3.4) * clampedDt);
      this.ropeAngle += this.angVel * clampedDt;

      const maxAngle = 1.18;
      if (this.ropeAngle > maxAngle) {
        this.ropeAngle = maxAngle;
        this.angVel = Math.min(0, this.angVel * -0.2);
      } else if (this.ropeAngle < -maxAngle) {
        this.ropeAngle = -maxAngle;
        this.angVel = Math.max(0, this.angVel * -0.2);
      }

      const sinB = Math.sin(boat.yaw + this.ropeAngle);
      const cosB = Math.cos(boat.yaw + this.ropeAngle);
      const testX = boat.x - sinB * this.ropeLength;
      const testZ = boat.z - cosB * this.ropeLength;
      if (!isSafeOpenWater(host.city, testX, testZ, 2.2)) {
        this.ropeAngle *= Math.max(0, 1 - clampedDt * 5.0);
        this.angVel *= 0.6;
      }
    }

    this.syncRiderWorldFromRope(boat, clampedDt);

    const wake = this.wakeTrail.sampleAt(this.riderX, this.riderZ, boat);
    const surfaceY = WAKE_WATER_Y + wake.height;

    if (!this.airborne && !this.wipedOut) {
      this.riderY = surfaceY;
      const crossingCrest = wake.crestFactor > 0.68 && this.prevCrestFactor <= 0.68;
      const lateralSpeed = Math.abs(this.angVel) * this.ropeLength;
      if (crossingCrest && lateralSpeed > 9.5 && this.jumpCooldown <= 0) {
        this.riderVy = 6.2 + Math.min(3.8, (lateralSpeed - 8) * 0.42);
        this.airborne = true;
        this.airTime = 0;
        this.airCombo = 0;
        this.airPoints = 0;
        this.jumpCooldown = 0.35;
        this.spawnSprayBurst(this.riderX, this.riderY + 0.1, this.riderZ, 18, 4.5);
        playSfx("splash");
        this.showCallout("WAKE LAUNCH!");
      }

      const carveIntensity = Math.min(1, Math.abs(steer) * 0.65 + Math.abs(this.angVel) * 0.85);
      if (carveIntensity > 0.18) {
        const count = carveIntensity > 0.6 ? 2 : 1;
        const sideDir = Math.sign(steer || this.angVel || 1);
        const rx = Math.cos(this.boardYaw);
        const rz = -Math.sin(this.boardYaw);
        const fx = Math.sin(this.boardYaw);
        const fz = Math.cos(this.boardYaw);
        for (let i = 0; i < count; i += 1) {
          this.spawnParticle(
            this.riderX - rx * sideDir * 0.25,
            this.riderY + 0.08,
            this.riderZ - rz * sideDir * 0.25,
            -rx * sideDir * (2.6 + carveIntensity * 3.8) - fx * 2.2 + (Math.random() - 0.5) * 1.1,
            1.4 + carveIntensity * 2.4 + Math.random() * 0.9,
            -rz * sideDir * (2.6 + carveIntensity * 3.8) - fz * 2.2 + (Math.random() - 0.5) * 1.1,
            0.35 + Math.random() * 0.25,
            0.7 + carveIntensity * 0.65,
          );
        }
      }
    } else if (this.airborne) {
      this.airTime += clampedDt;
      this.riderVy -= 15.8 * clampedDt;
      this.riderY += this.riderVy * clampedDt;

      if (this.activeTrick) {
        this.trickProgress += clampedDt / this.trickDuration;
        const p = Math.min(1, this.trickProgress);
        if (this.activeTrick === "spin360") {
          this.trickSpinYaw = p * Math.PI * 2;
        } else if (this.activeTrick === "backflip") {
          this.trickFlipPitch = -p * Math.PI * 2;
        } else if (this.activeTrick === "grab") {
          this.trickGrabRoll = Math.sin(p * Math.PI) * 0.85;
        }
        if (this.trickProgress >= 1) {
          this.activeTrick = null;
          this.trickProgress = 0;
          this.trickSpinYaw = 0;
          this.trickFlipPitch = 0;
          this.trickGrabRoll = 0;
        }
      }

      if (this.riderY <= surfaceY && this.riderVy <= 0) {
        this.riderY = surfaceY;
        this.riderVy = 0;
        this.airborne = false;

        const badLanding = this.activeTrick === "backflip" && this.trickProgress > 0.2 && this.trickProgress < 0.78;
        this.activeTrick = null;
        this.trickProgress = 0;
        this.trickSpinYaw = 0;
        this.trickFlipPitch = 0;
        this.trickGrabRoll = 0;

        if (badLanding) {
          this.wipedOut = true;
          this.wipeoutTimer = 1.05;
          this.airCombo = 0;
          this.airPoints = 0;
          this.spawnSprayBurst(this.riderX, surfaceY + 0.1, this.riderZ, 28, 6.2);
          playSfx("splash");
          this.showCallout("WIPEOUT! SPLASH!");
        } else {
          const airBonus = this.airTime > 0.55 ? Math.round(this.airTime * 100) : 0;
          const totalAward = this.airPoints + airBonus;
          if (totalAward > 0) {
            this.stylePoints += totalAward;
            if (this.airCombo > 0) this.tricksLanded += this.airCombo;
            this.showCallout(
              this.airCombo > 0
                ? "CLEAN LANDING · +" + totalAward + " STYLE!"
                : "WAKE JUMP · +" + totalAward + " STYLE",
            );
          }
          this.airCombo = 0;
          this.airPoints = 0;
          this.spawnSprayBurst(this.riderX, surfaceY + 0.08, this.riderZ, 18, 4.6);
          playSfx("splash");
        }
      }
    } else {
      this.riderY = WAKE_WATER_Y - 0.18;
    }
    this.prevCrestFactor = wake.crestFactor;

    const targetEdge = this.wipedOut ? 1.15 : Math.max(-0.68, Math.min(0.68, -steer * 0.55 - this.angVel * 0.32));
    this.edgeRoll += (targetEdge - this.edgeRoll) * Math.min(1, clampedDt * 9);
    const carveYawOffset = this.wipedOut ? 0 : steer * 0.34 + this.angVel * 0.25;
    const toBoatYaw = Math.atan2(boat.x - this.riderX, boat.z - this.riderZ);
    this.boardYaw = toBoatYaw + carveYawOffset;

    this.riderRig.root.position.set(this.riderX, this.riderY, this.riderZ);
    this.riderRig.root.rotation.set(0, this.boardYaw, 0);
    this.riderRig.boardPivot.rotation.set(
      this.trickFlipPitch + (this.airborne ? -0.14 : -wake.crestFactor * 0.18),
      this.trickSpinYaw,
      this.edgeRoll + this.trickGrabRoll,
    );
    this.riderRig.avatar.visible = this.camMode === "3p";

    this.riderRig.root.updateMatrixWorld(true);
    this.riderRig.handleAnchor.getWorldPosition(this.tmpA);
    this.updateRopeMesh(boat.towerWorld, this.tmpA);

    this.stepParticles(clampedDt);
    this.updateCamera(boat, clampedDt);
    this.updateHud(boat, clampedDt);
    updateWakeboardAudio({
      speed: Math.min(1, boat.speed / 22),
      carve: this.airborne ? 0 : Math.min(1, Math.abs(steer) * 0.5 + Math.abs(this.angVel) * 0.9),
      airborne: this.airborne,
    });
  }

  private syncRiderWorldFromRope(boat: { x: number; z: number; yaw: number }, _dt: number): void {
    const trailAngle = boat.yaw + this.ropeAngle;
    this.riderX = boat.x - Math.sin(trailAngle) * this.ropeLength;
    this.riderZ = boat.z - Math.cos(trailAngle) * this.ropeLength;
  }

  private updateRopeMesh(towerPos: THREE.Vector3, handlePos: THREE.Vector3): void {
    const segCount = this.ropeSegments.length;
    if (segCount === 0) return;
    const sag = this.airborne ? 0.18 : 0.08;
    let prevX = towerPos.x;
    let prevY = towerPos.y;
    let prevZ = towerPos.z;

    for (let i = 0; i < segCount; i += 1) {
      const t = (i + 1) / segCount;
      const arc = Math.sin(t * Math.PI) * sag;
      const nx = towerPos.x + (handlePos.x - towerPos.x) * t;
      const ny = towerPos.y + (handlePos.y - towerPos.y) * t - arc;
      const nz = towerPos.z + (handlePos.z - towerPos.z) * t;

      this.tmpB.set(prevX, prevY, prevZ);
      this.tmpDir.set(nx - prevX, ny - prevY, nz - prevZ);
      const len = Math.max(0.001, this.tmpDir.length());
      this.tmpMid.set((prevX + nx) * 0.5, (prevY + ny) * 0.5, (prevZ + nz) * 0.5);

      const seg = this.ropeSegments[i]!;
      seg.position.copy(this.tmpMid);
      seg.scale.set(1, len, 1);
      seg.quaternion.setFromUnitVectors(this.upVec, this.tmpDir.divideScalar(len));

      prevX = nx;
      prevY = ny;
      prevZ = nz;
    }
  }

  private snapCamera(boat: { x: number; y: number; z: number; yaw: number }): void {
    const host = this.host;
    if (!host) return;
    const desired = this.computeCameraTargets(boat);
    this.camPos.copy(desired.pos);
    this.camLook.copy(desired.look);
    host.camera.position.copy(this.camPos);
    host.camera.lookAt(this.camLook);
  }

  private computeCameraTargets(boat: { x: number; y: number; z: number; yaw: number }): {
    pos: THREE.Vector3;
    look: THREE.Vector3;
  } {
    const toBoatX = boat.x - this.riderX;
    const toBoatZ = boat.z - this.riderZ;
    const dist = Math.max(0.001, Math.hypot(toBoatX, toBoatZ));
    const dirX = toBoatX / dist;
    const dirZ = toBoatZ / dist;

    if (this.camMode === "1p") {
      const pos = new THREE.Vector3(
        this.riderX - dirX * 0.15,
        this.riderY + 1.52,
        this.riderZ - dirZ * 0.15,
      );
      const look = new THREE.Vector3(
        boat.x,
        boat.y + 1.25 + (this.airborne ? 0.35 : 0),
        boat.z,
      );
      return { pos, look };
    }

    const pos = new THREE.Vector3(
      this.riderX - dirX * 6.4,
      Math.max(WAKE_WATER_Y + 2.2, this.riderY * 0.55 + 2.95),
      this.riderZ - dirZ * 6.4,
    );
    const look = new THREE.Vector3(
      this.riderX + dirX * 6.8,
      WAKE_WATER_Y + 1.35 + (this.riderY - WAKE_WATER_Y) * 0.38,
      this.riderZ + dirZ * 6.8,
    );
    return { pos, look };
  }

  private updateCamera(boat: { x: number; y: number; z: number; yaw: number }, dt: number): void {
    const host = this.host;
    if (!host) return;
    const desired = this.computeCameraTargets(boat);
    const posLerp = Math.min(1, dt * (this.camMode === "1p" ? 18 : 7.5));
    const lookLerp = Math.min(1, dt * (this.camMode === "1p" ? 18 : 9.5));
    this.camPos.lerp(desired.pos, posLerp);
    this.camLook.lerp(desired.look, lookLerp);
    host.camera.position.copy(this.camPos);
    host.camera.lookAt(this.camLook);
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    scale: number,
  ): void {
    if (this.particles.length >= this.maxParticles) {
      this.particles.shift();
    }
    this.particles.push({ x, y, z, vx, vy, vz, age: 0, life, scale });
  }

  private spawnSprayBurst(x: number, y: number, z: number, count: number, speed: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = (0.35 + Math.random() * 0.65) * speed;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 0.5,
        y,
        z + (Math.random() - 0.5) * 0.5,
        Math.cos(a) * r,
        1.6 + Math.random() * speed * 0.85,
        Math.sin(a) * r,
        0.45 + Math.random() * 0.35,
        0.85 + Math.random() * 0.75,
      );
    }
  }

  private stepParticles(dt: number): void {
    if (!this.sprayMesh) return;
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }

    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = this.particles[i];
      if (!p) {
        this.dummy.scale.setScalar(0.0001);
        this.dummy.position.set(0, -50, 0);
      } else {
        const t = p.age / p.life;
        const s = p.scale * (1 - t * 0.75);
        this.dummy.position.set(p.x, Math.max(WAKE_WATER_Y, p.y), p.z);
        this.dummy.scale.setScalar(Math.max(0.01, s));
      }
      this.dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;
  }

  private showCallout(text: string): void {
    if (!this.calloutEl) return;
    this.calloutEl.textContent = text;
    this.calloutEl.classList.add("show");
    this.calloutTimer = 1.9;
  }

  private updateHud(boat: { speed: number }, dt: number): void {
    if (this.scoreEl) this.scoreEl.textContent = this.stylePoints + " Pkt";
    if (this.speedEl) this.speedEl.textContent = Math.round(boat.speed * 2.15) + " km/h";
    if (this.airBadgeEl) {
      this.airBadgeEl.textContent = this.wipedOut ? "WIPEOUT" : this.airborne ? "AIRTIME!" : "WAKE";
      this.airBadgeEl.classList.toggle("air", this.airborne);
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0 && this.calloutEl) {
        this.calloutEl.classList.remove("show");
      }
    }
  }

  private mountHud(): void {
    this.unmountHud();
    const hud = document.createElement("div");
    hud.id = "wakeboard-hud";
    hud.className = "wakeboard-hud";
    const camLabel = this.camMode === "3p" ? "1P-Sicht" : "3P-Sicht";
    hud.innerHTML = [
      '<div class="wb-top">',
      '  <div class="wb-badge">',
      '    <span class="wb-title">WAKEBOARD</span>',
      '    <span class="wb-stat wb-score" data-role="score">0 Pkt</span>',
      '    <span class="wb-stat" data-role="speed">35 km/h</span>',
      '    <span class="wb-chip" data-role="air">WAKE</span>',
      '  </div>',
      '  <div class="wb-actions">',
      '    <button type="button" class="wb-btn" data-act="cam">' + camLabel + '</button>',
      '    <button type="button" class="wb-btn wb-btn-exit" data-act="exit">Beenden</button>',
      '  </div>',
      '</div>',
      '<div class="wb-callout" data-role="callout" aria-live="polite"></div>',
      '<div class="wb-bottom">',
      '  <div class="wb-stick-wrap">',
      '    <div class="wb-stick-base" data-role="stick" aria-label="Carven & Tempo Joystick">',
      '      <span class="wb-stick-lbl wb-lbl-l">L</span>',
      '      <span class="wb-stick-lbl wb-lbl-r">R</span>',
      '      <span class="wb-stick-lbl wb-lbl-u">GAS</span>',
      '      <span class="wb-stick-lbl wb-lbl-d">SLOW</span>',
      '      <div class="wb-stick-knob" data-role="knob"></div>',
      '    </div>',
      '    <span class="wb-hint">A/D Carven · Leertaste Sprung · Q/E/F Tricks · C Sicht</span>',
      '  </div>',
      '  <div class="wb-trick-pad">',
      '    <button type="button" class="wb-trick-btn wb-jump-btn" data-act="jump">Sprung</button>',
      '    <div class="wb-trick-row">',
      '      <button type="button" class="wb-trick-btn" data-act="spin360">360°</button>',
      '      <button type="button" class="wb-trick-btn" data-act="grab">Grab</button>',
      '      <button type="button" class="wb-trick-btn wb-flip-btn" data-act="backflip">Backflip</button>',
      '    </div>',
      '  </div>',
      '</div>',
    ].join("");
    document.body.appendChild(hud);
    this.hud = hud;
    this.scoreEl = hud.querySelector('[data-role="score"]');
    this.speedEl = hud.querySelector('[data-role="speed"]');
    this.airBadgeEl = hud.querySelector('[data-role="air"]');
    this.calloutEl = hud.querySelector('[data-role="callout"]');
    this.camBtnEl = hud.querySelector('[data-act="cam"]');
    this.stickBaseEl = hud.querySelector('[data-role="stick"]');
    this.stickKnobEl = hud.querySelector('[data-role="knob"]');

    hud.querySelector('[data-act="exit"]')?.addEventListener("click", () => this.stop(true));
    hud.querySelector('[data-act="cam"]')?.addEventListener("click", () => this.toggleCamera());
    hud.querySelector('[data-act="jump"]')?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.triggerJump();
    });
    hud.querySelector('[data-act="spin360"]')?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.triggerTrick("spin360");
    });
    hud.querySelector('[data-act="grab"]')?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.triggerTrick("grab");
    });
    hud.querySelector('[data-act="backflip"]')?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.triggerTrick("backflip");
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
    this.airBadgeEl = null;
    this.calloutEl = null;
    this.camBtnEl = null;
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
    this.stickX = dx / maxR;
    this.stickY = -dy / maxR;
    if (this.stickKnobEl) {
      this.stickKnobEl.style.transform = "translate(calc(-50% + " + dx.toFixed(1) + "px), calc(-50% + " + dy.toFixed(1) + "px))";
    }
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (e.code === "Escape") {
      e.preventDefault();
      this.stop(true);
      return;
    }
    if (e.code === "KeyC") {
      e.preventDefault();
      this.toggleCamera();
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      this.triggerJump();
      return;
    }
    if (e.code === "KeyQ" || e.code === "Digit1") {
      e.preventDefault();
      this.triggerTrick("spin360");
      return;
    }
    if (e.code === "KeyE" || e.code === "Digit2") {
      e.preventDefault();
      this.triggerTrick("grab");
      return;
    }
    if (e.code === "KeyF" || e.code === "Digit3") {
      e.preventDefault();
      this.triggerTrick("backflip");
      return;
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };
}
