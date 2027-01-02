/** What stands in the garden comes from the player (gardenLayer.ts). The houses the players build for themselves, in the order of HOME_KINDS. Front is +z, everything stays on one cell. */
import type { BuildingDef, BuildingKit } from "./buildingVariants.ts";
import type { Part } from "./models.ts";

const CREAM = 0xf6ebd9, WHITE = 0xfbf5ea, BRICK = 0xd9482c, ORANGE = 0xe8652d, YELLOW = 0xf5b83a, TEAL = 0x2f9c9c, PLUM = 0x5b4c58, OAK = 0xc08a54, DARK = 0x6a4532, STONE = 0x9b9082, LEAF = 0x5c9a42, WATER = 0x46bcc6;

export const OWN_HOME_KEYS = ["ownBungalow", "ownBeach", "ownChalet", "ownTown", "ownVilla"] as const;

export function ownHomeModels(kit: BuildingKit): Record<string, BuildingDef> {
  const { box, pitch, win } = kit;
  const cyl = (x: number, y: number, z: number, r: number, h: number, color: number): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color });
  const ball = (x: number, y: number, z: number, r: number, color: number, flat = 0.85): Part => ({ shape: "sphere", x, y, z, sx: r, sy: r * flat, sz: r, color });
  /** A pane with its frame, on the front (+z) or back wall, or turned to the side. */
  const pane = (x: number, y: number, z: number, w: number, h: number, frame = WHITE, side = false): Part[] => (side
    ? [box(x, y, z, 0.1, h + 0.24, w + 0.24, frame), box(x + Math.sign(x) * 0.05, y, z, 0.08, h, w, win)]
    : [box(x, y, z, w + 0.24, h + 0.24, 0.1, frame), box(x, y, z + (z < 0 ? -0.05 : 0.05), w, h, 0.08, win)]);
  const pool = (x: number, z: number, w: number, d: number, y = 0.12): Part[] => [box(x, y, z, w + 0.5, 0.16, d + 0.5, WHITE), box(x, y + 0.06, z, w, 0.1, d, WATER), box(x + w / 2 - 0.3, y + 0.35, z - d / 2 - 0.1, 0.06, 0.6, 0.06, 0xd9dde0), box(x + w / 2 - 0.75, y + 0.35, z - d / 2 - 0.1, 0.06, 0.6, 0.06, 0xd9dde0)];
  const shade = (x: number, z: number, color: number, y = 0): Part[] => [cyl(x, y + 0.85, z, 0.05, 1.7, OAK), { shape: "cone", x, y: y + 1.8, z, sx: 0.95, sy: 0.5, sz: 0.95, color }];
  const lounger = (x: number, z: number, color: number, y = 0): Part[] => [box(x, y + 0.3, z, 0.55, 0.12, 1.3, color), box(x, y + 0.5, z - 0.62, 0.55, 0.12, 0.6, color, { rx: 0.8 })];
  const bushes = (list: readonly (readonly [number, number, number])[]): Part[] => list.map(([x, z, r], i) => ball(x, r * 0.7, z, r, i % 3 === 1 ? 0x6fae4c : LEAF));
  const board = (x: number, y: number, z: number, color: number): Part[] => [box(x, y, z, 0.42, 1.9, 0.08, color, { rx: -0.2 }), box(x, y, z + 0.05, 0.1, 1.86, 0.06, CREAM, { rx: -0.2 })];

  const bungalow: Part[] = [
    box(-1.4, 0.16, 1.2, 5.5, 0.32, 5.1, STONE),
    box(-1.4, 1.5, 1.2, 5.1, 2.5, 4.7, CREAM),
    ...pitch(BRICK, { width: 5.6, half: 2.35, wallTop: 2.75, eave: 0.4, angle: 0.44, x: -1.4, z: 1.2, ridgeColor: 0xb23822, gableColor: CREAM, gableWidth: 5.05 }),
    box(-2.6, 4.1, 0.2, 0.6, 1.4, 0.6, 0xb98a6a), box(-2.6, 4.85, 0.2, 0.78, 0.16, 0.78, PLUM),
    // Garage with its light door and the drive
    box(2.75, 1.25, 1.6, 3.3, 2.2, 3.9, 0xf0c98e),
    ...pitch(ORANGE, { width: 3.7, half: 1.95, wallTop: 2.35, eave: 0.32, angle: 0.4, x: 2.8, z: 1.6, ridgeColor: 0xc4501e, gableColor: 0xf0c98e, gableWidth: 3.25 }),
    box(2.75, 1.12, 3.58, 2.5, 1.85, 0.08, WHITE), ...[0.62, 1.12, 1.62].map((y): Part => box(2.75, y, 3.63, 2.4, 0.06, 0.05, 0xd8c8ae)),
    box(2.75, 0.06, 4.2, 2.7, 0.1, 1.1, 0xcdbfae),
    // Door under a small roof, windows
    box(0.1, 1.25, 3.58, 1, 1.9, 0.12, TEAL), box(0.42, 1.2, 3.66, 0.08, 0.22, 0.06, YELLOW), box(0.1, 2.4, 3.95, 1.7, 0.14, 0.9, ORANGE, { rx: 0.16 }),
    box(0.1, 0.2, 4.05, 1.5, 0.24, 0.8, 0xdccfb8),
    ...pane(-2.3, 1.75, 3.56, 2, 1.15), box(-2.3, 0.98, 3.72, 2.2, 0.26, 0.3, OAK), ...[-3, -2.55, -2.1, -1.65].map((x, i): Part => ball(x, 1.18, 3.74, 0.17, i % 2 ? BRICK : YELLOW)),
    ...pane(-3.96, 1.7, 2.1, 1.3, 1, WHITE, true), ...pane(-3.96, 1.7, 0, 1.3, 1, WHITE, true),
    // Garden side: big glass, wooden terrace, pool
    box(-2.4, 1.45, -1.17, 2.6, 2, 0.1, win), box(0.05, 1.45, -1.17, 1.3, 2, 0.1, win),
    box(-1.4, 0.14, -1.75, 5.4, 0.2, 1.1, OAK),
    ...pool(-1.7, -3.35, 3.7, 1.5),
    ...bushes([[-4.35, -4.3, 0.45], [-4.4, -3.3, 0.4], [-4.4, -2.2, 0.45], [3.2, -4.3, 0.5], [4.2, -4.2, 0.45], [4.4, -3.1, 0.42], [-3.9, 4.35, 0.4], [-3.1, 4.4, 0.34]]),
    cyl(1.5, 0.8, -4, 0.16, 1.6, DARK), { shape: "blob", x: 1.5, y: 2.3, z: -3.95, sx: 0.8, sy: 1, sz: 0.7, color: LEAF },
  ];

  const beach: Part[] = [
    ...[-3.4, 0, 3.4].flatMap((x) => [-2.6, 0.4, 3.6].map((z): Part => cyl(x, 0.55, z, 0.17, 1.2, DARK))),
    box(0, 1.15, 0.5, 7.8, 0.22, 7.4, OAK), ...[-3, -1.8, -0.6, 0.6, 1.8, 3].map((x): Part => box(x, 1.27, 0.5, 0.05, 0.03, 7.4, 0x9c6c3c)),
    box(-0.4, 2.55, -0.4, 5.6, 2.6, 4.4, 0xa9dcd3), ...[1.7, 2.2, 2.7, 3.2].map((y): Part => box(-0.4, y, -0.4, 5.66, 0.05, 4.46, 0x8cc7bd)),
    ...[-3.2, 2.4].flatMap((x) => [-2.6, 1.8].map((z): Part => box(x, 2.55, z, 0.2, 2.62, 0.2, WHITE))),
    ...pitch(YELLOW, { width: 6.4, half: 2.2, wallTop: 3.85, eave: 0.3, angle: 0.5, x: -0.4, z: -0.4, ridgeColor: ORANGE, gableColor: 0xa9dcd3, gableWidth: 5.55 }),
    // Veranda with its own roof, railing and stairs
    box(-0.4, 3.72, 3, 6.4, 0.14, 2.3, YELLOW, { rx: 0.16 }), ...[-3.2, -0.4, 2.4].map((x): Part => box(x, 2.45, 3.9, 0.14, 2.4, 0.14, WHITE)),
    box(-2.1, 1.9, 4.1, 3.3, 0.1, 0.1, WHITE), ...[-3.6, -3, -2.4, -1.8, -1.2, -0.6].map((x): Part => box(x, 1.58, 4.1, 0.08, 0.6, 0.08, WHITE)), box(2, 1.9, 4.1, 0.9, 0.1, 0.1, WHITE), ...[1.7, 2.3].map((x): Part => box(x, 1.58, 4.1, 0.08, 0.6, 0.08, WHITE)),
    ...[0, 1, 2].map((i): Part => box(0.55, 0.92 - i * 0.32, 4.3 + i * 0.16, 1.5, 0.14, 0.4, OAK)),
    box(0.55, 2.25, 1.84, 1, 1.95, 0.12, BRICK), box(0.85, 2.2, 1.92, 0.08, 0.2, 0.06, YELLOW),
    ...pane(-1.8, 2.65, 1.84, 2.1, 1.2), ...pane(-3.24, 2.65, -0.4, 1.8, 1.1, WHITE, true), ...pane(2.44, 2.65, -0.8, 1.5, 1.1, WHITE, true), ...pane(-0.4, 2.65, -2.64, 3.4, 1.3),
    { shape: "cyl", x: -0.4, y: 4.45, z: 1.84, sx: 0.42, sy: 0.08, sz: 0.42, color: WHITE, rx: Math.PI / 2 },
    // Boards, pool on the deck, shade
    ...board(-3.5, 2.2, 2.9, BRICK), ...board(1.75, 2.2, 2.05, TEAL),
    // Garage beside the veranda, its roof is the sun deck
    box(3.48, 1.35, 1.75, 1.9, 2.5, 4.9, 0xa9dcd3), ...[0.7, 1.2, 1.7, 2.2].map((y): Part => box(3.48, y, 1.75, 1.96, 0.05, 4.96, 0x8cc7bd)), box(3.48, 2.66, 1.75, 2.1, 0.16, 5.1, OAK),
    box(3.48, 1.15, 4.22, 1.56, 1.9, 0.08, WHITE), ...[0.65, 1.15, 1.65].map((y): Part => box(3.48, y, 4.28, 1.5, 0.06, 0.05, 0xd8c8ae)), box(3.48, 0.06, 4.45, 1.7, 0.1, 0.5, 0xcdbfae),
    ...[2.55, 3.48, 4.41].map((x): Part => box(x, 2.98, 4.2, 0.08, 0.5, 0.08, WHITE)), box(3.48, 3.24, 4.2, 1.96, 0.08, 0.1, WHITE), ...pool(0.4, -4, 4.4, 0.9, 0.12),
    ...shade(3.6, 1.2, ORANGE, 2.72), ...lounger(3.35, 2.8, YELLOW, 2.72),
    cyl(-4.2, 1.7, 3.9, 0.15, 3.4, 0xa87446), ...[0, 1, 2, 3, 4].map((i): Part => ({ shape: "sphere", x: -4.2 + Math.sin(i * 1.257) * 0.42, y: 3.42, z: 3.9 + Math.cos(i * 1.257) * 0.42, sx: 0.5, sy: 0.12, sz: 0.24, color: i % 2 ? LEAF : 0x6fae4c, ry: i * 1.257 + Math.PI / 2 })),
  ];

  const chalet: Part[] = [
    box(-0.5, 0.65, 0.4, 6.4, 1.3, 5.6, STONE), ...[[-3.2, 0.5, 3.1], [-1.6, 0.9, 3.22], [1.9, 0.45, 3.2], [2.3, 0.95, 3.2], [-2.6, 1, 3.2]].map(([x, y, z]): Part => box(x!, y!, z! - 0.02, 0.7, 0.32, 0.08, 0xb3a898)),
    box(-0.5, 2.45, 0.4, 6, 2.4, 5.2, 0x8a5a36), ...[1.7, 2.1, 2.5, 2.9, 3.3].map((y): Part => box(-0.5, y, 0.4, 6.08, 0.07, 5.28, 0x6e4527)),
    ...pitch(0x4d4550, { width: 7.1, half: 2.6, wallTop: 3.62, eave: 0.75, angle: 0.72, x: -0.5, z: 0.4, ridgeColor: PLUM, gableColor: 0x9a6a42, gableWidth: 5.95 }),
    // Dormer above the balcony
    box(-0.5, 4.75, 2.2, 2.6, 1.7, 1.9, 0x9a6a42), box(-1.22, 5.85, 2.3, 1.85, 0.2, 2.5, 0x4d4550, { rz: 0.62 }), box(0.22, 5.85, 2.3, 1.85, 0.2, 2.5, 0x4d4550, { rz: -0.62 }),
    ...pane(-0.5, 4.75, 3.16, 1.5, 1.15, CREAM),
    box(-0.5, 3.72, 3.75, 6.2, 0.16, 1.2, OAK), box(-0.5, 4.5, 4.28, 6.2, 0.12, 0.12, OAK), ...Array.from({ length: 13 }, (_, i): Part => box(-3.5 + i * 0.5, 4.12, 4.28, 0.14, 0.66, 0.08, i % 2 ? OAK : 0xa87446)),
    box(-0.5, 4.0, 4.38, 5.2, 0.24, 0.2, DARK), ...Array.from({ length: 9 }, (_, i): Part => ball(-2.7 + i * 0.55, 4.18, 4.4, 0.17, i % 2 ? BRICK : 0xf08a7a)),
    ...[-3.4, 2.4].map((x): Part => box(x, 2.45, 4.2, 0.2, 2.5, 0.2, DARK)),
    box(0.9, 2.2, 3.04, 1.05, 1.95, 0.14, LEAF), box(0.9, 0.95, 3.6, 1.5, 0.5, 0.9, STONE), box(0.9, 0.45, 4.2, 1.5, 0.5, 0.7, 0xb3a898),
    ...pane(-1.9, 2.5, 3.02, 1.3, 1.1, CREAM), box(-2.75, 2.5, 3.06, 0.3, 1.3, 0.1, LEAF), box(-1.05, 2.5, 3.06, 0.3, 1.3, 0.1, LEAF),
    ...pane(-3.52, 2.5, 0.4, 1.4, 1.1, CREAM, true), ...pane(2.52, 2.5, 0.4, 1.4, 1.1, CREAM, true), box(-0.5, 2.5, -2.24, 3.2, 1.5, 0.1, win),
    box(1.7, 5.3, -0.9, 0.95, 4.2, 0.95, STONE), box(1.7, 7.45, -0.9, 1.15, 0.2, 1.15, PLUM),
    // Garage of boards with firewood on its side, steaming tub behind the house
    box(3.5, 1.2, 1.7, 1.95, 2.3, 3.2, 0x8a5a36), ...[0.6, 1, 1.4, 1.8, 2.2].map((y): Part => box(3.5, y, 1.7, 2.01, 0.06, 3.26, 0x6e4527)), box(3.5, 2.5, 1.7, 2.3, 0.16, 3.6, 0x4d4550, { rz: -0.1 }),
    box(3.5, 1.1, 3.34, 1.5, 1.8, 0.08, DARK), ...[0.6, 1.1, 1.6].map((y): Part => box(3.5, y, 3.4, 1.44, 0.06, 0.05, 0x8a6044)), box(3.5, 0.06, 4, 1.7, 0.1, 1.1, 0xb3a898),
    ...[0, 1].flatMap((r) => Array.from({ length: 4 - r }, (_, i): Part => ({ shape: "cyl", x: -3.95, y: 0.2 + r * 0.34, z: 1.6 - r * 0.2 - i * 0.4, sx: 0.19, sy: 0.7, sz: 0.19, color: (i + r) % 2 ? 0xc08a54 : 0xa87446, rz: Math.PI / 2 }))),
    cyl(-2.4, 0.42, -3.7, 0.95, 0.84, OAK), cyl(-2.4, 0.83, -3.7, 0.8, 0.06, WATER), box(0.4, 0.1, -3.6, 3, 0.16, 1.4, OAK),
    cyl(3.7, 0.5, -3.7, 0.16, 1, DARK), ...[0, 1, 2].map((i): Part => ({ shape: "cone", x: 3.7, y: 1.5 + i * 0.85, z: -3.7, sx: 0.95 - i * 0.24, sy: 1.3, sz: 0.95 - i * 0.24, color: i % 2 ? 0x4c8a4a : 0x3f7a52 })),
  ];

  const T = 7.9;
  const town: Part[] = [
    box(-0.7, 0.18, 0.7, 5.5, 0.36, 5.6, STONE),
    box(-0.7, T / 2 + 0.3, 0.7, 5, T - 0.4, 5.1, 0xcf6a4a), ...[2.95, 5.45].map((y): Part => box(-0.7, y, 0.7, 5.16, 0.2, 5.26, CREAM)),
    ...[-3.12, 1.72].map((x): Part => box(x, T / 2 + 0.3, 3.2, 0.26, T - 0.4, 0.16, CREAM)),
    // Bay over two floors
    box(-1.75, 4.35, 3.5, 1.9, 4.3, 0.9, CREAM), box(-1.75, 2.12, 3.5, 2.1, 0.2, 1.05, TEAL), { shape: "cone", x: -1.75, y: 6.95, z: 3.45, sx: 1.35, sy: 0.9, sz: 0.85, color: TEAL },
    ...[4.05, 5.75].flatMap((y) => [box(-1.75, y - 0.35, 3.98, 1.45, 1.15, 0.08, win)]),
    ...[4.15, 6.65].flatMap((y) => pane(0.65, y, 3.28, 1.05, 1.35)), ...[4.15, 6.65].map((y): Part => box(0.65, y - 0.95, 3.45, 1.4, 0.2, 0.34, DARK)), ...[4.15, 6.65].flatMap((y) => [0.2, 0.65, 1.1].map((x, i): Part => ball(x, y - 0.8, 3.46, 0.17, i % 2 ? YELLOW : 0xf08a7a))),
    ...pane(-1.75, 1.5, 3.28, 1.5, 1.2), box(0.65, 1.4, 3.3, 1.05, 2.05, 0.14, TEAL), box(0.65, 2.65, 3.75, 1.5, 0.14, 0.95, CREAM), box(0.65, 0.2, 3.85, 1.6, 0.28, 0.9, 0xdccfb8), box(1.38, 1.85, 3.38, 0.18, 0.3, 0.16, win),
    ...[1.6, 4.15, 6.65].flatMap((y) => [-0.5, 1.7].flatMap((z) => pane(-3.24, y, z, 1, 1.3, CREAM, true))), ...[4.15, 6.65].flatMap((y) => pane(1.86, y, 0.6, 1, 1.3, CREAM, true)),
    ...[1.6, 4.15, 6.65].flatMap((y) => [-1.9, 0.5].flatMap((x) => pane(x, y, -1.9, 1.2, 1.3, CREAM))),
    // Roof terrace
    box(-0.7, T + 0.16, 0.7, 5.3, 0.2, 5.4, OAK), ...[-1, 1].flatMap((s) => [box(-0.7, T + 0.62, 0.7 + s * 2.6, 5.3, 0.1, 0.1, PLUM), box(-0.7 + s * 2.58, T + 0.62, 0.7, 0.1, 0.1, 5.3, PLUM)]),
    ...[-3.28, -1.98, -0.7, 0.58, 1.88].flatMap((x) => [-1.9, 3.3].map((z): Part => box(x, T + 0.4, z, 0.08, 0.5, 0.08, PLUM))), ...[-0.6, 0.7, 2].flatMap((z) => [-3.28, 1.88].map((x): Part => box(x, T + 0.4, z, 0.08, 0.5, 0.08, PLUM))),
    box(0.75, T + 1.1, -0.9, 1.9, 1.8, 1.5, CREAM), box(0.75, T + 2.05, -0.9, 2.2, 0.16, 1.8, TEAL), box(0.3, T + 0.95, -0.12, 0.8, 1.5, 0.08, DARK),
    ...shade(-1.9, 1.6, YELLOW, T + 0.2), box(-1.9, T + 0.65, 1.6, 1.1, 0.1, 1.1, OAK), ...lounger(0.6, 1.8, BRICK, T + 0.2),
    ...[-2.8, -2.1, -1.4].flatMap((x, i): Part[] => [box(x, T + 0.45, -1.45, 0.5, 0.4, 0.5, 0xb4683a), ball(x, T + 0.95, -1.45, 0.38, i % 2 ? 0x6fae4c : LEAF)]),
    // Garage beside it, small garden with a pool
    box(3.05, 1.15, 1.3, 2.5, 2.2, 3.6, CREAM), box(3.05, 2.34, 1.3, 2.7, 0.18, 3.8, PLUM), box(3.05, 1.05, 3.14, 2, 1.8, 0.08, YELLOW), ...[0.6, 1.05, 1.5].map((y): Part => box(3.05, y, 3.19, 1.94, 0.05, 0.05, 0xd79a24)), box(3.05, 0.06, 4, 2.3, 0.1, 1.5, 0xcdbfae),
    ...pool(-1.2, -3.5, 3.6, 1.2), ...bushes([[-4.3, -4.2, 0.42], [-4.3, -3.2, 0.36], [3, -4.2, 0.45], [4, -4.1, 0.5], [4.2, -3, 0.42], [-3.9, 4, 0.4], [-3.8, 3, 0.34]]),
  ];

  const SAND = 0xf6dfb0;
  const villa: Part[] = [
    box(-1.2, 0.18, 1.1, 6.2, 0.36, 5.3, STONE),
    box(-1.2, 1.75, 1.1, 5.8, 2.9, 4.9, SAND), box(-1.2, 3.25, 1.1, 6, 0.22, 5.1, WHITE), box(-1.2, 4.65, 1.1, 5.8, 2.7, 4.9, SAND),
    ...[-4.02, 1.62].flatMap((x) => [-1.28, 3.48].map((z): Part => box(x, 3.1, z, 0.3, 5.7, 0.3, WHITE))),
    ...pitch(0xb8452f, { width: 6.7, half: 2.45, wallTop: 5.98, eave: 0.55, angle: 0.4, x: -1.2, z: 1.1, ridgeColor: 0x8f3322, gableColor: SAND, gableWidth: 5.75 }),
    box(-3, 7.1, 0.4, 0.7, 1.5, 0.7, WHITE), box(-3, 7.9, 0.4, 0.9, 0.16, 0.9, PLUM),
    // Entrance with columns and a small balcony above
    box(-1.2, 1.5, 3.6, 1.2, 2.2, 0.12, TEAL), box(-0.8, 1.45, 3.68, 0.08, 0.26, 0.06, YELLOW), box(-1.2, 2.85, 4.05, 2.4, 0.2, 1, WHITE), ...[-2.2, -0.2].map((x): Part => cyl(x, 1.5, 4.35, 0.13, 2.6, WHITE)),
    box(-1.2, 0.2, 4.15, 2.2, 0.3, 0.9, 0xdccfb8), ...[-2.2, -1.7, -1.2, -0.7, -0.2].map((x): Part => box(x, 3.22, 4.46, 0.08, 0.55, 0.08, WHITE)), box(-1.2, 3.52, 4.46, 2.4, 0.1, 0.12, WHITE),
    ...[-3.05, 0.65].flatMap((x) => [1.85, 4.75].flatMap((y) => [...pane(x, y, 3.58, 1.1, 1.35), box(x - 0.86, y, 3.6, 0.34, 1.6, 0.1, TEAL), box(x + 0.86, y, 3.6, 0.34, 1.6, 0.1, TEAL)])), ...pane(-1.2, 4.6, 3.58, 1.1, 1.75),
    ...[1.85, 4.75].flatMap((y) => [-0.1, 2.2].flatMap((z) => pane(-4.13, y, z, 1.1, 1.3, WHITE, true))), ...pane(1.73, 4.75, 1.1, 1.8, 1.3, WHITE, true),
    ...[-3.05, 0.65].map((x): Part => box(x, 0.98, 3.74, 1.3, 0.24, 0.28, OAK)), ...[-3.4, -3.05, -2.7, 0.3, 0.65, 1].map((x, i): Part => ball(x, 1.18, 3.76, 0.17, i % 2 ? YELLOW : BRICK)),
    // Garden side: glass on both floors, the long balcony over the terrace
    ...[1.75, 4.65].flatMap((y): Part[] => [box(-2.5, y, -1.38, 2.6, 2.1, 0.1, win), box(0.3, y, -1.38, 1.6, 2.1, 0.1, win)]),
    box(-1.2, 3.3, -2.05, 5.8, 0.18, 1.4, OAK), ...[-4, -1.2, 1.6].map((x): Part => cyl(x, 1.65, -2.6, 0.12, 3.2, WHITE)), box(-1.2, 4.08, -2.68, 5.8, 0.1, 0.1, WHITE), ...Array.from({ length: 13 }, (_, i): Part => box(-4 + i * 0.467, 3.7, -2.68, 0.06, 0.7, 0.06, WHITE)),
    box(-1.2, 0.14, -2, 5.8, 0.2, 1.4, OAK), ...lounger(-3.2, -2.1, YELLOW, 3.35),
    // Double garage with a roof terrace
    box(3.15, 1.4, 1.6, 2.7, 2.5, 3.9, SAND), box(3.15, 2.72, 1.6, 2.95, 0.2, 4.15, WHITE), box(3.15, 1.2, 3.58, 2.1, 2, 0.08, WHITE), ...[0.7, 1.2, 1.7].map((y): Part => box(3.15, y, 3.63, 2, 0.06, 0.05, 0xd8c8ae)), box(3.15, 0.06, 4.2, 2.3, 0.1, 1.1, 0xcdbfae),
    ...shade(3.3, 0.9, BRICK, 2.8), ...lounger(2.6, 2.3, TEAL, 2.8), box(3.15, 3.2, 3.6, 2.95, 0.1, 0.1, WHITE), ...[1.75, 2.45, 3.15, 3.85, 4.55].map((x): Part => box(x, 2.98, 3.6, 0.07, 0.46, 0.07, WHITE)),
    ...pool(-1.7, -3.75, 4.2, 1.1),
    ...bushes([[-4.4, 4.3, 0.42], [-3.6, 4.4, 0.34], [1.1, 4.3, 0.38], [-4.4, -4.3, 0.42], [3.6, -4.2, 0.46], [4.3, -3.4, 0.42], [4.3, -2.2, 0.4]]),
    cyl(1.75, 0.9, -3.9, 0.15, 1.8, DARK), { shape: "blob", x: 1.75, y: 2.4, z: -3.9, sx: 0.8, sy: 1, sz: 0.75, color: 0x6fae4c },
  ];

  return { ownVilla: { height: 7.9, parts: villa }, ownBungalow: { height: 5.4, parts: bungalow }, ownBeach: { height: 6.2, parts: beach }, ownChalet: { height: 7.8, parts: chalet }, ownTown: { height: 10.2, parts: town } };
}
