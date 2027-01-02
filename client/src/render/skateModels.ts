/** Models of the skate park, built from the same side views that the riding uses. */
import * as THREE from "three";
import { isWakeStreet, pieceTurn, SKATE_PAINTS, SKATE_SHAPES, shapeHeight, skateBounds, type SkateBounds, type SkateKind, type SkatePiece } from "../../../shared/src/index.ts";
import { box, compose, signText, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";

const CONCRETE = 0xcdc3b6;
const JOINT = 0xb3a89b;
const DECK = 0xe6cfa6;
const DECK_ALT = 0xe0c89c;
const TIMBER = 0xb98a54;
const PLATE = 0xa9a7af;
const SIDE = 0xb7a99a;
const STEEL = 0x8d8b93;
/** Marks the places that take the paint of the piece. */
const PAINT = -1;

const cyl = (x: number, y: number, z: number, top: number, h: number, bottom: number, color: number): Part => ({ shape: "cyl", x, y, z, sx: top, sy: h, sz: bottom, color });

interface Solid { position: number[]; normal: number[]; color: number[]; index: number[] }
const solid = (): Solid => ({ position: [], normal: [], color: [], index: [] });
type V3 = [number, number, number];

const tint = new THREE.Color();
function rgb(color: number): V3 {
  if (color < 0) return [PAINT, PAINT, PAINT];
  tint.set(color);
  return [tint.r, tint.g, tint.b];
}

/** Four corners in a row around the face; the order is turned so that the face looks along the normals. */
function quad(s: Solid, p: [V3, V3, V3, V3], n: [V3, V3, V3, V3], color: number): void {
  const at = s.position.length / 3;
  const [r, g, b] = rgb(color);
  p.forEach((v, i) => {
    s.position.push(...v);
    s.normal.push(...n[i]!);
    s.color.push(r, g, b);
  });
  const [a, c, d] = [p[0], p[1], p[2]];
  const e: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const f: V3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  const face = (e[1] * f[2] - e[2] * f[1]) * n[0][0] + (e[2] * f[0] - e[0] * f[2]) * n[0][1] + (e[0] * f[1] - e[1] * f[0]) * n[0][2];
  if (face >= 0) s.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  else s.index.push(at, at + 2, at + 1, at, at + 3, at + 2);
}
const flat = (s: Solid, p: [V3, V3, V3, V3], n: V3, color: number): void => quad(s, p, [n, n, n, n], color);

function addParts(s: Solid, parts: Part[], paint = -2): void {
  if (!parts.length) return;
  const g = compose(parts);
  const at = s.position.length / 3;
  const position = g.getAttribute("position").array;
  const normal = g.getAttribute("normal").array;
  const color = g.getAttribute("color").array;
  const mark = rgb(paint < 0 ? 0 : paint);
  for (let i = 0; i < position.length; i += 1) {
    s.position.push(position[i]!);
    s.normal.push(normal[i]!);
    s.color.push(color[i]!);
  }
  if (paint >= 0) {
    for (let i = at * 3; i < s.color.length; i += 3) {
      if (Math.abs(s.color[i]! - mark[0]) + Math.abs(s.color[i + 1]! - mark[1]) + Math.abs(s.color[i + 2]! - mark[2]) < 1e-3) s.color[i] = s.color[i + 1] = s.color[i + 2] = PAINT;
    }
  }
  for (const i of g.getIndex()!.array) s.index.push(i + at);
  g.dispose();
}

/** A colour no part really has: gets replaced by the paint. */
const TOKEN = 0x010203;

/** A tube between two points. */
function tube(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, color: number): Part {
  const d = new THREE.Vector3(bx - ax, by - ay, bz - az);
  const len = d.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return { ...cyl((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, r, len, r, color), rx: e.x, ry: e.y, rz: e.z };
}

function profilePiece(s: Solid, kind: SkateKind): void {
  const shape = SKATE_SHAPES[kind];
  const p = shape.profile!;
  const hw = shape.w / 2;
  const wood = kind === "quarter" || kind === "vert" || kind === "spine" || kind === "kicker" || kind === "funbox" || shape.twoEnds === true;
  const ramp = wood;
  const dir = p.slice(1).map(([v, y], i) => Math.atan2(y - p[i]![1], v - p[i]![0]));
  const top = Math.max(...p.map(([, y]) => y));
  dir.forEach((a, i) => {
    const [v0, y0] = p[i]!;
    const [v1, y1] = p[i + 1]!;
    const smooth = (b: number | undefined): V3 => {
      const m = b !== undefined && Math.abs(b - a) < 0.3 ? (a + b) / 2 : a;
      return [0, Math.cos(m), -Math.sin(m)];
    };
    const n0 = smooth(dir[i - 1]);
    const n1 = smooth(dir[i + 1]);
    const back = Math.abs(a) > 1.5;
    // A band of colour just below the coping, so the top is easy to see from afar
    const band = ramp && Math.abs(a) > 0.05 && !back && Math.max(y0, y1) > top * 0.86;
    const step = kind === "stairs" && i > 1;
    const color = kind === "pad" ? (back ? SIDE : DECK) : kind === "ledge" ? (back ? SIDE : CONCRETE) : back ? (step ? JOINT : SIDE) : band ? PAINT : ramp ? DECK : CONCRETE;
    if (wood && color === DECK) {
      // Sheets of plywood, laid with offset joints
      const sheets = Math.round(shape.w / 1.3);
      for (let k = 0; k < sheets; k += 1) {
        const [l, r] = [-hw + (shape.w * k) / sheets, -hw + (shape.w * (k + 1)) / sheets];
        quad(s, [[l, y0, v0], [r, y0, v0], [r, y1, v1], [l, y1, v1]], [n0, n0, n1, n1], (k + Math.floor(i / 6)) % 2 ? DECK : DECK_ALT);
      }
    } else quad(s, [[-hw, y0, v0], [hw, y0, v0], [hw, y1, v1], [-hw, y1, v1]], [n0, n0, n1, n1], color);
    // Cheeks: painted, with the edge of the plywood along the top
    if (v1 - v0 > 1e-4) for (const side of [-1, 1]) {
      const edge = ramp ? 0.11 : 0;
      const [m0, m1] = [Math.max(0, y0 - edge), Math.max(0, y1 - edge)];
      flat(s, [[side * hw, 0, v0], [side * hw, 0, v1], [side * hw, m1, v1], [side * hw, m0, v0]], [side, 0, 0], ramp ? PAINT : SIDE);
      if (ramp) flat(s, [[side * hw, m0, v0], [side * hw, m1, v1], [side * hw, y1, v1], [side * hw, y0, v0]], [side, 0, 0], TIMBER);
    }
  });
  if (kind === "stairs") for (const [v, y] of p.slice(2, -1).filter((_, i) => i % 2 === 0)) flat(s, [[-hw, y + 0.01, v - 0.15], [hw, y + 0.01, v - 0.15], [hw, y + 0.01, v], [-hw, y + 0.01, v]], [0, 1, 0], STYLE.yellow);
  if (kind === "pad" || kind === "ledge") {
    const h = p[1]![1];
    for (const side of [-1, 1]) flat(s, [[side * (hw + 0.004), h * 0.3, p[0]![0] + 0.1], [side * (hw + 0.004), h * 0.3, p[2]![0] - 0.1], [side * (hw + 0.004), h * 0.72, p[2]![0] - 0.1], [side * (hw + 0.004), h * 0.72, p[0]![0] + 0.1]], [side, 0, 0], PAINT);
  }
  if (!wood) return;
  // Steel sheet where the wheels roll on
  for (const end of kind === "spine" || kind === "funbox" ? [1, -1] : [1]) {
    const v = p[0]![0] * end;
    const y = shapeHeight(kind, 0, (p[0]![0] + 0.4) * end);
    const l = Math.hypot(0.5, y);
    flat(s, [[-hw + 0.05, 0.012, v - end * 0.1], [hw - 0.05, 0.012, v - end * 0.1], [hw - 0.05, y + 0.014, v + end * 0.4], [-hw + 0.05, y + 0.014, v + end * 0.4]], [0, 0.5 / l, (-y / l) * end], PLATE);
  }
}

/** Timber frame on the back and a railing on the platform of the big ramps. */
function rampBack(kind: SkateKind, parts: Part[], end: 1 | -1 = 1): void {
  const { w, d } = SKATE_SHAPES[kind];
  const h = shapeHeight(kind, 0, d / 2 - 0.5);
  const back = d / 2;
  const studs = Math.round(w / 0.8);
  for (let k = 0; k <= studs; k += 1) parts.push(box(-w / 2 + 0.06 + ((w - 0.12) * k) / studs, h / 2, (back + 0.04) * end, 0.1, h, 0.08, TIMBER));
  for (const y of [0.07, h * 0.5, h - 0.07]) parts.push(box(0, y, (back + 0.05) * end, w, 0.12, 0.06, TIMBER));
  const posts = Math.round(w / 1.6);
  for (let k = 0; k <= posts; k += 1) parts.push(cyl(-w / 2 + 0.07 + ((w - 0.14) * k) / posts, h + 0.5, (back - 0.07) * end, 0.028, 1, 0.028, STEEL));
  for (const y of [0.55, 1]) parts.push(tube(-w / 2 + 0.05, h + y, (back - 0.07) * end, w / 2 - 0.05, h + y, (back - 0.07) * end, y === 1 ? 0.036 : 0.024, y === 1 ? TOKEN : STEEL));
}

function bowlPiece(s: Solid): void {
  const field = SKATE_SHAPES.bowl.field!;
  // Places where the shape changes, measured along the axis
  const lip = Math.abs(SKATE_SHAPES.bowl.edges[0]![0]);
  const out = SKATE_SHAPES.bowl.w / 2;
  const rings = [0, 1.3, 2.6, ...Array.from({ length: 9 }, (_, i) => 2.6 + ((lip - 2.6) * (i + 1)) / 9), lip + 1.2, (lip + 1.2 + out) / 2, out];
  const N = 48;
  const at = (q: number, i: number): [number, number] => {
    const a = (i / N) * Math.PI * 2;
    const c = Math.cos(a);
    const t = Math.sin(a);
    const k = q / Math.cbrt(Math.abs(c) ** 3 + Math.abs(t) ** 3);
    return [c * k, t * k];
  };
  const normal = (q: number, mid: number, i: number): V3 => {
    const [u, v] = at(q + (mid - q) * 0.12, i);
    const e = 0.04;
    const gx = (field(u + e, v) - field(u - e, v)) / (2 * e);
    const gz = (field(u, v + e) - field(u, v - e)) / (2 * e);
    const l = Math.hypot(gx, 1, gz);
    return [-gx / l, 1 / l, -gz / l];
  };
  for (let r = 1; r < rings.length; r += 1) {
    const a = rings[r - 1]!;
    const b = rings[r]!;
    const mid = (a + b) / 2;
    const color = b <= 2.61 ? DECK : b <= lip - 0.5 ? DECK : b <= lip + 0.01 ? PAINT : b <= lip + 1.21 ? CONCRETE : SIDE;
    for (let i = 0; i < N; i += 1) {
      const p: [V3, V3, V3, V3] = [[a, i], [b, i], [b, i + 1], [a, i + 1]].map(([q, k]): V3 => { const [u, v] = at(q!, k!); return [u, q! >= out ? 0 : field(u * 0.9999, v * 0.9999), v]; }) as [V3, V3, V3, V3];
      quad(s, p, [normal(a, mid, i), normal(b, mid, i), normal(b, mid, i + 1), normal(a, mid, i + 1)], color);
    }
  }
}

function pyramidPiece(s: Solid, parts: Part[]): void {
  const [o, i, h] = [4, 1.3, 1.1];
  const l = Math.hypot(h, o - i);
  for (let k = 0; k < 4; k += 1) {
    const c = Math.round(Math.cos((k * Math.PI) / 2));
    const t = Math.round(Math.sin((k * Math.PI) / 2));
    const turn = (u: number, y: number, v: number): V3 => [u * c + v * t, y, -u * t + v * c];
    flat(s, [turn(-o, 0, o), turn(o, 0, o), turn(i, h, i), turn(-i, h, i)], turn(0, (o - i) / l, h / l), k % 2 ? DECK : CONCRETE);
  }
  flat(s, [[-i, h, -i], [i, h, -i], [i, h, i], [-i, h, i]], [0, 1, 0], PAINT);
  for (const a of [-1, 1]) for (const b of [-1, 1]) parts.push(tube(a * o, -0.02, b * o, a * i, h - 0.02, b * i, 0.04, PLATE));
}

const kits = new Map<SkateKind, Solid>();

function pieceSolid(kind: SkateKind): Solid {
  const known = kits.get(kind);
  if (known) return known;
  const s = solid();
  const shape = SKATE_SHAPES[kind];
  const parts: Part[] = [];
  if (shape.dirt) {
    if (kind === "dirtgate") gateParts(parts);
    else dirtPiece(s, kind, parts);
    addParts(s, parts, TOKEN);
    kits.set(kind, s);
    return s;
  }
  if (kind === "bowl") bowlPiece(s);
  else if (kind === "pyramid") pyramidPiece(s, parts);
  else if (kind === "bench") {
    for (const v of [-0.85, 0.85]) for (const u of [-1, 1]) parts.push(tube(u * 0.2, 0, v, u * 0.12, 0.4, v, 0.03, STEEL), tube(-0.2, 0.39, v, 0.2, 0.39, v, 0.026, STEEL));
    for (const u of [-0.19, 0, 0.19]) parts.push(box(u, 0.43, 0, 0.17, 0.06, 2.4, TOKEN));
  } else if (shape.profile) profilePiece(s, kind);
  if (shape.railing) rampBack(kind, parts);
  if (shape.twoEnds) rampBack(kind, parts, -1);
  if (kind === "kicker") for (const u of [-1, 0, 1]) parts.push(box(u * (shape.w / 2 - 0.07), shapeHeight(kind, 0, 1.19) / 2, 1.23, 0.1, shapeHeight(kind, 0, 1.19), 0.06, TIMBER));
  // Coping, rails and steel corners
  const radius = shape.bars ? 0.045 : kind === "ledge" ? 0.035 : 0.055;
  if (kind !== "bench") for (const [u0, y0, v0, u1, y1, v1] of shape.edges) parts.push(tube(u0, y0 - radius * 0.6, v0, u1, y1 - radius * 0.6, v1, radius, shape.bars ? TOKEN : STEEL));
  if (shape.bars) {
    const first = shape.edges[0]!;
    const last = shape.edges[shape.edges.length - 1]!;
    const from = first[2];
    const to = last[5];
    for (const v of kind === "stairs" ? [from + 0.12, to - 0.12] : [from + 0.4, (from + to) / 2, to - 0.4]) {
      const edge = shape.edges.find((e) => v >= e[2] && v <= e[5]) ?? last;
      const y = edge[1] + ((edge[4] - edge[1]) * (v - edge[2])) / (edge[5] - edge[2]);
      const ground = Math.max(0, shapeHeight(kind, 0, v));
      parts.push(cyl(0, (y + ground) / 2, v, 0.035, y - ground, 0.035, STEEL), box(0, ground + 0.02, v, 0.34, 0.03, 0.2, STEEL), ...[-0.13, 0.13].map((u) => cyl(u, ground + 0.045, v, 0.022, 0.03, 0.026, PLATE)));
    }
  }
  addParts(s, parts, TOKEN);
  kits.set(kind, s);
  return s;
}

const EARTH = [0x9c6b41, 0x98683f, 0xa06f44, 0x9a6a40] as const;
const SLOPE = 0x8a5d38;
const RUT = 0x855a36;

/** A heap: the ridden height in the middle, sides that slope off to the ground. */
function dirtPiece(s: Solid, kind: SkateKind, parts: Part[]): void {
  const shape = SKATE_SHAPES[kind];
  const [hw, hd] = [shape.w / 2, shape.d / 2];
  const height = (u: number, v: number): number => Math.max(0.02, shapeHeight(kind, Math.max(-hw + 1e-3, Math.min(hw - 1e-3, u)), Math.max(-hd + 1e-3, Math.min(hd - 1e-3, v))));
  const normal = (u: number, v: number): V3 => {
    const e = 0.12;
    const dx = (height(u - e, v) - height(u + e, v)) / (2 * e);
    const dz = (height(u, v - e) - height(u, v + e)) / (2 * e);
    const l = Math.hypot(dx, 1, dz);
    return [dx / l, 1 / l, dz / l];
  };
  /** How far the foot of a side lies out, a bit uneven like shovelled. */
  const foot = (y: number, at: number): number => (y - 0.02) * (0.72 + 0.14 * Math.sin(at * 2.7) + 0.08 * Math.sin(at * 6.1 + 1));
  if (shape.field) {
    // The banked corner: rings around its inner corner
    const at = (r: number, a: number): V3 => {
      const [u, v] = [-hw + Math.sin(a) * r, -hd + Math.cos(a) * r];
      return [u, height(u, v), v];
    };
    const rings = [3.2, 3.8, 4.4, 5, 5.6, 6.2, 6.8, 7.3, 7.7, 8, 8.4, 8.7, hw * 2 - 0.02];
    const steps = 14;
    const turn = (k: number): number => 0.002 + (k / steps) * (Math.PI / 2 - 0.004);
    for (let i = 1; i < rings.length; i += 1) {
      for (let k = 1; k <= steps; k += 1) {
        const q: [V3, V3, V3, V3] = [at(rings[i - 1]!, turn(k - 1)), at(rings[i]!, turn(k - 1)), at(rings[i]!, turn(k)), at(rings[i - 1]!, turn(k))];
        quad(s, q, q.map(([u, , v]) => normal(u, v)) as [V3, V3, V3, V3], i === 6 || i === 4 ? RUT : EARTH[(i * 3 + k) % 4]!);
      }
      for (const end of [0, 1]) {
        const [p, q] = [at(rings[i - 1]!, turn(end * steps)), at(rings[i]!, turn(end * steps))];
        const out = (n: V3): V3 => (end ? [n[0], 0, n[2] - foot(n[1], n[0])] : [n[0] - foot(n[1], n[2]), 0, n[2]]);
        const n: V3 = end ? [0, 0.6, -0.8] : [-0.8, 0.6, 0];
        flat(s, [p, q, out(q), out(p)], n, SLOPE);
      }
    }
  } else {
    const list = shape.profile!.map(([v]) => v);
    for (let v = -hd; v <= hd; v += 0.6) list.push(v);
    const vs = list.sort((a, b) => a - b).filter((v, i) => i === 0 || v - list[i - 1]! > 0.02);
    const us = [-hw, -1.15, -0.4, 0.4, 1.15, hw];
    for (let k = 1; k < vs.length; k += 1) {
      const [v0, v1] = [vs[k - 1]!, vs[k]!];
      for (let i = 1; i < us.length; i += 1) {
        const [u0, u1] = [us[i - 1]!, us[i]!];
        quad(s, [[u0, height(u0, v0), v0], [u1, height(u1, v0), v0], [u1, height(u1, v1), v1], [u0, height(u0, v1), v1]], [normal(u0, v0), normal(u1, v0), normal(u1, v1), normal(u0, v1)], i === 2 || i === 4 ? RUT : EARTH[(i * 3 + k) % 4]!);
      }
      for (const side of [-1, 1]) {
        const [y0, y1] = [height(side * hw, v0), height(side * hw, v1)];
        flat(s, [[side * hw, y0, v0], [side * hw, y1, v1], [side * (hw + 0.08 + foot(y1, v1 + side)), 0, v1], [side * (hw + 0.08 + foot(y0, v0 + side)), 0, v0]], [side * 0.8, 0.6, 0], SLOPE);
      }
    }
  }
  // Flags in the colour of the piece show from afar where it goes up
  const flag = (u: number, v: number): void => {
    const y = height(u, v);
    parts.push(cyl(u, y + 0.6, v, 0.025, 1.2, 0.03, STYLE.cream), box(u, y + 1.02, v + 0.2, 0.02, 0.3, 0.4, TOKEN));
  };
  if (kind === "dirtberm") for (const a of [0.25, 0.75, 1.3]) flag(-hw + Math.sin(a) * 8.2, -hd + Math.cos(a) * 8.2);
  else {
    const p = shape.profile!;
    const top = Math.max(...p.map(([, y]) => y));
    const lip = p.find(([, y]) => y > top - 1e-6)![0];
    for (const side of [-1, 1]) flag(side * (hw + 0.1), lip);
  }
}

/** Arch over start and finish, with bales of straw at its feet. */
function gateParts(parts: Part[]): void {
  for (const side of [-1, 1]) {
    parts.push(cyl(side * 2.9, 2.1, 0, 0.09, 4.2, 0.11, STYLE.plum), cyl(side * 2.9, 0.06, 0, 0.3, 0.12, 0.34, STYLE.plum));
    for (const [v, y] of [[-0.42, 0.24], [0.42, 0.24], [0, 0.7]] as const) parts.push(box(side * 2.9 - side * 0.12, y, v, 0.5, 0.44, 0.8, y > 0.5 ? 0xe8c568 : 0xdcb655), box(side * 2.9 - side * 0.12, y, v, 0.515, 0.05, 0.815, 0xa87a35));
  }
  parts.push(box(0, 3.85, 0, 6, 0.95, 0.12, TOKEN));
  for (const z of [-0.075, 0.075]) for (let i = 0; i < 20; i += 1) for (let row = 0; row < 2; row += 1) parts.push(box(-2.85 + i * 0.3, 3.5 + row * 0.7, z, 0.3, 0.15, 0.02, (i + row) % 2 ? STYLE.cream : STYLE.plum));
}

function join(list: { s: Solid; color: number; sin: number; cos: number; x: number; y: number; z: number }[]): THREE.BufferGeometry {
  const n = list.reduce((sum, e) => sum + e.s.position.length, 0);
  const position = new Float32Array(n);
  const normal = new Float32Array(n);
  const color = new Float32Array(n);
  const index: number[] = [];
  let at = 0;
  for (const { s, color: paint, sin, cos, x, y, z } of list) {
    const [r, g, b] = rgb(paint);
    for (let i = 0; i < s.position.length; i += 3) {
      const o = at + i;
      position[o] = x + s.position[i]! * cos + s.position[i + 2]! * sin;
      position[o + 1] = y + s.position[i + 1]!;
      position[o + 2] = z - s.position[i]! * sin + s.position[i + 2]! * cos;
      normal[o] = s.normal[i]! * cos + s.normal[i + 2]! * sin;
      normal[o + 1] = s.normal[i + 1]!;
      normal[o + 2] = -s.normal[i]! * sin + s.normal[i + 2]! * cos;
      const own = s.color[i]! >= 0;
      color[o] = own ? s.color[i]! : r;
      color[o + 1] = own ? s.color[i + 1]! : g;
      color[o + 2] = own ? s.color[i + 2]! : b;
    }
    for (const i of s.index) index.push(i + at / 3);
    at += s.position.length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("aWindow", new THREE.BufferAttribute(new Float32Array(n / 3), 1));
  geometry.setIndex(index);
  return geometry;
}

/** One piece in its colour, middle at the origin. */
export const pieceGeometry = (kind: SkateKind, paint: number): THREE.BufferGeometry => rampGeometry(kind, SKATE_PAINTS[paint]?.hex ?? SKATE_PAINTS[0].hex);
/** The same in any colour. */
export const rampGeometry = (kind: SkateKind, color: number): THREE.BufferGeometry =>
  join([{ s: pieceSolid(kind), color, sin: 0, cos: 1, x: 0, y: 0, z: 0 }]);

/** Slab, light masts and sign; the sides reach down to the lowest ground. */
function slabSolid(depth: number, { x0, z0, x1, z1 }: SkateBounds): Solid {
  const s = solid();
  flat(s, [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], [0, 1, 0], CONCRETE);
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const [ex, ez] = [nx > 0 ? x1 : x0, nz > 0 ? z1 : z0];
    const a: V3 = nx ? [ex, 0, z0] : [x0, 0, ez];
    const b: V3 = nx ? [ex, 0, z1] : [x1, 0, ez];
    flat(s, [a, b, [b[0], -depth, b[2]], [a[0], -depth, a[2]]], [nx, 0, nz], SIDE);
  }
  const line = (ax: number, az: number, bx: number, bz: number, color: number, y = 0.008): void => flat(s, [[ax, y, az], [bx, y, az], [bx, y, bz], [ax, y, bz]], [0, 1, 0], color);
  for (let x = x0 + 5; x < x1; x += 5) line(x - 0.03, z0, x + 0.03, z1, JOINT);
  for (let z = z0 + 5; z < z1; z += 5) line(x0, z - 0.03, x1, z + 0.03, JOINT);
  // Painted border and two broad diagonal strokes like on a sports court
  for (const x of [x0 + 0.32, x1 - 0.32]) line(x - 0.11, z0 + 0.2, x + 0.11, z1 - 0.2, STYLE.yellow, 0.012);
  for (const z of [z0 + 0.32, z1 - 0.32]) line(x0 + 0.2, z - 0.11, x1 - 0.2, z + 0.11, STYLE.yellow, 0.012);
  const mid = (z0 + z1) / 2;
  for (const [off, color] of [[-1.3, STYLE.teal], [1.3, STYLE.brick]] as const) flat(s, [[x0, 0.014, mid + off - 7], [x0, 0.014, mid + off - 5], [x1, 0.014, mid + off + 7], [x1, 0.014, mid + off + 5]], [0, 1, 0], color);
  const parts: Part[] = [];
  // A mast at each corner, on long sides one more in between
  const masts = (from: number, to: number): [number, number][] => (to - from > 50 ? [[from + 0.18, -1], [(from + to) / 2, 0], [to - 0.18, 1]] : [[from + 0.18, -1], [to - 0.18, 1]]);
  for (const [x, sx] of masts(x0, x1)) for (const [z, sz] of masts(z0, z1)) {
    if (sx === 0 && sz === 0) continue;
    parts.push(cyl(x, 3.6, z, 0.07, 7.2, 0.1, STYLE.plum), box(x - sx * 0.35, 7.2, z - sz * 0.35, 0.95, 0.16, 0.95, STYLE.plum), box(x - sx * 0.35, 7.09, z - sz * 0.35, 0.75, 0.08, 0.75, STYLE.lamp));
  }
  // On wide parks beside the mast in the middle
  const sign = (x0 + x1) / 2 + (x1 - x0 > 50 ? 7 : 0);
  parts.push(box(sign, 4.1, z0 + 0.12, 9.4, 1.5, 0.16, STYLE.plum), cyl(sign - 4.4, 2.05, z0 + 0.12, 0.08, 4.1, 0.08, STYLE.plum), cyl(sign + 4.4, 2.05, z0 + 0.12, 0.08, 4.1, 0.08, STYLE.plum));
  addParts(s, parts);
  for (const back of [false, true]) {
    const text = solid();
    addParts(text, signText("SKATEPARK", 0, 4.6, 0.1, 0.17, STYLE.cream));
    for (let i = 0; i < text.position.length; i += 3) {
      const k = back ? -1 : 1;
      s.position.push(sign + text.position[i]! * k, text.position[i + 1]!, z0 + 0.12 + text.position[i + 2]! * k);
      s.normal.push(text.normal[i]! * k, text.normal[i + 1]!, text.normal[i + 2]! * k);
      s.color.push(text.color[i]!, text.color[i + 1]!, text.color[i + 2]!);
    }
    const at = s.position.length / 3 - text.position.length / 3;
    for (const i of text.index) s.index.push(i + at);
  }
  return s;
}

/** Floating pontoon base under any street obstacle placed on water. */
const floatPontoonCache = new Map<SkateKind, Solid>();
function floatPontoonSolid(kind: SkateKind): Solid {
  const hit = floatPontoonCache.get(kind);
  if (hit) return hit;
  const { w, d } = SKATE_SHAPES[kind];
  const pw = Math.max(2.0, w + 0.5);
  const pd = Math.max(2.6, d + 0.5);
  const apart = Math.max(0.75, pw / 2 - 0.3);
  const parts: Part[] = [
    // Thin support deck right at y=0 (piece rests on top)
    box(0, -0.05, 0, pw, 0.1, pd, STYLE.plum),
  ];
  for (const s of [-1, 1]) {
    parts.push(box(s * apart, -0.24, 0, 0.44, 0.34, pd, STYLE.plum));
    for (const band of [-0.32, 0.32]) {
      parts.push(box(s * apart, -0.24, band * pd, 0.48, 0.36, 0.38, STYLE.yellow));
    }
  }
  for (const t of [-0.32, 0.32]) {
    parts.push(box(0, -0.2, t * pd, apart * 2 + 0.12, 0.12, 0.24, STYLE.cream));
  }
  const s = solid();
  addParts(s, parts);
  floatPontoonCache.set(kind, s);
  return s;
}

/** Pieces standing free in the city, in metres of the world: dry pieces follow the ground, wet pieces float on pontoons. */
export function streetGeometry(all: readonly SkatePiece[], ground: (x: number, z: number) => number, isWet?: (x: number, z: number) => boolean): THREE.BufferGeometry {
  // Wakeboard obstacles are drawn with their own models (routeLayer.ts)
  const pieces = all.filter((p) => !isWakeStreet(p.k));
  const dry = isWet ? pieces.filter((p) => !isWet(p.x, p.z)) : pieces;
  const wet = isWet ? pieces.filter((p) => isWet(p.x, p.z)) : [];
  const dryGeo = join(dry.map((p) => ({ s: pieceSolid(p.k), color: SKATE_PAINTS[p.c]!.hex, ...pieceTurn(p), x: p.x, y: 0.02, z: p.z })));
  const at = dryGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i += 1) at.setY(i, at.getY(i) + ground(at.getX(i), at.getZ(i)));
  if (wet.length === 0) return dryGeo;
  const wetItems = wet.flatMap((p) => {
    const turn = pieceTurn(p);
    return [
      { s: floatPontoonSolid(p.k), color: 0, ...turn, x: p.x, y: 0.26, z: p.z },
      { s: pieceSolid(p.k), color: SKATE_PAINTS[p.c]!.hex, ...turn, x: p.x, y: 0.26, z: p.z },
    ];
  });
  const wetGeo = join(wetItems);
  if (dry.length === 0) {
    dryGeo.dispose();
    return wetGeo;
  }
  const merged = new THREE.BufferGeometry();
  const dp = (dryGeo.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
  const wp = (wetGeo.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
  const dn = (dryGeo.getAttribute("normal") as THREE.BufferAttribute).array as Float32Array;
  const wn = (wetGeo.getAttribute("normal") as THREE.BufferAttribute).array as Float32Array;
  const dc = (dryGeo.getAttribute("color") as THREE.BufferAttribute).array as Float32Array;
  const wc = (wetGeo.getAttribute("color") as THREE.BufferAttribute).array as Float32Array;
  const di = dryGeo.getIndex()!.array;
  const wi = wetGeo.getIndex()!.array;
  const pos = new Float32Array(dp.length + wp.length);
  pos.set(dp, 0); pos.set(wp, dp.length);
  const norm = new Float32Array(dn.length + wn.length);
  norm.set(dn, 0); norm.set(wn, dn.length);
  const col = new Float32Array(dc.length + wc.length);
  col.set(dc, 0); col.set(wc, dc.length);
  const idx = new Uint32Array(di.length + wi.length);
  idx.set(di, 0);
  const vOff = dp.length / 3;
  for (let i = 0; i < wi.length; i += 1) idx[di.length + i] = wi[i]! + vOff;
  merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(col, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  dryGeo.dispose();
  wetGeo.dispose();
  return merged;
}

/** The whole park as one shape around its middle. */
export function skateparkGeometry(pieces: readonly SkatePiece[], depth: number, x = 0, z = 0, bounds: SkateBounds = skateBounds()): THREE.BufferGeometry {
  return join([
    { s: slabSolid(depth, bounds), color: 0, sin: 0, cos: 1, x, y: 0, z },
    ...pieces.map((p) => ({ s: pieceSolid(p.k), color: SKATE_PAINTS[p.c]!.hex, ...pieceTurn(p), x: x + p.x, y: 0.02, z: z + p.z })),
  ]);
}
