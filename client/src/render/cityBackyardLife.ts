import * as THREE from "three";
import { climateAt, houseReport, residentRoutine, type CityState, type ResidentActivityKind } from "../../../shared/src/index.ts";
import { ballPart as ball, box, compose, cylPart as cyl } from "./models.ts";

export interface BackyardSpot {
  cell: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  kind: "grill" | "table" | "bed";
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
  kind: "grill" | "table" | "bed";
  phase: number;
}

interface GrillEmitter {
  x: number;
  y: number;
  z: number;
  phase: number;
}

const CLOTHES = [0xd45a3c, 0x2f7d9a, 0x3d8a4a, 0xa85a8a, 0xe2a03a, 0x3d4a8a, 0xf2efe8, 0xc86442];
const MAX_PEOPLE = 160;
const MAX_EMBERS = 64;
const MAX_PUFFS = 192;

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
    ball(0, 1.06, -0.02, 0.12, 0x4a3426, 0.72),
  ]);
}

/**
 * 0.167: Living residential backyards — evening grilling with warm glowing embers & rising grill smoke,
 * gardening at raised beds, and neighbors chatting around umbrella tables.
 */
export class CityBackyardLifeLayer {
  readonly group = new THREE.Group();
  private readonly peopleMesh: THREE.InstancedMesh;
  private readonly emberMesh: THREE.InstancedMesh;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly pickVec = new THREE.Vector3();

  private spots: BackyardSpot[] = [];
  private activePeople: BackyardPerson[] = [];
  private grills: GrillEmitter[] = [];
  private stamp = "";
  private time = 0;

  constructor() {
    const pMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 });
    this.peopleMesh = new THREE.InstancedMesh(buildBackyardPersonGeometry(), pMat, MAX_PEOPLE);
    this.peopleMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PEOPLE * 3), 3);
    this.peopleMesh.count = 0;
    this.peopleMesh.frustumCulled = false;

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

    this.group.add(this.peopleMesh, this.emberMesh, this.smokeMesh);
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
    this.grills = [];
    const h = climate.hour;
    const rainy = climate.weather === "rain";
    // Backyard life peaks in afternoon/evening (16:30–21:30), with lighter gardening/patio use 10:30–16:30.
    const evening = h >= 16.3 && h < 21.6;
    const daytime = h >= 10.5 && h < 16.3;
    if (rainy || (!evening && !daytime)) {
      this.peopleMesh.count = 0;
      this.emberMesh.count = 0;
      this.smokeMesh.count = 0;
      return;
    }

    for (const spot of this.spots) {
      if (this.activePeople.length >= MAX_PEOPLE - 3) break;
      const seed = mix(spot.cell * 37 + bucket * 13 + (spot.kind === "grill" ? 1 : spot.kind === "table" ? 2 : 3));
      const chance = evening
        ? spot.kind === "grill" ? 72 : spot.kind === "table" ? 64 : 52
        : spot.kind === "bed" ? 38 : spot.kind === "table" ? 24 : 10;
      if (seed % 100 >= chance) continue;

      const fams = houseReport(city, spot.cell);
      const residents = fams.flatMap((f) => f.members);
      if (residents.length === 0) continue;

      const cos = Math.cos(spot.yaw);
      const sin = Math.sin(spot.yaw);
      const place = (lx: number, lz: number, faceYaw: number, idx: number, kind: BackyardSpot["kind"]) => {
        if (this.activePeople.length >= MAX_PEOPLE) return;
        const member = residents[idx % residents.length]!;
        const routine = residentRoutine(spot.cell, member.slot, member.child, null, climate);
        const activity: ResidentActivityKind = kind === "grill" ? "grill" : kind === "bed" ? "garden" : "patio";
        const activityLabel =
          kind === "grill"
            ? "Grillt im Garten"
            : kind === "bed"
              ? "Pflegt das Hochbeet"
              : "Sitzt mit Nachbarn am Gartentisch";
        this.activePeople.push({
          home: spot.cell,
          name: member.name,
          child: member.child,
          activity: routine.location === "yard" ? routine.kind : activity,
          activityLabel,
          x: spot.x + lx * cos + lz * sin,
          y: spot.y,
          z: spot.z - lx * sin + lz * cos,
          rotY: spot.yaw + faceYaw,
          color: CLOTHES[mix(spot.cell * 19 + idx * 7) % CLOTHES.length]!,
          kind,
          phase: ((seed + idx * 29) % 100) / 100 * Math.PI * 2,
        });
      };

      if (spot.kind === "grill") {
        // 1–3 residents around the grill & bench + warm glowing ember + smoke emitter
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
        // 2–3 residents chatting around the umbrella table
        const count = 2 + (seed % 2);
        place(-0.78, 0.05, Math.PI / 2, 0, "table");
        place(0.78, -0.05, -Math.PI / 2, 1, "table");
        if (count >= 3) place(0.0, 0.78, Math.PI, 2, "table");
      } else {
        // 1 resident tending the raised vegetable bed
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
      const sway = Math.sin(t * 2.2 + p.phase) * 0.06;
      const bend = p.kind === "bed" ? 0.22 + Math.sin(t * 2.6 + p.phase) * 0.16 : p.kind === "grill" ? Math.sin(t * 3.1 + p.phase) * 0.08 : 0;
      const bob = p.kind === "table" ? -0.14 : Math.abs(Math.sin(t * 2.4 + p.phase)) * 0.03;
      this.dummy.position.set(p.x, p.y + bob, p.z);
      this.dummy.rotation.set(bend, p.rotY + sway, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.peopleMesh.setMatrixAt(i, this.dummy.matrix);
      this.peopleMesh.setColorAt(i, this.color.setHex(p.color));
    }
    this.peopleMesh.count = this.activePeople.length;
    this.peopleMesh.instanceMatrix.needsUpdate = true;
    if (this.peopleMesh.instanceColor) this.peopleMesh.instanceColor.needsUpdate = true;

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

      // 3 gentle rising smoke puffs per active grill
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

  pick(camera: THREE.Camera, ndcX: number, ndcY: number, isTouch = false, aspect = 1): BackyardPerson | null {
    const reach = isTouch ? 0.095 : 0.055;
    let best: BackyardPerson | null = null;
    let bestD = reach;
    for (const p of this.activePeople) {
      this.pickVec.set(p.x, p.y + 0.65, p.z).project(camera);
      if (this.pickVec.z < -1 || this.pickVec.z > 1) continue;
      const d = Math.hypot((this.pickVec.x - ndcX) * aspect, this.pickVec.y - ndcY);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  dispose(): void {
    this.peopleMesh.geometry.dispose();
    (this.peopleMesh.material as THREE.Material).dispose();
    this.emberMesh.geometry.dispose();
    (this.emberMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
  }
}
