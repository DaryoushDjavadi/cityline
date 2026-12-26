/**
 * Zoo animals, safari jeeps and fence visitors in the city view.
 * Everything is ONE BatchedMesh (one draw call): per species a body and a pattern-overlay
 * geometry, a block geometry for the far LOD, the jeep and visitor bodies/heads.
 * Instances are pooled per geometry; unused ones are hidden.
 */
import * as THREE from "three";
import {
  DIRS,
  SPECIES,
  cellCoords,
  cellToWorld,
  growthScale,
  habitatTypeOf,
  inBounds,
  cellIndex,
  isRoad,
  speciesInfo,
  isBigTierpark,
  tierparkRoadSide,
  type Animal,
  type CityState,
  type ZooState,
  TIERPARK_KIND,
} from "../../../shared/src/index.ts";
import { ANIMAL_ANIM_POSES, animalGeometry, animalPatternGeometry, animalPoseGeometry, buildJeepGeometry, coatTint, patternColor, type AnimalAnimPose } from "./zooModels.ts";
import { buildPersonModels, compose } from "./models.ts";
import { rangerFigureParts, type RangerPose } from "./staffFigure.ts";
import { externalPeopleReady, externalPersonGeometry, externalPersonPoseKeys, personVariantIndex, walkCycleDistance } from "./externalModels.ts";
import { wanderPose, type Pose } from "./zooMotion.ts";
import { rng, setWindTime, swayMaterial, tuftGeometry, type DecorType } from "./zooDecor.ts";
import { gfxProfile, loadGfxPreset } from "./quality.ts";


const SPECIES_CAP = 32;
const LOD_CAP = 80;
const JEEP_CAP = 24;
const VISITOR_CAP = 120;
/** Zoo-Pfleger: uniform look, seconds walking, then seconds tending at the bowls. */
const KEEPER_VARIANT = 3;
/** Safari jeeps in the habitats (removed in 0.137 on request). */
const SAFARI_JEEPS = false as boolean;
const KEEPER_WALK = 7;
const KEEPER_TEND = 3.4;
/** Beyond this camera distance animals are drawn as simple blocks. */
export const ZOO_LOD_DISTANCE = 120;
const INNER = 3.05;
const TRACK = 3.9;
const CLOTHES = [0x3d88c8, 0xe24a32, 0xf0b43c, 0x3d8a4a, 0xa85a8a, 0xf2efe8, 0x2a3e5c, 0xe98a5a];

export interface ZooSite {
  cell: number;
  type: string;
  x: number;
  y: number;
  z: number;
  animals: Animal[];
  /** Outward unit vectors toward neighbouring roads (visitor spots). */
  roads: { dx: number; dz: number }[];
  /** Tierpark gate in the city: only a queue of visitors, no animals or grass. */
  crowdOnly?: boolean;
  /** Distance from the site centre to the visitors' spot on the road side (default 5.25). */
  reach?: number;
  /** Park level: a keeper walks the habitat and refills the bowls. */
  keeper?: boolean;
}
export type Reaction = "pet" | "play" | "feed" | "vet";
type Site = ZooSite;

const GRASS_SITES = 48;
const OUTSIDE_GRASS: Record<DecorType, { colors: number[]; height: [number, number]; density: number }> = {
  savanne: { colors: [0xd8c070, 0xc8ac5c, 0xb8a050], height: [0.45, 0.75], density: 1 },
  wald: { colors: [0x4f8e3c, 0x5c9c44, 0x6aa84c], height: [0.35, 0.6], density: 0.8 },
  wasser: { colors: [0x6aa84a, 0x5c9c42, 0x78b454], height: [0.35, 0.6], density: 0.7 },
  polar: { colors: [0xc0b894, 0xd0c8a8], height: [0.25, 0.4], density: 0.25 },
  wiese: { colors: [0x6cb84a, 0x7cc858, 0x88cc60], height: [0.3, 0.5], density: 1 },
};

/** Gleiche Form bis auf kaum sichtbare Abweichungen (unter 4 cm). */
function sameShape(a: THREE.BufferGeometry, b: THREE.BufferGeometry): boolean {
  const p = a.getAttribute("position");
  const q = b.getAttribute("position");
  if (p.count !== q.count) return false;
  for (let i = 0; i < p.count; i += 1) {
    if (Math.abs(p.getX(i) - q.getX(i)) + Math.abs(p.getY(i) - q.getY(i)) + Math.abs(p.getZ(i) - q.getZ(i)) > 0.04) return false;
  }
  return true;
}

export class ZooLayer {
  private readonly batch: THREE.BatchedMesh;
  private readonly geo = new Map<string, number>();
  private readonly pools = new Map<number, number[]>();
  private readonly used = new Map<number, number>();
  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private sites: Site[] = [];
  /** 0.138: per-frame scratch and the mothers-first order per animal list (sorted once, not every frame). */
  private readonly localScratch = new Map<number, Pose>();
  private readonly orderedBySite = new WeakMap<readonly Site["animals"][number][], Site["animals"][number][]>();
  private visitors = 0;
  /** City view: people queue at the Tierpark gate. Park view: real visitors walk the paths instead. */
  private fenceCrowd = true;
  private tick = 0;
  private counts = { jeeps: 0, visitors: 0 };
  private readonly camera = new THREE.Vector3(0, 1e4, 0);
  /** Latest pose per animal id (world coordinates), for picking and tests. */
  readonly poses = new Map<number, { x: number; y: number; z: number; far: boolean; heading: number; height: number }>();
  /** Selected animal stands still (for petting) at the pose it had when picked. */
  private holdId = -1;
  private held: Pose | null = null;
  private readonly reactions = new Map<number, { kind: Reaction; start: number }>();
  private now = 0;

  /** Wind-swayed grass tufts inside every habitat (one instanced draw call). */
  private readonly grass: THREE.InstancedMesh;
  private grassKey = "";
  private readonly grassPer: number;

  private readonly scene: THREE.Scene;
  private externalVisitors = false;
  private visitorVariants = 1;

  constructor(scene: THREE.Scene, grassPer?: number) {
    this.scene = scene;
    this.grassPer = grassPer ?? (gfxProfile(loadGfxPreset(), window.devicePixelRatio || 1).level === "low" ? 28 : 90);
    this.grass = new THREE.InstancedMesh(tuftGeometry(6, 9), swayMaterial(0.8), GRASS_SITES * this.grassPer);
    this.grass.count = 0;
    this.grass.frustumCulled = false;
    this.grass.receiveShadow = true;
    scene.add(this.grass);
    const block = new THREE.BoxGeometry(1, 1, 1);
    block.translate(0, 0.5, 0);
    block.deleteAttribute("uv");
    block.setAttribute("color", new THREE.BufferAttribute(new Float32Array(block.getAttribute("position").count * 3).fill(1), 3));
    const person = buildPersonModels().find((model) => model.key === "idle")!;
    this.externalVisitors = externalPeopleReady();
    const entries: [string, THREE.BufferGeometry][] = [["block", block], ["jeep", buildJeepGeometry()]];
    if (this.externalVisitors) {
      const stub = new THREE.BoxGeometry(0.01, 0.01, 0.01);
      stub.setAttribute("color", new THREE.BufferAttribute(new Float32Array(stub.getAttribute("position").count * 3).fill(1), 3));
      let variants = 0;
      const walkPoses = externalPersonPoseKeys().filter((k) => k.startsWith("walk"));
      for (let v = 0; v < 8; v += 1) {
        const geo = externalPersonGeometry("idle", v);
        if (!geo) continue;
        entries.push(["visitorBody" + v, geo]);
        for (const wp of walkPoses) {
          const wgeo = externalPersonGeometry(wp, v);
          if (wgeo) entries.push(["visitorWalk" + v + ":" + wp, wgeo]);
        }
        variants += 1;
      }
      this.visitorVariants = Math.max(1, variants);
      entries.push(["visitorBody", externalPersonGeometry("idle", 0) ?? person.body], ["visitorHead", stub]);
      // 0.137: Zoo-Pfleger get their own baked walk / idle / feeding frames (one uniform variant).
      for (const pose of externalPersonPoseKeys()) {
        const geo = externalPersonGeometry(pose, KEEPER_VARIANT);
        if (geo) entries.push([`keeper:${pose}`, geo]);
      }
    } else {
      entries.push(["visitorBody", person.body], ["visitorHead", person.head]);
      // Low-poly fallback: two-frame stride for keepers and Erlebnispark gate visitors.
      for (const model of buildPersonModels()) {
        if (model.key === "walkL" || model.key === "walkR") {
          entries.push(["keeperBody:" + model.key, model.body], ["keeperHead:" + model.key, model.head]);
          entries.push(["visitorBody:" + model.key, model.body], ["visitorHead:" + model.key, model.head]);
        }
      }
    }
    // 0.165: Dedicated unmistakable Park Ranger (wide-brimmed safari hat, khaki/olive uniform, backpack, feed bucket & clipboard).
    for (const pose of ["idle", "walkL", "walkR", "stepL", "stepR", "tend", "tend2"] as RangerPose[]) {
      entries.push([`ranger:${pose}`, compose(rangerFigureParts(pose))]);
    }
    for (const species of SPECIES) {
      for (const pose of ANIMAL_ANIM_POSES) {
        entries.push([species.id + ":body:" + pose, animalPoseGeometry(species.id, pose)]);
        entries.push([species.id + ":pattern:" + pose, animalPatternGeometry(species.id, pose)]);
      }
    }
    // Viele Muster sehen in mehreren Posen gleich aus: nur einmal hochladen und den Schlüssel umlenken.
    const aliases: [string, string][] = [];
    const patterns: [string, THREE.BufferGeometry][] = [];
    const unique = entries.filter(([key, geometry]) => {
      if (!key.includes(":pattern:")) return true;
      const species = key.slice(0, key.indexOf(":") + 1);
      const same = patterns.find(([other, g]) => other.startsWith(species) && sameShape(g, geometry));
      if (same) aliases.push([key, same[0]]);
      else patterns.push([key, geometry]);
      return !same;
    });
    let vertices = 0;
    let indices = 0;
    for (const [, geometry] of unique) {
      vertices += geometry.getAttribute("position").count;
      indices += geometry.getIndex()?.count ?? geometry.getAttribute("position").count;
    }
    // Jede Pose ist eine eigene Geometrie mit eigenem Instanz-Vorrat (Körper und Muster).
    const instances = SPECIES_CAP * 2 * ANIMAL_ANIM_POSES.length + LOD_CAP + JEEP_CAP + VISITOR_CAP * 2 + 64;
    this.batch = new THREE.BatchedMesh(instances, vertices, indices, this.material);
    this.batch.sortObjects = false;
    this.batch.perObjectFrustumCulled = true;
    this.batch.frustumCulled = false;
    this.batch.castShadow = false;
    this.batch.receiveShadow = false;
    this.batch.visible = false;
    for (const [key, geometry] of unique) this.geo.set(key, this.batch.addGeometry(geometry));
    for (const [key, original] of aliases) this.geo.set(key, this.geo.get(original)!);
    scene.add(this.batch);
  }

  /** Remove GPU objects (city view recreates this layer after external models load). */
  dispose(): void {
    this.scene.remove(this.batch, this.grass);
    this.batch.dispose();
    this.grass.dispose();
    this.material.dispose();
    this.geo.clear();
    this.pools.clear();
    this.used.clear();
    this.poses.clear();
  }

  /** Next free instance of a geometry (pooled; grows on demand). */
  private take(key: string): number | null {
    const id = this.geo.get(key);
    if (id === undefined) return null;
    let pool = this.pools.get(id);
    if (!pool) {
      pool = [];
      this.pools.set(id, pool);
    }
    const n = this.used.get(id) ?? 0;
    if (n >= pool.length) {
      if (this.batch.instanceCount >= this.batch.maxInstanceCount) return null;
      pool.push(this.batch.addInstance(id));
    }
    this.used.set(id, n + 1);
    const instance = pool[n];
    this.batch.setVisibleAt(instance, true);
    return instance;
  }

  private place(key: string, color: THREE.Color): void {
    const instance = this.take(key);
    if (instance === null) return;
    this.dummy.updateMatrix();
    this.batch.setMatrixAt(instance, this.dummy.matrix);
    this.batch.setColorAt(instance, color);
  }

  /** Rebuild the habitat list after a state change. */
  sync(city: CityState, heightOf: (index: number) => number): void {
    const zoo: ZooState | undefined = city.progress?.zoo;
    this.tick = city.tick;
    this.visitors = zoo?.visitors ?? 0;
    this.sites = [];
    if (!zoo) return;
    // Habitats live in the Tierpark level now; the city shows the gate with a queue of visitors.
    if (zoo.gate >= 0 && city.services[zoo.gate] === TIERPARK_KIND) {
      const { x, y } = cellCoords(city, zoo.gate);
      const world = cellToWorld(city, x, y);
      const roads: { dx: number; dz: number }[] = [];
      for (const dir of DIRS) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (inBounds(city, nx, ny) && isRoad(city, cellIndex(city, nx, ny))) roads.push({ dx: dir.dx, dz: dir.dy });
      }
      // The large lot: visitors wait on the pavement in front of the gate (the road side of the 3×3 lot).
      const big = isBigTierpark(city, zoo.gate);
      const side = big ? tierparkRoadSide(city, zoo.gate) : null;
      this.sites.push({ cell: zoo.gate, type: "wiese", x: world.x, y: heightOf(zoo.gate), z: world.z, animals: [], roads: side ? [{ dx: side.dx, dz: side.dy }] : roads.slice(0, 1), crowdOnly: true, reach: big ? 15.9 : 5.25 });
    }
    for (const habitat of zoo.habitats) {
      if (!habitatTypeOf(city.services[habitat.cell])) continue;
      const { x, y } = cellCoords(city, habitat.cell);
      const world = cellToWorld(city, x, y);
      const roads: { dx: number; dz: number }[] = [];
      for (const dir of DIRS) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (inBounds(city, nx, ny) && isRoad(city, cellIndex(city, nx, ny))) roads.push({ dx: dir.dx, dz: dir.dy });
      }
      this.sites.push({
        cell: habitat.cell,
        type: habitat.type,
        x: world.x,
        y: heightOf(habitat.cell),
        z: world.z,
        animals: zoo.animals.filter((animal) => animal.cell === habitat.cell),
        roads,
      });
    }
    this.plantGrass();
  }

  /** Park level: habitats placed by the park view (world coordinates of their centres). */
  setSites(sites: ZooSite[], tick: number, visitors: number): void {
    this.sites = sites;
    this.tick = tick;
    this.visitors = visitors;
    this.fenceCrowd = false;
    // The park dresses habitats itself (HabitatDressing): no extra tufts here.
    this.grass.count = 0;
    this.grassKey = "";
  }

  /** Keep one animal still (selected in the park); −1 lets it wander again. */
  hold(id: number): void {
    if (id === this.holdId) return;
    this.holdId = id;
    this.held = null;
  }

  /** Little hop / spin / squash when the animal is petted, played with, fed or treated. */
  react(id: number, kind: Reaction): void {
    this.reactions.set(id, { kind, start: this.now });
  }

  /** Re-scatter grass only when the set of habitats (or their height) changed. */
  private plantGrass(): void {
    const key = this.sites.map((site) => `${site.cell}:${site.type}:${site.y.toFixed(2)}`).join("|");
    if (key === this.grassKey) return;
    this.grassKey = key;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    let n = 0;
    for (const site of this.sites.filter((entry) => !entry.crowdOnly).slice(0, GRASS_SITES)) {
      const random = rng(site.cell * 31 + 7);
      const look = OUTSIDE_GRASS[site.type as DecorType];
      const want = Math.round(this.grassPer * look.density);
      for (let k = 0, tries = 0; k < want && tries < want * 5; tries += 1) {
        // inside the safari track, plus a band along the fence
        const band = random() < 0.3;
        let x: number;
        let z: number;
        if (band) {
          const t = (random() * 2 - 1) * 4.3;
          const d = 4.1 + random() * 0.35;
          const side = Math.floor(random() * 4);
          [x, z] = side === 0 ? [t, -d] : side === 1 ? [t, d] : side === 2 ? [-d, t] : [d, t];
        } else {
          x = (random() * 2 - 1) * 3.3;
          z = (random() * 2 - 1) * 3.3;
        }
        if (site.type === "wasser" && Math.abs(x - 0.2) < 2.95 && Math.abs(z - 0.1) < 2.65) continue;
        if (site.type === "polar" && Math.abs(x + 0.6) < 2.35 && Math.abs(z - 0.6) < 1.95) continue;
        const h = look.height[0] + random() * (look.height[1] - look.height[0]);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, random() * Math.PI * 2);
        s.set(h * (0.9 + random() * 0.4), h, h * (0.9 + random() * 0.4));
        p.set(site.x + x, site.y + 0.24, site.z + z);
        this.grass.setMatrixAt(n, m.compose(p, q, s));
        this.grass.setColorAt(n, c.setHex(look.colors[Math.floor(random() * look.colors.length)]).multiplyScalar(0.9 + random() * 0.2));
        n += 1;
        k += 1;
      }
    }
    this.grass.count = n;
    this.grass.instanceMatrix.needsUpdate = true;
    if (this.grass.instanceColor) this.grass.instanceColor.needsUpdate = true;
  }

  setCamera(position: THREE.Vector3): void {
    this.camera.copy(position);
  }

  update(time: number): void {
    this.now = time;
    setWindTime(time);
    this.used.clear();
    this.poses.clear();
    let jeeps = 0;
    let people = 0;
    const populated = this.sites.filter((site) => site.animals.length > 0).length;
    for (const site of this.sites) {
      const local = this.localScratch;
      local.clear();
      // mothers first so the young can follow (0.138: sorted once per state update, not every frame)
      let ordered = this.orderedBySite.get(site.animals);
      if (!ordered) {
        ordered = [...site.animals].sort((a, b) => Number(a.mother !== undefined) - Number(b.mother !== undefined) || a.id - b.id);
        this.orderedBySite.set(site.animals, ordered);
      }
      for (const animal of ordered) {
        const info = speciesInfo(animal.species);
        if (!info) continue;
        const scale = growthScale(animal, this.tick);
        const geo = animalGeometry(animal.species);
        const radius = Math.max(0.4, INNER - (geo.model.lod[2] * scale) / 2);
        const young = scale < animal.genes.size * 0.95;
        const mother = young && animal.mother !== undefined ? local.get(animal.mother) : undefined;
        let pose = wanderPose(animal, time, radius, scale, mother);
        if (animal.id === this.holdId) {
          // Stand still where it was picked, head slightly bobbing.
          if (!this.held) this.held = { ...pose, y: 0, roll: 0 };
          pose = { ...this.held, y: 0, roll: 0, heading: this.held.heading + Math.sin(time * 0.8) * 0.12 };
        } else {
          // 0.165: Gentle herd separation so habitat animals don't walk through each other, strictly inside fence bounds.
          let sepX = 0;
          let sepZ = 0;
          const minGap = Math.max(0.65, geo.model.lod[0] * scale * 1.15);
          for (const [otherId, other] of local) {
            if (otherId === animal.id || otherId === animal.mother) continue;
            const ox = pose.x - other.x;
            const oz = pose.z - other.z;
            const d2 = ox * ox + oz * oz;
            if (d2 >= minGap * minGap || d2 < 1e-5) continue;
            const d = Math.sqrt(d2);
            const push = (minGap - d) * 0.55;
            sepX += (ox / d) * push;
            sepZ += (oz / d) * push;
          }
          if (sepX !== 0 || sepZ !== 0) {
            pose = {
              ...pose,
              x: Math.max(-radius * 0.94, Math.min(radius * 0.94, pose.x + sepX)),
              z: Math.max(-radius * 0.94, Math.min(radius * 0.94, pose.z + sepZ)),
            };
          }
        }
        local.set(animal.id, pose);
        let reactY = 0;
        let spin = 0;
        let squash = 1;
        const reaction = this.reactions.get(animal.id);
        if (reaction) {
          const t = time - reaction.start;
          if (t > 1.4 || t < 0) this.reactions.delete(animal.id);
          else if (reaction.kind === "play") spin = Math.min(1, t / 0.9) * Math.PI * 2;
          else if (reaction.kind === "feed") squash = 1 - Math.sin(Math.min(1, t / 0.5) * Math.PI) * 0.18 * Math.max(0, 1 - t);
          else reactY = Math.max(0, Math.sin(t * 7)) * 0.28 * scale * Math.max(0, 1 - t / 1.4);
        }
        const wx = site.x + pose.x;
        const wz = site.z + pose.z;
        const wy = site.y + 0.25 + (pose.action === "sleep" ? 0 : pose.y) + reactY;
        const dx = wx - this.camera.x;
        const dy = wy - this.camera.y;
        const dz = wz - this.camera.z;
        const far = dx * dx + dy * dy + dz * dz > ZOO_LOD_DISTANCE * ZOO_LOD_DISTANCE;
        this.poses.set(animal.id, { x: wx, y: wy, z: wz, far, heading: pose.heading, height: geo.model.lod[1] * scale });
        this.dummy.position.set(wx, wy, wz);
        if (far) {
          const [w, h, l] = geo.model.lod;
          this.dummy.rotation.set(0, pose.heading, 0);
          this.dummy.scale.set(w * scale * 0.8, h * scale * 0.75, l * scale * 0.8);
          this.place("block", this.color.setHex(info.color).multiply(coatTint(animal.genes.hue)));
          continue;
        }
        // 0.137: pitch (eating / drinking) tilts along the animal's own axis.
        this.dummy.rotation.order = "YXZ";
        // Fressen und Schlafen stecken in den Modell-Posen, dort nicht zusätzlich kippen.
        this.dummy.rotation.set(pose.action ? 0 : (pose.pitch ?? 0), pose.heading + spin, pose.action === "sleep" ? 0 : pose.roll);
        const breath = pose.breath ?? 1;
        this.dummy.scale.set(scale * (2 - squash) * (2 - breath * 0.5 - 0.5), scale * squash * breath, scale * (2 - squash));
        let animPose: AnimalAnimPose;
        if (pose.action === "sleep") {
          animPose = Math.sin(time * 1.7 + animal.id) > 0 ? "sleep1" : "sleep0";
        } else if (pose.action === "eat") {
          animPose = (["eat0", "eat1", "eat2", "eat1"] as const)[Math.floor(time * 3.5 + animal.id) % 4]!;
        } else if (animal.id === this.holdId || (pose.moving ?? 0) < 0.22) {
          animPose = (["idle0", "idle1", "idle0", "idle2"] as const)[Math.floor(time * 0.7 + animal.id * 2.17) % 4]!;
        } else {
          const step = ((Math.floor(((pose.gaitPhase ?? time * 5) * 3) / Math.PI) % 6) + 6) % 6;
          animPose = `walk${step}` as AnimalAnimPose;
        }
        this.place(animal.species + ":body:" + animPose, coatTint(animal.genes.hue, this.color));
        this.place(animal.species + ":pattern:" + animPose, patternColor(info.color, geo.model, animal.genes.hue, animal.genes.pattern, this.color));
      }
      if (site.keeper && !this.fenceCrowd && people < VISITOR_CAP) {
        // 0.167: Ranger patrols outside on park paths ~70% of the time and only enters the habitat
        // periodically (~14 s every ~46 s) to feed and check on the animals.
        const seed = (site.cell * 1664525 + 1013904223) >>> 0;
        const walkDur = KEEPER_WALK + ((seed % 5) - 2) * 0.65;
        const tendDur = KEEPER_TEND + (((seed >> 4) % 5) - 2) * 0.35;
        const visitDur = walkDur + tendDur;
        const patrolCycle = visitDur + 32;
        const localT = time + (seed % 97) * 0.37;
        const lap = Math.floor(localT / patrolCycle);
        const inCycle = localT - lap * patrolCycle;
        if (inCycle < visitDur) {
        const walking = inCycle < walkDur;
        const walked = lap * walkDur + Math.min(inCycle, walkDur);
        const dir = (seed & 1) === 0 ? 1 : -1;
        const a = walked * 0.21 * dir + (seed % 628) / 100;
        const r = 1.95 + Math.sin(walked * 0.17 + site.cell) * 0.72;
        const kx = site.x + Math.cos(a) * r;
        const kz = site.z + Math.sin(a) * r;
        const tend = walking ? 0 : Math.min(1, (inCycle - walkDur) / 0.55) * Math.min(1, (visitDur - inCycle) / 0.55);
        const travelHeading = Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir);
        const faceIn = Math.atan2(site.x - kx, site.z - kz);
        let turn = faceIn - travelHeading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const tendT = inCycle - walkDur;
        const inspecting = !walking && tendT >= tendDur * 0.55;
        const scanYaw = inspecting ? Math.sin(localT * 1.45 + site.cell) * 0.52 : 0;
        const heading = travelHeading + turn * tend + scanYaw;
        const stride = (walked * 0.21 * r) / walkCycleDistance(0.92);
        const bob = walking ? Math.abs(Math.sin(stride * Math.PI * 2)) * 0.045 : Math.sin(localT * 2.1) * 0.01;
        const pitch = !walking && !inspecting ? (0.14 + Math.sin(localT * 4.2) * 0.07) * tend : 0;
        const roll = walking ? Math.sin(stride * Math.PI * 2) * 0.045 : Math.sin(localT * 1.2) * 0.02;
        this.dummy.position.set(kx, site.y + 0.27 + bob, kz);
        this.dummy.rotation.order = "YXZ";
        this.dummy.rotation.set(pitch, heading, roll);
        this.dummy.scale.setScalar(0.96);
        const pose: RangerPose = walking
          ? (["walkL", "stepL", "idle", "walkR", "stepR", "idle"] as const)[Math.floor((stride % 1) * 6) % 6]!
          : inspecting
            ? "idle"
            : Math.sin(localT * 6) > 0 ? "tend2" : "tend";
        this.place(`ranger:${pose}`, this.color.setHex(0xffffff));
        }
        people += 1;
      }
      if (site.animals.length === 0 && !site.crowdOnly) continue;
      if (site.crowdOnly && this.visitors <= 0) continue;
      // Safari jeep on the inner track (not in the petting meadow).
      // 0.137: no more safari jeeps driving through the habitats.
      if (SAFARI_JEEPS && !site.crowdOnly && site.type !== "wiese" && jeeps < JEEP_CAP) {
        const perimeter = TRACK * 8;
        const s = ((time * 1.4 + site.cell * 3.7) % perimeter + perimeter) % perimeter;
        const side = Math.floor(s / (TRACK * 2));
        const along = (s % (TRACK * 2)) - TRACK;
        const [px, pz, heading] =
          side === 0 ? [along, -TRACK, Math.PI / 2] : side === 1 ? [TRACK, along, 0] : side === 2 ? [-along, TRACK, -Math.PI / 2] : [-TRACK, -along, Math.PI];
        this.dummy.position.set(site.x + px, site.y + 0.25 + Math.abs(Math.sin(time * 9 + site.cell)) * 0.03, site.z + pz);
        this.dummy.rotation.set(0, heading, 0);
        this.dummy.scale.setScalar(0.85);
        this.place("jeep", this.color.setHex(0xffffff));
        jeeps += 1;
      }
      // 0.173: Lively Erlebnispark & habitat visitors — walking in/out of the gate, strolling the forecourt,
      // and chatting in small relaxed groups instead of standing in a stiff line on the curb.
      if (!this.fenceCrowd) continue;
      const share = site.crowdOnly ? this.visitors : this.visitors / Math.max(1, populated);
      const crowd = site.crowdOnly
        ? Math.max(3, Math.min(10, Math.round(share / 3) + 2))
        : Math.max(1, Math.min(6, Math.round(share / 5)));
      const walkKeys = this.externalVisitors ? externalPersonPoseKeys().filter((pk) => pk.startsWith("walk")) : [];
      const placeVisitor = (vx: number, vz: number, heading: number, walking: boolean, phase: number, variantIdx: number) => {
        const bob = walking ? Math.abs(Math.sin(phase * 2)) * 0.045 : Math.sin(phase * 0.8) * 0.008;
        this.dummy.position.set(vx, site.y + 0.12 + bob, vz);
        this.dummy.rotation.order = "YXZ";
        this.dummy.rotation.set(walking ? 0.03 : 0, heading, walking ? Math.sin(phase) * 0.025 : 0);
        this.dummy.scale.setScalar(0.92);
        if (this.externalVisitors) {
          const v = variantIdx % this.visitorVariants;
          let key = "visitorBody" + v;
          if (walking && walkKeys.length > 0) {
            const wi = ((Math.floor((phase / Math.PI) * walkKeys.length) % walkKeys.length) + walkKeys.length) % walkKeys.length;
            const wk = "visitorWalk" + v + ":" + walkKeys[wi];
            if (this.geo.has(wk)) key = wk;
          }
          this.place(this.geo.has(key) ? key : "visitorBody", this.color.setHex(0xffffff));
        } else {
          const strideKey = walking ? (Math.sin(phase) >= 0 ? "walkL" : "walkR") : "";
          const bodyKey = strideKey && this.geo.has("visitorBody:" + strideKey) ? "visitorBody:" + strideKey : "visitorBody";
          const headKey = strideKey && this.geo.has("visitorHead:" + strideKey) ? "visitorHead:" + strideKey : "visitorHead";
          this.place(bodyKey, this.color.setHex(CLOTHES[variantIdx % CLOTHES.length]!));
          this.place(headKey, this.color.setHex(0xf0c9a0));
        }
      };

      for (let k = 0; k < crowd && site.roads.length > 0 && people < VISITOR_CAP; k += 1) {
        const road = site.roads[k % site.roads.length]!;
        // Unit vectors: outward = (road.dx, road.dz), along sidewalk = (-road.dz, road.dx)
        const ox = road.dx;
        const oz = road.dz;
        const tx = -road.dz;
        const tz = road.dx;
        const reach = site.reach ?? 5.25;
        const variantIdx = personVariantIndex(site.cell * 17 + k);
        const seed = ((site.cell * 31 + k * 97) >>> 0);

        if (site.crowdOnly) {
          const role = k % 5;
          if (role === 0 || role === 1) {
            // Entering / exiting walkers: walk along the sidewalk, curve into the park gate plaza, and back out
            const speed = 0.14 + ((seed % 7) * 0.015);
            const u = (((time * speed + (seed % 100) * 0.01) % 1) + 1) % 1;
            const goingIn = role === 0;
            const p = goingIn ? u : 1 - u;
            const sideSign = (seed & 1) === 0 ? 1 : -1;
            // Smooth L-curve from sidewalk (out = reach - 0.1, along = ±5.5) into gate (out = reach - 4.2, along = ±0.7)
            const along0 = sideSign * (2.6 + (seed % 5) * 0.85);
            const along1 = sideSign * (0.35 + (seed % 3) * 0.45);
            const out0 = reach - 0.15;
            const out1 = reach - 4.15;
            const ease = p * p * (3 - 2 * p);
            const along = along0 + (along1 - along0) * ease;
            const out = out0 + (out1 - out0) * Math.pow(p, 1.35);
            const p2 = Math.min(1, Math.max(0, p + (goingIn ? 0.02 : -0.02)));
            const ease2 = p2 * p2 * (3 - 2 * p2);
            const alongNext = along0 + (along1 - along0) * ease2;
            const outNext = out0 + (out1 - out0) * Math.pow(p2, 1.35);
            const px = ox * out + tx * along;
            const pz = oz * out + tz * along;
            const vx = ox * (outNext - out) + tx * (alongNext - along);
            const vz = oz * (outNext - out) + tz * (alongNext - along);
            const heading = Math.atan2(vx, vz);
            placeVisitor(site.x + px, site.z + pz, heading, true, time * 5.8 + k * 1.9, variantIdx);
          } else if (role === 2) {
            // Forecourt stroller: leisurely figure-8 stroll in front of the park entrance with brief pauses
            const ph = time * 0.36 + k * 2.1 + (seed % 11) * 0.3;
            const pause = Math.sin(ph * 0.7) > 0.72;
            const along = Math.sin(ph) * 3.6;
            const out = reach - 1.75 + Math.sin(ph * 2) * 0.95;
            const dAlong = Math.cos(ph) * 3.6 * 0.36;
            const dOut = Math.cos(ph * 2) * 0.95 * 0.72;
            const px = ox * out + tx * along;
            const pz = oz * out + tz * along;
            const vx = ox * dOut + tx * dAlong;
            const vz = oz * dOut + tz * dAlong;
            const lookGate = Math.atan2(-ox, -oz) + Math.sin(time * 0.9 + k) * 0.35;
            const heading = pause ? lookGate : Math.atan2(vx, vz);
            placeVisitor(site.x + px, site.z + pz, heading, !pause, time * 5.2 + k * 1.3, variantIdx);
          } else {
            // Casual chat pair (role 3 & role 4 form a relaxed pair facing each other on the plaza!)
            const pairIdx = Math.floor(k / 5);
            const member = role === 3 ? -1 : 1;
            const clusterSide = (pairIdx % 2 === 0 ? 1 : -1) * (2.4 + (pairIdx % 3) * 1.4);
            const clusterOut = reach - 1.35 - (pairIdx % 2) * 1.15;
            const pairAngle = 0.35 + pairIdx * 0.9;
            const sep = 0.56;
            const along = clusterSide + Math.cos(pairAngle) * sep * member;
            const out = clusterOut + Math.sin(pairAngle) * sep * member;
            const pAlong = clusterSide - Math.cos(pairAngle) * sep * member;
            const pOut = clusterOut - Math.sin(pairAngle) * sep * member;
            const px = ox * out + tx * along;
            const pz = oz * out + tz * along;
            const toPartnerX = ox * (pOut - out) + tx * (pAlong - along);
            const toPartnerZ = oz * (pOut - out) + tz * (pAlong - along);
            const chatYaw = Math.atan2(toPartnerX, toPartnerZ) + Math.sin(time * 1.15 + k * 2.3) * 0.24;
            placeVisitor(site.x + px, site.z + pz, chatYaw, false, time * 1.8 + k * 1.7, variantIdx);
          }
        } else {
          // Habitat fence visitors: staggered depths, gentle strolls and varied head turns
          const spread = ((k * 2.3 + site.cell * 0.7) % 6) - 3;
          const walkWave = Math.sin(time * 0.55 + k * 1.7 + site.cell);
          const sway = walkWave * 0.75;
          const depthOff = (k % 2 === 0 ? 0.1 : -0.45);
          const px = ox * (reach + depthOff) + tx * (spread + sway);
          const pz = oz * (reach + depthOff) + tz * (spread + sway);
          const moving = Math.abs(Math.cos(time * 0.55 + k * 1.7 + site.cell)) > 0.45;
          const baseFace = Math.atan2(-ox, -oz);
          const heading = baseFace + Math.sin(time * 0.8 + k * 1.9) * 0.38;
          placeVisitor(site.x + px, site.z + pz, heading, moving, time * 4.8 + k * 1.5, variantIdx);
        }
        people += 1;
      }
    }
    let any = false;
    for (const [id, pool] of this.pools) {
      const n = this.used.get(id) ?? 0;
      if (n > 0) any = true;
      for (let i = n; i < pool.length; i += 1) this.batch.setVisibleAt(pool[i], false);
    }
    this.batch.visible = any;
    this.counts = { jeeps, visitors: people };
  }

  /** Counts for tests and the perf probe. */
  stats(): { animals: number; far: number; jeeps: number; visitors: number; meshes: number; grass: number } {
    let far = 0;
    for (const pose of this.poses.values()) if (pose.far) far += 1;
    return { animals: this.poses.size, far, jeeps: this.counts.jeeps, visitors: this.counts.visitors, meshes: (this.batch.visible ? 1 : 0) + (this.grass.count > 0 ? 1 : 0), grass: this.grass.count };
  }
}
