import * as THREE from "three";
import { climateAt, houseReport, residentRoutine, type CityState, type ResidentActivityKind } from "../../../shared/src/index.ts";
import { ballPart as ball, box, compose, cylPart as cyl } from "./models.ts";

export type BackyardSpotKind =
  | "grill"
  | "table"
  | "bed"
  | "pool_swim"
  | "pool_lounge"
  | "pavilion"
  | "greenhouse"
  | "builder";

export interface BackyardSpot {
  cell: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  kind: BackyardSpotKind;
  workerName?: string;
}

export interface BackyardPerson {
  home: number;
  name: string;
  child: boolean;
  activity: ResidentActivityKind;
  activityLabel: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  color: number;
  kind: BackyardSpotKind;
  phase: number;
}

interface GrillEmitter {
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface RippleEmitter {
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface BuilderWorker {
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
}

const CLOTHES = [0xd45a3c, 0x2f7d9a, 0x3d8a4a, 0xa85a8a, 0xe2a03a, 0x3d4a8a, 0xf2efe8, 0xc86442];
const SWIMWEAR = [0xe85a4a, 0x2a95b8, 0xe8b532, 0x45a86a, 0xd45a8a, 0x3a64b8];
const MAX_PEOPLE = 200;
const MAX_EMBERS = 64;
const MAX_PUFFS = 192;
const MAX_RIPPLES = 96;
const MAX_BUILDERS = 64;

function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

function buildBackyardPersonGeometry(): THREE.BufferGeometry {
  return compose([
    cyl(-0.08, 0.24, 0, 0.055, 0.44, 0x3a4252),
    cyl(0.08, 0.24, 0, 0.055, 0.44, 0x3a4252),
    box(0, 0.68, 0, 0.28, 0.36, 0.16, 0xffffff),
    cyl(-0.18, 0.66, 0.04, 0.045, 0.3, 0xffffff, { rx: -0.35 }),
    cyl(0.18, 0.66, 0.04, 0.045, 0.3, 0xffffff, { rx: -0.35 }),
    ball(0, 1.0, 0, 0.125, 0xecd0a8),
    ball(0, 1.05, -0.02, 0.125, 0x4a3426, 0.092),
  ]);
}

/** 0.173: Slender construction worker with proper round yellow hard hat (Schutzhelm) & high-vis vest. */
function buildConstructionWorkerGeometry(): THREE.BufferGeometry {
  const skin = 0xecd0a8;
  return compose([
    // Work boots & slender trousers
    box(-0.075, 0.04, 0.03, 0.105, 0.08, 0.20, 0x3d332a),
    box(0.075, 0.04, 0.03, 0.105, 0.08, 0.20, 0x3d332a),
    cyl(-0.075, 0.36, 0, 0.055, 0.58, 0x2b3e54),
    cyl(0.075, 0.36, 0, 0.055, 0.58, 0x2b3e54),
    box(0, 0.68, 0, 0.26, 0.13, 0.16, 0x2b3e54),
    box(0, 0.75, 0, 0.27, 0.045, 0.17, 0x4a3420),
    // Torso with orange high-vis vest & cream reflective stripes
    box(0, 0.96, 0, 0.28, 0.40, 0.165, 0x385878),
    box(0, 0.95, 0, 0.295, 0.36, 0.18, 0xf06b22),
    box(0, 0.87, 0, 0.302, 0.04, 0.188, 0xf4f0d8),
    box(0, 1.01, 0, 0.302, 0.04, 0.188, 0xf4f0d8),
    ball(-0.145, 1.11, 0, 0.062, 0x385878),
    ball(0.145, 1.11, 0, 0.062, 0x385878),
    // Left steadying arm
    cyl(-0.18, 0.92, 0.05, 0.042, 0.38, 0x385878, { rx: -0.35 }),
    ball(-0.18, 0.74, 0.12, 0.04, skin),
    // Neck, head & face
    cyl(0, 1.18, 0, 0.045, 0.07, skin),
    ball(0, 1.30, 0, 0.115, skin),
    ball(-0.038, 1.32, 0.105, 0.015, 0x2c2420),
    ball(0.038, 1.32, 0.105, 0.015, 0x2c2420),
    // Proper round yellow hard hat (ry = 0.105, NOT 0.72!)
    ball(0, 1.375, 0, 0.135, 0xf5c828, 0.105),
    cyl(0, 1.345, 0.012, 0.162, 0.022, 0xebba1a),
    box(0, 1.445, 0, 0.028, 0.032, 0.19, 0xebba1a),
  ]);
}

/** 0.173: Pivoted right arm + carpenter hammer for smooth hammering animation (origin at right shoulder). */
function buildBuilderHammerArmGeometry(): THREE.BufferGeometry {
  return compose([
    cyl(0, -0.17, 0.02, 0.042, 0.36, 0x385878, { rx: -0.25 }),
    ball(0, -0.35, 0.08, 0.04, 0xecd0a8),
    cyl(0, -0.35, 0.24, 0.018, 0.32, 0x8a6139, { rx: Math.PI / 2 }),
    box(0, -0.35, 0.38, 0.055, 0.11, 0.075, 0x4b535c),
  ]);
}

/**
 * 0.167 + 0.168: Living residential backyards — evening grilling with glowing embers & smoke,
 * gardening, patio chats, swimming in backyard pools with ripples, sunbathing on loungers,
 * pavilion evenings, greenhouse tending, and yellow-helmet construction workers on active sites.
 */
export class CityBackyardLifeLayer {
  readonly group = new THREE.Group();
  private readonly peopleMesh: THREE.InstancedMesh;
  private readonly builderMesh: THREE.InstancedMesh;
  private readonly builderArmMesh: THREE.InstancedMesh;
  private readonly emberMesh: THREE.InstancedMesh;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly rippleMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly pickRay = new THREE.Raycaster();
  private readonly pickNdc = new THREE.Vector2();
  private readonly pickBox = new THREE.Box3();
  private readonly pickHit = new THREE.Vector3();

  private spots: BackyardSpot[] = [];
  private activePeople: BackyardPerson[] = [];
  private builders: BuilderWorker[] = [];
  private grills: GrillEmitter[] = [];
  private ripples: RippleEmitter[] = [];
  private stamp = "";
  private time = 0;

  constructor() {
    const pMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 });
    this.peopleMesh = new THREE.InstancedMesh(buildBackyardPersonGeometry(), pMat, MAX_PEOPLE);
    this.peopleMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PEOPLE * 3), 3);
    this.peopleMesh.count = 0;
    this.peopleMesh.frustumCulled = false;

    const bMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 });
    this.builderMesh = new THREE.InstancedMesh(buildConstructionWorkerGeometry(), bMat, MAX_BUILDERS);
    this.builderMesh.count = 0;
    this.builderMesh.frustumCulled = false;
    this.builderArmMesh = new THREE.InstancedMesh(buildBuilderHammerArmGeometry(), bMat, MAX_BUILDERS);
    this.builderArmMesh.count = 0;
    this.builderArmMesh.frustumCulled = false;

    const eMat = new THREE.MeshBasicMaterial({ color: 0xff6b24 });
    this.emberMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 8, 6), eMat, MAX_EMBERS);
    this.emberMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_EMBERS * 3), 3);
    this.emberMesh.count = 0;
    this.emberMesh.frustumCulled = false;

    const sMat = new THREE.MeshBasicMaterial({ color: 0xf4f0e8, transparent: true, opacity: 0.34, depthWrite: false });
    this.smokeMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.24, 0), sMat, MAX_PUFFS);
    this.smokeMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 3), 3);
    this.smokeMesh.count = 0;
    this.smokeMesh.frustumCulled = false;

    const rGeo = new THREE.RingGeometry(0.16, 0.24, 16);
    rGeo.rotateX(-Math.PI / 2);
    const rMat = new THREE.MeshBasicMaterial({ color: 0xd8f6ff, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false });
    this.rippleMesh = new THREE.InstancedMesh(rGeo, rMat, MAX_RIPPLES);
    this.rippleMesh.count = 0;
    this.rippleMesh.frustumCulled = false;

    this.group.add(this.peopleMesh, this.builderMesh, this.builderArmMesh, this.emberMesh, this.smokeMesh, this.rippleMesh);
  }

  setSpots(spots: BackyardSpot[]): void {
    this.spots = spots;
    this.stamp = "";
  }

  sync(city: CityState): void {
    const climate = climateAt(city.tick);
    const bucket = Math.floor(city.tick / 20);
    const key = `${this.spots.length}:${bucket}:${climate.weather}:${Math.floor(climate.hour * 2)}`;
    if (key === this.stamp) return;
    this.stamp = key;

    this.activePeople = [];
    this.builders = [];
    this.grills = [];
    this.ripples = [];
    const h = climate.hour;
    const rainy = climate.weather === "rain";
    const evening = h >= 16.0 && h < 21.8;
    const daytime = h >= 9.0 && h < 16.0;

    for (const spot of this.spots) {
      // Active construction workers work regardless of time/weather until the job is done!
      if (spot.kind === "builder") {
        if (this.builders.length < MAX_BUILDERS) {
          this.builders.push({
            x: spot.x,
            y: spot.y,
            z: spot.z,
            rotY: spot.yaw,
            phase: ((mix(spot.cell * 41) % 100) / 100) * Math.PI * 2,
          });
        }
        continue;
      }

      if (rainy || (!evening && !daytime)) continue;
      if (this.activePeople.length >= MAX_PEOPLE - 3) break;

      const kindHash =
        spot.kind === "grill" ? 1 :
        spot.kind === "table" ? 2 :
        spot.kind === "bed" ? 3 :
        spot.kind === "pool_swim" ? 4 :
        spot.kind === "pool_lounge" ? 5 :
        spot.kind === "pavilion" ? 6 : 7;
      const seed = mix(spot.cell * 37 + bucket * 13 + kindHash);

      const chance =
        spot.kind === "pool_swim" || spot.kind === "pool_lounge"
          ? 88
          : spot.kind === "pavilion"
            ? (evening ? 82 : 52)
            : spot.kind === "greenhouse"
              ? (daytime ? 74 : 58)
              : evening
                ? spot.kind === "grill" ? 72 : spot.kind === "table" ? 64 : 52
                : spot.kind === "bed" ? 38 : spot.kind === "table" ? 24 : 10;
      if (seed % 100 >= chance) continue;

      const fams = houseReport(city, spot.cell);
      const residents = fams.flatMap((f) => f.members);
      if (residents.length === 0) continue;

      const cos = Math.cos(spot.yaw);
      const sin = Math.sin(spot.yaw);
      const place = (lx: number, lz: number, faceYaw: number, idx: number, kind: BackyardSpotKind) => {
        if (this.activePeople.length >= MAX_PEOPLE) return;
        const member = residents[idx % residents.length]!;
        const routine = residentRoutine(spot.cell, member.slot, member.child, null, climate);
        const activity: ResidentActivityKind =
          kind === "pool_swim" ? "pool_swim" :
          kind === "pool_lounge" ? "pool_lounge" :
          kind === "pavilion" ? "pavilion" :
          kind === "greenhouse" ? "greenhouse" :
          kind === "grill" ? "grill" :
          kind === "bed" ? "garden" : "patio";
        const activityLabel =
          kind === "pool_swim" ? "Schwimmt im Pool" :
          kind === "pool_lounge" ? "Entspannt auf der Sonnenliege" :
          kind === "pavilion" ? "Sitzt im Pavillon" :
          kind === "greenhouse" ? "Pflegt das Gewächshaus" :
          kind === "grill" ? "Grillt im Garten" :
          kind === "bed" ? "Pflegt das Hochbeet" :
          "Sitzt mit Nachbarn am Gartentisch";
        const palette = kind === "pool_swim" || kind === "pool_lounge" ? SWIMWEAR : CLOTHES;
        this.activePeople.push({
          home: spot.cell,
          name: member.name,
          child: member.child,
          activity: kind === "pool_swim" || kind === "pool_lounge" || kind === "pavilion" || kind === "greenhouse" ? activity : (routine.location === "yard" ? routine.kind : activity),
          activityLabel,
          x: spot.x + lx * cos + lz * sin,
          y: spot.y,
          z: spot.z - lx * sin + lz * cos,
          rotY: spot.yaw + faceYaw,
          color: palette[mix(spot.cell * 19 + idx * 7 + kindHash) % palette.length]!,
          kind,
          phase: ((seed + idx * 29) % 100) / 100 * Math.PI * 2,
        });
      };

      if (spot.kind === "pool_swim") {
        place(-0.55, -0.12, Math.PI / 2, 0, "pool_swim");
        if (residents.length > 1 && (seed % 3) !== 0) {
          place(0.45, 0.16, -Math.PI / 2, 1, "pool_swim");
        }
        if (this.ripples.length < MAX_RIPPLES - 1) {
          this.ripples.push({ x: spot.x - 0.45 * cos, y: spot.y + 0.32, z: spot.z + 0.45 * sin, phase: (seed % 100) / 100 });
        }
      } else if (spot.kind === "pool_lounge") {
        place(0, 0.04, 0, residents.length > 2 ? 2 : 0, "pool_lounge");
      } else if (spot.kind === "pavilion") {
        place(-0.42, -0.45, 0.15, 0, "pavilion");
        if (residents.length > 1) place(0.42, 0.48, Math.PI - 0.15, 1, "pavilion");
      } else if (spot.kind === "greenhouse") {
        place(0, 1.25, Math.PI, 0, "greenhouse");
      } else if (spot.kind === "grill") {
        const count = 1 + (seed % 3);
        place(-0.65, 0.35, 0.9, 0, "grill");
        if (count >= 2) place(0.75, 0.25, -1.1, 1, "grill");
        if (count >= 3) place(0.05, 0.85, Math.PI, 2, "grill");
        if (this.grills.length < MAX_EMBERS) {
          this.grills.push({
            x: spot.x - 0.1 * cos,
            y: spot.y + 0.88,
            z: spot.z + 0.1 * sin,
            phase: (seed % 100) / 100,
          });
        }
      } else if (spot.kind === "table") {
        const count = 2 + (seed % 2);
        place(-0.78, 0.05, Math.PI / 2, 0, "table");
        place(0.78, -0.05, -Math.PI / 2, 1, "table");
        if (count >= 3) place(0.0, 0.78, Math.PI, 2, "table");
      } else {
        place(0, 0.72, Math.PI, 0, "bed");
      }
    }
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;

    for (let i = 0; i < this.activePeople.length; i += 1) {
      const p = this.activePeople[i]!;
      const s = p.child ? 0.74 : 0.96;
      if (p.kind === "pool_swim") {
        // Swimming in the pool: partially submerged torso bobbing & gliding gently
        const swimGlide = Math.sin(t * 1.4 + p.phase) * 0.22;
        const cos = Math.cos(p.rotY);
        const sin = Math.sin(p.rotY);
        const bob = Math.sin(t * 3.4 + p.phase) * 0.04;
        this.dummy.position.set(p.x + sin * swimGlide, p.y - 0.36 + bob, p.z + cos * swimGlide);
        this.dummy.rotation.set(0.32, p.rotY + Math.sin(t * 1.8 + p.phase) * 0.25, Math.sin(t * 3.4 + p.phase) * 0.14);
        this.dummy.scale.set(s, s, s);
      } else if (p.kind === "pool_lounge") {
        // Reclining comfortably on the full-size sun lounger
        this.dummy.position.set(p.x, p.y + 0.5, p.z + 0.12);
        this.dummy.rotation.set(-1.28, p.rotY, 0);
        this.dummy.scale.set(s * 0.92, s * 0.92, s * 0.92);
      } else {
        const sway = Math.sin(t * 2.2 + p.phase) * 0.06;
        const bend =
          p.kind === "bed" || p.kind === "greenhouse"
            ? 0.24 + Math.sin(t * 2.6 + p.phase) * 0.16
            : p.kind === "grill"
              ? Math.sin(t * 3.1 + p.phase) * 0.08
              : 0;
        const bob = p.kind === "table" || p.kind === "pavilion" ? -0.14 : Math.abs(Math.sin(t * 2.4 + p.phase)) * 0.03;
        this.dummy.position.set(p.x, p.y + bob, p.z);
        this.dummy.rotation.set(bend, p.rotY + sway, 0);
        this.dummy.scale.set(s, s, s);
      }
      this.dummy.updateMatrix();
      this.peopleMesh.setMatrixAt(i, this.dummy.matrix);
      this.peopleMesh.setColorAt(i, this.color.setHex(p.color));
    }
    this.peopleMesh.count = this.activePeople.length;
    this.peopleMesh.instanceMatrix.needsUpdate = true;
    if (this.peopleMesh.instanceColor) this.peopleMesh.instanceColor.needsUpdate = true;

    // Animated construction workers (yellow hard hat) with natural arm hammering at active upgrade sites
    for (let i = 0; i < this.builders.length; i += 1) {
      const b = this.builders[i]!;
      const strikeWave = Math.sin(t * 5.8 + b.phase);
      const pace = Math.sin(t * 0.75 + b.phase) * 0.22;
      const yaw = b.rotY + Math.sin(t * 0.9 + b.phase) * 0.2;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const wx = b.x + pace * cos;
      const wz = b.z - pace * sin;
      const wy = b.y + Math.abs(Math.sin(t * 3.0 + b.phase)) * 0.015;
      this.dummy.position.set(wx, wy, wz);
      this.dummy.rotation.order = "YXZ";
      this.dummy.rotation.set(0.06 + Math.max(0, strikeWave) * 0.05, yaw, 0);
      this.dummy.scale.setScalar(1.0);
      this.dummy.updateMatrix();
      this.builderMesh.setMatrixAt(i, this.dummy.matrix);

      // Right shoulder world offset (+0.18 in local X, +1.11 in local Y)
      const sx = wx + 0.18 * cos;
      const sz = wz - 0.18 * sin;
      this.dummy.position.set(sx, wy + 1.11, sz);
      this.dummy.rotation.set(-0.95 + strikeWave * 0.62, yaw, -0.06);
      this.dummy.scale.setScalar(1.0);
      this.dummy.updateMatrix();
      this.builderArmMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.builderMesh.count = this.builders.length;
    this.builderMesh.instanceMatrix.needsUpdate = true;
    this.builderArmMesh.count = this.builders.length;
    this.builderArmMesh.instanceMatrix.needsUpdate = true;

    // Expanding water ripples on active swimming pools
    let rippleIdx = 0;
    for (let i = 0; i < this.ripples.length && rippleIdx < MAX_RIPPLES; i += 1) {
      const r = this.ripples[i]!;
      const life = (t * 0.65 + r.phase) % 1;
      const sc = 0.45 + life * 1.65;
      this.dummy.position.set(r.x, r.y, r.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(sc, 1, sc);
      this.dummy.updateMatrix();
      this.rippleMesh.setMatrixAt(rippleIdx, this.dummy.matrix);
      rippleIdx += 1;
    }
    this.rippleMesh.count = rippleIdx;
    this.rippleMesh.instanceMatrix.needsUpdate = true;

    let puffIdx = 0;
    for (let i = 0; i < this.grills.length; i += 1) {
      const g = this.grills[i]!;
      const pulse = 0.85 + Math.sin(t * 5.2 + g.phase * 12) * 0.22;
      this.dummy.position.set(g.x, g.y, g.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(pulse * 1.1, pulse * 0.45, pulse * 1.1);
      this.dummy.updateMatrix();
      this.emberMesh.setMatrixAt(i, this.dummy.matrix);
      this.emberMesh.setColorAt(i, this.color.setHex(pulse > 0.96 ? 0xff9b3a : 0xff5418));

      for (let k = 0; k < 3 && puffIdx < MAX_PUFFS; k += 1) {
        const life = (t * 0.34 + g.phase + k / 3) % 1;
        const rise = life * 2.6;
        const driftX = Math.sin(t * 0.9 + g.phase * 6 + k * 2) * (0.18 + life * 0.35);
        const driftZ = Math.cos(t * 0.7 + g.phase * 4 + k) * (0.12 + life * 0.25);
        const sc = (0.45 + life * 1.15) * Math.sin(life * Math.PI);
        this.dummy.position.set(g.x + driftX, g.y + 0.25 + rise, g.z + driftZ);
        this.dummy.rotation.set(life * 1.5, life * 2.1, 0);
        this.dummy.scale.setScalar(Math.max(0.01, sc));
        this.dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(puffIdx, this.dummy.matrix);
        this.smokeMesh.setColorAt(puffIdx, this.color.setHex(0xf4f0e8));
        puffIdx += 1;
      }
    }
    this.emberMesh.count = this.grills.length;
    this.emberMesh.instanceMatrix.needsUpdate = true;
    if (this.emberMesh.instanceColor) this.emberMesh.instanceColor.needsUpdate = true;
    this.smokeMesh.count = puffIdx;
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
  }

  /** 0.171: Tight 3D ray-vs-figure hit test so clicking a nearby house never hijacks the click to a backyard resident. */
  pick(camera: THREE.Camera, ndcX: number, ndcY: number, isTouch = false, _aspect = 1): { person: BackyardPerson; distance: number } | null {
    this.pickNdc.set(ndcX, ndcY);
    this.pickRay.setFromCamera(this.pickNdc, camera);
    const ray = this.pickRay.ray;
    let best: BackyardPerson | null = null;
    let bestDist = Infinity;
    for (const p of this.activePeople) {
      const s = p.child ? 0.72 : 1.0;
      const halfW = (isTouch ? 0.42 : 0.28) * s;
      const height = p.kind === "pool_swim" ? 0.65 * s : p.kind === "pool_lounge" ? 0.75 * s : 1.48 * s;
      const baseY = p.kind === "pool_swim" ? p.y - 0.15 : p.y;
      this.pickBox.min.set(p.x - halfW, baseY, p.z - halfW);
      this.pickBox.max.set(p.x + halfW, baseY + height, p.z + halfW);
      const hit = ray.intersectBox(this.pickBox, this.pickHit);
      if (!hit) continue;
      const dist = ray.origin.distanceTo(hit);
      if (dist < bestDist) {
        bestDist = dist;
        best = p;
      }
    }
    return best ? { person: best, distance: bestDist } : null;
  }

  dispose(): void {
    this.peopleMesh.geometry.dispose();
    (this.peopleMesh.material as THREE.Material).dispose();
    this.builderMesh.geometry.dispose();
    this.builderArmMesh.geometry.dispose();
    (this.builderMesh.material as THREE.Material).dispose();
    this.emberMesh.geometry.dispose();
    (this.emberMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.rippleMesh.geometry.dispose();
    (this.rippleMesh.material as THREE.Material).dispose();
  }
}
