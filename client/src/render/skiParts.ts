/** Everything built on the mountain (docs/STYLE.md): hut, rental shop, snow cannon and the four park features. Front is +z. */
import { box, signText, type Part } from "./models.ts";
import { ServiceKind } from "../../../shared/src/index.ts";
import { STYLE } from "./modelStyle.ts";
import { CANNON_TILT, KICKER } from "./skiShapes.ts";

const SNOW = 0xf4f8fc;
const SNOW_SHADE = 0xe2ebf4;
const WOOD = 0xa5683f;
const PLANK = 0x94593a;
const BEAM = 0x6d4128;
const WIN = 0x8ec8ea;
const { brick, tile, yellow, cream, white, plum, teal, leaf, stone, lamp } = STYLE;

type Turn = Partial<Pick<Part, "rx" | "ry" | "rz">>;
const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Turn, top = r): Part => ({ shape: "cyl", x, y, z, sx: top, sy: h, sz: r, color, ...rot });
const blob = (x: number, y: number, z: number, r: number, color: number, sy = r): Part => ({ shape: "blob", x, y, z, sx: r, sy, sz: r, color });
const cone = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Turn): Part => ({ shape: "cone", x, y, z, sx: r, sy: h, sz: r, color, ...rot });
const pane = (x: number, y: number, z: number, sx: number, sy: number, sz: number): Part => box(x, y, z, sx, sy, sz, WIN);

/** A pair of skis (or a board) standing upright. */
function skis(x: number, z: number, color: number, lean = 0.12, h = 1.7): Part[] {
  return [-0.09, 0.09].flatMap((dx) => [box(x + dx, h / 2 + 0.3, z, 0.13, h, 0.05, color, { rx: -lean }), box(x + dx, h + 0.32, z - h * lean * 0.5 + 0.05, 0.13, 0.2, 0.05, white, { rx: 0.5 })]);
}

function board(x: number, z: number, color: number, stripe: number, lean = 0.14): Part[] {
  return [box(x, 1.12, z, 0.34, 1.35, 0.06, color, { rx: -lean }), cyl(x, 1.79, z - 0.095, 0.17, 0.06, color, { rx: Math.PI / 2 - lean }), cyl(x, 0.45, z + 0.095, 0.17, 0.06, color, { rx: Math.PI / 2 - lean }), box(x, 1.12, z + 0.035, 0.12, 1.1, 0.02, stripe, { rx: -lean })];
}

/** Window with frame, shutters and a flower box, looking towards +z. */
function hutWindow(x: number, y: number, z: number, w = 1): Part[] {
  const out: Part[] = [box(x, y, z, w + 0.18, 1.18, 0.08, white), pane(x, y, z + 0.05, w, 1, 0.06)];
  for (const side of [-1, 1]) out.push(box(x + side * (w / 2 + 0.3), y, z + 0.02, 0.38, 1.14, 0.08, teal), box(x + side * (w / 2 + 0.3), y, z + 0.07, 0.2, 0.2, 0.03, cream));
  out.push(box(x, y - 0.72, z + 0.2, w + 0.3, 0.22, 0.3, BEAM));
  for (let i = 0; i < 4; i += 1) out.push(blob(x - w / 2 + 0.08 + (i * w) / 3.3, y - 0.54, z + 0.22, 0.16, i % 2 ? brick : yellow));
  return out;
}

/** Snowed-in roof with the gable towards +z: tiles show at the eaves, snow hangs over the edge. */
function gableRoof(y: number, z: number, half: number, deep: number, angle: number): Part[] {
  const cos = Math.cos(angle);
  const len = half / cos;
  const peak = y + Math.tan(angle) * half;
  const out: Part[] = [box(0, peak + 0.42, z, 0.62, 0.3, deep - 0.2, SNOW), box(0, peak + 0.12, z + deep / 2 + 0.03, 0.3, 0.36, 0.13, white), box(0, peak + 0.12, z - deep / 2 - 0.03, 0.3, 0.36, 0.13, white)];
  for (const side of [-1, 1]) {
    const at = (up: number, k = 0.5): [number, number] => [side * (half * k + Math.sin(angle) * up), y + Math.tan(angle) * half * (1 - k) + up * cos];
    const [tx, ty] = at(0.12);
    out.push(box(tx, ty, z, len + 0.18, 0.2, deep, tile, { rz: -side * angle }));
    const [sx, sy] = at(0.36, 0.46);
    out.push(box(sx, sy, z, len * 0.93, 0.3, deep - 0.26, SNOW, { rz: -side * angle }));
    // Barge boards along the gable
    for (const end of [-1, 1]) out.push(box(tx, ty - 0.08, z + end * (deep / 2 + 0.03), len + 0.2, 0.28, 0.09, white, { rz: -side * angle }));
    const [ex, ey] = at(0.02, 0.985);
    for (let i = 0; i < 8; i += 1) out.push(cone(ex, ey - 0.16 - (i % 3) * 0.05, z - deep / 2 + 0.5 + (i * (deep - 1)) / 7, 0.05, 0.34 + (i % 3) * 0.12, 0xd8ecf5, { rx: Math.PI }));
  }
  return out;
}

/** Mountain hut: plaster below, timber above, balcony, sun terrace with tables. */
export function skiLodgeParts(): Part[] {
  const parts: Part[] = [
    box(0, -0.5, 0, 9.2, 1.4, 9, stone), box(0, 0.24, 2.75, 9.2, 0.14, 3.5, WOOD),
    box(0, 1.35, -1.55, 7, 2.3, 5, cream), box(0, 0.42, -1.55, 7.14, 0.5, 5.14, stone),
    box(0, 3.35, -1.55, 7.2, 1.9, 5.2, WOOD), box(0, 2.46, -1.55, 7.4, 0.2, 5.4, BEAM),
    { shape: "gable", x: 0, y: 4.28, z: -1.55, sx: 5.16, sy: 2.05, sz: 7.16, color: WOOD, ry: Math.PI / 2 },
    ...gableRoof(4.12, -1.35, 4.35, 6.7, 0.52),
  ];
  for (let i = 0; i < 8; i += 1) parts.push(box(0, 0.33, 1.25 + i * 0.42, 9.1, 0.03, 0.36, i % 2 ? WOOD : 0xb4774c));
  for (let i = 0; i < 9; i += 1) parts.push(box(-3.4 + i * 0.85, 3.35, 1.07, 0.07, 1.85, 0.05, PLANK), box(-3.4 + i * 0.85, 3.35, -4.17, 0.07, 1.85, 0.05, PLANK));
  // Balcony with cut-out railing
  parts.push(box(0, 2.5, 1.62, 6.8, 0.14, 1.2, BEAM), box(0, 3.35, 2.16, 6.8, 0.12, 0.12, BEAM), box(0, 2.98, 2.16, 6.7, 0.5, 0.06, 0xb4774c));
  for (const x of [-3.3, 0, 3.3]) parts.push(box(x, 2.98, 2.16, 0.14, 0.9, 0.14, BEAM));
  for (let i = 0; i < 7; i += 1) parts.push(blob(-2.7 + i * 0.9, 3.48, 2.2, 0.2, i % 3 === 0 ? yellow : i % 3 === 1 ? brick : leaf));
  for (const x of [-3.3, 3.3]) parts.push(box(x, 1.4, 2.12, 0.18, 2.2, 0.18, BEAM));
  parts.push(...hutWindow(-2.1, 1.5, 0.98), ...hutWindow(2.1, 1.5, 0.98), ...hutWindow(-2.15, 3.62, 1.06, 0.8), ...hutWindow(2.15, 3.62, 1.06, 0.8));
  parts.push(box(0, 1.32, 0.98, 1.3, 2.1, 0.12, BEAM), box(0, 1.28, 1.05, 1.05, 1.9, 0.08, brick), box(0, 1.75, 1.1, 0.5, 0.5, 0.05, lamp), box(0, 3.5, 1.08, 1.1, 1.7, 0.08, BEAM), pane(0, 3.5, 1.13, 0.9, 1.5, 0.05));
  parts.push(box(0, 5.02, 1.2, 3.5, 0.86, 0.12, cream), ...signText("SKIBAR", 0, 5.27, 1.28, 0.088, brick));
  for (const side of [-1, 1]) for (const z of [-2.9, -0.7]) parts.push(box(side * 3.5, 1.5, z, 0.1, 1.18, 1.18, white), pane(side * 3.56, 1.5, z, 0.06, 1, 1), box(side * 3.6, 3.5, z, 0.1, 1.1, 1.1, white), pane(side * 3.66, 3.5, z, 0.06, 0.92, 0.92));
  for (const x of [-1.8, 1.8]) parts.push(box(x, 1.5, -4.06, 1.18, 1.18, 0.1, white), pane(x, 1.5, -4.12, 1, 1, 0.06));
  // Chimney, wood pile, terrace
  parts.push(box(2, 6, -3, 0.9, 2.2, 0.9, stone), box(2, 7.12, -3, 1.1, 0.16, 1.1, brick), box(2, 7.27, -3, 1, 0.16, 1, SNOW));
  for (let row = 0; row < 3; row += 1) for (let i = 0; i < 5 - row; i += 1) parts.push(cyl(-4.05, 0.5 + row * 0.27, -3.2 + i * 0.3 + row * 0.15, 0.14, 0.9, i % 2 ? WOOD : 0xc08a5a, { rz: Math.PI / 2 }));
  for (const [x, a, b] of [[-2.6, brick, white], [2.5, yellow, white]] as const) {
    parts.push(box(x, 0.98, 3.1, 1.7, 0.09, 0.8, 0xb4774c), box(x, 0.65, 3.1, 0.14, 0.62, 0.14, BEAM), box(x, 0.68, 3.85, 1.7, 0.08, 0.3, WOOD), box(x, 0.68, 2.35, 1.7, 0.08, 0.3, WOOD));
    parts.push(cyl(x, 1.7, 3.1, 0.05, 2.7, white), cone(x, 3, 3.1, 1.45, 0.6, a), cone(x, 3.17, 3.1, 0.8, 0.36, b), cyl(x - 0.4, 1.1, 3.05, 0.07, 0.16, yellow), cyl(x + 0.35, 1.1, 3.2, 0.07, 0.16, teal));
  }
  for (let i = 0; i < 6; i += 1) if (i < 2 || i > 3) parts.push(box(-4.4 + i * 1.76, 0.75, 4.42, 0.13, 0.95, 0.13, BEAM));
  for (const side of [-1, 1]) parts.push(box(side * 3.05, 1.18, 4.42, 2.8, 0.1, 0.12, WOOD), box(side * 3.05, 0.8, 4.42, 2.8, 0.08, 0.08, WOOD), box(side * 3.05, 1.28, 4.42, 2.6, 0.09, 0.2, SNOW));
  parts.push(box(-4.42, 0.95, 1.35, 0.1, 0.1, 2.1, BEAM), ...skis(-4.25, 0.75, brick), ...skis(-4.25, 1.4, teal), ...skis(-4.25, 2.05, yellow));
  parts.push(blob(4.1, 0.55, 1.1, 0.75, SNOW, 0.6), blob(-3.9, 0.35, -4, 0.8, SNOW, 0.5), blob(3.9, 0.4, -4, 0.9, SNOW, 0.6));
  return parts;
}

/** Ski and board rental with a big shop window, crossed skis on the roof and a test rack outside. */
export function skiRentalParts(): Part[] {
  const parts: Part[] = [
    box(0, -0.5, 0, 8.8, 1.4, 8.6, stone), box(0, 0.22, 2.9, 8.8, 0.06, 2.8, 0xe4d8c4),
    box(0, 1.75, -1.1, 7.4, 3.1, 5, brick), box(0, 0.42, -1.1, 7.54, 0.44, 5.14, stone), box(0, 3.34, -1.1, 7.7, 0.18, 5.3, white),
    // Roof slopes towards the back, sign wall in front
    box(0, 3.85, -1.25, 7.9, 0.24, 5.6, plum, { rx: -0.1 }), box(0, 4.12, -1.25, 7.6, 0.34, 5.3, SNOW, { rx: -0.1 }),
    box(0, 4.35, 1.6, 7.7, 1.5, 0.24, cream), box(0, 5.14, 1.6, 7.9, 0.14, 0.4, white), box(0, 5.26, 1.6, 7.7, 0.14, 0.36, SNOW),
    ...signText("SKI", 1.5, 4.86, 1.74, 0.17, brick),
    // Shop window and door
    box(-1.55, 1.7, 1.42, 3.6, 2.2, 0.1, white), pane(-1.55, 1.7, 1.49, 3.35, 1.95, 0.06),
    box(2.05, 1.5, 1.42, 1.5, 2.4, 0.1, white), box(2.05, 1.45, 1.48, 1.25, 2.15, 0.08, teal), pane(2.05, 1.8, 1.54, 0.85, 1.1, 0.04), box(2.5, 1.35, 1.58, 0.08, 0.4, 0.08, yellow),
  ];
  // Striped awning
  for (let i = 0; i < 9; i += 1) parts.push(box(-3.35 + i * 0.84, 3, 1.95, 0.84, 0.1, 1.2, i % 2 ? white : teal, { rx: 0.3 }), box(-3.35 + i * 0.84, 2.7, 2.52, 0.84, 0.26, 0.06, i % 2 ? white : teal));
  // Crossed skis as a landmark
  for (const side of [-1, 1]) parts.push(box(-2.3, 5.2, 1.88, 0.26, 3, 0.1, side < 0 ? yellow : teal, { rz: side * 0.6 }), box(-2.3 - side * 0.92, 6.55, 1.95, 0.26, 0.42, 0.1, side < 0 ? yellow : teal, { rz: side * 0.6, rx: 0.4 }));
  parts.push(cyl(-2.3, 5.2, 1.98, 0.2, 0.1, white, { rx: Math.PI / 2 }));
  for (const side of [-1, 1]) for (const z of [-2.4, 0]) parts.push(box(side * 3.72, 1.95, z, 0.1, 1.3, 1.5, white), pane(side * 3.78, 1.95, z, 0.06, 1.12, 1.32));
  for (const x of [-2.1, 2.1]) parts.push(box(x, 1.95, -3.62, 1.5, 1.3, 0.1, white), pane(x, 1.95, -3.68, 1.32, 1.12, 0.06));
  // Racks: boards left, skis right, waxing bench, test helmets
  parts.push(box(-2.5, 0.8, 3.45, 3, 0.1, 0.1, BEAM), box(-2.5, 0.42, 3.75, 3, 0.1, 0.1, BEAM));
  for (const x of [-4, -1]) parts.push(box(x, 0.65, 3.6, 0.12, 0.9, 0.5, BEAM));
  [[brick, cream], [yellow, brick], [teal, white], [cream, teal], [tile, white]].forEach(([a, b], i) => parts.push(...board(-3.65 + i * 0.58, 3.6, a!, b!)));
  parts.push(box(1.7, 1.15, 3.55, 2.4, 0.1, 0.1, BEAM));
  for (const x of [0.55, 2.85]) parts.push(box(x, 0.75, 3.55, 0.12, 1, 0.12, BEAM));
  [teal, brick, yellow, white].forEach((c, i) => parts.push(...skis(0.85 + i * 0.57, 3.72, c, 0.1, 1.8)));
  parts.push(box(3.75, 0.85, 2.6, 0.7, 0.1, 1.5, WOOD), box(3.75, 0.55, 2.05, 0.6, 0.6, 0.1, BEAM), box(3.75, 0.55, 3.15, 0.6, 0.6, 0.1, BEAM));
  [brick, yellow, teal].forEach((c, i) => parts.push({ shape: "sphere", x: 3.75, y: 1, z: 2.1 + i * 0.5, sx: 0.19, sy: 0.17, sz: 0.19, color: c }));
  parts.push(blob(-4, 0.35, 1.2, 0.6, SNOW, 0.5), blob(3.9, 0.4, -3.9, 0.9, SNOW, 0.6), blob(-3.8, 0.35, -4, 0.7, SNOW, 0.5));
  return parts;
}

/** Snow cannon: a fat fan drum on a fork, with nozzle ring, grille, control box, hydrant and hose. */
export function snowCannonParts(): Part[] {
  const s = Math.sin(CANNON_TILT);
  const c = Math.cos(CANNON_TILT);
  const lay = { rx: Math.PI / 2 - CANNON_TILT };
  const on = (d: number): [number, number, number] => [0, 2.3 + s * d, c * d];
  const ring = (d: number, r: number, h: number, color: number, top = r): Part => cyl(...on(d), r, h, color, lay, top);
  const parts: Part[] = [
    blob(0, 0, 0, 2.1, SNOW, 0.55), box(0, -0.7, 0, 3, 1.6, 3, SNOW),
    // Tripod with skids, turntable and fork
    box(0, 0.62, 0, 0.5, 0.5, 0.5, plum), cyl(0, 1, 0, 0.34, 0.4, plum), cyl(0, 1.2, 0, 0.62, 0.14, yellow),
    box(0, 1.34, 0, 2.1, 0.2, 0.42, plum), box(-1, 1.85, 0, 0.16, 1.1, 0.4, plum), box(1, 1.85, 0, 0.16, 1.1, 0.4, plum),
    cyl(-1.08, 2.3, 0, 0.2, 0.18, yellow, { rz: Math.PI / 2 }), cyl(1.08, 2.3, 0, 0.2, 0.18, yellow, { rz: Math.PI / 2 }),
    // Drum
    ring(-0.1, 0.82, 1.5, yellow, 0.9), ring(0.72, 0.98, 0.26, brick), ring(0.9, 0.9, 0.12, white, 0.94), ring(0.93, 0.78, 0.12, plum), ring(0.98, 0.24, 0.16, brick),
    ring(-0.95, 0.92, 0.22, plum, 0.84), ring(-1.07, 0.7, 0.06, STYLE.stone), ring(0.25, 0.88, 0.09, plum),
    // Control box with lamp, hydrant and hose
    box(1.45, 1, -0.35, 0.6, 1, 0.5, teal), box(1.45, 1.1, -0.08, 0.4, 0.46, 0.05, cream), box(1.45, 1.55, -0.35, 0.68, 0.1, 0.58, white), cyl(1.45, 1.72, -0.35, 0.1, 0.22, brick),
    cyl(-1.75, 0.62, -1.2, 0.2, 1, brick), { shape: "sphere", x: -1.75, y: 1.16, z: -1.2, sx: 0.22, sy: 0.18, sz: 0.22, color: brick }, cyl(-1.5, 0.75, -1.2, 0.1, 0.35, white, { rz: Math.PI / 2 }),
    cyl(-1.05, 0.62, -1.02, 0.08, 0.95, plum, { rz: Math.PI / 2, ry: -0.35 }), cyl(-0.55, 1.2, -0.75, 0.08, 1.35, plum, { rx: 0.35, rz: -0.25 }),
  ];
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    parts.push(box(Math.sin(a) * 0.75, 0.5, Math.cos(a) * 0.75, 0.18, 0.18, 1.7, plum, { ry: a, rx: 0 }), box(Math.sin(a) * 1.5, 0.32, Math.cos(a) * 1.5, 0.5, 0.12, 0.7, yellow, { ry: a }));
  }
  // Nozzles around the mouth, blades and grille
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const [, y, z] = on(0.9);
    parts.push(box(Math.cos(a) * 0.9, y + Math.sin(a) * 0.9 * c, z - Math.sin(a) * 0.9 * s, 0.1, 0.1, 0.14, teal, { rx: -CANNON_TILT }));
  }
  for (let i = 0; i < 3; i += 1) parts.push(box(...on(1), 1.45, 0.13, 0.03, STYLE.stone, { rx: -CANNON_TILT, rz: (i * Math.PI) / 3 }));
  return parts;
}

function snowStakes(x: number, z: number, y = 0): Part[] {
  return [cyl(x, y + 1, z, 0.06, 2.4, brick), box(x, y + 1.95, z + 0.34, 0.04, 0.42, 0.66, yellow)];
}

/** Stands for the main colour while a model is taken apart: these parts are painted by the player. */
const PAINT = 0x010203;

/** The same model twice: everything that keeps its colour, and the painted parts in white. */
export function splitPaint(make: (main?: number, second?: number) => Part[]): { bare: Part[]; paint: Part[] } {
  const parts = make(PAINT, cream);
  return { bare: parts.filter((p) => p.color !== PAINT), paint: parts.filter((p) => p.color === PAINT).map((p) => ({ ...p, color: 0xffffff })) };
}

export function fpKickerParts(main: number = teal, _second?: number): Part[] {
  const { length, width, height, lip } = KICKER;
  const parts: Part[] = [];
  const top = (u: number): number => height * Math.pow(Math.max(0, u), 1.55);
  const n = 8;
  for (let i = 0; i < n; i += 1) {
    const a = top(i / n);
    const b = top((i + 1) / n);
    const step = length / n;
    const z = lip - length + step * (i + 0.5);
    const mid = (a + b) / 2;
    parts.push(box(0, mid + 0.02, z, width - 0.5, 0.2, Math.hypot(step, b - a) + 0.05, i % 2 ? SNOW : 0xeaf1f8, { rx: -Math.atan2(b - a, step) }));
    if (mid > 0.12) parts.push(box(0, mid / 2 - 0.55, z, width, mid + 1.05, step + 0.01, SNOW_SHADE));
  }
  parts.push(box(0, height + 0.1, lip - 0.12, width - 0.5, 0.07, 0.36, main, { rx: -0.38 }));
  // Rough shovelled flanks, a shovel left in the snow
  for (const side of [-1, 1]) for (let i = 0; i < 4; i += 1) parts.push(blob(side * (width / 2 + 0.1), 0.1 + i * 0.22, lip - 0.5 - (3 - i) * 1.35, 0.75 + i * 0.12, SNOW, 0.45 + i * 0.28));
  parts.push(...snowStakes(-width / 2 - 0.5, lip), ...snowStakes(width / 2 + 0.5, lip), cyl(3.35, 0.95, -1.9, 0.04, 1.6, WOOD, { rz: 0.25 }), box(3.55, 0.25, -1.9, 0.42, 0.5, 0.06, brick, { rz: 0.25 }));
  return parts;
}

export function fpRailParts(main: number = brick, second: number = yellow): Part[] {
  const parts: Part[] = [box(0, -1.85, 0, 2.6, 3.9, 8.6, SNOW), box(0, 0.42, -4.05, 1.6, 0.3, 1.5, SNOW, { rx: -0.35 })];
  for (const z of [-3.2, -1.1, 1.1, 3.2]) parts.push(box(-0.3, 0.72, z, 0.1, 1.2, 0.12, plum, { rz: -0.35 }), box(0.3, 0.72, z, 0.1, 1.2, 0.12, plum, { rz: 0.35 }));
  // Fat round bar in striped paint, bent down at the end
  for (let i = 0; i < 8; i += 1) parts.push(cyl(0, 1.3, -3.5 + i, 0.15, 1.01, i % 2 ? second : main, { rx: Math.PI / 2 }));
  parts.push(cyl(0, 1.16, 4.2, 0.15, 0.75, main, { rx: Math.PI / 2 + 0.45 }), cyl(0, 1.16, -4.2, 0.15, 0.75, second, { rx: Math.PI / 2 - 0.45 }), ...snowStakes(-1.9, -3.9), ...snowStakes(1.9, -3.9));
  return parts;
}

export function fpBoxParts(main: number = teal, second: number = yellow): Part[] {
  const parts: Part[] = [box(0, -1.85, 0, 3.6, 3.9, 8.8, SNOW), box(0, 0.72, 0, 2, 1.1, 7.4, main), box(0, 1.3, 0, 2.2, 0.14, 7.7, white)];
  for (const side of [-1, 1]) {
    parts.push(cyl(side * 1.1, 1.34, 0, 0.07, 7.7, brick, { rx: Math.PI / 2 }));
    for (let i = 0; i < 7; i += 1) parts.push(box(side * 1.02, 0.74, -3 + i, 0.05, 0.55, 0.55, i % 2 ? second : cream, { rx: Math.PI / 4 }));
  }
  for (let i = 0; i < 5; i += 1) parts.push(box(0, 1.38, -2.8 + i * 1.4, 1.5, 0.02, 0.3, i % 2 ? brick : second, { ry: 0.5 }));
  for (const end of [-1, 1]) for (let i = 0; i < 3; i += 1) parts.push(box(0, 0.98 - i * 0.36, end * (4 + i * 0.32), 2.1, 0.24, 0.6, SNOW, { rx: end * 0.72 }));
  parts.push(...snowStakes(-2, -4), ...snowStakes(2, -4));
  return parts;
}

/** Halfpipe: two quarter circles of snow with decks, coping line and flags. */
export function fpPipeParts(main: number = teal, _second?: number): Part[] {
  const R = 2.5;
  const flat = 1.35;
  const parts: Part[] = [box(0, -0.35, 0, 9.2, 0.9, 9, SNOW_SHADE), box(0, 0.14, 0, flat * 2 + 0.3, 0.16, 9, SNOW)];
  const n = 6;
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i += 1) {
      const a = ((i + 0.5) / n) * 1.4;
      const x = flat + R * Math.sin(a);
      const y = 0.2 + R * (1 - Math.cos(a));
      parts.push(box(side * x, y, 0, (R * 1.4) / n + 0.1, 0.2, 9, i % 2 ? SNOW : 0xeaf1f8, { rz: side * a }));
      parts.push(box(side * (x + 0.12), y / 2 - 0.1, 0, (R * 1.4) / n, Math.max(0.1, y), 8.96, SNOW_SHADE));
    }
    const lip = 0.2 + R * (1 - Math.cos(1.4));
    parts.push(box(side * 4.25, lip / 2 - 0.05, 0, 0.8, lip + 0.1, 9, SNOW), box(side * 3.88, lip + 0.04, 0, 0.14, 0.1, 9, main));
    for (const z of [-4.2, 4.2]) parts.push(...snowStakes(side * 4.35, z, lip - 0.4));
  }
  return parts;
}

export const FUNPARK_PARTS: Record<number, (main?: number, second?: number) => Part[]> = {
  [ServiceKind.FunparkKicker]: fpKickerParts,
  [ServiceKind.FunparkRail]: fpRailParts,
  [ServiceKind.FunparkBox]: fpBoxParts,
  [ServiceKind.FunparkPipe]: fpPipeParts,
};
