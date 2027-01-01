/** Fences and walls: the piece between two points, the same with a gate, and what stands on the points. */
import { compose, box, type Part } from "./models.ts";
import { FENCE_STEP } from "../../../shared/src/index.ts";

const WOOD = 0xb9793f, WOOD_DARK = 0x8e5531, WHITE = 0xfaf6ee, IRON = 0x3c3944, GOLD = 0xf5b83a, LEAF = 0x6f9a48, LEAF_LIGHT = 0x86b154, LEAF_DARK = 0x58803c;
const NET = 0xf07a2b, POLE = 0xd9482c, STONE = 0xa39a98, STONE_LIGHT = 0xb9afa8, STONE_DARK = 0x8a8186, BRICK = 0xb4553a, BRICK_LIGHT = 0xc86a48, CAP = 0xe4d8c4, CASTLE = 0xaaa2a0, CASTLE_DARK = 0x8f878a;
const HALF = FENCE_STEP / 2;
/** Half the way through a gate. */
const OPEN = 1.45;
/** How deep everything reaches into the ground, for slopes. */
const ROOT = 0.6;
/** Box standing on the ground line, from the height y0 to y1. */
const wall = (x: number, z: number, y0: number, y1: number, sx: number, sz: number, color: number): Part => box(x, (y0 + y1) / 2, z, sx, y1 - y0, sz, color);

/** The run itself between two places on the line. */
function run(kind: number, from: number, to: number): Part[] {
  const out: Part[] = [];
  const mid = (from + to) / 2;
  const long = to - from;
  const spread = (gap: number, each: (x: number, i: number, wide: number) => void): void => {
    const n = Math.max(1, Math.round(long / gap));
    for (let i = 0; i < n; i += 1) each(from + ((i + 0.5) * long) / n, i, long / n);
  };
  switch (kind) {
    case 0:
      for (const y of [0.42, 0.95]) out.push(box(mid, y, -0.07, long, 0.13, 0.07, WOOD_DARK));
      spread(0.5, (x, i, w) => out.push(wall(x, 0, 0.06, 1.3 + (i % 2) * 0.05, w * 0.82, 0.07, WOOD), { shape: "cone", x, y: 1.43 + (i % 2) * 0.05, z: 0, sx: w * 0.82, sy: 0.2, sz: 0.1, color: WOOD }));
      break;
    case 1:
      for (const y of [0.3, 0.65]) out.push(box(mid, y, -0.05, long, 0.09, 0.05, WHITE));
      spread(0.42, (x, i) => out.push(wall(x, 0, 0.06, i % 2 ? 0.9 : 0.8, 0.17, 0.06, WHITE)));
      break;
    case 2:
      for (const y of [0.42, 0.8, 1.16]) out.push(box(mid, y, 0, long, 0.15, 0.1, y > 1 ? WOOD : WOOD_DARK));
      break;
    case 3:
      spread(1.25, (x, i, w) => out.push(wall(x, 0, -ROOT, 1.3 + (i % 2) * 0.08, w + 0.02, 0.86 + (i % 2) * 0.08, i % 2 ? LEAF : LEAF_DARK), wall(x, 0, 1.2, 1.45 + (i % 2) * 0.08, w * 0.86, 0.6, LEAF_LIGHT)));
      break;
    case 4:
      out.push(wall(mid, 0, -ROOT, 0.24, long, 0.34, STONE_LIGHT));
      for (const y of [0.42, 1.34]) out.push(box(mid, y, 0, long, 0.08, 0.08, IRON));
      spread(0.42, (x) => out.push(wall(x, 0, 0.2, 1.6, 0.07, 0.07, IRON), { shape: "cone", x, y: 1.7, z: 0, sx: 0.15, sy: 0.22, sz: 0.15, color: GOLD }));
      break;
    case 5:
      for (const y of [0.3, 0.6, 0.9, 1.2, 1.5]) out.push(box(mid, y, 0, long, 0.07, 0.03, NET));
      spread(0.3, (x) => out.push(wall(x, 0, 0.28, 1.52, 0.04, 0.025, NET)));
      break;
    case 6:
      out.push(wall(mid, 0, -ROOT, 0.5, long, 0.62, STONE_DARK));
      spread(0.72, (x, i, w) => out.push(wall(x, 0, 0.06, 0.44 + (i % 3) * 0.05, w * 0.92, 0.74, i % 2 ? STONE : STONE_LIGHT)));
      spread(0.9, (x, i, w) => out.push(wall(x, 0, 0.5, 0.9 + (i % 2) * 0.07, w * 0.93, 0.6, i % 3 ? STONE_LIGHT : STONE)));
      break;
    case 7:
      out.push(wall(mid, 0, -ROOT, 1.75, long, 0.34, BRICK), wall(mid, 0, 1.75, 1.92, long, 0.5, CAP), wall(mid, 0, -ROOT, 0.26, long, 0.44, STONE));
      for (const y of [0.55, 0.95, 1.35]) spread(1.25, (x, i) => out.push(box(x + (y === 0.95 ? 0.28 : -0.2), y + (i % 2) * 0.16, 0, 0.5, 0.15, 0.37, BRICK_LIGHT)));
      break;
    case 8:
      out.push(wall(mid, 0, -ROOT, 2.9, long, 1.1, CASTLE), wall(mid, 0, -ROOT, 0.5, long, 1.34, CASTLE_DARK), wall(mid, 0, 2.8, 3, long, 1.3, STONE_LIGHT));
      for (const side of [-0.52, 0.52]) spread(1.25, (x) => out.push(wall(x, side, 3, 3.6, 0.66, 0.24, CASTLE)));
      for (const y of [0.9, 1.6, 2.3]) spread(1.7, (x, i) => out.push(box(x + (y === 1.6 ? 0.35 : -0.25), y + (i % 2) * 0.2, 0, 0.62, 0.26, 1.16, i % 2 ? CASTLE_DARK : STONE_LIGHT)));
      break;
  }
  return out;
}

const POST: readonly { h: number; w: number; color: number; cap?: number; d?: number }[] = [
  { h: 1.42, w: 0.2, color: WOOD_DARK }, { h: 1, w: 0.17, color: WHITE, cap: WHITE }, { h: 1.4, w: 0.24, color: WOOD_DARK }, { h: 1.42, w: 0.95, color: LEAF },
  { h: 1.75, w: 0.3, color: IRON, cap: GOLD }, { h: 1.72, w: 0.11, color: POLE }, { h: 1, w: 0.84, color: STONE }, { h: 2, w: 0.56, color: BRICK, cap: CAP }, { h: 2.95, w: 1.16, color: CASTLE },
];
function post(kind: number, x: number, z: number, more = 0): Part[] {
  const { h, w, color, cap } = POST[kind]!;
  const out = [wall(x, z, -ROOT, h + more, w, w, color)];
  if (cap) out.push(wall(x, z, h + more, h + more + 0.14, w * 1.3, w * 1.3, cap));
  return out;
}

export const fenceRun = (kind: number) => compose(run(kind, -HALF, HALF));
/** Every point gets a post. */
export const fencePost = (kind: number) => compose(post(kind, 0, 0));
/** Corners and ends of the castle wall: a tower. */
export function fenceTower() {
  const parts = [wall(0, 0, -ROOT, 3.9, 2, 2, CASTLE), wall(0, 0, -ROOT, 0.6, 2.24, 2.24, CASTLE_DARK), wall(0, 0, 3.8, 4.06, 2.3, 2.3, STONE_LIGHT)];
  for (const [x, z] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) parts.push(wall(x * 0.92, z * 0.92, 4.06, 4.7, 0.5, 0.5, CASTLE));
  for (const [x, z] of [[1.01, 0], [-1.01, 0], [0, 1.01], [0, -1.01]] as const) parts.push(box(x, 2.6, z, x ? 0.06 : 0.24, 0.9, z ? 0.06 : 0.24, IRON));
  return compose(parts);
}
/** The same piece with a way through in the middle, its wings stand open. */
export function fenceGate(kind: number) {
  const parts = [...run(kind, -HALF, -OPEN - 0.1), ...run(kind, OPEN + 0.1, HALF)];
  if (kind === 8) {
    for (const x of [-1.75, 1.75]) parts.push(wall(x, 0, -ROOT, 4.1, 0.62, 1.4, CASTLE));
    parts.push(wall(0, 0, 2.95, 3.5, 3.1, 1.2, CASTLE), wall(0, 0, 3.5, 3.66, 4.3, 1.5, STONE_LIGHT));
    for (const x of [-1.6, -0.55, 0.55, 1.6]) parts.push(wall(x, 0.6, 3.66, 4.2, 0.6, 0.26, CASTLE), wall(x, -0.6, 3.66, 4.2, 0.6, 0.26, CASTLE));
    for (const x of [-1.36, 1.36]) parts.push(wall(x, 1.15, 0.08, 2.7, 0.12, 1.3, WOOD_DARK), box(x, 0.8, 1.15, 0.16, 0.14, 1.34, IRON), box(x, 2.1, 1.15, 0.16, 0.14, 1.34, IRON));
    return compose(parts);
  }
  // A hedge and a field wall get wooden posts and wings
  const made = kind === 3 || kind === 6 ? 2 : kind === 7 ? 4 : kind;
  const wing = (made === 5 ? run(5, 0, 1.3) : run(made, 0, 1.3)).map((part): Part => ({ ...part, x: part.z, z: part.x + 0.1, sx: part.sz, sz: part.sx }));
  for (const x of [-OPEN, OPEN]) {
    parts.push(...post(kind === 3 || kind === 6 ? 2 : kind, x, 0, 0.25));
    for (const part of wing) if (part.y - part.sy / 2 > 0) parts.push({ ...part, x: part.x + x });
  }
  return compose(parts);
}
