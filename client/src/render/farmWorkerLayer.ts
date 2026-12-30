import { viewClimate } from "../game/devPrefs.ts";
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import { type CityState } from "../../../shared/src/index.ts";
import { compose, cylPart as cyl } from "./models.ts";
import { plainFigureGeometry } from "./staffFigure.ts";
import {
  externalPeopleReady,
  externalRoleGeometry,
  personFrameKey,
  type RoleLookKey,
} from "./externalModels.ts";

export interface FarmSpot {
  cell: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  herd: boolean;
}

interface ActiveFarmer {
  spot: FarmSpot;
  lane: number;
  phase: number;
  speed: number;
  shirt: number;
  variant: number;
}

const MAX_FARMERS = 96;
const SHIRT_COLORS = [0xe8d9b8, 0xd46a44, 0x5c8f52, 0xe0b44a, 0xc95a4b, 0xf2ede0];
const FARMER_ROLE_KEYS: readonly RoleLookKey[] = ["farmer0", "farmer1", "farmer2"];
const FARMER_POSES = ["idle0", "walk0", "walk1", "walk2", "walk3", "walk4", "walk5", "work0", "work1", "work2", "work3"] as const;

function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

function buildFallbackFarmerGeometry(): THREE.BufferGeometry {
  return plainFigureGeometry(0xd8c8a0, 0x2f5a8c, { top: "overalls" });
}

function buildStrawHatGeometry(): THREE.BufferGeometry {
  return compose([
    cyl(0, 0.02, 0, 0.28, 0.04, 0xe8c768),
    cyl(0, 0.085, 0, 0.145, 0.11, 0xdfba58),
    cyl(0, 0.045, 0, 0.152, 0.028, 0xb84634),
  ]);
}

/**
 * 0.168 + 0.199: Visible farm workers out in the fields using the Quaternius resident/visitor
 * character models with denim farm outfits & straw hats.
 */
export class FarmWorkerLayer {
  readonly group = new THREE.Group();
  private readonly fallbackMesh: THREE.InstancedMesh;
  private readonly hatMesh: THREE.InstancedMesh;
  private readonly extMeshes = new Map<string, THREE.InstancedMesh>();
  private extReady = false;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  private spots: FarmSpot[] = [];
  private farmers: ActiveFarmer[] = [];
  private stamp = "";
  private time = 0;

  constructor() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0.04 });
    this.fallbackMesh = new THREE.InstancedMesh(buildFallbackFarmerGeometry(), mat, MAX_FARMERS);
    this.fallbackMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FARMERS * 3), 3);
    this.fallbackMesh.count = 0;
    this.fallbackMesh.frustumCulled = false;

    this.hatMesh = new THREE.InstancedMesh(buildStrawHatGeometry(), mat, MAX_FARMERS);
    this.hatMesh.count = 0;
    this.hatMesh.frustumCulled = false;

    this.group.add(this.fallbackMesh, this.hatMesh);
    this.refreshExternalModels();
  }

  /** For drawing them simpler when they are far away. */
  guests(into: THREE.InstancedMesh[]): void {
    into.push(...this.extMeshes.values());
  }

  refreshExternalModels(): void {
    if (this.extReady || !externalPeopleReady()) return;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.65, metalness: 0.04 });
    let built = 0;
    for (const roleKey of FARMER_ROLE_KEYS) {
      for (const pose of FARMER_POSES) {
        const geo = externalRoleGeometry(roleKey, pose);
        if (!geo) continue;
        const m = new THREE.InstancedMesh(geo, mat, MAX_FARMERS);
        m.count = 0;
        m.frustumCulled = false;
        this.extMeshes.set(`${roleKey}:${pose}`, m);
        this.group.add(m);
        built += 1;
      }
    }
    if (built > 0) {
      this.extReady = true;
      this.fallbackMesh.count = 0;
      this.fallbackMesh.visible = false;
    }
  }

  setSpots(spots: FarmSpot[]): void {
    this.spots = spots;
    this.stamp = "";
  }

  sync(city: CityState): void {
    const climate = viewClimate(city.tick);
    const active = climate.hour >= 5.8 && climate.hour < 20.6;
    const key = `${this.spots.length}:${active ? 1 : 0}`;
    if (key === this.stamp) return;
    this.stamp = key;

    this.farmers = [];
    if (!active) {
      this.fallbackMesh.count = 0;
      this.hatMesh.count = 0;
      for (const m of this.extMeshes.values()) m.count = 0;
      return;
    }

    for (const spot of this.spots) {
      if (this.farmers.length >= MAX_FARMERS - 2) break;
      const seed = mix(spot.cell * 53 + 17);
      const count = 2 + (seed % 2);
      for (let i = 0; i < count && this.farmers.length < MAX_FARMERS; i += 1) {
        const s2 = mix(seed + i * 97);
        this.farmers.push({
          spot,
          lane: i,
          phase: ((s2 % 1000) / 1000) * Math.PI * 2,
          speed: 0.34 + ((s2 >>> 8) % 20) * 0.012,
          shirt: SHIRT_COLORS[s2 % SHIRT_COLORS.length]!,
          variant: s2 % FARMER_ROLE_KEYS.length,
        });
      }
    }
  }

  update(dt: number): void {
    this.time += dt;
    if (this.farmers.length === 0) {
      if (this.fallbackMesh.count !== 0 || this.hatMesh.count !== 0) {
        this.fallbackMesh.count = 0;
        uploadUsed(this.fallbackMesh.instanceMatrix, this.fallbackMesh.count);
        this.hatMesh.count = 0;
        uploadUsed(this.hatMesh.instanceMatrix, this.hatMesh.count);
        for (const m of this.extMeshes.values()) {
          m.count = 0;
          uploadUsed(m.instanceMatrix, m.count);
        }
      }
      return;
    }

    const t = this.time;
    const slots = new Map<string, number>();
    for (const k of this.extMeshes.keys()) slots.set(k, 0);

    for (let i = 0; i < this.farmers.length; i += 1) {
      const f = this.farmers[i]!;
      const s = f.spot;
      const cos = Math.cos(s.yaw);
      const sin = Math.sin(s.yaw);

      const cycle = (t * f.speed + f.phase) % (Math.PI * 2);
      const workPause = Math.sin(cycle * 2) > 0.65;
      const walkPos = Math.sin(cycle);

      let lx: number;
      let lz: number;
      let faceLocalYaw: number;

      if (f.lane === 0) {
        lx = -2.2 + walkPos * 1.45;
        lz = s.herd ? 2.45 : 1.62;
        faceLocalYaw = Math.cos(cycle) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (f.lane === 1) {
        lx = 2.25 + walkPos * 1.25;
        lz = s.herd ? 1.85 : 2.42;
        faceLocalYaw = Math.cos(cycle) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        lx = 0.25;
        lz = 0.55 + (walkPos * 0.5 + 0.5) * 2.45;
        faceLocalYaw = Math.cos(cycle) >= 0 ? 0 : Math.PI;
      }

      const wx = s.x + lx * cos + lz * sin;
      const wz = s.z - lx * sin + lz * cos;
      const yaw = s.yaw + faceLocalYaw;
      const bend = workPause ? 0.30 + Math.sin(t * 5.0 + f.phase) * 0.12 : 0.04;
      const wy = s.y + 0.02;

      this.dummy.position.set(wx, wy, wz);
      this.dummy.rotation.order = "YXZ";
      this.dummy.rotation.set(bend, yaw, 0);
      this.dummy.scale.setScalar(0.98);
      this.dummy.updateMatrix();

      if (this.extReady) {
        const roleKey = FARMER_ROLE_KEYS[f.variant]!;
        // Arbeitspause = hacken, sonst voller Gehzyklus.
        const pose = workPause ? `work${Math.floor(t * 4 + f.phase) % 4}` : `walk${Math.floor(t * 7 + f.phase) % 6}`;
        const key = `${roleKey}:${pose}`;
        const mesh = this.extMeshes.get(key) ?? this.extMeshes.get(`${roleKey}:idle0`);
        if (mesh) {
          const slot = slots.get(key) ?? 0;
          if (slot < MAX_FARMERS) {
            mesh.setMatrixAt(slot, this.dummy.matrix);
            slots.set(key, slot + 1);
          }
        }
      } else {
        this.fallbackMesh.setMatrixAt(i, this.dummy.matrix);
        this.fallbackMesh.setColorAt(i, this.color.setHex(f.shirt));
      }

      // Straw hat seated cleanly on top of the 1.62 m head
      const hFwd = Math.sin(bend) * 1.48;
      const hY = Math.cos(bend) * 1.50;
      this.dummy.position.set(wx + Math.sin(yaw) * hFwd, wy + hY, wz + Math.cos(yaw) * hFwd);
      this.dummy.rotation.order = "YXZ";
      this.dummy.rotation.set(bend * 0.85, yaw, 0);
      this.dummy.scale.setScalar(1.0);
      this.dummy.updateMatrix();
      this.hatMesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (this.extReady) {
      for (const [k, m] of this.extMeshes) {
        m.count = slots.get(k) ?? 0;
        uploadUsed(m.instanceMatrix, m.count);
      }
    } else {
      this.fallbackMesh.count = this.farmers.length;
      uploadUsed(this.fallbackMesh.instanceMatrix, this.fallbackMesh.count);
      if (this.fallbackMesh.instanceColor) uploadUsed(this.fallbackMesh.instanceColor, this.fallbackMesh.count);
    }
    this.hatMesh.count = this.farmers.length;
    uploadUsed(this.hatMesh.instanceMatrix, this.hatMesh.count);
  }

  dispose(): void {
    this.fallbackMesh.geometry.dispose();
    this.hatMesh.geometry.dispose();
    (this.fallbackMesh.material as THREE.Material).dispose();
    for (const m of this.extMeshes.values()) m.dispose();
  }
}

void personFrameKey;
