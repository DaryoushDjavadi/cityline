/**
 * 3D Storm & Tornado visual layer:
 * - Jagged 3D lightning bolts + impact sparks (with Lightning Rod grounding arc)
 * - Instanced hail & sweeping wind streaks
 * - Rising coastal/river floodwater (held back by Dikes, cached by city revision)
 * - Moving 3D low-poly tornado funnel + dust base + swirling debris
 * - Lasting building damage markers (rubble, scorch, cones, rising smoke)
 * - Automatic construction workers repairing damaged buildings (reusing the Quaternius resident character model)
 */
import * as THREE from "three";
import {
  CELL_SIZE,
  cellCoords,
  cellToWorld,
  floodableCells,
  terrainHeightAt,
  type CityState,
  type DamagedBuilding,
  type FloodCell,
  type LightningStrike,
  type StormRepairWorker,
  type StormSnapshot,
} from "../../../shared/src/index.ts";
import { plainFigureGeometry } from "./staffFigure.ts";
import { externalPeopleReady, externalRoleGeometry, personFrameKey, type RoleLookKey } from "./externalModels.ts";

const HAIL_COUNT = 260;
const WIND_STREAK_COUNT = 85;
const MAX_FLOOD_TILES = 2400;
const BOLT_POOL = 4;
const BOLT_SEGMENTS = 12;
const SPARK_COUNT = 36;
const TORNADO_RINGS = 18;
const TORNADO_DEBRIS = 110;
const MAX_DAMAGED_SLOTS = 64;
const MAX_SMOKE_PUFFS = 96;
const MAX_WORKERS = 8;

const BUILDER_ROLES: readonly RoleLookKey[] = ["builder0", "builder1", "builder2", "builder3"];
const WORKER_POSES = ["idle0", "walk0", "walk1", "walk2", "walk3", "walk4", "walk5", "work0", "work1", "work2", "work3"] as const;

interface HailDrop {
  x: number;
  y: number;
  z: number;
  vy: number;
  bounced: boolean;
  size: number;
}

interface WindStreak {
  x: number;
  y: number;
  z: number;
  speed: number;
  len: number;
  phase: number;
}

interface BoltSlot {
  group: THREE.Group;
  impactRing: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface TornadoDebrisItem {
  angle: number;
  height: number;
  radiusOffset: number;
  speed: number;
  spinX: number;
  spinZ: number;
  sx: number;
  sy: number;
  sz: number;
}

export class StormFxLayer {
  readonly group = new THREE.Group();

  private readonly hailMesh: THREE.InstancedMesh;
  private readonly hailDrops: HailDrop[] = [];

  private readonly windMesh: THREE.InstancedMesh;
  private readonly windStreaks: WindStreak[] = [];

  private readonly floodMesh: THREE.InstancedMesh;
  private readonly floodMat: THREE.MeshStandardMaterial;
  private cachedFloodRef: readonly FloodCell[] | null = null;
  private lastFloodLevel = -1;

  private readonly bolts: BoltSlot[] = [];
  private readonly boltSegGeo: THREE.BufferGeometry;
  private readonly boltMeshes: THREE.InstancedMesh;
  private readonly boltMat: THREE.MeshBasicMaterial;

  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparks: Spark[] = [];

  // Tornado visuals
  private readonly tornadoGroup = new THREE.Group();
  private readonly funnelMesh: THREE.InstancedMesh;
  private readonly dustRing: THREE.Mesh;
  private readonly debrisMesh: THREE.InstancedMesh;
  private readonly debrisItems: TornadoDebrisItem[] = [];

  // Lasting building damage visuals
  private readonly damageGroup = new THREE.Group();
  private readonly scorchMesh: THREE.InstancedMesh;
  private readonly rubbleMesh: THREE.InstancedMesh;
  private readonly coneMesh: THREE.InstancedMesh;
  private readonly smokeMesh: THREE.InstancedMesh;

  // Construction workers repairing damage (reusing Quaternius resident character model!)
  private readonly workerGroup = new THREE.Group();
  private readonly fallbackWorkerMesh: THREE.InstancedMesh;
  private readonly workerExtMeshes = new Map<string, THREE.InstancedMesh>();
  private workerExtReady = false;
  private workerSparkTimer = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpQuat = new THREE.Quaternion();

  private time = 0;

  constructor() {
    this.group.name = "storm-fx-layer";

    // 1. Instanced Hail
    const hailGeo = new THREE.IcosahedronGeometry(0.16, 0);
    const hailMat = new THREE.MeshStandardMaterial({
      color: 0xeaf6ff,
      roughness: 0.25,
      metalness: 0.05,
      emissive: 0x5c7c99,
      emissiveIntensity: 0.25,
    });
    this.hailMesh = new THREE.InstancedMesh(hailGeo, hailMat, HAIL_COUNT);
    this.hailMesh.frustumCulled = false;
    this.hailMesh.visible = false;
    for (let i = 0; i < HAIL_COUNT; i += 1) {
      this.hailDrops.push({
        x: (Math.random() - 0.5) * 90,
        y: 8 + Math.random() * 44,
        z: (Math.random() - 0.5) * 90,
        vy: 30 + Math.random() * 14,
        bounced: false,
        size: 0.75 + Math.random() * 0.65,
      });
    }
    this.group.add(this.hailMesh);

    // 2. Instanced Wind Gust Streaks
    const windGeo = new THREE.BoxGeometry(0.08, 0.06, 1);
    const windMat = new THREE.MeshBasicMaterial({
      color: 0xd7e8f5,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.windMesh = new THREE.InstancedMesh(windGeo, windMat, WIND_STREAK_COUNT);
    this.windMesh.frustumCulled = false;
    this.windMesh.visible = false;
    for (let i = 0; i < WIND_STREAK_COUNT; i += 1) {
      this.windStreaks.push({
        x: (Math.random() - 0.5) * 110,
        y: 2.5 + Math.random() * 24,
        z: (Math.random() - 0.5) * 110,
        speed: 32 + Math.random() * 24,
        len: 4.5 + Math.random() * 7.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.group.add(this.windMesh);

    // 3. Instanced Coastal & River Floodwater Tiles
    const floodGeo = new THREE.PlaneGeometry(CELL_SIZE * 1.04, CELL_SIZE * 1.04);
    floodGeo.rotateX(-Math.PI / 2);
    this.floodMat = new THREE.MeshStandardMaterial({
      color: 0x356c7d,
      roughness: 0.22,
      metalness: 0.12,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.floodMesh = new THREE.InstancedMesh(floodGeo, this.floodMat, MAX_FLOOD_TILES);
    this.floodMesh.count = 0;
    this.floodMesh.frustumCulled = false;
    this.floodMesh.visible = false;
    this.floodMesh.renderOrder = 2;
    this.group.add(this.floodMesh);

    // 4. Jagged 3D Lightning Bolts
    this.boltSegGeo = new THREE.BoxGeometry(0.42, 1, 0.42);
    this.boltMat = new THREE.MeshBasicMaterial({
      color: 0xf4fbff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.boltMeshes = new THREE.InstancedMesh(this.boltSegGeo, this.boltMat, BOLT_POOL * (BOLT_SEGMENTS + 5));
    this.boltMeshes.count = 0;
    this.boltMeshes.frustumCulled = false;
    this.boltMeshes.visible = false;
    this.boltMeshes.renderOrder = 5;
    this.group.add(this.boltMeshes);

    const ringGeo = new THREE.RingGeometry(0.6, 2.8, 12);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < BOLT_POOL; i += 1) {
      const slotGroup = new THREE.Group();
      slotGroup.visible = false;
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x9de8ff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const impactRing = new THREE.Mesh(ringGeo, ringMat);
      slotGroup.add(impactRing);
      this.group.add(slotGroup);
      this.bolts.push({ group: slotGroup, impactRing, ringMat });
    }

    // 5. Sparks (lightning impact & worker repair sparks)
    const sparkGeo = new THREE.OctahedronGeometry(0.24, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffe696,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
    this.sparkMesh.count = 0;
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.visible = false;
    this.group.add(this.sparkMesh);

    // 6. 3D Moving Tornado Funnel (stacked tapered rings + ground dust collar + swirling debris)
    this.tornadoGroup.visible = false;
    const funnelGeo = new THREE.CylinderGeometry(1.12, 0.86, 3.6, 10, 1, true);
    const funnelMat = new THREE.MeshStandardMaterial({
      color: 0x3b4452,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    this.funnelMesh = new THREE.InstancedMesh(funnelGeo, funnelMat, TORNADO_RINGS);
    this.funnelMesh.frustumCulled = false;
    this.tornadoGroup.add(this.funnelMesh);

    const dustGeo = new THREE.TorusGeometry(4.8, 1.85, 7, 14);
    dustGeo.rotateX(Math.PI / 2);
    const dustMat = new THREE.MeshStandardMaterial({
      color: 0x6f685f,
      roughness: 0.96,
      flatShading: true,
      transparent: true,
      opacity: 0.78,
    });
    this.dustRing = new THREE.Mesh(dustGeo, dustMat);
    this.tornadoGroup.add(this.dustRing);

    const debrisGeo = new THREE.BoxGeometry(1, 0.25, 0.55);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0x7c5b3e,
      roughness: 0.85,
      flatShading: true,
    });
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, TORNADO_DEBRIS);
    this.debrisMesh.frustumCulled = false;
    for (let i = 0; i < TORNADO_DEBRIS; i += 1) {
      this.debrisItems.push({
        angle: Math.random() * Math.PI * 2,
        height: 1 + Math.random() * 44,
        radiusOffset: 1.5 + Math.random() * 5.5,
        speed: 3.2 + Math.random() * 3.8,
        spinX: 2 + Math.random() * 5,
        spinZ: 2 + Math.random() * 5,
        sx: 0.5 + Math.random() * 1.1,
        sy: 0.4 + Math.random() * 0.7,
        sz: 0.4 + Math.random() * 0.9,
      });
    }
    this.tornadoGroup.add(this.debrisMesh);
    this.group.add(this.tornadoGroup);

    // 7. Lasting Building Damage Visuals (scorch base, broken rubble planks, orange cones, rising smoke)
    const scorchGeo = new THREE.PlaneGeometry(CELL_SIZE * 0.86, CELL_SIZE * 0.86);
    scorchGeo.rotateX(-Math.PI / 2);
    const scorchMat = new THREE.MeshStandardMaterial({
      color: 0x2b2928,
      roughness: 0.95,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.scorchMesh = new THREE.InstancedMesh(scorchGeo, scorchMat, MAX_DAMAGED_SLOTS);
    this.scorchMesh.count = 0;
    this.scorchMesh.frustumCulled = false;

    const rubbleGeo = new THREE.BoxGeometry(1.6, 0.35, 0.55);
    const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x6b4e38, roughness: 0.9, flatShading: true });
    this.rubbleMesh = new THREE.InstancedMesh(rubbleGeo, rubbleMat, MAX_DAMAGED_SLOTS * 3);
    this.rubbleMesh.count = 0;
    this.rubbleMesh.frustumCulled = false;

    const coneGeo = new THREE.ConeGeometry(0.28, 0.72, 6);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf06524, roughness: 0.6, flatShading: true });
    this.coneMesh = new THREE.InstancedMesh(coneGeo, coneMat, MAX_DAMAGED_SLOTS * 2);
    this.coneMesh.count = 0;
    this.coneMesh.frustumCulled = false;

    const smokeGeo = new THREE.DodecahedronGeometry(0.85, 0);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0x4b5058,
      roughness: 0.95,
      flatShading: true,
      transparent: true,
      opacity: 0.52,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE_PUFFS);
    this.smokeMesh.count = 0;
    this.smokeMesh.frustumCulled = false;

    this.damageGroup.add(this.scorchMesh, this.rubbleMesh, this.coneMesh, this.smokeMesh);
    this.group.add(this.damageGroup);

    // 8. Automatic Construction Workers (reusing the Quaternius resident/visitor character model!)
    const workerMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0.04 });
    this.fallbackWorkerMesh = new THREE.InstancedMesh(plainFigureGeometry(0xf28b24, 0x3b4d63, { hat: "helmet" }), workerMat, MAX_WORKERS);
    this.fallbackWorkerMesh.count = 0;
    this.fallbackWorkerMesh.frustumCulled = false;
    this.workerGroup.add(this.fallbackWorkerMesh);
    this.group.add(this.workerGroup);
    this.refreshWorkerModels();
  }

  private refreshWorkerModels(): void {
    if (this.workerExtReady || !externalPeopleReady()) return;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0.04 });
    let loaded = 0;
    for (const role of BUILDER_ROLES) {
      for (const pose of WORKER_POSES) {
        const geo = externalRoleGeometry(role, pose);
        if (!geo) continue;
        const mesh = new THREE.InstancedMesh(geo, mat, MAX_WORKERS);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        this.workerExtMeshes.set(`${role}:${pose}`, mesh);
        this.workerGroup.add(mesh);
        loaded += 1;
      }
    }
    if (loaded > 0) this.workerExtReady = true;
  }

  triggerStrikeFx(strike: LightningStrike): void {
    const count = strike.groundedByRod ? 10 : 16;
    for (let i = 0; i < count; i += 1) {
      if (this.sparks.length >= SPARK_COUNT) this.sparks.shift();
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 4 + Math.random() * 9;
      this.sparks.push({
        x: strike.x,
        y: strike.y + 0.4,
        z: strike.z,
        vx: Math.cos(angle) * spd,
        vy: 5 + Math.random() * 9,
        vz: Math.sin(angle) * spd,
        life: 0.35 + Math.random() * 0.35,
      });
    }
  }

  update(
    dt: number,
    storm: StormSnapshot,
    city: CityState | null,
    target: THREE.Vector3,
    windDir: THREE.Vector2,
    dikeKind = -1,
    damaged: readonly DamagedBuilding[] = [],
    workers: readonly StormRepairWorker[] = [],
  ): void {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    this.time += safeDt;

    this.updateHail(safeDt, storm, city, target, windDir);
    this.updateWindStreaks(safeDt, storm, target, windDir);
    this.updateFlood(storm, city, dikeKind);
    this.updateLightning(storm);
    this.updateTornado(storm, city);
    this.updateDamage(damaged, city);
    this.updateWorkers(safeDt, workers);
    this.updateSparks(safeDt);
  }

  private updateTornado(storm: StormSnapshot, city: CityState | null): void {
    const tn = storm.tornado;
    if (!tn || !tn.active || tn.strength <= 0.02) {
      this.tornadoGroup.visible = false;
      return;
    }
    this.tornadoGroup.visible = true;
    const baseY = city ? terrainHeightAt(city, tn.x, tn.z) : 0;

    // 18 stacked tapered funnel rings curving in a dynamic S-sway from cloud base down to ground
    for (let i = 0; i < TORNADO_RINGS; i += 1) {
      const t = i / (TORNADO_RINGS - 1); // 0 = ground, 1 = cloud base
      const y = baseY + 1.4 + t * 56;
      const swayX = Math.sin(this.time * 2.4 + t * 4.2) * (1.2 + t * 5.2);
      const swayZ = Math.cos(this.time * 2.1 + t * 3.8) * (1.2 + t * 4.8);
      const radius = (1.6 + Math.pow(t, 1.55) * 14.5) * (0.85 + 0.15 * tn.strength);
      this.dummy.position.set(tn.x + swayX, y, tn.z + swayZ);
      this.dummy.rotation.set(0, this.time * (5.5 - t * 2.4) + i * 0.5, Math.sin(this.time * 2 + t * 3) * 0.08);
      this.dummy.scale.set(radius, 1.08, radius);
      this.dummy.updateMatrix();
      this.funnelMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.funnelMesh.instanceMatrix.needsUpdate = true;

    // Ground dust collar
    this.dustRing.position.set(tn.x, baseY + 1.2, tn.z);
    this.dustRing.rotation.y = this.time * 4.2;
    const dustPulse = 0.92 + 0.14 * Math.sin(this.time * 6.5);
    this.dustRing.scale.set(dustPulse, 1, dustPulse);

    // Swirling debris chunks climbing the funnel
    for (let i = 0; i < TORNADO_DEBRIS; i += 1) {
      const d = this.debrisItems[i]!;
      const h = (d.height + this.time * 4.5) % 46;
      const t = h / 46;
      const ang = d.angle + this.time * d.speed;
      const r = 2.4 + Math.pow(t, 1.4) * 13.5 + d.radiusOffset;
      const swayX = Math.sin(this.time * 2.4 + t * 4.2) * (1.2 + t * 5.2);
      const swayZ = Math.cos(this.time * 2.1 + t * 3.8) * (1.2 + t * 4.8);
      this.dummy.position.set(tn.x + swayX + Math.cos(ang) * r, baseY + 0.8 + h, tn.z + swayZ + Math.sin(ang) * r);
      this.dummy.rotation.set(this.time * d.spinX, ang, this.time * d.spinZ);
      this.dummy.scale.set(d.sx, d.sy, d.sz);
      this.dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
  }

  private updateDamage(damaged: readonly DamagedBuilding[], city: CityState | null): void {
    if (!city || damaged.length === 0) {
      this.damageGroup.visible = false;
      return;
    }
    this.damageGroup.visible = true;
    const count = Math.min(MAX_DAMAGED_SLOTS, damaged.length);
    let rubbleCount = 0;
    let coneCount = 0;
    let smokeCount = 0;

    for (let i = 0; i < count; i += 1) {
      const d = damaged[i]!;
      const c = cellCoords(city, d.cell);
      const w = cellToWorld(city, c.x, c.y);
      const gy = terrainHeightAt(city, w.x, w.z);
      const rem = Math.max(0.15, 1 - d.progress);

      // Scorch/damage base patch
      this.dummy.position.set(w.x, gy + 0.12, w.z);
      this.dummy.rotation.set(0, (d.cell % 4) * (Math.PI / 2), 0);
      this.dummy.scale.setScalar(0.65 + 0.35 * rem);
      this.dummy.updateMatrix();
      this.scorchMesh.setMatrixAt(i, this.dummy.matrix);

      // Broken planks / roof debris around the building
      const planks = Math.min(3, d.severity);
      for (let p = 0; p < planks && rubbleCount < MAX_DAMAGED_SLOTS * 3; p += 1) {
        const a = (d.cell * 1.7 + p * 2.1) % (Math.PI * 2);
        const r = 2.6 + (p % 2) * 1.1;
        this.dummy.position.set(w.x + Math.cos(a) * r, gy + 0.25 + p * 0.12, w.z + Math.sin(a) * r);
        this.dummy.rotation.set(0.15 * p, a + 0.5, 0.22 * (p - 1));
        this.dummy.scale.setScalar((0.75 + d.severity * 0.18) * rem);
        this.dummy.updateMatrix();
        this.rubbleMesh.setMatrixAt(rubbleCount++, this.dummy.matrix);
      }

      // Bright orange warning cones at the corners
      for (let k = 0; k < 2 && coneCount < MAX_DAMAGED_SLOTS * 2; k += 1) {
        const sx = k === 0 ? -3.4 : 3.4;
        const sz = k === 0 ? 3.4 : -3.4;
        this.dummy.position.set(w.x + sx, gy + 0.36, w.z + sz);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.coneMesh.setMatrixAt(coneCount++, this.dummy.matrix);
      }

      // Rising dark smoke puffs (lightning, tornado, or severe damage)
      const puffs = d.severity >= 2 ? 2 : 1;
      for (let s = 0; s < puffs && smokeCount < MAX_SMOKE_PUFFS; s += 1) {
        const cycle = (this.time * 0.45 + i * 0.37 + s * 0.5) % 1;
        const sy = gy + 3.2 + cycle * 6.5;
        const sx = w.x + Math.sin(this.time * 1.4 + i + s) * (0.6 + cycle * 1.4);
        const sz = w.z + Math.cos(this.time * 1.1 + i + s) * (0.6 + cycle * 1.4);
        const sc = (0.45 + cycle * 1.05) * rem * (0.7 + d.severity * 0.2);
        this.dummy.position.set(sx, sy, sz);
        this.dummy.rotation.set(cycle * 2, cycle * 3, 0);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(smokeCount++, this.dummy.matrix);
      }
    }

    this.scorchMesh.count = count;
    this.scorchMesh.instanceMatrix.needsUpdate = true;
    this.rubbleMesh.count = rubbleCount;
    this.rubbleMesh.instanceMatrix.needsUpdate = true;
    this.coneMesh.count = coneCount;
    this.coneMesh.instanceMatrix.needsUpdate = true;
    this.smokeMesh.count = smokeCount;
    this.smokeMesh.instanceMatrix.needsUpdate = true;
  }

  private updateWorkers(dt: number, workers: readonly StormRepairWorker[]): void {
    if (!this.workerExtReady) this.refreshWorkerModels();

    for (const m of this.workerExtMeshes.values()) m.count = 0;
    this.fallbackWorkerMesh.count = 0;

    if (workers.length === 0) {
      this.workerGroup.visible = false;
      return;
    }
    this.workerGroup.visible = true;
    this.workerSparkTimer += dt;
    const emitRepairSpark = this.workerSparkTimer > 0.32;
    if (emitRepairSpark) this.workerSparkTimer = 0;

    let fbCount = 0;
    for (let i = 0; i < workers.length && i < MAX_WORKERS; i += 1) {
      const wk = workers[i]!;
      const role = BUILDER_ROLES[wk.variant % BUILDER_ROLES.length]!;
      const pose =
        wk.state === "walking"
          ? personFrameKey("walk", wk.phase)
          : wk.state === "repairing"
            ? `work${Math.floor(wk.phase * 1.5) % 4}`
            : "idle0";

      const extMesh = this.workerExtReady ? this.workerExtMeshes.get(`${role}:${pose}`) : undefined;
      this.dummy.position.set(wk.x, wk.y + 0.04, wk.z);
      this.dummy.rotation.set(0, wk.yaw, 0);
      this.dummy.scale.setScalar(1.12);
      this.dummy.updateMatrix();

      if (extMesh && extMesh.count < MAX_WORKERS) {
        extMesh.setMatrixAt(extMesh.count, this.dummy.matrix);
        extMesh.count += 1;
      } else if (fbCount < MAX_WORKERS) {
        this.fallbackWorkerMesh.setMatrixAt(fbCount++, this.dummy.matrix);
      }

      // Emit small repair sparks when worker is actively hammering/repairing
      if (emitRepairSpark && wk.state === "repairing" && this.sparks.length < SPARK_COUNT) {
        const fx = wk.x + Math.sin(wk.yaw) * 1.0;
        const fz = wk.z + Math.cos(wk.yaw) * 1.0;
        this.sparks.push({
          x: fx,
          y: wk.y + 1.1,
          z: fz,
          vx: (Math.random() - 0.5) * 4,
          vy: 2.5 + Math.random() * 3.5,
          vz: (Math.random() - 0.5) * 4,
          life: 0.28,
        });
      }
    }

    this.fallbackWorkerMesh.count = fbCount;
    this.fallbackWorkerMesh.instanceMatrix.needsUpdate = true;
    for (const m of this.workerExtMeshes.values()) {
      m.visible = m.count > 0;
      if (m.count > 0) m.instanceMatrix.needsUpdate = true;
    }
    this.fallbackWorkerMesh.visible = fbCount > 0;
  }

  private updateHail(
    dt: number,
    storm: StormSnapshot,
    city: CityState | null,
    target: THREE.Vector3,
    windDir: THREE.Vector2,
  ): void {
    if (storm.hail <= 0.02) {
      this.hailMesh.visible = false;
      return;
    }
    this.hailMesh.visible = true;
    this.hailMesh.position.set(target.x, 0, target.z);
    const activeCount = Math.min(HAIL_COUNT, Math.max(40, Math.floor(HAIL_COUNT * storm.hail)));
    const wx = windDir.x * 11 * storm.wind;
    const wz = windDir.y * 11 * storm.wind;

    for (let i = 0; i < HAIL_COUNT; i += 1) {
      const d = this.hailDrops[i]!;
      if (i >= activeCount) {
        this.dummy.position.set(0, -200, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.hailMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      d.x += wx * dt * 0.35;
      d.z += wz * dt * 0.35;
      d.y -= d.vy * dt;
      const gh = city ? terrainHeightAt(city, target.x + d.x, target.z + d.z) : 0;
      if (d.y <= gh + 0.15) {
        if (!d.bounced) {
          d.bounced = true;
          d.y = gh + 0.25;
          d.vy = -7.5;
        } else {
          d.bounced = false;
          d.y = 32 + Math.random() * 20;
          d.x = (Math.random() - 0.5) * 90;
          d.z = (Math.random() - 0.5) * 90;
          d.vy = 30 + Math.random() * 14;
        }
      } else if (d.bounced) {
        d.vy += 38 * dt;
      }
      this.dummy.position.set(d.x, d.y, d.z);
      this.dummy.rotation.set(this.time * 6 + i, this.time * 4 + i, 0);
      this.dummy.scale.setScalar(d.size);
      this.dummy.updateMatrix();
      this.hailMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.hailMesh.instanceMatrix.needsUpdate = true;
  }

  private updateWindStreaks(dt: number, storm: StormSnapshot, target: THREE.Vector3, windDir: THREE.Vector2): void {
    const strength = Math.max(0, (storm.wind - 1.25) / 2.0);
    if (strength <= 0.03) {
      this.windMesh.visible = false;
      return;
    }
    this.windMesh.visible = true;
    this.windMesh.position.set(target.x, 0, target.z);
    const active = Math.min(WIND_STREAK_COUNT, Math.floor(WIND_STREAK_COUNT * Math.min(1, strength * 1.15)));
    const yaw = Math.atan2(windDir.x, windDir.y);

    for (let i = 0; i < WIND_STREAK_COUNT; i += 1) {
      const s = this.windStreaks[i]!;
      if (i >= active) {
        this.dummy.position.set(0, -200, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.windMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const step = s.speed * (0.7 + strength * 0.9) * dt;
      s.x += windDir.x * step;
      s.z += windDir.y * step;
      if (Math.abs(s.x) > 58 || Math.abs(s.z) > 58) {
        s.x = -windDir.x * 52 + (Math.random() - 0.5) * 84;
        s.z = -windDir.y * 52 + (Math.random() - 0.5) * 84;
        s.y = 2.5 + Math.random() * 24;
      }
      const waveY = Math.sin(this.time * 4 + s.phase) * 0.4;
      this.dummy.position.set(s.x, s.y + waveY, s.z);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(1, 1, s.len * (0.65 + strength * 0.6));
      this.dummy.updateMatrix();
      this.windMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.windMesh.instanceMatrix.needsUpdate = true;
  }

  private updateFlood(storm: StormSnapshot, city: CityState | null, dikeKind: number): void {
    if (!city || storm.flood <= 0.02) {
      this.floodMesh.visible = false;
      this.lastFloodLevel = 0;
      return;
    }
    const cells = floodableCells(city, dikeKind);
    if (cells.length === 0) {
      this.floodMesh.visible = false;
      return;
    }
    this.floodMesh.visible = true;
    const count = Math.min(MAX_FLOOD_TILES, cells.length);
    const ripple = Math.sin(this.time * 2.2) * 0.04;
    const levelChanged = Math.abs(storm.flood - this.lastFloodLevel) > 0.015;
    if (cells !== this.cachedFloodRef || levelChanged) {
      this.cachedFloodRef = cells;
      this.lastFloodLevel = storm.flood;
      let shown = 0;
      for (let i = 0; i < count; i += 1) {
        const c = cells[i]!;
        const localDepth = storm.flood * c.depthFactor;
        if (localDepth < 0.12) continue;
        const waterY = Math.max(0.24, c.groundY + 0.08 + localDepth * 0.46);
        this.dummy.position.set(c.x, waterY, c.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.floodMesh.setMatrixAt(shown, this.dummy.matrix);
        shown += 1;
      }
      this.floodMesh.count = shown;
      this.floodMesh.instanceMatrix.needsUpdate = true;
    }
    this.floodMesh.position.y = ripple;
    this.floodMat.opacity = 0.25 + 0.46 * Math.min(1, storm.flood * 1.15);
  }

  private updateLightning(storm: StormSnapshot): void {
    const strikes = storm.strikes;
    if (strikes.length === 0) {
      this.boltMeshes.visible = false;
      for (const b of this.bolts) b.group.visible = false;
      return;
    }
    this.boltMeshes.visible = true;
    let segIdx = 0;

    for (let i = 0; i < BOLT_POOL; i += 1) {
      const slot = this.bolts[i]!;
      const strike = strikes[i];
      if (!strike) {
        slot.group.visible = false;
        continue;
      }
      const alpha = Math.max(0, strike.life / strike.maxLife);
      const flicker = 0.65 + 0.35 * Math.sin(this.time * 68 + strike.seed);
      slot.group.visible = true;
      slot.impactRing.position.set(strike.x, strike.y + 0.15, strike.z);
      slot.impactRing.scale.setScalar(1 + (1 - alpha) * 2.2);
      slot.ringMat.opacity = alpha * 0.85;
      slot.ringMat.color.setHex(strike.groundedByRod ? 0x76f0ff : 0xfff0b0);

      let px = strike.x + Math.sin(strike.seed * 0.13) * 10;
      let py = strike.y + 62;
      let pz = strike.z + Math.cos(strike.seed * 0.17) * 10;

      for (let s = 0; s < BOLT_SEGMENTS; s += 1) {
        const t = (s + 1) / BOLT_SEGMENTS;
        const jitter = (1 - t) * 4.2;
        const nx =
          s === BOLT_SEGMENTS - 1
            ? strike.x
            : strike.x + (px - strike.x) * (1 - 1 / (BOLT_SEGMENTS - s)) + Math.sin(strike.seed + s * 3.7) * jitter;
        const ny = strike.y + 62 * (1 - t);
        const nz =
          s === BOLT_SEGMENTS - 1
            ? strike.z
            : strike.z + (pz - strike.z) * (1 - 1 / (BOLT_SEGMENTS - s)) + Math.cos(strike.seed + s * 5.1) * jitter;

        this.putBoltSegment(segIdx++, px, py, pz, nx, ny, nz, (0.95 - t * 0.25) * flicker * (0.5 + alpha * 0.7));
        if (s === 4 || s === 7) {
          const bx = nx + Math.sin(strike.seed + s * 9.1) * 7.5;
          const by = ny - 7.5;
          const bz = nz + Math.cos(strike.seed + s * 7.3) * 7.5;
          this.putBoltSegment(segIdx++, nx, ny, nz, bx, by, bz, 0.45 * alpha * flicker);
        }
        px = nx;
        py = ny;
        pz = nz;
      }
    }

    this.boltMeshes.count = segIdx;
    this.boltMeshes.instanceMatrix.needsUpdate = true;
    this.boltMat.opacity = Math.min(1, 0.65 + storm.flash * 0.35);
  }

  private putBoltSegment(idx: number, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, width: number): void {
    this.tmpVec.set(x2 - x1, y2 - y1, z2 - z1);
    const len = this.tmpVec.length();
    if (len < 0.01) return;
    this.tmpVecB.copy(this.tmpVec).divideScalar(len);
    this.tmpQuat.setFromUnitVectors(this.tmpUp, this.tmpVecB);
    this.dummy.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
    this.dummy.quaternion.copy(this.tmpQuat);
    this.dummy.scale.set(width, len, width);
    this.dummy.updateMatrix();
    this.boltMeshes.setMatrixAt(idx, this.dummy.matrix);
  }

  private updateSparks(dt: number): void {
    if (this.sparks.length === 0) {
      this.sparkMesh.visible = false;
      return;
    }
    this.sparkMesh.visible = true;
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy -= 22 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
    }
    for (let i = 0; i < this.sparks.length; i += 1) {
      const s = this.sparks[i]!;
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(this.time * 9 + i, this.time * 7, 0);
      this.dummy.scale.setScalar(Math.max(0.1, s.life * 1.6));
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.sparkMesh.count = this.sparks.length;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.hailMesh.geometry.dispose();
    (this.hailMesh.material as THREE.Material).dispose();
    this.windMesh.geometry.dispose();
    (this.windMesh.material as THREE.Material).dispose();
    this.floodMesh.geometry.dispose();
    this.floodMat.dispose();
    this.boltSegGeo.dispose();
    this.boltMat.dispose();
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.funnelMesh.geometry.dispose();
    (this.funnelMesh.material as THREE.Material).dispose();
    this.dustRing.geometry.dispose();
    (this.dustRing.material as THREE.Material).dispose();
    this.debrisMesh.geometry.dispose();
    (this.debrisMesh.material as THREE.Material).dispose();
    this.scorchMesh.geometry.dispose();
    (this.scorchMesh.material as THREE.Material).dispose();
    this.rubbleMesh.geometry.dispose();
    (this.rubbleMesh.material as THREE.Material).dispose();
    this.coneMesh.geometry.dispose();
    (this.coneMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.fallbackWorkerMesh.geometry.dispose();
    (this.fallbackWorkerMesh.material as THREE.Material).dispose();
    for (const m of this.workerExtMeshes.values()) m.dispose();
    for (const b of this.bolts) {
      b.impactRing.geometry.dispose();
      b.ringMat.dispose();
    }
  }
}
