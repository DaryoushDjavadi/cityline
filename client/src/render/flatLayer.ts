/**
 * Studio-grade 2×2 flat rides: Karussell, Riesenrad, Autoscooter and Aussichtsturm. Each sits on four park
 * tiles (4×4 world units). Open rides animate; a lap timer docks the shared visitor queue.
 * 0.165: Major visual & procedural animation overhaul — open-spoke truss Ferris wheel with upright open
 * gondolas, Victorian scalloped carousel with prancing bob, open steel-lattice observation tower, fairground
 * bumper-car pavilion with individually weaving retro cars, and procedural chase lighting per ride.
 */
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import {
  FLAT_INFO,
  PARK_SIZE,
  PARK_TILE,
  flatTiles,
  parkXY,
  type FlatKind,
  type FlatRide,
} from "../../../shared/src/index.ts";
import { ballPart as ball, box, compose as merge, cylPart as cyl, type Part } from "./models.ts";
import { parkStyle } from "./modelStyle.ts";

const compose = (parts: Part[]): THREE.BufferGeometry => merge(parkStyle(parts));

const PARK_HALF = (PARK_SIZE * PARK_TILE) / 2;

export function flatWorld(tile: number): { x: number; z: number } {
  const tiles = flatTiles(tile);
  if (tiles.length === 0) return { x: 0, z: 0 };
  // Center of the 2×2: midway between the first (NW) and last (SE) tile centres.
  const a = tileCenter(tiles[0]);
  const b = tileCenter(tiles[3] ?? tiles[0]);
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

function tileCenter(tile: number): { x: number; z: number } {
  const { x, y } = parkXY(tile);
  return { x: (x + 0.5) * PARK_TILE - PARK_HALF, z: (y + 0.5) * PARK_TILE - PARK_HALF };
}

const WOOD = 0x8a5a34;
const WOOD_DARK = 0x5c3a22;
const WOOD_LIGHT = 0xc99658;
const IRON = 0x263830;
const STEEL = 0x566878;
const STEEL_LIGHT = 0x8a9aa8;
const CREAM = 0xf4ead2;
const RED = 0xd94332;
const CRIMSON = 0x9e2a24;
const GOLD = 0xf0be42;
const BRASS = 0xd8a638;
const BLUE = 0x2e6fd0;
const TEAL = 0x3fa8bf;

const GONDOLA_COLORS = [RED, BLUE, GOLD, 0x38984c, 0xd8488a, 0xe87a2e, TEAL, 0x8648b8];
const BUMPER_COLORS = [RED, BLUE, GOLD, 0x4eb84e, 0xe8529a, TEAL];

/** Helper: build a genuinely hollow polygonal ring in the XY plane (for Ferris wheel rims). */
function ringXY(radius: number, z: number, thickness: number, depth: number, segments: number, color: number): Part[] {
  const out: Part[] = [];
  const segLen = 2 * radius * Math.sin(Math.PI / segments) * 1.04;
  for (let i = 0; i < segments; i += 1) {
    const a = ((i + 0.5) / segments) * Math.PI * 2;
    const x = Math.sin(a) * radius;
    const y = Math.cos(a) * radius;
    out.push(box(x, y, z, segLen, thickness, depth, color, { rz: -a }));
  }
  return out;
}

/** Helper: build a hollow polygonal ring in the XZ plane (for carousel railings / tower safety rails). */
function ringXZ(radius: number, y: number, thickness: number, height: number, segments: number, color: number, skipIndex = -1): Part[] {
  const out: Part[] = [];
  const segLen = 2 * radius * Math.sin(Math.PI / segments) * 1.03;
  for (let i = 0; i < segments; i += 1) {
    if (i === skipIndex) continue;
    const a = ((i + 0.5) / segments) * Math.PI * 2;
    const x = Math.sin(a) * radius;
    const z = Math.cos(a) * radius;
    out.push(box(x, y, z, segLen, height, thickness, color, { ry: a }));
  }
  return out;
}

function carouselParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.78, 0.12, 3.78, 0xcabfa8),
    cyl(0, 0.17, 0, 1.88, 0.14, WOOD_DARK),
    cyl(0, 0.25, 0, 1.82, 0.06, WOOD),
    cyl(0, 0.29, 0, 1.79, 0.04, GOLD),
    cyl(0, 0.68, 0, 0.46, 0.82, CRIMSON),
    cyl(0, 0.52, 0, 0.49, 0.07, GOLD),
    cyl(0, 0.88, 0, 0.49, 0.07, GOLD),
    cyl(0, 1.12, 0, 0.4, 0.14, CREAM),
    cyl(0, 1.92, 0, 0.3, 1.54, CREAM),
    cyl(0, 1.58, 0, 0.34, 0.06, GOLD),
    cyl(0, 2.56, 0, 0.35, 0.08, GOLD),
    box(0, 0.16, 1.86, 0.96, 0.12, 0.36, WOOD),
    box(0, 0.24, 1.78, 0.86, 0.06, 0.24, WOOD_LIGHT),
    cyl(-0.48, 0.92, 1.82, 0.04, 1.56, IRON),
    cyl(0.48, 0.92, 1.82, 0.04, 1.56, IRON),
    box(0, 1.72, 1.82, 1.06, 0.16, 0.09, IRON),
    box(0, 1.72, 1.82, 0.96, 0.09, 0.11, CREAM),
    ball(-0.48, 1.76, 1.82, 0.065, GOLD),
    ball(0.48, 1.76, 1.82, 0.065, GOLD),
  ];
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
    const x = Math.sin(a) * 1.84;
    const z = Math.cos(a) * 1.84;
    base.push(cyl(x, 0.48, z, 0.032, 0.5, IRON));
    base.push(ball(x, 0.75, z, 0.052, GOLD));
  }
  base.push(...ringXZ(1.84, 0.62, 0.03, 0.04, 10, BRASS, 0));

  const spin: Part[] = [
    cyl(0, 0.32, 0, 1.7, 0.07, WOOD_LIGHT),
    cyl(0, 0.36, 0, 1.58, 0.02, 0x2c6a4a),
    cyl(0, 0.372, 0, 1.18, 0.015, WOOD_LIGHT),
    cyl(0, 2.80, 0, 1.9, 0.24, CRIMSON),
    cyl(0, 2.93, 0, 1.95, 0.06, GOLD),
    cyl(0, 2.67, 0, 1.93, 0.05, GOLD),
    { shape: "cone", x: 0, y: 3.38, z: 0, sx: 1.94, sy: 0.88, sz: 1.94, color: RED },
    { shape: "cone", x: 0, y: 3.39, z: 0, sx: 1.82, sy: 0.84, sz: 1.82, color: CREAM, ry: Math.PI / 8 },
    cyl(0, 3.84, 0, 0.26, 0.16, GOLD),
    cyl(0, 3.96, 0, 0.18, 0.12, RED),
    { shape: "cone", x: 0, y: 4.22, z: 0, sx: 0.13, sy: 0.44, sz: 0.13, color: GOLD },
    ball(0, 4.46, 0, 0.08, CREAM),
  ];
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const sx = Math.sin(a) * 1.91;
    const sz = Math.cos(a) * 1.91;
    spin.push(box(sx, 2.64, sz, 0.22, 0.1, 0.05, i % 2 === 0 ? CREAM : GOLD, { ry: a }));
    if (i % 2 === 0) spin.push(ball(Math.sin(a) * 1.9, 3.0, Math.cos(a) * 1.9, 0.075, GOLD));
  }
  const horses = [0xf7f2e8, 0xc8884e, 0x3b3530, 0xe8c492, 0xf5efe6, 0x9c5a34, 0xd8a86a, 0x4b423c];
  const manes = [0xd8c6a2, 0x5c341a, 0x1e1a18, 0xf4ebd6, 0xc4a474, 0x3a2012, 0x7c4a24, 0x221e1c];
  const saddles = [RED, BLUE, GOLD, 0x38984c, 0xd8488a, 0xe87a2e, TEAL, 0x8648b8];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 1.28 : 1.02;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const hY = i % 2 === 0 ? 1.04 : 0.88;
    const tangent = a + Math.PI / 2;
    const fx = Math.cos(a);
    const fz = -Math.sin(a);
    spin.push(cyl(x, 1.52, z, 0.032, 2.34, GOLD));
    spin.push(ball(x, 0.4, z, 0.055, BRASS));
    spin.push(box(x, hY, z, 0.25, 0.25, 0.58, horses[i]!, { ry: tangent }));
    spin.push(ball(x + fx * 0.19, hY + 0.02, z + fz * 0.19, 0.135, horses[i]!));
    spin.push(ball(x - fx * 0.19, hY + 0.02, z - fz * 0.19, 0.135, horses[i]!));
    spin.push(box(x, hY + 0.10, z, 0.28, 0.10, 0.27, saddles[i]!, { ry: tangent }));
    spin.push(box(x, hY + 0.15, z, 0.29, 0.03, 0.22, GOLD, { ry: tangent }));
    spin.push(box(x + fx * 0.24, hY + 0.22, z + fz * 0.24, 0.13, 0.32, 0.15, horses[i]!, { ry: tangent, rx: 0.35 }));
    spin.push(box(x + fx * 0.19, hY + 0.25, z + fz * 0.19, 0.06, 0.26, 0.10, manes[i]!, { ry: tangent, rx: 0.35 }));
    spin.push(box(x + fx * 0.32, hY + 0.35, z + fz * 0.32, 0.12, 0.13, 0.23, horses[i]!, { ry: tangent, rx: -0.2 }));
    spin.push(box(x - fx * 0.31, hY - 0.04, z - fz * 0.31, 0.07, 0.24, 0.08, manes[i]!, { ry: tangent, rx: -0.45 }));
    spin.push(cyl(x + fx * 0.20, hY - 0.19, z + fz * 0.20, 0.038, 0.30, horses[i]!, { rx: -0.35 }));
    spin.push(cyl(x - fx * 0.20, hY - 0.19, z - fz * 0.20, 0.038, 0.30, horses[i]!, { rx: 0.3 }));
  }
  return { base, spin };
}

/** Open-sided panoramic Ferris wheel gondola (counter-rotated upright in FlatLayer.step). */
function wheelGondolaGeometry(color: number): THREE.BufferGeometry {
  const parts: Part[] = [
    cyl(0, 0.18, 0, 0.042, 0.54, GOLD, { rx: Math.PI / 2 }),
    box(0, 0.14, 0.24, 0.045, 0.14, 0.045, IRON),
    box(0, 0.14, -0.24, 0.045, 0.14, 0.045, IRON),
    box(0, 0.10, 0, 0.56, 0.055, 0.58, CREAM),
    box(0, 0.135, 0, 0.44, 0.04, 0.46, color),
    box(0, 0.07, 0.28, 0.58, 0.03, 0.03, GOLD),
    box(0, 0.07, -0.28, 0.58, 0.03, 0.03, GOLD),
    cyl(-0.24, -0.37, 0.24, 0.018, 0.94, IRON),
    cyl(0.24, -0.37, 0.24, 0.018, 0.94, IRON),
    cyl(-0.24, -0.37, -0.24, 0.018, 0.94, IRON),
    cyl(0.24, -0.37, -0.24, 0.018, 0.94, IRON),
    box(0, -0.84, 0, 0.54, 0.06, 0.54, WOOD_DARK),
    box(0, -0.70, 0.25, 0.54, 0.24, 0.04, color),
    box(0, -0.70, -0.25, 0.54, 0.24, 0.04, color),
    box(-0.25, -0.70, 0, 0.04, 0.24, 0.52, color),
    box(0.25, -0.70, 0, 0.04, 0.24, 0.52, color),
    box(0, -0.57, 0.25, 0.56, 0.025, 0.03, GOLD),
    box(0, -0.57, -0.25, 0.56, 0.025, 0.03, GOLD),
    box(0, -0.60, 0, 0.46, 0.05, 0.28, WOOD_LIGHT),
  ];
  return compose(parts);
}

function wheelParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.78, 0.12, 3.78, 0xcabfa8),
    box(0, 0.18, 0, 2.24, 0.16, 1.5, WOOD),
    box(0, 0.12, 0.88, 1.4, 0.08, 0.34, WOOD_DARK),
    box(0, 0.27, 0.74, 1.4, 0.06, 0.24, WOOD_LIGHT),
    cyl(-0.98, 0.46, 0.62, 0.04, 0.48, IRON),
    cyl(0.98, 0.46, 0.62, 0.04, 0.48, IRON),
    ball(-0.98, 0.72, 0.62, 0.065, 0xfff0b8),
    ball(0.98, 0.72, 0.62, 0.065, 0xfff0b8),
    box(-0.74, 0.56, 0.62, 0.5, 0.04, 0.04, GOLD),
    box(0.74, 0.56, 0.62, 0.5, 0.04, 0.04, GOLD),
    box(-1.05, 0.2, 0.42, 0.32, 0.22, 0.28, STEEL),
    box(1.05, 0.2, 0.42, 0.32, 0.22, 0.28, STEEL),
    box(-1.05, 0.2, -0.42, 0.32, 0.22, 0.28, STEEL),
    box(1.05, 0.2, -0.42, 0.32, 0.22, 0.28, STEEL),
    box(-0.58, 1.46, 0.42, 0.13, 2.74, 0.13, IRON, { rz: 0.34 }),
    box(0.58, 1.46, 0.42, 0.13, 2.74, 0.13, IRON, { rz: -0.34 }),
    box(-0.58, 1.46, -0.42, 0.13, 2.74, 0.13, IRON, { rz: 0.34 }),
    box(0.58, 1.46, -0.42, 0.13, 2.74, 0.13, IRON, { rz: -0.34 }),
    box(0, 1.05, 0.42, 1.32, 0.07, 0.07, IRON),
    box(0, 1.05, -0.42, 1.32, 0.07, 0.07, IRON),
    box(0, 1.78, 0.42, 0.72, 0.06, 0.06, GOLD),
    box(0, 1.78, -0.42, 0.72, 0.06, 0.06, GOLD),
    box(-0.82, 0.78, 0, 0.07, 0.07, 0.84, IRON),
    box(0.82, 0.78, 0, 0.07, 0.07, 0.84, IRON),
    cyl(0, 2.76, 0, 0.12, 1.04, STEEL_LIGHT, { rx: Math.PI / 2 }),
    cyl(0, 2.76, 0.46, 0.21, 0.12, GOLD, { rx: Math.PI / 2 }),
    cyl(0, 2.76, -0.46, 0.21, 0.12, GOLD, { rx: Math.PI / 2 }),
  ];

  // Open-spoke truss wheel: genuinely HOLLOW double polygonal rings (NO solid blue disc!)
  const spin: Part[] = [
    ...ringXY(1.92, 0.24, 0.075, 0.065, 24, BLUE),
    ...ringXY(1.92, -0.24, 0.075, 0.065, 24, BLUE),
    ...ringXY(1.48, 0.22, 0.055, 0.05, 24, CREAM),
    ...ringXY(1.48, -0.22, 0.055, 0.05, 24, CREAM),
    ...ringXY(0.82, 0.18, 0.045, 0.04, 16, GOLD),
    ...ringXY(0.82, -0.18, 0.045, 0.04, 16, GOLD),
    cyl(0, 0, 0, 0.3, 0.52, GOLD, { rx: Math.PI / 2 }),
    cyl(0, 0, 0.27, 0.2, 0.06, CRIMSON, { rx: Math.PI / 2 }),
    cyl(0, 0, -0.27, 0.2, 0.06, CRIMSON, { rx: Math.PI / 2 }),
    ball(0, 0, 0.31, 0.09, 0xfff0b8),
    ball(0, 0, -0.31, 0.09, 0xfff0b8),
  ];

  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const midR = 1.08;
    const mx = Math.sin(a) * midR;
    const my = Math.cos(a) * midR;
    const spokeColor = i % 2 === 0 ? CREAM : 0x7ba4d8;
    spin.push(box(mx, my, 0.23, 0.036, 1.66, 0.036, spokeColor, { rz: -a }));
    spin.push(box(mx, my, -0.23, 0.036, 1.66, 0.036, spokeColor, { rz: -a }));
    if (i % 2 === 0) {
      spin.push(cyl(Math.sin(a) * 1.9, Math.cos(a) * 1.9, 0, 0.028, 0.48, STEEL_LIGHT, { rx: Math.PI / 2 }));
    }
    if (i % 2 === 1) {
      spin.push(box(Math.sin(a) * 0.48, Math.cos(a) * 0.48, 0.25, 0.04, 0.4, 0.03, GOLD, { rz: -a }));
      spin.push(box(Math.sin(a) * 0.48, Math.cos(a) * 0.48, -0.25, 0.04, 0.4, 0.03, GOLD, { rz: -a }));
    }
  }
  return { base, spin };
}

/** Single retro bumper car geometry — realistically scaled for human seated riders! */
function bumperCarGeometry(color: number): THREE.BufferGeometry {
  const parts: Part[] = [
    // Heavy rubber bumper ring around the full perimeter
    box(0, 0.10, 0, 0.88, 0.15, 0.60, 0x22262c),
    // Sculpted lower hull & side walls around the open cockpit
    box(0, 0.25, 0, 0.78, 0.19, 0.50, color),
    box(0.24, 0.33, 0, 0.30, 0.14, 0.46, color),
    // Side chrome trim strips
    box(0, 0.28, 0.258, 0.62, 0.045, 0.02, CREAM),
    box(0, 0.28, -0.258, 0.62, 0.045, 0.02, CREAM),
    // Front & rear chrome bumper guards + headlights
    box(0.41, 0.15, 0, 0.09, 0.11, 0.52, CREAM),
    box(-0.41, 0.15, 0, 0.09, 0.11, 0.52, CREAM),
    ball(0.40, 0.31, 0.15, 0.052, 0xfff0b0),
    ball(0.40, 0.31, -0.15, 0.052, 0xfff0b0),
    // Contoured seat cushion & tall padded backrest behind driver
    box(-0.08, 0.33, 0, 0.36, 0.07, 0.40, 0x3b3530),
    box(-0.27, 0.52, 0, 0.10, 0.34, 0.42, CREAM),
    // Windshield & steering column + wheel in front of driver
    box(0.18, 0.46, 0, 0.05, 0.14, 0.38, 0x8ec8ea, { rz: -0.32 }),
    cyl(0.12, 0.44, 0, 0.022, 0.22, 0x262a30, { rz: -0.55 }),
    cyl(0.06, 0.53, 0, 0.085, 0.025, 0x262a30, { rz: 0.7 }),
    // Power pole reaching the overhead ceiling grid (y = 2.86 world = 2.44 local)
    cyl(-0.35, 1.32, 0, 0.02, 2.26, 0xd8dee4),
    ball(-0.35, 2.44, 0, 0.048, GOLD),
  ];
  return compose(parts);
}

function bumperParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.84, 0.12, 3.84, 0xcabfa8),
    cyl(0, 0.2, 0, 1.82, 0.22, CRIMSON),
    cyl(0, 0.25, 0, 1.75, 0.2, GOLD),
    cyl(0, 0.3, 0, 1.66, 0.2, 0x344250),
    cyl(0, 0.405, 0, 1.56, 0.02, 0x46586a),
    cyl(0, 0.415, 0, 0.52, 0.015, 0x384858),
    box(0, 0.64, -1.62, 1.38, 0.88, 0.36, CREAM),
    box(0, 0.76, -1.43, 0.92, 0.4, 0.04, 0x8ec8ea),
    box(0, 1.12, -1.56, 1.52, 0.14, 0.5, RED),
    box(0, 1.2, -1.56, 1.56, 0.05, 0.52, GOLD),
    ...([-1, 1] as const).flatMap((sx) =>
      ([-1, 1] as const).flatMap((sz) => [
        box(sx * 1.66, 0.22, sz * 1.66, 0.26, 0.24, 0.26, STEEL),
        cyl(sx * 1.66, 1.59, sz * 1.66, 0.075, 2.76, IRON),
        cyl(sx * 1.66, 2.90, sz * 1.66, 0.12, 0.12, GOLD),
        ball(sx * 1.66, 3.12, sz * 1.66, 0.11, GOLD),
      ]),
    ),
    box(0, 2.86, 1.66, 3.48, 0.3, 0.14, CRIMSON),
    box(0, 2.86, -1.66, 3.48, 0.3, 0.14, CRIMSON),
    box(1.66, 2.86, 0, 0.14, 0.3, 3.48, CRIMSON),
    box(-1.66, 2.86, 0, 0.14, 0.3, 3.48, CRIMSON),
    box(0, 2.88, 1.74, 2.1, 0.16, 0.03, CREAM),
    box(1.74, 2.88, 0, 0.03, 0.16, 2.1, CREAM),
    box(-1.74, 2.88, 0, 0.03, 0.16, 2.1, CREAM),
    box(0, 3.03, 1.66, 3.56, 0.06, 0.18, GOLD),
    box(0, 3.03, -1.66, 3.56, 0.06, 0.18, GOLD),
    box(1.66, 3.03, 0, 0.18, 0.06, 3.56, GOLD),
    box(-1.66, 3.03, 0, 0.18, 0.06, 3.56, GOLD),
    box(0, 2.69, 1.66, 3.5, 0.04, 0.16, GOLD),
    box(0, 2.69, -1.66, 3.5, 0.04, 0.16, GOLD),
    box(0, 2.85, 0, 3.24, 0.04, 0.06, STEEL_LIGHT),
    box(0, 2.85, 0, 0.06, 0.04, 3.24, STEEL_LIGHT),
    box(0, 2.85, 0.82, 3.24, 0.03, 0.04, 0x768692),
    box(0, 2.85, -0.82, 3.24, 0.03, 0.04, 0x768692),
    box(0.82, 2.85, 0, 0.04, 0.03, 3.24, 0x768692),
    box(-0.82, 2.85, 0, 0.04, 0.03, 3.24, 0x768692),
  ];
  const spin: Part[] = [box(0, 0.02, 0, 0.01, 0.01, 0.01, 0x344250)];
  return { base, spin };
}

/** Aussichtsturm: open steel-lattice truss spire with half-open panoramic rotating observation cabin. */
function towerParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.78, 0.12, 3.78, 0xcabfa8),
    cyl(0, 0.24, 0, 1.5, 0.24, 0x8e8678),
    cyl(0, 0.4, 0, 1.32, 0.12, CREAM),
    cyl(0, 0.62, 0, 0.86, 0.42, 0xe8e2d2),
    box(0, 0.8, 1.12, 1.24, 0.14, 0.68, CRIMSON),
    box(0, 0.88, 1.12, 1.3, 0.05, 0.72, GOLD),
    cyl(-0.56, 0.56, 1.4, 0.035, 0.46, IRON),
    cyl(0.56, 0.56, 1.4, 0.035, 0.46, IRON),
    cyl(0, 4.65, 0, 0.14, 8.2, 0x3a4856),
    cyl(0, 2.3, 0, 0.42, 0.12, CRIMSON),
    cyl(0, 4.5, 0, 0.42, 0.12, GOLD),
    cyl(0, 6.7, 0, 0.42, 0.12, CRIMSON),
    cyl(0, 8.6, 0, 1.32, 0.22, CREAM),
    cyl(0, 8.75, 0, 1.36, 0.07, GOLD),
    cyl(0, 9.14, 0, 1.18, 0.07, STEEL_LIGHT),
    { shape: "cone", x: 0, y: 9.86, z: 0, sx: 1.46, sy: 0.94, sz: 1.46, color: CRIMSON },
    cyl(0, 10.44, 0, 0.14, 0.22, GOLD),
    cyl(0, 10.9, 0, 0.045, 0.78, GOLD),
    ball(0, 11.32, 0, 0.095, 0xfff0b8),
  ];
  const chordR = 0.28;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      base.push(cyl(sx * chordR, 4.65, sz * chordR, 0.042, 7.85, STEEL_LIGHT));
    }
  }
  const bays = 8;
  const bayH = 7.7 / bays;
  for (let b = 0; b < bays; b += 1) {
    const y0 = 0.8 + b * bayH;
    const ym = y0 + bayH * 0.5;
    base.push(box(0, y0, chordR, chordR * 2, 0.04, 0.04, STEEL));
    base.push(box(0, y0, -chordR, chordR * 2, 0.04, 0.04, STEEL));
    base.push(box(chordR, y0, 0, 0.04, 0.04, chordR * 2, STEEL));
    base.push(box(-chordR, y0, 0, 0.04, 0.04, chordR * 2, STEEL));
    const diagLen = Math.hypot(chordR * 2, bayH);
    const angle = Math.atan2(chordR * 2, bayH);
    const dir = b % 2 === 0 ? 1 : -1;
    base.push(box(0, ym, chordR, 0.032, diagLen, 0.032, IRON, { rz: dir * angle }));
    base.push(box(0, ym, -chordR, 0.032, diagLen, 0.032, IRON, { rz: -dir * angle }));
    base.push(box(chordR, ym, 0, 0.032, diagLen, 0.032, IRON, { rx: dir * angle }));
    base.push(box(-chordR, ym, 0, 0.032, diagLen, 0.032, IRON, { rx: -dir * angle }));
  }
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    base.push(cyl(Math.sin(a) * 1.14, 8.96, Math.cos(a) * 1.14, 0.035, 0.68, IRON));
  }

  // Half-open panoramic observation gondola: open viewing band so all 8 riders inside are 100% visible!
  const spin: Part[] = [
    cyl(0, -0.4, 0, 1.04, 0.14, 0x4e5862),
    cyl(0, -0.31, 0, 1.0, 0.05, WOOD_LIGHT),
    cyl(0, -0.34, 0, 1.06, 0.04, GOLD),
    ...ringXZ(0.98, -0.18, 0.035, 0.22, 16, 0x8ec8ea),
    ...ringXZ(0.99, -0.05, 0.035, 0.035, 16, GOLD),
    ...ringXZ(0.72, -0.02, 0.18, 0.06, 12, CREAM),
    cyl(0, 0.94, 0, 1.06, 0.11, CRIMSON),
    cyl(0, 1.01, 0, 1.09, 0.05, GOLD),
    cyl(0, 0.88, 0, 1.04, 0.04, CREAM),
  ];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    spin.push(cyl(Math.sin(a) * 0.96, 0.30, Math.cos(a) * 0.96, 0.025, 1.26, CREAM));
  }
  return { base, spin };
}

const BUILDERS: Record<FlatKind, () => { base: Part[]; spin: Part[] }> = {
  carousel: carouselParts,
  wheel: wheelParts,
  bumper: bumperParts,
  tower: towerParts,
};

/** Decorative chase light positions (local to spin for carousel/wheel/tower, root for bumper). */
function lightPositions(kind: FlatKind): { x: number; y: number; z: number; onSpin: boolean }[] {
  const out: { x: number; y: number; z: number; onSpin: boolean }[] = [];
  if (kind === "carousel") {
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      out.push({ x: Math.sin(a) * 1.93, y: 2.80, z: Math.cos(a) * 1.93, onSpin: true });
    }
  } else if (kind === "wheel") {
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      out.push({ x: Math.sin(a) * 1.92, y: Math.cos(a) * 1.92, z: 0.28, onSpin: true });
      out.push({ x: Math.sin(a) * 1.92, y: Math.cos(a) * 1.92, z: -0.28, onSpin: true });
    }
  } else if (kind === "bumper") {
    for (let i = 0; i < 6; i += 1) {
      const p = -1.4 + (i / 5) * 2.8;
      out.push({ x: p, y: 2.76, z: 1.74, onSpin: false });
      out.push({ x: p, y: 2.76, z: -1.74, onSpin: false });
      out.push({ x: 1.74, y: 2.76, z: p, onSpin: false });
      out.push({ x: -1.74, y: 2.76, z: p, onSpin: false });
    }
  } else {
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      out.push({ x: Math.sin(a) * 1.07, y: 0.90, z: Math.cos(a) * 1.07, onSpin: true });
    }
  }
  return out;
}

/** Lowest and highest point of the tower cabin (spin group y). */
const TOWER_LOW = 1.05;
const TOWER_HIGH = 7.9;

type BumperCarAnim = {
  mesh: THREE.Mesh;
  spark: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  ry: number;
  spinVel: number;
  jolt: number;
  sparkTime: number;
  target: number;
  targetTimer: number;
  cruiseTimer: number;
  cruiseDir: number;
  baseSpeed: number;
};

type RideMesh = {
  id: number;
  kind: FlatKind;
  tile: number;
  state: string;
  root: THREE.Group;
  spin: THREE.Group;
  lap: number;
  dock: number;
  time: number;
  phase: number;
  riderBody: THREE.InstancedMesh;
  riderHead: THREE.InstancedMesh;
  seats: FlatSeat[];
  gondolas?: THREE.Mesh[];
  cars?: BumperCarAnim[];
  lights: THREE.InstancedMesh;
  lightSpots: { x: number; y: number; z: number; onSpin: boolean }[];
  riderList: { ride: number; color: number; id: number }[];
};

const RIDER_CLOTHES = [0x3d88c8, 0xe24a32, 0xf0b43c, 0x3d8a4a, 0xa85a8a, 0xf2efe8, 0x2a3e5c, 0xe98a5a];

/** Ein ganzes Fahrgeschäft als stehendes Modell (für die Kartenbilder im Baumenü). */
export function flatShowGroup(kind: FlatKind, material: THREE.Material): THREE.Group {
  const root = new THREE.Group();
  const { base, spin } = BUILDERS[kind]();
  const moving = new THREE.Mesh(compose(spin), material);
  moving.position.y = kind === "wheel" ? 2.76 : kind === "tower" ? 5.4 : 0;
  root.add(new THREE.Mesh(compose(base), material), moving);
  if (kind === "wheel" || kind === "bumper") {
    const count = kind === "wheel" ? 8 : 5;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + 0.3;
      const part = new THREE.Mesh(kind === "wheel" ? wheelGondolaGeometry(GONDOLA_COLORS[i]!) : bumperCarGeometry(BUMPER_COLORS[i]!), material);
      if (kind === "wheel") part.position.set(Math.sin(a) * 1.68, 2.76 + Math.cos(a) * 1.68, 0);
      else {
        part.position.set(Math.sin(a) * 0.98, 0.42, Math.cos(a) * 0.98);
        part.rotation.y = a * 1.7;
      }
      root.add(part);
    }
  }
  return root;
}

/** 0.162: seats for riding visitors on each flat ride, in the local space of the animated (spin) group. */
export type FlatSeat = { x: number; y: number; z: number; ry: number; scale: number };
export function flatSeats(kind: FlatKind): FlatSeat[] {
  const seats: FlatSeat[] = [];
  if (kind === "carousel") {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? 1.28 : 1.02;
      const hY = i % 2 === 0 ? 1.04 : 0.88;
      seats.push({ x: Math.sin(a) * r, y: hY + 0.16, z: Math.cos(a) * r, ry: a + Math.PI / 2, scale: 1 });
    }
  } else if (kind === "wheel") {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const x = Math.sin(a) * 1.68;
      const y = Math.cos(a) * 1.68;
      seats.push({ x: x - 0.12, y: y - 0.82, z: 0.02, ry: 0, scale: 0.70 });
      seats.push({ x: x + 0.12, y: y - 0.82, z: 0.02, ry: 0, scale: 0.70 });
    }
  } else if (kind === "bumper") {
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const r = 0.72 + (i % 2) * 0.34;
      seats.push({ x: Math.sin(a) * r, y: 0.45, z: Math.cos(a) * r, ry: a + Math.PI / 2, scale: 0.78 });
    }
  } else {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      seats.push({ x: Math.sin(a) * 0.74, y: -0.30, z: Math.cos(a) * 0.74, ry: a, scale: 0.78 });
    }
  }
  return seats;
}

/** Seated visitor: legs forward, torso, arms, head (head keeps skin colour, body takes the shirt tint). */
function seatedRiderGeometry(): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const body = compose([
    box(0, 0.2, 0, 0.24, 0.3, 0.18, 0xffffff),
    box(-0.06, 0.06, 0.12, 0.09, 0.09, 0.26, 0x2d3a4a),
    box(0.06, 0.06, 0.12, 0.09, 0.09, 0.26, 0x2d3a4a),
    box(-0.15, 0.2, 0.04, 0.06, 0.2, 0.07, 0xffffff),
    box(0.15, 0.2, 0.04, 0.06, 0.2, 0.07, 0xffffff),
  ]);
  const head = compose([ball(0, 0.44, 0, 0.1, 0xf0cfa6)]);
  return { body, head };
}


/** 0.167: Seated bumper-car driver — deeply seated inside the cockpit with arms angled forward to the steering wheel. */
function bumperDriverGeometry(): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const body = compose([
    // Lower torso tucked cleanly inside the cockpit seat (no dangling legs outside the car)
    box(0, 0.18, -0.02, 0.22, 0.22, 0.15, 0xffffff),
    // Shoulders
    ball(-0.11, 0.26, -0.02, 0.055, 0xffffff),
    ball(0.11, 0.26, -0.02, 0.055, 0xffffff),
    // Forward-angled arms reaching toward the steering wheel (+Z is forward for rider)
    cyl(-0.12, 0.22, 0.09, 0.036, 0.2, 0xffffff, { rx: 1.18, rz: -0.18 }),
    cyl(0.12, 0.22, 0.09, 0.036, 0.2, 0xffffff, { rx: 1.18, rz: 0.18 }),
    // Hands on the wheel
    ball(-0.08, 0.18, 0.19, 0.034, 0xf0cfa6),
    ball(0.08, 0.18, 0.19, 0.034, 0xf0cfa6),
  ]);
  const head = compose([
    ball(0, 0.38, -0.01, 0.098, 0xf0cfa6),
    ball(0, 0.43, -0.025, 0.092, 0x4a3426, 0.68),
  ]);
  return { body, head };
}

export class FlatLayer {
  readonly group = new THREE.Group();
  onDock: (id: number) => void = () => undefined;
  private readonly rides = new Map<number, RideMesh>();
  private readonly cache = new Map<FlatKind, { base: THREE.BufferGeometry; spin: THREE.BufferGeometry }>();
  private readonly gondolaCache: THREE.BufferGeometry[] = [];
  private readonly bumperCarCache: THREE.BufferGeometry[] = [];
  private readonly sparkGeom = new THREE.OctahedronGeometry(0.11, 0);
  private readonly sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff4a8, transparent: true, opacity: 0.95 });
  private readonly bulbGeom = new THREE.SphereGeometry(0.052, 6, 5);
  private readonly bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly material: THREE.MeshStandardMaterial;
  private ghost: THREE.Group | null = null;
  private ghostKey = "";
  private riderGeom: { body: THREE.BufferGeometry; head: THREE.BufferGeometry | null } | null = null;
  private bumperDriverGeom: { body: THREE.BufferGeometry; head: THREE.BufferGeometry } | null = null;
  private externalRider: THREE.BufferGeometry | null = null;
  private readonly riderDummy = new THREE.Object3D();
  private readonly riderColor = new THREE.Color();
  private readonly posePos = new THREE.Vector3();
  private readonly poseFwd = new THREE.Vector3();
  /** 0.203: Guest id currently viewed in first-person (hidden mesh, seat kept live). */
  hiddenGuest = -1;
  private readonly lightDummy = new THREE.Object3D();
  private readonly lightColor = new THREE.Color();

  constructor(scene: THREE.Scene, material: THREE.MeshStandardMaterial) {
    this.material = material;
    scene.add(this.group);
  }

  private geom(kind: FlatKind): { base: THREE.BufferGeometry; spin: THREE.BufferGeometry } {
    let hit = this.cache.get(kind);
    if (!hit) {
      const parts = BUILDERS[kind]();
      hit = { base: compose(parts.base), spin: compose(parts.spin) };
      this.cache.set(kind, hit);
    }
    return hit;
  }

  private gondolaGeo(index: number): THREE.BufferGeometry {
    if (this.gondolaCache.length === 0) {
      for (const col of GONDOLA_COLORS) this.gondolaCache.push(wheelGondolaGeometry(col));
    }
    return this.gondolaCache[index % this.gondolaCache.length]!;
  }

  private bumperCarGeo(index: number): THREE.BufferGeometry {
    if (this.bumperCarCache.length === 0) {
      for (const col of BUMPER_COLORS) this.bumperCarCache.push(bumperCarGeometry(col));
    }
    return this.bumperCarCache[index % this.bumperCarCache.length]!;
  }

  setFlats(flats: FlatRide[]): void {
    const keep = new Set(flats.map((flat) => flat.id));
    for (const [id, mesh] of this.rides) {
      if (keep.has(id)) continue;
      this.group.remove(mesh.root);
      mesh.riderBody.dispose();
      mesh.riderHead.dispose();
      mesh.lights.dispose();
      this.rides.delete(id);
    }
    for (const flat of flats) {
      let mesh = this.rides.get(flat.id);
      if (!mesh || mesh.kind !== flat.kind || mesh.tile !== flat.tile) {
        if (mesh) {
          this.group.remove(mesh.root);
          mesh.riderBody.dispose();
          mesh.riderHead.dispose();
          mesh.lights.dispose();
        }
        mesh = this.build(flat);
        this.rides.set(flat.id, mesh);
        this.group.add(mesh.root);
      }
      mesh.state = flat.broken ? "closed" : flat.state;
      mesh.lap = FLAT_INFO[flat.kind].lap;
      const at = flatWorld(flat.tile);
      mesh.root.position.set(at.x, 0, at.z);
      mesh.root.rotation.y = ((flat.rot ?? 0) % 4) * (Math.PI / 2);
    }
  }

  /** World centers and kinds of all placed flat rides (for ParkNightLights). */
  flatSpots(): { x: number; z: number; kind: FlatKind }[] {
    const out: { x: number; z: number; kind: FlatKind }[] = [];
    for (const mesh of this.rides.values()) {
      out.push({ x: mesh.root.position.x, z: mesh.root.position.z, kind: mesh.kind });
    }
    return out;
  }

  private spinGroup(kind: FlatKind, disc: THREE.Object3D): THREE.Group {
    const spin = new THREE.Group();
    if (kind === "wheel") spin.position.y = 2.76;
    if (kind === "tower") spin.position.y = TOWER_LOW;
    spin.add(disc);
    return spin;
  }

  private build(flat: FlatRide): RideMesh {
    const geom = this.geom(flat.kind);
    const root = new THREE.Group();
    const base = new THREE.Mesh(geom.base, this.material);
    const spin = this.spinGroup(flat.kind, new THREE.Mesh(geom.spin, this.material));
    root.add(base, spin);
    root.userData.flatId = flat.id;

    let gondolas: THREE.Mesh[] | undefined;
    if (flat.kind === "wheel") {
      gondolas = [];
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const g = new THREE.Mesh(this.gondolaGeo(i), this.material);
        g.position.set(Math.sin(a) * 1.68, Math.cos(a) * 1.68, 0);
        spin.add(g);
        gondolas.push(g);
      }
    }

    let cars: BumperCarAnim[] | undefined;
    if (flat.kind === "bumper") {
      cars = [];
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + ((flat.id * 0.47) % 1.2);
        const startR = 0.86 + (i % 2) * 0.2;
        const carMesh = new THREE.Mesh(this.bumperCarGeo(i), this.material);
        const spark = new THREE.Mesh(this.sparkGeom, this.sparkMat);
        spark.position.set(-0.35, 2.45, 0);
        spark.visible = false;
        carMesh.add(spark);
        const x = Math.sin(a) * startR;
        const z = Math.cos(a) * startR;
        const heading = a + Math.PI * 0.65;
        const baseSpeed = 1.05 + (i % 3) * 0.16;
        const vx = Math.cos(heading) * baseSpeed;
        const vz = -Math.sin(heading) * baseSpeed;
        carMesh.position.set(x, 0.42, z);
        carMesh.rotation.y = heading;
        spin.add(carMesh);
        cars.push({
          mesh: carMesh,
          spark,
          x,
          z,
          vx,
          vz,
          ry: heading,
          spinVel: 0,
          jolt: 0,
          sparkTime: 0,
          target: (i + 2 + (flat.id % 3)) % 6,
          targetTimer: 1.4 + (i % 4) * 0.7,
          cruiseTimer: 0,
          cruiseDir: i % 2 === 0 ? 1 : -1,
          baseSpeed,
        });
      }
    }

    const lightSpots = lightPositions(flat.kind);
    const lights = new THREE.InstancedMesh(this.bulbGeom, this.bulbMat, lightSpots.length);
    lights.frustumCulled = false;
    lights.castShadow = false;
    for (let i = 0; i < lightSpots.length; i += 1) {
      const s = lightSpots[i]!;
      this.lightDummy.position.set(s.x, s.y, s.z);
      this.lightDummy.rotation.set(0, 0, 0);
      this.lightDummy.scale.setScalar(1);
      this.lightDummy.updateMatrix();
      lights.setMatrixAt(i, this.lightDummy.matrix);
      lights.setColorAt(i, this.lightColor.setHex(i % 2 === 0 ? 0xfff0b8 : GOLD));
    }
    uploadUsed(lights.instanceMatrix, lights.count);
    if (lights.instanceColor) uploadUsed(lights.instanceColor, lights.count);
    if (lightSpots[0]?.onSpin) spin.add(lights);
    else root.add(lights);

    this.riderGeom ??= seatedRiderGeometry();
    this.bumperDriverGeom ??= bumperDriverGeometry();
    const seats = flatSeats(flat.kind);
    const rGeom = this.externalRider ? this.riderGeom : (flat.kind === "bumper" ? this.bumperDriverGeom : this.riderGeom);
    const riderBody = new THREE.InstancedMesh(rGeom.body, this.material, seats.length);
    const riderHead = new THREE.InstancedMesh(rGeom.head ?? rGeom.body, this.material, seats.length);
    riderHead.visible = rGeom.head !== null;
    for (const m of [riderBody, riderHead]) {
      m.count = 0;
      m.castShadow = false;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    spin.add(riderBody, riderHead);
    const phase = (((flat.id * 2654435761) >>> 0) % 1000) / 100;
    return {
      id: flat.id,
      kind: flat.kind,
      tile: flat.tile,
      state: flat.state,
      root,
      spin,
      lap: FLAT_INFO[flat.kind].lap,
      dock: 0,
      time: 0,
      phase,
      riderBody,
      riderHead,
      seats,
      gondolas,
      cars,
      lights,
      lightSpots,
      riderList: [],
    };
  }

  /** 2×2 placement ghost: a tinted copy of the ride, or hidden. */
  setGhost(kind: FlatKind | null, tile: number, ok: boolean, rot = 0): void {
    const key = kind ? [kind, tile, ok, rot].join(":") : "";
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    if (this.ghost) {
      this.group.remove(this.ghost);
      const tinted = (this.ghost.children[0] as THREE.Mesh | undefined)?.material;
      if (tinted && !Array.isArray(tinted)) tinted.dispose();
      this.ghost = null;
    }
    if (!kind || tile < 0) return;
    const geom = this.geom(kind);
    const root = new THREE.Group();
    const tint = new THREE.MeshStandardMaterial({
      color: ok ? 0xa8ffa0 : 0xff7a6a,
      emissive: ok ? 0x1a4a1a : 0x5a1410,
      transparent: true,
      opacity: 0.72,
      roughness: 0.7,
    });
    root.add(new THREE.Mesh(geom.base, tint), this.spinGroup(kind, new THREE.Mesh(geom.spin, tint)));
    const at = flatWorld(tile);
    root.position.set(at.x, 0.04, at.z);
    root.rotation.y = (rot % 4) * (Math.PI / 2);
    this.ghost = root;
    this.group.add(root);
  }

  update(dt: number): void {
    for (const id of this.step(dt)) this.onDock(id);
  }

  /** Advance flat rides; returns ids that finished a lap (boarding pulse). */
  step(dt: number): number[] {
    const docks: number[] = [];
    for (const mesh of this.rides.values()) {
      const running = mesh.state === "open" || mesh.state === "test";
      if (!running) {
        if (mesh.kind === "tower" && mesh.spin.position.y > TOWER_LOW) mesh.spin.position.y = Math.max(TOWER_LOW, mesh.spin.position.y - dt * 2.4);
        continue;
      }
      mesh.time += dt;
      const t = mesh.time + mesh.phase;
      const speed = mesh.kind === "wheel" ? 0.34 : mesh.kind === "carousel" ? 0.88 : 1.15;
      if (mesh.kind === "tower") {
        const phase = mesh.dock / Math.max(1, mesh.lap);
        const lift = (1 - Math.cos(phase * Math.PI * 2)) / 2;
        mesh.spin.position.y = TOWER_LOW + lift * (TOWER_HIGH - TOWER_LOW);
        mesh.spin.rotation.y += dt * (0.34 + 0.12 * Math.sin(t * 0.7));
      } else if (mesh.kind === "bumper" && mesh.cars) {
        const cars = mesh.cars;
        // 0.167: Only manned bumper cars drive & ram; unmanned cars stay peacefully parked (no ghost ramming).
        const occupiedCount = Math.min(cars.length, mesh.riderList.length);
        const ARENA_R = 1.15;
        const MIN_DIST = 0.78;
        const stepDt = Math.min(dt, 0.05) * 0.5;
        for (let sub = 0; sub < 2; sub += 1) {
          // 1. Playful ramming steering vs. brief post-impact cruise (only for occupied cars!)
          for (let i = 0; i < cars.length; i += 1) {
            const c = cars[i]!;
            if (i >= occupiedCount) {
              c.vx *= Math.max(0, 1 - stepDt * 9);
              c.vz *= Math.max(0, 1 - stepDt * 9);
              c.spinVel *= Math.max(0, 1 - stepDt * 9);
              c.jolt = Math.max(0, c.jolt - stepDt * 5);
              c.sparkTime = 0;
              c.x += c.vx * stepDt;
              c.z += c.vz * stepDt;
              continue;
            }
            c.targetTimer -= stepDt;
            if (c.cruiseTimer > 0) c.cruiseTimer = Math.max(0, c.cruiseTimer - stepDt);
            if (occupiedCount >= 2 && (c.targetTimer <= 0 || c.target === i || c.target >= occupiedCount)) {
              c.target = (i + 1 + Math.floor(Math.abs(Math.sin(t * 1.9 + i * 3.17)) * (occupiedCount - 1))) % occupiedCount;
              c.targetTimer = 2.0 + ((i * 7 + Math.floor(t)) % 5) * 0.45;
            }
            let goalX: number;
            let goalZ: number;
            if (occupiedCount < 2 || c.cruiseTimer > 0) {
              // Solo driver or post-bump arc: cruise smoothly around the arena
              const curAng = Math.atan2(c.z, c.x) + c.cruiseDir * 0.85;
              goalX = Math.cos(curAng) * 0.78;
              goalZ = Math.sin(curAng) * 0.78;
            } else {
              const tgt = cars[c.target]!;
              // Aim slightly ahead of target occupied car for playful glancing or direct bumps
              goalX = tgt.x + tgt.vx * 0.22;
              goalZ = tgt.z + tgt.vz * 0.22;
            }
            const toX = goalX - c.x;
            const toZ = goalZ - c.z;
            const toLen = Math.hypot(toX, toZ) || 1;
            const desiredSpeed = c.cruiseTimer > 0 ? c.baseSpeed * 0.85 : c.baseSpeed * 1.12;
            const dvx = (toX / toLen) * desiredSpeed;
            const dvz = (toZ / toLen) * desiredSpeed;
            const steerRate = c.cruiseTimer > 0 ? 3.2 : 4.1;
            c.vx += (dvx - c.vx) * Math.min(1, stepDt * steerRate);
            c.vz += (dvz - c.vz) * Math.min(1, stepDt * steerRate);
            // Clamp max speed so bumps stay energetic yet readable
            const spd = Math.hypot(c.vx, c.vz);
            if (spd > 1.85) {
              c.vx *= 1.85 / spd;
              c.vz *= 1.85 / spd;
            }
            c.x += c.vx * stepDt;
            c.z += c.vz * stepDt;
          }

          // 2. Hard 2D car-vs-car separation + elastic ramming bounce (2 passes = zero clipping)
          for (let pass = 0; pass < 2; pass += 1) {
            for (let i = 0; i < cars.length; i += 1) {
              const a = cars[i]!;
              for (let j = i + 1; j < cars.length; j += 1) {
                const b = cars[j]!;
                let dx = b.x - a.x;
                let dz = b.z - a.z;
                let dist = Math.hypot(dx, dz);
                if (dist >= MIN_DIST) continue;
                if (dist < 1e-4) {
                  const ang = (i * 1.7 + j * 2.3) % (Math.PI * 2);
                  dx = Math.cos(ang);
                  dz = Math.sin(ang);
                  dist = 1;
                }
                const nx = dx / dist;
                const nz = dz / dist;
                const overlap = (MIN_DIST - dist) * 0.5 + 0.002;
                a.x -= nx * overlap;
                a.z -= nz * overlap;
                b.x += nx * overlap;
                b.z += nz * overlap;
                if (pass === 0) {
                  const rvx = b.vx - a.vx;
                  const rvz = b.vz - a.vz;
                  const vn = rvx * nx + rvz * nz;
                  if (vn < 0) {
                    const impulse = Math.max(0.58, -(1 + 0.86) * vn * 0.52);
                    const aManned = i < occupiedCount;
                    const bManned = j < occupiedCount;
                    if (aManned) {
                      a.vx -= nx * impulse * (bManned ? 1 : 1.35);
                      a.vz -= nz * impulse * (bManned ? 1 : 1.35);
                    }
                    if (bManned) {
                      b.vx += nx * impulse * (aManned ? 1 : 1.35);
                      b.vz += nz * impulse * (aManned ? 1 : 1.35);
                    }
                    const cross = (rvx * nz - rvz * nx) >= 0 ? 1 : -1;
                    if (aManned) {
                      a.spinVel = cross * (2.6 + impulse * 1.5);
                      a.jolt = 1;
                      a.sparkTime = 0.24;
                      a.cruiseTimer = 0.65 + (i % 3) * 0.18;
                      a.cruiseDir = cross;
                    }
                    if (bManned) {
                      b.spinVel = -cross * (2.6 + impulse * 1.5);
                      b.jolt = 1;
                      b.sparkTime = 0.24;
                      b.cruiseTimer = 0.65 + (j % 3) * 0.18;
                      b.cruiseDir = -cross;
                    }
                  }
                }
              }
            }

            // 3. Circular arena bumper-wall bounce
            for (let i = 0; i < cars.length; i += 1) {
              const c = cars[i]!;
              const r = Math.hypot(c.x, c.z);
              if (r <= ARENA_R) continue;
              const nx = c.x / r;
              const nz = c.z / r;
              c.x = nx * ARENA_R;
              c.z = nz * ARENA_R;
              const outward = c.vx * nx + c.vz * nz;
              if (outward > 0) {
                c.vx -= (1 + 0.78) * outward * nx;
                c.vz -= (1 + 0.78) * outward * nz;
                if (outward > 0.35) {
                  c.jolt = Math.max(c.jolt, 0.55);
                  c.sparkTime = Math.max(c.sparkTime, 0.14);
                  c.spinVel += (i % 2 === 0 ? 1 : -1) * 1.4;
                }
              }
            }
          }
        }

        // 4. Apply visual pose, spin-jolt, wobble & pantograph spark flash
        for (let i = 0; i < cars.length; i += 1) {
          const c = cars[i]!;
          c.jolt = Math.max(0, c.jolt - dt * 3.1);
          c.sparkTime = Math.max(0, c.sparkTime - dt);
          c.spinVel *= Math.max(0, 1 - dt * 6.5);
          const spdSq = c.vx * c.vx + c.vz * c.vz;
          if (spdSq > 0.015) {
            const targetYaw = Math.atan2(-c.vz, c.vx);
            let diff = targetYaw - c.ry;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            c.ry += diff * Math.min(1, dt * 7.5);
          }
          c.ry += c.spinVel * dt;
          const bounceY = Math.abs(Math.sin(t * 9 + i)) * 0.007 + c.jolt * 0.026;
          const wobble = Math.sin(c.jolt * Math.PI * 3) * c.jolt * 0.11;
          c.mesh.position.set(c.x, 0.42 + bounceY, c.z);
          c.mesh.rotation.set(wobble * 0.7, c.ry, -wobble);
          if (c.sparkTime > 0) {
            c.spark.visible = true;
            const s = 0.65 + (c.sparkTime / 0.24) * 1.15;
            c.spark.scale.setScalar(s);
            c.spark.rotation.set(t * 18, t * 23, 0);
          } else {
            c.spark.visible = false;
          }
        }
      } else if (mesh.kind === "wheel") {
        mesh.spin.rotation.z -= dt * speed;
        if (mesh.gondolas) {
          for (let i = 0; i < mesh.gondolas.length; i += 1) {
            const sway = Math.sin(t * 1.85 + i * 0.85) * 0.045;
            mesh.gondolas[i]!.rotation.z = -mesh.spin.rotation.z + sway;
          }
        }
      } else {
        mesh.spin.rotation.y += dt * speed;
        mesh.spin.position.y = Math.sin(t * 2.8) * 0.025;
      }

      const nLights = mesh.lightSpots.length;
      for (let i = 0; i < nLights; i += 1) {
        const wave = Math.sin(t * 5.2 - i * 0.72);
        const bright = wave > 0.25 ? 1 : 0.45;
        this.lightColor.setHex(i % 2 === 0 ? 0xfff2c2 : 0xffbe54).multiplyScalar(bright);
        mesh.lights.setColorAt(i, this.lightColor);
      }
      if (mesh.lights.instanceColor) uploadUsed(mesh.lights.instanceColor, mesh.lights.count);

      if (mesh.riderList.length > 0 && (mesh.kind === "wheel" || mesh.kind === "bumper" || mesh.kind === "carousel")) {
        this.syncRideRiders(mesh);
      }

      mesh.dock += dt;
      if (mesh.dock >= mesh.lap) {
        mesh.dock -= mesh.lap;
        docks.push(mesh.id);
      }
    }
    return docks;
  }

  /** 0.163: use the same visitor model (sit pose) as the walking guests, so riders look like people. */
  setRiderModel(geometry: THREE.BufferGeometry | null): void {
    if (!geometry || geometry === this.externalRider) return;
    this.externalRider = geometry;
    this.riderGeom = { body: geometry, head: null };
    for (const mesh of this.rides.values()) {
      mesh.riderBody.geometry = geometry;
      mesh.riderHead.visible = false;
    }
  }

  setRiders(riders: { ride: number; color: number; id: number }[]): void {
    const byRide = new Map<number, { ride: number; color: number; id: number }[]>();
    for (const rider of riders) {
      const list = byRide.get(rider.ride);
      if (list) list.push(rider);
      else byRide.set(rider.ride, [rider]);
    }
    for (const mesh of this.rides.values()) {
      mesh.riderList = (byRide.get(mesh.id) ?? []).sort((a, b) => a.id - b.id);
      this.syncRideRiders(mesh);
    }
  }

  private syncRideRiders(mesh: RideMesh): void {
    const list = mesh.riderList;
    const n = Math.min(list.length, mesh.seats.length);
    const dummy = this.riderDummy;
    const t = mesh.time + mesh.phase;

    for (let i = 0; i < n; i += 1) {
      const seat = mesh.seats[i]!;
      const rider = list[i]!;
      const kid = Math.abs((rider.id * 2654435761) | 0) % 6 === 0;
      const isBumper = mesh.kind === "bumper";
      const sc = this.externalRider
        ? (mesh.kind === "carousel"
            ? (kid ? 0.68 : 0.85)
            : mesh.kind === "bumper"
              ? (kid ? 0.64 : 0.78)
              : mesh.kind === "wheel"
                ? (kid ? 0.56 : 0.70)
                : (kid ? 0.64 : 0.78))
        : (isBumper ? (kid ? 0.78 : 0.94) : seat.scale * (kid ? 0.8 : 1) * 1.6);

      if (mesh.kind === "wheel" && mesh.gondolas) {
        const gIdx = Math.floor(i / 2);
        const side = i % 2 === 0 ? -0.12 : 0.12;
        const g = mesh.gondolas[gIdx]!;
        const gz = g.rotation.z;
        const cos = Math.cos(gz);
        const sin = Math.sin(gz);
        const lx = side;
        // Feet on gondola floor (-0.82), hips rest on bench (-0.56), head safely under canopy (+0.10)
        const ly = this.externalRider ? -0.82 : -0.60;
        dummy.position.set(g.position.x + lx * cos - ly * sin, g.position.y + lx * sin + ly * cos, 0.02);
        dummy.rotation.set(0, 0, gz);
      } else if (mesh.kind === "bumper" && mesh.cars) {
        const c = mesh.cars[i % mesh.cars.length]!;
        const sway = Math.sin(c.jolt * Math.PI * 2.5) * c.jolt * 0.14;
        // Seat driver cleanly inside the open cockpit behind the steering wheel (+X is car forward)
        const backX = -Math.cos(c.ry) * 0.08;
        const backZ = Math.sin(c.ry) * 0.08;
        const seatY = this.externalRider ? 0.45 : 0.54;
        dummy.position.set(c.x + backX, seatY + c.jolt * 0.02, c.z + backZ);
        dummy.rotation.set(sway * 0.4, c.ry + Math.PI / 2 + sway, -sway * 0.35);
      } else if (mesh.kind === "carousel") {
        const bob = Math.sin(t * 3.4 + i * Math.PI) * 0.035;
        // Ground hips directly onto the horse saddle (external seated pose has hips ~0.39*sc above feet)
        const hipOffset = this.externalRider ? 0.38 * sc : 0;
        dummy.position.set(seat.x, seat.y - hipOffset + bob, seat.z);
        dummy.rotation.set(0, seat.ry, 0);
      } else {
        // Observation tower: feet on cabin floor (-0.30), hips rest on bench ring (-0.02)
        dummy.position.set(seat.x, this.externalRider ? seat.y : -0.02, seat.z);
        dummy.rotation.set(0, seat.ry, 0);
      }

      if (rider.id === this.hiddenGuest) dummy.scale.set(0, 0, 0);
      else dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      mesh.riderBody.setMatrixAt(i, dummy.matrix);
      mesh.riderHead.setMatrixAt(i, dummy.matrix);
      mesh.riderBody.setColorAt(
        i,
        this.externalRider ? this.riderColor.setHex(0xffffff) : this.riderColor.setHex(RIDER_CLOTHES[rider.color % RIDER_CLOTHES.length]!),
      );
      mesh.riderHead.setColorAt(i, this.riderColor.setHex(0xffffff));
    }

    mesh.riderBody.count = n;
    mesh.riderBody.visible = n > 0;
    const headCount = !this.externalRider && (mesh.kind === "bumper" || this.riderGeom?.head) ? n : 0;
    mesh.riderHead.count = headCount;
    mesh.riderHead.visible = headCount > 0;
    uploadUsed(mesh.riderBody.instanceMatrix, mesh.riderBody.count);
    uploadUsed(mesh.riderHead.instanceMatrix, mesh.riderHead.count);
    if (mesh.riderBody.instanceColor) uploadUsed(mesh.riderBody.instanceColor, mesh.riderBody.count);
    if (mesh.riderHead.instanceColor) uploadUsed(mesh.riderHead.instanceColor, mesh.riderHead.count);
  }

  /** 0.203: Live 3D world eye position & look direction for a riding guest (used by FP & 3P follow camera). */
  seatPose(rideId: number, guestId: number): { x: number; y: number; z: number; yaw: number; pitch: number } | null {
    const mesh = this.rides.get(rideId);
    if (!mesh || mesh.seats.length === 0) return null;
    mesh.root.updateMatrixWorld(true);
    let idx = mesh.riderList.findIndex((r) => r.id === guestId);
    if (idx < 0) idx = (Math.abs(guestId) >>> 0) % mesh.seats.length;
    const seat = mesh.seats[idx % mesh.seats.length]!;
    const t = mesh.time + mesh.phase;

    if (mesh.kind === "wheel" && mesh.gondolas) {
      const gIdx = Math.floor(idx / 2) % mesh.gondolas.length;
      const side = idx % 2 === 0 ? -0.12 : 0.12;
      const g = mesh.gondolas[gIdx]!;
      const gz = g.rotation.z;
      const cos = Math.cos(gz);
      const sin = Math.sin(gz);
      const ly = -0.24;
      this.posePos.set(g.position.x + side * cos - ly * sin, g.position.y + side * sin + ly * cos, 0.08);
      this.poseFwd.set(this.posePos.x, this.posePos.y - 0.12, this.posePos.z + 1.0);
    } else if (mesh.kind === "bumper" && mesh.cars) {
      const c = mesh.cars[idx % mesh.cars.length]!;
      const fx = Math.cos(c.ry);
      const fz = -Math.sin(c.ry);
      this.posePos.set(c.x - fx * 0.06, 1.02 + c.jolt * 0.02, c.z - fz * 0.06);
      this.poseFwd.set(this.posePos.x + fx, this.posePos.y - 0.06, this.posePos.z + fz);
    } else if (mesh.kind === "carousel") {
      const bob = Math.sin(t * 3.4 + idx * Math.PI) * 0.035;
      const fx = Math.sin(seat.ry);
      const fz = Math.cos(seat.ry);
      this.posePos.set(seat.x, seat.y + 0.52 + bob, seat.z);
      this.poseFwd.set(this.posePos.x + fx, this.posePos.y - 0.05, this.posePos.z + fz);
    } else {
      // Observation tower: rotating panoramic cabin looking outward over the park
      const fx = Math.sin(seat.ry);
      const fz = Math.cos(seat.ry);
      this.posePos.set(seat.x, 0.56, seat.z);
      this.poseFwd.set(this.posePos.x + fx, this.posePos.y - 0.14, this.posePos.z + fz);
    }

    this.posePos.applyMatrix4(mesh.spin.matrixWorld);
    this.poseFwd.applyMatrix4(mesh.spin.matrixWorld).sub(this.posePos).normalize();
    const yaw = Math.atan2(-this.poseFwd.x, -this.poseFwd.z);
    const pitch = Math.asin(Math.max(-0.92, Math.min(0.92, this.poseFwd.y)));
    return { x: this.posePos.x, y: this.posePos.y, z: this.posePos.z, yaw, pitch };
  }

  /** 0.162 (tests): riders currently drawn on flat rides, per ride id. */
  riderCounts(): Record<number, number> {
    const out: Record<number, number> = {};
    for (const mesh of this.rides.values()) out[mesh.id] = mesh.riderBody.count;
    return out;
  }

  dispose(): void {
    this.group.removeFromParent();
    if (!this.externalRider) this.riderGeom?.body.dispose();
    this.riderGeom?.head?.dispose();
    this.bulbGeom.dispose();
    this.bulbMat.dispose();
    for (const g of this.gondolaCache) g.dispose();
    for (const g of this.bumperCarCache) g.dispose();
    this.sparkGeom.dispose();
    this.sparkMat.dispose();
    for (const geom of this.cache.values()) {
      geom.base.dispose();
      geom.spin.dispose();
    }
    this.cache.clear();
    this.rides.clear();
  }
}
