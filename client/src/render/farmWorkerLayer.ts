import * as THREE from "three";
import { climateAt, type CityState } from "../../../shared/src/index.ts";
import { ballPart as ball, box, compose, cylPart as cyl } from "./models.ts";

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
}

const MAX_FARMERS = 96;
const SHIRT_COLORS = [0xe8d9b8, 0xd46a44, 0x5c8f52, 0xe0b44a, 0xc95a4b, 0xf2ede0];

function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** 0.168: Farmer figure — blue denim overalls (Latzhose), straw hat (Strohhut) & harvest basket/hoe. */
function buildFarmerGeometry(): THREE.BufferGeometry {
  return compose([
    // Boots
    box(-0.085, 0.08, 0.02, 0.11, 0.16, 0.16, 0x5a3c24),
    box(0.085, 0.08, 0.02, 0.11, 0.16, 0.16, 0x5a3c24),
    // Blue denim overalls legs
    cyl(-0.085, 0.3, 0, 0.06, 0.38, 0x2f5a8c),
    cyl(0.085, 0.3, 0, 0.06, 0.38, 0x2f5a8c),
    // Shirt torso (tinted via instanceColor)
    box(0, 0.68, 0, 0.3, 0.38, 0.18, 0xffffff),
    // Denim overalls bib & straps
    box(0, 0.62, 0.095, 0.22, 0.26, 0.03, 0x2f5a8c),
    box(-0.08, 0.78, 0.09, 0.045, 0.16, 0.03, 0x2f5a8c),
    box(0.08, 0.78, 0.09, 0.045, 0.16, 0.03, 0x2f5a8c),
    // Arms reaching forward
    cyl(-0.19, 0.66, 0.07, 0.045, 0.32, 0xffffff, { rx: -0.55 }),
    cyl(0.19, 0.66, 0.07, 0.045, 0.32, 0xffffff, { rx: -0.55 }),
    // Wooden hoe / rake handle on right side
    cyl(0.24, 0.56, 0.24, 0.022, 0.92, 0x8a6139, { rx: 0.35 }),
    box(0.24, 0.16, 0.42, 0.18, 0.06, 0.08, 0x626c74),
    // Small woven harvest basket on left arm
    cyl(-0.22, 0.48, 0.2, 0.12, 0.16, 0xc89a56),
    ball(-0.22, 0.56, 0.2, 0.1, 0xe0b848, 0.7),
    // Head
    ball(0, 1.0, 0, 0.125, 0xecd0a8),
    // Wide-brimmed golden straw hat (Strohhut)
    cyl(0, 1.1, 0, 0.28, 0.045, 0xe8c768),
    cyl(0, 1.17, 0, 0.145, 0.12, 0xdfba58),
    cyl(0, 1.13, 0, 0.152, 0.03, 0xb84634),
  ]);
}

/**
 * 0.168: Visible farm workers out in the fields — walking along wheat furrows,
 * bending to tend/harvest crops, and carrying harvest baskets toward the barn during daytime.
 */
export class FarmWorkerLayer {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  private spots: FarmSpot[] = [];
  private farmers: ActiveFarmer[] = [];
  private stamp = "";
  private time = 0;

  constructor() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 });
    this.mesh = new THREE.InstancedMesh(buildFarmerGeometry(), mat, MAX_FARMERS);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FARMERS * 3), 3);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  setSpots(spots: FarmSpot[]): void {
    this.spots = spots;
    this.stamp = "";
  }

  sync(city: CityState): void {
    const climate = climateAt(city.tick);
    const active = climate.hour >= 5.8 && climate.hour < 20.6;
    const key = `${this.spots.length}:${active ? 1 : 0}`;
    if (key === this.stamp) return;
    this.stamp = key;

    this.farmers = [];
    if (!active) {
      this.mesh.count = 0;
      return;
    }

    for (const spot of this.spots) {
      if (this.farmers.length >= MAX_FARMERS - 2) break;
      const seed = mix(spot.cell * 53 + 17);
      const count = 2 + (seed % 2); // 2 or 3 visible workers per farm
      for (let i = 0; i < count && this.farmers.length < MAX_FARMERS; i += 1) {
        const s2 = mix(seed + i * 97);
        this.farmers.push({
          spot,
          lane: i,
          phase: ((s2 % 1000) / 1000) * Math.PI * 2,
          speed: 0.34 + ((s2 >>> 8) % 20) * 0.012,
          shirt: SHIRT_COLORS[s2 % SHIRT_COLORS.length]!,
        });
      }
    }
  }

  update(dt: number): void {
    this.time += dt;
    if (this.farmers.length === 0) {
      if (this.mesh.count !== 0) {
        this.mesh.count = 0;
        this.mesh.instanceMatrix.needsUpdate = true;
      }
      return;
    }

    const t = this.time;
    for (let i = 0; i < this.farmers.length; i += 1) {
      const f = this.farmers[i]!;
      const s = f.spot;
      const cos = Math.cos(s.yaw);
      const sin = Math.sin(s.yaw);

      // Walk along crop furrows (or meadow paddock), periodically pausing & bending to tend/harvest.
      const cycle = (t * f.speed + f.phase) % (Math.PI * 2);
      const workPause = Math.sin(cycle * 2) > 0.65;
      const walkPos = Math.sin(cycle);

      let lx: number;
      let lz: number;
      let faceLocalYaw: number;

      if (f.lane === 0) {
        // Left wheat field furrow (x in [-3.7, -0.7], z ~ 1.25 or 2.8)
        lx = -2.2 + walkPos * 1.45;
        lz = s.herd ? 2.45 : 1.62;
        faceLocalYaw = Math.cos(cycle) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (f.lane === 1) {
        // Right wheat field furrow (x in [0.9, 3.6], z ~ 2.45)
        lx = 2.25 + walkPos * 1.25;
        lz = s.herd ? 1.85 : 2.42;
        faceLocalYaw = Math.cos(cycle) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        // Carrying harvest basket between center field & barn door along Z
        lx = 0.25;
        lz = 0.55 + (walkPos * 0.5 + 0.5) * 2.45;
        faceLocalYaw = Math.cos(cycle) >= 0 ? 0 : Math.PI;
      }

      const wx = s.x + lx * cos + lz * sin;
      const wz = s.z - lx * sin + lz * cos;
      const bend = workPause ? 0.34 + Math.sin(t * 5.2 + f.phase) * 0.14 : 0.05;
      const stepBob = workPause ? 0 : Math.abs(Math.sin(t * 6.5 + f.phase)) * 0.06;

      this.dummy.position.set(wx, s.y + 0.22 + stepBob, wz);
      this.dummy.rotation.set(bend, s.yaw + faceLocalYaw, 0);
      this.dummy.scale.set(1.02, 1.02, 1.02);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.color.setHex(f.shirt));
    }

    this.mesh.count = this.farmers.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
