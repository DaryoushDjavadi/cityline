/**
 * What people on the sidewalk do besides walking: go in and out of doors, linger in a park, walk side by side,
 * carry an umbrella, a shopping bag or a dog. Pure geometry helpers and small models; CityRenderer steps them.
 */
import * as THREE from "three";
import { box, compose, type Part } from "./models.ts";

/** Sidewalk centre line, measured from the middle of a 10 m road cell. */
export const CURB = 4.1;
/** Distance from the road centre at which a visitor has disappeared behind the front of the building. */
export const DOOR_DEPTH = 6.9;
const EDGE = 3.55;
const HALF = 5;

export interface PedPoint {
  x: number;
  z: number;
  /** Steps onto the road here (wait for cars). */
  cross?: boolean;
}

export interface Vec {
  x: number;
  z: number;
}

/** Right-hand/left-hand side of a walking direction (`side` 1 or −1). */
export const sideOf = (dir: Vec, side: number): Vec => ({ x: -dir.z * side, z: dir.x * side });

/**
 * From the edge of road cell B (coming along `along`, on sidewalk `side`) to a building next to B in direction
 * `door`: along the sidewalk, over the crossing when the building is on the other side, then to the door.
 * `depth` = how far to go in, `shift` = sideways offset in front of the building.
 */
export function wayToDoor(B: Vec, along: Vec, side: number, door: Vec, depth: number, shift = 0, sideRoad = false): PedPoint[] {
  const n = sideOf(along, side);
  const sx = Math.abs(door.z) * shift;
  const sz = Math.abs(door.x) * shift;
  const front: PedPoint = { x: B.x + door.x * CURB + sx, z: B.z + door.z * CURB + sz };
  const inside: PedPoint = { x: B.x + door.x * depth + sx, z: B.z + door.z * depth + sz };
  const same = n.x * door.x + n.z * door.z;
  if (same > 0.5) return [front, inside];
  const near: PedPoint = { x: B.x - along.x * EDGE + n.x * CURB, z: B.z - along.z * EDGE + n.z * CURB };
  if (same < -0.5) return [near, { x: near.x - 2 * n.x * CURB, z: near.z - 2 * n.z * CURB, cross: true }, front, inside];
  // Building straight ahead: round the corner.
  return [near, { x: B.x + along.x * CURB + n.x * CURB, z: B.z + along.z * CURB + n.z * CURB, ...(sideRoad ? { cross: true } : {}) }, front, inside];
}

/** From the door back to the sidewalk and on toward the next road cell in direction `out`. Returns the new side, too. */
export function wayFromDoor(B: Vec, door: Vec, out: Vec, side: number, shift = 0, sideRoad = false): { side: number; way: PedPoint[] } {
  const sx = Math.abs(door.z) * shift;
  const sz = Math.abs(door.x) * shift;
  const front: PedPoint = { x: B.x + door.x * CURB + sx, z: B.z + door.z * CURB + sz };
  const right = sideOf(out, 1);
  const dot = right.x * door.x + right.z * door.z;
  const keep = dot > 0.5 ? 1 : dot < -0.5 ? -1 : side;
  const n = sideOf(out, keep);
  const exit: PedPoint = { x: B.x + out.x * HALF + n.x * CURB, z: B.z + out.z * HALF + n.z * CURB };
  if (Math.abs(dot) > 0.5) return { side: keep, way: [front, exit] };
  return {
    side: keep,
    way: [front, { x: B.x + door.x * CURB + n.x * CURB, z: B.z + door.z * CURB + n.z * CURB }, { ...exit, ...(sideRoad ? { cross: true } : {}) }],
  };
}

/** Where companion number `k` (1–3) walks next to somebody at `at` heading `yaw`; `out` points away from the road. */
export function besideLead(at: Vec, yaw: number, out: Vec, k: number, single: boolean): Vec {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  if (single) return { x: at.x - fx * 0.85 * k, z: at.z - fz * 0.85 * k };
  if (k === 1) return { x: at.x + out.x * 0.72 - fx * 0.08, z: at.z + out.z * 0.72 - fz * 0.08 };
  if (k === 2) return { x: at.x + out.x * 0.08 - fx * 0.98, z: at.z + out.z * 0.08 - fz * 0.98 };
  return { x: at.x + out.x * 0.76 - fx * 1.05, z: at.z + out.z * 0.76 - fz * 1.05 };
}

export const UMBRELLA_COLORS = [0xd8432f, 0x2f6fae, 0xf0b83a, 0x3f8f5c, 0x7a4a7c, 0xf3e6cc];
export const DOG_COLORS = [0xb9824d, 0x4a3b33, 0xf1e4cc, 0x8d8a86, 0xd9a25a];
export const BAG_COLORS = [0xd8432f, 0xf3e6cc, 0xf0b83a, 0x4f86a8, 0xc98a5a];

/** Umbrella held in the hand; origin = the hand, canopy tinted per instance. */
export function handUmbrellaGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 0.5, z: 0, sx: 0.028, sy: 1.1, sz: 0.028, color: 0x6b5a4a },
    { shape: "cone", x: 0, y: 1.04, z: 0, sx: 0.6, sy: 0.34, sz: 0.6, color: 0xffffff },
    { shape: "cyl", x: 0, y: 0.87, z: 0, sx: 0.6, sy: 0.035, sz: 0.62, color: 0xe6e6e6 },
    { shape: "sphere", x: 0, y: 1.24, z: 0, sx: 0.045, sy: 0.05, sz: 0.045, color: 0x6b5a4a },
  ];
  return compose(parts);
}

/** Small dog walking at +x, leash up to the owner's hand at the origin side (−x). Coat tinted per instance. */
export function dogGeometry(): THREE.BufferGeometry {
  const coat = 0xffffff;
  const dark = 0x3a302a;
  const parts: Part[] = [
    { shape: "blob", x: 0, y: 0.33, z: -0.02, sx: 0.13, sy: 0.135, sz: 0.27, color: coat },
    { shape: "blob", x: 0, y: 0.37, z: 0.15, sx: 0.125, sy: 0.145, sz: 0.14, color: coat },
    { shape: "blob", x: 0, y: 0.54, z: 0.29, sx: 0.115, sy: 0.115, sz: 0.125, color: coat },
    { shape: "blob", x: 0, y: 0.505, z: 0.41, sx: 0.06, sy: 0.055, sz: 0.085, color: 0xf2e2c8 },
    { shape: "blob", x: 0, y: 0.525, z: 0.49, sx: 0.026, sy: 0.024, sz: 0.022, color: dark },
    { shape: "blob", x: 0.05, y: 0.575, z: 0.385, sx: 0.017, sy: 0.02, sz: 0.015, color: dark },
    { shape: "blob", x: -0.05, y: 0.575, z: 0.385, sx: 0.017, sy: 0.02, sz: 0.015, color: dark },
    { shape: "blob", x: 0.105, y: 0.56, z: 0.26, sx: 0.035, sy: 0.085, sz: 0.055, color: 0xcfc2b2 },
    { shape: "blob", x: -0.105, y: 0.56, z: 0.26, sx: 0.035, sy: 0.085, sz: 0.055, color: 0xcfc2b2 },
    { shape: "cyl", x: 0, y: 0.45, z: 0.21, sx: 0.115, sy: 0.04, sz: 0.115, color: 0xd8432f, rx: 0.7 },
    { shape: "cyl", x: 0, y: 0.46, z: -0.29, sx: 0.022, sy: 0.22, sz: 0.032, color: coat, rx: -0.6 },
    // Leash: from the collar up to the hand 0.55 to the side, 0.72 high.
    { shape: "cyl", x: 0.29, y: 0.6, z: 0.02, sx: 0.011, sy: 0.72, sz: 0.011, color: dark, rz: -1.02, rx: 0.42 },
  ];
  for (const [x, z] of [[0.075, 0.16], [-0.075, 0.16], [0.075, -0.18], [-0.075, -0.18]] as const) {
    parts.push({ shape: "cyl", x, y: 0.13, z, sx: 0.035, sy: 0.26, sz: 0.03, color: coat });
  }
  return compose(parts);
}

/** Paper bag with handles, hanging from the hand (origin = hand). */
export function shoppingBagGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, -0.25, 0, 0.12, 0.26, 0.22, 0xffffff),
    box(0, -0.15, 0, 0.124, 0.05, 0.224, 0xe2dccf),
    box(0, -0.06, 0.05, 0.015, 0.13, 0.015, 0x8a745c),
    box(0, -0.06, -0.05, 0.015, 0.13, 0.015, 0x8a745c),
  ]);
}

/** Camera held up in front of the face (origin = feet of the photographer, looking along +z). */
export function photoCameraGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 1.2, 0.36, 0.2, 0.13, 0.08, 0x3a3f45),
    box(0.055, 1.28, 0.36, 0.06, 0.04, 0.06, 0x5a6068),
    { shape: "cyl", x: 0, y: 1.2, z: 0.43, sx: 0.045, sy: 0.08, sz: 0.05, color: 0x20242a, rx: Math.PI / 2 },
    { shape: "blob", x: -0.065, y: 1.285, z: 0.38, sx: 0.022, sy: 0.018, sz: 0.022, color: 0xf6e7a8 },
  ]);
}

/** Speech bubble with three dots (people chatting). */
export function talkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 80;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#fbf3e2";
    ctx.strokeStyle = "#5a3550";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(5, 5, 86, 50, 22);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(30, 53);
    ctx.lineTo(34, 74);
    ctx.lineTo(52, 53);
    ctx.fill();
    ctx.moveTo(30, 54);
    ctx.lineTo(34, 74);
    ctx.lineTo(52, 54);
    ctx.stroke();
    ctx.fillStyle = "#d8432f";
    for (const x of [28, 48, 68]) {
      ctx.beginPath();
      ctx.arc(x, 30, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
