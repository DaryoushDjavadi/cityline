/** Rocks, dunes and everything that lies on a beach. Rocks are pale and get the colour of their coast as a tint. */
import * as THREE from "three";
import { compose, box, type Part } from "./models.ts";
import { ARCH_LEG } from "./coastPlan.ts";

const STONE = 0xf0ebe1;
const LIGHT = 0xffffff;
const DARK = 0xd6d0c8;
const MOSS = 0xb9d277;

const blob = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color = STONE, rz = 0): Part => ({ shape: "blob", x, y, z, sx, sy, sz, color, rz });

/** Dark and wet where the sea reaches, and every flat piece a slightly different shade. */
function weathered(parts: Part[], wet = 0.75): THREE.BufferGeometry {
  const geometry = compose(parts);
  const at = geometry.getAttribute("position");
  const color = geometry.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i += 1) {
    const y = at.getY(i);
    const layer = 0.94 + 0.06 * Math.sin(y * 2.6 + at.getX(i) * 0.4);
    const k = layer * (y < wet ? 0.62 : y < wet + 0.7 ? 0.85 : 1);
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
  return geometry;
}

export const rockModels = {
  /** Eleven metres of broken wall, seen from the sea side (+z). */
  cliff: (): THREE.BufferGeometry => weathered([
    blob(-3.7, 1.5, 0.2, 2.7, 3, 2.3, DARK), blob(-0.7, 2, -0.5, 2.7, 3.7, 2.4), blob(2.6, 1.6, 0.1, 2.6, 3.1, 2.2), blob(5, 0.9, -0.3, 1.7, 2, 1.8, DARK),
    blob(-5.4, 0.8, -0.4, 1.5, 1.8, 1.7), blob(0.9, 0.9, 1.7, 1.7, 1.7, 1.3, DARK), blob(-2.4, 0.5, 2.4, 1.2, 1, 1.1, LIGHT), blob(3.7, 0.4, 2.2, 1.1, 0.9, 1),
    blob(-0.8, 5, -0.7, 1.9, 0.75, 1.7, MOSS), blob(-3.8, 3.9, 0, 1.8, 0.6, 1.5, MOSS), blob(2.7, 4.1, -0.1, 1.7, 0.6, 1.4, MOSS),
  ]),
  needle: (): THREE.BufferGeometry => weathered([
    blob(0, 1, 0, 2.3, 2.4, 2.1, DARK), blob(0.1, 4, 0, 1.6, 3.2, 1.5), blob(-0.15, 7.4, 0.1, 1.05, 2.8, 1), blob(0.05, 10, 0, 0.55, 1.6, 0.5, LIGHT),
    blob(2.3, 0.5, 1, 1.1, 1.4, 1), blob(-2, 0.3, -1.1, 1, 1, 1.1, DARK),
  ]),
  stack: (): THREE.BufferGeometry => weathered([
    blob(0, 1.2, 0, 3.6, 2.6, 3.1, DARK), blob(0.3, 3.8, -0.1, 3, 2.7, 2.7), blob(-0.4, 5.7, 0.2, 2.5, 1.7, 2.3, LIGHT), blob(-0.2, 7.2, 0.1, 2.3, 0.65, 2.1, MOSS),
    blob(3.2, 0.7, 1.4, 1.3, 1.6, 1.2), blob(-3.1, 0.4, 1.7, 1.2, 1.1, 1.3), blob(1.2, 0.3, -3.1, 1.3, 1, 1, DARK),
  ]),
  arch: (): THREE.BufferGeometry => weathered([
    blob(-ARCH_LEG, 1.6, 0, 2.5, 3, 2.3, DARK), blob(-ARCH_LEG + 0.2, 5, 0, 1.9, 2.8, 1.9), blob(-ARCH_LEG + 1.4, 8, 0, 2.1, 2, 2),
    blob(-2.4, 9.8, 0, 2.6, 1.5, 1.9), blob(1.2, 10.1, 0, 2.6, 1.4, 1.9, LIGHT), blob(4.4, 9, 0, 2.3, 1.7, 2),
    blob(ARCH_LEG - 0.2, 6.2, 0, 2.2, 2.9, 2.1), blob(ARCH_LEG, 2, 0, 2.8, 3.2, 2.6, DARK), blob(ARCH_LEG + 2.4, 0.6, 1.2, 1.5, 1.5, 1.4), blob(-ARCH_LEG - 2.1, 0.5, -0.9, 1.4, 1.2, 1.2),
    blob(0, 11.3, 0, 3.2, 0.6, 1.5, MOSS), blob(ARCH_LEG - 0.6, 9.4, 0, 1.7, 0.6, 1.4, MOSS),
  ]),
  /** A long hall in the rock that a boat drives through. */
  grotto: (): THREE.BufferGeometry => weathered([
    ...[-4.4, 0, 4.4].flatMap((z, k) => [
      blob(-ARCH_LEG - 0.3, 1.8, z, 2.7, 3.3, 2.9, k === 1 ? STONE : DARK), blob(ARCH_LEG + 0.3, 1.8, z, 2.7, 3.4, 2.9, k === 1 ? DARK : STONE),
      blob(-ARCH_LEG + 0.6, 5.6, z, 2.3, 2.7, 2.8), blob(ARCH_LEG - 0.6, 5.7, z, 2.3, 2.8, 2.8),
      blob(-2.4, 8.7, z, 3.2, 1.7, 2.9, k === 1 ? LIGHT : STONE), blob(2.4, 8.8, z, 3.2, 1.8, 2.9),
      blob(k - 1, 10.3, z, 4.2, 0.7, 2.6, MOSS),
    ]),
    blob(-ARCH_LEG - 2.6, 0.7, 6, 1.6, 1.5, 1.5), blob(ARCH_LEG + 2.7, 0.6, -5.4, 1.6, 1.4, 1.6, DARK),
  ]),
  boulders: (): THREE.BufferGeometry => weathered([
    { shape: "sphere", x: 0, y: 0.1, z: 0, sx: 1.5, sy: 1.05, sz: 1.3, color: STONE }, { shape: "sphere", x: 1.9, y: 0, z: 0.5, sx: 1, sy: 0.75, sz: 1.1, color: DARK },
    { shape: "sphere", x: -1.6, y: 0, z: 0.9, sx: 0.9, sy: 0.65, sz: 0.8, color: LIGHT }, { shape: "sphere", x: 0.5, y: 0, z: -1.7, sx: 1.1, sy: 0.7, sz: 0.9, color: DARK },
    { shape: "sphere", x: -1.7, y: -0.05, z: -1.2, sx: 0.7, sy: 0.5, sz: 0.7, color: STONE },
  ], 0.35),
  /** Round stones around a little water with two starfish in it. */
  pool: (): THREE.BufferGeometry => {
    const parts: Part[] = [];
    for (let k = 0; k < 9; k += 1) {
      const a = (k / 9) * Math.PI * 2;
      const r = 1.9 + ((k * 7) % 3) * 0.16;
      const s = 0.55 + ((k * 5) % 4) * 0.13;
      parts.push({ shape: "sphere", x: Math.cos(a) * r, y: 0.1, z: Math.sin(a) * r * 0.8, sx: s * 1.15, sy: s * 0.72, sz: s, color: [STONE, DARK, LIGHT][k % 3]! });
    }
    parts.push({ shape: "sphere", x: 0, y: 0.1, z: 0, sx: 1.9, sy: 0.06, sz: 1.5, color: 0x4fb7b4 }, { shape: "sphere", x: 0.1, y: 0.13, z: 0, sx: 1.2, sy: 0.06, sz: 0.9, color: 0x2f8f98 });
    parts.push(...starfish(0.7, 0.2, 0.3, 0.3, 0xe8652d), ...starfish(-0.8, 0.2, -0.2, 0.24, 0xd9482c));
    return compose(parts);
  },
} as const;

function starfish(x: number, y: number, z: number, size: number, color: number): Part[] {
  return [0, 1, 2, 3, 4].map((k) => {
    const a = (k / 5) * Math.PI * 2;
    return box(x + Math.sin(a) * size * 0.45, y, z + Math.cos(a) * size * 0.45, size * 0.34, size * 0.22, size * 0.95, color, { ry: a });
  });
}

const tuft = (x: number, y: number, z: number, s: number): Part[] => [
  { shape: "cone", x, y: y + 0.42 * s, z, sx: 0.1 * s, sy: 0.95 * s, sz: 0.1 * s, color: 0x9aa95c },
  { shape: "cone", x: x + 0.16 * s, y: y + 0.36 * s, z: z + 0.07 * s, sx: 0.09 * s, sy: 0.8 * s, sz: 0.09 * s, color: 0xb9b768, rz: -0.36 },
  { shape: "cone", x: x - 0.15 * s, y: y + 0.36 * s, z: z - 0.06 * s, sx: 0.09 * s, sy: 0.82 * s, sz: 0.09 * s, color: 0x879950, rz: 0.34 },
  { shape: "cone", x, y: y + 0.33 * s, z: z - 0.17 * s, sx: 0.08 * s, sy: 0.75 * s, sz: 0.08 * s, color: 0xc4be74, rx: -0.38 },
];

const PARASOL_CREAM = 0xf6ebd9;
/** A sunshade with a coloured and a cream half, two towels, a bag and a ball. */
function towels(one: number, two: number): Part[] {
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 1.05, z: 0, sx: 0.045, sy: 2.2, sz: 0.045, color: 0xe8dcc4, rz: 0.1 },
    { shape: "cone", x: -0.12, y: 2.2, z: 0, sx: 1.75, sy: 0.55, sz: 1.75, color: one, rz: 0.1 },
    { shape: "cone", x: -0.13, y: 2.36, z: 0, sx: 1, sy: 0.36, sz: 1, color: PARASOL_CREAM, rz: 0.1 },
    { shape: "sphere", x: 0.75, y: 0.24, z: -1.35, sx: 0.24, sy: 0.24, sz: 0.24, color: 0xf5b83a },
    box(-0.2, 0.2, -1.1, 0.5, 0.4, 0.3, 0x2f9c9c), box(-0.2, 0.42, -1.1, 0.52, 0.07, 0.32, PARASOL_CREAM),
  ];
  for (const [x, main, stripe] of [[-1.05, two, PARASOL_CREAM], [1.0, PARASOL_CREAM, one]] as const) {
    parts.push(box(x, 0.06, 0.3, 0.95, 0.06, 1.9, main, { ry: x * 0.08 }));
    for (const z of [-0.5, 0.05, 0.6]) parts.push(box(x, 0.075, 0.3 + z, 0.96, 0.05, 0.16, stripe, { ry: x * 0.08 }));
  }
  return parts;
}

const SAND = 0xffffff;
const WETSAND = 0xdccbb4;

export const beachModels = {
  dune: (): THREE.BufferGeometry => compose([
    { shape: "sphere", x: 0, y: -0.1, z: 0, sx: 4.6, sy: 1.05, sz: 2.2, color: SAND }, { shape: "sphere", x: -3, y: -0.12, z: 0.8, sx: 2.8, sy: 0.7, sz: 1.7, color: SAND },
    { shape: "sphere", x: 3.1, y: -0.12, z: -0.6, sx: 2.7, sy: 0.62, sz: 1.6, color: SAND },
    ...tuft(-0.8, 0.8, 0.1, 1.15), ...tuft(0.9, 0.78, -0.3, 1), ...tuft(2.2, 0.5, -0.5, 1.1), ...tuft(-2.6, 0.5, 0.5, 1.05), ...tuft(-1.8, 0.62, -0.5, 0.8), ...tuft(3.6, 0.35, -0.2, 0.75), ...tuft(0.1, 0.72, 0.9, 0.7),
  ]),
  /** What the sea leaves behind: a log, shells, a starfish and weed. */
  finds: (): THREE.BufferGeometry => compose([
    { shape: "cyl", x: 0, y: 0.2, z: 0, sx: 0.15, sy: 2.8, sz: 0.19, color: 0xb9ab96, rz: Math.PI / 2 - 0.05 }, { shape: "cyl", x: 0.7, y: 0.42, z: 0.24, sx: 0.06, sy: 0.9, sz: 0.08, color: 0xa89a86, rz: 0.9, rx: 0.5 },
    ...starfish(1.5, 0.08, 1.3, 0.42, 0xe8652d),
    { shape: "sphere", x: -1.2, y: 0.06, z: 1.1, sx: 0.17, sy: 0.09, sz: 0.14, color: 0xfbeee2 }, { shape: "sphere", x: -0.8, y: 0.05, z: 1.45, sx: 0.12, sy: 0.07, sz: 0.11, color: 0xf2b9a6 },
    { shape: "cone", x: 0.4, y: 0.08, z: 1.6, sx: 0.14, sy: 0.34, sz: 0.14, color: 0xe9cda4, rz: 1.4 }, { shape: "sphere", x: 2.3, y: 0.05, z: 0.4, sx: 0.13, sy: 0.07, sz: 0.12, color: 0xfbeee2 },
    { shape: "sphere", x: -2, y: 0.03, z: -0.8, sx: 0.75, sy: 0.07, sz: 0.26, color: 0x5f7440 }, { shape: "sphere", x: -1.5, y: 0.03, z: -1.05, sx: 0.5, sy: 0.08, sz: 0.2, color: 0x6e6a38 }, { shape: "sphere", x: 1.9, y: 0.03, z: -1, sx: 0.6, sy: 0.07, sz: 0.2, color: 0x5f7440 },
  ]),
  towels: (): THREE.BufferGeometry => compose(towels(0xd9482c, 0x2f9c9c)),
  towels2: (): THREE.BufferGeometry => compose(towels(0x2f9c9c, 0xf5b83a)),
  castle: (): THREE.BufferGeometry => compose([
    { shape: "sphere", x: 0, y: 0, z: 0, sx: 1.25, sy: 0.24, sz: 1.15, color: WETSAND }, box(0, 0.42, 0, 0.8, 0.5, 0.8, WETSAND),
    ...([[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const).flatMap(([x, z]): Part[] => [{ shape: "cyl", x, y: 0.5, z, sx: 0.19, sy: 0.72, sz: 0.23, color: WETSAND }, { shape: "cone", x, y: 1, z, sx: 0.24, sy: 0.3, sz: 0.24, color: WETSAND }]),
    { shape: "cyl", x: 0, y: 0.85, z: 0, sx: 0.23, sy: 0.6, sz: 0.26, color: WETSAND }, { shape: "cyl", x: 0, y: 1.4, z: 0, sx: 0.015, sy: 0.6, sz: 0.015, color: 0x8a6d4b }, box(0.14, 1.6, 0, 0.26, 0.17, 0.02, 0xd9482c),
    { shape: "cyl", x: 1.5, y: 0.17, z: 0.7, sx: 0.2, sy: 0.32, sz: 0.15, color: 0xf5b83a }, box(1.35, 0.06, 1.25, 0.1, 0.05, 0.6, 0x2f9c9c, { ry: 0.6 }),
  ]),
  volley: (): THREE.BufferGeometry => compose([
    ...([-2.6, 2.6] as const).map((x): Part => ({ shape: "cyl", x, y: 1.15, z: 0, sx: 0.07, sy: 2.4, sz: 0.07, color: 0xe8652d })),
    box(0, 2.15, 0, 5.2, 0.09, 0.05, PARASOL_CREAM), box(0, 1.35, 0, 5.2, 0.06, 0.05, PARASOL_CREAM), box(0, 1.75, 0, 5.2, 0.04, 0.03, 0xe4d7c2),
    ...[-2, -1.33, -0.67, 0, 0.67, 1.33, 2].map((x) => box(x, 1.75, 0, 0.04, 0.8, 0.03, 0xe4d7c2)),
    ...([-3.2, 3.2] as const).map((z) => box(0, 0.05, z, 5.2, 0.05, 0.09, 0x2f9c9c)), ...([-2.6, 2.6] as const).map((x) => box(x, 0.05, 0, 0.09, 0.05, 6.4, 0x2f9c9c)),
    { shape: "sphere", x: 1.1, y: 0.24, z: 1.6, sx: 0.24, sy: 0.24, sz: 0.24, color: 0xf5b83a },
  ]),
  crab: (): THREE.BufferGeometry => compose([
    { shape: "sphere", x: 0, y: 0.16, z: 0, sx: 0.24, sy: 0.12, sz: 0.17, color: 0xd9482c },
    ...([-1, 1] as const).flatMap((s): Part[] => [
      { shape: "sphere", x: s * 0.27, y: 0.18, z: 0.17, sx: 0.09, sy: 0.07, sz: 0.11, color: 0xe8652d }, { shape: "sphere", x: s * 0.07, y: 0.29, z: 0.12, sx: 0.03, sy: 0.04, sz: 0.03, color: 0x3a2c33 },
      box(s * 0.29, 0.08, -0.02, 0.2, 0.03, 0.03, 0xb93a22, { rz: s * -0.5 }), box(s * 0.28, 0.08, -0.11, 0.2, 0.03, 0.03, 0xb93a22, { rz: s * -0.5 }), box(s * 0.28, 0.08, 0.07, 0.2, 0.03, 0.03, 0xb93a22, { rz: s * -0.5 }),
    ]),
  ]),
} as const;
