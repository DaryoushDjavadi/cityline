/** Pieces the small shops and huts share: shingle roofs, framed windows, little things to discover (docs/STYLE.md). */
import { box, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";

type Turn = Partial<Pick<Part, "rx" | "ry" | "rz">>;
export const GLASS = 0x8ec8ea;

export const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Turn, top = r): Part => ({ shape: "cyl", x, y, z, sx: top, sy: h, sz: r, color, ...rot });
export const ball = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, rot?: Turn): Part => ({ shape: "sphere", x, y, z, sx, sy, sz, color, ...rot });
export const cone = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Turn): Part => ({ shape: "cone", x, y, z, sx: r, sy: h, sz: r, color, ...rot });

/**
 * Gable roof in overlapping rows, ridge along x. `half` is the depth of the wall from the middle, `colors` change from
 * row to row, `fill` closes the triangle at both ends.
 */
export function shingleRoof(o: { x?: number; z?: number; width: number; half: number; top: number; angle: number; rows: number; colors: readonly number[]; eave?: number; fill?: number; fillWidth?: number; ridge?: number }): Part[] {
  const { x = 0, z = 0, width, half, top, angle, rows, colors, eave = 0.5, fill, ridge = colors[0]! } = o;
  const run = half + eave;
  const tan = Math.tan(angle);
  const row = run / rows;
  const long = (row / Math.cos(angle)) * 1.22;
  const parts: Part[] = [];
  for (let i = 0; i < rows; i += 1) {
    const out = run - (i + 0.5) * row;
    const y = top + (half - out) * tan + 0.16;
    for (const side of [-1, 1]) parts.push(box(x, y, z + side * out, width, 0.15, long, colors[(i + (side > 0 ? 0 : 1)) % colors.length]!, { rx: side * (angle - 0.07) }));
  }
  const peak = top + half * tan;
  parts.push(box(x, peak + 0.2, z, width + 0.14, 0.2, 0.42, ridge));
  if (fill !== undefined) parts.push({ shape: "gable", x, y: top - 0.02, z, sx: o.fillWidth ?? width - 0.9, sy: half * tan + 0.1, sz: half * 2, color: fill });
  // White boards along the slope at both ends
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    parts.push(box(x + end * (width / 2 + 0.03), top + (half - run / 2) * tan + 0.1, z + (side * run) / 2, 0.1, 0.26, run / Math.cos(angle), STYLE.white, { rx: side * angle }));
  }
  return parts;
}

/** Window in a wall that looks along `axis` (`side` = which way): white frame, bars, sill, shutters and flowers on request. */
export function framedWindow(axis: "x" | "z", side: 1 | -1, at: number, across: number, y: number, w: number, h: number, extra: { shutters?: number; flowers?: boolean } = {}): Part[] {
  const put = (a: number, up: number, out: number, sw: number, sh: number, sd: number, color: number): Part =>
    axis === "z" ? box(across + a, y + up, at + side * out, sw, sh, sd, color) : box(at + side * out, y + up, across + a, sd, sh, sw, color);
  const parts = [
    put(0, 0, 0.03, w + 0.24, h + 0.24, 0.1, STYLE.white),
    put(0, 0, 0.07, w, h, 0.08, GLASS),
    put(0, 0, 0.12, 0.07, h, 0.04, STYLE.white),
    put(0, h * 0.12, 0.12, w, 0.07, 0.04, STYLE.white),
    put(0, -h / 2 - 0.16, 0.16, w + 0.4, 0.1, 0.32, STYLE.white),
  ];
  if (extra.shutters !== undefined) for (const s of [-1, 1]) {
    parts.push(put(s * (w / 2 + 0.34), 0, 0.05, 0.36, h + 0.2, 0.1, extra.shutters));
    for (const up of [-0.28, 0, 0.28]) parts.push(put(s * (w / 2 + 0.34), up * h, 0.11, 0.26, 0.07, 0.04, STYLE.cream));
  }
  if (extra.flowers) {
    parts.push(put(0, -h / 2 - 0.24, 0.3, w + 0.1, 0.22, 0.26, STYLE.wood));
    const blooms = [STYLE.brick, STYLE.yellow, STYLE.white, STYLE.brick];
    for (let i = 0; i < 4; i += 1) parts.push(put((i - 1.5) * (w / 4), -h / 2 - 0.1, 0.3, w / 4.6, 0.16, 0.24, STYLE.leaf), put((i - 1.5) * (w / 4), -h / 2 + 0.02, 0.32, 0.15, 0.13, 0.15, blooms[i]!));
  }
  return parts;
}

/** Hanging lantern on a bracket, lit at night. */
export const lantern = (x: number, y: number, z: number): Part[] => [
  box(x, y + 0.34, z - 0.1, 0.08, 0.08, 0.4, STYLE.plum), box(x, y, z, 0.26, 0.34, 0.26, GLASS), cone(x, y + 0.26, z, 0.26, 0.2, STYLE.plum), box(x, y - 0.2, z, 0.3, 0.07, 0.3, STYLE.plum),
];

/** Striped awning in front of a wall facing +z. */
export function awning(x0: number, x1: number, y: number, z: number, deep: number, a: number, b: number): Part[] {
  const count = Math.max(3, Math.round((x1 - x0) / 0.62) | 1);
  const wide = (x1 - x0) / count;
  const parts: Part[] = [];
  for (let i = 0; i < count; i += 1) {
    const x = x0 + (i + 0.5) * wide;
    const color = i % 2 ? b : a;
    parts.push(box(x, y, z + deep / 2, wide, 0.09, deep * 1.06, color, { rx: 0.34 }), box(x, y - deep * 0.18 - 0.13, z + deep, wide, 0.26, 0.07, color));
  }
  return parts;
}

/** Ski rack along z with a few pairs of skis. */
export function skiRack(x: number, z: number, count = 4): Part[] {
  const paints = [STYLE.brick, STYLE.teal, STYLE.yellow, STYLE.plum, STYLE.white];
  const long = count * 0.42 + 0.3;
  const parts: Part[] = [box(x, 1.12, z, 0.14, 0.1, long, STYLE.wood), box(x + 0.16, 0.5, z, 0.1, 0.1, long, STYLE.wood)];
  for (const end of [-1, 1]) parts.push(box(x, 0.68, z + (end * long) / 2, 0.14, 1.0, 0.12, STYLE.wood));
  for (let i = 0; i < count; i += 1) {
    const at = z + (i - (count - 1) / 2) * 0.42;
    for (const d of [-0.07, 0.07]) parts.push(box(x + 0.1, 1.15, at + d, 0.06, 1.9, 0.1, paints[(i * 2) % paints.length]!, { rz: 0.1 }), box(x - 0.03, 2.16, at + d, 0.06, 0.24, 0.1, paints[(i * 2) % paints.length]!, { rz: -0.4 }));
  }
  return parts;
}
