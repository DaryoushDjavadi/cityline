/**
 * 0.205: Drivable Kettenbagger (tracked excavator) in City "Zu Fuß" mode.
 * Supports real live digging & dumping on the chunked heightmap terrain,
 * First-Person (cab view) & Third-Person, plus free Camera Zoom & Orbit Rotation in BOTH 3P and 1P!
 */
import { uploadUsed } from "../render/instanceUpload.ts";
import * as THREE from "three";
import { disposeObject3D } from "../render/dispose3d.ts";
import { buildExcavatorRig, type ExcavatorRig } from "../render/excavatorModel.ts";
import { updateExcavatorAudio } from "../audio/sfx.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";

export interface ExcavatorGroundSample {
  y: number;
  slopePitch: number;
  slopeRoll: number;
}

export interface ExcavatorRideHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  groundAt(x: number, z: number, heading: number): ExcavatorGroundSample;
  clampPos(x: number, z: number): { x: number; z: number };
  /** Dig earth at world (wx, wz). Returns moved volume > 0 if earth was scooped. */
  digAt(wx: number, wz: number): number;
  /** Dump earth at world (wx, wz). Returns true if earth was piled. */
  dumpAt(wx: number, wz: number): boolean;
  onExit(x: number, z: number, yaw: number): void;
  operatorConfig?: AvatarConfig;
}

interface DirtParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

export class ExcavatorRide {
  private host: ExcavatorRideHost | null = null;
  private rig: ExcavatorRig | null = null;
  private dustMesh: THREE.InstancedMesh | null = null;
  private readonly dustGeo = new THREE.DodecahedronGeometry(0.18, 0);
  private readonly dustMat = new THREE.MeshStandardMaterial({ color: 0x8d5d36, roughness: 0.96 });
  private readonly particles: DirtParticle[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpEye = new THREE.Vector3();

  // Vehicle state
  private x = 0;
  private y = 0;
  private z = 0;
  private yaw = 0; // 0 = +Z forward
  private speed = 0;
  private turretYaw = 0; // relative to chassis
  private trackPhaseL = 0;
  private trackPhaseR = 0;

  // Arm & bucket state
  private boomAngle = -0.14;
  private stickAngle = 0.22;
  private bucketAngle = 0.35;
  private bucketFill = 0; // 0..1
  private action: "idle" | "dig" | "dump" = "idle";
  private actionPhase = 0;
  private actionApplied = false;

  // Camera state (Free Orbit + Zoom in BOTH 3P and 1P!)
  private camMode: "3p" | "1p" = "3p";
  private camOrbitYaw = 0.42; // relative to turret heading
  private camOrbitPitch = 0.44; // elevation angle in 3P, look pitch in 1P
  private camDistance = 15.5; // 3P zoom distance (7..34)
  private cam1PFov = 68; // 1P zoom FOV (40..84)
  private baseFov = 50;

  // Orbit pointer & pinch tracking on canvas
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;

  // Input state
  private readonly keys = new Set<string>();
  private readonly touch = { fwd: false, rev: false, left: false, right: false, cabL: false, cabR: false, dig: false, dump: false };

  // DOM HUD
  private hud: HTMLDivElement | null = null;
  private fillBarEl: HTMLElement | null = null;
  private fillPctEl: HTMLElement | null = null;
  private camBtn: HTMLButtonElement | null = null;
  private zoomEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private statusTimer = 0;

  private readonly boundKeyDown = (e: KeyboardEvent) => this.onKeyDown(e);
  private readonly boundKeyUp = (e: KeyboardEvent) => this.onKeyUp(e);
  private readonly boundWheel = (e: WheelEvent) => this.onWheel(e);
  private readonly boundPtrDown = (e: PointerEvent) => this.onPtrDown(e);
  private readonly boundPtrMove = (e: PointerEvent) => this.onPtrMove(e);
  private readonly boundPtrUp = (e: PointerEvent) => this.onPtrUp(e);

  get active(): boolean {
    return this.host !== null;
  }

  get state(): {
    active: boolean;
    x: number;
    y: number;
    z: number;
    camMode: "3p" | "1p";
    camDistance: number;
    camOrbitYaw: number;
    camOrbitPitch: number;
    bucketFill: number;
  } {
    return {
      active: this.active,
      x: this.x,
      y: this.y,
      z: this.z,
      camMode: this.camMode,
      camDistance: this.camDistance,
      camOrbitYaw: this.camOrbitYaw,
      camOrbitPitch: this.camOrbitPitch,
      bucketFill: this.bucketFill,
    };
  }

  start(host: ExcavatorRideHost, startX: number, startZ: number, startYaw: number, initialCam: "3p" | "1p" = "3p"): void {
    this.stop(false);
    this.host = host;
    this.x = startX;
    this.z = startZ;
    this.yaw = startYaw;
    const g = host.groundAt(startX, startZ, startYaw);
    this.y = g.y;
    this.speed = 0;
    this.turretYaw = 0;
    this.trackPhaseL = 0;
    this.trackPhaseR = 0;
    this.boomAngle = -0.14;
    this.stickAngle = 0.22;
    this.bucketAngle = 0.35;
    this.bucketFill = 0;
    this.action = "idle";
    this.actionPhase = 0;
    this.actionApplied = false;
    this.camMode = initialCam;
    this.camOrbitYaw = 0.48;
    this.camOrbitPitch = initialCam === "1p" ? -0.12 : 0.44;
    this.camDistance = 15.5;
    this.cam1PFov = 68;
    this.baseFov = host.camera.fov;
    this.particles.length = 0;
    this.keys.clear();
    this.pointers.clear();
    this.lastPinchDist = 0;

    this.rig = buildExcavatorRig(host.operatorConfig);
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
    this.rig.setFirstPerson(this.camMode === "1p");
    host.scene.add(this.rig.root);

    this.dustMesh = new THREE.InstancedMesh(this.dustGeo, this.dustMat, 48);
    this.dustMesh.count = 0;
    this.dustMesh.frustumCulled = false;
    host.scene.add(this.dustMesh);

    this.mountHud();
    window.addEventListener("keydown", this.boundKeyDown);
    window.addEventListener("keyup", this.boundKeyUp);
    host.canvas.addEventListener("wheel", this.boundWheel, { passive: false });
    host.canvas.addEventListener("pointerdown", this.boundPtrDown);
    window.addEventListener("pointermove", this.boundPtrMove);
    window.addEventListener("pointerup", this.boundPtrUp);
    window.addEventListener("pointercancel", this.boundPtrUp);
    document.body.classList.add("excavator-mode");
    this.showStatus(matchMedia("(pointer: coarse)").matches ? "Bagger bereit · Wischen dreht die Kamera" : "Bagger bereit · Ziehen = Kamera drehen · Mausrad/+/- = Zoom");
  }

  stop(notifyExit = true): void {
    const host = this.host;
    if (!host) return;
    const ex = this.x;
    const ez = this.z;
    const eyaw = this.yaw + Math.PI; // Walk yaw 0 looks along -Z
    this.host = null;
    updateExcavatorAudio(null);
    document.body.classList.remove("excavator-mode");
    window.removeEventListener("keydown", this.boundKeyDown);
    window.removeEventListener("keyup", this.boundKeyUp);
    host.canvas.removeEventListener("wheel", this.boundWheel);
    host.canvas.removeEventListener("pointerdown", this.boundPtrDown);
    window.removeEventListener("pointermove", this.boundPtrMove);
    window.removeEventListener("pointerup", this.boundPtrUp);
    window.removeEventListener("pointercancel", this.boundPtrUp);
    this.keys.clear();
    this.pointers.clear();

    host.camera.fov = this.baseFov;
    host.camera.updateProjectionMatrix();

    if (this.rig) {
      host.scene.remove(this.rig.root);
      disposeObject3D(this.rig.root);
      this.rig = null;
    }
    if (this.dustMesh) {
      host.scene.remove(this.dustMesh);
      this.dustMesh.dispose();
      this.dustMesh = null;
    }
    this.hud?.remove();
    this.hud = null;

    if (notifyExit) host.onExit(ex, ez, eyaw);
  }

  toggleCamera(mode?: "3p" | "1p"): void {
    this.camMode = mode ?? (this.camMode === "3p" ? "1p" : "3p");
    if (this.camMode === "1p") {
      this.camOrbitYaw = 0;
      this.camOrbitPitch = -0.14;
    } else {
      this.camOrbitYaw = 0.48;
      this.camOrbitPitch = 0.44;
    }
    this.rig?.setFirstPerson(this.camMode === "1p");
    if (this.camBtn) this.camBtn.textContent = this.camMode === "3p" ? "1P Kabine" : "3P Ansicht";
    this.updateZoomLabel();
  }

  adjustZoom(delta: number): void {
    if (this.camMode === "3p") {
      this.camDistance = Math.max(7.5, Math.min(34, this.camDistance + delta * 2.2));
    } else {
      this.cam1PFov = Math.max(40, Math.min(86, this.cam1PFov + delta * 5));
    }
    this.updateZoomLabel();
  }

  orbitBy(dYaw: number, dPitch: number): void {
    this.camOrbitYaw += dYaw;
    if (this.camMode === "3p") {
      this.camOrbitPitch = Math.max(0.14, Math.min(1.25, this.camOrbitPitch + dPitch));
    } else {
      this.camOrbitYaw = Math.max(-1.4, Math.min(1.4, this.camOrbitYaw));
      this.camOrbitPitch = Math.max(-0.65, Math.min(0.45, this.camOrbitPitch + dPitch));
    }
  }

  triggerDig(): void {
    if (this.action !== "idle") return;
    if (this.bucketFill >= 0.98) {
      this.showStatus("Schaufel ist voll — erst ausschütten (Q)!");
      return;
    }
    this.action = "dig";
    this.actionPhase = 0;
    this.actionApplied = false;
  }

  triggerDump(): void {
    if (this.action !== "idle") return;
    if (this.bucketFill <= 0.04) {
      this.showStatus("Schaufel ist leer — erst Erde graben (E)!");
      return;
    }
    this.action = "dump";
    this.actionPhase = 0;
    this.actionApplied = false;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys.add(e.code);
    if (e.code === "Escape") {
      e.preventDefault();
      this.stop(true);
    } else if (e.code === "KeyC" || e.code === "KeyV") {
      e.preventDefault();
      this.toggleCamera();
    } else if (e.code === "KeyE") {
      e.preventDefault();
      this.triggerDig();
    } else if (e.code === "KeyQ") {
      e.preventDefault();
      this.triggerDump();
    } else if (e.code === "Equal" || e.code === "NumpadAdd") {
      this.adjustZoom(-1);
    } else if (e.code === "Minus" || e.code === "NumpadSubtract") {
      this.adjustZoom(1);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private onWheel(e: WheelEvent): void {
    if (!this.active) return;
    e.preventDefault();
    this.adjustZoom(e.deltaY > 0 ? 1 : -1);
  }

  private onPtrDown(e: PointerEvent): void {
    if (!this.active || !this.host) return;
    if (e.target !== this.host.canvas) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const pts = [...this.pointers.values()];
      this.lastPinchDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
    }
  }

  private onPtrMove(e: PointerEvent): void {
    if (!this.active) return;
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (this.pointers.size === 2) {
      const pts = [...this.pointers.values()];
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      if (this.lastPinchDist > 0) {
        const delta = (this.lastPinchDist - dist) * 0.04;
        this.adjustZoom(delta);
      }
      this.lastPinchDist = dist;
    } else if (this.pointers.size === 1) {
      this.orbitBy(-dx * 0.0065, dy * 0.0055);
    }
  }

  private onPtrUp(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.lastPinchDist = 0;
  }

  step(dtRaw: number): void {
    const host = this.host;
    const rig = this.rig;
    if (!host || !rig) return;
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));

    // 1. Driving & Track Steering
    const fwd = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.touch.fwd;
    const rev = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.touch.rev;
    const left = this.keys.has("KeyA") || this.touch.left;
    const right = this.keys.has("KeyD") || this.touch.right;
    const cabL = this.keys.has("KeyJ") || this.keys.has("ArrowLeft") || this.touch.cabL;
    const cabR = this.keys.has("KeyL") || this.keys.has("ArrowRight") || this.touch.cabR;

    if (this.touch.dig && this.action === "idle") this.triggerDig();
    if (this.touch.dump && this.action === "idle") this.triggerDump();

    const targetSpeed = fwd ? 7.2 : rev ? -4.8 : 0;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 6.5);
    const turnDir = (left ? 1 : 0) - (right ? 1 : 0);
    const turnRate = 1.45;
    this.yaw += turnDir * turnRate * dt;

    const cabDir = (cabL ? 1 : 0) - (cabR ? 1 : 0);
    this.turretYaw += cabDir * 1.55 * dt;

    const nx = this.x + Math.sin(this.yaw) * this.speed * dt;
    const nz = this.z + Math.cos(this.yaw) * this.speed * dt;
    const clamped = host.clampPos(nx, nz);
    this.x = clamped.x;
    this.z = clamped.z;

    // Track belt scroll phase
    const trackStepL = (this.speed - turnDir * 2.2) * dt * 0.28;
    const trackStepR = (this.speed + turnDir * 2.2) * dt * 0.28;
    this.trackPhaseL += trackStepL;
    this.trackPhaseR += trackStepR;

    // Ground sample & chassis pitch/roll
    const g = host.groundAt(this.x, this.z, this.yaw);
    this.y += (g.y - this.y) * Math.min(1, dt * 14);

    // 2. Hydraulic Arm Dig / Dump Cycle
    let hydraulicLoad = Math.abs(cabDir) * 0.5;
    if (this.action === "dig") {
      hydraulicLoad = 1;
      this.actionPhase += dt * 1.35;
      if (this.actionPhase < 0.35) {
        // Reach out & dip teeth into ground
        const p = this.actionPhase / 0.35;
        this.boomAngle = -0.14 + p * 0.42;
        this.stickAngle = 0.22 - p * 0.52;
        this.bucketAngle = 0.35 - p * 0.72;
      } else if (this.actionPhase < 0.72) {
        // Scoop & curl bucket through earth
        const p = (this.actionPhase - 0.35) / 0.37;
        this.boomAngle = 0.28 - p * 0.26;
        this.stickAngle = -0.30 + p * 0.72;
        this.bucketAngle = -0.37 + p * 1.05;
        if (!this.actionApplied && p >= 0.32) {
          this.actionApplied = true;
          rig.getBucketTipWorld(this.tmpVec);
          const vol = host.digAt(this.tmpVec.x, this.tmpVec.z);
          if (vol > 0) {
            this.bucketFill = Math.min(1, this.bucketFill + Math.max(0.34, Math.min(0.55, vol * 0.45)));
            this.spawnDirtBurst(this.tmpVec.x, this.tmpVec.y + 0.25, this.tmpVec.z, 14);
            this.showStatus(`Erde geschaufelt · Schaufel ${Math.round(this.bucketFill * 100)} %`);
          } else {
            this.showStatus("Hier geschützt (Gebäude/Straße) — fahr ein Stück auf freies Gelände!");
          }
        }
      } else if (this.actionPhase < 1.05) {
        // Lift back to travel pose
        const p = (this.actionPhase - 0.72) / 0.33;
        this.boomAngle = 0.02 - p * 0.16;
        this.stickAngle = 0.42 - p * 0.20;
        this.bucketAngle = 0.68 - p * 0.18;
      } else {
        this.action = "idle";
      }
    } else if (this.action === "dump") {
      hydraulicLoad = 1;
      this.actionPhase += dt * 1.45;
      if (this.actionPhase < 0.4) {
        // Extend & raise arm
        const p = this.actionPhase / 0.4;
        this.boomAngle = -0.14 - p * 0.18;
        this.stickAngle = 0.22 - p * 0.56;
        this.bucketAngle = 0.50 - p * 0.2;
      } else if (this.actionPhase < 0.78) {
        // Tilt bucket open & dump dirt onto terrain!
        const p = (this.actionPhase - 0.4) / 0.38;
        this.bucketAngle = 0.30 - p * 1.25;
        if (!this.actionApplied && p >= 0.35) {
          this.actionApplied = true;
          rig.getBucketTipWorld(this.tmpVec);
          const ok = host.dumpAt(this.tmpVec.x, this.tmpVec.z);
          if (ok) {
            this.bucketFill = Math.max(0, this.bucketFill - 0.45);
            if (this.bucketFill < 0.06) this.bucketFill = 0;
            this.spawnDirtBurst(this.tmpVec.x, this.tmpVec.y, this.tmpVec.z, 16);
            this.showStatus(this.bucketFill > 0 ? `Aufgeschüttet · Rest ${Math.round(this.bucketFill * 100)} %` : "Schaufel geleert!");
          } else {
            this.showStatus("Hier geschützt (Gebäude/Straße) — Schaufel über freies Gelände drehen!");
          }
        }
      } else if (this.actionPhase < 1.05) {
        const p = (this.actionPhase - 0.78) / 0.27;
        this.boomAngle = -0.32 + p * 0.18;
        this.stickAngle = -0.34 + p * 0.56;
        this.bucketAngle = -0.95 + p * 1.30;
      } else {
        this.action = "idle";
      }
    } else {
      // Smooth idle return
      this.boomAngle += (-0.14 - this.boomAngle) * Math.min(1, dt * 6);
      this.stickAngle += (0.22 - this.stickAngle) * Math.min(1, dt * 6);
      const restBucket = this.bucketFill > 0.05 ? 0.56 : 0.32;
      this.bucketAngle += (restBucket - this.bucketAngle) * Math.min(1, dt * 6);
    }

    // 3. Apply 3D Rig Pose
    rig.root.position.set(this.x, this.y, this.z);
    rig.root.rotation.order = "YXZ";
    rig.root.rotation.y = this.yaw;
    rig.root.rotation.x = Math.max(-0.32, Math.min(0.32, -g.slopePitch));
    rig.root.rotation.z = Math.max(-0.28, Math.min(0.28, g.slopeRoll));
    rig.setPose({
      turretYaw: this.turretYaw,
      boomAngle: this.boomAngle,
      stickAngle: this.stickAngle,
      bucketAngle: this.bucketAngle,
      bucketFill: this.bucketFill,
      trackPhaseL: this.trackPhaseL,
      trackPhaseR: this.trackPhaseR,
    });

    // 4. Update Camera (3P Free Orbit + Zoom OR 1P Cab View + Free Look + Zoom)
    const worldHeading = this.yaw + this.turretYaw;
    if (this.camMode === "3p") {
      if (Math.abs(host.camera.fov - this.baseFov) > 0.1) {
        host.camera.fov = this.baseFov;
        host.camera.updateProjectionMatrix();
      }
      const orbitAngle = worldHeading + Math.PI + this.camOrbitYaw;
      const horiz = Math.cos(this.camOrbitPitch) * this.camDistance;
      const vert = Math.sin(this.camOrbitPitch) * this.camDistance;
      const cx = this.x + Math.sin(orbitAngle) * horiz;
      const cz = this.z + Math.cos(orbitAngle) * horiz;
      const camGround = host.groundAt(cx, cz, worldHeading).y;
      const cy = Math.max(camGround + 1.2, this.y + 2.0 + vert);
      host.camera.position.set(cx, cy, cz);
      host.camera.lookAt(this.x + Math.sin(worldHeading) * 1.4, this.y + 1.85, this.z + Math.cos(worldHeading) * 1.4);
    } else {
      if (Math.abs(host.camera.fov - this.cam1PFov) > 0.1) {
        host.camera.fov = this.cam1PFov;
        host.camera.updateProjectionMatrix();
      }
      rig.getCabEyeWorld(this.tmpEye);
      host.camera.position.copy(this.tmpEye);
      const lookYaw = worldHeading + this.camOrbitYaw;
      const lx = this.tmpEye.x + Math.sin(lookYaw) * Math.cos(this.camOrbitPitch) * 12;
      const ly = this.tmpEye.y + Math.sin(this.camOrbitPitch) * 12;
      const lz = this.tmpEye.z + Math.cos(lookYaw) * Math.cos(this.camOrbitPitch) * 12;
      host.camera.lookAt(lx, ly, lz);
    }

    // 5. Update Dirt Particles
    this.stepParticles(dt);

    // 6. Update Engine & Hydraulic Audio
    const throttle = Math.min(1, Math.abs(this.speed) / 7.2 + Math.abs(turnDir) * 0.45);
    updateExcavatorAudio({ throttle, hydraulic: hydraulicLoad });

    // 7. Update HUD
    if (this.fillBarEl) this.fillBarEl.style.width = `${Math.round(this.bucketFill * 100)}%`;
    if (this.fillPctEl) this.fillPctEl.textContent = `${Math.round(this.bucketFill * 100)} %`;
    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0 && this.statusEl) this.statusEl.hidden = true;
    }
  }

  private spawnDirtBurst(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= 48) this.particles.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 2.4;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.6,
        y: y + Math.random() * 0.4,
        z: z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * sp,
        vy: 1.8 + Math.random() * 2.8,
        vz: Math.sin(a) * sp,
        age: 0,
        life: 0.55 + Math.random() * 0.4,
      });
    }
  }

  private stepParticles(dt: number): void {
    if (!this.dustMesh) return;
    let alive = 0;
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = Math.max(0.1, 1 - p.age / p.life) * 1.1;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(s);
      this.dummy.rotation.set(p.age * 4, p.age * 3, 0);
      this.dummy.updateMatrix();
      this.dustMesh.setMatrixAt(alive, this.dummy.matrix);
      alive += 1;
    }
    this.dustMesh.count = alive;
    if (alive > 0) uploadUsed(this.dustMesh.instanceMatrix, this.dustMesh.count);
  }

  private showStatus(msg: string): void {
    if (!this.statusEl) return;
    this.statusEl.textContent = msg;
    this.statusEl.hidden = false;
    this.statusTimer = 3.2;
  }

  private updateZoomLabel(): void {
    if (!this.zoomEl) return;
    if (this.camMode === "3p") {
      this.zoomEl.textContent = `${Math.round(this.camDistance)}m`;
    } else {
      const pct = Math.round((68 / this.cam1PFov) * 100);
      this.zoomEl.textContent = `${pct}%`;
    }
  }

  private mountHud(): void {
    const hud = document.createElement("div");
    hud.id = "excavator-hud";
    hud.className = "excavator-hud";
    hud.innerHTML = `
      <div class="ex-top">
        <div class="ex-badge">
          <span class="ex-title">KETTENBAGGER</span>
          <div class="ex-fill-wrap" aria-label="Schaufel-Füllstand">
            <span class="ex-fill-lbl">Schaufel</span>
            <div class="ex-fill-track"><i class="ex-fill-bar"></i></div>
            <b class="ex-fill-pct">0 %</b>
          </div>
        </div>
        <div class="ex-actions">
          <div class="ex-zoom-group" role="group" aria-label="Kamera-Zoom">
            <button type="button" class="ex-btn ex-zoom-out" aria-label="Herauszoomen">−</button>
            <span class="ex-zoom-val">16m</span>
            <button type="button" class="ex-btn ex-zoom-in" aria-label="Heranzoomen">+</button>
          </div>
          <button type="button" class="ex-btn ex-cam-btn">1P Kabine</button>
          <button type="button" class="ex-btn ex-exit-btn">Aussteigen</button>
        </div>
      </div>
      <div class="ex-status" role="status" hidden></div>
      <div class="ex-controls">
        <div class="ex-drive-pad">
          <button type="button" class="ex-pad-btn ex-fwd" aria-label="Vorwärts">▲</button>
          <div class="ex-pad-row">
            <button type="button" class="ex-pad-btn ex-left" aria-label="Links">◀</button>
            <button type="button" class="ex-pad-btn ex-rev" aria-label="Rückwärts">▼</button>
            <button type="button" class="ex-pad-btn ex-right" aria-label="Rechts">▶</button>
          </div>
        </div>
        <div class="ex-arm-pad">
          <div class="ex-cab-row">
            <button type="button" class="ex-pad-btn ex-cab-l" aria-label="Kabine links drehen">⟲</button>
            <button type="button" class="ex-pad-btn ex-cab-r" aria-label="Kabine rechts drehen">⟳</button>
          </div>
          <div class="ex-bucket-row">
            <button type="button" class="ex-act-btn ex-dig">Graben</button>
            <button type="button" class="ex-act-btn ex-dump">Ausschütten</button>
          </div>
        </div>
      </div>
    `;
    document.body.append(hud);
    this.hud = hud;
    this.fillBarEl = hud.querySelector(".ex-fill-bar");
    this.fillPctEl = hud.querySelector(".ex-fill-pct");
    this.camBtn = hud.querySelector(".ex-cam-btn");
    this.zoomEl = hud.querySelector(".ex-zoom-val");
    this.statusEl = hud.querySelector(".ex-status");
    this.updateZoomLabel();

    this.camBtn?.addEventListener("click", () => this.toggleCamera());
    hud.querySelector(".ex-exit-btn")?.addEventListener("click", () => this.stop(true));
    hud.querySelector(".ex-zoom-in")?.addEventListener("click", () => this.adjustZoom(-1));
    hud.querySelector(".ex-zoom-out")?.addEventListener("click", () => this.adjustZoom(1));
    hud.querySelector(".ex-dig")?.addEventListener("click", () => this.triggerDig());
    hud.querySelector(".ex-dump")?.addEventListener("click", () => this.triggerDump());

    const bindHold = (sel: string, key: keyof typeof this.touch) => {
      const el = hud.querySelector(sel) as HTMLElement | null;
      if (!el) return;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.touch[key] = true;
        el.setPointerCapture(e.pointerId);
      });
      const up = () => {
        this.touch[key] = false;
      };
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("lostpointercapture", up);
    };
    bindHold(".ex-fwd", "fwd");
    bindHold(".ex-rev", "rev");
    bindHold(".ex-left", "left");
    bindHold(".ex-right", "right");
    bindHold(".ex-cab-l", "cabL");
    bindHold(".ex-cab-r", "cabR");
  }
}
