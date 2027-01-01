/**
 * The three chairlifts (shared LIFT_MODELS): stations, towers and rope merged into one mesh per lift,
 * chairs and riders as instances. Everything hangs on the same rope line, also the player's own chair.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CELL_SIZE, FUNPARK_COLORS, sampleLiveTerrainHeight, TERRAIN_WATER_LEVEL, SUMMIT_RESTAURANT, RESTAURANT_LANDING, RESTAURANT_RAMP_HALF, summitRestaurantOf, type SummitRestaurant, liftJoint, type LiftJoint, type CityState, type SkiRunRoute } from "../../../shared/src/index.ts";
import { box, compose, type Part } from "./models.ts";
import { framedWindow, lantern, shingleRoof, skiRack } from "./houseBits.ts";
import { STYLE } from "./modelStyle.ts";

/** Rope to the left and right of the line. */
export const ROPE_SIDE = 1.65;
const STATION_ROPE = 4.4;
const TOWER_ROPE = 6.6;
/** Chairs keep at least this much air below the rope. */
const CLEARANCE = 4;
const PLUM = STYLE.plum;
const STEEL = 0x8b818a;
const ROPE = 0x3c313b;
const SNOW = 0xf6f4f2;
const ORANGE = 0xf08a2c;
const GLASS_BLUE = 0x8ec8ea;
const DARK_WOOD = 0x6d4128;

const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>, top = r): Part => ({
  shape: "cyl", x, y, z, sx: top, sy: h, sz: r, color, ...rot,
});
const post = (x: number, z: number, y0: number, y1: number, w: number, color: number): Part => box(x, (y0 + y1) / 2, z, w, y1 - y0, w, color);

/** Which colour of each model takes the paint of the player. */
const PAINTED: readonly (readonly number[])[] = [[STYLE.tile], [ORANGE], [STYLE.teal], [STYLE.brick], [STYLE.brick]];

/** Colour a player chose for a lift; null = the original one. */
export function liftPaint(city: CityState, cell: number): number | null {
  const color = city.progress?.skiLifts?.[cell]?.color ?? 0;
  return color > 0 ? FUNPARK_COLORS[color]?.hex ?? null : null;
}

function painted(parts: Part[], model: number, paint: number | null): Part[] {
  return paint === null ? parts : parts.map((part) => (PAINTED[model]!.includes(part.color) ? { ...part, color: paint } : part));
}

/** Snow lying on both sides of a ridge along x, in soft uneven patches. */
function roofSnow(x: number, z: number, width: number, peak: number, angle: number, deep: number): Part[] {
  const parts: Part[] = [box(x, peak + 0.3, z, width, 0.16, 0.6, SNOW)];
  for (const side of [-1, 1]) for (let i = 0; i < 4; i += 1) {
    const long = deep * [1, 0.72, 0.9, 0.6][(i + (side > 0 ? 1 : 0)) % 4]!;
    const run = (long / 2) * Math.cos(angle);
    parts.push(box(x + (i - 1.5) * (width / 4), peak + 0.28 - run * Math.tan(angle), z + side * run, width / 4 + 0.02, 0.13, long, SNOW, { rx: side * angle }));
  }
  return parts;
}

/** Faceted shell over the rope, open below: flat crown with sloping flanks, the modern counterpart of a gable roof. */
function shell(half: number, y: number, z: number, long: number, color: number, flank: number, rib: number): Part[] {
  const crown = half * 0.55;
  const slope = half - crown;
  const parts: Part[] = [box(0, y + 0.5, z, crown * 2 + 0.1, 0.18, long, color), box(0, y + 0.62, z, crown * 2 - 0.3, 0.12, long - 0.5, SNOW)];
  for (const s of [-1, 1]) parts.push(box(s * (crown + slope / 2), y + 0.24, z, Math.hypot(slope, 0.5) + 0.06, 0.16, long, flank, { rz: -s * Math.atan2(0.5, slope) }), box(s * half, y - 0.1, z, 0.14, 0.3, long, color));
  for (let i = 0; i < 4; i += 1) {
    const at = z + (i - 1.5) * ((long - 0.3) / 3);
    for (const s of [-1, 1]) parts.push(box(s * (crown + slope / 2), y + 0.31, at, Math.hypot(slope, 0.5), 0.14, 0.12, rib, { rz: -s * Math.atan2(0.5, slope) }));
  }
  return parts;
}

/** Board with the runs of the mountain: blue, red and black lines on a snowy slope. Faces +x (`side` 1) or -x. */
function pisteMap(x: number, z: number, side: 1 | -1): Part[] {
  return [
    post(x, z - 0.72, 0.2, 2.2, 0.12, DARK_WOOD), post(x, z + 0.72, 0.2, 2.2, 0.12, DARK_WOOD),
    box(x, 1.6, z, 0.1, 1.05, 1.56, STYLE.wood), box(x + side * 0.05, 1.6, z, 0.04, 0.86, 1.36, GLASS_BLUE), box(x + side * 0.07, 1.42, z, 0.03, 0.48, 1.3, SNOW),
    box(x + side * 0.09, 1.5, z - 0.3, 0.02, 0.5, 0.07, STYLE.teal, { rx: 0.5 }), box(x + side * 0.09, 1.5, z + 0.05, 0.02, 0.56, 0.07, STYLE.brick, { rx: -0.4 }), box(x + side * 0.09, 1.5, z + 0.38, 0.02, 0.46, 0.07, PLUM, { rx: 0.3 }),
    box(x, 2.24, z, 0.34, 0.1, 1.8, STYLE.brick),
  ];
}

/** Bench along z against a wall. */
const bench = (x: number, z: number, long: number): Part[] => [box(x, 0.66, z, 0.46, 0.1, long, STYLE.wood), box(x, 0.44, z - long / 2 + 0.2, 0.36, 0.4, 0.1, DARK_WOOD), box(x, 0.44, z + long / 2 - 0.2, 0.36, 0.4, 0.1, DARK_WOOD)];

/**
 * Open pass-through mid station (no return wheel blocking chairs): shelter with wind wall, bench, piste map and ski rack.
 * Between x -3 and 3 everything stays free up to the rope, big chairs and cabins pass there.
 */
export function midStationParts(model: number): Part[] {
  const parts: Part[] = [
    box(0, -1.4, 0, 7.6, 3.0, 6.8, STYLE.stone), box(0, 0.06, 0, 7.8, 0.14, 7.0, 0xe4d8c4),
    box(0, STATION_ROPE + 0.42, -1.6, ROPE_SIDE * 2 + 1.8, 0.24, 0.28, STEEL), box(0, STATION_ROPE + 0.42, 1.6, ROPE_SIDE * 2 + 1.8, 0.24, 0.28, STEEL),
  ];
  for (let i = 0; i < 7; i += 1) parts.push(box(0, 0.17, -2.94 + i * 0.98, 7.3, 0.12, 0.92, i % 2 ? 0xb07a4c : 0xa56f43));
  for (const side of [-1, 1]) {
    const sx = side * ROPE_SIDE;
    parts.push(box(sx, STATION_ROPE + 0.18, 0, 0.18, 0.22, 4.2, STEEL));
    for (let i = 0; i < 5; i += 1) parts.push(cyl(sx, STATION_ROPE + 0.02, (i - 2) * 0.9, 0.2, 0.14, model === 1 ? STYLE.yellow : PLUM, { rz: Math.PI / 2 }));
    // Yellow edge: step back, chairs pass here
    parts.push(box(side * 2.95, 0.25, 0, 0.14, 0.05, 6.4, STYLE.yellow));
  }
  const walls = model === 0 ? STYLE.wood : STYLE.cream;
  const posts = model === 0 ? DARK_WOOD : model === 1 ? PLUM : STYLE.cream;
  const top = 5.15;
  for (const x of [-3.35, 3.35]) for (const z of [-2.5, 2.5]) parts.push(post(x, z, 0.2, top, 0.32, posts), box(x, 0.4, z, 0.52, 0.5, 0.52, STYLE.stone));
  for (const x of [-3.35, 3.35]) parts.push(box(x, top - 0.1, 0, 0.3, 0.26, 5.9, posts));
  for (const z of [-2.5, 2.5]) parts.push(box(0, top - 0.06, z, 6.9, 0.24, 0.26, posts));
  // Wind wall with windows on one side, railing on the other
  parts.push(box(-3.38, 0.9, 0, 0.16, 1.3, 4.7, walls), box(-3.38, 3.15, 0, 0.16, 0.5, 4.7, walls), box(-3.38, 2.2, 0, 0.06, 1.5, 4.7, GLASS_BLUE));
  for (const z of [-2.2, -0.75, 0.75, 2.2]) parts.push(box(-3.38, 2.2, z, 0.2, 1.5, 0.12, STYLE.white));
  parts.push(box(-3.38, 1.52, 0, 0.3, 0.1, 4.8, STYLE.white), ...bench(-3.1, -0.9, 2.2));
  parts.push(box(3.38, 1.2, 0, 0.12, 0.12, 4.8, posts), box(3.38, 0.75, 0, 0.1, 0.1, 4.8, posts), ...pisteMap(3.62, 1.3, 1), ...skiRack(3.62, -1.2, 3), ...lantern(-3.35, 4.2, 2.8), ...lantern(3.35, 4.2, 2.8));
  if (model === 0) {
    parts.push(...shingleRoof({ width: 7.9, half: 2.7, top, angle: 0.5, rows: 4, colors: [STYLE.tile], eave: 0.45, fill: STYLE.wood, fillWidth: 6.7, ridge: STYLE.brick }), ...roofSnow(0, 0, 7.2, top + 2.7 * Math.tan(0.5), 0.5, 1.5));
    for (const x of [-3.35, 3.35]) for (const z of [-1, 1]) parts.push(box(x, top - 0.55, z * 2.05, 0.18, 0.18, 1.1, DARK_WOOD, { rx: z * 0.8 }));
  } else if (model === 1) {
    parts.push(...shell(3.9, top + 0.15, 0, 6.3, PLUM, ORANGE, STYLE.cream), box(0, top + 0.18, 3.1, 5.4, 0.34, 0.08, STYLE.cream), box(0, top + 0.18, -3.1, 5.4, 0.34, 0.08, STYLE.cream));
  } else {
    parts.push(...shell(4.0, top + 0.15, 0, 6.6, STYLE.cream, STYLE.teal, STYLE.cream), box(0, top + 0.18, 3.25, 5.6, 0.36, 0.08, STYLE.brick), box(0, top + 0.18, -3.25, 5.6, 0.36, 0.08, STYLE.brick));
  }
  return parts;
}

/**
 * Covered footbridge from an intermediate station to the lift that branches off there, along +z, in world height.
 * It follows the ground, so whoever changes simply walks across.
 */
function walkwayParts(city: CityState, joint: LiftJoint): Part[] {
  const { mid } = joint;
  const long = Math.hypot(joint.x - mid.x, joint.z - mid.z);
  const dx = (joint.x - mid.x) / long;
  const dz = (joint.z - mid.z) / long;
  const ground = (z: number): number => sampleLiveTerrainHeight(city, mid.x + dx * z, mid.z + dz * z);
  const from = 3.3;
  const to = long - 3.3;
  const steps = Math.max(2, Math.round((to - from) / 1.6));
  const gap = (to - from) / steps;
  // Ends level with both decks, in between never below the snow
  const height = (i: number): number => {
    const z = from + i * gap;
    const t = z / long;
    return Math.max(ground(z) + 0.24, ground(0) * (1 - t) + ground(long) * t + 0.24);
  };
  const parts: Part[] = [];
  for (let i = 0; i < steps; i += 1) {
    const a = height(i);
    const b = height(i + 1);
    const tilt = -Math.atan2(b - a, gap);
    const run = Math.hypot(gap, b - a);
    const y = (a + b) / 2;
    const z = from + (i + 0.5) * gap;
    parts.push(box(0, y - 0.06, z, 2.6, 0.14, run + 0.04, i % 2 ? 0xb07a4c : 0xa56f43, { rx: tilt }), box(0, y - 0.9, z, 2.2, 1.6, gap, STYLE.stone));
    for (const s of [-1, 1]) parts.push(box(s * 1.25, y + 0.95, z, 0.1, 0.1, run, DARK_WOOD, { rx: tilt }), box(s * 1.25, y + 0.5, z, 0.07, 0.07, run, DARK_WOOD, { rx: tilt }));
    parts.push(box(0, y + 3.02, z, 3.3, 0.14, run + 0.06, STYLE.tile, { rx: tilt }), box(0, y + 3.14, z, 2.8, 0.1, run, SNOW, { rx: tilt }));
  }
  for (const i of [0, steps]) for (const s of [-1, 1]) parts.push(post(s * 1.25, from + i * gap, height(i) - 0.2, height(i) + 3, 0.18, DARK_WOOD));
  // Sign at the start: arrow to the other lift
  const y = height(0) + 2.55;
  const z = from - 0.14;
  parts.push(box(0, y, z, 2.3, 0.62, 0.12, STYLE.teal), box(-0.15, y, z - 0.08, 1.1, 0.14, 0.05, STYLE.white), box(0.42, y + 0.11, z - 0.08, 0.46, 0.13, 0.05, STYLE.white, { rz: -0.75 }), box(0.42, y - 0.11, z - 0.08, 0.46, 0.13, 0.05, STYLE.white, { rz: 0.75 }));
  return parts;
}

/** Station seen from its own spot: +z looks along the rope to the other station, the wheel turns around z = 0. */
export function stationParts(model: number, summit: boolean, withoutRestaurant = false): Part[] {
  if (model === 3) return dragStationParts(summit);
  if (model === 4) return tramStationParts(summit, withoutRestaurant);
  // Deep foundation: the downhill side of a summit is far below the deck
  const parts: Part[] = [box(0, -1.4, -0.2, 7.4, 3.1, 7.4, STYLE.stone), cyl(0, STATION_ROPE - 0.05, 0, ROPE_SIDE - 0.05, 0.2, STYLE.brick), cyl(0, STATION_ROPE - 0.05, 0, 0.4, 0.5, PLUM)];
  for (let i = 0; i < 3; i += 1) parts.push(box(0, STATION_ROPE - 0.05, 0, 3, 0.26, 0.18, STYLE.cream, { ry: (i * Math.PI) / 3 }));
  if (model === 0) {
    const wood = STYLE.wood;
    const dark = 0x6d4128;
    parts.push(box(0, 0.2, -0.2, 7.2, 0.24, 7.2, wood));
    for (let i = 0; i < 6; i += 1) parts.push(box(0, 0.34, -3.2 + i * 1.2, 7, 0.05, 1.05, i % 2 ? 0xb07a4c : 0xa56f43));
    for (const x of [-2.5, 2.5]) for (const z of [-2.2, 1.7]) parts.push(post(x, z, 0.3, 5.4, 0.36, dark));
    for (const z of [-2.2, 1.7]) parts.push(box(0, 5.3, z, 5.6, 0.34, 0.34, dark), box(0, STATION_ROPE + 0.35, z, 5, 0.2, 0.24, wood));
    parts.push(...shingleRoof({ z: -0.25, width: 7, half: 2.5, top: 5.56, angle: 0.56, rows: 5, colors: [STYLE.tile], eave: 0.6, fill: wood, fillWidth: 5.9, ridge: STYLE.brick }), ...roofSnow(0, -0.25, 6.3, 5.56 + 2.5 * Math.tan(0.56), 0.56, 1.5));
    parts.push(box(0, 1.6, -2.3, 4.6, 2.5, 0.2, wood));
    for (let i = 0; i < 5; i += 1) parts.push(box(-1.9 + i * 0.95, 1.6, -2.18, 0.08, 2.4, 0.06, dark));
    for (const x of [-1.2, 1.2]) parts.push(...framedWindow("z", -1, -2.4, x, 1.9, 1.1, 1.0, { shutters: STYLE.teal, flowers: true }));
    for (const x of [-2.5, 2.5]) for (const z of [-1, 1]) parts.push(box(x, 4.85, -0.25 + z * 1.45, 0.2, 0.2, 1.1, dark, { rx: z * 0.8 }));
    for (const x of [-2.5, 2.5]) for (const z of [-2.2, 1.7]) parts.push(box(x, 0.5, z, 0.58, 0.5, 0.58, STYLE.stone));
    parts.push(...skiRack(3.3, -1.3, 4), ...lantern(2.5, 3.9, 2.05), ...lantern(-2.5, 3.9, 2.05));
    if (!summit) parts.push(...ticketHut(wood, STYLE.tile));
    else parts.push(...pisteMap(-3.3, 0.6, -1));
    parts.push(box(0, 4.95, 1.92, 3.4, 0.62, 0.12, STYLE.cream), box(0, 4.95, 1.99, summit ? 1.3 : 2.4, 0.2, 0.05, STYLE.brick));
  } else if (model === 1) {
    parts.push(box(0, 0.24, -0.2, 7.2, 0.2, 7.2, 0xdccfbe));
    for (const z of [-1.7, 1.5]) parts.push(post(0, z, 0.2, 5, 0.62, PLUM));
    parts.push(
      box(0, 5.25, -0.1, 4.6, 0.5, 6.2, STYLE.cream), ...shell(2.6, 5.5, -0.1, 6.0, STYLE.cream, ORANGE, STYLE.cream),
      box(-2.33, 5.2, -0.1, 0.06, 0.2, 5.9, STYLE.teal), box(2.33, 5.2, -0.1, 0.06, 0.2, 5.9, STYLE.teal),
      box(0, 5.25, 3.02, 4.2, 0.24, 0.06, ORANGE), box(0, 5.25, -3.22, 4.2, 0.24, 0.06, ORANGE),
      box(0, 4.86, -0.1, 0.9, 0.3, 5.4, PLUM),
    );
    parts.push(box(2.75, 1.45, -2.1, 1.7, 2.3, 2, STYLE.cream), box(2.75, 1.75, -1.07, 1.35, 1.1, 0.06, STYLE.glass), box(1.88, 1.75, -2.1, 0.06, 1.1, 1.5, STYLE.glass), box(2.75, 2.68, -2.1, 2, 0.2, 2.3, PLUM), box(2.75, 2.84, -2.1, 1.8, 0.14, 2.1, SNOW), box(2.75, 1.14, -1.02, 1.6, 0.1, 0.22, STYLE.white), box(2.75, 1.75, -1.02, 0.07, 1.1, 0.05, STYLE.white), box(2.75, 0.55, -2.1, 1.78, 0.5, 2.08, STYLE.teal), ...framedWindow("z", -1, -3.1, 2.75, 1.75, 0.9, 0.9), ...skiRack(-3.3, -1.8, 4), ...pisteMap(-3.3, 0.9, -1));
    if (!summit) parts.push(...gates());
  } else {
    parts.push(box(0, 0.24, -0.2, 7.4, 0.2, 7.4, 0xdccfbe));
    // Hall: open to the line, glass at the back
    parts.push(
      box(0, 3.1, -3.4, 7, 5.6, 0.3, STYLE.cream), box(-3.4, 3.1, -1.6, 0.3, 5.6, 3.6, STYLE.cream), box(3.4, 3.1, -1.6, 0.3, 5.6, 3.6, STYLE.cream),
      post(-3.35, 2.6, 0.3, 5.9, 0.4, PLUM), post(3.35, 2.6, 0.3, 5.9, 0.4, PLUM),
      box(0, 6.0, -0.3, 8, 0.3, 7.4, STYLE.cream), ...shell(4.05, 6.1, -0.3, 7.5, STYLE.teal, STYLE.teal, STYLE.cream), box(0, 5.55, 3.3, 7.6, 0.7, 0.2, STYLE.cream), box(0, 5.55, 3.42, 3.6, 0.3, 0.05, STYLE.brick),
    );
    for (const x of [-2.1, 0, 2.1]) parts.push(box(x, 3.3, -3.58, 1.5, 2.6, 0.08, STYLE.glass), box(x, 3.3, -3.64, 0.08, 2.6, 0.04, STYLE.white));
    for (const side of [-1, 1]) parts.push(box(side * 3.57, 3.3, -1.6, 0.08, 2.6, 2.4, STYLE.glass), box(side * 3.63, 3.3, -1.6, 0.04, 2.6, 0.08, STYLE.white));
    // Timber slats below the windows, sills, flower boxes, lanterns
    for (let i = 0; i < 12; i += 1) parts.push(box(-3.3 + i * 0.6, 1.1, -3.6, 0.44, 1.5, 0.1, i % 2 ? STYLE.wood : 0xb07a4c));
    for (const side of [-1, 1]) for (let i = 0; i < 6; i += 1) parts.push(box(side * 3.6, 1.1, -3.1 + i * 0.6, 0.1, 1.5, 0.44, i % 2 ? STYLE.wood : 0xb07a4c));
    for (const x of [-2.1, 0, 2.1]) parts.push(box(x, 1.94, -3.72, 1.8, 0.12, 0.34, STYLE.white), box(x, 3.3, -3.64, 1.5, 0.08, 0.04, STYLE.white));
    for (const side of [-1, 1]) parts.push(box(side * 3.7, 1.94, -1.6, 0.34, 0.12, 2.7, STYLE.white), ...lantern(side * 3.35, 4.3, 2.95));
    parts.push(...skiRack(3.5, 1.3, 4), ...pisteMap(-3.5, 1.2, -1));
    parts.push(box(0, STATION_ROPE + 0.7, 0.2, 0.7, 0.7, 6, PLUM));
  }
  if (summit) parts.push(post(-3.1, 2.9, 0.2, 7.6, 0.14, STYLE.white), box(-2.35, 7.1, 2.9, 1.4, 0.85, 0.06, STYLE.brick), box(-2.35, 6.8, 2.9, 1.4, 0.26, 0.08, STYLE.yellow));
  return parts;
}

function ticketHut(wall: number, roof: number): Part[] {
  return [
    box(-3.1, 1.45, 2.1, 1.7, 2.3, 1.8, wall), ...framedWindow("z", 1, 3.0, -3.1, 1.75, 1.0, 0.85), ...framedWindow("x", -1, -3.95, 2.1, 1.75, 0.8, 0.8, { flowers: true }), box(-3.1, 1.16, 3.24, 1.5, 0.1, 0.4, STYLE.cream),
    ...shingleRoof({ x: -3.1, z: 2.1, width: 2.3, half: 0.9, top: 2.6, angle: 0.6, rows: 3, colors: [roof], eave: 0.35, fill: wall, fillWidth: 1.66, ridge: STYLE.brick }), box(-3.1, 3.5, 2.1, 1.9, 0.14, 0.5, SNOW),
  ];
}

function gates(): Part[] {
  const parts: Part[] = [];
  for (const x of [-2.9, -2.1, -1.3]) parts.push(box(x, 0.85, 2.7, 0.22, 1.1, 0.7, PLUM), box(x + 0.34, 0.95, 2.7, 0.5, 0.08, 0.08, STYLE.yellow));
  return parts;
}

/** Tower with the rope `height` above its foot. */
function towerParts(model: number, height: number): Part[] {
  if (model === 3) return dragTowerParts(height);
  if (model === 4) return tramTowerParts(height);
  const parts: Part[] = [box(0, -0.7, 0, 1.5, 2, 1.5, STYLE.stone)];
  if (model === 0) {
    const lean = Math.atan2(1, height);
    for (const side of [-1, 1]) parts.push(box(side * 0.55, height / 2, 0, 0.34, height, 0.36, STYLE.wood, { rz: side * lean }));
    for (const at of [0.25, 0.5, 0.75]) parts.push(box(0, height * at, 0, 2 * (1.05 - at) + 0.3, 0.2, 0.26, 0x6d4128));
  } else if (model === 1) parts.push(cyl(0, height / 2, 0, 0.36, height, PLUM, undefined, 0.26));
  else parts.push(cyl(0, height / 2, 0, 0.55, height, STYLE.cream, undefined, 0.36), cyl(0, height - 0.5, 0, 0.4, 0.5, STYLE.brick));
  // Concrete cap, ladder up one side and a maintenance step under the arm
  parts.push(box(0, 0.36, 0, 1.15, 0.2, 1.15, 0xe4d8c4));
  const ladder = model === 0 ? 0.3 : model === 1 ? 0.42 : 0.58;
  for (const x of [-0.17, 0.17]) parts.push(box(x, height / 2 + 0.2, ladder, 0.05, height - 1.4, 0.05, STEEL));
  for (let y = 1.1; y < height - 0.8; y += 0.8) parts.push(box(0, y, ladder, 0.36, 0.05, 0.05, STEEL));
  parts.push(box(0, height - 0.72, 0, 1.3, 0.08, 1.3, STEEL), box(0, Math.min(3.2, height * 0.5), ladder + 0.06, 0.5, 0.5, 0.05, STYLE.yellow));
  const arm = model === 0 ? STYLE.wood : model === 1 ? PLUM : STYLE.cream;
  parts.push(box(0, height - 0.12, 0, ROPE_SIDE * 2 + 0.7, 0.28, 0.36, arm), box(0, height + 0.06, 0, ROPE_SIDE * 2 + 0.4, 0.1, 0.42, SNOW));
  const wheels = model === 0 ? 2 : 4;
  for (const side of [-1, 1]) {
    parts.push(box(side * ROPE_SIDE, height + 0.02, 0, 0.2, 0.22, wheels * 0.42, model === 1 ? STYLE.yellow : STYLE.brick));
    for (let i = 0; i < wheels; i += 1) parts.push(cyl(side * ROPE_SIDE, height - 0.13, (i - (wheels - 1) / 2) * 0.42, 0.15, 0.16, ROPE, { rz: Math.PI / 2 }));
  }
  return parts;
}

/** Seat height below the rope (top of the bench); the player's own chair needs it. */
export const SEAT_DROP = 1.48;

/** One carrier, hanging from the rope at 0/0/0, front towards +z. Cabins are white where they take the paint of the single cabin. */
export function carrierParts(model: number, paint: number | null = null): Part[] {
  if (model === 3) return dragCarrierParts();
  if (model === 4) return tramCabinParts();
  return chairParts(model, paint);
}

/** The part of a chair that takes paint, in white, to be tinted for each lift: back of the bench or hood. Cabins are tinted as a whole. */
export function chairPaintParts(model: number): Part[] {
  return chairParts(model, 0xffffff, "paint");
}

export function chairFrameParts(model: number): Part[] {
  if (model === 3) return dragCarrierParts();
  if (model === 4) return tramCabinParts();
  return model === 2 ? chairParts(model, null) : chairParts(model, null, "frame");
}

/** Colour of that part when the player chose none. */
export const CHAIR_PAINT = [STYLE.wood, ORANGE] as const;

function chairParts(model: number, paint: number | null, only?: "paint" | "frame"): Part[] {
  const parts: Part[] = [box(0, 0, 0, 0.16, 0.16, 0.5, ROPE)];
  const tint: Part[] = [];
  if (model === 2) {
    const w = 1.9;
    const d = 1.9;
    const paint = 0xffffff;
    parts.push(
      box(0, -0.3, 0, 0.12, 0.6, 0.12, STEEL), box(0, -0.66, 0, w * 0.86, 0.14, d * 0.86, paint), box(0, -0.76, 0, w, 0.12, d, paint),
      box(0, -2.12, 0, w, 0.12, d, paint), box(0, -2.24, 0, w * 0.86, 0.12, d * 0.86, PLUM),
      box(-w / 2 + 0.05, -1.84, 0, 0.1, 0.5, d, paint), box(w / 2 - 0.05, -1.84, 0, 0.1, 0.5, d, paint),
      box(0, -1.84, -d / 2 + 0.05, w, 0.5, 0.1, paint), box(0, -1.84, d / 2 - 0.05, w, 0.5, 0.1, paint),
      box(0, -1.55, -0.62, w - 0.2, 0.12, 0.5, STYLE.wood),
    );
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(box(x * (w / 2 - 0.06), -1.2, z * (d / 2 - 0.06), 0.12, 0.8, 0.12, paint));
    parts.push(box(w / 2 + 0.06, -1.86, 0, 0.06, 0.12, 1.2, STYLE.yellow), box(-w / 2 - 0.06, -1.86, 0, 0.06, 0.12, 1.2, STYLE.yellow));
    return parts;
  }
  const half = model === 0 ? 0.74 : 1.18;
  const wood = 0xb07a4c;
  parts.push(box(0, -0.36, -0.2, 0.09, 0.76, 0.09, STEEL), box(0, -0.72, -0.3, half * 2, 0.09, 0.09, STEEL));
  for (const x of [-half, half]) parts.push(box(x, -1.12, -0.32, 0.08, 0.8, 0.08, STEEL), box(x, -1.22, 0.02, 0.09, 0.07, 0.66, STEEL));
  if (model === 0) {
    for (let i = 0; i < 4; i += 1) parts.push(box(0, SEAT_DROP * -1 - 0.05, -0.26 + i * 0.2, half * 2, 0.09, 0.16, i % 2 ? wood : STYLE.wood));
    for (let i = 0; i < 3; i += 1) tint.push(box(0, -1.32 + i * 0.22, -0.36, half * 2, 0.16, 0.08, paint ?? (i % 2 ? wood : STYLE.wood)));
    parts.push(box(0, -1.12, 0.36, half * 2 - 0.1, 0.07, 0.07, STYLE.brick));
  } else {
    parts.push(box(0, -SEAT_DROP - 0.08, 0.03, half * 2, 0.16, 0.76, PLUM), box(0, -1.15, -0.35, half * 2, 0.66, 0.13, PLUM));
    for (const x of [-0.59, 0, 0.59]) parts.push(box(x, -1.12, -0.27, 0.05, 0.6, 0.05, STEEL));
    parts.push(box(0, -1.12, 0.38, half * 2 - 0.1, 0.07, 0.07, STYLE.yellow));
    // Raised hood in signal orange
    const hood = paint ?? ORANGE;
    tint.push(box(0, -0.5, -0.32, half * 2 + 0.16, 0.08, 0.62, hood, { rx: -0.75 }), box(0, -0.27, 0.16, half * 2 + 0.16, 0.08, 0.6, hood, { rx: -0.08 }), box(0, -0.35, 0.6, half * 2 + 0.16, 0.08, 0.42, hood, { rx: 0.5 }));
  }
  return only === "paint" ? tint : only === "frame" ? parts : [...parts, ...tint];
}

/** Where the name hangs on a station: height, and how far out at the back and at the side of the line. */
const NAME_BOARD: readonly (readonly [number, number, number])[] = [[4.98, -3.3, 2.75], [5.25, -3.36, 3.16], [5.5, -3.72, 3.52], [3.3, -3.0, 2.6], [6.1, -6.5, 5.1]];

/** Painted board with the name of the lift, on both sides of a station. */
export function nameBoards(name: string, model: number, paint: number | null, spots: readonly { x: number; y: number; z: number; yaw: number }[]): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = `#${new THREE.Color(paint ?? [STYLE.brick, STYLE.plum, STYLE.brick, STYLE.brick, STYLE.brick][model]!).getHexString()}`;
  pen.fillRect(0, 0, 512, 96);
  pen.strokeStyle = "#f6ebd9";
  pen.lineWidth = 5;
  pen.strokeRect(8, 8, 496, 80);
  pen.fillStyle = "#fffaf0";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  let size = 58;
  do pen.font = `400 ${size}px "CL Sign", "CL Text", system-ui, sans-serif`;
  while (pen.measureText(name).width > 464 && (size -= 4) > 20);
  // Dark letters on light paint
  const { r, g, b } = new THREE.Color(pen.canvas ? paint ?? 0 : 0).convertLinearToSRGB();
  if (r * 0.3 + g * 0.59 + b * 0.11 > 0.66) pen.fillStyle = "#3c313b";
  pen.fillText(name, 256, 51);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const [up, back, front] = NAME_BOARD[model]!;
  const pieces: THREE.BufferGeometry[] = [];
  for (const { x, y, z, yaw } of spots) {
    for (const [out, turn] of [[back, Math.PI], [front, 0]] as const) {
      pieces.push(new THREE.PlaneGeometry(4.8, 0.9).rotateY(turn).translate(0, up, out).rotateY(yaw).translate(x, y, z));
    }
  }
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }));
}

/** The player is bigger than the guests on the lift: their chair grows with them, bench top at 0.6. */
const PLAYER_CHAIR_SCALE = 1.6;
/** Rope height above the player's feet so they sit on the bench. */
export const LIFT_ROPE_ABOVE = 0.6 + SEAT_DROP * PLAYER_CHAIR_SCALE;

/** Chair for players, standing on their feet instead of hanging from the rope. */
export function playerChair(model: number, paint: number | null = null): THREE.Mesh {
  const chair = new THREE.Mesh(compose(carrierParts(model, paint)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, color: model === 2 || model === 4 ? paint ?? CABIN_PAINTS[0] : 0xffffff }));
  chair.scale.setScalar(PLAYER_CHAIR_SCALE);
  chair.position.set(0, LIFT_ROPE_ABOVE, model === 2 ? 0.62 : 0.1);
  return chair;
}

/** The player's own T-bar: wide cross bar in the hands and a hanger that reaches up to the rope. */
export function playerDragBar(): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
  const bar = new THREE.Mesh(compose([
    box(0, 0, 0, 1.9, 0.12, 0.14, STYLE.brick),
    box(-0.93, 0, 0, 0.14, 0.16, 0.18, PLUM),
    box(0.93, 0, 0, 0.14, 0.16, 0.18, PLUM),
    box(-0.34, 0, 0, 0.3, 0.15, 0.17, PLUM),
    box(0.34, 0, 0, 0.3, 0.15, 0.17, PLUM),
  ]), material);
  bar.name = "drag-bar";
  const stem = new THREE.Mesh(compose([cyl(0, 0, 0, 0.045, 1, ROPE)]), material);
  stem.name = "drag-stem";
  const upper = new THREE.Mesh(compose([cyl(0, 0, 0, 0.045, 1, ROPE)]), material);
  upper.name = "drag-upper";
  group.add(bar, stem, upper);
  return group;
}

/** Lift and distance of the player's own chair: the resort layer leaves that place on the rope free. */
export const playerSeat: { cell: number; along: number; root: THREE.Object3D | null; mates: string[] } = { cell: -1, along: 0, root: null, mates: [] };
/** The same for the chairs of the others in the room. */
export const friendSeats: { cell: number; along: number }[] = [];

/** Where riders sit on the carrier, in rope coordinates. */
export const RIDER_SPOTS: readonly (readonly [number, number][])[] = [
  [[-0.35, 0.2], [0.35, 0.2]],
  [[-0.86, 0.2], [-0.29, 0.2], [0.29, 0.2], [0.86, 0.2]],
  [[-0.45, -0.32], [0.45, -0.32]],
  [[-0.32, -0.05], [0.32, -0.05]],
  [],
];

/** Colours of the single gondolas. */
export const CABIN_PAINTS = [STYLE.brick, STYLE.yellow, STYLE.teal, STYLE.cream];

function cellAt(city: CityState, x: number, z: number): number {
  const cx = Math.floor(x / CELL_SIZE + city.width / 2);
  const cy = Math.floor(z / CELL_SIZE + city.height / 2);
  return cx < 0 || cy < 0 || cx >= city.width || cy >= city.height ? -1 : cy * city.width + cx;
}

/** Something stands or runs here: no tower, no groomed snow, no marker poles. */
export function cellTaken(city: CityState, x: number, z: number): boolean {
  const cell = cellAt(city, x, z);
  return cell < 0 || city.terrain[cell] === 1 || city.services[cell] !== 0 || city.levels[cell]! > 0 || city.roads[cell] !== 0 || city.zones[cell] !== 0;
}

/** Rough height of what stands on the field, for the rope above it. */
function builtHeight(city: CityState, x: number, z: number): number {
  const cell = cellAt(city, x, z);
  if (cell < 0) return 0;
  if (city.levels[cell]! > 0) return 3 + city.levels[cell]! * 3.2;
  return city.services[cell] !== 0 ? 7 : 0;
}

export interface RopeStop {
  x: number;
  y: number;
  z: number;
  ground: number;
  /** 0 = pylon, 1 = mid station, 2 = end station (valley/summit). */
  kind: 0 | 1 | 2;
  /** Facing yaw of this tower/station (bisector at bends). */
  yaw: number;
  perpX: number;
  perpZ: number;
}

interface SegDir {
  dx: number;
  dz: number;
  yaw: number;
}

/** Rope from station to station: straight between towers (and through optional custom nodes/mid stations), high enough over every hump. */
export class RopeLine {
  private readonly city: CityState;
  readonly stops: RopeStop[] = [];
  readonly length: number;
  readonly valleyYaw: number;
  readonly summitYaw: number;
  private readonly groundMarks: number[] = [];
  private readonly groundYs: number[] = [];
  private readonly marks: number[] = [0];
  private readonly segs: SegDir[] = [];

  constructor(city: CityState, readonly route: SkiRunRoute, readonly model = 0) {
    this.city = city;
    const { valley, summit, nodes } = route;
    if (nodes && nodes.length > 0) {
      // Multi-segment polyline through custom anchor nodes (pylons & mid stations)
      const raw: Array<{ x: number; z: number; ground: number; kind: 0 | 1 | 2 }> = [
        { x: valley.x, z: valley.z, ground: valley.y, kind: 2 },
        ...nodes.map((n) => ({ x: n.x, z: n.z, ground: n.y, kind: n.type as 0 | 1 })),
        { x: summit.x, z: summit.z, ground: summit.y, kind: 2 },
      ];
      let total = 0;
      for (let i = 0; i < raw.length - 1; i += 1) {
        const a = raw[i]!;
        const b = raw[i + 1]!;
        const d = Math.max(0.1, Math.hypot(b.x - a.x, b.z - a.z));
        total += d;
        this.marks.push(total);
        this.segs.push({ dx: (b.x - a.x) / d, dz: (b.z - a.z) / d, yaw: Math.atan2(b.x - a.x, b.z - a.z) });
      }
      this.length = Math.max(8, total);
      for (let i = 0; i < raw.length; i += 1) {
        const r = raw[i]!;
        const yaw = i === 0
          ? this.segs[0]!.yaw
          : i === raw.length - 1
            ? this.segs[this.segs.length - 1]!.yaw
            : Math.atan2(this.segs[i - 1]!.dx + this.segs[i]!.dx, this.segs[i - 1]!.dz + this.segs[i]!.dz);
        const ropeOffset = r.kind === 0 ? this.towerRope : this.stationRope;
        this.stops.push({
          x: r.x,
          z: r.z,
          ground: r.ground,
          y: r.ground + ropeOffset,
          kind: r.kind,
          yaw,
          perpX: Math.cos(yaw),
          perpZ: -Math.sin(yaw),
        });
      }
    } else {
      // Classic straight 2-point lift: exact same auto-tower layout as before
      const dx = summit.x - valley.x;
      const dz = summit.z - valley.z;
      this.length = Math.max(8, Math.hypot(dx, dz));
      const dirX = dx / this.length;
      const dirZ = dz / this.length;
      const perpX = Math.cos(route.upYaw);
      const perpZ = -Math.sin(route.upYaw);
      const spot = (along: number, across = 0): [number, number] => [valley.x + dirX * along + perpX * across, valley.z + dirZ * along + perpZ * across];
      const ground = (along: number): number => sampleLiveTerrainHeight(city, ...spot(along));
      const spans = Math.max(3, Math.min(60, Math.round(this.length / 34)));
      const gap = this.length / spans;
      this.stops.push({ x: valley.x, z: valley.z, ground: valley.y, y: valley.y + this.stationRope, kind: 2, yaw: route.upYaw, perpX, perpZ });
      for (let i = 1; i < spans; i += 1) {
        const along = this.towerSpot(city, gap * i, gap * 0.42, spot);
        if (along === null) continue;
        const [x, z] = spot(along);
        const foot = ground(along);
        this.marks.push(along);
        this.stops.push({ x, z, ground: foot, y: foot + this.towerRope, kind: 0, yaw: route.upYaw, perpX, perpZ });
      }
      this.marks.push(this.length);
      this.stops.push({ x: summit.x, z: summit.z, ground: summit.y, y: summit.y + this.stationRope, kind: 2, yaw: route.upYaw, perpX, perpZ });
      for (let i = 0; i < this.stops.length - 1; i += 1) {
        this.segs.push({ dx: dirX, dz: dirZ, yaw: route.upYaw });
      }
    }

    this.valleyYaw = this.segs[0]!.yaw;
    this.summitYaw = this.segs[this.segs.length - 1]!.yaw;

    // Lift the towers around a hump or a house instead of dragging the chairs through it
    const last = this.stops.length - 1;
    const need: { i: number; t: number; y: number }[] = [];
    for (let i = 0; i < last; i += 1) {
      const a = this.stops[i]!;
      const b = this.stops[i + 1]!;
      const span = this.marks[i + 1]! - this.marks[i]!;
      const steps = Math.max(5, Math.ceil(span / 5));
      for (let k = 1; k < steps; k += 1) {
        const t = k / steps;
        const cx = a.x + (b.x - a.x) * t;
        const cz = a.z + (b.z - a.z) * t;
        let house = 0;
        for (const side of [-1, 1]) {
          const sx = a.x + a.perpX * ROPE_SIDE * side + ((b.x + b.perpX * ROPE_SIDE * side) - (a.x + a.perpX * ROPE_SIDE * side)) * t;
          const sz = a.z + a.perpZ * ROPE_SIDE * side + ((b.z + b.perpZ * ROPE_SIDE * side) - (a.z + a.perpZ * ROPE_SIDE * side)) * t;
          house = Math.max(house, builtHeight(city, sx, sz));
        }
        const wCell = cellAt(city, cx, cz);
        const clear = this.model === 3 ? DRAG_CLEARANCE : this.model === 4 ? TRAM_CLEARANCE : CLEARANCE;
        const ground = sampleLiveTerrainHeight(city, cx, cz);
        this.groundMarks.push(this.marks[i]! + span * t);
        this.groundYs.push(ground);
        const minClear = wCell >= 0 && city.terrain[wCell] === 1 ? TERRAIN_WATER_LEVEL + 14.0 : ground + clear + house;
        need.push({ i, t, y: Math.max(ground + clear + house, minClear) });
      }
    }
    for (let pass = 0; pass < 3; pass += 1) {
      for (const { i, t, y } of need) {
        const a = this.stops[i]!;
        const b = this.stops[i + 1]!;
        const missing = y - (a.y + (b.y - a.y) * t);
        if (missing <= 0) continue;
        if (i > 0 && a.kind === 0) a.y += missing;
        if (i + 1 < last && b.kind === 0) b.y += missing;
      }
    }
  }

  private get towerRope(): number {
    return this.model === 3 ? DRAG_TOWER_ROPE : this.model === 4 ? TRAM_STATION_ROPE + 1.6 : TOWER_ROPE;
  }

  private get stationRope(): number {
    return this.model === 3 ? DRAG_STATION_ROPE : this.model === 4 ? TRAM_STATION_ROPE : STATION_ROPE;
  }

  /** Ground under the rope `along` metres from the valley, from the samples taken when the line was built. */
  groundAt(along: number): number {
    const m = this.groundMarks;
    if (m.length === 0) return this.route.valley.y;
    let lo = 0;
    let hi = m.length - 1;
    if (along <= m[0]!) return this.groundYs[0]!;
    if (along >= m[hi]!) return this.groundYs[hi]!;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (m[mid]! <= along) lo = mid;
      else hi = mid;
    }
    const t = (along - m[lo]!) / Math.max(1e-6, m[hi]! - m[lo]!);
    return this.groundYs[lo]! + (this.groundYs[hi]! - this.groundYs[lo]!) * t;
  }

  /**
   * Pendelbahn: cabin on `side` at `along` metres from the valley. The two cabins hang on their own track rope
   * and never go around the stations.
   */
  shuttle(along: number, side: number, out: { x: number; y: number; z: number; yaw: number }): void {
    const { i, t } = this.segIndex(along);
    const a = this.stops[i]!;
    const b = this.stops[i + 1]!;
    const ax = a.x + a.perpX * TRAM_SIDE * side;
    const az = a.z + a.perpZ * TRAM_SIDE * side;
    const bx = b.x + b.perpX * TRAM_SIDE * side;
    const bz = b.z + b.perpZ * TRAM_SIDE * side;
    out.x = ax + (bx - ax) * t;
    out.z = az + (bz - az) * t;
    out.y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.6;
    out.yaw = this.segs[i]!.yaw;
  }

  /** Export interior stops as flat [x, z, type, ...] for seeding the lift editor. */
  toNodes(): number[] {
    const out: number[] = [];
    for (let i = 1; i < this.stops.length - 1; i += 1) {
      const s = this.stops[i]!;
      out.push(Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10, s.kind === 1 ? 1 : 0);
    }
    return out;
  }

  /** Mid stations with their distance along the uphill rope. */
  midStations(): Array<{ along: number; x: number; y: number; z: number; yaw: number }> {
    const out: Array<{ along: number; x: number; y: number; z: number; yaw: number }> = [];
    for (let i = 1; i < this.stops.length - 1; i += 1) {
      const s = this.stops[i]!;
      if (s.kind === 1) out.push({ along: this.marks[i]!, x: s.x, y: s.ground, z: s.z, yaw: s.yaw });
    }
    return out;
  }

  /** Free place for a tower near `along`: a few metres up or down the line, or none at all. */
  private towerSpot(city: CityState, along: number, reach: number, spot: (along: number, across?: number) => [number, number]): number | null {
    for (let off = 0; off <= reach; off += 2) {
      for (const side of off === 0 ? [1] : [1, -1]) {
        const at = along + off * side;
        if (![-1.1, 0, 1.1].some((x) => cellTaken(city, ...spot(at + x)) || cellTaken(city, ...spot(at, x)))) return at;
      }
    }
    return null;
  }

  /** Full round of one chair: up, around the top wheel, down, around the bottom wheel. */
  get loop(): number {
    return 2 * this.length + 2 * Math.PI * ROPE_SIDE;
  }

  private segIndex(along: number): { i: number; t: number } {
    const at = Math.max(0, Math.min(this.length, along));
    let i = 0;
    while (i < this.stops.length - 2 && at > this.marks[i + 1]!) i += 1;
    const span = this.marks[i + 1]! - this.marks[i]!;
    return { i, t: span > 1e-6 ? (at - this.marks[i]!) / span : 0 };
  }

  /** Rope height at `along` metres from the valley station. */
  heightAt(along: number): number {
    const { i, t } = this.segIndex(along);
    const a = this.stops[i]!;
    return a.y + (this.stops[i + 1]!.y - a.y) * t - Math.sin(t * Math.PI) * 0.3;
  }

  /** Position and heading after `distance` metres on the loop, starting uphill at the valley wheel. */
  place(distance: number, out: { x: number; y: number; z: number; yaw: number }): void {
    const { valley, summit } = this.route;
    const half = Math.PI * ROPE_SIDE;
    let d = ((distance % this.loop) + this.loop) % this.loop;
    if (d < this.length) {
      const seg = this.on(d, 1, out);
      out.yaw = this.segs[seg]!.yaw;
      return;
    }
    d -= this.length;
    if (d < half) {
      this.turn(summit, d / ROPE_SIDE, 1, this.stops[this.stops.length - 1]!, this.segs[this.segs.length - 1]!, out);
      return;
    }
    d -= half;
    if (d < this.length) {
      const seg = this.on(this.length - d, -1, out);
      out.yaw = this.segs[seg]!.yaw + Math.PI;
      return;
    }
    this.turn(valley, (d - this.length) / ROPE_SIDE, -1, this.stops[0]!, this.segs[0]!, out);
  }

  private on(along: number, side: number, out: { x: number; y: number; z: number }, width = ROPE_SIDE): number {
    const { i, t } = this.segIndex(along);
    const a = this.stops[i]!;
    const b = this.stops[i + 1]!;
    const ax = a.x + a.perpX * width * side;
    const az = a.z + a.perpZ * width * side;
    const bx = b.x + b.perpX * width * side;
    const bz = b.z + b.perpZ * width * side;
    out.x = ax + (bx - ax) * t;
    out.z = az + (bz - az) * t;
    out.y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.3;
    return i;
  }

  private turn(centre: { x: number; z: number }, angle: number, side: number, stop: RopeStop, seg: SegDir, out: { x: number; y: number; z: number; yaw: number }): void {
    const across = Math.cos(angle) * ROPE_SIDE * side;
    const beyond = Math.sin(angle) * ROPE_SIDE * side;
    out.x = centre.x + stop.perpX * across + seg.dx * beyond;
    out.z = centre.z + stop.perpZ * across + seg.dz * beyond;
    out.y = stop.y;
    out.yaw = seg.yaw + (side > 0 ? 0 : Math.PI) - angle;
  }

  /** Stations, towers and both ropes as one shape in world coordinates. */
  geometry(model: number, paint: number | null = null): THREE.BufferGeometry {
    const pieces: THREE.BufferGeometry[] = [];
    const { valley, summit } = this.route;
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const add = (parts: Part[], x: number, y: number, z: number, yaw: number) =>
      pieces.push(compose(parts).applyMatrix4(matrix.compose(new THREE.Vector3(x, y, z), turn.setFromAxisAngle(up, yaw), one)));
    add(painted(stationParts(model, false), model, paint), valley.x, valley.y, valley.z, this.valleyYaw);
    const restaurant = model === 4 && this.city ? summitRestaurantOf(this.city, this.route.liftCell) : undefined;
    const raised = restaurant && Math.hypot(restaurant.x - summit.x, restaurant.z - summit.z) < 0.1 ? restaurant : undefined;
    add(painted(stationParts(model, true, !!raised), model, paint), summit.x, summit.y, summit.z, this.summitYaw + Math.PI);
    if (raised) add(painted(raisedRestaurantParts(raised), model, paint), summit.x, summit.y, summit.z, this.summitYaw + Math.PI);
    const joint = this.city ? liftJoint(this.city, this.route.liftCell) : null;
    if (joint) add(walkwayParts(this.city, joint), joint.mid.x, 0, joint.mid.z, Math.atan2(joint.x - joint.mid.x, joint.z - joint.mid.z));
    for (const stop of this.stops.slice(1, -1)) {
      if (stop.kind === 1) add(painted(midStationParts(model), model, paint), stop.x, stop.ground, stop.z, stop.yaw);
      else add(towerParts(model, stop.y - stop.ground), stop.x, stop.ground, stop.z, stop.yaw);
    }
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const spot = { x: 0, y: 0, z: 0 };
    const width = model === 4 ? TRAM_SIDE : ROPE_SIDE;
    // Pendelbahn: a thick track rope on each side and the thinner haul rope below it
    for (const side of [-1, 1]) {
      for (let i = 0; i < (this.stops.length - 1) * 4; i += 1) {
        const from0 = this.marks[i >> 2]!;
        const step = (this.marks[(i >> 2) + 1]! - from0) / 4;
        this.on(from0 + (i % 4) * step, side, spot, width);
        from.set(spot.x, spot.y + 0.06, spot.z);
        this.on(from0 + ((i % 4) + 1) * step, side, spot, width);
        to.set(spot.x, spot.y + 0.06, spot.z);
        dir.copy(to).sub(from);
        if (dir.lengthSq() < 1e-6) continue;
        const rope = compose([{ shape: "cyl", x: 0, y: 0, z: 0, sx: model === 4 ? 0.11 : 0.06, sy: dir.length(), sz: model === 4 ? 0.11 : 0.06, color: ROPE }]);
        pieces.push(rope.applyMatrix4(matrix.compose(from.add(to).multiplyScalar(0.5), turn.setFromUnitVectors(up, dir.normalize()), one)));
      }
    }
    const merged = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    return merged;
  }
}

/** Freeze a posed figure into one vertex-coloured shape, so many riders are drawn at once. */
export function bakeFigure(root: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const pieces: THREE.BufferGeometry[] = [];
  const tint = new THREE.Color();
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    source.applyMatrix4(mesh.matrixWorld);
    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    // Flat faces stay flat under a shared smooth material
    if (material.flatShading || !source.getAttribute("normal")) source.computeVertexNormals();
    const count = source.getAttribute("position").count;
    tint.copy(material.color ?? new THREE.Color(0xffffff));
    const own = material.vertexColors ? source.getAttribute("color") : undefined;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = tint.r * (own ? own.getX(i) : 1);
      colors[i * 3 + 1] = tint.g * (own ? own.getY(i) : 1);
      colors[i * 3 + 2] = tint.b * (own ? own.getZ(i) : 1);
    }
    const piece = new THREE.BufferGeometry();
    piece.setAttribute("position", new THREE.BufferAttribute(new Float32Array(source.getAttribute("position").array), 3));
    piece.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(source.getAttribute("normal").array), 3));
    piece.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    pieces.push(piece);
  });
  return mergeGeometries(pieces);
}

// ---------------------------------------------------------------------------------------------
// Schlepplift (drag lift) and Pendelbahn (aerial tramway)

/** Rope of the drag lift: low, the hangers reach down to the riders on the snow. */
const DRAG_STATION_ROPE = 4.6;
const DRAG_TOWER_ROPE = 5.0;
const DRAG_CLEARANCE = 3.4;
/** Cabin floor of the tramway is 5.3 below the rope. */
const TRAM_CLEARANCE = 7.2;
/** Where the T-bar hangs below the rope. */
export const DRAG_BAR_DROP = 3.55;
/** Big cabins of the tramway hang this far apart, one on each side. */
export const TRAM_SIDE = 3.1;
const TRAM_STATION_ROPE = 7.2;
const CREAM_WALL = STYLE.cream;

function dragStationParts(summit: boolean): Part[] {
  const parts: Part[] = [
    box(0, -1.2, -0.2, 6.2, 2.6, 6.2, STYLE.stone),
    box(0, 0.12, -0.2, 6.0, 0.16, 6.0, 0xe9eef2),
  ];
  if (!summit) {
    // Drive station: small machine hut with the motor, bullwheel on a frame
    for (const x of [-1.9, 1.9]) parts.push(post(x, -1.4, 0.2, DRAG_STATION_ROPE + 0.3, 0.34, DARK_WOOD), post(x, 1.2, 0.2, DRAG_STATION_ROPE + 0.3, 0.34, DARK_WOOD));
    parts.push(
      box(0, DRAG_STATION_ROPE + 0.35, -0.1, 4.6, 0.3, 3.4, STYLE.wood),
      cyl(0, DRAG_STATION_ROPE - 0.05, -0.1, ROPE_SIDE + 0.1, 0.22, STYLE.brick),
      box(-3.9, 1.35, -1.6, 2.4, 2.3, 2.6, STYLE.wood),
      ...shingleRoof({ x: -3.9, z: -1.6, width: 3, half: 1.3, top: 2.5, angle: 0.58, rows: 3, colors: [STYLE.tile, 0xd9572a, 0xee7a3c], eave: 0.4, fill: STYLE.wood, fillWidth: 2.36, ridge: STYLE.brick }), box(-3.9, 3.62, -1.6, 2.6, 0.14, 0.5, SNOW),
      ...framedWindow("z", 1, -0.3, -3.9, 1.6, 1.0, 0.8, { flowers: true }), ...framedWindow("z", -1, -2.9, -3.9, 1.6, 1.0, 0.8), ...framedWindow("x", -1, -5.1, -1.6, 1.6, 1.0, 0.8, { shutters: STYLE.teal }),
      box(0, DRAG_STATION_ROPE + 0.58, -0.1, 5, 0.16, 3.8, STYLE.tile), box(0, DRAG_STATION_ROPE + 0.72, -0.1, 4.6, 0.14, 3.4, SNOW), cyl(0, DRAG_STATION_ROPE - 0.05, -0.1, 0.4, 0.5, PLUM), ...skiRack(-5.5, 0.6, 3),
      box(-2.67, 1.1, -1.6, 0.06, 1.7, 0.8, DARK_WOOD),
    );
    // Starting gate: a bar that swings up when the next rider is ready
    parts.push(post(2.6, 2.4, 0.2, 1.5, 0.14, STYLE.yellow), post(4.2, 2.4, 0.2, 1.5, 0.14, STYLE.yellow), box(3.4, 1.25, 2.4, 1.7, 0.1, 0.1, STYLE.brick));
  } else {
    // Return station: a single mast with the wheel, riders let go before it
    parts.push(
      post(0, -0.6, 0.2, DRAG_STATION_ROPE + 0.4, 0.5, DARK_WOOD),
      box(0, DRAG_STATION_ROPE + 0.3, -0.6, 4.4, 0.3, 0.5, STYLE.wood),
      cyl(0, DRAG_STATION_ROPE - 0.05, -0.6, ROPE_SIDE + 0.1, 0.22, STYLE.brick),
      box(0, DRAG_STATION_ROPE + 0.75, -0.6, 4.8, 0.16, 1.2, STYLE.brick), box(0, DRAG_STATION_ROPE + 0.88, -0.6, 4.4, 0.14, 0.9, SNOW), cyl(0, DRAG_STATION_ROPE - 0.05, -0.6, 0.4, 0.5, PLUM),
      box(-1.0, 3.9, -0.6, 2.2, 0.2, 0.24, DARK_WOOD, { rz: -0.75 }), box(1.0, 3.9, -0.6, 2.2, 0.2, 0.24, DARK_WOOD, { rz: 0.75 }), box(0, 0.5, -0.6, 1, 0.7, 1, STYLE.stone),
    );
  }
  return parts;
}

function dragTowerParts(height: number): Part[] {
  const parts: Part[] = [box(0, -0.6, 0, 1.2, 1.6, 1.2, STYLE.stone), cyl(0, height / 2, 0, 0.26, height, STYLE.wood, undefined, 0.2)];
  parts.push(box(0, height - 0.1, 0, ROPE_SIDE * 2 + 0.6, 0.22, 0.3, DARK_WOOD), box(0, height + 0.05, 0, ROPE_SIDE * 2 + 0.3, 0.08, 0.34, SNOW));
  for (const side of [-1, 1]) {
    parts.push(box(side * ROPE_SIDE, height + 0.0, 0, 0.16, 0.18, 0.8, STYLE.brick));
    for (const z of [-0.2, 0.2]) parts.push(cyl(side * ROPE_SIDE, height - 0.12, z, 0.13, 0.14, ROPE, { rz: Math.PI / 2 }));
  }
  return parts;
}

/** T-bar hanger: clamp, telescopic pole with the spring box, stem and the cross bar for two riders. */
function dragCarrierParts(): Part[] {
  const d = DRAG_BAR_DROP;
  return [
    box(0, 0, 0, 0.14, 0.18, 0.42, ROPE),
    box(0, -0.34, 0, 0.22, 0.5, 0.26, STYLE.yellow),
    cyl(0, -0.6 - (d - 1.3) / 2, 0, 0.035, d - 1.3, STEEL),
    box(0, -d + 0.62, 0, 0.07, 0.18, 0.07, STEEL),
    box(0, -d + 0.2, -0.1, 0.06, 0.8, 0.06, STEEL, { rx: -0.25 }),
    box(0, -d, -0.2, 1.25, 0.09, 0.12, STYLE.brick),
    box(-0.6, -d, -0.2, 0.1, 0.12, 0.16, PLUM), box(0.6, -d, -0.2, 0.1, 0.12, 0.16, PLUM),
  ];
}

/** Roof of the tramway hall, high enough for ropes and wheels below it, with a glass lantern band around. */
function tramRoof(z: number): Part[] {
  const parts: Part[] = shell(7.9, 9.15, z, 12.6, STYLE.brick, STYLE.brick, STYLE.cream);
  for (const s of [-1, 1]) {
    parts.push(box(s * 7.0, 7.95, z, 0.12, 1.9, 11.4, GLASS_BLUE));
    for (let i = 0; i < 6; i += 1) parts.push(box(s * 7.0, 7.95, z + (i - 2.5) * 2.24, 0.26, 1.9, 0.2, STYLE.white));
  }
  parts.push(box(0, 7.95, z - 5.3, 14, 1.9, 0.12, GLASS_BLUE));
  for (let i = 0; i < 7; i += 1) parts.push(box((i - 3) * 2.3, 7.95, z - 5.3, 0.2, 1.9, 0.26, STYLE.white));
  return parts;
}

function tramStationParts(summit: boolean, withoutRestaurant = false): Part[] {
  const side = TRAM_SIDE;
  const parts: Part[] = [box(0, -2.2, -0.4, 15, 4.6, 13, STYLE.stone)];
  if (!summit) {
    // Valley station: concrete hall, the two cabins arrive side by side
    parts.push(
      box(0, 0.2, -0.4, 14.6, 0.3, 12.6, 0xdccfbe),
      box(0, 3.4, -6.2, 14.4, 6.2, 0.5, CREAM_WALL),
      box(-7.0, 3.4, -1.2, 0.5, 6.2, 10.4, CREAM_WALL), box(7.0, 3.4, -1.2, 0.5, 6.2, 10.4, CREAM_WALL),
      box(0, 6.8, -5.6, 15.4, 0.5, 2.6, STYLE.brick), ...[-1, 1].map((s) => box(s * 7.1, 6.8, 0.4, 1.2, 0.5, 9.4, STYLE.brick)), box(0, 9.0, -1.0, 15.0, 0.3, 12.0, CREAM_WALL), ...tramRoof(-1.0),
      box(0, 6.1, 4.9, 14.4, 0.9, 0.3, CREAM_WALL), box(0, 6.1, 5.08, 4.6, 0.36, 0.05, STYLE.brick),
    );
    for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) parts.push(box(x, 3.6, -6.48, 1.6, 3.0, 0.08, STYLE.glass), box(x, 3.6, -6.54, 0.08, 3.0, 0.04, STYLE.white));
    for (const s of [-1, 1]) for (const z of [-3.6, -0.6]) parts.push(box(s * 7.28, 3.6, z, 0.08, 3.0, 2.2, STYLE.glass), box(s * 7.34, 3.6, z, 0.04, 3.0, 0.08, STYLE.white));
    for (let i = 0; i < 20; i += 1) parts.push(box(-6.84 + i * 0.72, 1.15, -6.5, 0.54, 1.6, 0.1, i % 2 ? STYLE.wood : 0xb07a4c));
    for (const s of [-1, 1]) for (let i = 0; i < 14; i += 1) parts.push(box(s * 7.3, 1.15, -5.9 + i * 0.72, 0.1, 1.6, 0.54, i % 2 ? STYLE.wood : 0xb07a4c));
    for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) parts.push(box(x, 2.05, -6.64, 1.9, 0.12, 0.36, STYLE.white));
    for (const s of [-1, 1]) parts.push(box(s * 7.0, 3.4, 4.3, 0.7, 6.2, 0.7, STYLE.brick), ...lantern(s * 7.0, 3.6, 4.95), ...bench(s * 6.4, -1.5, 2.4));
    // Platform edges and the buffers where the cabins stop
    for (const s of [-1, 1]) parts.push(box(s * (side + 2.4), 0.45, 0.6, 1.6, 0.2, 7.4, STYLE.brick), box(s * side, 1.0, 3.9, 0.3, 1.4, 0.3, STYLE.yellow));
    for (const s of [-1, 1]) parts.push(cyl(s * side, TRAM_STATION_ROPE, -4.6, 1.6, 0.4, PLUM), box(s * side, TRAM_STATION_ROPE + 0.4, -1.0, 0.5, 0.5, 7.4, STEEL));
    parts.push(box(0, TRAM_STATION_ROPE + 0.6, -4.6, side * 2 + 1.2, 0.5, 0.6, STEEL));
    return parts;
  }
  // Summit station with the restaurant beside it
  parts.push(
    box(0, 0.2, -0.4, 14.6, 0.3, 12.6, 0xdccfbe),
    box(-4.6, 3.6, -5.6, 5.2, 6.6, 0.5, CREAM_WALL),
    box(-7.0, 3.6, -1.0, 0.5, 6.6, 9.6, CREAM_WALL),
    box(-7.1, 7.1, -1.0, 0.9, 0.5, 11.6, STYLE.teal), box(-4.6, 7.1, -5.8, 5.8, 0.5, 1.6, STYLE.teal), box(-4.6, 9.0, -1.0, 6.2, 0.4, 11.8, STYLE.teal), box(-4.6, 9.28, -1.0, 5.7, 0.2, 11.2, SNOW),
    box(-7.0, 8.0, -1.0, 0.12, 1.7, 9.6, GLASS_BLUE), box(-4.6, 8.0, -5.6, 5.0, 1.7, 0.12, GLASS_BLUE),
    ...[-3.9, -1.0, 1.9].flatMap((z) => framedWindow("x", -1, -7.25, z, 4.0, 1.8, 2.2)), ...framedWindow("z", -1, -5.85, -4.6, 4.0, 2.6, 2.2),
    post(-7.0, 3.9, 0.3, 9, 0.5, CREAM_WALL), ...lantern(-7.0, 4.2, 4.3), ...bench(-6.5, -1, 3),
  );
  for (const z of [-5.6, -2.6, 0.5, 3.6]) parts.push(box(-7.0, 8.0, z, 0.26, 1.7, 0.2, STYLE.white));
  for (let i = 0; i < 13; i += 1) parts.push(box(-7.3, 1.3, -5.4 + i * 0.72, 0.1, 1.9, 0.54, i % 2 ? STYLE.wood : 0xb07a4c));
  for (const s of [-1, 1]) parts.push(cyl(s * side, TRAM_STATION_ROPE, -4.4, 1.6, 0.4, PLUM), box(s * side, TRAM_STATION_ROPE + 0.4, -0.8, 0.5, 0.5, 7.2, STEEL));
  parts.push(box(0, TRAM_STATION_ROPE + 0.6, -4.4, side * 2 + 1.2, 0.5, 0.6, STEEL));
  if (!withoutRestaurant) parts.push(...tramRestaurantParts());
  return parts;
}

/**
 * Summit restaurant of the tramway, in station coordinates (the station's +z looks down to the valley).
 * Open inside: floor, walls with a door on the valley side, big windows, tables. Walkers go in through the door.
 */
export const TRAM_RESTAURANT = SUMMIT_RESTAURANT;

export function tramRestaurantParts(): Part[] {
  const R = TRAM_RESTAURANT;
  const cx = (R.x0 + R.x1) / 2;
  const cz = (R.z0 + R.z1) / 2;
  const w = R.x1 - R.x0;
  const d = R.z1 - R.z0;
  const t = 0.32;
  const h = R.wallTop - R.floor;
  const mid = R.floor + h / 2;
  const parts: Part[] = [
    box(cx, R.floor - 0.12, cz, w + 0.6, 0.24, d + 0.6, 0xb07a4c),
  ];
  // Walls with open panorama windows: from inside one sees the mountains and the valley
  const sill = R.floor + 1.0;
  const lintel = R.wallTop - 0.7;
  const wall = (alongX: boolean, fixed: number, a: number, b: number, windows: number[], width: number) => {
    const piece = (from: number, to: number, y0: number, y1: number, color: number, thick = t) => {
      if (to - from <= 0.001 || y1 - y0 <= 0.001) return;
      const c = (from + to) / 2;
      parts.push(alongX
        ? box(c, (y0 + y1) / 2, fixed, to - from, y1 - y0, thick, color)
        : box(fixed, (y0 + y1) / 2, c, thick, y1 - y0, to - from, color));
    };
    piece(a, b, R.floor, sill, STYLE.wood);
    piece(a, b, lintel, R.wallTop, CREAM_WALL);
    let cursor = a;
    for (const c of windows) {
      const l = Math.max(a, c - width / 2), r = Math.min(b, c + width / 2);
      piece(cursor, l, sill, lintel, CREAM_WALL);
      piece(l - 0.06, l + 0.04, sill, lintel, STYLE.white, t + 0.08);
      piece(r - 0.04, r + 0.06, sill, lintel, STYLE.white, t + 0.08);
      piece(l, r, sill - 0.07, sill + 0.03, STYLE.white, t + 0.14);
      piece(c - 0.035, c + 0.035, sill, lintel, STYLE.white, 0.08);
      cursor = r;
    }
    piece(cursor, b, sill, lintel, CREAM_WALL);
  };
  wall(true, R.z0 + t / 2, R.x0, R.x1, [3.0, 5.6, 8.2, 10.9], 2.0);
  wall(false, R.x1 - t / 2, R.z0, R.z1, [-3.8, -0.8, 2.2], 2.2);
  // Valley wall with the door in the middle
  wall(true, R.z1 - t / 2, R.x0, R.doorX - R.doorHalf, [2.4, 4.4], 1.5);
  wall(true, R.z1 - t / 2, R.doorX + R.doorHalf, R.x1, [9.1, 11.2], 1.6);
  parts.push(box(R.doorX, R.wallTop - 0.45, R.z1 - t / 2, R.doorHalf * 2, 0.9, t, CREAM_WALL));
  parts.push(box(R.doorX, R.wallTop - 0.95, R.z1 + 0.35, R.doorHalf * 2 + 0.8, 0.14, 1.0, STYLE.brick));
  // Wall towards the station: doorway from the platform
  parts.push(box(R.x0 + t / 2, mid, R.z0 + 1.6, t, h, 3.2, CREAM_WALL), box(R.x0 + t / 2, mid, R.z1 - 1.4, t, h, 2.8, CREAM_WALL), box(R.x0 + t / 2, R.wallTop - 0.45, cz + 0.2, t, 0.9, d - 6, CREAM_WALL));
  // Light wooden ceiling inside, with beams
  parts.push(box(cx, R.wallTop - 0.04, cz, w - 0.1, 0.08, d - 0.1, 0xe4d8c4));
  for (const z of [R.z0 + 2, cz, R.z1 - 2]) parts.push(box(cx, R.wallTop - 0.16, z, w - 0.3, 0.18, 0.2, STYLE.wood));
  // Roof with overhang and snow, chimney
  parts.push(box(cx, R.wallTop + 0.2, cz, w + 1.2, 0.4, d + 1.2, STYLE.brick), box(cx, R.wallTop + 0.5, cz, w + 0.8, 0.22, d + 0.8, SNOW));
  parts.push(box(R.x1 - 1.6, R.wallTop + 1.3, R.z0 + 1.6, 0.8, 1.6, 0.8, STYLE.stone), box(R.x1 - 1.6, R.wallTop + 2.15, R.z0 + 1.6, 1.0, 0.14, 1.0, PLUM));
  // Counter at the back, tables with benches, a stove
  parts.push(box(3.4, R.floor + 0.55, R.z0 + 1.3, 3.4, 1.1, 0.9, STYLE.wood), box(3.4, R.floor + 1.14, R.z0 + 1.3, 3.6, 0.1, 1.05, CREAM_WALL));
  parts.push(box(3.4, R.floor + 1.9, R.z0 + 0.5, 3.2, 1.2, 0.3, DARK_WOOD));
  for (const [x, z] of [[8.4, -2.6], [8.4, 0.6], [10.8, -2.6], [10.8, 0.6], [5.6, 1.8]] as const) {
    parts.push(box(x, R.floor + 0.74, z, 1.5, 0.08, 0.9, STYLE.wood), box(x, R.floor + 0.36, z, 0.16, 0.72, 0.16, DARK_WOOD));
    for (const s of [-1, 1]) parts.push(box(x, R.floor + 0.45, z + s * 0.78, 1.5, 0.08, 0.36, 0xb07a4c), box(x, R.floor + 0.22, z + s * 0.78, 1.3, 0.44, 0.1, DARK_WOOD));
    parts.push(cyl(x, R.floor + 0.86, z, 0.07, 0.16, STYLE.brick));
  }
  parts.push(box(R.x1 - 1.6, R.floor + 0.9, R.z0 + 1.6, 1.0, 1.8, 1.0, STYLE.stone), box(R.x1 - 1.6, R.floor + 1.85, R.z0 + 1.6, 0.4, 0.3, 0.4, PLUM));
  // Sign over the door
  parts.push(box(R.doorX, R.wallTop + 0.05, R.z1 + 0.2, 4.2, 0.7, 0.12, STYLE.brick));
  return parts;
}

/** The restaurant above the hillside, on a stone terrace with a ramp from the valley and stairs from the station. */
function raisedRestaurantParts(r: SummitRestaurant): Part[] {
  const R = TRAM_RESTAURANT;
  const parts = tramRestaurantParts().map((p) => ({ ...p, y: p.y + r.rise }));
  const floor = r.floor - r.y;
  const bottom = r.bottom - r.y;
  const cx = (R.x0 + R.x1) / 2;
  const z0 = R.z0 - 0.3;
  const depth = RESTAURANT_LANDING - R.z1;
  // Foundation under the whole building and the front landing
  parts.push(box(cx, (bottom + floor - 0.24) / 2, (z0 + RESTAURANT_LANDING) / 2, R.x1 - R.x0 + 0.6, floor - 0.24 - bottom, RESTAURANT_LANDING - z0, STYLE.stone));
  parts.push(box(cx, floor - 0.12, R.z1 + depth / 2, R.x1 - R.x0 + 0.6, 0.24, depth, 0xb07a4c));
  // Low railings on the front landing, open at the ramp
  for (const [a, b] of [[R.x0, R.doorX - RESTAURANT_RAMP_HALF], [R.doorX + RESTAURANT_RAMP_HALF, R.x1]] as const) {
    parts.push(box((a + b) / 2, floor + 0.9, RESTAURANT_LANDING - 0.08, b - a, 0.1, 0.1, DARK_WOOD));
    for (const x of [a + 0.1, (a + b) / 2, b - 0.1]) parts.push(post(x, RESTAURANT_LANDING - 0.08, floor, floor + 0.95, 0.12, DARK_WOOD));
  }
  // Front ramp: sloping wooden deck with handrails
  const drop = r.floor - r.rampEnd;
  const slope = Math.atan2(drop, r.rampLength);
  const len = Math.hypot(drop, r.rampLength);
  const midZ = RESTAURANT_LANDING + r.rampLength / 2;
  const midY = floor - drop / 2;
  parts.push(box(R.doorX, midY - 0.1, midZ, RESTAURANT_RAMP_HALF * 2, 0.2, len, 0xb07a4c, { rx: slope }));
  for (const s of [-1, 1]) {
    parts.push(box(R.doorX + s * RESTAURANT_RAMP_HALF, midY + 0.9, midZ, 0.1, 0.1, len, DARK_WOOD, { rx: slope }));
  }
  const supports = Math.max(1, Math.ceil(r.rampLength / 4));
  for (let i = 0; i < supports; i++) {
    const t = i / supports;
    const y = floor - drop * t;
    const z = RESTAURANT_LANDING + r.rampLength * t;
    for (const s of [-1, 1]) {
      const x = R.doorX + s * RESTAURANT_RAMP_HALF;
      parts.push(post(x, z, Math.min(bottom, y - 0.2), y + 0.9, 0.14, DARK_WOOD));
    }
    if (y - bottom > 0.4) parts.push(box(R.doorX, (bottom + y - 0.18) / 2, z, 2.8, y - 0.18 - bottom, 0.3, STYLE.stone));
  }
  // Stairs on the station side
  const steps = Math.max(1, Math.ceil((r.floor - r.sideEnd) / 0.3));
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const y = floor + (r.sideEnd - r.floor) * t;
    const x = R.x0 - r.sideLength * t;
    if (y > bottom) parts.push(box(x, (bottom + y) / 2, -0.5, r.sideLength / steps + 0.02, y - bottom, 3.8, i % 2 ? STYLE.wood : 0xb07a4c));
  }
  return parts;
}

function tramTowerParts(height: number): Part[] {
  const parts: Part[] = [box(0, -1.2, 0, 3.2, 3.0, 3.2, STYLE.stone), cyl(0, height / 2, 0, 0.95, height, STYLE.cream, undefined, 0.62)];
  parts.push(box(0, height - 0.2, 0, TRAM_SIDE * 2 + 1.4, 0.5, 0.7, STYLE.brick), box(0, height + 0.12, 0, TRAM_SIDE * 2 + 1.0, 0.14, 0.8, SNOW));
  for (const side of [-1, 1]) {
    parts.push(box(side * TRAM_SIDE, height + 0.02, 0, 0.3, 0.3, 2.6, PLUM));
    for (let i = 0; i < 6; i += 1) parts.push(cyl(side * TRAM_SIDE, height - 0.2, (i - 2.5) * 0.44, 0.2, 0.2, ROPE, { rz: Math.PI / 2 }));
  }
  return parts;
}

/** Cabin floor of the tramway below the rope. */
export const TRAM_FLOOR_DROP = 5.0;

/** Big cabin for about 40 guests: hanger, carriage on the rope, box with window bands. White where it takes the paint. */
function tramCabinParts(): Part[] {
  const w = 4.2;
  const d = 6.4;
  const paint = 0xffffff;
  const parts: Part[] = [
    box(0, -0.1, 0, 0.7, 0.5, 3.2, PLUM),
    box(0, -0.9, 0, 0.26, 1.4, 0.26, STEEL), box(0, -1.7, 0, 0.3, 0.4, 2.2, STEEL),
    box(0, -2.0, 0, w * 0.9, 0.2, d * 0.92, paint), box(0, -2.16, 0, w, 0.16, d, STYLE.brick),
    box(0, -5.1, 0, w, 0.22, d, paint), box(0, -5.28, 0, w * 0.9, 0.16, d * 0.9, PLUM),
  ];
  // Window band all around, posts at the corners and between the windows
  for (const s of [-1, 1]) {
    parts.push(box(s * (w / 2 - 0.06), -4.55, 0, 0.12, 0.9, d, paint), box(s * (w / 2 - 0.06), -2.75, 0, 0.12, 0.9, d, paint));
    parts.push(box(0, -4.55, s * (d / 2 - 0.06), w, 0.9, 0.12, paint), box(0, -2.75, s * (d / 2 - 0.06), w, 0.9, 0.12, paint));
    parts.push(box(s * (w / 2 - 0.04), -3.65, 0, 0.05, 0.95, d - 0.3, STYLE.glass), box(s * (w / 2 - 0.04), -3.65, 0, 0.05, 0.95, d - 0.3, STYLE.glass));
    parts.push(box(0, -3.65, s * (d / 2 - 0.04), w - 0.3, 0.95, 0.05, STYLE.glass));
    for (const z of [-1, 1]) parts.push(box(s * (w / 2 - 0.08), -3.65, z * (d / 2 - 0.08), 0.16, 2.8, 0.16, paint));
    for (const z of [-1.1, 1.1]) parts.push(box(s * (w / 2 - 0.02), -3.65, z, 0.1, 1.0, 0.1, paint));
  }
  // Benches inside
  for (const s of [-1, 1]) parts.push(box(s * (w / 2 - 0.45), -4.75, 0, 0.6, 0.5, d - 0.8, STYLE.wood));
  return parts;
}
