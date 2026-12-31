/**
 * 0.203: Reusable 85cc Motocross Pitbike self-drive controller (MX vs. ATV / MTX Tracks feeling).
 * Works identically on Erlebnispark Pitbike-Strecken (with lap timer) AND in City Freeride ("Pitbike rufen").
 * Features:
 * - Third-Person (elaborated AvatarRig rider + MX helmet) & First-Person (visible MX handlebars, number plate, gloved hands)
 * - Snappy 2-stroke acceleration + 85cc 2-stroke WebAudio synth + dirt dust puffs + suspension compression
 * - Preload/Jump. In the air the stick turns the bike: sideways = whip, back/forward = flip. The player brings it round himself.
 * - Landing across or upside down is a fall (see pitbikeAir.ts)
 */
import { FlickStick } from "./flickStick.ts";
import { PadStick } from "./padStick.ts";
import { sportGoals } from "./sportGoals.ts";
import { wearBike } from "./boardStyles.ts";
import { uploadUsed } from "../render/instanceUpload.ts";
import * as THREE from "three";
import type { OutsideVisibility } from "./replayModels.ts";
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import { RideMarker } from "../render/rideMarker.ts";
import { eyeFlip, eyeRoll } from "./eyeCam.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { buildPitbikeCockpit, buildPitbikeGroup, type PitbikeCockpitRig, type PitbikeRig } from "../render/pitbikeModel.ts";
import { PitbikeAir, Wheelie } from "./pitbikeAir.ts";
import { LapRecorder, ghostAt, loadBestLap, saveBestLap, trackKey, type BestLap, type LapPose } from "./pitbikeGhost.ts";
import { TrickChain, chainFactor } from "./trickChain.ts";
import { playSfx, updatePitbikeAudio } from "../audio/sfx.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import type { PitbikeLayout } from "../../../shared/src/index.ts";

export interface PitbikeGroundSample {
  y: number;
  launch: number;
  slopePitch: number;
}

export interface PitbikeRideHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  groundAt(x: number, z: number, heading: number): PitbikeGroundSample;
  clampPos(x: number, z: number): { x: number; z: number };
  /** Would a camera here look into a tree or a house? */
  viewBlocked?(x: number, y: number, z: number): boolean;
  onExit(x: number, z: number, yaw: number): void;
  riderConfig?: AvatarConfig;
  accentColor?: number;
  /** Optional track layout for lap timing in the Erlebnispark. */
  trackLayout?: PitbikeLayout | null;
  /** Title shown in HUD badge (e.g. track name or "Stadt-Freeride"). */
  label?: string;
}

const CRASH_SEC = 1.5;
const TOP_SPEED = 16.8; // ~60 km/h snappy 85cc pitbike feel
/** With turbo, and how long a full tank lasts. */
const TURBO_SPEED = 23;
const TURBO_SEC = 2.6;
/** Style points for a full tank. */
const TURBO_POINTS = 900;
const CHAIN_SEC = 6;
/** Rear axle behind the middle of the bike. */
const REAR_WHEEL = 0.7;

function flipName(flips: number): string {
  const n = Math.abs(flips);
  return (n >= 3 ? n + "× " : n === 2 ? "DOUBLE " : "") + (flips > 0 ? "BACKFLIP" : "FRONTFLIP");
}

const secText = (sec: number): string => sec.toFixed(1).replace(".", ",") + " s";
const gapText = (gap: number): string => (gap < 0 ? "−" : "+") + secText(Math.abs(gap));

export class PitbikeRide {
  private host: PitbikeRideHost | null = null;
  private bikeRig: PitbikeRig | null = null;
  private cockpitRig: PitbikeCockpitRig | null = null;
  private dustMesh: THREE.InstancedMesh | null = null;
  private readonly dustGeo = new THREE.DodecahedronGeometry(0.15, 0);
  private readonly dustMat = new THREE.MeshStandardMaterial({ color: 0xc29e74, roughness: 1, transparent: true, opacity: 0.56, depthWrite: false });
  private readonly dust: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number }[] = [];
  private readonly dummy = new THREE.Object3D();

  // Physics state
  private x = 0;
  private y = 0;
  private z = 0;
  private vy = 0;
  private yaw = 0; // 0 = +Z forward
  private speed = 0;
  private steer = 0;
  private lean = 0;
  /** Rider forward/backward weight: -1 = forward tuck / nose down, +1 = lean back / wheelie / nose up. */
  private riderWeight = 0;
  private readonly air = new PitbikeAir();
  private readonly wheelie = new Wheelie();
  private crashTimer = 0;
  private crashBack = false;
  private crashSide = 1;
  /** Left: bars, gas and brake. Right: the rider's weight, forward, back and to the sides. */
  private bars: PadStick | null = null;
  private body: PadStick | null = null;
  private heldW = false;
  private heldS = false;
  private readonly pad = { on: false, x: 0, y: 0, rx: 0, ry: 0, gas: false, brake: false, turbo: false };
  private padWas = 0;
  /** Weight back and then forward: springs loaded and let go. */
  private readonly preload = new FlickStick();
  private poppedAt = -9;
  private bodySide = 0;
  private comp = 0; // suspension compression
  private compVel = 0;
  private airborne = false;
  private airTime = 0;
  private flipsShown = 0;
  private preloadCooldown = 0;
  private camMode: "3p" | "1p" = "3p";
  private styleScore = 0;
  /** Seconds ridden: laps count these, so a stutter costs nobody a record. */
  private clock = 0;
  private lapStart = 0;
  private best: BestLap | null = null;
  private ghostKey = "";
  private readonly recorder = new LapRecorder();
  private ghostRig: PitbikeRig | null = null;
  private readonly ghostPose: LapPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  private rolling = false;
  private midSec = 0;
  private bestMid = 0;
  /** 0–1, filled by tricks. */
  private tank = 0;
  private turboOn = false;
  private fov = 52;
  private readonly chain = new TrickChain(CHAIN_SEC);
  private lapHalfPassed = false;
  private lapCount = 0;
  private popupTimer = 0;
  private origin = { x: 0, z: 0, yaw: 0 };
  private readonly marker = new RideMarker();

  // Input state
  private readonly keys = new Set<string>();
  private readonly touch = { turbo: false };

  // DOM HUD
  private hud: HTMLDivElement | null = null;
  private speedEl: HTMLElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private lapEl: HTMLElement | null = null;
  private airEl: HTMLElement | null = null;
  private turboEl: HTMLElement | null = null;
  private tankShown = -1;
  private camBtn: HTMLButtonElement | null = null;
  private popupEl: HTMLElement | null = null;

  // Camera smoothing helpers
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly tmpQ = new THREE.Quaternion();
  private readonly yawQ = new THREE.Quaternion();
  private readonly pitchQ = new THREE.Quaternion();
  private readonly rollQ = new THREE.Quaternion();
  private readonly axisY = new THREE.Vector3(0, 1, 0);
  private readonly axisX = new THREE.Vector3(1, 0, 0);
  private readonly axisZ = new THREE.Vector3(0, 0, 1);

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!this.host) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.code === "Escape") {
      e.preventDefault();
      this.stop();
      return;
    }
    if (e.code === "KeyC" || e.code === "KeyV") {
      e.preventDefault();
      this.toggleCamera();
      return;
    }
    if (e.code === "KeyT" || e.code === "KeyR") {
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === "KeyT") this.mark();
      else this.toStart();
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      if (!this.airborne) this.triggerPreloadHop();
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  get active(): boolean {
    return this.host !== null;
  }

  /** For the other players: bike with rider. */
  get pose(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; trick: string; grinding: boolean; airborne: boolean; lookSeed: number; gear: "pitbike" } | null {
    const rig = this.bikeRig;
    if (!rig) return null;
    const at = rig.root.position;
    const tilt = rig.body.rotation;
    return { x: at.x, y: at.y, z: at.z, yaw: this.yaw + tilt.y, pitch: tilt.x, roll: tilt.z, speed: Math.abs(this.speed), trick: "", grinding: false, airborne: this.airborne, lookSeed: 1, gear: "pitbike" };
  }

  get place(): { x: number; z: number } {
    return { x: this.x, z: this.z };
  }

  get mode(): "3p" | "1p" {
    return this.camMode;
  }

  start(host: PitbikeRideHost, startX: number, startZ: number, startYaw: number, initialCam: "3p" | "1p" = "3p"): void {
    this.stop(true);
    this.host = host;
    const g = host.groundAt(startX, startZ, startYaw);
    this.x = startX;
    this.y = g.y;
    this.z = startZ;
    this.vy = 0;
    this.yaw = startYaw;
    this.origin = { x: startX, z: startZ, yaw: startYaw };
    this.speed = 0;
    this.steer = 0;
    this.lean = 0;
    this.comp = 0;
    this.compVel = 0;
    this.airborne = false;
    this.airTime = 0;
    this.air.takeOff(0);
    this.wheelie.reset();
    this.crashTimer = 0;
    this.flipsShown = 0;
    this.preloadCooldown = 0;
    this.camMode = initialCam;
    this.styleScore = 0;
    this.clock = 0;
    this.lapStart = 0;
    this.rolling = false;
    this.midSec = 0;
    this.bestMid = 0;
    this.recorder.reset();
    this.tank = 0.35;
    this.tankShown = -1;
    this.turboOn = false;
    this.fov = 52;
    this.chain.reset();
    const lay = host.trackLayout;
    this.ghostKey = lay?.closed ? trackKey(lay.samples) : "";
    this.best = this.ghostKey ? loadBestLap(this.ghostKey) : null;
    if (this.best) this.showGhost(host);
    this.lapHalfPassed = false;
    this.lapCount = 0;
    this.popupTimer = 0;
    this.dust.length = 0;
    this.keys.clear();
    this.touch.turbo = false;
    this.preload.reset();
    this.poppedAt = -9;
    this.bodySide = 0;

    const accent = host.accentColor ?? 0xd94b26;
    this.bikeRig = buildPitbikeGroup(accent, { withRider: true, riderConfig: host.riderConfig, riderSeed: 85 });
    this.bikeRig.root.position.set(this.x, this.y, this.z);
    this.bikeRig.root.rotation.y = this.yaw;
    host.scene.add(this.bikeRig.root);

    this.cockpitRig = buildPitbikeCockpit(accent);
    this.cockpitRig.root.visible = this.camMode === "1p";
    host.camera.add(this.cockpitRig.root);
    if (!this.cockpitRig.root.parent) host.scene.add(host.camera);
    if (host.camera.parent !== host.scene) host.scene.add(host.camera);

    this.dustMesh = new THREE.InstancedMesh(this.dustGeo, this.dustMat, 80);
    this.dustMesh.count = 0;
    this.dustMesh.frustumCulled = false;
    host.scene.add(this.dustMesh);

    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.camPos.set(this.x - fx * 4.4, this.y + 2.2, this.z - fz * 4.4);
    this.camLook.set(this.x + fx * 3, this.y + 1.0, this.z + fz * 3);

    this.mountHud();
    document.body.classList.add("pitbike-mode");
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
  }

  stop(silent = false): void {
    const prevHost = this.host;
    if (!prevHost) return;
    this.host = null;
    updatePitbikeAudio(null);
    this.marker.clear();
    document.body.classList.remove("pitbike-mode");
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.keys.clear();

    if (this.bikeRig) {
      prevHost.scene.remove(this.bikeRig.root);
      disposeObject3D(this.bikeRig.root);
      this.bikeRig = null;
    }
    if (this.cockpitRig) {
      prevHost.camera.remove(this.cockpitRig.root);
      disposeObject3D(this.cockpitRig.root);
      this.cockpitRig = null;
    }
    if (this.ghostRig) {
      prevHost.scene.remove(this.ghostRig.root);
      disposeObject3D(this.ghostRig.root);
      this.ghostRig = null;
    }
    if (this.dustMesh) {
      prevHost.scene.remove(this.dustMesh);
      this.dustMesh.dispose();
      this.dustMesh = null;
    }
    if (this.hud) {
      this.hud.remove();
      sportGoals.end();
      this.hud = null;
      this.bars = this.body = null;
    }
    if (!silent) {
      // Convert bike yaw (+Z forward) back to walk camera yaw (-Z forward)
      const walkYaw = Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
      prevHost.onExit(this.x, this.z, walkYaw);
    }
  }

  /** Session marker: from here every new try starts. */
  private mark(): void {
    if (!this.host || this.crashTimer > 0) return;
    this.origin = { x: this.x, z: this.z, yaw: this.yaw };
    this.marker.set(this.host.scene, { x: this.x, y: this.y, z: this.z, yaw: this.yaw });
    playSfx("toggle");
  }

  private toStart(): void {
    if (!this.host) return;
    const { x, z, yaw } = this.origin;
    Object.assign(this, { x, z, yaw, y: this.host.groundAt(x, z, yaw).y, vy: 0, speed: 0, steer: 0, lean: 0, comp: 0, compVel: 0, airborne: false, airTime: 0, crashTimer: 0, flipsShown: 0, bodySide: 0, rolling: false, lapHalfPassed: false });
    this.air.takeOff(0);
    this.wheelie.reset();
    this.chain.reset();
    this.recorder.reset();
    this.camPos.set(x - Math.sin(yaw) * 4.4, this.y + 2.2, z - Math.cos(yaw) * 4.4);
    this.camLook.set(x + Math.sin(yaw) * 3, this.y + 1, z + Math.cos(yaw) * 3);
  }

  private readonly replayList: THREE.Object3D[] = [];
  get replayModels(): THREE.Object3D[] {
    this.replayList.length = 0;
    if (this.bikeRig) this.replayList.push(this.bikeRig.root);
    return this.replayList;
  }
  outsideView(v: OutsideVisibility): void {
    v.set(this.bikeRig?.root, true);
    v.set(this.cockpitRig?.root, false);
  }

  get models(): THREE.Object3D[] { return [this.bikeRig?.root, this.cockpitRig?.root].filter((root): root is THREE.Group => Boolean(root)); }

  toggleCamera(): void {
    this.camMode = this.camMode === "3p" ? "1p" : "3p";
    if (this.cockpitRig) this.cockpitRig.root.visible = this.camMode === "1p";
    if (this.bikeRig) this.bikeRig.root.visible = this.camMode === "3p";
    setRideButton(this.camBtn, this.camMode === "1p" ? "3. Person" : "1. Person");
  }

  private triggerPreloadHop(): void {
    if (this.preloadCooldown > 0 || this.crashTimer > 0) return;
    this.preloadCooldown = 0.45;
    // Snappy motocross preload bunny-hop / ramp boost
    this.vy = Math.max(this.vy, 4.6 + Math.min(2.6, Math.abs(this.speed) * 0.16));
    this.airborne = true;
    this.air.takeOff(-this.wheelie.angle);
    this.endWheelie(false);
    this.flipsShown = 0;
    this.comp = 0.14;
  }

  /** The best lap rides along, see-through. */
  private showGhost(host: PitbikeRideHost): void {
    if (this.ghostRig) return;
    const rig = buildPitbikeGroup(0x2f9c9c, { withRider: true, riderSeed: 12, detail: 0 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x8fd6cf, emissive: 0x2f9c9c, emissiveIntensity: 0.35, roughness: 0.5, transparent: true, opacity: 0.3, depthWrite: false });
    const old = new Set<THREE.Material>();
    rig.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) old.add(m);
      o.material = glass;
      o.castShadow = false;
    });
    old.forEach((m) => m.dispose());
    host.scene.add(rig.root);
    this.ghostRig = rig;
  }

  private moveGhost(): void {
    const rig = this.ghostRig;
    if (!rig || !this.best) return;
    const sec = this.clock - this.lapStart;
    const p = ghostAt(this.best, sec, this.ghostPose);
    // Not in the way: gone after its finish and when it rides inside the player
    rig.root.visible = sec < this.best.sec + 0.5 && (this.camMode === "3p" || Math.hypot(p.x - this.x, p.z - this.z) > 2);
    rig.root.position.set(p.x, p.y, p.z);
    rig.root.rotation.y = p.yaw;
    rig.body.rotation.x = p.pitch;
  }

  /** Style points: more in a chain, and they fill the turbo. */
  private earn(pts: number, chained: boolean): number {
    const worth = chained ? this.chain.land(pts) : pts;
    this.styleScore += worth;
    sportGoals.points(this.styleScore);
    if (chained) sportGoals.hit("chain", this.chain.count);
    this.tank = Math.min(1, this.tank + pts / TURBO_POINTS);
    return worth;
  }

  private chainText(): string {
    return this.chain.count > 1 ? " · KETTE ×" + chainFactor(this.chain.count).toLocaleString("de-DE") : "";
  }

  /** Front wheel down again (`landed`) or lost in a jump or fall. */
  private endWheelie(landed: boolean): void {
    const sec = this.wheelie.time;
    this.wheelie.reset();
    if (!landed || sec < 0.7) return;
    sportGoals.hit("wheelie", sec);
    sportGoals.did("Wheelie", sec >= 4 ? "Langer Wheelie" : "");
    const pts = this.earn(Math.round(sec * sec * 60 + sec * 90), true);
    this.showPopup("WHEELIE " + sec.toFixed(1) + "s! +" + pts + this.chainText());
  }

  /** Landed across or upside down, or tipped over backwards. */
  private crash(back = false): void {
    this.crashTimer = CRASH_SEC;
    this.crashBack = back;
    this.crashSide = Math.sign(this.air.whip) || (Math.random() < 0.5 ? -1 : 1);
    this.air.takeOff(0);
    this.chain.reset();
    this.turboOn = false;
    this.speed *= 0.55;
    this.showPopup(back ? "NACH HINTEN GEKIPPT!" : "STURZ! Vor der Landung gerade drehen");
    for (let k = 0; k < 14; k += 1) this.spawnDust(2);
  }

  private showPopup(text: string): void {
    this.popupTimer = 1.65;
    if (this.popupEl) {
      this.popupEl.textContent = text;
      this.popupEl.classList.add("show");
    }
  }

  update(dtRaw: number): void {
    if (!this.host || !this.bikeRig) return;
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));
    if (this.preloadCooldown > 0) this.preloadCooldown = Math.max(0, this.preloadCooldown - dt);

    this.clock += dt;
    // 1. Read inputs
    const down = this.crashTimer > 0;
    if (down) {
      this.crashTimer = Math.max(0, this.crashTimer - dt);
      if (this.crashTimer === 0) this.showPopup("WEITER GEHT'S!");
    }
    this.readPad();
    const { pad } = this;
    const bars = this.bars;
    const body = this.body;
    // With the thumb on the stick the bike drives; pulled back it brakes
    const riding = Boolean(bars && (bars.x !== 0 || bars.y !== 0));
    const brake = this.keys.has("KeyS") || this.keys.has("ArrowDown") || pad.brake || Boolean(bars && bars.y < -0.55);
    const gas = !down && !brake && (this.keys.has("KeyW") || this.keys.has("ArrowUp") || pad.gas || riding);
    const jumpHeld = this.keys.has("Space") || this.clock - this.poppedAt < 0.3 || this.preload.knees;

    const keySteer = (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0);
    const barsX = pad.x || (bars && Math.abs(bars.x) > 0.08 ? bars.x : 0);
    const steerIn = down ? 0 : barsX ? -barsX : keySteer;
    this.steer += (steerIn - this.steer) * Math.min(1, dt * 11);
    // In the air S/↓ and W/↑ lean back and forward as well: gas and brake do nothing up there
    // Gas (or brake) still held from the ramp is no flip: let go and press again up there
    if (!this.airborne) { this.heldW = this.keys.has("KeyW") || this.keys.has("ArrowUp"); this.heldS = this.keys.has("KeyS") || this.keys.has("ArrowDown"); }
    else {
      this.heldW &&= this.keys.has("KeyW") || this.keys.has("ArrowUp");
      this.heldS &&= this.keys.has("KeyS") || this.keys.has("ArrowDown");
    }
    const back = this.keys.has("KeyQ") || this.keys.has("KeyF") || this.keys.has("KeyK") || (this.airborne && !this.heldS && (this.keys.has("KeyS") || this.keys.has("ArrowDown")));
    const forth = this.keys.has("KeyZ") || this.keys.has("KeyY") || this.keys.has("KeyI") || (this.airborne && !this.heldW && (this.keys.has("KeyW") || this.keys.has("ArrowUp")));
    const leanY = -(pad.ry || body?.y || 0);
    const leanX = pad.rx || body?.x || (this.keys.has("KeyL") ? 1 : 0) - (this.keys.has("KeyJ") ? 1 : 0);
    const weightIn = down ? 0 : Math.abs(leanY) > 0.06 ? leanY : (back ? 1 : 0) - (forth ? 1 : 0);
    this.riderWeight += (weightIn - this.riderWeight) * Math.min(1, dt * 10);
    this.bodySide += ((down ? 0 : -leanX) - this.bodySide) * Math.min(1, dt * 11);

    // 2. Snappy 85cc 2-stroke longitudinal physics
    const wantTurbo = !down && (this.touch.turbo || pad.turbo || this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"));
    this.turboOn = wantTurbo && this.tank > 0 && (this.turboOn || this.tank > 0.12);
    if (this.turboOn) this.tank = Math.max(0, this.tank - dt / TURBO_SEC);
    this.chain.step(dt, this.airborne || this.wheelie.time > 0);
    if (!this.airborne) {
      if (down) this.speed *= Math.exp(-dt * 3.2);
      if (this.turboOn && !brake) {
        this.speed = Math.min(TURBO_SPEED, this.speed + 26 * dt);
      } else if (gas) {
        const boost = this.speed < 6 ? 21.5 : 13.5; // crisp 2-stroke powerband!
        // Faster than the engine alone after a turbo: let it run out softly
        this.speed = this.speed > TOP_SPEED ? Math.max(TOP_SPEED, this.speed - 4.5 * dt) : Math.min(TOP_SPEED, this.speed + boost * dt);
      } else if (brake) {
        if (this.speed > 0.5) this.speed = Math.max(0, this.speed - 24 * dt);
        else this.speed = Math.max(-4.5, this.speed - 9 * dt);
      } else {
        this.speed *= Math.max(0, 1 - dt * 2.1);
        if (Math.abs(this.speed) < 0.08) this.speed = 0;
      }
      const turnFactor = Math.min(1, Math.abs(this.speed) / 3.2) * (this.speed >= 0 ? 1 : -1);
      // Leaning forward (riderWeight < 0) sharpens front-end turn-in; leaning back slightly widens arc for wheelies
      const weightTurnMult = 1 - this.riderWeight * 0.16;
      const turnRate = (2.65 - Math.min(0.95, Math.abs(this.speed) / 22)) * weightTurnMult;
      // The body into the turn as well: a tighter line. Against it the bike runs wide. Alone it only drifts a little.
      const into = this.steer * this.bodySide;
      const turn = this.steer * (1 + 0.34 * Math.max(0, into) - 0.22 * Math.max(0, -into)) + this.bodySide * 0.12;
      this.yaw += turn * turnRate * turnFactor * dt;
    } else {
      // The stick turns the bike, not the flight path
      this.speed *= Math.max(0, 1 - dt * 0.25);
    }

    // 3. Move in XZ and sample ground
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const nextPos = this.host.clampPos(this.x + fx * this.speed * dt, this.z + fz * this.speed * dt);
    const wanted = Math.abs(this.speed) * dt;
    const got = Math.hypot(nextPos.x - this.x, nextPos.z - this.z);
    if (wanted > 0.01 && got < wanted * 0.9) {
      // Against something solid: along it with less speed, head-on a short bounce back
      if (got < wanted * 0.35) {
        if (Math.abs(this.speed) > 5) {
          this.comp = 0.2;
          for (let k = 0; k < 6; k += 1) this.spawnDust(1.3);
        }
        this.speed *= -0.22;
      } else this.speed *= Math.max(0.2, 1 - dt * 5);
    }
    this.x = nextPos.x;
    this.z = nextPos.z;

    const g = this.host.groundAt(this.x, this.z, this.yaw);

    // Launch off ramps (Step-Up, Kicker, Tabletop, Whoops) or city hill crests!
    if (!this.airborne && g.launch > 0.25 && this.speed > 5.0) {
      const weightPop = this.riderWeight > 0.25 ? 1 + this.riderWeight * 0.28 : this.riderWeight < -0.35 ? 0.86 : 1.0;
      const preloadBonus = (jumpHeld ? 1.22 : 1.0) * weightPop;
      this.vy = Math.max(this.vy, (3.2 + this.speed * 0.28) * g.launch * preloadBonus);
      this.airborne = true;
      this.air.takeOff(Math.max(-0.5, Math.min(0.3, -g.slopePitch)) - this.wheelie.angle * 0.6);
      this.endWheelie(false);
      this.flipsShown = 0;
    }

    // Vertical gravity & landing
    if (this.airborne || this.y > g.y + 0.05) {
      if (!this.airborne) {
        // Rolled off an edge
        this.airborne = true;
        this.air.takeOff(-g.slopePitch - this.wheelie.angle);
        this.endWheelie(false);
        this.flipsShown = 0;
      }
      this.airTime += dt;
      this.vy -= 13.8 * dt;
      this.y += this.vy * dt;

      // Body to a side = whip; the bars alone swing it out less
      const swing = Math.abs(this.bodySide) > 0.12 ? this.bodySide : barsX ? this.steer * 0.5 : this.steer;
      this.air.step(dt, swing, this.riderWeight, -g.slopePitch);
      const flips = Math.abs(this.air.flips);
      if (flips > this.flipsShown) {
        this.flipsShown = flips;
        this.showPopup(flipName(this.air.flips) + " – JETZT GERADE HALTEN!");
      }

      if (this.y <= g.y) {
        // Touchdown!
        const impact = Math.min(1, Math.abs(this.vy) / 10);
        this.y = g.y;
        this.vy = 0;
        this.airborne = false;
        this.comp = Math.min(0.26, 0.10 + impact * 0.18);
        this.compVel = 0;

        const grade = this.air.land(-g.slopePitch);
        const flips = this.air.flips;
        const whipDeg = Math.round((this.air.maxWhip * 180) / Math.PI);
        if (grade === "crash") {
          this.crash();
        } else {
          if (this.airTime > 0.45) sportGoals.hit("land");
          if (flips !== 0) sportGoals.hit("flips", Math.abs(flips));
          if (flips > 0) sportGoals.hit("backflip");
          if (flips !== 0) sportGoals.did(flips > 0 ? "Backflip" : "Frontflip", flips > 1 ? "Doppelter Backflip" : "");
          if (whipDeg > 24) {
            sportGoals.did("Whip", whipDeg >= 90 ? "Whip 90°" : "");
            sportGoals.hit("whip");
            sportGoals.hit("whipdeg", whipDeg);
          }
          let pts = 0;
          const labels: string[] = [];
          if (flips !== 0) {
            pts += Math.abs(flips) * 500;
            labels.push(flipName(flips));
          }
          if (whipDeg > 24) {
            pts += Math.round(whipDeg * 4.5);
            labels.push(whipDeg + "° WHIP");
          }
          if (this.airTime > 0.45) pts += Math.round(this.airTime * 110);
          if (grade === "shaky") {
            pts = Math.round(pts * 0.5);
            this.speed *= 0.7;
            labels.push("WACKELIG");
          } else if (labels.length === 0 && this.airTime > 0.45) {
            pts += 120;
            labels.push("SAUBERE LANDUNG");
          }
          if (pts > 0) {
            const trick = flips !== 0 || whipDeg > 24;
            // A clean trick throws the bike forward
            if (trick && grade === "clean") this.speed = Math.min(TURBO_SPEED, this.speed + 2.4);
            const worth = this.earn(pts, trick);
            if (labels.length > 0) this.showPopup(labels.join(" + ") + "! +" + worth + (trick ? this.chainText() : ""));
          }
        }
        // Spawn landing dirt burst
        for (let k = 0; k < 6; k += 1) this.spawnDust(1.4);
        this.airTime = 0;
      }
    } else {
      this.y = g.y;
      this.vy = 0;
      this.air.pitch = Math.atan2(Math.sin(this.air.pitch), Math.cos(this.air.pitch)) * (1 - Math.min(1, dt * 12));
      this.air.whip *= 1 - Math.min(1, dt * 12);
      if (this.crashTimer <= 0) {
        if (this.wheelie.step(dt, this.riderWeight, gas, brake, this.speed) === "over") {
          this.endWheelie(false);
          this.crash(true);
        } else if (this.wheelie.time > 0 && this.wheelie.angle < 0.12) this.endWheelie(true);
      }
    }

    // Suspension spring-damper recovery
    const springF = -this.comp * 52 - this.compVel * 11;
    this.compVel += springF * dt;
    this.comp = Math.max(-0.04, Math.min(0.28, this.comp + this.compVel * dt));

    // Lean into turns
    const targetLean = -(this.steer + this.bodySide * 0.35) * Math.min(0.46, Math.abs(this.speed) * 0.032);
    this.lean += (targetLean - this.lean) * Math.min(1, dt * 10);

    // 4. Update 3D Pitbike rig (Third-Person)
    this.bikeRig.root.visible = this.camMode === "3p";
    this.bikeRig.root.position.set(this.x, this.y - this.comp * 0.45, this.z);
    this.bikeRig.root.rotation.set(0, this.yaw, 0);
    // Ground wheelie / forward tuck from riderWeight; airborne pitch from airPitch + flipAngle
    const groundWeightPitch = this.riderWeight > 0
      ? -this.riderWeight * 0.05 - this.wheelie.angle
      : -this.riderWeight * 0.14;
    const bodyPitch = this.airborne
      ? this.air.pitch
      : (-g.slopePitch + groundWeightPitch + (gas ? -0.05 : brake ? 0.06 : 0));
    // After a fall the bike lies on its side for a moment, then it is picked up again
    const fallen = this.crashTimer > 0 ? Math.min(1, (CRASH_SEC - this.crashTimer) * 5) * Math.min(1, this.crashTimer * 2.6) : 0;
    const whip = this.air.whip;
    this.bikeRig.body.rotation.set(bodyPitch, whip, this.lean + whip * 0.34 + (this.crashBack ? this.crashSide * fallen * 0.35 : this.crashSide * fallen * 1.35));
    if (fallen > 0 && this.crashBack) this.bikeRig.body.rotation.x = -2.35 * fallen;
    // Turning on the rear wheel, not around the middle of the bike
    const up = this.airborne ? 0 : this.crashBack && fallen > 0 ? fallen * 1.05 : Math.sin(this.wheelie.angle) * REAR_WHEEL;
    this.bikeRig.root.position.y += up;
    // The rider moves on the bike: hips back or over the bars, shoulders into the turn
    if (this.bikeRig.rider) {
      const w = this.riderWeight;
      this.bikeRig.rider.position.set(this.bodySide * 0.1, 0.37 + Math.abs(w) * 0.03, -0.04 - w * 0.1);
      this.bikeRig.rider.rotation.set(-w * 0.2, 0, -this.bodySide * 0.24);
    }
    this.bikeRig.bars.rotation.y = this.steer * 0.36 - whip * 0.62;
    this.bikeRig.frontWheel.rotation.x += this.speed * dt * 3.1;
    this.bikeRig.rearWheel.rotation.x += (gas ? Math.max(this.speed, 6) : this.speed) * dt * 3.4;

    // 5. Update Camera (3P chase or 1P MX Cockpit with full 360° Backflip support!)
    const cam = this.host.camera;
    if (this.camMode === "3p") {
      let dist = 4.2 + Math.min(1.4, Math.abs(this.speed) * 0.08);
      for (let k = 0; k < 4 && this.host.viewBlocked?.(this.x - fx * dist, this.y + 2.15, this.z - fz * dist); k += 1) dist *= 0.72;
      const wantPosX = this.x - fx * dist;
      const wantPosY = this.y + 2.15 + (this.airborne ? 0.35 : 0);
      const wantPosZ = this.z - fz * dist;
      const follow = 1 - Math.exp(-dt * 8.5);
      this.camPos.x += (wantPosX - this.camPos.x) * follow;
      this.camPos.y += (wantPosY - this.camPos.y) * follow;
      this.camPos.z += (wantPosZ - this.camPos.z) * follow;

      const wantLookX = this.x + fx * 2.8;
      const wantLookY = this.y + 1.05;
      const wantLookZ = this.z + fz * 2.8;
      this.camLook.x += (wantLookX - this.camLook.x) * follow;
      this.camLook.y += (wantLookY - this.camLook.y) * follow;
      this.camLook.z += (wantLookZ - this.camLook.z) * follow;

      cam.position.copy(this.camPos);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.camLook);
      const wantFov = 52 + Math.max(0, Math.abs(this.speed) - 12) * 0.9;
      this.fov += (wantFov - this.fov) * (1 - Math.exp(-dt * 4));
      if (Math.abs(cam.fov - this.fov) > 0.05) {
        cam.fov = this.fov;
        cam.updateProjectionMatrix();
      }
    } else {
      // First-Person MX Cockpit camera
      const eyeY = this.y + 1.24 - this.comp * 0.52;
      cam.position.set(this.x + fx * 0.10, eyeY, this.z + fz * 0.10);
      // Bike forward is +Z at yaw=0; camera looks down -Z, so base camera yaw = this.yaw + Math.PI
      const camYaw = this.yaw + Math.PI;
      const basePitch = this.airborne ? -eyeFlip(this.air.pitch) : (g.slopePitch * 0.65 - 0.05 + this.wheelie.angle * 0.8);
      const camRoll = eyeRoll(-this.lean * 0.42 - whip * 0.18 - this.crashSide * fallen * 0.7);
      this.yawQ.setFromAxisAngle(this.axisY, camYaw);
      this.pitchQ.setFromAxisAngle(this.axisX, basePitch);
      this.rollQ.setFromAxisAngle(this.axisZ, camRoll);
      this.tmpQ.copy(this.yawQ).multiply(this.pitchQ).multiply(this.rollQ);
      cam.quaternion.copy(this.tmpQ);
      if (Math.abs(cam.fov - 72) > 0.2) {
        cam.fov = 72;
        cam.updateProjectionMatrix();
      }
      if (this.cockpitRig) {
        this.cockpitRig.root.visible = true;
        // Handlebars steer, compress on landing, and whip visibly in front of rider!
        this.cockpitRig.bars.position.set(whip * 0.08, -0.40 - this.comp * 0.16, -0.68);
        this.cockpitRig.bars.rotation.set(
          this.comp * 0.25 + (gas ? 0.04 : 0),
          this.steer * 0.24 - whip * 0.55,
          -this.steer * 0.12 - whip * 0.24,
        );
      }
    }
    cam.updateMatrixWorld();

    // 6. Dirt dust particles
    if (!this.airborne && Math.abs(this.speed) > 3.0 && Math.random() < dt * (this.turboOn ? 60 : gas ? 20 : 8)) {
      this.spawnDust(1.0);
    }
    this.updateDust(dt);

    // 7. Track lap timer (when riding on an Erlebnispark Pitbike-Strecke)
    if (this.host.trackLayout && this.host.trackLayout.closed && this.host.trackLayout.samples.length > 6) {
      const pts = this.host.trackLayout.samples;
      const startPt = pts[0]!;
      const midPt = pts[Math.floor(pts.length / 2)]!;
      // The clock starts with the first metre
      if (!this.rolling && Math.abs(this.speed) > 0.6) this.rolling = true;
      if (!this.rolling) this.lapStart = this.clock;
      const lapSec = this.clock - this.lapStart;
      this.recorder.add(lapSec, { x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: bodyPitch });
      const dMid = Math.hypot(this.x - midPt.x, this.z - midPt.z);
      if (dMid < 4.5 && !this.lapHalfPassed) {
        this.lapHalfPassed = true;
        this.midSec = lapSec;
        if (this.bestMid > 0) this.showPopup("HALBE RUNDE · " + gapText(lapSec - this.bestMid));
      }
      const dStart = Math.hypot(this.x - startPt.x, this.z - startPt.z);
      if (this.lapHalfPassed && dStart < 3.6) {
        this.lapHalfPassed = false;
        this.lapCount += 1;
        sportGoals.hit("lap");
        this.lapStart = this.clock;
        const old = this.best;
        if (lapSec > 3 && (!old || lapSec < old.sec)) {
          this.best = this.recorder.take(lapSec);
          this.bestMid = this.midSec;
          saveBestLap(this.ghostKey, this.best);
          if (old) sportGoals.hit("best");
          this.showGhost(this.host);
          this.showPopup(old ? "BESTZEIT " + secText(lapSec) + " · " + gapText(lapSec - old.sec) : "ERSTE ZEIT " + secText(lapSec) + " · Dein Geist fährt jetzt mit!");
        } else {
          this.recorder.reset();
          this.showPopup("RUNDE " + this.lapCount + " · " + secText(lapSec) + (old ? " · " + gapText(lapSec - old.sec) : ""));
        }
      }
      this.moveGhost();
    }

    // 8. 85cc 2-stroke engine sound
    updatePitbikeAudio({
      throttle: gas || this.turboOn ? 1 : 0,
      speed: Math.abs(this.speed),
      airborne: this.airborne,
      whip,
    });

    // 9. Update HUD readouts
    if (this.speedEl) this.speedEl.textContent = String(Math.round(Math.abs(this.speed) * 3.6)) + " km/h";
    if (this.scoreEl) this.scoreEl.textContent = String(this.styleScore) + " Style";
    if (this.lapEl && this.host.trackLayout?.closed) {
      const cur = "Runde " + secText(this.clock - this.lapStart);
      this.lapEl.textContent = this.best ? cur + " · Best " + secText(this.best.sec) : cur;
    }
    const tank = Math.round(this.tank * 50) * 2;
    if (this.turboEl && tank !== this.tankShown) {
      this.tankShown = tank;
      this.turboEl.style.setProperty("--tank", tank + "%");
      this.turboEl.classList.toggle("leer", tank < 12);
    }
    this.turboEl?.classList.toggle("an", this.turboOn);
    if (this.airEl) {
      if (this.airborne && this.airTime > 0.12) {
        this.airEl.textContent = "AIR " + this.airTime.toFixed(1) + "s";
        this.airEl.classList.add("on");
      } else if (this.wheelie.time > 0.15) {
        this.airEl.textContent = "WHEELIE " + this.wheelie.time.toFixed(1) + "s";
        this.airEl.classList.add("on");
      } else {
        this.airEl.classList.remove("on");
      }
    }
    if (this.popupTimer > 0) {
      this.popupTimer -= dt;
      if (this.popupTimer <= 0 && this.popupEl) this.popupEl.classList.remove("show");
    }
  }

  private spawnDust(scaleBoost: number): void {
    if (this.dust.length >= 76) return;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.dust.push({
      x: this.x - fx * 0.72 + (Math.random() - 0.5) * 0.25,
      y: this.y + 0.14,
      z: this.z - fz * 0.72 + (Math.random() - 0.5) * 0.25,
      vx: (-fx * 1.4 + (Math.random() - 0.5) * 1.1) * scaleBoost,
      vy: (0.85 + Math.random() * 0.7) * scaleBoost,
      vz: (-fz * 1.4 + (Math.random() - 0.5) * 1.1) * scaleBoost,
      age: 0,
      life: 0.42 + Math.random() * 0.28,
    });
  }

  private updateDust(dt: number): void {
    if (!this.dustMesh) return;
    let n = 0;
    for (let i = this.dust.length - 1; i >= 0; i -= 1) {
      const p = this.dust[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.dust.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 1.4 * dt;
      const frac = p.age / p.life;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.age * 3, p.age * 2, 0);
      this.dummy.scale.setScalar(0.5 + frac * 1.25);
      this.dummy.updateMatrix();
      this.dustMesh.setMatrixAt(n++, this.dummy.matrix);
    }
    this.dustMesh.count = n;
    this.dustMesh.visible = n > 0;
    if (n > 0) uploadUsed(this.dustMesh.instanceMatrix, this.dustMesh.count);
  }

  private mountHud(): void {
    const el = document.createElement("div");
    el.className = "pb-hud";
    const hasLap = Boolean(this.host?.trackLayout?.closed);
    const label = this.host?.label ?? "85 ccm Pitbike";
    el.innerHTML =
      '<div class="pb-top">' +
        '<div class="pb-badge">' +
          '<span class="pb-title">' + label + '</span>' +
          '<b class="pb-speed">0 km/h</b>' +
          '<span class="pb-score">0 Style</span>' +
          (hasLap ? '<span class="pb-lap">Runde 0,0 s</span>' : '') +
          '<span class="pb-air">AIR 0.0s</span>' +
        '</div>' +
        '<div class="pb-top-btns">' +
          '<button type="button" class="pb-btn pb-cam" title="Ansicht wechseln (C)">' + rideButtonInner("camera", this.camMode === "1p" ? "3. Person" : "1. Person") + '</button>' +
          '<button type="button" class="pb-btn" data-pb-act="mark" title="Marker hierher setzen (T)">' + rideButtonInner("flag", "Marker setzen") + '</button>' +
          '<button type="button" class="pb-btn" data-pb-act="spot" title="Zurück zum Start (R)">' + rideButtonInner("spot", "Zum Marker") + '</button>' +
          '<button type="button" class="pb-btn pb-exit" title="Absteigen">' + rideButtonInner("exit", "Absteigen") + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="pb-popup" aria-live="polite"></div>' +
      '<div class="sk-keys pb-tasten"><span><kbd>W A S D</kbd> fahren</span><span><kbd>I J K L</kbd> lehnen, zurück: Wheelie</span><span><kbd>Leertaste</kbd> Sprung</span><span><kbd>Umschalt</kbd> Turbo</span><span><kbd>T</kbd> Start setzen</span><span><kbd>R</kbd> zum Start</span><span>in der Luft:</span><span><kbd>J L</kbd> Whip</span><span><kbd>I K</kbd> Flip</span></div>' +
      '<div class="sk-pads">' +
        '<div class="sk-stick" data-pb-stick="bars" aria-label="Lenken, Gas und Bremse"><i></i><span class="t">Gas</span><span class="b">Bremse</span></div>' +
        '<div class="sk-stick sk-tricks" data-pb-stick="body" aria-label="Gewicht verlagern: zurück Wheelie, in der Luft zur Seite Whip, vor und zurück Flip"><i></i><span class="t">Vor</span><span class="l">Whip</span><span class="r">Whip</span><span class="b">Zurück</span></div>' +
      '</div>' +
      '<div class="pb-ctrl-right">' +
        '<button type="button" class="pb-pad pb-turbo" data-pb="turbo" aria-label="Turbo, wird durch Tricks voll">Turbo</button>' +
      '</div>';

    document.body.appendChild(el);
    const own = this.host?.accentColor ?? 0xd94b26;
    sportGoals.begin("bike", (design) => {
      if (this.bikeRig) wearBike(this.bikeRig.root, own, design);
      if (this.cockpitRig) wearBike(this.cockpitRig.root, own, design);
    });
    this.hud = el;
    this.speedEl = el.querySelector(".pb-speed");
    this.scoreEl = el.querySelector(".pb-score");
    this.lapEl = el.querySelector(".pb-lap");
    this.airEl = el.querySelector(".pb-air");
    this.popupEl = el.querySelector(".pb-popup");
    this.turboEl = el.querySelector(".pb-turbo");
    this.camBtn = el.querySelector(".pb-cam") as HTMLButtonElement | null;

    this.camBtn?.addEventListener("click", () => this.toggleCamera());
    el.querySelector('[data-pb-act="mark"]')?.addEventListener("click", () => this.mark());
    el.querySelector('[data-pb-act="spot"]')?.addEventListener("click", () => this.toStart());
    el.querySelector(".pb-exit")?.addEventListener("click", () => this.stop());

    const turbo = this.turboEl;
    const hold = (on: boolean): void => {
      this.touch.turbo = on;
      turbo?.classList.toggle("on", on);
    };
    turbo?.addEventListener("pointerdown", (e: PointerEvent) => {
      e.preventDefault();
      turbo.setPointerCapture(e.pointerId);
      hold(true);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) turbo?.addEventListener(type, () => hold(false));
    this.bars = new PadStick(el.querySelector<HTMLElement>('[data-pb-stick="bars"]')!, () => {});
    this.body = new PadStick(el.querySelector<HTMLElement>('[data-pb-stick="body"]')!, () => this.weightFlick(this.body?.x ?? 0, this.body?.y ?? 0));
  }

  /** Back and then quickly forward: the springs let go. Right before a ramp the jump gets higher, on the flat it is a hop. */
  private weightFlick(x: number, y: number): void {
    if (x === 0 && y === 0) {
      this.preload.reset();
      return;
    }
    if (this.preload.move(y, performance.now() / 1000) !== 1) return;
    this.poppedAt = this.clock;
    if (!this.airborne && this.wheelie.angle < 0.25) this.triggerPreloadHop();
  }

  /** Game controller like in the big motocross games: left stick bars, right stick body, triggers gas and brake. */
  private readPad(): void {
    const { pad } = this;
    const p = (navigator.getGamepads?.() ?? []).find((g) => g?.connected && g.axes.length >= 4);
    if (!p) {
      if (pad.on) Object.assign(pad, { on: false, x: 0, y: 0, rx: 0, ry: 0, gas: false, brake: false, turbo: false });
      return;
    }
    const axis = (i: number): number => (Math.abs(p.axes[i]!) > 0.14 ? p.axes[i]! : 0);
    const on = (i: number): boolean => Boolean(p.buttons[i]?.pressed);
    pad.on = true;
    pad.x = axis(0);
    pad.rx = axis(2);
    pad.ry = -axis(3);
    pad.gas = on(7);
    pad.brake = on(6);
    pad.turbo = on(5) || on(2);
    this.weightFlick(pad.rx, pad.ry);
    const now = (on(0) ? 1 : 0) | (on(8) || on(3) ? 2 : 0) | (on(1) ? 4 : 0) | (on(12) ? 8 : 0) | (on(13) ? 16 : 0);
    const fresh = now & ~this.padWas;
    this.padWas = now;
    if (fresh & 1 && !this.airborne) this.triggerPreloadHop();
    if (fresh & 2) this.toggleCamera();
    if (fresh & 4) return this.stop();
    if (fresh & 8) this.mark();
    if (fresh & 16) this.toStart();
  }
}
