/**
 * Studio-3D zoo animals and habitat items (vertex colors, merged per species).
 * Animals face +z, stand on y = 0, adult size in world units (a person is ~1.7).
 * 0.165: Upgraded sculpted proportions, expressive eyes with highlights, inner ears, manes,
 * horns, tusks, beaks, flippers, tufted tails and coat patterns across all 17 species.
 */
import * as THREE from "three";
import { box, compose, type Part } from "./models.ts";
import { parkStyle } from "./modelStyle.ts";
import { quadruped, RIGS, type RigPose } from "./animalRig.ts";
import { SPECIALS } from "./animalSpecials.ts";

const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number): Part => ({ shape: "sphere", x, y, z, sx: rx, sy: ry, sz: rz, color });
const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color, ...rot });

export type AnimalAnimPose =
  | "walk0" | "walk1" | "walk2" | "walk3" | "walk4" | "walk5"
  | "idle0" | "idle1" | "idle2"
  | "eat0" | "eat1" | "eat2"
  | "sleep0" | "sleep1";
export const ANIMAL_ANIM_POSES: readonly AnimalAnimPose[] = ["idle0", "idle1", "idle2", "walk0", "walk1", "walk2", "walk3", "walk4", "walk5", "eat0", "eat1", "eat2", "sleep0", "sleep1"];



export type PatternStyle = "stripes" | "spots" | "patches" | "mane";

export interface AnimalModel {
  body: Part[];
  pattern: Part[];
  style: PatternStyle;
  accent: number;
  lod: [number, number, number];
  speed: number;
  gait: "walk" | "hop" | "waddle" | "swim";
}


function parsePose(pose: AnimalAnimPose): RigPose {
  return { kind: pose.slice(0, -1) as RigPose["kind"], i: Number(pose.slice(-1)) };
}

/** Fressen (Oberkörper nach vorn unten) und Schlafen (zusammengekauert) für die handgebauten Arten. */
function settle(parts: Part[], pose: AnimalAnimPose, height: number): Part[] {
  const { kind, i } = parsePose(pose);
  if (kind === "sleep") {
    const k = i ? 0.64 : 0.6;
    return parts.map((p) => ({ ...p, y: p.y * k, sy: p.sy * (p.shape === "sphere" ? 0.86 : k) }));
  }
  if (kind !== "eat") return parts;
  const pivot = height * 0.4;
  const angle = 0.75 + (i - 1) * 0.08;
  return parts.map((p) => {
    if (p.y <= pivot) return p;
    const dy = p.y - pivot;
    return { ...p, y: pivot + dy * Math.cos(angle) - p.z * Math.sin(angle), z: dy * Math.sin(angle) + p.z * Math.cos(angle), rx: (p.rx ?? 0) + angle };
  });
}

/** Eckdaten der Gelenk-Tiere; der Körperbau steht in animalRig.ts. */
type RigMeta = Pick<AnimalModel, "style" | "accent" | "lod" | "speed" | "gait">;
const RIG_META: Record<string, RigMeta> = {
  lion: { style: "mane", accent: 0x6b3e1a, lod: [0.8, 1.35, 1.85], speed: 0.35, gait: "walk" },
  elephant: { style: "patches", accent: 0x62615e, lod: [1.55, 2.38, 2.55], speed: 0.22, gait: "walk" },
  giraffe: { style: "spots", accent: 0x7c4a22, lod: [0.8, 3.55, 1.85], speed: 0.3, gait: "walk" },
  zebra: { style: "stripes", accent: 0x1c1c20, lod: [0.68, 1.75, 1.55], speed: 0.45, gait: "walk" },
  bear: { style: "patches", accent: 0x3e2a1c, lod: [1.02, 1.44, 1.95], speed: 0.28, gait: "walk" },
  polarbear: { style: "patches", accent: 0xd8cca8, lod: [1.04, 1.35, 2.35], speed: 0.28, gait: "walk" },
  redpanda: { style: "stripes", accent: 0x5c2414, lod: [0.38, 0.6, 0.96], speed: 0.4, gait: "walk" },
  wolf: { style: "patches", accent: 0x3e3a38, lod: [0.46, 1.04, 1.35], speed: 0.5, gait: "walk" },
  otter: { style: "patches", accent: 0xd0b48e, lod: [0.24, 0.38, 0.74], speed: 0.6, gait: "swim" },
  goat: { style: "patches", accent: 0x5a4636, lod: [0.42, 1.04, 0.94], speed: 0.45, gait: "walk" },
  alpaca: { style: "patches", accent: 0x8a6a4c, lod: [0.58, 1.92, 1.05], speed: 0.35, gait: "walk" },
  tiger: { style: "stripes", accent: 0x2a1c14, lod: [0.72, 1.2, 1.9], speed: 0.38, gait: "walk" },
  panda: { style: "patches", accent: 0x222024, lod: [0.9, 1.15, 1.45], speed: 0.2, gait: "walk" },
  hippo: { style: "patches", accent: 0x6e5a68, lod: [1.15, 1.35, 2.45], speed: 0.18, gait: "walk" },
  rhino: { style: "patches", accent: 0x62625c, lod: [1.1, 1.55, 2.6], speed: 0.22, gait: "walk" },
  camel: { style: "patches", accent: 0x8a6438, lod: [0.7, 2.35, 1.85], speed: 0.3, gait: "walk" },
  arcticfox: { style: "patches", accent: 0xb4c0cc, lod: [0.32, 0.68, 0.95], speed: 0.55, gait: "walk" },
  deer: { style: "spots", accent: 0xf2e6c8, lod: [0.46, 1.65, 1.15], speed: 0.45, gait: "walk" },
  kangaroo: { style: "patches", accent: 0x6e4a2e, lod: [0.52, 1.48, 1.05], speed: 0.6, gait: "hop" },
  monkey: { style: "patches", accent: 0xd8b088, lod: [0.46, 1.04, 0.52], speed: 0.55, gait: "hop" },
  seal: { style: "spots", accent: 0x3a3e44, lod: [0.56, 0.62, 1.35], speed: 0.35, gait: "swim" },
  flamingo: { style: "patches", accent: 0xd8406a, lod: [0.36, 1.56, 0.62], speed: 0.3, gait: "walk" },
  penguin: { style: "patches", accent: 0xf4b634, lod: [0.36, 0.8, 0.36], speed: 0.3, gait: "waddle" },
  rabbit: { style: "patches", accent: 0x6e5440, lod: [0.24, 0.44, 0.38], speed: 0.5, gait: "hop" },
  tortoise: { style: "patches", accent: 0xc8a04c, lod: [0.7, 0.55, 0.95], speed: 0.09, gait: "walk" },
};

function buildAnimal(species: string, pose: AnimalAnimPose): AnimalModel {
  const id = RIG_META[species] ? species : "rabbit";
  const meta = RIG_META[id]!;
  const parsed = parsePose(pose);
  const rig = RIGS[id];
  if (rig) return { ...quadruped(rig, parsed), ...meta };
  const parts = SPECIALS[id]!(parsed);
  // Der Flamingo hat eigene Fress- und Schlafhaltungen.
  if (id === "flamingo") return { ...parts, ...meta };
  return { body: settle(parts.body, pose, meta.lod[1]), pattern: settle(parts.pattern, pose, meta.lod[1]), ...meta };
}

const cache = new Map<string, { model: AnimalModel; body: THREE.BufferGeometry; pattern: THREE.BufferGeometry }>();
const poseCache = new Map<string, THREE.BufferGeometry>();

/** Cached Studio-3D species geometry with full genetic coat & pattern support. */
export function animalGeometry(species: string, detail = 1): { model: AnimalModel; body: THREE.BufferGeometry; pattern: THREE.BufferGeometry } {
  const key = species + ":" + detail;
  const hit = cache.get(key);
  if (hit) return hit;
  const model = buildAnimal(species, "idle0");
  const entry = { model, body: compose(model.body, detail), pattern: compose(inflate(model.pattern), detail) };
  cache.set(key, entry);
  return entry;
}

/** 0.173: Cached species body geometry for a specific animation pose (walk0/walk1/walk2/idle0/idle1). */
export function animalPoseGeometry(species: string, pose: AnimalAnimPose, detail = 1): THREE.BufferGeometry {
  if (pose === "idle0") return animalGeometry(species, detail).body;
  const key = species + ":" + pose + ":" + detail;
  const hit = poseCache.get(key);
  if (hit) return hit;
  const geo = compose(buildAnimal(species, pose).body, detail);
  poseCache.set(key, geo);
  return geo;
}

/** Muster etwas größer als der Körper, damit nichts flimmert. */
function inflate(parts: Part[]): Part[] {
  return parts.map((part) => ({ ...part, sx: part.sx * 1.04 + 0.006, sy: part.sy * 1.04 + 0.006, sz: part.sz * 1.04 + 0.006 }));
}

/** Muster in derselben Pose wie der Körper. */
export function animalPatternGeometry(species: string, pose: AnimalAnimPose, detail = 1): THREE.BufferGeometry {
  if (pose === "idle0") return animalGeometry(species, detail).pattern;
  const key = species + ":pattern:" + pose + ":" + detail;
  const hit = poseCache.get(key);
  if (hit) return hit;
  const geo = compose(inflate(buildAnimal(species, pose).pattern), detail);
  poseCache.set(key, geo);
  return geo;
}

export function clearAnimalGeometryCache(): void {
  for (const entry of cache.values()) {
    if (!entry.body.userData?.external) entry.body.dispose();
    entry.pattern.dispose();
  }
  cache.clear();
  for (const geo of poseCache.values()) geo.dispose();
  poseCache.clear();
}

export function animalModel(species: string): AnimalModel {
  return animalGeometry(species).model;
}
export function coatTint(hue: number, out = new THREE.Color()): THREE.Color {
  const warm = Math.max(0, hue);
  const cool = Math.max(0, -hue);
  return out.setRGB(1 + warm * 0.14 - cool * 0.12, 1 - warm * 0.08 - cool * 0.02, 1 - warm * 0.22 + cool * 0.1);
}

export function patternColor(base: number, model: AnimalModel, hue: number, pattern: number, out = new THREE.Color()): THREE.Color {
  const tint = coatTint(hue);
  const body = new THREE.Color(base).multiply(tint);
  const min = model.style === "stripes" || model.style === "spots" ? 0.5 : 0.12;
  const amount = min + (1 - min) * Math.min(1, Math.max(0, pattern));
  return out.copy(body).lerp(new THREE.Color(model.accent), amount * 0.9);
}

const ITEM_PARTS: Record<string, (fill: number) => Part[]> = {
  food: (fill) => [
    cyl(0, 0.12, 0, 0.42, 0.24, 0x8a6a4a),
    cyl(0, 0.2, 0, 0.36, 0.1, 0x5a4232),
    ...(fill > 0 ? [ball(0, 0.24, 0, 0.32, 0.05 + fill * 0.0012, 0.32, 0xd8a650), ball(0.1, 0.27, 0.06, 0.08, 0.06, 0.08, 0x8ab84a)] : []),
  ],
  water: (fill) => [
    box(0, 0.16, 0, 1.0, 0.32, 0.5, 0x9aa2a8),
    box(0, 0.24, 0, 0.86, 0.2, 0.36, 0x5e666c),
    ...(fill > 0 ? [box(0, 0.24 + fill * 0.0012, 0, 0.84, 0.05, 0.34, 0x4bb6c0)] : []),
  ],
  toy: () => [
    ball(0, 0.26, 0, 0.26, 0.26, 0.26, 0xe8463a),
    box(0, 0.26, 0, 0.53, 0.06, 0.06, 0xf4f0e8),
    cyl(0.6, 0.05, 0.3, 0.05, 0.6, 0xc8a46a, { rz: Math.PI / 2, ry: 0.6 }),
  ],
  shelter: () => [
    box(0, 0.6, 0, 1.6, 1.2, 1.3, 0xa07a50),
    box(0, 0.5, 0.66, 0.6, 0.8, 0.04, 0x3e2e22),
    box(0, 1.47, -0.36, 1.9, 0.12, 0.98, 0x6e4a32, { rx: -0.55 }),
    box(0, 1.47, 0.36, 1.9, 0.12, 0.98, 0x6e4a32, { rx: 0.55 }),
  ],
  plant: () => [
    ball(0, 0.4, 0, 0.45, 0.4, 0.45, 0x6aa04e),
    ball(0.28, 0.32, 0.18, 0.3, 0.28, 0.3, 0x7ab25a),
    ball(-0.22, 0.28, -0.2, 0.26, 0.24, 0.26, 0x5e9446),
  ],
  rock: () => [
    { ...ball(0, 0.3, 0, 0.62, 0.42, 0.52, 0xb0a494), shape: "blob" },
    { ...ball(0.4, 0.2, 0.26, 0.34, 0.28, 0.32, 0x9c8f80), shape: "blob" },
    { ...ball(-0.1, 0.62, -0.02, 0.34, 0.12, 0.3, 0x7fa650), shape: "blob" },
  ],
  tree: () => [
    cyl(0, 0.75, 0, 0.13, 1.5, 0x7a5636),
    ball(0, 1.85, 0, 0.75, 0.62, 0.75, 0x5e9a46),
    ball(0.38, 1.55, 0.2, 0.5, 0.42, 0.5, 0x6eaa52),
    ball(-0.34, 1.6, -0.22, 0.52, 0.44, 0.52, 0x548c3e),
    ball(0.05, 2.3, 0.05, 0.45, 0.38, 0.45, 0x78b45a),
  ],
  pool: () => [
    cyl(0, 0.04, 0, 1.62, 0.08, 0xcdbb90),
    cyl(0, 0.07, 0, 1.4, 0.06, 0x2f8fae),
    cyl(0, 0.1, 0, 1.28, 0.02, 0x56bedc),
    ball(0.5, 0.11, 0.35, 0.24, 0.02, 0.24, 0x5a9a48),
    ball(-0.45, 0.11, -0.2, 0.18, 0.02, 0.18, 0x5a9a48),
    { ...ball(1.45, 0.12, -0.6, 0.18, 0.14, 0.16, 0xb0a494), shape: "blob" },
    { ...ball(-1.3, 0.1, 0.8, 0.16, 0.12, 0.14, 0x9c8f80), shape: "blob" },
  ],
  hay: () => [
    cyl(-0.32, 0.32, 0, 0.32, 0.6, 0xe2c66a, { rz: Math.PI / 2 }),
    cyl(0.32, 0.32, 0.05, 0.32, 0.6, 0xd8b85a, { rz: Math.PI / 2 }),
    cyl(0, 0.82, 0.02, 0.3, 0.56, 0xe8cf78, { rz: Math.PI / 2, ry: 0.4 }),
  ],
};

export function itemGeometry(kind: string, fill = 100): THREE.BufferGeometry {
  return compose(parkStyle((ITEM_PARTS[kind] ?? ITEM_PARTS.rock)(fill)));
}

export function buildJeepGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    box(0, 0.62, 0, 1.25, 0.5, 2.3, 0xc8b070),
    box(0, 0.62, 1.2, 1.2, 0.36, 0.1, 0x6e6250),
    box(0, 0.92, 0.85, 1.15, 0.1, 0.06, 0x6e6250),
    box(0, 1.55, -0.2, 1.3, 0.08, 1.9, 0xe9e2c8),
    ...[-0.6, 0.6].flatMap((x) => [-1.05, 0.6].map((z) => box(x, 1.2, z, 0.06, 0.7, 0.06, 0x6e6250))),
    ...[-0.62, 0.62].flatMap((x) => [-0.75, 0.75].map((z) => cyl(x, 0.3, z, 0.28, 0.2, 0x2a2a2a, { rz: Math.PI / 2 }))),
    box(0, 0.68, -0.3, 1.0, 0.1, 0.12, 0x1e1e22),
    box(0, 0.68, 0.3, 1.0, 0.1, 0.12, 0x1e1e22),
    ball(-0.3, 1.12, 0.35, 0.15, 0.17, 0.15, 0xf0c8a0),
    ball(0.3, 1.12, -0.45, 0.15, 0.17, 0.15, 0xc89a72),
    ball(-0.3, 1.12, -0.45, 0.15, 0.17, 0.15, 0xe8b890),
    box(-0.3, 0.92, 0.35, 0.3, 0.3, 0.24, 0x3d88c8),
    box(0.3, 0.92, -0.45, 0.3, 0.3, 0.24, 0xe24a32),
    box(-0.3, 0.92, -0.45, 0.3, 0.3, 0.24, 0xf0b43c),
  ];
  return compose(parts);
}
