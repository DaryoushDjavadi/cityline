/**
 * 0.186 Begehbare 3D-Untergrund-Mine:
 * Self-contained THREE.Scene (like diveScene.ts) rendered when entering a built Bergwerk.
 * Features an arched rock cavern with wooden support beams, hanging lanterns, rails with an
 * animated ore cart, a hoist cage, 4 distinct glinting ore veins (Iron, Coal, Copper, Gold),
 * animated miners with hardhats & pickaxes, a first-person pickaxe, sparks, and free look/walk.
 */
import * as THREE from "three";
import {
  MINE_MATERIALS,
  mineMaterialShare,
  mineMaterialSpec,
  type MineMaterial,
} from "../../../shared/src/index.ts";
import { playSfx } from "../audio/sfx.ts";

export interface MineVeinState {
  id: MineMaterial;
  active: boolean;
  progress: number; // 0..1
  workers: number;
}

export interface MineFrameInfo {
  veins: MineVeinState[];
  targetVein: MineMaterial;
  combo: number;
  activeCount: number;
}

export interface MineSceneHooks {
  onHarvest: (mat: MineMaterial, assisted: boolean) => void;
  onEnableMaterial?: (mat: MineMaterial) => void;
}

interface VeinRig {
  id: MineMaterial;
  pos: THREE.Vector3;
  normalX: number; // +1 on left wall (faces +X), -1 on right wall (faces -X)
  group: THREE.Group;
  hitBox: THREE.Mesh;
  oreMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshBasicMaterial;
  barFill: THREE.Mesh;
  barMat: THREE.MeshBasicMaterial;
  baseEmissive: THREE.Color;
  progress: number;
  flash: number;
  sparklePhase: number;
}

interface MinerRig {
  group: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  head: THREE.Group;
  vein: MineMaterial | null;
  slotIndex: number;
  targetPos: THREE.Vector3;
  pos: THREE.Vector3;
  yaw: number;
  swingPhase: number;
  swingSpeed: number;
  prevCycle: number;
}

interface Spark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  ownedMat?: THREE.Material;
}

const VEIN_LAYOUT: { id: MineMaterial; x: number; z: number; normalX: number }[] = [
  { id: "iron", x: -5.3, z: 1.0, normalX: 1 },
  { id: "coal", x: -5.3, z: -3.6, normalX: 1 },
  { id: "copper", x: 5.3, z: 1.0, normalX: -1 },
  { id: "gold", x: 5.3, z: -3.6, normalX: -1 },
];

const CHAMBER_MIN_X = -3.4;
const CHAMBER_MAX_X = 3.4;
const CHAMBER_MIN_Z = -5.4;
const CHAMBER_MAX_Z = 5.4;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class MineScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly lowGfx: boolean;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private hooks: MineSceneHooks | null = null;

  private veins = new Map<MineMaterial, VeinRig>();
  private hitMeshes: THREE.Object3D[] = [];
  private miners: MinerRig[] = [];
  private sparks: Spark[] = [];
  private sparkGeo: THREE.BoxGeometry | null = null;
  private sparkMats: THREE.MeshBasicMaterial[] = [];

  private lanterns: { group: THREE.Group; phase: number; light?: THREE.PointLight; baseIntensity: number }[] = [];
  private cartGroup: THREE.Group | null = null;
  private cartWheels: THREE.Mesh[] = [];
  private cartT = 0;
  private hoistCage: THREE.Group | null = null;

  // First-person pickaxe
  private pickPivot: THREE.Group | null = null;
  private pickSwing = 0; // 0 = idle, >0 = swinging down & back
  private camKick = 0;
  private camRollKick = 0;
  private camFovKick = 0;
  private baseFov = 68;

  // Player camera pose
  private px = 0;
  private py = 1.72;
  private pz = 4.2;
  private yaw = 0;
  private pitch = -0.05;
  private autoLookYaw: number | null = null;
  private autoLookPitch: number | null = null;
  private moveKeys = { fwd: false, back: false, left: false, right: false };
  private bobPhase = 0;

  // Active mining state
  private activeMats: MineMaterial[] = ["iron"];
  private shaftBonus = 1;
  private workerCount = 3;
  private time = 0;
  private lastWorkerSfx = 0;
  private combo = 0;
  private comboUntil = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly tmpSparkOrigin = new THREE.Vector3();
  private readonly ndc = new THREE.Vector2();

  public active = false;

  constructor(renderer: THREE.WebGLRenderer, lowGfx = false) {
    this.renderer = renderer;
    this.lowGfx = lowGfx;
  }

  public open(
    activeMaterials: MineMaterial[],
    staffCount: number,
    hasShaft: boolean,
    hooks: MineSceneHooks,
  ): void {
    this.close();
    this.hooks = hooks;
    this.activeMats = [...activeMaterials];
    this.workerCount = clamp(Math.max(2, staffCount || 2), 2, 6);
    this.shaftBonus = hasShaft ? 1.3 : 1;
    this.time = 0;
    this.lastWorkerSfx = 0;
    this.combo = 0;
    this.comboUntil = 0;
    this.pickSwing = 0;
    this.camKick = 0;
    this.px = 0;
    this.py = 1.72;
    this.pz = 4.2;
    this.yaw = 0;
    this.pitch = -0.05;
    this.autoLookYaw = null;
    this.autoLookPitch = null;
    this.moveKeys = { fwd: false, back: false, left: false, right: false };

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161210);
    scene.fog = new THREE.FogExp2(0x181310, 0.048);

    const rect = this.renderer.domElement.getBoundingClientRect();
    const aspect = Math.max(0.4, (rect.width || window.innerWidth) / Math.max(1, rect.height || window.innerHeight));
    const camera = new THREE.PerspectiveCamera(62, aspect, 0.08, 42);
    scene.add(camera);

    this.scene = scene;
    this.camera = camera;

    this.buildLighting(scene);
    this.buildCavern(scene);
    this.buildRailsAndCart(scene);
    this.buildHoistCage(scene);
    this.buildVeins(scene);
    this.buildMiners(scene, this.workerCount);
    this.buildFirstPersonPickaxe(camera);
    this.buildSparkPool();

    this.assignMinersToActiveVeins(true);
    this.applyCameraPose();
    this.active = true;
  }

  public close(): void {
    this.active = false;
    this.hooks = null;
    this.moveKeys = { fwd: false, back: false, left: false, right: false };
    if (this.scene) {
      this.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          for (const m of mat) m.dispose();
        } else if (mat) {
          mat.dispose();
        }
      });
    }
    this.sparkGeo?.dispose();
    for (const m of this.sparkMats) m.dispose();
    this.sparkGeo = null;
    this.sparkMats = [];
    this.sparks = [];
    this.veins.clear();
    this.hitMeshes = [];
    this.miners = [];
    this.lanterns = [];
    this.cartGroup = null;
    this.cartWheels = [];
    this.hoistCage = null;
    this.pickPivot = null;
    this.scene = null;
    this.camera = null;
  }

  public resize(width: number, height: number): void {
    if (!this.camera) return;
    this.camera.aspect = Math.max(0.4, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  public setActiveMaterials(mats: MineMaterial[]): void {
    this.activeMats = [...mats];
    this.assignMinersToActiveVeins(false);
  }

  public setMoveKey(dir: "fwd" | "back" | "left" | "right", down: boolean): void {
    this.moveKeys[dir] = down;
  }

  public lookBy(dx: number, dy: number): void {
    this.autoLookYaw = null;
    this.autoLookPitch = null;
    this.yaw = wrapAngle(this.yaw - dx * 0.0046);
    this.pitch = clamp(this.pitch - dy * 0.0042, -0.78, 0.72);
  }

  public focusVein(mat: MineMaterial): void {
    const v = this.veins.get(mat);
    if (!v) return;
    const dx = v.pos.x - this.px;
    const dz = v.pos.z - this.pz;
    const dist = Math.hypot(dx, dz);
    this.autoLookYaw = Math.atan2(-dx, -dz);
    this.autoLookPitch = clamp(Math.atan2(1.75 - this.py, Math.max(1, dist)), -0.35, 0.35);
  }

  /** Raycast tap/click against the 4 ore veins; returns the hit material or null. */
  public pickVeinAt(clientX: number, clientY: number, rect: DOMRect): MineMaterial | null {
    if (!this.camera || !this.active || this.hitMeshes.length === 0) return null;
    this.ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) return null;
    const id = hits[0].object.userData.vein as MineMaterial | undefined;
    return id ?? null;
  }

  /** Pick the vein the camera is currently facing most closely (preferring active veins). */
  public bestTargetVein(): MineMaterial {
    const pool = this.activeMats.length > 0 ? this.activeMats : (["iron"] as MineMaterial[]);
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    let best: MineMaterial = pool[0];
    let bestScore = -999;
    for (const id of pool) {
      const v = this.veins.get(id);
      if (!v) continue;
      const dx = v.pos.x - this.px;
      const dz = v.pos.z - this.pz;
      const dist = Math.max(0.5, Math.hypot(dx, dz));
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      const score = dot * 2.2 - dist * 0.08;
      if (score > bestScore) {
        bestScore = score;
        best = id;
      }
    }
    return best;
  }

  /** Player actively assists mining a specific vein (or the faced active vein). */
  public assistMine(target?: MineMaterial): { mat: MineMaterial; completed: boolean; combo: number } | null {
    if (!this.active) return null;
    const mat = target ?? this.bestTargetVein();
    const vein = this.veins.get(mat);
    if (!vein) return null;

    // If the player tapped a paused vein directly in 3D, auto-enable it so tapping always feels responsive.
    if (!this.activeMats.includes(mat) && target) {
      this.hooks?.onEnableMaterial?.(mat);
    }

    const now = performance.now();
    if (now < this.comboUntil) {
      this.combo = Math.min(5, this.combo + 1);
    } else {
      this.combo = 1;
    }
    this.comboUntil = now + 1800;

    this.pickSwing = 1;
    this.camKick = 0.068;
    this.camRollKick = (this.combo % 2 === 0 ? 1 : -1) * 0.032;
    this.camFovKick = 1.8;
    vein.flash = 1;
    playSfx("pickaxeHeavy");

    const spec = mineMaterialSpec(mat);
    const comboMult = 1 + (this.combo - 1) * 0.14;
    // Noticeable progress burst (~18% on iron, slightly less on rarer gold so gold still feels precious)
    const baseBoost = mat === "gold" ? 0.13 : mat === "copper" ? 0.17 : 0.20;
    vein.progress += baseBoost * comboMult;

    this.spawnSparks(
      this.tmpSparkOrigin.set(vein.pos.x + vein.normalX * 0.65, 1.55 + Math.random() * 0.55, vein.pos.z + (Math.random() - 0.5) * 1.1),
      vein.normalX,
      spec.accent,
      this.lowGfx ? 8 : 14,
      true,
    );

    let completed = false;
    if (vein.progress >= 1) {
      vein.progress -= 1;
      completed = true;
      this.completeVeinCycle(vein, true);
    }
    return { mat, completed, combo: this.combo };
  }

  public update(dt: number): MineFrameInfo {
    const step = Math.min(0.05, Math.max(0.001, dt));
    this.time += step;

    // Smooth auto-turn toward a selected vein
    if (this.autoLookYaw !== null && this.autoLookPitch !== null) {
      const dyaw = wrapAngle(this.autoLookYaw - this.yaw);
      const dpitch = this.autoLookPitch - this.pitch;
      const alpha = 1 - Math.exp(-7.5 * step);
      this.yaw = wrapAngle(this.yaw + dyaw * alpha);
      this.pitch += dpitch * alpha;
      if (Math.abs(dyaw) < 0.015 && Math.abs(dpitch) < 0.015) {
        this.autoLookYaw = null;
        this.autoLookPitch = null;
      }
    }

    // Optional WASD movement inside cavern
    const fwd = (this.moveKeys.fwd ? 1 : 0) - (this.moveKeys.back ? 1 : 0);
    const strafe = (this.moveKeys.right ? 1 : 0) - (this.moveKeys.left ? 1 : 0);
    if (fwd !== 0 || strafe !== 0) {
      const len = Math.hypot(fwd, strafe);
      const speed = 3.4 * step;
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      this.px = clamp(this.px + ((fx * fwd + rx * strafe) / len) * speed, CHAMBER_MIN_X, CHAMBER_MAX_X);
      this.pz = clamp(this.pz + ((fz * fwd + rz * strafe) / len) * speed, CHAMBER_MIN_Z, CHAMBER_MAX_Z);
      this.bobPhase += step * 8.5;
    }

    // Decay combo if idle
    if (this.combo > 0 && performance.now() > this.comboUntil) {
      this.combo = 0;
    }

    // Animate hanging lanterns
    for (const l of this.lanterns) {
      l.group.rotation.z = Math.sin(this.time * 1.45 + l.phase) * 0.055;
      l.group.rotation.x = Math.cos(this.time * 1.1 + l.phase) * 0.03;
      if (l.light) {
        l.light.intensity = l.baseIntensity * (0.93 + Math.sin(this.time * 7.2 + l.phase * 3) * 0.045 + Math.sin(this.time * 13.4 + l.phase) * 0.025);
      }
    }

    // Animate ore cart on center rails
    if (this.cartGroup) {
      this.cartT += step * 0.34;
      const nextZ = Math.sin(this.cartT) * 5.2;
      const dz = nextZ - this.cartGroup.position.z;
      this.cartGroup.position.z = nextZ;
      for (const w of this.cartWheels) w.rotation.x += dz * 3.1;
    }

    // Subtle hoist cage bob near entrance
    if (this.hoistCage) {
      this.hoistCage.position.y = 0.05 + Math.sin(this.time * 1.2) * 0.06;
    }

    // Advance active veins automatically based on assigned workers
    const activeCount = this.activeMats.length;
    const share = mineMaterialShare(activeCount);
    const workerCounts = new Map<MineMaterial, number>();
    for (const m of this.miners) {
      if (m.vein) workerCounts.set(m.vein, (workerCounts.get(m.vein) ?? 0) + 1);
    }

    const aimedVein = this.bestTargetVein();
    for (const vein of this.veins.values()) {
      const isActive = this.activeMats.includes(vein.id);
      const isAimed = vein.id === aimedVein;
      const spec = mineMaterialSpec(vein.id);
      vein.sparklePhase += step * (isActive ? 3.2 : 0.7);
      vein.flash = Math.max(0, vein.flash - step * 3.6);

      if (isActive) {
        const assigned = Math.max(1, workerCounts.get(vein.id) ?? 1);
        // Scale auto-mining rate by workers, parallel share, and shaft upgrade
        const rate = (1 / spec.cycleSec) * (0.65 + assigned * 0.38) * share * this.shaftBonus;
        vein.progress += rate * step;
        if (vein.progress >= 1) {
          vein.progress -= 1;
          this.completeVeinCycle(vein, false);
        }
      }

      // Update vein visual glow & 3D progress bar (with subtle highlight on the aimed vein)
      const aimBoost = isAimed ? 0.28 + 0.1 * Math.sin(this.time * 5.2) : 0;
      const pulse = (isActive ? 0.45 + 0.3 * Math.sin(vein.sparklePhase) + vein.flash * 0.95 : 0.1) + aimBoost;
      vein.oreMat.emissiveIntensity = pulse;
      vein.accentMat.emissiveIntensity = (isActive ? 0.65 + 0.45 * Math.sin(vein.sparklePhase * 1.5) + vein.flash * 1.15 : 0.12) + aimBoost * 1.15;
      vein.beaconMat.color.set(isActive || isAimed ? spec.accent : "#3c3733");
      const p = clamp(vein.progress, 0.02, 1);
      vein.barFill.scale.x = p;
      vein.barFill.position.x = -(1 - p) * 0.65;
      vein.barMat.color.set(isActive ? spec.accent : "#4e4742");
    }

    // Animate miners walking & swinging pickaxes
    for (const miner of this.miners) {
      const dx = miner.targetPos.x - miner.pos.x;
      const dz = miner.targetPos.z - miner.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.08) {
        const move = Math.min(dist, 2.3 * step);
        miner.pos.x += (dx / dist) * move;
        miner.pos.z += (dz / dist) * move;
        miner.group.position.set(miner.pos.x, Math.abs(Math.sin(this.time * 8 + miner.slotIndex)) * 0.05, miner.pos.z);
        miner.yaw = Math.atan2(dx, dz);
        miner.group.rotation.y = miner.yaw;
        miner.rightArm.rotation.x = -0.35 + Math.sin(this.time * 8 + miner.slotIndex) * 0.25;
        miner.leftArm.rotation.x = -Math.sin(this.time * 8 + miner.slotIndex) * 0.25;
      } else if (miner.vein && this.activeMats.includes(miner.vein)) {
        const vein = this.veins.get(miner.vein)!;
        const faceYaw = Math.atan2(vein.pos.x - miner.pos.x, vein.pos.z - miner.pos.z);
        miner.yaw += wrapAngle(faceYaw - miner.yaw) * Math.min(1, step * 10);
        miner.group.rotation.y = miner.yaw;
        miner.group.position.set(miner.pos.x, 0, miner.pos.z);

        miner.swingPhase += step * miner.swingSpeed;
        const cycle = Math.floor(miner.swingPhase / (Math.PI * 2));
        const phase = miner.swingPhase % (Math.PI * 2);
        // Snappy overhead windup → fast strike down at phase ~ 4.4 rad
        const swing = phase < 3.6
          ? -0.25 - (phase / 3.6) * 1.45
          : -1.7 + Math.sin(((phase - 3.6) / (Math.PI * 2 - 3.6)) * Math.PI) * 2.15;
        miner.rightArm.rotation.x = swing;
        miner.leftArm.rotation.x = -0.35 + swing * 0.25;
        miner.head.rotation.x = 0.08 + Math.max(0, swing) * 0.14;

        if (cycle !== miner.prevCycle) {
          miner.prevCycle = cycle;
          vein.flash = Math.max(vein.flash, 0.45);
          const spec = mineMaterialSpec(vein.id);
          this.spawnSparks(
            this.tmpSparkOrigin.set(vein.pos.x + vein.normalX * 0.65, 1.35 + Math.random() * 0.35, miner.pos.z),
            vein.normalX,
            spec.accent,
            this.lowGfx ? 3 : 5,
            false,
          );
          if (this.time - this.lastWorkerSfx > 0.42) {
            this.lastWorkerSfx = this.time;
            playSfx("pickaxe");
          }
        }
      } else {
        // Idle rest pose if all materials are paused
        miner.group.position.set(miner.pos.x, 0, miner.pos.z);
        miner.rightArm.rotation.x += (-0.18 - miner.rightArm.rotation.x) * Math.min(1, step * 6);
        miner.leftArm.rotation.x += (0 - miner.leftArm.rotation.x) * Math.min(1, step * 6);
      }
    }

    // First-person pickaxe animation
    if (this.pickSwing > 0) {
      this.pickSwing = Math.max(0, this.pickSwing - step * 3.8);
    }
    if (this.camKick > 0) {
      this.camKick = Math.max(0, this.camKick * Math.exp(-step * 12) - step * 0.04);
    }
    if (Math.abs(this.camRollKick) > 0.0005) {
      this.camRollKick *= Math.exp(-step * 11);
    } else {
      this.camRollKick = 0;
    }
    if (this.camFovKick > 0.02) {
      this.camFovKick *= Math.exp(-step * 10);
    } else {
      this.camFovKick = 0;
    }
    if (this.pickPivot) {
      const idleBob = Math.sin(this.time * 2.2) * 0.012 + Math.sin(this.bobPhase) * 0.018;
      const s = this.pickSwing;
      // s goes 1 -> 0: wind up briefly then snap forward & down
      const strike = s > 0.72 ? -(1 - s) * 2.8 : Math.sin((s / 0.72) * Math.PI) * 1.15;
      this.pickPivot.position.set(0.36 - strike * 0.08, -0.34 + idleBob - strike * 0.06, -0.58 - strike * 0.14);
      this.pickPivot.rotation.set(-0.22 - strike * 0.95, 0.28 + strike * 0.18, 0.12 - strike * 0.25);
    }

    // Update sparks
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const sp = this.sparks[i];
      sp.life -= step;
      if (sp.life <= 0) {
        this.scene?.remove(sp.mesh);
        sp.ownedMat?.dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vel.y -= 7.8 * step;
      sp.mesh.position.addScaledVector(sp.vel, step);
      sp.mesh.rotation.x += step * 8;
      sp.mesh.rotation.y += step * 6;
      const sc = clamp(sp.life / sp.maxLife, 0.15, 1);
      sp.mesh.scale.setScalar(sc);
    }

    this.applyCameraPose();

    const veinStates: MineVeinState[] = MINE_MATERIALS.map((spec) => {
      const v = this.veins.get(spec.id);
      return {
        id: spec.id,
        active: this.activeMats.includes(spec.id),
        progress: v ? clamp(v.progress, 0, 1) : 0,
        workers: workerCounts.get(spec.id) ?? 0,
      };
    });

    return {
      veins: veinStates,
      targetVein: this.bestTargetVein(),
      combo: this.combo,
      activeCount,
    };
  }

  public render(): void {
    if (!this.scene || !this.camera || !this.active) return;
    this.renderer.render(this.scene, this.camera);
  }

  private completeVeinCycle(vein: VeinRig, assisted: boolean): void {
    const spec = mineMaterialSpec(vein.id);
    vein.flash = 1.3;
    playSfx("mineYield");
    this.spawnSparks(
      this.tmpSparkOrigin.set(vein.pos.x + vein.normalX * 0.75, 1.7, vein.pos.z),
      vein.normalX,
      spec.accent,
      this.lowGfx ? 10 : 18,
      true,
    );
    this.hooks?.onHarvest(vein.id, assisted);
  }

  private applyCameraPose(): void {
    if (!this.camera) return;
    this.camera.position.set(this.px, this.py + Math.sin(this.bobPhase * 2) * 0.02, this.pz);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch - this.camKick;
    this.camera.rotation.z = this.camRollKick;
    const wantFov = this.baseFov + this.camFovKick;
    if (Math.abs(this.camera.fov - wantFov) > 0.03) {
      this.camera.fov = wantFov;
      this.camera.updateProjectionMatrix();
    }
  }

  // ------------------------------------------------------------------ 3D builders

  private buildLighting(scene: THREE.Scene): void {
    // Warm-slate ambient so cavern rock & workers are always crisp and readable
    const hemi = new THREE.HemisphereLight(0xffddb0, 0x2a262c, 0.92);
    scene.add(hemi);

    const fill = new THREE.DirectionalLight(0xffc985, 0.55);
    fill.position.set(2, 6, 4);
    scene.add(fill);
  }

  private buildCavern(scene: THREE.Scene): void {
    const rockFloorMat = new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 0.95, metalness: 0.05 });
    const rockWallMat = new THREE.MeshStandardMaterial({ color: 0x453d38, roughness: 0.92, metalness: 0.06, flatShading: true });
    const rockDarkMat = new THREE.MeshStandardMaterial({ color: 0x2e2825, roughness: 0.95, metalness: 0.04, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.88, metalness: 0.04 });
    const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x4d321d, roughness: 0.9, metalness: 0.04 });

    // Cavern floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(15, 0.4, 20), rockFloorMat);
    floor.position.set(0, -0.2, -0.5);
    scene.add(floor);

    // Subtle cobblestone / dirt patches on floor
    const dirtGeo = new THREE.CylinderGeometry(1.4, 1.8, 0.05, 7);
    for (let i = 0; i < 8; i += 1) {
      const patch = new THREE.Mesh(dirtGeo, i % 2 === 0 ? rockDarkMat : rockWallMat);
      patch.position.set(((i * 3.7) % 7) - 3.5, 0.01, -6.5 + i * 1.9);
      patch.scale.set(1.1 + (i % 3) * 0.25, 1, 0.9 + (i % 2) * 0.35);
      scene.add(patch);
    }

    // Left & right rock walls with faceted boulders so the tunnel feels organic
    const wallGeo = new THREE.BoxGeometry(1.4, 6.4, 20);
    const leftWall = new THREE.Mesh(wallGeo, rockWallMat);
    leftWall.position.set(-6.5, 3.0, -0.5);
    scene.add(leftWall);
    const rightWall = new THREE.Mesh(wallGeo, rockWallMat);
    rightWall.position.set(6.5, 3.0, -0.5);
    scene.add(rightWall);

    // Vaulted ceiling panels (angled rock roof)
    const roofSideGeo = new THREE.BoxGeometry(5.6, 0.9, 20);
    const leftRoof = new THREE.Mesh(roofSideGeo, rockDarkMat);
    leftRoof.position.set(-3.6, 5.7, -0.5);
    leftRoof.rotation.z = 0.34;
    scene.add(leftRoof);
    const rightRoof = new THREE.Mesh(roofSideGeo, rockDarkMat);
    rightRoof.position.set(3.6, 5.7, -0.5);
    rightRoof.rotation.z = -0.34;
    scene.add(rightRoof);
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.8, 20), rockDarkMat);
    topCap.position.set(0, 6.55, -0.5);
    scene.add(topCap);

    // Back wall with deep dark mine shaft archway
    const backLeft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 6.6, 1.4), rockWallMat);
    backLeft.position.set(-4.3, 3.1, -8.9);
    scene.add(backLeft);
    const backRight = new THREE.Mesh(new THREE.BoxGeometry(5.2, 6.6, 1.4), rockWallMat);
    backRight.position.set(4.3, 3.1, -8.9);
    scene.add(backRight);
    const backTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 1.4), rockDarkMat);
    backTop.position.set(0, 5.1, -8.9);
    scene.add(backTop);
    const deepShaft = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.8, 3.6), new THREE.MeshBasicMaterial({ color: 0x090707 }));
    deepShaft.position.set(0, 1.9, -10.5);
    scene.add(deepShaft);

    // Front wall behind player (entrance shaft wall)
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(14, 6.6, 1.2), rockDarkMat);
    frontWall.position.set(0, 3.1, 8.8);
    scene.add(frontWall);

    // Faceted rock outcrops along upper walls for depth
    const boulderGeo = new THREE.DodecahedronGeometry(0.95, 0);
    for (let i = 0; i < 14; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const b = new THREE.Mesh(boulderGeo, i % 3 === 0 ? rockDarkMat : rockWallMat);
      b.position.set(side * (5.55 + (i % 3) * 0.12), 4.0 + (i % 3) * 0.55, -7.2 + i * 1.12);
      b.scale.set(0.85, 0.75 + (i % 2) * 0.35, 1.15);
      b.rotation.set(i * 0.6, i * 1.1, i * 0.4);
      scene.add(b);
    }

    // Wooden timber support arches (Stützbalken) + hanging lanterns
    const postGeo = new THREE.BoxGeometry(0.38, 5.2, 0.38);
    const beamGeo = new THREE.BoxGeometry(11.6, 0.42, 0.42);
    const braceGeo = new THREE.BoxGeometry(1.4, 0.24, 0.24);
    const lampMetalMat = new THREE.MeshStandardMaterial({ color: 0x262322, roughness: 0.6, metalness: 0.6 });
    const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc663 });

    const archZs = [-6.4, -2.2, 2.2, 6.0];
    archZs.forEach((az, idx) => {
      const lp = new THREE.Mesh(postGeo, woodMat);
      lp.position.set(-5.55, 2.6, az);
      scene.add(lp);
      const rp = new THREE.Mesh(postGeo, woodMat);
      rp.position.set(5.55, 2.6, az);
      scene.add(rp);
      const beam = new THREE.Mesh(beamGeo, woodDarkMat);
      beam.position.set(0, 5.25, az);
      scene.add(beam);

      const lb = new THREE.Mesh(braceGeo, woodDarkMat);
      lb.position.set(-4.95, 4.65, az);
      lb.rotation.z = 0.78;
      scene.add(lb);
      const rb = new THREE.Mesh(braceGeo, woodDarkMat);
      rb.position.set(4.95, 4.65, az);
      rb.rotation.z = -0.78;
      scene.add(rb);

      // Hanging warm lanterns on alternating sides + center
      const lanternX = idx % 2 === 0 ? -2.2 : 2.2;
      const lGroup = new THREE.Group();
      lGroup.position.set(lanternX, 5.05, az);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 5), lampMetalMat);
      chain.position.y = -0.42;
      lGroup.add(chain);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 6), lampMetalMat);
      cap.position.y = -0.84;
      lGroup.add(cap);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.28, 6), lampGlowMat);
      glass.position.y = -1.03;
      lGroup.add(glass);
      const baseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.06, 6), lampMetalMat);
      baseCap.position.y = -1.19;
      lGroup.add(baseCap);

      let light: THREE.PointLight | undefined;
      if (!this.lowGfx || idx < 3) {
        light = new THREE.PointLight(0xffb457, 14, 15, 1.5);
        light.position.y = -1.05;
        lGroup.add(light);
      }
      scene.add(lGroup);
      this.lanterns.push({ group: lGroup, phase: idx * 1.7, light, baseIntensity: 14 });
    });

    // Timber props: wooden crate & barrel near entrance
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), woodMat);
    crate.position.set(-3.8, 0.425, 5.8);
    crate.rotation.y = 0.25;
    scene.add(crate);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.92, 10), woodDarkMat);
    barrel.position.set(3.9, 0.46, 5.6);
    scene.add(barrel);
  }

  private buildRailsAndCart(scene: THREE.Scene): void {
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x523722, roughness: 0.92 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x8d959e, roughness: 0.42, metalness: 0.72 });

    // Wooden sleepers along center track
    const sleeperGeo = new THREE.BoxGeometry(1.5, 0.07, 0.18);
    for (let z = -8.2; z <= 7.0; z += 0.65) {
      const s = new THREE.Mesh(sleeperGeo, sleeperMat);
      s.position.set(0, 0.035, z);
      scene.add(s);
    }

    // Two steel rails
    const railGeo = new THREE.BoxGeometry(0.08, 0.09, 15.8);
    for (const rx of [-0.52, 0.52]) {
      const r = new THREE.Mesh(railGeo, railMat);
      r.position.set(rx, 0.1, -0.6);
      scene.add(r);
    }

    // Animated ore cart (Lore)
    const cart = new THREE.Group();
    cart.position.set(0, 0.14, -2.5);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x5b6169, roughness: 0.55, metalness: 0.65 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.5, metalness: 0.7 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.45, metalness: 0.75 });

    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.66, 1.56), bodyMat);
    tub.position.y = 0.56;
    cart.add(tub);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.09, 1.66), rimMat);
    rim.position.y = 0.89;
    cart.add(rim);

    // Ore chunks heaped inside the cart
    const heapGeo = new THREE.DodecahedronGeometry(0.26, 0);
    const heapColors = [0x98a9bc, 0xcf753e, 0xecc040, 0x4d525b, 0x60e5e8];
    for (let i = 0; i < 7; i += 1) {
      const m = new THREE.MeshStandardMaterial({
        color: heapColors[i % heapColors.length],
        roughness: 0.4,
        metalness: 0.5,
        emissive: heapColors[i % heapColors.length],
        emissiveIntensity: 0.18,
      });
      const chunk = new THREE.Mesh(heapGeo, m);
      chunk.position.set(((i % 3) - 1) * 0.28, 0.92 + (i % 2) * 0.14, ((i % 4) - 1.5) * 0.28);
      chunk.rotation.set(i * 0.7, i * 1.2, 0);
      cart.add(chunk);
    }

    const wheelGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.09, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wx of [-0.54, 0.54]) {
      for (const wz of [-0.46, 0.46]) {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.position.set(wx, 0.2, wz);
        cart.add(wheel);
        this.cartWheels.push(wheel);
      }
    }

    scene.add(cart);
    this.cartGroup = cart;
  }

  private buildHoistCage(scene: THREE.Scene): void {
    const cage = new THREE.Group();
    cage.position.set(0, 0.05, 7.2);
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.55, metalness: 0.65 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x6c4c2f, roughness: 0.88 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 1.8), deckMat);
    deck.position.y = 0.07;
    cage.add(deck);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 1.8), ironMat);
    roof.position.y = 2.85;
    cage.add(roof);
    const postGeo = new THREE.BoxGeometry(0.1, 2.8, 0.1);
    for (const px of [-1.02, 1.02]) {
      for (const pz of [-0.82, 0.82]) {
        const p = new THREE.Mesh(postGeo, ironMat);
        p.position.set(px, 1.45, pz);
        cage.add(p);
      }
    }
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.0, 6), ironMat);
    cable.position.y = 4.85;
    cage.add(cable);

    scene.add(cage);
    this.hoistCage = cage;
  }

  private buildVeins(scene: THREE.Scene): void {
    const rockBaseMat = new THREE.MeshStandardMaterial({ color: 0x332e2b, roughness: 0.94, flatShading: true });
    const rackWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.88 });
    const barBgMat = new THREE.MeshBasicMaterial({ color: 0x1a1715 });

    for (const cfg of VEIN_LAYOUT) {
      const spec = mineMaterialSpec(cfg.id);
      const group = new THREE.Group();
      group.position.set(cfg.x, 0, cfg.z);

      // Rock outcrop backing the vein
      const rockOutcrop = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), rockBaseMat);
      rockOutcrop.position.set(-cfg.normalX * 0.25, 1.55, 0);
      rockOutcrop.scale.set(0.65, 1.15, 1.45);
      group.add(rockOutcrop);

      // Primary ore chunks
      const oreMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: cfg.id === "coal" ? 0.82 : 0.34,
        metalness: cfg.id === "coal" ? 0.15 : 0.72,
        emissive: new THREE.Color(spec.color),
        emissiveIntensity: 0.4,
        flatShading: true,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: spec.accent,
        roughness: 0.25,
        metalness: 0.55,
        emissive: new THREE.Color(spec.accent),
        emissiveIntensity: 0.7,
        flatShading: true,
      });

      const orePositions: [number, number, number, number][] = [
        [0.42, 1.15, -0.78, 0.36],
        [0.52, 1.65, -0.22, 0.44],
        [0.46, 2.15, 0.32, 0.35],
        [0.50, 1.25, 0.72, 0.38],
        [0.36, 0.75, 0.08, 0.32],
        [0.44, 2.45, -0.45, 0.29],
      ];
      const oreGeo = cfg.id === "gold" ? new THREE.OctahedronGeometry(1, 0) : new THREE.DodecahedronGeometry(1, 0);
      orePositions.forEach(([ox, oy, oz, sc], i) => {
        const mesh = new THREE.Mesh(oreGeo, i % 3 === 1 ? accentMat : oreMat);
        mesh.position.set(cfg.normalX * ox, oy, oz);
        mesh.scale.set(sc * 0.85, sc * (cfg.id === "gold" ? 1.35 : 1.0), sc);
        mesh.rotation.set(i * 0.9, i * 1.3, i * 0.5);
        group.add(mesh);
      });

      // Beacon sign above vein + 3D progress bar
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 1.56), rackWoodMat);
      signBoard.position.set(cfg.normalX * 0.52, 3.15, 0);
      group.add(signBoard);

      const beaconMat = new THREE.MeshBasicMaterial({ color: spec.accent });
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 1.36), beaconMat);
      beacon.position.set(cfg.normalX * 0.6, 3.23, 0);
      group.add(beacon);

      // 3D Progress bar container (rotated so X axis scales along wall Z)
      const barHolder = new THREE.Group();
      barHolder.position.set(cfg.normalX * 0.61, 3.04, 0);
      barHolder.rotation.y = cfg.normalX > 0 ? Math.PI / 2 : -Math.PI / 2;
      const barBg = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.1), barBgMat);
      barHolder.add(barBg);
      const barMat = new THREE.MeshBasicMaterial({ color: spec.accent });
      const barFill = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.075), barMat);
      barFill.position.z = 0.01;
      barHolder.add(barFill);
      group.add(barHolder);

      // Generous invisible raycast hit-box for easy tapping/clicking
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 3.3, 2.8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitBox.position.set(cfg.normalX * 0.4, 1.65, 0);
      hitBox.userData.vein = cfg.id;
      group.add(hitBox);
      this.hitMeshes.push(hitBox);

      scene.add(group);
      this.veins.set(cfg.id, {
        id: cfg.id,
        pos: new THREE.Vector3(cfg.x, 0, cfg.z),
        normalX: cfg.normalX,
        group,
        hitBox,
        oreMat,
        accentMat,
        beaconMat,
        barFill,
        barMat,
        baseEmissive: new THREE.Color(spec.color),
        progress: 0.15 + Math.random() * 0.25,
        flash: 0,
        sparklePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildMiners(scene: THREE.Scene, count: number): void {
    const shirtColors = [0xc96c3a, 0x4f7fa3, 0x6b8e55, 0xb57c3a, 0x7b6399, 0xa85858];
    const overallMat = new THREE.MeshStandardMaterial({ color: 0x2f435a, roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x2a211b, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b994, roughness: 0.78 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf4c531, roughness: 0.35, metalness: 0.12 });
    const headlampMat = new THREE.MeshBasicMaterial({ color: 0xfff5c2 });
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2a, roughness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xbac4ce, roughness: 0.32, metalness: 0.8 });

    for (let i = 0; i < count; i += 1) {
      const g = new THREE.Group();
      const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColors[i % shirtColors.length], roughness: 0.82 });

      // Boots & legs
      for (const lx of [-0.12, 0.12]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.18), overallMat);
        leg.position.set(lx, 0.38, 0);
        g.add(leg);
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.24), bootMat);
        boot.position.set(lx, 0.07, 0.03);
        g.add(boot);
      }

      // Torso
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.26), shirtMat);
      torso.position.set(0, 0.92, 0);
      g.add(torso);
      const bib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.28), overallMat);
      bib.position.set(0, 0.84, 0);
      g.add(bib);

      // Head + yellow hardhat + headlamp
      const head = new THREE.Group();
      head.position.set(0, 1.38, 0);
      const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), skinMat);
      head.add(skull);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), helmetMat);
      dome.position.y = 0.08;
      head.add(dome);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.04, 10), helmetMat);
      brim.position.y = 0.11;
      head.add(brim);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), headlampMat);
      lamp.position.set(0, 0.17, 0.19);
      head.add(lamp);
      g.add(head);

      // Left arm
      const leftArm = new THREE.Group();
      leftArm.position.set(-0.29, 1.12, 0);
      const lMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.48, 0.13), shirtMat);
      lMesh.position.y = -0.2;
      leftArm.add(lMesh);
      g.add(leftArm);

      // Right arm + pickaxe
      const rightArm = new THREE.Group();
      rightArm.position.set(0.29, 1.12, 0);
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.48, 0.13), shirtMat);
      rMesh.position.y = -0.2;
      rightArm.add(rMesh);

      const pick = new THREE.Group();
      pick.position.set(0, -0.4, 0.08);
      pick.rotation.x = Math.PI * 0.42;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.78, 6), handleMat);
      shaft.position.y = 0.22;
      pick.add(shaft);
      const headBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.56), steelMat);
      headBar.position.y = 0.56;
      pick.add(headBar);
      rightArm.add(pick);
      g.add(rightArm);

      scene.add(g);
      this.miners.push({
        group: g,
        rightArm,
        leftArm,
        head,
        vein: null,
        slotIndex: i,
        targetPos: new THREE.Vector3(0, 0, 0),
        pos: new THREE.Vector3(0, 0, 0),
        yaw: 0,
        swingPhase: i * 1.45,
        swingSpeed: 3.7 + (i % 3) * 0.45,
        prevCycle: 0,
      });
    }
  }

  private buildFirstPersonPickaxe(camera: THREE.PerspectiveCamera): void {
    const pivot = new THREE.Group();
    pivot.position.set(0.36, -0.34, -0.58);

    const handleMat = new THREE.MeshStandardMaterial({ color: 0x85542d, roughness: 0.78 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: 0x3f2b1b, roughness: 0.9 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xd0d9e3, roughness: 0.28, metalness: 0.85 });

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.62, 8), handleMat);
    shaft.position.y = 0.14;
    pivot.add(shaft);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.028, 0.16, 8), wrapMat);
    grip.position.y = -0.08;
    pivot.add(grip);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.09), steelMat);
    collar.position.y = 0.42;
    pivot.add(collar);

    const tipFront = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 5), steelMat);
    tipFront.position.set(0, 0.41, -0.15);
    tipFront.rotation.x = -Math.PI * 0.56;
    pivot.add(tipFront);

    const tipBack = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, 0.16), steelMat);
    tipBack.position.set(0, 0.42, 0.11);
    tipBack.rotation.x = 0.14;
    pivot.add(tipBack);

    camera.add(pivot);
    this.pickPivot = pivot;
  }

  private buildSparkPool(): void {
    this.sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    this.sparkMats = [
      new THREE.MeshBasicMaterial({ color: 0xffde6a }),
      new THREE.MeshBasicMaterial({ color: 0xff9b3d }),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    ];
  }

  private spawnSparks(origin: THREE.Vector3, normalX: number, accentHex: string, count: number, bright: boolean): void {
    if (!this.scene || !this.sparkGeo) return;
    // Cap total active sparks for smooth mobile framerate
    if (this.sparks.length > 55) return;
    for (let i = 0; i < count; i += 1) {
      const owned = bright && i % 3 === 0 ? new THREE.MeshBasicMaterial({ color: accentHex }) : undefined;
      const mat = owned ?? this.sparkMats[i % this.sparkMats.length];
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      const speed = (bright ? 2.6 : 1.7) + Math.random() * (bright ? 2.4 : 1.4);
      const vel = new THREE.Vector3(
        normalX * (0.6 + Math.random() * 0.9) * speed,
        (0.55 + Math.random() * 0.95) * speed,
        (Math.random() - 0.5) * 1.6 * speed,
      );
      const maxLife = 0.34 + Math.random() * 0.32;
      this.sparks.push({ mesh, vel, life: maxLife, maxLife, ownedMat: owned });
    }
  }

  private assignMinersToActiveVeins(snap: boolean): void {
    const active = this.activeMats;
    const perVeinCount = new Map<MineMaterial, number>();
    this.miners.forEach((miner, idx) => {
      if (active.length === 0) {
        miner.vein = null;
        const standbyX = idx % 2 === 0 ? -2.2 : 2.2;
        const standbyZ = -2.2 + Math.floor(idx / 2) * 2.0;
        miner.targetPos.set(standbyX, 0, standbyZ);
        if (snap) {
          miner.pos.copy(miner.targetPos);
          miner.group.position.copy(miner.pos);
        }
        return;
      }
      const mat = active[idx % active.length];
      const slot = perVeinCount.get(mat) ?? 0;
      perVeinCount.set(mat, slot + 1);
      miner.vein = mat;
      const vein = this.veins.get(mat);
      if (vein) {
        const zOff = (slot === 0 ? -0.45 : slot === 1 ? 0.55 : (slot - 1) * 0.65);
        miner.targetPos.set(vein.pos.x + vein.normalX * 1.48, 0, vein.pos.z + zOff);
        if (snap) {
          miner.pos.copy(miner.targetPos);
          miner.group.position.copy(miner.pos);
        }
      }
    });
  }
}
