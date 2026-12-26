/**
 * Studio-3D zoo animals and habitat items (vertex colors, merged per species).
 * Animals face +z, stand on y = 0, adult size in world units (a person is ~1.7).
 * 0.165: Upgraded sculpted proportions, expressive eyes with highlights, inner ears, manes,
 * horns, tusks, beaks, flippers, tufted tails and coat patterns across all 17 species.
 */
import * as THREE from "three";
import { box, compose, type Part } from "./models.ts";
import { quadruped, RIGS, type RigPose } from "./animalRig.ts";
import { externalPropGeometry } from "./externalModels.ts";

const EYE = 0x1a1816;
const EYE_SHINE = 0xfaf7f0;
const NOSE = 0x2e2622;
const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number): Part => ({ shape: "sphere", x, y, z, sx: rx, sy: ry, sz: rz, color });
const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color, ...rot });
const cone = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>): Part => ({ shape: "cone", x, y, z, sx: r, sy: h, sz: r, color, ...rot });

export type AnimalAnimPose =
  | "walk0" | "walk1" | "walk2" | "walk3" | "walk4" | "walk5"
  | "idle0" | "idle1" | "idle2"
  | "eat0" | "eat1" | "eat2"
  | "sleep0" | "sleep1";
export const ANIMAL_ANIM_POSES: readonly AnimalAnimPose[] = ["idle0", "idle1", "idle2", "walk0", "walk1", "walk2", "walk3", "walk4", "walk5", "eat0", "eat1", "eat2", "sleep0", "sleep1"];

/** Four tapered legs with diagonal stride swing + hoof/paw lift when moving. */
function legs(halfW: number, halfL: number, height: number, r: number, color: number, hoof?: number, stride = 0): Part[] {
  const parts: Part[] = [];
  const corners: [number, number, number][] = [
    [-halfW, -halfL, -stride],
    [halfW, -halfL, stride],
    [-halfW, halfL, stride],
    [halfW, halfL, -stride],
  ];
  for (const [x, z, swing] of corners) {
    const angle = swing * 0.42;
    const dz = Math.sin(angle) * height * 0.48;
    const lift = Math.max(0, swing) * Math.min(0.14, height * 0.16);
    parts.push({ shape: "cyl", x, y: height / 2 + lift * 0.5, z: z + dz * 0.55, sx: r * 1.14, sy: height, sz: r * 0.82, color, rx: -angle });
    if (hoof !== undefined) {
      parts.push({ shape: "cyl", x, y: 0.055 + lift, z: z + dz, sx: r * 0.92, sy: 0.11, sz: r * 1.0, color: hoof });
    } else {
      parts.push(ball(x, r * 0.44 + lift, z + dz + r * 0.28, r * 1.02, r * 0.52, r * 1.22, color));
    }
  }
  return parts;
}

/** Expressive dark eyes with subtle warm specular catchlights. */
function eyes(x: number, y: number, z: number, r = 0.05): Part[] {
  const sr = r * 0.36;
  return [
    ball(-x, y, z, r, r, r, EYE),
    ball(x, y, z, r, r, r, EYE),
    ball(-x + r * 0.25, y + r * 0.32, z + r * 0.72, sr, sr, sr, EYE_SHINE),
    ball(x + r * 0.25, y + r * 0.32, z + r * 0.72, sr, sr, sr, EYE_SHINE),
  ];
}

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

function spots(len: number, y: number, h: number, w: number, color: number, count = 8, r = 0.13): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -len / 2 + ((i + 0.5) * len) / count;
    const dy = ((i * 37) % 7) / 7 - 0.5;
    parts.push(ball(side * w / 2, y + dy * h * 0.6, z, r * 0.45, r, r, color));
  }
  return parts;
}

function parsePose(pose: AnimalAnimPose): RigPose {
  return { kind: pose.slice(0, -1) as RigPose["kind"], i: Number(pose.slice(-1)) };
}

/** Phasen für die handgebauten Arten (Affe, Känguru, Seehund, Vögel, Kaninchen). */
function poseFactors(pose: AnimalAnimPose): { s: number; mid: number; idle: number } {
  const { kind, i } = parsePose(pose);
  const t = (i / 6) * Math.PI * 2;
  return {
    s: kind === "walk" ? Math.cos(t) : 0,
    mid: kind === "walk" ? Math.abs(Math.sin(t)) : 0,
    idle: kind === "idle" ? i * 0.5 : 0,
  };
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
  tortoise: { style: "patches", accent: 0xc8a04c, lod: [0.7, 0.55, 0.95], speed: 0.09, gait: "walk" },
};

function buildAnimal(species: string, pose: AnimalAnimPose): AnimalModel {
  const rig = RIGS[species];
  const meta = RIG_META[species];
  if (rig && meta) return { ...quadruped(rig, parsePose(pose)), ...meta };
  const model = (MODELS[species] ?? MODELS.rabbit!)(pose);
  const height = model.lod[1];
  return { ...model, body: settle(model.body, pose, height), pattern: settle(model.pattern, pose, height) };
}

const MODELS: Record<string, (pose?: AnimalAnimPose) => AnimalModel> = {
  kangaroo: (pose = "idle0") => {
    const { s, mid, idle } = poseFactors(pose);
    const leap = mid;
    const footZ = leap ? -0.14 : s === 1 ? -0.04 : s === -1 ? 0.26 : 0.16;
    const footY = leap ? 0.22 : 0.1;
    const footRx = leap ? 0.65 : s === -1 ? -0.25 : 0;
    const tailRx = leap ? -1.45 : -1.08 + idle * 0.1;
    const earTilt = idle * 0.22;
    return {
      body: [
        box(-0.16, footY, footZ, 0.13, 0.08, 0.52, 0xa26f46, { rx: footRx }),
        box(0.16, footY, footZ, 0.13, 0.08, 0.52, 0xa26f46, { rx: footRx }),
        ball(-0.16, 0.38 + leap * 0.08, -0.05 - leap * 0.08, 0.14, 0.27, 0.23, 0xb47e52),
        ball(0.16, 0.38 + leap * 0.08, -0.05 - leap * 0.08, 0.14, 0.27, 0.23, 0xb47e52),
        ball(0, 0.8 + leap * 0.05, 0.05 + leap * 0.08, 0.27, 0.43, 0.27, 0xb88254),
        ball(0, 0.69 + leap * 0.05, 0.23 + leap * 0.08, 0.18, 0.24, 0.09, 0xe8caa2),
        cyl(-0.16, 0.9 + leap * 0.06, 0.24 + leap * 0.12, 0.04, 0.24, 0xa67248, { rx: 1.05 + leap * 0.35 }),
        cyl(0.16, 0.9 + leap * 0.06, 0.24 + leap * 0.12, 0.04, 0.24, 0xa67248, { rx: 1.05 + leap * 0.35 }),
        ball(0, 1.24 + leap * 0.04, 0.17 + leap * 0.12, 0.145, 0.155, 0.22, 0xbc8656),
        ball(0, 1.22 + leap * 0.04, 0.37 + leap * 0.12, 0.042, 0.035, 0.035, NOSE),
        cone(-0.075, 1.46 + leap * 0.04, 0.13 + leap * 0.1, 0.052, 0.22, 0xa47046, { rz: 0.14 + earTilt, rx: -leap * 0.25 }),
        cone(0.075, 1.46 + leap * 0.04, 0.13 + leap * 0.1, 0.052, 0.22, 0xa47046, { rz: -0.14 - earTilt, rx: -leap * 0.25 }),
        ...eyes(0.078, 1.29 + leap * 0.04, 0.32 + leap * 0.12, 0.032),
        cyl(0, 0.32 + leap * 0.12, -0.46 - leap * 0.06, 0.075, 0.88, 0xa26f46, { rx: tailRx }),
      ],
      pattern: [ball(0, 0.96, -0.02, 0.24, 0.24, 0.22, 0xffffff)],
      style: "patches",
      accent: 0x6e4a2e,
      lod: [0.52, 1.48, 1.05],
      speed: 0.6,
      gait: "hop",
    };
  },
  monkey: (pose = "idle0") => {
    const { s, mid, idle } = poseFactors(pose);
    const armSwing = s * 0.55 + mid * 0.35;
    const tailWag = s * 0.35 + idle * 0.45;
    return {
      body: [
        ...legs(0.12, 0.14, 0.3, 0.06, 0x725236, undefined, s * 1.15),
        ball(0, 0.5, 0, 0.19, 0.27, 0.2, 0x7c5c3e),
        ball(0, 0.48, 0.12, 0.13, 0.18, 0.1, 0xe6c8a4),
        ball(0, 0.84, 0.04, 0.165, 0.165, 0.155, 0x7c5c3e),
        ball(0, 0.82, 0.16, 0.115, 0.105, 0.065, 0xead0ac),
        ball(-0.18, 0.86, 0.02, 0.065, 0.075, 0.032, 0xdfb992),
        ball(0.18, 0.86, 0.02, 0.065, 0.075, 0.032, 0xdfb992),
        ...eyes(0.055, 0.87, 0.21, 0.026),
        cyl(-0.23, 0.52, 0.06 + armSwing * 0.12, 0.042, 0.4, 0x725236, { rz: 0.38, rx: -armSwing }),
        cyl(0.23, 0.52, 0.06 - armSwing * 0.12, 0.042, 0.4, 0x725236, { rz: -0.38, rx: armSwing }),
        cyl(tailWag * 0.12, 0.64, -0.32, 0.032, 0.64, 0x725236, { rx: 0.7, rz: tailWag }),
        ball(tailWag * 0.28, 0.9, -0.52, 0.052, 0.052, 0.052, 0x725236),
      ],
      pattern: [ball(0, 0.5, 0.09, 0.13, 0.18, 0.13, 0xffffff)],
      style: "patches",
      accent: 0xd8b088,
      lod: [0.46, 1.04, 0.52],
      speed: 0.55,
      gait: "hop",
    };
  },
  seal: (pose = "idle0") => {
    const { s, idle } = poseFactors(pose);
    const stroke = s * 0.52;
    const tailSwish = s * 0.34;
    const headLift = idle * 0.06 + Math.abs(s) * 0.03;
    return {
      body: [
        ball(0, 0.23, 0, 0.27, 0.23, 0.62, 0x7d848c),
        ball(0, 0.42 + headLift, 0.52, 0.18, 0.18, 0.19, 0x868d94),
        ball(0, 0.37 + headLift, 0.66, 0.09, 0.065, 0.065, 0xa8aeb4),
        ball(0, 0.39 + headLift, 0.72, 0.032, 0.025, 0.025, NOSE),
        ...eyes(0.085, 0.47 + headLift, 0.64, 0.032),
        box(-0.27, 0.09 + Math.max(0, stroke) * 0.05, 0.22 + stroke * 0.14, 0.28, 0.044, 0.15, 0x6a7078, { ry: 0.5 + stroke, rz: stroke * 0.25 }),
        box(0.27, 0.09 + Math.max(0, -stroke) * 0.05, 0.22 - stroke * 0.14, 0.28, 0.044, 0.15, 0x6a7078, { ry: -0.5 + stroke, rz: stroke * 0.25 }),
        box(-0.09 + tailSwish * 0.18, 0.1, -0.64, 0.16, 0.042, 0.24, 0x6a7078, { ry: 0.25 + tailSwish }),
        box(0.09 + tailSwish * 0.18, 0.1, -0.64, 0.16, 0.042, 0.24, 0x6a7078, { ry: -0.25 + tailSwish }),
      ],
      pattern: spots(1.02, 0.31, 0.21, 0.52, 0xffffff, 10, 0.075),
      style: "spots",
      accent: 0x3a3e44,
      lod: [0.56, 0.62, 1.35],
      speed: 0.35,
      gait: "swim",
    };
  },
  flamingo: (pose = "idle0") => {
    const { s, idle } = poseFactors(pose);
    const lRx = s * 0.38;
    const rRx = -s * 0.38;
    const lLift = Math.max(0, s) * 0.1;
    const rLift = Math.max(0, -s) * 0.1;
    const neckDip = idle * 0.16;
    return {
      body: [
        cyl(-0.055, 0.38 + lLift, s * 0.14, 0.025, 0.78, 0xe47a94, { rx: -lRx }),
        cyl(0.055, 0.38 + rLift, -s * 0.14, 0.025, 0.78, 0xe47a94, { rx: -rRx }),
        ball(0, 0.89, 0, 0.185, 0.16, 0.3, 0xf692a8),
        box(0, 0.91, -0.26, 0.25, 0.075, 0.18, 0x2a2224),
        { ...ball(-0.16, 0.91, -0.02, 0.04, 0.11, 0.22, 0xeb7894), rz: 0.15 + Math.abs(s) * 0.12 },
        { ...ball(0.16, 0.91, -0.02, 0.04, 0.11, 0.22, 0xeb7894), rz: -0.15 - Math.abs(s) * 0.12 },
        cyl(0, 1.18 - neckDip * 0.4, 0.16 + neckDip * 0.5, 0.032, 0.62, 0xf692a8, { rx: 0.26 + neckDip * 1.4 }),
        ball(0, 1.5 - neckDip * 0.9, 0.23 + neckDip * 0.9, 0.068, 0.068, 0.078, 0xf8a0b4),
        cone(0, 1.44 - neckDip * 0.9, 0.33 + neckDip * 0.9, 0.032, 0.13, 0x2a2224, { rx: 2.2 }),
        ...eyes(0.044, 1.52 - neckDip * 0.9, 0.26 + neckDip * 0.9, 0.017),
      ],
      pattern: [ball(0, 0.95, -0.04, 0.16, 0.12, 0.22, 0xffffff)],
      style: "patches",
      accent: 0xd8406a,
      lod: [0.36, 1.56, 0.62],
      speed: 0.3,
      gait: "walk",
    };
  },
  penguin: (pose = "idle0") => {
    const { s, idle } = poseFactors(pose);
    const flap = Math.abs(s) * 0.42 + idle * 0.38;
    const lFootZ = 0.065 + s * 0.065;
    const rFootZ = 0.065 - s * 0.065;
    const lFootY = 0.025 + Math.max(0, s) * 0.035;
    const rFootY = 0.025 + Math.max(0, -s) * 0.035;
    return {
      body: [
        ball(0, 0.34, 0, 0.18, 0.32, 0.17, 0x262b34),
        ball(0, 0.32, 0.085, 0.14, 0.26, 0.105, 0xf6f4f0),
        ball(0, 0.69, 0.02, 0.12, 0.12, 0.12, 0x262b34),
        cone(0, 0.67, 0.15, 0.034, 0.1, 0xf2a02e, { rx: Math.PI / 2 }),
        ...eyes(0.055, 0.72, 0.11, 0.02),
        box(-0.18 - flap * 0.06, 0.38 + flap * 0.05, 0, 0.042, 0.27, 0.11, 0x262b34, { rz: 0.28 + flap }),
        box(0.18 + flap * 0.06, 0.38 + flap * 0.05, 0, 0.042, 0.27, 0.11, 0x262b34, { rz: -0.28 - flap }),
        box(-0.065, lFootY, lFootZ, 0.078, 0.032, 0.115, 0xf2a02e),
        box(0.065, rFootY, rFootZ, 0.078, 0.032, 0.115, 0xf2a02e),
      ],
      pattern: [
        ball(0, 0.63, 0.07, 0.11, 0.055, 0.085, 0xffffff),
        ball(-0.105, 0.66, 0.05, 0.042, 0.065, 0.042, 0xffffff),
        ball(0.105, 0.66, 0.05, 0.042, 0.065, 0.042, 0xffffff),
      ],
      style: "patches",
      accent: 0xf4b634,
      lod: [0.36, 0.8, 0.36],
      speed: 0.3,
      gait: "waddle",
    };
  },
  rabbit: (pose = "idle0") => {
    const { s, mid, idle } = poseFactors(pose);
    const leap = mid;
    const earBack = leap * 0.35;
    const earPerk = idle * 0.16;
    return {
      body: [
        ball(-0.08, 0.04 + leap * 0.04, -0.04 - leap * 0.12, 0.05, 0.04, 0.09, 0xd4c0a6),
        ball(0.08, 0.04 + leap * 0.04, -0.04 - leap * 0.12, 0.05, 0.04, 0.09, 0xd4c0a6),
        ball(-0.065, 0.05 + leap * 0.05, 0.13 + leap * 0.09 + s * 0.03, 0.035, 0.035, 0.055, 0xd8c4aa),
        ball(0.065, 0.05 + leap * 0.05, 0.13 + leap * 0.09 - s * 0.03, 0.035, 0.035, 0.055, 0xd8c4aa),
        ball(0, 0.17 + leap * 0.04, 0, 0.13, 0.13, 0.18 + leap * 0.04, 0xdecbb2),
        ball(0, 0.29 + leap * 0.04, 0.16 + leap * 0.04, 0.09, 0.085, 0.095, 0xe2d0b8),
        ball(0, 0.27 + leap * 0.04, 0.25 + leap * 0.04, 0.022, 0.018, 0.018, 0xd89498),
        { ...ball(-0.052, 0.43 + leap * 0.04, 0.12, 0.025, 0.12, 0.038, 0xd4c0a6), rx: -0.22 - earBack, rz: 0.24 - earPerk },
        { ...ball(0.052, 0.43 + leap * 0.04, 0.12, 0.025, 0.12, 0.038, 0xd4c0a6), rx: -0.22 - earBack, rz: -0.24 + earPerk },
        { ...ball(-0.052, 0.43 + leap * 0.04, 0.135, 0.014, 0.082, 0.018, 0xebb6ba), rx: -0.22 - earBack, rz: 0.24 - earPerk },
        { ...ball(0.052, 0.43 + leap * 0.04, 0.135, 0.014, 0.082, 0.018, 0xebb6ba), rx: -0.22 - earBack, rz: -0.24 + earPerk },
        ball(0, 0.18 + leap * 0.03, -0.18 - leap * 0.04, 0.052, 0.052, 0.052, 0xffffff),
        ...eyes(0.054, 0.32 + leap * 0.04, 0.21 + leap * 0.04, 0.018),
      ],
      pattern: [ball(0, 0.21, -0.02, 0.105, 0.075, 0.125, 0xffffff), ball(0, 0.32, 0.2, 0.042, 0.052, 0.032, 0xffffff)],
      style: "patches",
      accent: 0x6e5440,
      lod: [0.24, 0.44, 0.38],
      speed: 0.5,
      gait: "hop",
    };
  },
};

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
    ...(fill > 0 ? [box(0, 0.2 + fill * 0.0012, 0, 0.84, 0.04, 0.34, 0x4ab0dc)] : []),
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
    ball(0, 0.32, 0, 0.6, 0.38, 0.5, 0xa49c90),
    ball(0.38, 0.22, 0.24, 0.32, 0.24, 0.3, 0x948c80),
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
    ball(1.45, 0.12, -0.6, 0.16, 0.12, 0.14, 0xa49c90),
    ball(-1.3, 0.1, 0.8, 0.14, 0.1, 0.12, 0x948c80),
  ],
  hay: () => [
    cyl(-0.32, 0.32, 0, 0.32, 0.6, 0xe2c66a, { rz: Math.PI / 2 }),
    cyl(0.32, 0.32, 0.05, 0.32, 0.6, 0xd8b85a, { rz: Math.PI / 2 }),
    cyl(0, 0.82, 0.02, 0.3, 0.56, 0xe8cf78, { rz: Math.PI / 2, ry: 0.4 }),
  ],
};

export function itemGeometry(kind: string, fill = 100): THREE.BufferGeometry {
  if (kind !== "food" && kind !== "water") {
    const external = externalPropGeometry(kind);
    if (external) return external;
  }
  return compose((ITEM_PARTS[kind] ?? ITEM_PARTS.rock)(fill));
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
