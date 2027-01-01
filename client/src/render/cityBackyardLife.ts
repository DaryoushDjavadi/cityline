import { viewClimate } from "../game/devPrefs.ts";
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import { houseReport, residentRoutine, type CityState, type ResidentActivityKind } from "../../../shared/src/index.ts";
import { box, compose, cylPart as cyl, ballPart as ball } from "./models.ts";
import { plainFigureGeometry } from "./staffFigure.ts";
import {
  externalPeopleReady,
  externalPersonGeometry,
  externalRoleGeometry,
  personFrameKey,
  type RoleLookKey,
} from "./externalModels.ts";
import { civilianVariantFor } from "./characterModels.ts";
import type { BuilderRole } from "./constructionLayout.ts";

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
  role?: BuilderRole;
  outfit?: number;
  helmetColor?: number;
  phase?: number;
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
  variant: number;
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
  role: BuilderRole;
  outfit: number;
  helmetColor: number;
}

const CLOTHES = [0xd45a3c, 0x2f7d9a, 0x3d8a4a, 0xa85a8a, 0xe2a03a, 0x3d4a8a, 0xf2efe8, 0xc86442];
const SWIMWEAR = [0xe85a4a, 0x2a95b8, 0xe8b532, 0x45a86a, 0xd45a8a, 0x3a64b8];
const BUILDER_ROLE_KEYS: readonly RoleLookKey[] = ["builder0", "builder1", "builder2", "builder3"];
const RESIDENT_SLOTS = 8;
/** Further places behind the grown-ups: children have their own bodies. */
const CHILD_SLOTS = 4;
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

function buildFallbackResidentGeometry(): THREE.BufferGeometry {
  return plainFigureGeometry(0xd8c8a8, 0x3a485a);
}

function buildFallbackBuilderGeometry(): THREE.BufferGeometry {
  return plainFigureGeometry(0xf06b22, 0x2b3e54, { top: "hivis" });
}

/** 0.199: Crisp safety hard hat (tinted per worker via instanceColor: yellow, foreman white, orange). */
function buildHardHatGeometry(): THREE.BufferGeometry {
  return compose([
    ball(0, 0.045, 0, 0.145, 0xffffff, 0.115),
    cyl(0, 0.015, 0.018, 0.175, 0.024, 0xf4f4f0),
    box(0, 0.118, 0, 0.032, 0.032, 0.21, 0xf0f0ea),
  ]);
}

/** 0.199: Carpenter hammer (origin at handle grip). */
function buildHammerToolGeometry(): THREE.BufferGeometry {
  return compose([
    cyl(0, 0, 0.18, 0.022, 0.38, 0x8f6236, { rx: Math.PI / 2 }),
    box(0, 0.01, 0.35, 0.065, 0.13, 0.085, 0x4b535c),
  ]);
}

/** 0.199: Carpenter handsaw (origin at wooden grip). */
function buildSawToolGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.02, 0.04, 0.045, 0.11, 0.12, 0x9c6230),
    box(0, 0.01, 0.30, 0.016, 0.09, 0.44, 0xc8d2dc),
  ]);
}

/** 0.199: Foreman clipboard with rolled/pinned blue construction plan. */
function buildClipboardToolGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0, 0.16, 0.28, 0.025, 0.36, 0x8c5e34),
    box(0, 0.018, 0.16, 0.23, 0.01, 0.30, 0x2c6ca8),
    box(0, 0.024, 0.16, 0.17, 0.008, 0.22, 0xeef5fc),
    box(0, 0.024, 0.01, 0.10, 0.025, 0.04, 0xc4ccd4),
  ]);
}

/** 0.199: Construction shovel (origin at upper shaft grip). */
function buildShovelToolGeometry(): THREE.BufferGeometry {
  return compose([
    cyl(0, -0.34, 0.14, 0.022, 0.88, 0x8f6236, { rx: 0.32 }),
    box(0, -0.74, 0.28, 0.20, 0.03, 0.26, 0x56606a, { rx: 0.35 }),
  ]);
}

/**
 * 0.167–0.199: Living residential backyards & construction sites using the real Quaternius
 * resident/visitor character models, varied outfits, hard hats, tools, and distinct worker animations.
 */
export class CityBackyardLifeLayer {
  readonly group = new THREE.Group();
  private readonly fallbackPeopleMesh: THREE.InstancedMesh;
  private readonly fallbackBuilderMesh: THREE.InstancedMesh;
  private readonly helmetMesh: THREE.InstancedMesh;
  private readonly hammerMesh: THREE.InstancedMesh;
  private readonly sawMesh: THREE.InstancedMesh;
  private readonly clipboardMesh: THREE.InstancedMesh;
  private readonly shovelMesh: THREE.InstancedMesh;
  private readonly emberMesh: THREE.InstancedMesh;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly rippleMesh: THREE.InstancedMesh;

  private readonly extResidentIdle: THREE.InstancedMesh[] = [];
  private readonly extResidentSit: THREE.InstancedMesh[] = [];
  private readonly extBuilderMeshes = new Map<string, THREE.InstancedMesh>();
  private extPeopleReady = false;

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
    const pMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0.04 });
    this.fallbackPeopleMesh = new THREE.InstancedMesh(buildFallbackResidentGeometry(), pMat, MAX_PEOPLE);
    this.fallbackPeopleMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PEOPLE * 3), 3);
    this.fallbackPeopleMesh.count = 0;
    this.fallbackPeopleMesh.frustumCulled = false;

    const bMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.08 });
    this.fallbackBuilderMesh = new THREE.InstancedMesh(buildFallbackBuilderGeometry(), bMat, MAX_BUILDERS);
    this.fallbackBuilderMesh.count = 0;
    this.fallbackBuilderMesh.frustumCulled = false;

    const hMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.12 });
    this.helmetMesh = new THREE.InstancedMesh(buildHardHatGeometry(), hMat, MAX_BUILDERS);
    this.helmetMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BUILDERS * 3), 3);
    this.helmetMesh.count = 0;
    this.helmetMesh.frustumCulled = false;

    this.hammerMesh = new THREE.InstancedMesh(buildHammerToolGeometry(), bMat, MAX_BUILDERS);
    this.hammerMesh.count = 0;
    this.hammerMesh.frustumCulled = false;

    this.sawMesh = new THREE.InstancedMesh(buildSawToolGeometry(), bMat, MAX_BUILDERS);
    this.sawMesh.count = 0;
    this.sawMesh.frustumCulled = false;

    this.clipboardMesh = new THREE.InstancedMesh(buildClipboardToolGeometry(), bMat, MAX_BUILDERS);
    this.clipboardMesh.count = 0;
    this.clipboardMesh.frustumCulled = false;

    this.shovelMesh = new THREE.InstancedMesh(buildShovelToolGeometry(), bMat, MAX_BUILDERS);
    this.shovelMesh.count = 0;
    this.shovelMesh.frustumCulled = false;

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

    this.group.add(
      this.fallbackPeopleMesh,
      this.fallbackBuilderMesh,
      this.helmetMesh,
      this.hammerMesh,
      this.sawMesh,
      this.clipboardMesh,
      this.shovelMesh,
      this.emberMesh,
      this.smokeMesh,
      this.rippleMesh,
    );
    this.refreshExternalModels();
  }

  /** 0.199: Swap backyard residents & construction workers onto the real Quaternius character models once loaded. */
  /** People in gardens and on building sites, for drawing them simpler when they are far away. */
  guests(into: THREE.InstancedMesh[]): void {
    into.push(...this.extResidentIdle, ...this.extResidentSit, ...this.extBuilderMeshes.values());
  }

  refreshExternalModels(): void {
    if (this.extPeopleReady || !externalPeopleReady()) return;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0.04 });
    let built = 0;

    for (let v = 0; v < RESIDENT_SLOTS + CHILD_SLOTS; v += 1) {
      const variant = v < RESIDENT_SLOTS ? civilianVariantFor(v * 3, false) : civilianVariantFor(v, true);
      const idleGeo = externalPersonGeometry("idle0", variant);
      const sitGeo = externalPersonGeometry("sit", variant) ?? idleGeo;
      if (idleGeo) {
        const m = new THREE.InstancedMesh(idleGeo, mat, 40);
        m.count = 0;
        m.frustumCulled = false;
        this.extResidentIdle.push(m);
        this.group.add(m);
        built += 1;
      }
      if (sitGeo) {
        const m = new THREE.InstancedMesh(sitGeo, mat, 40);
        m.count = 0;
        m.frustumCulled = false;
        this.extResidentSit.push(m);
        this.group.add(m);
        built += 1;
      }
    }

    const builderPoses = ["idle0", "stand0", "work0", "work1", "work2", "work3"];
    for (const roleKey of BUILDER_ROLE_KEYS) {
      for (const pose of builderPoses) {
        const geo = externalRoleGeometry(roleKey, pose);
        if (!geo) continue;
        const m = new THREE.InstancedMesh(geo, mat, MAX_BUILDERS);
        m.count = 0;
        m.frustumCulled = false;
        this.extBuilderMeshes.set(`${roleKey}:${pose}`, m);
        this.group.add(m);
        built += 1;
      }
    }

    if (built > 0) {
      this.extPeopleReady = true;
      this.fallbackPeopleMesh.count = 0;
      this.fallbackPeopleMesh.visible = false;
      this.fallbackBuilderMesh.count = 0;
      this.fallbackBuilderMesh.visible = false;
    }
  }

  setSpots(spots: BackyardSpot[]): void {
    this.spots = spots;
    this.stamp = "";
  }

  sync(city: CityState): void {
    const climate = viewClimate(city.tick);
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

    for (let sIdx = 0; sIdx < this.spots.length; sIdx += 1) {
      const spot = this.spots[sIdx]!;
      if (spot.kind === "builder") {
        if (this.builders.length < MAX_BUILDERS) {
          const fallbackSeed = mix(spot.cell * 41 + sIdx * 131);
          const roles: BuilderRole[] = ["hammer", "saw", "inspect", "shovel"];
          this.builders.push({
            x: spot.x,
            y: spot.y,
            z: spot.z,
            rotY: spot.yaw,
            phase: spot.phase ?? ((fallbackSeed % 1000) / 1000) * Math.PI * 2,
            role: spot.role ?? roles[fallbackSeed % roles.length]!,
            outfit: spot.outfit ?? (fallbackSeed >>> 3) % BUILDER_ROLE_KEYS.length,
            helmetColor: spot.helmetColor ?? 0xf5c828,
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
          variant: member.child
            ? RESIDENT_SLOTS + (mix(spot.cell * 13 + idx * 17) % CHILD_SLOTS)
            : mix(spot.cell * 13 + idx * 17 + kindHash) % RESIDENT_SLOTS,
        });
      };

      if (spot.kind === "pool_swim") {
        place(-0.55, -0.12, Math.PI / 2, 0, "pool_swim");
        if (residents.length > 1 && (seed % 3) !== 0) {
          place(0.45, 0.16, -Math.PI / 2, 1, "pool_swim");
        }
        if (this.ripples.length < MAX_RIPPLES - 1) {
          this.ripples.push({ x: spot.x - 0.35 * cos, y: spot.y + 0.16, z: spot.z + 0.35 * sin, phase: (seed % 100) / 100 });
          this.ripples.push({ x: spot.x + 0.4 * cos, y: spot.y + 0.16, z: spot.z - 0.4 * sin, phase: ((seed + 47) % 100) / 100 });
        }
      } else if (spot.kind === "pool_lounge") {
        // Feet at the foot end, the head on the raised back part
        place(0, 0.7, 0, 2, "pool_lounge");
      } else if (spot.kind === "pavilion") {
        place(-0.48, 0.18, Math.PI / 2, 0, "pavilion");
        if (residents.length > 1) place(0.48, -0.12, -Math.PI / 2, 1, "pavilion");
      } else if (spot.kind === "greenhouse") {
        place(0.0, 0.92, Math.PI, 0, "greenhouse");
      } else if (spot.kind === "grill") {
        place(-0.45, 0.65, Math.PI, 0, "grill");
        if (residents.length > 1) place(0.85, 0.32, -Math.PI / 2, 1, "grill");
        if (this.grills.length < MAX_EMBERS) {
          this.grills.push({ x: spot.x - 0.45 * cos, y: spot.y + 0.72, z: spot.z + 0.45 * sin, phase: (seed % 100) / 100 });
        }
      } else if (spot.kind === "table") {
        place(-0.72, 0.0, Math.PI / 2, 0, "table");
        if (residents.length > 1) place(0.72, 0.0, -Math.PI / 2, 1, "table");
      } else {
        place(0.0, 0.68, Math.PI, 0, "bed");
      }
    }
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    // First turned, then leaned: otherwise everybody leans towards the same side of the map
    this.dummy.rotation.order = "YXZ";

    // 1. Backyard residents (real Quaternius models when loaded, clean fallback otherwise)
    if (this.extPeopleReady) {
      const idleSlots = new Array<number>(this.extResidentIdle.length).fill(0);
      const sitSlots = new Array<number>(this.extResidentSit.length).fill(0);
      for (let i = 0; i < this.activePeople.length; i += 1) {
        const p = this.activePeople[i]!;
        const s = this.extResidentIdle.length > RESIDENT_SLOTS ? 0.98 : p.child ? 0.74 : 0.96;
        const sitting = p.kind === "table" || p.kind === "pavilion";
        const pool = sitting ? this.extResidentSit : this.extResidentIdle;
        const slots = sitting ? sitSlots : idleSlots;
        if (pool.length === 0) continue;
        const idx = p.variant % pool.length;
        const mesh = pool[idx]!;
        const slot = slots[idx]!;
        if (slot >= 40) continue;

        if (p.kind === "pool_swim") {
          const swimX = Math.sin(t * 0.75 + p.phase) * 0.85;
          const swimZ = Math.cos(t * 0.55 + p.phase) * 0.35;
          const bob = Math.sin(t * 3.4 + p.phase) * 0.04;
          this.dummy.position.set(p.x + swimX, p.y - 0.58 + bob, p.z + swimZ);
          this.dummy.rotation.set(0.16, p.rotY + Math.sin(t * 0.75 + p.phase) * 0.4, 0);
          this.dummy.scale.set(s, s, s);
        } else if (p.kind === "pool_lounge") {
          // On the back, the chest a little higher, breathing calmly
          this.dummy.position.set(p.x, p.y + 0.53, p.z);
          this.dummy.rotation.set(-1.38 + Math.sin(t * 1.1 + p.phase) * 0.008, p.rotY, 0);
          this.dummy.scale.set(s, s, s);
        } else if (p.kind === "table" || p.kind === "pavilion") {
          const bob = Math.sin(t * 1.6 + p.phase) * 0.02;
          this.dummy.position.set(p.x, p.y + 0.08 + bob, p.z);
          this.dummy.rotation.set(0, p.rotY + Math.sin(t * 0.8 + p.phase) * 0.12, 0);
          this.dummy.scale.set(s, s, s);
        } else if (p.kind === "bed" || p.kind === "greenhouse") {
          const bend = 0.24 + Math.sin(t * 2.1 + p.phase) * 0.12;
          this.dummy.position.set(p.x, p.y, p.z);
          this.dummy.rotation.set(bend, p.rotY, 0);
          this.dummy.scale.set(s, s, s);
        } else {
          const bob = Math.sin(t * 2.2 + p.phase) * 0.02;
          this.dummy.position.set(p.x, p.y + bob, p.z);
          this.dummy.rotation.set(0.05, p.rotY + Math.sin(t * 1.1 + p.phase) * 0.16, 0);
          this.dummy.scale.set(s, s, s);
        }
        this.dummy.updateMatrix();
        mesh.setMatrixAt(slot, this.dummy.matrix);
        slots[idx] = slot + 1;
      }
      for (let k = 0; k < this.extResidentIdle.length; k += 1) {
        const m = this.extResidentIdle[k]!;
        m.count = idleSlots[k]!;
        uploadUsed(m.instanceMatrix, m.count);
      }
      for (let k = 0; k < this.extResidentSit.length; k += 1) {
        const m = this.extResidentSit[k]!;
        m.count = sitSlots[k]!;
        uploadUsed(m.instanceMatrix, m.count);
      }
    } else {
      for (let i = 0; i < this.activePeople.length; i += 1) {
        const p = this.activePeople[i]!;
        const s = p.child ? 0.72 : 1.0;
        const bob = Math.sin(t * 2.0 + p.phase) * 0.02;
        this.dummy.position.set(p.x, p.y + bob, p.z);
        this.dummy.rotation.set(0, p.rotY, 0);
        this.dummy.scale.setScalar(s);
        this.dummy.updateMatrix();
        this.fallbackPeopleMesh.setMatrixAt(i, this.dummy.matrix);
        this.fallbackPeopleMesh.setColorAt(i, this.color.setHex(p.color));
      }
      this.fallbackPeopleMesh.count = this.activePeople.length;
      uploadUsed(this.fallbackPeopleMesh.instanceMatrix, this.fallbackPeopleMesh.count);
      if (this.fallbackPeopleMesh.instanceColor) uploadUsed(this.fallbackPeopleMesh.instanceColor, this.fallbackPeopleMesh.count);
    }

    // 2. Construction workers: real Quaternius characters + hard hats + 4 distinct role animations & tools
    const builderSlots = new Map<string, number>();
    for (const key of this.extBuilderMeshes.keys()) builderSlots.set(key, 0);
    let hammerSlot = 0;
    let sawSlot = 0;
    let clipboardSlot = 0;
    let shovelSlot = 0;
    let fallbackBuilderSlot = 0;

    for (let i = 0; i < this.builders.length; i += 1) {
      const b = this.builders[i]!;
      const ph = b.phase;
      let pitch = 0;
      let yawOffset = 0;
      let bobY = 0;
      let pose = "idle0";

      if (b.role === "hammer") {
        const strike = Math.sin(t * 5.6 + ph);
        pitch = 0.08 + Math.max(0, strike) * 0.14;
        yawOffset = Math.sin(t * 1.1 + ph) * 0.10;
        bobY = Math.abs(strike) * 0.018;
        pose = `work${Math.floor(((t * 5.6 + ph) / (Math.PI * 2)) * 4) % 4}`;
      } else if (b.role === "saw") {
        const saw = Math.sin(t * 6.4 + ph);
        pitch = 0.18 + saw * 0.09;
        yawOffset = -0.18 + saw * 0.08;
        bobY = Math.abs(saw) * 0.012;
        pose = saw > 0 ? "work2" : "work3";
      } else if (b.role === "inspect") {
        const nod = Math.sin(t * 2.1 + ph);
        pitch = 0.06 + nod * 0.05;
        yawOffset = Math.sin(t * 0.85 + ph) * 0.26;
        bobY = 0;
        pose = "idle0";
      } else {
        // shovel
        const scoop = Math.sin(t * 3.2 + ph);
        pitch = 0.14 + Math.max(0, -scoop) * 0.22;
        yawOffset = scoop * 0.18;
        bobY = Math.max(0, scoop) * 0.025;
        pose = `work${Math.floor(((t * 3.2 + ph) / (Math.PI * 2)) * 4) % 4}`;
      }

      const yaw = b.rotY + yawOffset;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const wx = b.x;
      const wy = b.y + bobY;
      const wz = b.z;

      this.dummy.position.set(wx, wy, wz);
      this.dummy.rotation.order = "YXZ";
      this.dummy.rotation.set(pitch, yaw, 0);
      this.dummy.scale.setScalar(0.98);
      this.dummy.updateMatrix();

      if (this.extPeopleReady) {
        const roleKey = BUILDER_ROLE_KEYS[b.outfit % BUILDER_ROLE_KEYS.length]!;
        const meshKey = `${roleKey}:${pose}`;
        const mesh = this.extBuilderMeshes.get(meshKey) ?? this.extBuilderMeshes.get(`${roleKey}:idle0`);
        if (mesh) {
          const slot = builderSlots.get(meshKey) ?? 0;
          if (slot < MAX_BUILDERS) {
            mesh.setMatrixAt(slot, this.dummy.matrix);
            builderSlots.set(meshKey, slot + 1);
          }
        }
      } else if (fallbackBuilderSlot < MAX_BUILDERS) {
        this.fallbackBuilderMesh.setMatrixAt(fallbackBuilderSlot, this.dummy.matrix);
        fallbackBuilderSlot += 1;
      }

      // Hard hat seated cleanly on top of the 1.62 m Quaternius head (tilts with torso pitch)
      const headForward = Math.sin(pitch) * 1.48;
      const headHeight = Math.cos(pitch) * 1.50;
      this.dummy.position.set(wx + sin * headForward, wy + headHeight, wz + cos * headForward);
      this.dummy.rotation.order = "YXZ";
      this.dummy.rotation.set(pitch * 0.85, yaw, 0);
      this.dummy.scale.setScalar(1.0);
      this.dummy.updateMatrix();
      this.helmetMesh.setMatrixAt(i, this.dummy.matrix);
      this.helmetMesh.setColorAt(i, this.color.setHex(b.helmetColor));

      // Role-specific animated tool held at right/front hand
      const handRightX = cos * 0.22;
      const handRightZ = -sin * 0.22;
      const handFwdX = sin * 0.24;
      const handFwdZ = cos * 0.24;

      if (b.role === "hammer" && hammerSlot < MAX_BUILDERS) {
        const swing = Math.sin(t * 5.6 + ph);
        this.dummy.position.set(wx + handRightX + handFwdX, wy + 1.06 + swing * 0.14, wz + handRightZ + handFwdZ);
        this.dummy.rotation.order = "YXZ";
        this.dummy.rotation.set(-0.55 + swing * 0.92, yaw, -0.08);
        this.dummy.scale.setScalar(1.0);
        this.dummy.updateMatrix();
        this.hammerMesh.setMatrixAt(hammerSlot++, this.dummy.matrix);
      } else if (b.role === "saw" && sawSlot < MAX_BUILDERS) {
        const thrust = Math.sin(t * 6.4 + ph) * 0.18;
        this.dummy.position.set(
          wx + handRightX + sin * (0.26 + thrust),
          wy + 0.96,
          wz + handRightZ + cos * (0.26 + thrust),
        );
        this.dummy.rotation.order = "YXZ";
        this.dummy.rotation.set(0.18, yaw, 0);
        this.dummy.scale.setScalar(1.0);
        this.dummy.updateMatrix();
        this.sawMesh.setMatrixAt(sawSlot++, this.dummy.matrix);
      } else if (b.role === "inspect" && clipboardSlot < MAX_BUILDERS) {
        const tilt = Math.sin(t * 2.1 + ph) * 0.08;
        this.dummy.position.set(wx + sin * 0.30, wy + 1.04, wz + cos * 0.30);
        this.dummy.rotation.order = "YXZ";
        this.dummy.rotation.set(-0.48 + tilt, yaw, 0);
        this.dummy.scale.setScalar(1.0);
        this.dummy.updateMatrix();
        this.clipboardMesh.setMatrixAt(clipboardSlot++, this.dummy.matrix);
      } else if (b.role === "shovel" && shovelSlot < MAX_BUILDERS) {
        const scoop = Math.sin(t * 3.2 + ph);
        this.dummy.position.set(
          wx + handRightX * 0.6 + sin * (0.26 + scoop * 0.08),
          wy + 0.96 + scoop * 0.12,
          wz + handRightZ * 0.6 + cos * (0.26 + scoop * 0.08),
        );
        this.dummy.rotation.order = "YXZ";
        this.dummy.rotation.set(0.25 - scoop * 0.45, yaw, 0.06);
        this.dummy.scale.setScalar(1.0);
        this.dummy.updateMatrix();
        this.shovelMesh.setMatrixAt(shovelSlot++, this.dummy.matrix);
      }
    }

    if (this.extPeopleReady) {
      for (const [key, mesh] of this.extBuilderMeshes) {
        mesh.count = builderSlots.get(key) ?? 0;
        uploadUsed(mesh.instanceMatrix, mesh.count);
      }
    } else {
      this.fallbackBuilderMesh.count = fallbackBuilderSlot;
      uploadUsed(this.fallbackBuilderMesh.instanceMatrix, this.fallbackBuilderMesh.count);
    }

    this.helmetMesh.count = this.builders.length;
    uploadUsed(this.helmetMesh.instanceMatrix, this.helmetMesh.count);
    if (this.helmetMesh.instanceColor) uploadUsed(this.helmetMesh.instanceColor, this.helmetMesh.count);
    this.hammerMesh.count = hammerSlot;
    uploadUsed(this.hammerMesh.instanceMatrix, this.hammerMesh.count);
    this.sawMesh.count = sawSlot;
    uploadUsed(this.sawMesh.instanceMatrix, this.sawMesh.count);
    this.clipboardMesh.count = clipboardSlot;
    uploadUsed(this.clipboardMesh.instanceMatrix, this.clipboardMesh.count);
    this.shovelMesh.count = shovelSlot;
    uploadUsed(this.shovelMesh.instanceMatrix, this.shovelMesh.count);

    // 3. Expanding water ripples on active swimming pools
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
    uploadUsed(this.rippleMesh.instanceMatrix, this.rippleMesh.count);

    // 4. Grill embers & smoke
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
    uploadUsed(this.emberMesh.instanceMatrix, this.emberMesh.count);
    if (this.emberMesh.instanceColor) uploadUsed(this.emberMesh.instanceColor, this.emberMesh.count);
    this.smokeMesh.count = puffIdx;
    uploadUsed(this.smokeMesh.instanceMatrix, this.smokeMesh.count);
    if (this.smokeMesh.instanceColor) uploadUsed(this.smokeMesh.instanceColor, this.smokeMesh.count);
  }

  pick(camera: THREE.Camera, ndcX: number, ndcY: number, isTouch = false, _aspect = 1): { person: BackyardPerson; distance: number } | null {
    this.pickNdc.set(ndcX, ndcY);
    this.pickRay.setFromCamera(this.pickNdc, camera);
    const ray = this.pickRay.ray;
    let best: BackyardPerson | null = null;
    let bestDist = Infinity;
    for (const p of this.activePeople) {
      const s = p.child ? 0.72 : 1.0;
      const halfW = (isTouch ? 0.42 : 0.28) * s;
      const height = p.kind === "pool_swim" ? 0.65 * s : p.kind === "pool_lounge" ? 0.75 * s : 1.56 * s;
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
    this.fallbackPeopleMesh.geometry.dispose();
    (this.fallbackPeopleMesh.material as THREE.Material).dispose();
    this.fallbackBuilderMesh.geometry.dispose();
    this.helmetMesh.geometry.dispose();
    (this.helmetMesh.material as THREE.Material).dispose();
    this.hammerMesh.geometry.dispose();
    this.sawMesh.geometry.dispose();
    this.clipboardMesh.geometry.dispose();
    this.shovelMesh.geometry.dispose();
    (this.fallbackBuilderMesh.material as THREE.Material).dispose();
    this.emberMesh.geometry.dispose();
    (this.emberMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.rippleMesh.geometry.dispose();
    (this.rippleMesh.material as THREE.Material).dispose();
    for (const m of this.extResidentIdle) m.dispose();
    for (const m of this.extResidentSit) m.dispose();
    for (const m of this.extBuilderMeshes.values()) m.dispose();
  }
}

// Keep unused import lint quiet if personFrameKey is used by future poses
void personFrameKey;
