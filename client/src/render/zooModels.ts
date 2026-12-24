/**
 * Studio-3D zoo animals and habitat items (vertex colors, merged per species).
 * Animals face +z, stand on y = 0, adult size in world units (a person is ~1.7).
 * 0.165: Upgraded sculpted proportions, expressive eyes with highlights, inner ears, manes,
 * horns, tusks, beaks, flippers, tufted tails and coat patterns across all 17 species.
 */
import * as THREE from "three";
import { box, compose, type Part } from "./models.ts";
import { externalPropGeometry } from "./externalModels.ts";

const EYE = 0x1a1816;
const EYE_SHINE = 0xfaf7f0;
const NOSE = 0x2e2622;
const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number): Part => ({ shape: "sphere", x, y, z, sx: rx, sy: ry, sz: rz, color });
const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color, ...rot });
const cone = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>): Part => ({ shape: "cone", x, y, z, sx: r, sy: h, sz: r, color, ...rot });

/** Four tapered legs (thick at the body, slimmer at the ankle) with hooves or round paws. */
function legs(halfW: number, halfL: number, height: number, r: number, color: number, hoof?: number): Part[] {
  const parts: Part[] = [];
  for (const [x, z] of [[-halfW, -halfL], [halfW, -halfL], [-halfW, halfL], [halfW, halfL]]) {
    parts.push({ shape: "cyl", x, y: height / 2, z, sx: r * 1.12, sy: height, sz: r * 0.82, color });
    if (hoof !== undefined) parts.push({ shape: "cyl", x, y: 0.055, z, sx: r * 0.9, sy: 0.11, sz: r * 0.98, color: hoof });
    else parts.push(ball(x, r * 0.44, z + r * 0.28, r * 1.0, r * 0.52, r * 1.2, color));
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

function stripes(rz: number, y: number, ry: number, rx: number, z0: number, color: number, count = 6): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < count; i += 1) {
    const z = z0 - rz * 0.8 + ((i + 0.5) * rz * 1.6) / count;
    const f = Math.sqrt(Math.max(0.05, 1 - ((z - z0) / rz) ** 2)) * 1.04;
    parts.push({ ...ball(0, y, z, rx * f, ry * f, (rz / count) * 0.34, color), rx: 0.2 });
  }
  return parts;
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

const MODELS: Record<string, () => AnimalModel> = {
  lion: () => ({
    body: [
      ...legs(0.25, 0.48, 0.56, 0.105, 0xcca058),
      ball(0, 0.82, -0.06, 0.36, 0.32, 0.66, 0xc89a52),
      ball(0, 0.72, 0.0, 0.28, 0.18, 0.52, 0xe8cc98),
      ball(0, 0.88, 0.44, 0.36, 0.36, 0.36, 0xd0a25a),
      ball(0, 1.06, 0.76, 0.24, 0.23, 0.23, 0xd6aa62),
      ball(0, 0.98, 0.96, 0.14, 0.11, 0.13, 0xedd09c),
      ball(-0.065, 0.93, 1.02, 0.075, 0.065, 0.07, 0xf4dcaf),
      ball(0.065, 0.93, 1.02, 0.075, 0.065, 0.07, 0xf4dcaf),
      ball(0, 1.01, 1.08, 0.05, 0.038, 0.038, 0x3a261e),
      // Rounded ears with warm inner ear
      ball(-0.17, 1.26, 0.72, 0.075, 0.075, 0.045, 0xb88a48),
      ball(0.17, 1.26, 0.72, 0.075, 0.075, 0.045, 0xb88a48),
      ball(-0.17, 1.26, 0.75, 0.04, 0.04, 0.025, 0xe8b88a),
      ball(0.17, 1.26, 0.75, 0.04, 0.04, 0.025, 0xe8b88a),
      ...eyes(0.095, 1.12, 0.95, 0.045),
      // Curved tail with dark fluffy tuft
      cyl(0, 0.82, -0.84, 0.042, 0.56, 0xb88a48, { rx: -0.88 }),
      ball(0, 0.62, -1.08, 0.095, 0.11, 0.095, 0x5c381c),
    ],
    pattern: [
      ball(0, 1.06, 0.58, 0.43, 0.43, 0.34, 0xffffff),
      ball(0, 0.92, 0.64, 0.34, 0.34, 0.26, 0xffffff),
    ],
    style: "mane",
    accent: 0x6a3c1a,
    lod: [0.75, 1.15, 1.85],
    speed: 0.35,
    gait: "walk",
  }),
  elephant: () => ({
    body: [
      ...legs(0.42, 0.62, 1.06, 0.21, 0x8d8c89, 0xdcd6ca),
      ball(0, 1.56, -0.05, 0.72, 0.66, 0.98, 0x8d8c89),
      ball(0, 1.86, 0.25, 0.58, 0.5, 0.55, 0x94938f),
      ball(0, 1.92, 0.94, 0.46, 0.46, 0.44, 0x979692),
      ball(0, 2.22, 0.88, 0.32, 0.2, 0.3, 0x9a9995),
      // Sculpted curved trunk with flared tip
      { shape: "cyl", x: 0, y: 1.44, z: 1.32, sx: 0.155, sy: 0.76, sz: 0.11, color: 0x8e8d89, rx: 0.14 },
      { shape: "cyl", x: 0, y: 0.96, z: 1.44, sx: 0.105, sy: 0.34, sz: 0.08, color: 0x888783, rx: 0.52 },
      ball(0, 0.82, 1.54, 0.085, 0.07, 0.09, 0x868581),
      // Broad ears with soft rosy inner lining
      { ...ball(-0.49, 1.88, 0.74, 0.075, 0.45, 0.38, 0x84837e), ry: -0.48 },
      { ...ball(0.49, 1.88, 0.74, 0.075, 0.45, 0.38, 0x84837e), ry: 0.48 },
      { ...ball(-0.47, 1.88, 0.77, 0.055, 0.35, 0.29, 0xb89c98), ry: -0.48 },
      { ...ball(0.47, 1.88, 0.77, 0.055, 0.35, 0.29, 0xb89c98), ry: 0.48 },
      // Curved ivory tusks
      cone(-0.22, 1.44, 1.3, 0.055, 0.46, 0xf6efe0, { rx: 2.25, rz: 0.12 }),
      cone(0.22, 1.44, 1.3, 0.055, 0.46, 0xf6efe0, { rx: 2.25, rz: -0.12 }),
      ...eyes(0.27, 2.02, 1.28, 0.052),
      cyl(0, 1.4, -1.04, 0.042, 0.62, 0x7c7b77, { rx: -0.3 }),
      ball(0, 1.12, -1.14, 0.07, 0.09, 0.07, 0x4e4c4a),
    ],
    pattern: [ball(0, 1.92, 0, 0.62, 0.2, 0.74, 0xffffff)],
    style: "patches",
    accent: 0x6a6662,
    lod: [1.45, 2.45, 2.45],
    speed: 0.25,
    gait: "walk",
  }),
  giraffe: () => ({
    body: [
      ...legs(0.22, 0.46, 1.32, 0.08, 0xe4b664, 0x4a3828),
      ball(0, 1.56, 0, 0.36, 0.36, 0.62, 0xe4b664),
      ball(0, 1.44, 0, 0.28, 0.2, 0.48, 0xf4dca8),
      { shape: "cyl", x: 0, y: 2.38, z: 0.5, sx: 0.105, sy: 1.66, sz: 0.175, color: 0xe4b664, rx: 0.42 },
      // Short dark dorsal mane ridge along the neck
      box(0, 2.42, 0.36, 0.05, 1.36, 0.08, 0x7a4a24, { rx: 0.42 }),
      { ...ball(0, 3.22, 0.88, 0.145, 0.155, 0.25, 0xeac070), rx: 0.34 },
      ball(0, 3.13, 1.09, 0.105, 0.095, 0.11, 0xf4d8a8),
      // Ossicones with dark tufted tips
      cyl(-0.075, 3.46, 0.78, 0.026, 0.22, 0x6a4830),
      cyl(0.075, 3.46, 0.78, 0.026, 0.22, 0x6a4830),
      ball(-0.075, 3.57, 0.78, 0.044, 0.044, 0.044, 0x3a2a20),
      ball(0.075, 3.57, 0.78, 0.044, 0.044, 0.044, 0x3a2a20),
      { ...ball(-0.16, 3.35, 0.76, 0.09, 0.038, 0.042, 0xdca858), rz: 0.4 },
      { ...ball(0.16, 3.35, 0.76, 0.09, 0.038, 0.042, 0xdca858), rz: -0.4 },
      ...eyes(0.115, 3.29, 0.99, 0.038),
      cyl(0, 1.42, -0.68, 0.03, 0.62, 0xcc9a50, { rx: -0.25 }),
      ball(0, 1.14, -0.76, 0.055, 0.075, 0.055, 0x5c381e),
    ],
    pattern: [
      ...spots(1.22, 1.6, 0.42, 0.75, 0xffffff, 11, 0.155),
      ...spots(0.95, 2.38, 0.64, 0.28, 0xffffff, 7, 0.095).map((p) => ({ ...p, z: p.z * 0.42 + 0.5 })),
    ],
    style: "spots",
    accent: 0x7c4a22,
    lod: [0.8, 3.55, 1.85],
    speed: 0.3,
    gait: "walk",
  }),
  zebra: () => ({
    body: [
      ...legs(0.2, 0.46, 0.76, 0.08, 0xf2eee6, 0x222224),
      ball(0, 1.02, 0, 0.32, 0.3, 0.63, 0xf2eee6),
      cyl(0, 1.34, 0.56, 0.125, 0.62, 0xf2eee6, { rx: 0.7 }),
      box(0, 1.52, 0.85, 0.2, 0.22, 0.48, 0xf2eee6, { rx: 0.4 }),
      ball(0, 1.44, 1.08, 0.1, 0.09, 0.08, 0x2e2e32),
      // Upright mohawk mane & pointed ears
      box(0, 1.48, 0.48, 0.055, 0.18, 0.54, 0x222226, { rx: 0.7 }),
      cone(-0.08, 1.72, 0.76, 0.038, 0.14, 0xf2eee6, { rz: 0.2 }),
      cone(0.08, 1.72, 0.76, 0.038, 0.14, 0xf2eee6, { rz: -0.2 }),
      ...eyes(0.105, 1.6, 0.86, 0.036),
      cyl(0, 1.0, -0.68, 0.03, 0.52, 0x26262a, { rx: -0.32 }),
      ball(0, 0.76, -0.76, 0.055, 0.075, 0.055, 0x1a1a1e),
    ],
    pattern: [
      ...stripes(0.63, 1.02, 0.3, 0.325, 0, 0xffffff, 8),
      ...legs(0.2, 0.46, 0.32, 0.085, 0xffffff).map((p) => ({ ...p, y: 0.56 })),
    ],
    style: "stripes",
    accent: 0x1c1c20,
    lod: [0.68, 1.75, 1.55],
    speed: 0.45,
    gait: "walk",
  }),
  kangaroo: () => ({
    body: [
      box(-0.16, 0.1, 0.16, 0.13, 0.08, 0.52, 0xa26f46),
      box(0.16, 0.1, 0.16, 0.13, 0.08, 0.52, 0xa26f46),
      ball(-0.16, 0.38, -0.05, 0.14, 0.27, 0.23, 0xb47e52),
      ball(0.16, 0.38, -0.05, 0.14, 0.27, 0.23, 0xb47e52),
      ball(0, 0.8, 0.05, 0.27, 0.43, 0.27, 0xb88254),
      ball(0, 0.69, 0.23, 0.18, 0.24, 0.09, 0xe4c49c),
      // Small front forepaws
      cyl(-0.16, 0.9, 0.24, 0.04, 0.24, 0xa67248, { rx: 1.05 }),
      cyl(0.16, 0.9, 0.24, 0.04, 0.24, 0xa67248, { rx: 1.05 }),
      ball(0, 1.24, 0.17, 0.145, 0.155, 0.22, 0xbc8656),
      ball(0, 1.22, 0.37, 0.042, 0.035, 0.035, NOSE),
      cone(-0.075, 1.46, 0.13, 0.052, 0.21, 0xa47046, { rz: 0.14 }),
      cone(0.075, 1.46, 0.13, 0.052, 0.21, 0xa47046, { rz: -0.14 }),
      ...eyes(0.078, 1.29, 0.32, 0.032),
      cyl(0, 0.3, -0.46, 0.075, 0.86, 0xa26f46, { rx: -1.1 }),
    ],
    pattern: [ball(0, 0.96, -0.02, 0.24, 0.24, 0.22, 0xffffff)],
    style: "patches",
    accent: 0x6e4a2e,
    lod: [0.52, 1.48, 1.05],
    speed: 0.6,
    gait: "hop",
  }),
  bear: () => ({
    body: [
      ...legs(0.31, 0.44, 0.52, 0.155, 0x6c4a30),
      ball(0, 0.86, -0.1, 0.49, 0.47, 0.7, 0x6c4a30),
      ball(0, 1.1, 0.28, 0.42, 0.38, 0.42, 0x735036),
      ball(0, 1.04, 0.74, 0.29, 0.27, 0.28, 0x765238),
      ball(0, 0.98, 0.99, 0.15, 0.12, 0.14, 0xa8825e),
      ball(0, 1.02, 1.12, 0.055, 0.042, 0.042, NOSE),
      ball(-0.2, 1.27, 0.68, 0.095, 0.095, 0.062, 0x5c3e28),
      ball(0.2, 1.27, 0.68, 0.095, 0.095, 0.062, 0x5c3e28),
      ball(-0.2, 1.27, 0.71, 0.055, 0.055, 0.032, 0xa48060),
      ball(0.2, 1.27, 0.71, 0.055, 0.055, 0.032, 0xa48060),
      ...eyes(0.115, 1.12, 0.97, 0.038),
      ball(0, 0.84, -0.78, 0.095, 0.085, 0.085, 0x5e4230),
    ],
    pattern: [ball(0, 1.14, 0.2, 0.44, 0.25, 0.52, 0xffffff)],
    style: "patches",
    accent: 0x3e2a1c,
    lod: [1.02, 1.44, 1.95],
    speed: 0.28,
    gait: "walk",
  }),
  monkey: () => ({
    body: [
      ...legs(0.12, 0.14, 0.3, 0.06, 0x725236),
      ball(0, 0.5, 0, 0.19, 0.27, 0.2, 0x7c5c3e),
      ball(0, 0.48, 0.12, 0.13, 0.18, 0.1, 0xe4c6a2),
      ball(0, 0.84, 0.04, 0.165, 0.165, 0.155, 0x7c5c3e),
      ball(0, 0.82, 0.16, 0.115, 0.105, 0.065, 0xe8caa6),
      ball(-0.18, 0.86, 0.02, 0.065, 0.075, 0.032, 0xdfb992),
      ball(0.18, 0.86, 0.02, 0.065, 0.075, 0.032, 0xdfb992),
      ...eyes(0.055, 0.87, 0.21, 0.026),
      cyl(-0.23, 0.5, 0.06, 0.042, 0.4, 0x725236, { rz: 0.38 }),
      cyl(0.23, 0.5, 0.06, 0.042, 0.4, 0x725236, { rz: -0.38 }),
      cyl(0, 0.64, -0.32, 0.032, 0.64, 0x725236, { rx: 0.7 }),
      ball(0, 0.9, -0.52, 0.05, 0.05, 0.05, 0x725236),
    ],
    pattern: [ball(0, 0.5, 0.09, 0.13, 0.18, 0.13, 0xffffff)],
    style: "patches",
    accent: 0xd8b088,
    lod: [0.46, 1.04, 0.52],
    speed: 0.55,
    gait: "hop",
  }),
  redpanda: () => ({
    body: [
      ...legs(0.11, 0.19, 0.19, 0.055, 0x2a1d17),
      ball(0, 0.32, 0, 0.165, 0.14, 0.3, 0xc2542c),
      ball(0, 0.42, 0.32, 0.14, 0.13, 0.13, 0xcc5e34),
      ball(0, 0.39, 0.43, 0.08, 0.058, 0.055, 0xf6efe0),
      ball(-0.075, 0.42, 0.41, 0.045, 0.038, 0.03, 0xf6efe0),
      ball(0.075, 0.42, 0.41, 0.045, 0.038, 0.03, 0xf6efe0),
      ball(0, 0.4, 0.48, 0.024, 0.02, 0.02, NOSE),
      cone(-0.095, 0.56, 0.3, 0.045, 0.095, 0xf6efe0),
      cone(0.095, 0.56, 0.3, 0.045, 0.095, 0xf6efe0),
      ...eyes(0.055, 0.45, 0.43, 0.022),
      cyl(0, 0.32, -0.46, 0.08, 0.46, 0xc2542c, { rx: -1.32 }),
    ],
    pattern: [
      cyl(0, 0.32, -0.36, 0.084, 0.07, 0xffffff, { rx: -1.32 }),
      cyl(0, 0.32, -0.5, 0.084, 0.07, 0xffffff, { rx: -1.32 }),
      cyl(0, 0.32, -0.63, 0.078, 0.06, 0xffffff, { rx: -1.32 }),
    ],
    style: "stripes",
    accent: 0x5c2414,
    lod: [0.38, 0.6, 0.96],
    speed: 0.4,
    gait: "walk",
  }),
  wolf: () => ({
    body: [
      ...legs(0.15, 0.35, 0.46, 0.062, 0x8a8680),
      ball(0, 0.64, -0.04, 0.23, 0.22, 0.48, 0x8a8680),
      ball(0, 0.7, 0.33, 0.22, 0.24, 0.22, 0xc0bab2),
      ball(0, 0.82, 0.54, 0.16, 0.15, 0.16, 0x928e88),
      { shape: "cyl", x: 0, y: 0.77, z: 0.72, sx: 0.05, sy: 0.25, sz: 0.085, color: 0xa8a39c, rx: Math.PI / 2 + 0.15 },
      ball(0, 0.75, 0.85, 0.035, 0.03, 0.032, NOSE),
      cone(-0.085, 1.0, 0.5, 0.052, 0.145, 0x7a7670, { rx: -0.15 }),
      cone(0.085, 1.0, 0.5, 0.052, 0.145, 0x7a7670, { rx: -0.15 }),
      ...eyes(0.075, 0.86, 0.65, 0.028),
      { shape: "cyl", x: 0, y: 0.58, z: -0.64, sx: 0.078, sy: 0.54, sz: 0.042, color: 0x7a7670, rx: -2.3 },
    ],
    pattern: [ball(0, 0.74, 0.02, 0.21, 0.13, 0.44, 0xffffff), ball(0, 0.7, 0.62, 0.11, 0.065, 0.11, 0xffffff)],
    style: "patches",
    accent: 0x3e3a38,
    lod: [0.46, 1.04, 1.35],
    speed: 0.5,
    gait: "walk",
  }),
  seal: () => ({
    body: [
      ball(0, 0.23, 0, 0.27, 0.23, 0.62, 0x7d848c),
      ball(0, 0.42, 0.52, 0.18, 0.18, 0.19, 0x868d94),
      ball(0, 0.37, 0.66, 0.09, 0.065, 0.065, 0xa2a8ae),
      ball(0, 0.39, 0.72, 0.032, 0.025, 0.025, NOSE),
      ...eyes(0.085, 0.47, 0.64, 0.032),
      box(-0.26, 0.08, 0.22, 0.26, 0.042, 0.15, 0x6a7078, { ry: 0.5 }),
      box(0.26, 0.08, 0.22, 0.26, 0.042, 0.15, 0x6a7078, { ry: -0.5 }),
      box(-0.09, 0.1, -0.64, 0.16, 0.04, 0.22, 0x6a7078, { ry: 0.25 }),
      box(0.09, 0.1, -0.64, 0.16, 0.04, 0.22, 0x6a7078, { ry: -0.25 }),
    ],
    pattern: spots(1.02, 0.31, 0.21, 0.52, 0xffffff, 10, 0.075),
    style: "spots",
    accent: 0x3a3e44,
    lod: [0.56, 0.62, 1.35],
    speed: 0.35,
    gait: "swim",
  }),
  flamingo: () => ({
    body: [
      cyl(-0.05, 0.38, 0, 0.025, 0.78, 0xe47a94),
      cyl(0.05, 0.38, 0.02, 0.025, 0.78, 0xe47a94),
      ball(0, 0.89, 0, 0.18, 0.16, 0.29, 0xf48ea4),
      box(0, 0.91, -0.26, 0.25, 0.075, 0.18, 0x2a2224),
      cyl(0, 1.18, 0.16, 0.032, 0.62, 0xf48ea4, { rx: 0.26 }),
      ball(0, 1.5, 0.23, 0.065, 0.065, 0.075, 0xf89eb2),
      cone(0, 1.44, 0.33, 0.032, 0.13, 0x2a2224, { rx: 2.2 }),
      ...eyes(0.044, 1.52, 0.26, 0.017),
    ],
    pattern: [ball(0, 0.95, -0.04, 0.16, 0.12, 0.22, 0xffffff)],
    style: "patches",
    accent: 0xd8406a,
    lod: [0.36, 1.56, 0.62],
    speed: 0.3,
    gait: "walk",
  }),
  otter: () => ({
    body: [
      ...legs(0.085, 0.16, 0.09, 0.042, 0x5c402a),
      ball(0, 0.17, 0, 0.11, 0.095, 0.28, 0x6e4f36),
      ball(0, 0.23, 0.27, 0.085, 0.08, 0.085, 0x7a593c),
      ball(0, 0.21, 0.34, 0.055, 0.045, 0.045, 0xd4c0a4),
      ball(0, 0.22, 0.38, 0.02, 0.016, 0.016, NOSE),
      ...eyes(0.038, 0.26, 0.34, 0.017),
      cone(0, 0.14, -0.38, 0.055, 0.34, 0x5c402a, { rx: -Math.PI / 2 }),
    ],
    pattern: [ball(0, 0.14, 0.08, 0.085, 0.065, 0.17, 0xffffff)],
    style: "patches",
    accent: 0xd0b48e,
    lod: [0.24, 0.38, 0.74],
    speed: 0.6,
    gait: "swim",
  }),
  penguin: () => ({
    body: [
      ball(0, 0.34, 0, 0.18, 0.32, 0.17, 0x262b34),
      ball(0, 0.32, 0.085, 0.14, 0.26, 0.105, 0xf6f4f0),
      ball(0, 0.69, 0.02, 0.12, 0.12, 0.12, 0x262b34),
      cone(0, 0.67, 0.15, 0.034, 0.1, 0xf2a02e, { rx: Math.PI / 2 }),
      ...eyes(0.055, 0.72, 0.11, 0.02),
      box(-0.18, 0.36, 0, 0.042, 0.26, 0.11, 0x262b34, { rz: 0.28 }),
      box(0.18, 0.36, 0, 0.042, 0.26, 0.11, 0x262b34, { rz: -0.28 }),
      box(-0.065, 0.025, 0.065, 0.075, 0.032, 0.11, 0xf2a02e),
      box(0.065, 0.025, 0.065, 0.075, 0.032, 0.11, 0xf2a02e),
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
  }),
  polarbear: () => ({
    body: [
      ...legs(0.31, 0.47, 0.52, 0.195, 0xeae6da),
      ball(0, 0.88, -0.12, 0.51, 0.49, 0.74, 0xf4f2ea),
      ball(0, 0.96, 0.42, 0.43, 0.43, 0.42, 0xf6f4ec),
      { shape: "cyl", x: 0, y: 0.96, z: 0.8, sx: 0.21, sy: 0.42, sz: 0.26, color: 0xf6f4ec, rx: 1.3 },
      ball(0, 0.98, 1.02, 0.24, 0.22, 0.26, 0xf8f6ee),
      ball(0, 0.9, 1.24, 0.125, 0.105, 0.105, 0xece8dc),
      ball(0, 0.94, 1.34, 0.055, 0.042, 0.038, NOSE),
      ball(-0.155, 1.18, 0.96, 0.075, 0.075, 0.055, 0xe6e2d6),
      ball(0.155, 1.18, 0.96, 0.075, 0.075, 0.055, 0xe6e2d6),
      ...eyes(0.105, 1.06, 1.2, 0.034),
      ball(0, 0.82, -0.86, 0.095, 0.085, 0.085, 0xeae6da),
    ],
    pattern: [ball(0, 0.64, 0.1, 0.37, 0.21, 0.56, 0xffffff)],
    style: "patches",
    accent: 0xd8cca8,
    lod: [1.04, 1.35, 2.35],
    speed: 0.28,
    gait: "walk",
  }),
  rabbit: () => ({
    body: [
      ball(0, 0.17, 0, 0.13, 0.13, 0.18, 0xdecbb2),
      ball(0, 0.29, 0.16, 0.09, 0.085, 0.095, 0xe2d0b8),
      ball(0, 0.27, 0.25, 0.022, 0.018, 0.018, 0xd89498),
      { ...ball(-0.052, 0.43, 0.12, 0.025, 0.115, 0.038, 0xd4c0a6), rx: -0.22, rz: 0.24 },
      { ...ball(0.052, 0.43, 0.12, 0.025, 0.115, 0.038, 0xd4c0a6), rx: -0.22, rz: -0.24 },
      { ...ball(-0.052, 0.43, 0.135, 0.014, 0.08, 0.018, 0xe8b2b6), rx: -0.22, rz: 0.24 },
      { ...ball(0.052, 0.43, 0.135, 0.014, 0.08, 0.018, 0xe8b2b6), rx: -0.22, rz: -0.24 },
      ball(0, 0.18, -0.18, 0.05, 0.05, 0.05, 0xffffff),
      ...eyes(0.054, 0.32, 0.21, 0.018),
    ],
    pattern: [ball(0, 0.21, -0.02, 0.105, 0.075, 0.125, 0xffffff), ball(0, 0.32, 0.2, 0.042, 0.052, 0.032, 0xffffff)],
    style: "patches",
    accent: 0x6e5440,
    lod: [0.24, 0.44, 0.38],
    speed: 0.5,
    gait: "hop",
  }),
  goat: () => ({
    body: [
      ...legs(0.13, 0.29, 0.44, 0.052, 0xe6decf, 0x3a3230),
      ball(0, 0.6, 0, 0.2, 0.19, 0.38, 0xf2eada),
      box(0, 0.8, 0.39, 0.145, 0.19, 0.25, 0xf2eada, { rx: 0.3 }),
      // Curved horns, perky ears & goat beard
      cone(-0.055, 0.98, 0.33, 0.028, 0.19, 0x867460, { rx: -0.55, rz: 0.16 }),
      cone(0.055, 0.98, 0.33, 0.028, 0.19, 0x867460, { rx: -0.55, rz: -0.16 }),
      { ...ball(-0.11, 0.86, 0.36, 0.055, 0.024, 0.03, 0xe6decf), rz: -0.3 },
      { ...ball(0.11, 0.86, 0.36, 0.055, 0.024, 0.03, 0xe6decf), rz: 0.3 },
      cone(0, 0.64, 0.49, 0.034, 0.12, 0xd8d0c0, { rx: Math.PI }),
      ...eyes(0.068, 0.84, 0.47, 0.022),
      cyl(0, 0.7, -0.4, 0.028, 0.16, 0xe6decf, { rx: -0.65 }),
    ],
    pattern: [ball(0, 0.66, -0.06, 0.16, 0.13, 0.22, 0xffffff), ball(0, 0.82, 0.43, 0.075, 0.085, 0.085, 0xffffff)],
    style: "patches",
    accent: 0x5a4636,
    lod: [0.42, 1.04, 0.94],
    speed: 0.45,
    gait: "walk",
  }),
  alpaca: () => ({
    body: [
      ...legs(0.15, 0.3, 0.62, 0.062, 0xecdbb8),
      // Fluffy sculpted wool fleece
      ball(0, 0.88, 0, 0.28, 0.27, 0.45, 0xf6e6c8),
      ball(0, 0.96, -0.18, 0.22, 0.2, 0.22, 0xf8ebd0),
      cyl(0, 1.28, 0.33, 0.11, 0.72, 0xf6e6c8, { rx: 0.15 }),
      ball(0, 1.66, 0.39, 0.14, 0.15, 0.16, 0xf8ebd0),
      box(0, 1.6, 0.54, 0.095, 0.085, 0.11, 0xecdbb8),
      ball(0, 1.61, 0.59, 0.025, 0.02, 0.02, NOSE),
      cone(-0.065, 1.86, 0.37, 0.032, 0.14, 0xecdbb8),
      cone(0.065, 1.86, 0.37, 0.032, 0.14, 0xecdbb8),
      ...eyes(0.084, 1.7, 0.51, 0.025),
      ball(0, 0.9, -0.46, 0.08, 0.09, 0.08, 0xf6e6c8),
    ],
    pattern: [ball(0, 0.95, -0.1, 0.24, 0.19, 0.28, 0xffffff), cyl(0, 1.28, 0.35, 0.115, 0.32, 0xffffff, { rx: 0.15 })],
    style: "patches",
    accent: 0x8a6a4c,
    lod: [0.58, 1.92, 1.05],
    speed: 0.35,
    gait: "walk",
  }),
};

const cache = new Map<string, { model: AnimalModel; body: THREE.BufferGeometry; pattern: THREE.BufferGeometry }>();

/** Cached Studio-3D species geometry with full genetic coat & pattern support. */
export function animalGeometry(species: string, detail = 1): { model: AnimalModel; body: THREE.BufferGeometry; pattern: THREE.BufferGeometry } {
  const key = species + ":" + detail;
  const hit = cache.get(key);
  if (hit) return hit;
  const model = (MODELS[species] ?? MODELS.goat)();
  const pattern = model.pattern.map((part) => ({ ...part, sx: part.sx * 1.04 + 0.006, sy: part.sy * 1.04 + 0.006, sz: part.sz * 1.04 + 0.006 }));
  const entry = { model, body: compose(model.body, detail), pattern: compose(pattern, detail) };
  cache.set(key, entry);
  return entry;
}

export function clearAnimalGeometryCache(): void {
  for (const entry of cache.values()) {
    if (!entry.body.userData?.external) entry.body.dispose();
    entry.pattern.dispose();
  }
  cache.clear();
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
