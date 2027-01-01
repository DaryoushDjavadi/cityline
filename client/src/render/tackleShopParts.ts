/**
 * Angelladen (Tackle Shop) 3D model in the "Modellbau" style (docs/STYLE.md).
 * Warm coastal timber & cream facade, petrol shutters, overhanging brick-orange tiled roof,
 * big "ANGELLADEN" sign + golden-teal fish trophy landmark, striped awning, rod rack, bait barrel & life ring.
 * Front is +z; back wall has matching windows & details.
 */
import { box, signText, type Part } from "./models.ts";
import { ball, shingleRoof } from "./houseBits.ts";
import { STYLE } from "./modelStyle.ts";

const WOOD = 0xa96f43;
const PLANK = 0x915b35;
const BEAM = 0x673e24;
const WIN = 0x8ec8ea;
const { brick, tile, yellow, cream, white, plum, teal, leaf, stone, lamp } = STYLE;

type Turn = Partial<Pick<Part, "rx" | "ry" | "rz">>;
const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Turn, top = r): Part => ({
  shape: "cyl",
  x,
  y,
  z,
  sx: top,
  sy: h,
  sz: r,
  color,
  ...rot,
});
const cone = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Turn): Part => ({
  shape: "cone",
  x,
  y,
  z,
  sx: r,
  sy: h,
  sz: r,
  color,
  ...rot,
});
const pane = (x: number, y: number, z: number, sx: number, sy: number, sz: number): Part => box(x, y, z, sx, sy, sz, WIN);

/** Window with white frame, muntins, petrol shutters and a flower box (facing +z or -z). */
function coastalWindow(x: number, y: number, z: number, dir: 1 | -1): Part[] {
  return [
    box(x, y, z, 1.32, 1.24, 0.1, white),
    pane(x, y, z + dir * 0.04, 1.1, 1.02, 0.06),
    box(x, y, z + dir * 0.08, 0.06, 1.04, 0.04, white),
    box(x, y, z + dir * 0.08, 1.12, 0.06, 0.04, white),
    // Petrol shutters
    box(x - 0.84, y, z + dir * 0.03, 0.34, 1.22, 0.08, teal),
    box(x + 0.84, y, z + dir * 0.03, 0.34, 1.22, 0.08, teal),
    // Sill + flower box
    box(x, y - 0.68, z + dir * 0.14, 1.44, 0.12, 0.28, white),
    box(x, y - 0.78, z + dir * 0.22, 1.22, 0.22, 0.24, PLANK),
    box(x - 0.3, y - 0.62, z + dir * 0.22, 0.28, 0.22, 0.2, leaf),
    box(x, y - 0.6, z + dir * 0.22, 0.3, 0.26, 0.22, yellow),
    box(x + 0.3, y - 0.62, z + dir * 0.22, 0.28, 0.22, 0.2, brick),
  ];
}

/** Angled fishing rod resting on the porch rack. */
function porchRod(x: number, z: number, bobberColor: number, lean: number): Part[] {
  return [
    cyl(x, 1.65, z, 0.032, 2.7, BEAM, { rx: -lean, rz: 0.06 }, 0.015),
    cyl(x, 0.55, z + 0.16, 0.06, 0.5, WOOD, { rx: -lean, rz: 0.06 }),
    // Colorful bobber hanging near tip
    { shape: "sphere", x: x + 0.08, y: 2.35, z: z - 0.22, sx: 0.11, sy: 0.14, sz: 0.11, color: bobberColor },
    { shape: "sphere", x: x + 0.08, y: 2.25, z: z - 0.22, sx: 0.1, sy: 0.1, sz: 0.1, color: white },
  ];
}

/** Oversized trout jumping above the shop sign: the landmark seen from far away. */
function roofFishSign(y: number, z: number): Part[] {
  const parts: Part[] = [
    box(-0.8, y - 0.62, z, 0.12, 0.7, 0.12, BEAM), box(0.8, y - 0.62, z, 0.12, 0.7, 0.12, BEAM),
    ball(0.15, y, z, 1.42, 0.56, 0.34, teal), ball(0.2, y - 0.16, z, 1.26, 0.42, 0.36, yellow), ball(1.12, y + 0.04, z, 0.56, 0.42, 0.32, teal),
    cyl(-1.3, y + 0.03, z, 0.34, 0.6, teal, { rz: Math.PI / 2 }, 0.14),
    box(-1.82, y + 0.32, z, 0.86, 0.34, 0.12, brick, { rz: -0.75 }), box(-1.82, y - 0.26, z, 0.86, 0.34, 0.12, brick, { rz: 0.75 }),
    box(0.1, y + 0.62, z, 0.9, 0.34, 0.1, brick, { rz: -0.18 }), box(-0.5, y + 0.5, z, 0.5, 0.24, 0.1, brick, { rz: -0.5 }),
    box(1.62, y - 0.1, z, 0.16, 0.08, 0.3, plum),
  ];
  for (const s of [-1, 1]) {
    parts.push(ball(1.18, y + 0.16, z + s * 0.27, 0.13, 0.13, 0.08, white), ball(1.21, y + 0.16, z + s * 0.33, 0.07, 0.07, 0.05, plum), box(0.5, y - 0.12, z + s * 0.38, 0.46, 0.2, 0.06, brick, { rz: 0.5 }));
    for (const [x, up] of [[0.6, 0.24], [0.2, 0.32], [-0.2, 0.26], [-0.6, 0.18]] as const) parts.push(ball(x, y + up, z + s * 0.26, 0.07, 0.07, 0.05, brick));
  }
  return parts;
}

/** Beside the shop: little boat on trestles, drying net with floats, lobster pots. */
function yard(): Part[] {
  const parts: Part[] = [];
  // Net between two poles along the left wall
  for (const z of [-3.4, 0.6]) parts.push(cyl(-4.45, 1.3, z, 0.07, 2.4, BEAM));
  for (let i = 0; i < 5; i += 1) parts.push(box(-4.45, 2.3 - i * 0.36 - 0.1, -1.4, 0.04, 0.04, 4.0, 0xd8c7a0));
  for (let i = 0; i < 9; i += 1) parts.push(box(-4.45, 1.5, -3.2 + i * 0.45, 0.04, 1.6, 0.04, 0xd8c7a0));
  for (let i = 0; i < 6; i += 1) parts.push(ball(-4.45, 2.34, -3.1 + i * 0.68, 0.11, 0.11, 0.11, i % 2 ? white : brick));
  // Upturned dinghy along the right wall
  parts.push(box(4.34, 0.42, -2.2, 0.5, 0.36, 0.16, BEAM), box(4.34, 0.42, -0.2, 0.5, 0.36, 0.16, BEAM), box(4.34, 0.72, -1.2, 0.5, 0.24, 2.9, teal), box(4.34, 0.9, -1.2, 0.3, 0.16, 2.7, white), box(4.34, 1.02, -1.2, 0.08, 0.14, 2.9, brick));
  // Lobster pots behind the house
  for (const [x, y] of [[-3.1, 0.56], [-3.1, 1.08], [3.0, 0.56]] as const) {
    parts.push(box(x, y, -4.0, 0.9, 0.46, 0.56, 0xd8c7a0));
    for (const dx of [-0.42, 0, 0.42]) parts.push(box(x + dx, y, -4.0, 0.09, 0.52, 0.64, BEAM));
  }
  return parts;
}

export function tackleShopParts(): Part[] {
  const parts: Part[] = [
    ...yard(),
    // Stone foundation + warm wooden front porch deck
    box(0, -0.48, 0, 9.2, 1.36, 8.8, stone),
    box(0, 0.24, 2.65, 9.0, 0.14, 3.3, WOOD),
    // Plank stripes on porch
    box(0, 0.32, 1.7, 8.8, 0.03, 0.12, PLANK),
    box(0, 0.32, 2.5, 8.8, 0.03, 0.12, PLANK),
    box(0, 0.32, 3.3, 8.8, 0.03, 0.12, PLANK),
    // Front steps
    box(1.6, 0.12, 4.45, 2.2, 0.16, 0.48, PLANK),

    // Main shop body: cream upper walls + warm timber wainscot
    box(0, 1.85, -1.0, 7.6, 3.2, 5.2, cream),
    box(0, 0.72, -1.0, 7.72, 0.94, 5.32, WOOD),
    box(0, 1.24, -1.0, 7.82, 0.12, 5.42, white),
    // Corner timber trims
    box(-3.82, 1.85, 1.62, 0.2, 3.25, 0.2, white),
    box(3.82, 1.85, 1.62, 0.2, 3.25, 0.2, white),
    box(-3.82, 1.85, -3.62, 0.2, 3.25, 0.2, white),
    box(3.82, 1.85, -3.62, 0.2, 3.25, 0.2, white),

    ...shingleRoof({ z: -1.0, width: 8.5, half: 2.6, top: 3.46, angle: 0.62, rows: 5, colors: [tile, 0xd9572a, 0xee7a3c], eave: 0.55, fill: cream, fillWidth: 7.4, ridge: brick }),
    // Chimney
    box(-2.4, 5.35, -2.5, 0.84, 1.85, 0.84, stone),
    box(-2.4, 6.32, -2.5, 1.0, 0.16, 1.0, brick),

    // Front signboard wall + "ANGELLADEN" text + fish trophy landmark
    box(0, 3.92, 1.95, 7.6, 0.96, 0.22, cream),
    box(0, 4.44, 1.95, 7.82, 0.14, 0.34, teal),
    box(0, 3.42, 1.95, 7.82, 0.12, 0.32, white),
    ...signText("ANGELLADEN", 0, 4.2, 2.0, 0.112, brick),
    ...roofFishSign(5.5, 1.9),

    // Large shopfront window (left) with colorful lures displayed inside
    box(-1.55, 1.85, 1.63, 3.3, 1.95, 0.12, white),
    pane(-1.55, 1.85, 1.69, 3.02, 1.68, 0.06),
    box(-1.55, 1.85, 1.73, 0.07, 1.7, 0.04, white),
    box(-1.55, 1.85, 1.73, 3.04, 0.07, 0.04, white),
    // Displayed lures / bobbers behind glass
    box(-2.4, 1.38, 1.66, 0.22, 0.26, 0.06, brick),
    box(-1.9, 1.42, 1.66, 0.2, 0.24, 0.06, yellow),
    box(-1.1, 1.4, 1.66, 0.24, 0.22, 0.06, teal),
    box(-0.6, 1.36, 1.66, 0.2, 0.28, 0.06, tile),

    // Front petrol door (right) with glass pane, brass handle & warm lantern
    box(1.65, 1.52, 1.63, 1.48, 2.38, 0.12, white),
    box(1.65, 1.48, 1.69, 1.24, 2.18, 0.08, teal),
    pane(1.65, 1.88, 1.75, 0.84, 0.98, 0.04),
    box(2.08, 1.38, 1.78, 0.08, 0.34, 0.08, yellow),
    // Warm porch lantern beside door
    box(2.68, 2.48, 1.76, 0.12, 0.12, 0.28, plum),
    box(2.68, 2.26, 1.88, 0.26, 0.34, 0.26, lamp),
    cone(2.68, 2.5, 1.88, 0.22, 0.18, plum),

    // Life preserver ring on front right wall
    cyl(3.12, 1.68, 1.69, 0.44, 0.14, brick, { rx: Math.PI / 2 }),
    cyl(3.12, 1.68, 1.72, 0.24, 0.16, cream, { rx: Math.PI / 2 }),
    box(3.12, 2.04, 1.73, 0.14, 0.18, 0.16, white),
    box(3.12, 1.32, 1.73, 0.14, 0.18, 0.16, white),
    box(3.48, 1.68, 1.73, 0.18, 0.14, 0.16, white),
    box(2.76, 1.68, 1.73, 0.18, 0.14, 0.16, white),
  ];

  // Striped brick-red & white awning over the front
  for (let i = 0; i < 9; i += 1) {
    const ax = -3.36 + i * 0.84;
    const col = i % 2 === 0 ? brick : white;
    parts.push(
      box(ax, 3.04, 2.22, 0.84, 0.1, 1.32, col, { rx: 0.28 }),
      box(ax, 2.72, 2.86, 0.84, 0.24, 0.06, col),
    );
  }

  // Porch posts & wooden railing (leaving opening for steps at x=1.6)
  for (const px of [-4.25, -1.65, 0.35, 2.85, 4.25]) {
    parts.push(box(px, 0.86, 4.18, 0.16, 1.1, 0.16, BEAM));
  }
  parts.push(
    box(-1.95, 1.34, 4.18, 4.7, 0.12, 0.14, WOOD),
    box(-1.95, 0.88, 4.18, 4.7, 0.08, 0.1, WOOD),
    box(3.55, 1.34, 4.18, 1.5, 0.12, 0.14, WOOD),
    box(3.55, 0.88, 4.18, 1.5, 0.08, 0.1, WOOD),
  );

  // Fishing rod rack on left side of porch with 3 angled rods
  parts.push(
    box(-3.2, 0.72, 3.35, 1.9, 0.1, 0.1, BEAM),
    box(-3.2, 1.35, 3.25, 1.9, 0.1, 0.1, BEAM),
    box(-4.05, 0.86, 3.3, 0.12, 1.15, 0.12, BEAM),
    box(-2.35, 0.86, 3.3, 0.12, 1.15, 0.12, BEAM),
    ...porchRod(-3.75, 3.3, brick, 0.14),
    ...porchRod(-3.2, 3.3, yellow, 0.11),
    ...porchRod(-2.65, 3.3, teal, 0.15),
  );

  // Bait barrel & colorful buckets on right side of porch
  parts.push(
    cyl(3.55, 0.78, 3.15, 0.44, 0.96, PLANK),
    cyl(3.55, 1.08, 3.15, 0.46, 0.08, plum),
    cyl(3.55, 0.52, 3.15, 0.46, 0.08, plum),
    cyl(3.55, 1.28, 3.15, 0.36, 0.05, teal),
    // Buckets
    cyl(-1.0, 0.56, 3.55, 0.24, 0.5, yellow, undefined, 0.28),
    cyl(-0.35, 0.52, 3.65, 0.22, 0.44, teal, undefined, 0.26),
    // Wooden crate
    box(3.55, 0.64, 2.25, 0.78, 0.66, 0.68, WOOD),
  );

  // Side walls: windows with petrol shutters on both sides
  for (const side of [-1, 1] as const) {
    for (const z of [-2.35, 0.15]) {
      parts.push(
        box(side * 3.82, 1.98, z, 0.12, 1.22, 1.26, white),
        pane(side * 3.88, 1.98, z, 0.06, 1.02, 1.06),
        box(side * 3.85, 1.98, z - 0.8, 0.08, 1.2, 0.3, teal),
        box(side * 3.85, 1.98, z + 0.8, 0.08, 1.2, 0.3, teal),
        box(side * 3.92, 1.32, z, 0.22, 0.12, 1.36, white),
      );
    }
  }

  // Back wall (-z): two full coastal windows with shutters & flower boxes + wooden crate (STYLE.md)
  parts.push(
    ...coastalWindow(-1.85, 1.98, -3.62, -1),
    ...coastalWindow(1.85, 1.98, -3.62, -1),
    box(0, 0.72, -3.95, 1.1, 0.76, 0.62, PLANK),
  );

  return parts;
}
