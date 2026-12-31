/**
 * 3D Storm visual layer: jagged lightning bolts + impact sparks, instanced hail,
 * sweeping wind streaks, and rising coastal/river floodwater (held back by Dikes).
 * Zero per-frame geometry churn; flood cells cached by city revision.
 */
import * as THREE from "three";
import {
  CELL_SIZE,
  floodableCells,
  type CityState,
  type FloodCell,
  type LightningStrike,
  type StormSnapshot,
} from "../../../shared/src/index.ts";
import { terrainHeightAt } from "../../../shared/src/index.ts";

const HAIL_COUNT = 260;
const WIND_STREAK_COUNT = 85;
const MAX_FLOOD_TILES = 2400;
const BOLT_POOL = 4;
const BOLT_SEGMENTS = 12;
const SPARK_COUNT = 28;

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
  mainLine: THREE.Mesh;
  branchLine: THREE.Mesh;
  impactRing: THREE.Mesh;
  mainMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  strikeId: number;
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

function makeBoltSegmentGeometry(): THREE.BufferGeometry {
  // Unit-length box oriented along Y for fast matrix transforms between zig-zag points
  const g = new THREE.BoxGeometry(0.42, 1, 0.42);
  return g;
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

  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpQuat = new THREE.Quaternion();

  private time = 0;

  constructor() {
    this.group.name = "storm-layer";

    // 1. Instanced Hail (icy low-poly icosahedra)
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

    // 2. Instanced Wind Gust Streaks (readable in motion & screenshots)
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

    // 4. Jagged 3D Lightning Bolts (Instanced segments across BOLT_POOL bolts)
    this.boltSegGeo = makeBoltSegmentGeometry();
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
      this.bolts.push({
        group: slotGroup,
        mainLine: impactRing,
        branchLine: impactRing,
        impactRing,
        mainMat: this.boltMat,
        ringMat,
        strikeId: -1,
      });
    }

    // 5. Impact Sparks (low-poly octahedra)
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
  }

  /** Spawn sparks when a new lightning strike occurs. */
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
  ): void {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    this.time += safeDt;

    this.updateHail(safeDt, storm, city, target, windDir);
    this.updateWindStreaks(safeDt, storm, target, windDir);
    this.updateFlood(storm, city, dikeKind);
    this.updateLightning(storm);
    this.updateSparks(safeDt);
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
          d.vy = -7.5; // crisp little ice bounce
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
    // Only rewrite matrices when cells changed or flood level moved noticeably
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
      const ringScale = 1 + (1 - alpha) * 2.2;
      slot.impactRing.scale.setScalar(ringScale);
      slot.ringMat.opacity = alpha * 0.85;
      slot.ringMat.color.setHex(strike.groundedByRod ? 0x76f0ff : 0xfff0b0);

      // Build jagged bolt from sky (y = strike.y + 62) down to strike point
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

        // Add one crisp side branch midway down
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
    for (const b of this.bolts) {
      b.impactRing.geometry.dispose();
      b.ringMat.dispose();
    }
  }
}
