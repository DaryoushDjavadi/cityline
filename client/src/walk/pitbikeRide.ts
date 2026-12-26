/**
 * 0.203: Reusable 85cc Motocross Pitbike self-drive controller (MX vs. ATV / MTX Tracks feeling).
 * Works identically on Erlebnispark Pitbike-Strecken (with lap timer) AND in City Freeride ("Pitbike rufen").
 * Features:
 * - Third-Person (elaborated AvatarRig rider + MX helmet) & First-Person (visible MX handlebars, number plate, gloved hands)
 * - Snappy 2-stroke acceleration + 85cc 2-stroke WebAudio synth + dirt dust puffs + suspension compression
 * - Preload/Jump, stylish Air Whips (Space / Whip button + Steer), and full 360° Air Backflips (F / Flip button)
 * - Safe low-height landing catch & transient trick popups ("BACKFLIP!", "WHIP!", "AIR TIME")
 */
import * as THREE from "three";
import { disposeObject3D } from "../render/dispose3d.ts";
import { buildPitbikeCockpit, buildPitbikeGroup, type PitbikeCockpitRig, type PitbikeRig } from "../render/pitbikeModel.ts";
import { updatePitbikeAudio } from "../audio/sfx.ts";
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
  onExit(x: number, z: number, yaw: number): void;
  riderConfig?: AvatarConfig;
  accentColor?: number;
  /** Optional track layout for lap timing in the Erlebnispark. */
  trackLayout?: PitbikeLayout | null;
  /** Title shown in HUD badge (e.g. track name or "Stadt-Freeride"). */
  label?: string;
}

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
  private airPitch = 0;
  private joyX = 0;
  private joyY = 0;
  private joyPointerId: number | null = null;
  private comp = 0; // suspension compression
  private compVel = 0;
  private airborne = false;
  private airTime = 0;
  private whip = 0;
  private maxWhipInAir = 0;
  private flipActive = false;
  private flipAngle = 0; // 0..2*PI backward pitch
  private flipsInAir = 0;
  private preloadCooldown = 0;
  private camMode: "3p" | "1p" = "3p";
  private styleScore = 0;
  private lapStart = 0;
  private bestLap = 0;
  private lapHalfPassed = false;
  private lapCount = 0;
  private popupTimer = 0;

  // Input state
  private readonly keys = new Set<string>();
  private readonly touch = { gas: false, brake: false, left: false, right: false, whip: false, flip: false };

  // DOM HUD
  private hud: HTMLDivElement | null = null;
  private speedEl: HTMLElement | null = null;
  private scoreEl: HTMLElement | null = null;
  private lapEl: HTMLElement | null = null;
  private airEl: HTMLElement | null = null;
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
    if (e.code === "KeyF" || e.code === "KeyE") {
      e.preventDefault();
      this.triggerBackflip();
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
    this.speed = 0;
    this.steer = 0;
    this.lean = 0;
    this.comp = 0;
    this.compVel = 0;
    this.airborne = false;
    this.airTime = 0;
    this.whip = 0;
    this.maxWhipInAir = 0;
    this.flipActive = false;
    this.flipAngle = 0;
    this.flipsInAir = 0;
    this.preloadCooldown = 0;
    this.camMode = initialCam;
    this.styleScore = 0;
    this.lapStart = performance.now();
    this.bestLap = 0;
    this.lapHalfPassed = false;
    this.lapCount = 0;
    this.popupTimer = 0;
    this.dust.length = 0;
    this.keys.clear();
    this.touch.gas = this.touch.brake = this.touch.left = this.touch.right = this.touch.whip = this.touch.flip = false;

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
    if (this.dustMesh) {
      prevHost.scene.remove(this.dustMesh);
      this.dustMesh.dispose();
      this.dustMesh = null;
    }
    if (this.hud) {
      this.hud.remove();
      this.hud = null;
    }
    if (!silent) {
      // Convert bike yaw (+Z forward) back to walk camera yaw (-Z forward)
      const walkYaw = Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
      prevHost.onExit(this.x, this.z, walkYaw);
    }
  }

  toggleCamera(): void {
    this.camMode = this.camMode === "3p" ? "1p" : "3p";
    if (this.cockpitRig) this.cockpitRig.root.visible = this.camMode === "1p";
    if (this.bikeRig) this.bikeRig.root.visible = this.camMode === "3p";
    if (this.camBtn) this.camBtn.textContent = this.camMode === "1p" ? "3. Person" : "1. Person";
  }

  private triggerPreloadHop(): void {
    if (this.preloadCooldown > 0) return;
    this.preloadCooldown = 0.45;
    // Snappy motocross preload bunny-hop / ramp boost
    this.vy = Math.max(this.vy, 4.6 + Math.min(2.6, Math.abs(this.speed) * 0.16));
    this.airborne = true;
    this.comp = 0.14;
  }

  triggerBackflip(): void {
    if (!this.host) return;
    if (this.flipActive) return;
    if (!this.airborne) {
      // Allow initiating a Backflip off a quick preload pop (especially fun over city hills & park kickers!)
      if (Math.abs(this.speed) < 3.5) {
        this.showPopup("Mehr Tempo für Backflip!");
        return;
      }
      this.vy = Math.max(this.vy, 6.2 + Math.min(2.2, Math.abs(this.speed) * 0.14));
      this.airborne = true;
    } else if (this.vy < 1.8 && this.y - this.host.groundAt(this.x, this.z, this.yaw).y < 1.2) {
      // Small safety lift so flips initiated just past the lip cleanly clear 360°
      this.vy = Math.max(this.vy, 3.8);
    }
    this.flipActive = true;
    this.flipAngle = 0;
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

    // 1. Read inputs
    const gas = this.touch.gas || this.keys.has("KeyW") || this.keys.has("ArrowUp");
    const brake = this.touch.brake || this.keys.has("KeyS") || this.keys.has("ArrowDown");
    const left = this.touch.left || this.keys.has("KeyA") || this.keys.has("ArrowLeft");
    const right = this.touch.right || this.keys.has("KeyD") || this.keys.has("ArrowRight");
    const whipHeld = this.touch.whip || this.keys.has("Space") || this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    if (this.touch.flip) {
      this.touch.flip = false;
      this.triggerBackflip();
    }

    const keySteer = (left ? 1 : 0) - (right ? 1 : 0);
    const steerIn = Math.abs(this.joyX) > 0.04 ? -this.joyX : keySteer;
    this.steer += (steerIn - this.steer) * Math.min(1, dt * 11);
    const keyWeight = (this.keys.has("KeyQ") ? 1 : 0) - (this.keys.has("KeyZ") ? 1 : 0);
    const weightIn = Math.abs(this.joyY) > 0.04 ? this.joyY : keyWeight;
    this.riderWeight += (weightIn - this.riderWeight) * Math.min(1, dt * 10);

    // 2. Snappy 85cc 2-stroke longitudinal physics
    const maxSpeed = 16.8; // ~60 km/h snappy 85cc pitbike feel
    if (!this.airborne) {
      if (gas) {
        const boost = this.speed < 6 ? 21.5 : 13.5; // crisp 2-stroke powerband!
        this.speed = Math.min(maxSpeed, this.speed + boost * dt);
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
      this.yaw += this.steer * turnRate * turnFactor * dt;
    } else {
      // Subtle air control
      this.speed *= Math.max(0, 1 - dt * 0.25);
      if (!whipHeld) this.yaw += this.steer * 0.55 * dt;
    }

    // 3. Move in XZ and sample ground
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const nextPos = this.host.clampPos(this.x + fx * this.speed * dt, this.z + fz * this.speed * dt);
    this.x = nextPos.x;
    this.z = nextPos.z;

    const g = this.host.groundAt(this.x, this.z, this.yaw);

    // Launch off ramps (Step-Up, Kicker, Tabletop, Whoops) or city hill crests!
    if (!this.airborne && g.launch > 0.25 && this.speed > 5.0) {
      const weightPop = this.riderWeight > 0.25 ? 1 + this.riderWeight * 0.28 : this.riderWeight < -0.35 ? 0.86 : 1.0;
      const preloadBonus = (whipHeld ? 1.22 : 1.0) * weightPop;
      this.vy = Math.max(this.vy, (3.2 + this.speed * 0.28) * g.launch * preloadBonus);
      this.airborne = true;
      this.airPitch = Math.max(-0.35, Math.min(0.55, -g.slopePitch + this.riderWeight * 0.22));
    }

    // Vertical gravity & landing
    if (this.airborne || this.y > g.y + 0.05) {
      this.airborne = true;
      this.airTime += dt;
      this.vy -= 13.8 * dt;
      this.y += this.vy * dt;

      // Rider Weight / Pitch control in the air (MX vs. ATV style!)
      if (!this.flipActive) {
        this.airPitch = Math.max(-0.78, Math.min(0.85, this.airPitch - this.riderWeight * dt * 1.95));
        // Pulling full back in big air can kick into a 360° Backflip!
        if (this.riderWeight > 0.82 && this.vy > 2.2 && this.airTime > 0.14) {
          this.triggerBackflip();
        }
      }
      // Air Whip mechanics: hold Whip + steer (or auto-whip right if no steer)
      if (whipHeld) {
        const dir = Math.abs(this.steer) > 0.15 ? Math.sign(this.steer) : 1;
        const targetWhip = dir * 1.12;
        this.whip += (targetWhip - this.whip) * Math.min(1, dt * 8.5);
        this.maxWhipInAir = Math.max(this.maxWhipInAir, Math.abs(this.whip));
      } else {
        // Pull whip straight smoothly before landing!
        this.whip += (0 - this.whip) * Math.min(1, dt * 9.5);
      }

      // Full 360° Air Backflip mechanics with safe low-height catch
      if (this.flipActive) {
        const heightAbove = this.y - g.y;
        const flipRate = 7.4; // ~0.85s for full 360°
        this.flipAngle += flipRate * dt;
        if (this.flipAngle >= Math.PI * 2) {
          this.flipAngle = 0;
          this.flipActive = false;
          this.flipsInAir += 1;
          this.showPopup(this.flipsInAir >= 2 ? "DOUBLE BACKFLIP! +1000" : "BACKFLIP! +500");
        } else if (heightAbove < 0.42 && this.vy < 0) {
          // Safe catch near landing so player never lands upside-down
          if (this.flipAngle > Math.PI * 1.32) {
            this.flipsInAir += 1;
            this.showPopup("BACKFLIP! +500");
          }
          this.flipAngle = 0;
          this.flipActive = false;
        }
      }

      if (this.y <= g.y) {
        // Touchdown!
        const impact = Math.min(1, Math.abs(this.vy) / 10);
        this.y = g.y;
        this.vy = 0;
        this.airborne = false;
        this.comp = Math.min(0.26, 0.10 + impact * 0.18);
        this.compVel = 0;

        // Score tricks on clean landing
        let pts = 0;
        const labels: string[] = [];
        if (this.flipsInAir > 0) {
          pts += this.flipsInAir * 500;
          labels.push(this.flipsInAir >= 2 ? "DOUBLE BACKFLIP" : "BACKFLIP");
        }
        if (this.maxWhipInAir > 0.45) {
          const whipPts = Math.round(this.maxWhipInAir * 260);
          pts += whipPts;
          labels.push("WHIP");
        }
        if (this.airTime > 0.45) {
          pts += Math.round(this.airTime * 110);
        }
        if (pts > 0) {
          this.styleScore += pts;
          if (labels.length > 0) this.showPopup(labels.join(" + ") + "! +" + pts);
          else if (this.airTime > 0.65) this.showPopup("AIR " + this.airTime.toFixed(1) + "s +" + pts);
        }
        // Spawn landing dirt burst
        for (let k = 0; k < 6; k += 1) this.spawnDust(1.4);
        if (this.airTime > 0.45 && Math.abs(this.airPitch + g.slopePitch) < 0.28 && this.flipsInAir === 0 && this.maxWhipInAir < 0.35) {
          this.styleScore += 120;
          this.showPopup("SAUBERE LANDUNG! +120");
        }
        this.airPitch = 0;
        this.airTime = 0;
        this.maxWhipInAir = 0;
        this.flipsInAir = 0;
        this.flipActive = false;
        this.flipAngle = 0;
        this.whip *= 0.2;
      }
    } else {
      this.y = g.y;
      this.vy = 0;
      this.airPitch += (0 - this.airPitch) * Math.min(1, dt * 12);
      this.whip += (0 - this.whip) * Math.min(1, dt * 12);
    }

    // Suspension spring-damper recovery
    const springF = -this.comp * 52 - this.compVel * 11;
    this.compVel += springF * dt;
    this.comp = Math.max(-0.04, Math.min(0.28, this.comp + this.compVel * dt));

    // Lean into turns
    const targetLean = -this.steer * Math.min(0.46, Math.abs(this.speed) * 0.032);
    this.lean += (targetLean - this.lean) * Math.min(1, dt * 10);

    // 4. Update 3D Pitbike rig (Third-Person)
    this.bikeRig.root.visible = this.camMode === "3p";
    this.bikeRig.root.position.set(this.x, this.y - this.comp * 0.45, this.z);
    this.bikeRig.root.rotation.set(0, this.yaw, 0);
    // Ground wheelie / forward tuck from riderWeight; airborne pitch from airPitch + flipAngle
    const groundWeightPitch = this.riderWeight > 0
      ? -this.riderWeight * (gas ? 0.34 : 0.18)
      : -this.riderWeight * 0.14;
    const bodyPitch = this.airborne
      ? (-this.vy * 0.048 + this.airPitch - this.flipAngle)
      : (-g.slopePitch + groundWeightPitch + (gas ? -0.05 : brake ? 0.06 : 0));
    this.bikeRig.body.rotation.set(bodyPitch, this.whip, this.lean + this.whip * 0.34);
    this.bikeRig.bars.rotation.y = this.steer * 0.36 - this.whip * 0.62;
    this.bikeRig.frontWheel.rotation.x += this.speed * dt * 3.1;
    this.bikeRig.rearWheel.rotation.x += (gas ? Math.max(this.speed, 6) : this.speed) * dt * 3.4;

    // 5. Update Camera (3P chase or 1P MX Cockpit with full 360° Backflip support!)
    const cam = this.host.camera;
    if (this.camMode === "3p") {
      const dist = 4.2 + Math.min(1.4, Math.abs(this.speed) * 0.08);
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
      if (Math.abs(cam.fov - 52) > 0.2) {
        cam.fov = 52;
        cam.updateProjectionMatrix();
      }
    } else {
      // First-Person MX Cockpit camera
      const eyeY = this.y + 1.24 - this.comp * 0.52;
      cam.position.set(this.x + fx * 0.10, eyeY, this.z + fz * 0.10);
      // Bike forward is +Z at yaw=0; camera looks down -Z, so base camera yaw = this.yaw + Math.PI
      const camYaw = this.yaw + Math.PI;
      const basePitch = this.airborne ? (this.vy * 0.032 + this.flipAngle) : (g.slopePitch * 0.65 - 0.05);
      const camRoll = -this.lean * 0.42 - this.whip * 0.18;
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
        this.cockpitRig.bars.position.set(this.whip * 0.08, -0.40 - this.comp * 0.16, -0.68);
        this.cockpitRig.bars.rotation.set(
          this.comp * 0.25 + (gas ? 0.04 : 0),
          this.steer * 0.24 - this.whip * 0.55,
          -this.steer * 0.12 - this.whip * 0.24,
        );
      }
    }
    cam.updateMatrixWorld();

    // 6. Dirt dust particles
    if (!this.airborne && Math.abs(this.speed) > 3.0 && Math.random() < dt * (gas ? 20 : 8)) {
      this.spawnDust(1.0);
    }
    this.updateDust(dt);

    // 7. Track lap timer (when riding on an Erlebnispark Pitbike-Strecke)
    if (this.host.trackLayout && this.host.trackLayout.closed && this.host.trackLayout.samples.length > 6) {
      const pts = this.host.trackLayout.samples;
      const startPt = pts[0]!;
      const midPt = pts[Math.floor(pts.length / 2)]!;
      const dMid = Math.hypot(this.x - midPt.x, this.z - midPt.z);
      if (dMid < 4.5) this.lapHalfPassed = true;
      const dStart = Math.hypot(this.x - startPt.x, this.z - startPt.z);
      if (this.lapHalfPassed && dStart < 3.6) {
        this.lapHalfPassed = false;
        this.lapCount += 1;
        const now = performance.now();
        const lapSec = (now - this.lapStart) / 1000;
        this.lapStart = now;
        if (lapSec > 3 && (this.bestLap === 0 || lapSec < this.bestLap)) {
          this.bestLap = lapSec;
          this.showPopup("BESTZEIT " + lapSec.toFixed(1) + "s!");
        } else {
          this.showPopup("RUNDE " + this.lapCount + " · " + lapSec.toFixed(1) + "s");
        }
      }
    }

    // 8. 85cc 2-stroke engine sound
    updatePitbikeAudio({
      throttle: gas ? 1 : 0,
      speed: Math.abs(this.speed),
      airborne: this.airborne,
      whip: this.whip,
    });

    // 9. Update HUD readouts
    if (this.speedEl) this.speedEl.textContent = String(Math.round(Math.abs(this.speed) * 3.6)) + " km/h";
    if (this.scoreEl) this.scoreEl.textContent = String(this.styleScore) + " Style";
    if (this.lapEl && this.host.trackLayout?.closed) {
      const curSec = (performance.now() - this.lapStart) / 1000;
      this.lapEl.textContent = this.bestLap > 0
        ? "Runde " + curSec.toFixed(1) + "s · Best " + this.bestLap.toFixed(1) + "s"
        : "Runde " + curSec.toFixed(1) + "s";
    }
    if (this.airEl) {
      if (this.airborne && this.airTime > 0.12) {
        this.airEl.textContent = "AIR " + this.airTime.toFixed(1) + "s";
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
    if (n > 0) this.dustMesh.instanceMatrix.needsUpdate = true;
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
          (hasLap ? '<span class="pb-lap">Runde 0.0s</span>' : '') +
          '<span class="pb-air">AIR 0.0s</span>' +
        '</div>' +
        '<div class="pb-top-btns">' +
          '<button type="button" class="pb-btn pb-cam">' + (this.camMode === "1p" ? "3. Person" : "1. Person") + '</button>' +
          '<button type="button" class="pb-btn pb-exit">Absteigen</button>' +
        '</div>' +
      '</div>' +
      '<div class="pb-popup" aria-live="polite"></div>' +
      '<div class="pb-keys">WASD / Pfeile · Leertaste Whip/Sprung · F Backflip · C Kamera · Esc Absteigen</div>' +
      '<div class="pb-ctrl-left">' +
        '<div class="pb-joy-pad" data-pb-joy="1" role="slider" aria-label="Lenken &amp; Lehnen (Joystick)">' +
          '<span class="pb-joy-hint pb-joy-up">VOR</span>' +
          '<span class="pb-joy-hint pb-joy-dn">ZURÜCK</span>' +
          '<span class="pb-joy-hint pb-joy-lt">L</span>' +
          '<span class="pb-joy-hint pb-joy-rt">R</span>' +
          '<div class="pb-joy-knob"></div>' +
        '</div>' +
      '</div>' +
      '<div class="pb-ctrl-right">' +
        '<div class="pb-trick-row">' +
          '<button type="button" class="pb-pad pb-trick" data-pb="whip" aria-label="Whip / Sprung">WHIP</button>' +
          '<button type="button" class="pb-pad pb-trick pb-flip" data-pb="flip" aria-label="Backflip">FLIP</button>' +
        '</div>' +
        '<div class="pb-drive-row">' +
          '<button type="button" class="pb-pad pb-brake" data-pb="brake" aria-label="Bremse">BREMSE</button>' +
          '<button type="button" class="pb-pad pb-gas" data-pb="gas" aria-label="Gas">GAS</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(el);
    this.hud = el;
    this.speedEl = el.querySelector(".pb-speed");
    this.scoreEl = el.querySelector(".pb-score");
    this.lapEl = el.querySelector(".pb-lap");
    this.airEl = el.querySelector(".pb-air");
    this.popupEl = el.querySelector(".pb-popup");
    this.camBtn = el.querySelector(".pb-cam") as HTMLButtonElement | null;

    this.camBtn?.addEventListener("click", () => this.toggleCamera());
    el.querySelector(".pb-exit")?.addEventListener("click", () => this.stop());

    const bindHold = (attr: "left" | "right" | "gas" | "brake" | "whip") => {
      const btn = el.querySelector('[data-pb="' + attr + '"]') as HTMLElement | null;
      if (!btn) return;
      const on = (e: PointerEvent) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        this.touch[attr] = true;
        btn.classList.add("on");
        if (attr === "whip" && !this.airborne) this.triggerPreloadHop();
      };
      const off = () => {
        this.touch[attr] = false;
        btn.classList.remove("on");
      };
      btn.addEventListener("pointerdown", on);
      btn.addEventListener("pointerup", off);
      btn.addEventListener("pointercancel", off);
      btn.addEventListener("lostpointercapture", off);
    };
    // Bind 2D Virtual Joystick (Touch & Mouse drag: X = steer/lean, Y = forward/back rider weight)
    const joyPad = el.querySelector<HTMLElement>("[data-pb-joy]");
    const joyKnob = el.querySelector<HTMLElement>(".pb-joy-knob");
    if (joyPad && joyKnob) {
      const updateJoy = (clientX: number, clientY: number) => {
        const rect = joyPad.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = Math.max(24, rect.width * 0.36);
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        this.joyX = Math.max(-1, Math.min(1, dx / maxR));
        this.joyY = Math.max(-1, Math.min(1, dy / maxR));
        joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      };
      const resetJoy = () => {
        this.joyPointerId = null;
        this.joyX = 0;
        this.joyY = 0;
        joyPad.classList.remove("on");
        joyKnob.style.transform = "translate(0px, 0px)";
      };
      joyPad.addEventListener("pointerdown", (e: PointerEvent) => {
        e.preventDefault();
        this.joyPointerId = e.pointerId;
        joyPad.setPointerCapture(e.pointerId);
        joyPad.classList.add("on");
        updateJoy(e.clientX, e.clientY);
      });
      joyPad.addEventListener("pointermove", (e: PointerEvent) => {
        if (this.joyPointerId !== e.pointerId) return;
        e.preventDefault();
        updateJoy(e.clientX, e.clientY);
      });
      joyPad.addEventListener("pointerup", (e: PointerEvent) => {
        if (this.joyPointerId === e.pointerId) resetJoy();
      });
      joyPad.addEventListener("pointercancel", resetJoy);
      joyPad.addEventListener("lostpointercapture", resetJoy);
    }
    bindHold("gas");
    bindHold("brake");
    bindHold("whip");

    const flipBtn = el.querySelector('[data-pb="flip"]') as HTMLElement | null;
    if (flipBtn) {
      flipBtn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        flipBtn.classList.add("on");
        this.touch.flip = true;
        window.setTimeout(() => flipBtn.classList.remove("on"), 180);
      });
    }
  }
}
