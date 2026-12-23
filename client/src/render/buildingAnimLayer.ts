import * as THREE from "three";
import {
  cellCoords,
  cellToWorld,
  cityGroundY,
  logisticsOf,
  ServiceKind,
  Zone,
  type CityState,
} from "../../../shared/src/index.ts";
import { box, compose, type Part } from "./models.ts";

interface Spot {
  cell: number;
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface SmokeStack {
  x: number;
  y: number;
  z: number;
  phase: number;
  scale: number;
}

const MAX_WINDMILLS = 48;
const MAX_MINES = 32;
const MAX_DEPOTS = 32;
const MAX_AIRPORTS = 8;
const MAX_SMOKE_PUFFS = 128;

function buildWindmillRotorGeo(): THREE.BufferGeometry {
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 0, z: 0, sx: 0.22, sy: 0.28, sz: 0.22, color: 0x5c463c, rx: Math.PI / 2 },
  ];
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Wooden spar
    parts.push(box(ca * 0.9, sa * 0.9, 0.04, 1.8, 0.1, 0.07, 0x7a512d, { rz: a }));
    // Cream wooden/canvas sail blade offset slightly to one side of the spar
    parts.push(box(ca * 1.15 - sa * 0.18, sa * 1.15 + ca * 0.18, 0.07, 1.25, 0.36, 0.04, 0xf2e8cf, { rz: a }));
    parts.push(box(ca * 1.15 - sa * 0.18, sa * 1.15 + ca * 0.18, 0.09, 1.22, 0.06, 0.04, 0xb54b38, { rz: a }));
  }
  return compose(parts);
}

function buildMineWheelGeo(): THREE.BufferGeometry {
  const steel = 0x3b434b;
  const rim = 0xc97b3b;
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 0, z: 0, sx: 0.22, sy: 0.32, sz: 0.22, color: steel, rx: Math.PI / 2 },
  ];
  const r = 1.05;
  const segs = 12;
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    parts.push(box(Math.cos(a) * r, Math.sin(a) * r, 0, 0.14, 0.6, 0.16, rim, { rz: a }));
  }
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI;
    parts.push(box(0, 0, 0, r * 2, 0.1, 0.1, steel, { rz: a }));
  }
  return compose(parts);
}

function buildOreCartGeo(): THREE.BufferGeometry {
  const parts: Part[] = [
    // Iron mine cart tub
    box(0, 0.48, 0, 0.88, 0.52, 1.18, 0x454c54),
    box(0, 0.74, 0, 0.96, 0.08, 1.26, 0x626c75),
    // Heaped iron & copper-tinted ore
    { shape: "sphere", x: 0, y: 0.82, z: -0.15, sx: 0.34, sy: 0.26, sz: 0.38, color: 0x3a3735 },
    { shape: "sphere", x: 0.14, y: 0.84, z: 0.2, sx: 0.28, sy: 0.24, sz: 0.32, color: 0x8b6246 },
    { shape: "sphere", x: -0.16, y: 0.8, z: 0.18, sx: 0.25, sy: 0.22, sz: 0.28, color: 0x52565c },
    // 4 steel wheels
    { shape: "cyl", x: -0.42, y: 0.18, z: -0.36, sx: 0.18, sy: 0.12, sz: 0.18, color: 0x24282c, rz: Math.PI / 2 },
    { shape: "cyl", x: 0.42, y: 0.18, z: -0.36, sx: 0.18, sy: 0.12, sz: 0.18, color: 0x24282c, rz: Math.PI / 2 },
    { shape: "cyl", x: -0.42, y: 0.18, z: 0.36, sx: 0.18, sy: 0.12, sz: 0.18, color: 0x24282c, rz: Math.PI / 2 },
    { shape: "cyl", x: 0.42, y: 0.18, z: 0.36, sx: 0.18, sy: 0.12, sz: 0.18, color: 0x24282c, rz: Math.PI / 2 },
  ];
  return compose(parts);
}

function buildBarrierArmGeo(): THREE.BufferGeometry {
  // Pivot at (0, 0, 0); extends along -X across the Spedition driveway
  const parts: Part[] = [
    box(-0.35, 0, 0, 0.65, 0.14, 0.12, 0xc84032),
    box(-1.0, 0, 0, 0.65, 0.14, 0.12, 0xf2e8cf),
    box(-1.65, 0, 0, 0.65, 0.14, 0.12, 0xc84032),
    box(-2.3, 0, 0, 0.65, 0.14, 0.12, 0xf2e8cf),
    box(-2.85, 0, 0, 0.45, 0.14, 0.12, 0xc84032),
  ];
  return compose(parts);
}

function buildRadarDishGeo(): THREE.BufferGeometry {
  return compose([
    { shape: "cyl", x: 0, y: 0.25, z: 0, sx: 0.16, sy: 0.5, sz: 0.16, color: 0xc9c2b2 },
    box(0, 0.68, 0, 1.55, 0.62, 0.16, 0xf2e8cf, { rx: -0.25 }),
    box(0, 0.68, 0.1, 1.38, 0.44, 0.08, 0x265441, { rx: -0.25 }),
    box(0, 0.72, 0.42, 0.12, 0.12, 0.56, 0xe2b15a),
  ]);
}

function makeInstanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.count = 0;
  m.frustumCulled = false;
  return m;
}

/**
 * 0.147: Studio-grade, ultra-performant instanced building animations:
 * Farm windmills, Mine winding wheels & moving ore carts, Spedition barrier gates & warning beacons,
 * Airport rotating radar dishes, and soft rising chimney smoke puffs.
 */
export class BuildingAnimLayer {
  private readonly windmills: THREE.InstancedMesh;
  private readonly mineWheels: THREE.InstancedMesh;
  private readonly oreCarts: THREE.InstancedMesh;
  private readonly barriers: THREE.InstancedMesh;
  private readonly beacons: THREE.InstancedMesh;
  private readonly radars: THREE.InstancedMesh;
  private readonly smoke: THREE.InstancedMesh;

  private farmSpots: Spot[] = [];
  private mineSpots: Spot[] = [];
  private depotSpots: Spot[] = [];
  private airportSpots: Spot[] = [];
  private smokeStacks: SmokeStack[] = [];
  private city: CityState | null = null;

  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.15 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb338 });
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xeae4d8,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });

    this.windmills = makeInstanced(buildWindmillRotorGeo(), mat, MAX_WINDMILLS);
    this.mineWheels = makeInstanced(buildMineWheelGeo(), mat, MAX_MINES);
    this.oreCarts = makeInstanced(buildOreCartGeo(), mat, MAX_MINES);
    this.barriers = makeInstanced(buildBarrierArmGeo(), mat, MAX_DEPOTS);
    this.beacons = makeInstanced(new THREE.SphereGeometry(0.26, 8, 6), beaconMat, MAX_DEPOTS);
    this.radars = makeInstanced(buildRadarDishGeo(), mat, MAX_AIRPORTS);
    this.smoke = makeInstanced(new THREE.IcosahedronGeometry(0.55, 1), smokeMat, MAX_SMOKE_PUFFS);

    scene.add(
      this.windmills,
      this.mineWheels,
      this.oreCarts,
      this.barriers,
      this.beacons,
      this.radars,
      this.smoke,
    );
  }

  sync(city: CityState): void {
    this.city = city;
    this.farmSpots = [];
    this.mineSpots = [];
    this.depotSpots = [];
    this.airportSpots = [];
    this.smokeStacks = [];

    const total = city.width * city.height;
    for (let i = 0; i < total; i += 1) {
      const zone = city.zones[i]!;
      const level = city.levels[i]!;
      const service = city.services[i]!;
      if (level <= 0 && service === ServiceKind.None) continue;

      const { x, y } = cellCoords(city, i);
      const w = cellToWorld(city, x, y);
      const gy = cityGroundY(city, w.x, w.z);
      const phase = ((i * 2654435761) >>> 0) % 1000 / 1000 * Math.PI * 2;

      if (level > 0 && zone === Zone.Farm && this.farmSpots.length < MAX_WINDMILLS) {
        this.farmSpots.push({ cell: i, x: w.x, y: gy, z: w.z, phase });
      } else if (level > 0 && zone === Zone.Mine && this.mineSpots.length < MAX_MINES) {
        this.mineSpots.push({ cell: i, x: w.x, y: gy, z: w.z, phase });
        if (this.smokeStacks.length < 32) {
          this.smokeStacks.push({ x: w.x - 3.1, y: gy + 7.1, z: w.z - 0.9, phase, scale: 1.0 });
        }
      } else if (level > 0 && zone === Zone.Industrial && this.smokeStacks.length < 32) {
        this.smokeStacks.push({ x: w.x + 1.8, y: gy + 6.2 + Math.min(level, 3) * 1.1, z: w.z - 1.6, phase, scale: 0.9 });
      }

      if (service === ServiceKind.Logistics && this.depotSpots.length < MAX_DEPOTS) {
        this.depotSpots.push({ cell: i, x: w.x, y: gy, z: w.z, phase });
      } else if (service === ServiceKind.Airport && this.airportSpots.length < MAX_AIRPORTS) {
        this.airportSpots.push({ cell: i, x: w.x, y: gy, z: w.z, phase });
      } else if (service === ServiceKind.Power && this.smokeStacks.length < 32) {
        this.smokeStacks.push({ x: w.x - 2.1, y: gy + 8.6, z: w.z - 1.6, phase, scale: 1.25 });
      }
    }
  }

  paint(timeSec: number): void {
    // 1. Farm windmills
    let n = 0;
    for (const s of this.farmSpots) {
      this.dummy.position.set(s.x + 3.35, s.y + 4.18, s.z - 1.77);
      this.dummy.rotation.set(0, 0, timeSec * 1.45 + s.phase);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.windmills.setMatrixAt(n++, this.dummy.matrix);
    }
    this.windmills.count = n;
    this.windmills.visible = n > 0;
    if (n > 0) this.windmills.instanceMatrix.needsUpdate = true;

    // 2. Mine winding wheels + moving ore carts
    n = 0;
    for (const s of this.mineSpots) {
      // Winding wheel smoothly reverses direction like a real shaft hoist
      const wheelAngle = Math.sin(timeSec * 0.55 + s.phase) * 5.2;
      this.dummy.position.set(s.x + 2.6, s.y + 5.72, s.z - 2.4);
      this.dummy.rotation.set(0, 0, wheelAngle);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.mineWheels.setMatrixAt(n, this.dummy.matrix);

      // Ore cart rolls smoothly out of the timber portal (z = -0.3) to the yard (z = +3.0) and back
      const cartT = 0.5 - 0.5 * Math.cos(timeSec * 0.72 + s.phase);
      const cartZ = s.z - 0.3 + cartT * 3.25;
      const rumble = Math.sin(timeSec * 18 + s.phase) * 0.015;
      this.dummy.position.set(s.x + 1.9, s.y + 0.3 + rumble, cartZ);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.oreCarts.setMatrixAt(n, this.dummy.matrix);
      n += 1;
    }
    this.mineWheels.count = n;
    this.mineWheels.visible = n > 0;
    this.oreCarts.count = n;
    this.oreCarts.visible = n > 0;
    if (n > 0) {
      this.mineWheels.instanceMatrix.needsUpdate = true;
      this.oreCarts.instanceMatrix.needsUpdate = true;
    }

    // 3. Spedition barrier gates + pulsing amber roof beacons
    const log = this.city ? logisticsOf(this.city) : undefined;
    n = 0;
    let bCount = 0;
    for (const s of this.depotSpots) {
      const depot = log?.depots.find((d) => d.cell === s.cell);
      const active = (depot?.drivers ?? 0) > 0;
      // Lift barrier smoothly in a lively dispatch cycle when depot is active
      const lift = active ? Math.max(0, Math.sin(timeSec * 0.85 + s.phase)) * 1.15 : 0;
      this.dummy.position.set(s.x + 2.15, s.y + 1.08, s.z + 3.7);
      this.dummy.rotation.set(0, 0, -lift);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.barriers.setMatrixAt(n++, this.dummy.matrix);

      if (active) {
        const pulse = 0.72 + 0.38 * Math.sin(timeSec * 6.5 + s.phase);
        this.dummy.position.set(s.x + 3.05, s.y + 3.48, s.z - 0.1);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(pulse);
        this.dummy.updateMatrix();
        this.beacons.setMatrixAt(bCount, this.dummy.matrix);
        this.beacons.setColorAt(bCount, this.color.setHex(pulse > 0.92 ? 0xffe07d : 0xf08c28));
        bCount += 1;
      }
    }
    this.barriers.count = n;
    this.barriers.visible = n > 0;
    if (n > 0) this.barriers.instanceMatrix.needsUpdate = true;
    this.beacons.count = bCount;
    this.beacons.visible = bCount > 0;
    if (bCount > 0) {
      this.beacons.instanceMatrix.needsUpdate = true;
      if (this.beacons.instanceColor) this.beacons.instanceColor.needsUpdate = true;
    }

    // 4. Airport rotating radar dishes
    n = 0;
    for (const s of this.airportSpots) {
      this.dummy.position.set(s.x - 2.6, s.y + 9.2, s.z - 2.4);
      this.dummy.rotation.set(0, timeSec * 1.15 + s.phase, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.radars.setMatrixAt(n++, this.dummy.matrix);
    }
    this.radars.count = n;
    this.radars.visible = n > 0;
    if (n > 0) this.radars.instanceMatrix.needsUpdate = true;

    // 5. Soft rising chimney smoke puffs (4 puffs per stack)
    let p = 0;
    const puffsPerStack = 4;
    for (const st of this.smokeStacks) {
      for (let k = 0; k < puffsPerStack && p < MAX_SMOKE_PUFFS; k += 1) {
        const life = ((timeSec * 0.28 + st.phase * 0.16 + k / puffsPerStack) % 1 + 1) % 1;
        const rise = life * 5.2 * st.scale;
        const driftX = Math.sin(timeSec * 0.6 + st.phase + k) * 0.35 + life * 1.6;
        const driftZ = Math.cos(timeSec * 0.5 + st.phase + k) * 0.25 - life * 0.5;
        // Grow from 0.25 -> 1.15 then shrink cleanly away at the top
        const envelope = Math.sin(life * Math.PI);
        const rad = (0.35 + life * 0.85) * envelope * st.scale;
        this.dummy.position.set(st.x + driftX, st.y + rise, st.z + driftZ);
        this.dummy.rotation.set(life * 1.4, life * 1.1 + st.phase, 0);
        this.dummy.scale.set(rad, rad * 0.82, rad);
        this.dummy.updateMatrix();
        this.smoke.setMatrixAt(p++, this.dummy.matrix);
      }
    }
    this.smoke.count = p;
    this.smoke.visible = p > 0;
    if (p > 0) this.smoke.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.windmills, this.mineWheels, this.oreCarts, this.barriers, this.beacons, this.radars, this.smoke]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
