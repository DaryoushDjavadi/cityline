/**
 * Kenney (city + nature) and Quaternius (park animals) GLBs → vertex-colored BufferGeometry
 * for the existing InstancedMesh pipeline. Procedural models stay as fallback until these load.
 *
 * Assets live under /models/ (CC0). See /models/licenses/.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  bakeVisitorLooks,
  CHEER_FRAMES,
  JUMP_FRAMES,
  RUN_FRAMES,
  STAND_FRAMES,
  VISITOR_HEIGHT,
  VISITOR_LOOKS,
  VISITOR_POSE_KEYS,
  WALK_CYCLE_HEIGHT_RATIO,
  WALK_FRAMES,
} from "./visitorModels.ts";

export type ExternalKind = "building" | "tree" | "animal" | "car" | "park" | "coaster" | "person";

export interface ExternalSpec {
  /** Public URL under /models/… */
  url: string;
  kind: ExternalKind;
  /** World height to scale the model to (y extent after grounding). */
  height: number;
  /** If set, scale by the longer XZ side instead of height (cars on the road). */
  length?: number;
  /** Optional yaw so the "front" matches cityline (+z forward). */
  yaw?: number;
}

/** Kenney Mini Characters: fallback visitors when the Quaternius people fail to load (CC0). */
export const EXTERNAL_PERSON_URLS = [
  "/models/kenney/characters/character-male-a.glb",
  "/models/kenney/characters/character-male-b.glb",
  "/models/kenney/characters/character-male-c.glb",
  "/models/kenney/characters/character-male-d.glb",
  "/models/kenney/characters/character-female-a.glb",
  "/models/kenney/characters/character-female-b.glb",
  "/models/kenney/characters/character-female-c.glb",
  "/models/kenney/characters/character-female-d.glb",
] as const;

/**
 * Number of distinct visitor looks. Live binding: 12 with the Quaternius people, 8 if only the
 * Kenney fallback loaded (set once loadExternalModels() has finished).
 */
export let PERSON_VARIANT_COUNT = VISITOR_LOOKS.length;

type PeopleMode = "none" | "quaternius" | "kenney";
let peopleMode: PeopleMode = "none";

/** World distance one full walk cycle (two steps) covers for a person scaled to `scale` × VISITOR_HEIGHT. */
export function walkCycleDistance(scale = 1): number {
  return VISITOR_HEIGHT * WALK_CYCLE_HEIGHT_RATIO * scale;
}

const IDLE_PING_PONG = [0, 1, 2, 1];
// Interned frame keys: picking a frame must not allocate a string per person per frame.
const WALK_KEYS = Array.from({ length: WALK_FRAMES }, (_, i) => `walk${i}`);
const RUN_KEYS = Array.from({ length: RUN_FRAMES }, (_, i) => `run${i}`);
const IDLE_KEYS = IDLE_PING_PONG.map((i) => `idle${i}`);
const STAND_KEYS = IDLE_PING_PONG.map((i) => `stand${Math.min(STAND_FRAMES - 1, i)}`);
const CHEER_KEYS = Array.from({ length: CHEER_FRAMES }, (_, i) => `cheer${i}`);
const JUMP_KEYS = Array.from({ length: JUMP_FRAMES }, (_, i) => `jump${i}`);

/**
 * Logical pose + animation phase (cycles, any real number) → geometry key of a baked frame.
 * Poses: idle, walk (walkL/walkR alias), sit, lie, low, swim, cheer.
 * Quaternius people: walk = 6 clip frames, idle = 3-frame sway, cheer = 5-frame clapping.
 * Kenney fallback: the legacy two-frame stride.
 */
export function personFrameKey(pose: string, phase = 0): string {
  const frac = phase - Math.floor(phase);
  const walking = pose === "walk" || pose === "walkL" || pose === "walkR";
  if (peopleMode === "kenney") {
    if (walking) return frac < 0.5 ? "walkL" : "walkR";
    return pose === "cheer" ? "idle" : pose;
  }
  if (pose === "run") return RUN_KEYS[Math.min(RUN_FRAMES - 1, Math.floor(frac * RUN_FRAMES))]!;
  if (walking) return WALK_KEYS[Math.min(WALK_FRAMES - 1, Math.floor(frac * WALK_FRAMES))]!;
  if (pose === "stand") return STAND_KEYS[Math.floor(frac * STAND_KEYS.length)] ?? "stand0";
  if (pose === "idle") return IDLE_KEYS[Math.floor(frac * IDLE_KEYS.length)] ?? "idle0";
  if (pose === "cheer") return CHEER_KEYS[Math.min(CHEER_FRAMES - 1, Math.floor(frac * CHEER_FRAMES))]!;
  if (pose === "jump") return JUMP_KEYS[Math.min(JUMP_FRAMES - 1, Math.floor(frac * JUMP_FRAMES))]!;
  if (pose === "sit" || pose === "lie") return "sit";
  return "idle0";
}

/** Every geometry key the current people set provides (for building one InstancedMesh each). */
export function externalPersonPoseKeys(): string[] {
  if (peopleMode === "quaternius") return [...VISITOR_POSE_KEYS];
  return Object.keys(PERSON_POSE_CLIPS);
}

/** Frame key to fall back to when a requested frame has no mesh. */
export function personIdleKey(): string {
  return peopleMode === "quaternius" ? "idle0" : "idle";
}

/** Pose → Kenney clip + sample time (fraction of duration for looping clips). */
const PERSON_POSE_CLIPS: Record<string, { clip: string; at: number }> = {
  idle: { clip: "idle", at: 0.35 },
  // Open stride vs passing pose — mirrored L/R frames look identical from the side.
  walkL: { clip: "walk", at: 0.2 },
  walkR: { clip: "walk", at: 0.45 },
  sit: { clip: "sit", at: 0.5 },
  lie: { clip: "sit", at: 0.5 },
  low: { clip: "crouch", at: 0.5 },
  swim: { clip: "idle", at: 0.2 },
};

/** City building keys used by modelForZone / services catalog. */
export const EXTERNAL_BUILDINGS: Record<string, ExternalSpec> = {
  cottage: { url: "/models/kenney/city/building-type-a.glb", kind: "building", height: 5.6 },
  apartments: { url: "/models/kenney/city/building-type-e.glb", kind: "building", height: 9.4 },
  tower: { url: "/models/kenney/city/building-skyscraper-a.glb", kind: "building", height: 20.5 },
  shop: { url: "/models/kenney/city/commercial-a.glb", kind: "building", height: 5.5 },
  office: { url: "/models/kenney/city/commercial-e.glb", kind: "building", height: 9.2 },
  mall: { url: "/models/kenney/city/low-detail-building-wide-a.glb", kind: "building", height: 8.4 },
  workshop: { url: "/models/kenney/city/industrial-a.glb", kind: "building", height: 6.2 },
  factory: { url: "/models/kenney/city/industrial-e.glb", kind: "building", height: 10.5 },
  plant: { url: "/models/kenney/city/industrial-n.glb", kind: "building", height: 14.2 },
  // Harbor is composed from Watercraft + Pirate docks in bakeHarbor() — placeholder URL unused.
  // `length` caps the pier footprint (~1.5 cells into the sea); height follows.
  harbor: { url: "/models/kenney/watercraft/boat-house-c.glb", kind: "building", height: 7.2, length: 15.5 },
};

/** Harbor boats (Kenney Watercraft Kit). Keys match buildBoatGeometry kinds. */
export const EXTERNAL_BOATS: Record<"cargo" | "fish" | "ferry", ExternalSpec> = {
  // Kenney bows face −z; cityline boats travel +z along waterDir.
  cargo: { url: "/models/kenney/watercraft/ship-cargo-a.glb", kind: "building", height: 3.6, length: 9.8, yaw: Math.PI },
  fish: { url: "/models/kenney/watercraft/boat-fishing-small.glb", kind: "building", height: 1.55, length: 3.4, yaw: Math.PI },
  ferry: { url: "/models/kenney/watercraft/ship-ocean-liner-small.glb", kind: "building", height: 3.2, length: 8.4, yaw: Math.PI },
};

/** Forest trees (tree0…tree5). */
export const EXTERNAL_TREES: Record<string, ExternalSpec> = {
  tree0: { url: "/models/kenney/nature/tree_oak.glb", kind: "tree", height: 3.2 },
  tree1: { url: "/models/kenney/nature/tree_detailed.glb", kind: "tree", height: 3.2 },
  tree2: { url: "/models/kenney/nature/tree_fat.glb", kind: "tree", height: 3.0 },
  tree3: { url: "/models/kenney/nature/tree_pineTallA.glb", kind: "tree", height: 3.6 },
  tree4: { url: "/models/kenney/nature/tree_pineRoundA.glb", kind: "tree", height: 3.4 },
  tree5: { url: "/models/kenney/nature/tree_pineDefaultA.glb", kind: "tree", height: 3.5 },
};

/** Landscape rocks / rubble (Kenney Nature). Keys match buildRockModels(). */
export const EXTERNAL_ROCKS: Record<string, ExternalSpec> = {
  rock0: { url: "/models/kenney/nature/rock_largeA.glb", kind: "tree", height: 1.35 },
  rock1: { url: "/models/kenney/nature/rock_largeC.glb", kind: "tree", height: 1.15 },
  rock2: { url: "/models/kenney/nature/rock_largeE.glb", kind: "tree", height: 1.05 },
  rock3: { url: "/models/kenney/nature/rock_tallA.glb", kind: "tree", height: 2.1 },
  rock4: { url: "/models/kenney/nature/rock_tallC.glb", kind: "tree", height: 1.7 },
  rock5: { url: "/models/kenney/nature/rock_tallE.glb", kind: "tree", height: 1.85 },
  rock6: { url: "/models/kenney/nature/rock_smallA.glb", kind: "tree", height: 0.55 },
  rock7: { url: "/models/kenney/nature/rock_smallC.glb", kind: "tree", height: 0.48 },
  rock8: { url: "/models/kenney/nature/rock_smallE.glb", kind: "tree", height: 0.62 },
  rock9: { url: "/models/kenney/nature/rock_smallFlatA.glb", kind: "tree", height: 0.35 },
};

/** Traffic cars (Kenney Car Kit). Keys match CarKind in models.ts. */
export const EXTERNAL_CARS: Record<string, ExternalSpec> = {
  sedan: { url: "/models/kenney/cars/sedan.glb", kind: "car", height: 1.45, length: 4.2 },
  hatch: { url: "/models/kenney/cars/hatchback-sports.glb", kind: "car", height: 1.4, length: 3.7 },
  wagon: { url: "/models/kenney/cars/suv.glb", kind: "car", height: 1.7, length: 4.5 },
  van: { url: "/models/kenney/cars/van.glb", kind: "car", height: 1.95, length: 4.6 },
};

/** Coaster trains / ride props (Kenney Coaster Kit). Track stays procedural. */
export const EXTERNAL_COASTER: Record<string, ExternalSpec> = {
  // Kenney nose points −z; cityline trains travel +z.
  car: { url: "/models/kenney/coaster/coaster-train.glb", kind: "coaster", height: 0.55, length: 1.05, yaw: Math.PI },
  rideEntrance: { url: "/models/kenney/coaster/ride-entrance.glb", kind: "coaster", height: 2.4 },
  stationGate: { url: "/models/kenney/coaster/station-gate.glb", kind: "coaster", height: 1.5, length: 2.0 },
};

/** Park stands / furniture / gate (Kenney Coaster Kit). Keys match ParkObject. */
export const EXTERNAL_PARK: Record<string, ExternalSpec> = {
  food: { url: "/models/kenney/coaster/stall-food.glb", kind: "park", height: 2.15 },
  drink: { url: "/models/kenney/coaster/stall-drinks.glb", kind: "park", height: 2.2 },
  souvenir: { url: "/models/kenney/coaster/stall-information.glb", kind: "park", height: 2.0 },
  toilet: { url: "/models/kenney/coaster/stall-toilets.glb", kind: "park", height: 2.0 },
  bench: { url: "/models/kenney/coaster/bench.glb", kind: "park", height: 0.78 },
  bin: { url: "/models/kenney/coaster/trash.glb", kind: "park", height: 0.9 },
  entrance: { url: "/models/kenney/coaster/park-entrance.glb", kind: "park", height: 3.4, length: 4.2 },
};

/** Habitat props (Kenney Nature). */
export const EXTERNAL_PROPS: Record<string, ExternalSpec> = {
  tree: { url: "/models/kenney/nature/tree_simple.glb", kind: "tree", height: 2.4 },
  plant: { url: "/models/kenney/nature/plant_bush.glb", kind: "tree", height: 0.85 },
  rock: { url: "/models/kenney/nature/rock_largeA.glb", kind: "tree", height: 0.55 },
}

/**
 * Zoo species → Quaternius where available, Kenney Cube Pets for megafauna the animal pack lacks.
 * Missing species keep the procedural compose() mesh.
 */
export const EXTERNAL_ANIMALS: Record<string, ExternalSpec> = {
  lion: { url: "/models/kenney/pets/animal-lion.glb", kind: "animal", height: 1.15, yaw: Math.PI },
  elephant: { url: "/models/kenney/pets/animal-elephant.glb", kind: "animal", height: 2.0, yaw: Math.PI },
  giraffe: { url: "/models/kenney/pets/animal-giraffe.glb", kind: "animal", height: 1.7, yaw: Math.PI },
  zebra: { url: "/models/quaternius/zebra.glb", kind: "animal", height: 1.25, yaw: Math.PI },
  wolf: { url: "/models/quaternius/wolf.glb", kind: "animal", height: 0.95, yaw: Math.PI / 2 },
  monkey: { url: "/models/kenney/pets/animal-monkey.glb", kind: "animal", height: 0.85, yaw: Math.PI },
  redpanda: { url: "/models/quaternius/fox.glb", kind: "animal", height: 0.65, yaw: Math.PI / 2 },
  penguin: { url: "/models/quaternius/penguin.glb", kind: "animal", height: 0.7 },
  polarbear: { url: "/models/kenney/pets/animal-polar.glb", kind: "animal", height: 1.35, yaw: Math.PI },
  rabbit: { url: "/models/kenney/pets/animal-bunny.glb", kind: "animal", height: 0.45, yaw: Math.PI },
  goat: { url: "/models/quaternius/sheep.glb", kind: "animal", height: 0.75, yaw: Math.PI },
  alpaca: { url: "/models/quaternius/llama.glb", kind: "animal", height: 1.1, yaw: Math.PI },
  bear: { url: "/models/quaternius/yeti.glb", kind: "animal", height: 1.3 },
};

const geometryCache = new Map<string, THREE.BufferGeometry>();
const animalCache = new Map<string, THREE.BufferGeometry>();
const propCache = new Map<string, THREE.BufferGeometry>();
const carCache = new Map<string, THREE.BufferGeometry>();
const coasterCache = new Map<string, THREE.BufferGeometry>();
const parkCache = new Map<string, THREE.BufferGeometry>();
const boatCache = new Map<string, THREE.BufferGeometry>();
/** Keys: `${pose}:${variant}` — full-body Kenney character (no separate head). */
const personCache = new Map<string, THREE.BufferGeometry>();
let loading: Promise<void> | null = null;

export function externalAnimalGeometry(species: string): THREE.BufferGeometry | null {
  return animalCache.get(species) ?? null;
}

export function externalBuildingGeometry(key: string): THREE.BufferGeometry | null {
  return geometryCache.get(key) ?? null;
}

export function externalTreeGeometry(key: string): THREE.BufferGeometry | null {
  return geometryCache.get(key) ?? null;
}

export function externalRockGeometry(key: string): THREE.BufferGeometry | null {
  return geometryCache.get(key) ?? null;
}

export function externalPropGeometry(kind: string): THREE.BufferGeometry | null {
  return propCache.get(kind) ?? null;
}

export function externalCarGeometry(kind: string): THREE.BufferGeometry | null {
  return carCache.get(kind) ?? null;
}

export function externalCoasterGeometry(key: string): THREE.BufferGeometry | null {
  return coasterCache.get(key) ?? null;
}

/** Kenney stall models that face −z (turned 180° when baked). */
const STALL_FLIP = new Set(["food", "drink", "souvenir", "toilet"]);

export function externalParkGeometry(kind: string): THREE.BufferGeometry | null {
  return parkCache.get(kind) ?? null;
}

export function externalBoatGeometry(kind: string): THREE.BufferGeometry | null {
  return boatCache.get(kind) ?? null;
}

export function externalPersonGeometry(pose: string, variant = 0): THREE.BufferGeometry | null {
  const v = ((variant % PERSON_VARIANT_COUNT) + PERSON_VARIANT_COUNT) % PERSON_VARIANT_COUNT;
  return personCache.get(`${pose}:${v}`) ?? personCache.get(`${personIdleKey()}:${v}`) ?? null;
}

export function externalPeopleReady(): boolean {
  return personCache.size > 0;
}

/** True for the realistic Quaternius set, whose clips already contain the walking bob. */
export function externalPeopleAnimated(): boolean {
  return peopleMode === "quaternius";
}

export function externalBoatsReady(): boolean {
  return boatCache.size >= 3;
}

/** Stable visitor look from world position / cloth tint. */
export function personVariantIndex(seed: number): number {
  return ((seed % PERSON_VARIANT_COUNT) + PERSON_VARIANT_COUNT) % PERSON_VARIANT_COUNT;
}

/** Load and bake every packaged model once. Safe to call multiple times. */
export function loadExternalModels(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    const loader = new GLTFLoader();
    const jobs: { key: string; spec: ExternalSpec; bucket: "geo" | "animal" | "prop" | "car" | "coaster" | "park" | "boat" }[] = [
      ...Object.entries(EXTERNAL_BUILDINGS)
        .filter(([key]) => key !== "harbor")
        .map(([key, spec]) => ({ key, spec, bucket: "geo" as const })),
      ...Object.entries(EXTERNAL_TREES).map(([key, spec]) => ({ key, spec, bucket: "geo" as const })),
      ...Object.entries(EXTERNAL_ROCKS).map(([key, spec]) => ({ key, spec, bucket: "geo" as const })),
      ...Object.entries(EXTERNAL_PROPS).map(([key, spec]) => ({ key, spec, bucket: "prop" as const })),
      ...Object.entries(EXTERNAL_CARS).map(([key, spec]) => ({ key, spec, bucket: "car" as const })),
      ...Object.entries(EXTERNAL_COASTER).map(([key, spec]) => ({ key, spec, bucket: "coaster" as const })),
      ...Object.entries(EXTERNAL_PARK).map(([key, spec]) => ({ key, spec, bucket: "park" as const })),
      ...Object.entries(EXTERNAL_ANIMALS).map(([key, spec]) => ({ key, spec, bucket: "animal" as const })),
      ...Object.entries(EXTERNAL_BOATS).map(([key, spec]) => ({ key, spec, bucket: "boat" as const })),
    ];
    await Promise.all([
      ...jobs.map(async ({ key, spec, bucket }) => {
        try {
          const geo = await bakeUrl(loader, spec);
          if (bucket === "animal") {
            geo.userData.external = true;
            animalCache.set(key, geo);
          } else if (bucket === "prop") {
            geo.userData.external = true;
            propCache.set(key, geo);
          } else if (bucket === "car") {
            carCache.set(key, geo);
          } else if (bucket === "coaster") {
            coasterCache.set(key, geo);
          } else if (bucket === "park") {
            // 0.139: the Kenney stalls have their counter on −z; park facings (autoRot) point +z at the
            // path. Bake them half a turn so the serving side faces the path.
            if (STALL_FLIP.has(key) && !(globalThis as { __noStallFlip?: boolean }).__noStallFlip) geo.rotateY(Math.PI);
            parkCache.set(key, geo);
          } else if (bucket === "boat") {
            boatCache.set(key, geo);
          } else geometryCache.set(key, geo);
        } catch (error) {
          console.warn(`[externalModels] ${key} failed`, error);
        }
      }),
      bakeAllPeople(loader),
      bakeHarbor(loader).then((geo) => {
        geometryCache.set("harbor", geo);
      }).catch((error) => {
        console.warn("[externalModels] harbor failed", error);
      }),
    ]);
  })();
  return loading;
}

/**
 * Compose a water-forward harbor from Kenney Watercraft (boat house, cargo) + Pirate Kit docks.
 * Local +z faces the sea (matches CityRenderer waterDir facing).
 */
async function bakeHarbor(loader: GLTFLoader): Promise<THREE.BufferGeometry> {
  type Piece = { url: string; x: number; y: number; z: number; s: number; yaw?: number };
  const pieces: Piece[] = [
    // Land-side warehouse / boat house (kept near shore, slightly seaward).
    { url: "/models/kenney/watercraft/boat-house-c.glb", x: -2.4, y: 0, z: -0.6, s: 1.55, yaw: Math.PI },
    { url: "/models/kenney/watercraft/boat-house-a.glb", x: 2.6, y: 0, z: -0.4, s: 1.25, yaw: Math.PI },
    // Watchtower on the quay.
    { url: "/models/kenney/pirate/tower-watch.glb", x: 3.8, y: 0, z: 1.2, s: 1.35 },
    // Main pier stretches into the water (+z).
    { url: "/models/kenney/pirate/structure-platform-dock.glb", x: 0, y: 0, z: 4.2, s: 1.7 },
    { url: "/models/kenney/pirate/structure-platform-dock.glb", x: 0, y: 0, z: 7.6, s: 1.7 },
    { url: "/models/kenney/pirate/structure-platform-dock-small.glb", x: -3.4, y: 0, z: 5.4, s: 1.35, yaw: Math.PI / 2 },
    { url: "/models/kenney/pirate/structure-platform-dock-small.glb", x: 3.4, y: 0, z: 5.4, s: 1.35, yaw: -Math.PI / 2 },
    { url: "/models/kenney/pirate/platform-planks.glb", x: 0, y: 0.02, z: 9.8, s: 1.6 },
    { url: "/models/kenney/watercraft/ramp.glb", x: 0, y: 0, z: 1.5, s: 1.4 },
    // Deck cargo.
    { url: "/models/kenney/watercraft/cargo-container-a.glb", x: -1.5, y: 0.35, z: 4.6, s: 1.1 },
    { url: "/models/kenney/watercraft/cargo-container-b.glb", x: 1.4, y: 0.35, z: 4.6, s: 1.1 },
    { url: "/models/kenney/watercraft/cargo-pile-a.glb", x: -1.2, y: 0.25, z: 7.2, s: 1.05 },
    { url: "/models/kenney/pirate/crate.glb", x: 1.6, y: 0.3, z: 7.0, s: 1.2 },
    { url: "/models/kenney/pirate/barrel.glb", x: 2.3, y: 0.25, z: 6.5, s: 1.15 },
    // Marker at the pier tip.
    { url: "/models/kenney/watercraft/buoy.glb", x: 0.1, y: -0.15, z: 11.4, s: 1.2 },
  ];

  const root = new THREE.Group();
  // Some pieces repeat (docks): fetch + parse each URL once.
  const parsed = new Map<string, ReturnType<typeof loadGltf>>();
  await Promise.all(
    pieces.map(async (piece) => {
      let pending = parsed.get(piece.url);
      if (!pending) {
        pending = loadGltf(loader, piece.url);
        parsed.set(piece.url, pending);
      }
      const gltf = await pending;
      const obj = gltf.scene.clone(true);
      obj.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) mesh.frustumCulled = false;
      });
      obj.position.set(piece.x, piece.y, piece.z);
      obj.scale.setScalar(piece.s);
      if (piece.yaw) obj.rotation.y = piece.yaw;
      root.add(obj);
    }),
  );
  const geo = bakeScene(root, EXTERNAL_BUILDINGS.harbor!);
  // bakeScene centers XZ; keep X centered but pin the shore edge near z≈0 so the pier
  // extends into +z (sea) instead of straddling land and water equally.
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const shiftZ = -box.min.z - Math.min(1.2, (box.max.z - box.min.z) * 0.08);
  geo.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, shiftZ));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

async function bakeAllPeople(loader: GLTFLoader): Promise<void> {
  try {
    const looks = await bakeVisitorLooks(loader);
    for (const [key, geo] of looks) personCache.set(key, geo);
    peopleMode = "quaternius";
    PERSON_VARIANT_COUNT = VISITOR_LOOKS.length;
    return;
  } catch (error) {
    console.warn("[externalModels] Quaternius visitors failed — falling back to Kenney mini characters", error);
  }
  PERSON_VARIANT_COUNT = EXTERNAL_PERSON_URLS.length;
  await Promise.all(
    EXTERNAL_PERSON_URLS.map(async (url, variant) => {
      try {
        const gltf = await loadGltf(loader, url);
        for (const [pose, sample] of Object.entries(PERSON_POSE_CLIPS)) {
          try {
            const geo = bakeCharacterPose(gltf, sample.clip, sample.at, 1.62);
            geo.userData.external = true;
            personCache.set(`${pose}:${variant}`, geo);
          } catch (error) {
            console.warn(`[externalModels] person ${url} pose ${pose} failed`, error);
          }
        }
      } catch (error) {
        console.warn(`[externalModels] person ${url} failed`, error);
      }
    }),
  );
  if (personCache.size > 0) peopleMode = "kenney";
}

function loadGltf(loader: GLTFLoader, url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  return new Promise((resolve, reject) => {
    loader.load(url, (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations }), undefined, reject);
  });
}

/** Pose a rigged Kenney character in place, then flatten to vertex-colored static geometry. */
function bakeCharacterPose(
  gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] },
  clipName: string,
  at: number,
  height: number,
): THREE.BufferGeometry {
  // Fresh skinned clone per pose — shared-scene mixer/uncache was leaving later poses in bind pose.
  const root = cloneSkinned(gltf.scene) as THREE.Group;
  root.updateMatrixWorld(true);

  const mixer = new THREE.AnimationMixer(root);
  const clip = THREE.AnimationClip.findByName(gltf.animations, clipName) ?? gltf.animations.find((entry) => entry.name === clipName);
  if (clip) {
    const action = mixer.clipAction(clip);
    action.reset().play();
    const t = clip.duration > 0 ? (at % 1) * clip.duration : 0;
    mixer.setTime(t);
  }
  root.updateMatrixWorld(true);

  // Anchor on the root bone so the stride stays in the legs (bbox-centering erased the L/R step).
  const rootBone = root.getObjectByName("root");
  const rootWorld = new THREE.Vector3();
  if (rootBone) rootWorld.setFromMatrixPosition(rootBone.matrixWorld);

  const pieces: THREE.BufferGeometry[] = [];
  const vertex = new THREE.Vector3();
  root.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const source = mesh.geometry as THREE.BufferGeometry;
    if (!source.getAttribute("position")) return;
    const geo = source.clone();
    paintVertexColors(geo, mesh);
    if (mesh.isSkinnedMesh && typeof mesh.applyBoneTransform === "function") {
      mesh.skeleton?.update();
      const pos = geo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        vertex.fromBufferAttribute(pos, i);
        mesh.applyBoneTransform(i, vertex);
        pos.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
      pos.needsUpdate = true;
      geo.applyMatrix4(mesh.matrixWorld);
    } else {
      geo.applyMatrix4(mesh.matrixWorld);
    }
    geo.deleteAttribute("skinIndex");
    geo.deleteAttribute("skinWeight");
    pieces.push(geo);
  });
  mixer.stopAllAction();
  mixer.uncacheRoot(root);
  if (pieces.length === 0) throw new Error(`no person meshes for ${clipName}`);
  const merged = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces);
  for (const piece of pieces) if (piece !== merged) piece.dispose();

  merged.computeBoundingBox();
  const box = merged.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = height / Math.max(0.001, size.y);
  // Kenney Mini Characters already face +z after skinning; do not yaw-flip or they walk backwards.
  const matrix = new THREE.Matrix4()
    .makeTranslation(-rootWorld.x, -box.min.y, -rootWorld.z)
    .premultiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  merged.applyMatrix4(matrix);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function bakeUrl(loader: GLTFLoader, spec: ExternalSpec): Promise<THREE.BufferGeometry> {
  return new Promise((resolve, reject) => {
    loader.load(
      spec.url,
      (gltf) => {
        try {
          resolve(bakeScene(gltf.scene, spec));
        } catch (error) {
          reject(error);
        }
      },
      undefined,
      reject,
    );
  });
}

/** Flatten a GLTF scene into one grounded, scaled, vertex-colored BufferGeometry. */
export function bakeScene(root: THREE.Object3D, spec: ExternalSpec): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const pieces: THREE.BufferGeometry[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const source = mesh.geometry as THREE.BufferGeometry;
    if (!source.getAttribute("position")) return;
    const geo = source.clone();
    paintVertexColors(geo, mesh);
    geo.applyMatrix4(mesh.matrixWorld);
    pieces.push(geo);
  });
  if (pieces.length === 0) throw new Error(`no meshes in ${spec.url}`);
  const merged = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces);
  for (const piece of pieces) if (piece !== merged) piece.dispose();

  // Ground and scale to the target height (or road length for cars).
  merged.computeBoundingBox();
  const box = merged.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);
  const height = Math.max(0.001, size.y);
  const span = Math.max(size.x, size.z, 0.001);
  const scale = spec.length ? spec.length / span : spec.height / height;
  const midX = (box.min.x + box.max.x) * 0.5;
  const midZ = (box.min.z + box.max.z) * 0.5;
  const matrix = new THREE.Matrix4()
    .makeTranslation(-midX, -box.min.y, -midZ)
    .premultiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  if (spec.yaw) matrix.premultiply(new THREE.Matrix4().makeRotationY(spec.yaw));
  merged.applyMatrix4(matrix);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function paintVertexColors(geometry: THREE.BufferGeometry, mesh: THREE.Mesh): void {
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const mat = materials[0] as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  const base = new THREE.Color(0xffffff);
  if (mat && "color" in mat && mat.color) base.copy(mat.color);

  const map = mat && "map" in mat ? (mat.map as THREE.Texture | null) : null;
  const uv = geometry.getAttribute("uv") as THREE.BufferAttribute | undefined;
  if (map?.image && uv) {
    const image = map.image as CanvasImageSource & { width: number; height: number };
    const canvas = document.createElement("canvas");
    canvas.width = image.width || 64;
    canvas.height = image.height || 64;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      try {
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        // Kenney City Kit UVs match canvas with (1−v); Watercraft/Pirate need raw v
        // (their atlas has a large black top band). Pick the brighter sample.
        const sample = (flipV: boolean, target: Float32Array): number => {
          let sum = 0;
          for (let i = 0; i < count; i += 1) {
            let u = uv.getX(i);
            let v = uv.getY(i);
            u = u - Math.floor(u);
            v = v - Math.floor(v);
            const x = Math.min(canvas.width - 1, Math.max(0, Math.floor(u * canvas.width)));
            const y = Math.min(canvas.height - 1, Math.max(0, Math.floor((flipV ? 1 - v : v) * canvas.height)));
            const o = (y * canvas.width + x) * 4;
            const r = ((data[o] ?? 0) / 255) * base.r;
            const g = ((data[o + 1] ?? 0) / 255) * base.g;
            const b = ((data[o + 2] ?? 0) / 255) * base.b;
            target[i * 3] = r;
            target[i * 3 + 1] = g;
            target[i * 3 + 2] = b;
            sum += (r + g + b) / 3;
          }
          return sum / Math.max(1, count);
        };
        const alt = new Float32Array(count * 3);
        const flipAvg = sample(true, colors);
        const rawAvg = sample(false, alt);
        if (rawAvg > flipAvg * 1.05) colors.set(alt);
        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        return;
      } catch {
        // Cross-origin or tainted canvas — fall through to flat colour.
      }
    }
  }
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = base.r;
    colors[i * 3 + 1] = base.g;
    colors[i * 3 + 2] = base.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

function mergeGeometries(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertices = 0;
  let indices = 0;
  for (const piece of pieces) {
    vertices += piece.getAttribute("position").count;
    const index = piece.getIndex();
    indices += index ? index.count : piece.getAttribute("position").count;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const color = new Float32Array(vertices * 3);
  const index = new Uint32Array(indices);
  let vertex = 0;
  let cursor = 0;
  const tmpN = new THREE.Vector3();
  for (const piece of pieces) {
    if (!piece.getAttribute("normal")) piece.computeVertexNormals();
    if (!piece.getAttribute("color")) {
      const n = piece.getAttribute("position").count;
      const flat = new Float32Array(n * 3);
      flat.fill(1);
      piece.setAttribute("color", new THREE.BufferAttribute(flat, 3));
    }
    const positions = piece.getAttribute("position") as THREE.BufferAttribute;
    const normals = piece.getAttribute("normal") as THREE.BufferAttribute;
    const colors = piece.getAttribute("color") as THREE.BufferAttribute;
    const base = vertex;
    for (let slot = 0; slot < positions.count; slot += 1) {
      position.set([positions.getX(slot), positions.getY(slot), positions.getZ(slot)], (vertex + slot) * 3);
      tmpN.set(normals.getX(slot), normals.getY(slot), normals.getZ(slot));
      normal.set([tmpN.x, tmpN.y, tmpN.z], (vertex + slot) * 3);
      color.set([colors.getX(slot), colors.getY(slot), colors.getZ(slot)], (vertex + slot) * 3);
    }
    vertex += positions.count;
    const pieceIndex = piece.getIndex();
    if (pieceIndex) {
      for (let slot = 0; slot < pieceIndex.count; slot += 1) index[cursor++] = pieceIndex.getX(slot) + base;
    } else {
      for (let slot = 0; slot < positions.count; slot += 1) index[cursor++] = base + slot;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}
