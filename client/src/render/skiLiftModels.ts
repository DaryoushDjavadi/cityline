/**
 * The three chairlifts (shared LIFT_MODELS): stations, towers and rope merged into one mesh per lift,
 * chairs and riders as instances. Everything hangs on the same rope line, also the player's own chair.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CELL_SIZE, FUNPARK_COLORS, sampleLiveTerrainHeight, TERRAIN_WATER_LEVEL, type CityState, type SkiRunRoute } from "../../../shared/src/index.ts";
import { box, compose, type Part } from "./models.ts";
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

const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>, top = r): Part => ({
  shape: "cyl", x, y, z, sx: top, sy: h, sz: r, color, ...rot,
});
const gable = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number): Part => ({ shape: "gable", x, y, z, sx, sy, sz, color });
const post = (x: number, z: number, y0: number, y1: number, w: number, color: number): Part => box(x, (y0 + y1) / 2, z, w, y1 - y0, w, color);

/** Which colour of each model takes the paint of the player. */
const PAINTED: readonly (readonly number[])[] = [[STYLE.tile], [ORANGE], [STYLE.teal]];

/** Colour a player chose for a lift; null = the original one. */
export function liftPaint(city: CityState, cell: number): number | null {
  const color = city.progress?.skiLifts?.[cell]?.color ?? 0;
  return color > 0 ? FUNPARK_COLORS[color]?.hex ?? null : null;
}

function painted(parts: Part[], model: number, paint: number | null): Part[] {
  return paint === null ? parts : parts.map((part) => (PAINTED[model]!.includes(part.color) ? { ...part, color: paint } : part));
}

/** Open pass-through mid station (no return wheel blocking chairs): Modellbau timber/steel/glass shelter per lift model. */
export function midStationParts(model: number): Part[] {
  const parts: Part[] = [
    box(0, -1.4, 0, 7.2, 3.0, 6.4, STYLE.stone),
    box(0, 0.16, 0, 7.4, 0.18, 6.6, STYLE.wood),
    box(0, STATION_ROPE + 0.32, -1.6, ROPE_SIDE * 2 + 1.8, 0.24, 0.28, STEEL),
    box(0, STATION_ROPE + 0.32, 1.6, ROPE_SIDE * 2 + 1.8, 0.24, 0.28, STEEL),
  ];
  for (const side of [-1, 1]) {
    const sx = side * ROPE_SIDE;
    parts.push(
      box(sx, STATION_ROPE + 0.08, 0, 0.18, 0.22, 3.6, STEEL),
      cyl(sx, STATION_ROPE - 0.04, -1.2, 0.26, 0.12, PLUM),
      cyl(sx, STATION_ROPE - 0.04, 1.2, 0.26, 0.12, PLUM),
    );
  }
  if (model === 0) {
    const wood = STYLE.wood;
    const dark = 0x6d4128;
    for (const x of [-3.1, 3.1]) for (const z of [-2.4, 2.4]) parts.push(box(x, 2.0, z, 0.32, 4.0, 0.32, dark));
    parts.push(
      box(-1.8, 4.35, 0, 3.9, 0.18, 5.6, STYLE.brick, { rz: 0.22 }),
      box(1.8, 4.35, 0, 3.9, 0.18, 5.6, STYLE.brick, { rz: -0.22 }),
      box(-3.1, 1.0, 0, 0.18, 1.5, 4.6, wood),
    );
  } else if (model === 1) {
    for (const x of [-3.2, 3.2]) for (const z of [-2.3, 2.3]) parts.push(box(x, 2.1, z, 0.28, 4.2, 0.28, STEEL));
    parts.push(
      box(0, 4.35, 0, 7.6, 0.28, 5.6, PLUM),
      box(0, 4.52, 0, 7.8, 0.16, 5.8, ORANGE),
      box(-3.2, 1.1, 0, 0.18, 1.6, 4.4, STYLE.cream),
    );
  } else {
    for (const x of [-3.3, 3.3]) for (const z of [-2.5, 2.5]) parts.push(box(x, 2.2, z, 0.3, 4.4, 0.3, STEEL));
    parts.push(
      box(0, 4.55, 0, 7.8, 0.32, 6.0, STYLE.cream),
      box(0, 4.74, 0, 8.0, 0.18, 6.2, STYLE.brick),
      box(-3.3, 1.2, 0, 0.2, 1.8, 4.8, STYLE.glass),
    );
  }
  return parts;
}

/** Station seen from its own spot: +z looks along the rope to the other station, the wheel turns around z = 0. */
export function stationParts(model: number, summit: boolean): Part[] {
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
    parts.push(gable(0, 5.45, -0.25, 6.4, 1.9, 5.6, STYLE.tile), gable(0, 5.6, -0.25, 5.6, 1.86, 4.7, SNOW));
    parts.push(box(0, 1.6, -2.3, 4.6, 2.5, 0.2, wood));
    for (let i = 0; i < 5; i += 1) parts.push(box(-1.9 + i * 0.95, 1.6, -2.18, 0.08, 2.4, 0.06, dark));
    if (!summit) parts.push(...ticketHut(wood, STYLE.tile));
    parts.push(box(0, 4.95, 1.92, 3.4, 0.62, 0.12, STYLE.cream), box(0, 4.95, 1.99, summit ? 1.3 : 2.4, 0.2, 0.05, STYLE.brick));
  } else if (model === 1) {
    parts.push(box(0, 0.24, -0.2, 7.2, 0.2, 7.2, 0xdccfbe));
    for (const z of [-1.7, 1.5]) parts.push(post(0, z, 0.2, 5, 0.62, PLUM));
    parts.push(
      box(0, 5.25, -0.1, 4.6, 0.5, 6.2, STYLE.cream), box(0, 5.62, -0.1, 4.1, 0.34, 5.7, STYLE.cream), box(0, 5.86, -0.1, 3.4, 0.2, 5, SNOW),
      box(-2.33, 5.22, -0.1, 0.06, 0.2, 5.9, STYLE.teal), box(2.33, 5.22, -0.1, 0.06, 0.2, 5.9, STYLE.teal),
      box(0, 5.25, 3.02, 4.2, 0.24, 0.06, ORANGE), box(0, 5.25, -3.22, 4.2, 0.24, 0.06, ORANGE),
    );
    parts.push(box(2.75, 1.45, -2.1, 1.7, 2.3, 2, STYLE.cream), box(2.75, 1.75, -1.07, 1.35, 1.1, 0.06, STYLE.glass), box(1.88, 1.75, -2.1, 0.06, 1.1, 1.5, STYLE.glass), box(2.75, 2.68, -2.1, 2, 0.2, 2.3, PLUM));
    if (!summit) parts.push(...gates());
  } else {
    parts.push(box(0, 0.24, -0.2, 7.4, 0.2, 7.4, 0xdccfbe));
    // Hall: open to the line, glass at the back
    parts.push(
      box(0, 3.1, -3.4, 7, 5.6, 0.3, STYLE.cream), box(-3.4, 3.1, -1.6, 0.3, 5.6, 3.6, STYLE.cream), box(3.4, 3.1, -1.6, 0.3, 5.6, 3.6, STYLE.cream),
      post(-3.35, 2.6, 0.3, 5.9, 0.4, PLUM), post(3.35, 2.6, 0.3, 5.9, 0.4, PLUM),
      box(0, 6.05, -0.3, 8, 0.4, 7.4, STYLE.teal), box(0, 6.35, -0.3, 7.5, 0.26, 6.9, SNOW), box(0, 5.55, 3.3, 7.6, 0.7, 0.2, STYLE.cream), box(0, 5.55, 3.42, 3.6, 0.3, 0.05, STYLE.brick),
    );
    for (const x of [-2.1, 0, 2.1]) parts.push(box(x, 3.3, -3.58, 1.5, 2.6, 0.08, STYLE.glass), box(x, 3.3, -3.64, 0.08, 2.6, 0.04, STYLE.white));
    for (const side of [-1, 1]) parts.push(box(side * 3.57, 3.3, -1.6, 0.08, 2.6, 2.4, STYLE.glass), box(side * 3.63, 3.3, -1.6, 0.04, 2.6, 0.08, STYLE.white));
    parts.push(box(0, STATION_ROPE + 0.7, 0.2, 0.7, 0.7, 6, PLUM));
  }
  if (summit) parts.push(post(-3.1, 2.9, 0.2, 7.6, 0.14, STYLE.white), box(-2.35, 7.1, 2.9, 1.4, 0.85, 0.06, STYLE.brick), box(-2.35, 6.8, 2.9, 1.4, 0.26, 0.08, STYLE.yellow));
  return parts;
}

function ticketHut(wall: number, roof: number): Part[] {
  return [
    box(-3.1, 1.45, 2.1, 1.7, 2.3, 1.8, wall), box(-3.1, 1.75, 3.03, 1.1, 0.9, 0.06, STYLE.glass), box(-3.1, 1.22, 3.12, 1.4, 0.1, 0.3, STYLE.cream),
    gable(-3.1, 2.6, 2.1, 2.1, 0.8, 2.3, roof),
  ];
}

function gates(): Part[] {
  const parts: Part[] = [];
  for (const x of [-2.9, -2.1, -1.3]) parts.push(box(x, 0.85, 2.7, 0.22, 1.1, 0.7, PLUM), box(x + 0.34, 0.95, 2.7, 0.5, 0.08, 0.08, STYLE.yellow));
  return parts;
}

/** Tower with the rope `height` above its foot. */
function towerParts(model: number, height: number): Part[] {
  const parts: Part[] = [box(0, -0.7, 0, 1.5, 2, 1.5, STYLE.stone)];
  if (model === 0) {
    const lean = Math.atan2(1, height);
    for (const side of [-1, 1]) parts.push(box(side * 0.55, height / 2, 0, 0.34, height, 0.36, STYLE.wood, { rz: side * lean }));
    parts.push(box(0, height * 0.45, 0, 1.25, 0.2, 0.24, 0x6d4128));
  } else if (model === 1) parts.push(cyl(0, height / 2, 0, 0.36, height, PLUM, undefined, 0.26));
  else parts.push(cyl(0, height / 2, 0, 0.55, height, STYLE.cream, undefined, 0.36), cyl(0, height - 0.5, 0, 0.4, 0.5, STYLE.brick));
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
  return chairParts(model, paint);
}

/** The part of a chair that takes paint, in white, to be tinted for each lift: back of the bench or hood. Cabins are tinted as a whole. */
export function chairPaintParts(model: number): Part[] {
  return chairParts(model, 0xffffff, "paint");
}

export function chairFrameParts(model: number): Part[] {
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
const NAME_BOARD: readonly (readonly [number, number, number])[] = [[4.98, -3.3, 2.75], [5.25, -3.36, 3.16], [5.5, -3.72, 3.52]];

/** Painted board with the name of the lift, on both sides of a station. */
export function nameBoards(name: string, model: number, paint: number | null, spots: readonly { x: number; y: number; z: number; yaw: number }[]): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = `#${new THREE.Color(paint ?? [STYLE.brick, STYLE.plum, STYLE.brick][model]!).getHexString()}`;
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
  const chair = new THREE.Mesh(compose(carrierParts(model, paint)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, color: model === 2 ? paint ?? CABIN_PAINTS[0] : 0xffffff }));
  chair.scale.setScalar(PLAYER_CHAIR_SCALE);
  chair.position.set(0, LIFT_ROPE_ABOVE, model === 2 ? 0.62 : 0.1);
  return chair;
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
  readonly stops: RopeStop[] = [];
  readonly length: number;
  readonly valleyYaw: number;
  readonly summitYaw: number;
  private readonly marks: number[] = [0];
  private readonly segs: SegDir[] = [];

  constructor(city: CityState, readonly route: SkiRunRoute) {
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
        const ropeOffset = r.kind === 0 ? TOWER_ROPE : STATION_ROPE;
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
      this.stops.push({ x: valley.x, z: valley.z, ground: valley.y, y: valley.y + STATION_ROPE, kind: 2, yaw: route.upYaw, perpX, perpZ });
      for (let i = 1; i < spans; i += 1) {
        const along = this.towerSpot(city, gap * i, gap * 0.42, spot);
        if (along === null) continue;
        const [x, z] = spot(along);
        const foot = ground(along);
        this.marks.push(along);
        this.stops.push({ x, z, ground: foot, y: foot + TOWER_ROPE, kind: 0, yaw: route.upYaw, perpX, perpZ });
      }
      this.marks.push(this.length);
      this.stops.push({ x: summit.x, z: summit.z, ground: summit.y, y: summit.y + STATION_ROPE, kind: 2, yaw: route.upYaw, perpX, perpZ });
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
        const minClear = wCell >= 0 && city.terrain[wCell] === 1 ? TERRAIN_WATER_LEVEL + 14.0 : sampleLiveTerrainHeight(city, cx, cz) + CLEARANCE + house;
        need.push({ i, t, y: Math.max(sampleLiveTerrainHeight(city, cx, cz) + CLEARANCE + house, minClear) });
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

  private on(along: number, side: number, out: { x: number; y: number; z: number }): number {
    const { i, t } = this.segIndex(along);
    const a = this.stops[i]!;
    const b = this.stops[i + 1]!;
    const ax = a.x + a.perpX * ROPE_SIDE * side;
    const az = a.z + a.perpZ * ROPE_SIDE * side;
    const bx = b.x + b.perpX * ROPE_SIDE * side;
    const bz = b.z + b.perpZ * ROPE_SIDE * side;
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
    add(painted(stationParts(model, true), model, paint), summit.x, summit.y, summit.z, this.summitYaw + Math.PI);
    for (const stop of this.stops.slice(1, -1)) {
      if (stop.kind === 1) add(painted(midStationParts(model), model, paint), stop.x, stop.ground, stop.z, stop.yaw);
      else add(towerParts(model, stop.y - stop.ground), stop.x, stop.ground, stop.z, stop.yaw);
    }
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const spot = { x: 0, y: 0, z: 0 };
    for (const side of [-1, 1]) {
      for (let i = 0; i < (this.stops.length - 1) * 4; i += 1) {
        const from0 = this.marks[i >> 2]!;
        const step = (this.marks[(i >> 2) + 1]! - from0) / 4;
        this.on(from0 + (i % 4) * step, side, spot);
        from.set(spot.x, spot.y + 0.06, spot.z);
        this.on(from0 + ((i % 4) + 1) * step, side, spot);
        to.set(spot.x, spot.y + 0.06, spot.z);
        dir.copy(to).sub(from);
        if (dir.lengthSq() < 1e-6) continue;
        const rope = compose([{ shape: "cyl", x: 0, y: 0, z: 0, sx: 0.06, sy: dir.length(), sz: 0.06, color: ROPE }]);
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
