/**
 * What really stands in the way on foot, on a board or on a bike: the outlines come from the drawn
 * models themselves, cut at body height. Lawns, drives, runways and gaps between houses stay free.
 */
import type * as THREE from "three";
import { CELL_SIZE, type SkateLine } from "../../../shared/src/index.ts";

/** Everything lower is ground, up to the next one a walker steps over it (world units). */
const LOW = 0.2;
export const STEP_OVER = 0.5;
/** Kerbs and garden borders are rolled over, otherwise nobody gets onto a car park. */
const KERB = 0.42;
/** Leaves and awnings above the chest give way. A number that a Float32Array keeps exactly. */
export const HEAD = 1.25;
/** Of a low garden tree only the trunk counts. */
const TRUNK = 0.7;
/** Width of a square of the outline. */
const SQUARE = 0.2;

export interface SolidMesh {
  mesh: THREE.InstancedMesh;
  /** The model is drawn this much smaller than it is built. */
  scale?: number;
  trunk?: boolean;
  /** A wild tree: just its round trunk, this thick at normal size. */
  round?: number;
  /** Belongs to a building: its lot is known, even where nothing stands. */
  building?: boolean;
}

/** Edge a board can slide on, in the measures of the model. */
export type ModelEdge = readonly [ax: number, az: number, bx: number, bz: number, y: number];

/** How high the model stands on every square, HEAD where nobody gets over it; enclosed rooms count as that high. */
export interface Outline {
  x0: number;
  z0: number;
  size: number;
  cols: number;
  rows: number;
  /** World units above the foot of the model. */
  top: Float32Array;
}

export function modelOutline(geometry: THREE.BufferGeometry, scale = 1, trunk = false): Outline {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = SQUARE / scale;
  const low = LOW / scale;
  const high = (trunk ? TRUNK : HEAD) / scale;
  // One free square all around, so the flood below reaches every side
  const x0 = box.min.x - size * 1.5;
  const z0 = box.min.z - size * 1.5;
  const cols = Math.max(1, Math.ceil((box.max.x - x0) / size) + 2);
  const rows = Math.max(1, Math.ceil((box.max.z - z0) / size) + 2);
  const top = new Float32Array(cols * rows);
  const pos = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const count = index ? index.count : pos.count;
  let poly: number[] = [];
  const cut = (at: number, above: boolean): void => {
    const next: number[] = [];
    for (let i = 0; i < poly.length; i += 3) {
      const j = (i + 3) % poly.length;
      const ay = poly[i + 1]! - at;
      const by = poly[j + 1]! - at;
      const aIn = above ? ay >= 0 : ay <= 0;
      const bIn = above ? by >= 0 : by <= 0;
      if (aIn) next.push(poly[i]!, poly[i + 1]!, poly[i + 2]!);
      if (aIn !== bIn) {
        const t = ay / (ay - by);
        next.push(poly[i]! + (poly[j]! - poly[i]!) * t, at, poly[i + 2]! + (poly[j + 2]! - poly[i + 2]!) * t);
      }
    }
    poly = next;
  };
  const mark = (x: number, y: number, z: number): void => {
    const at = Math.floor((z - z0) / size) * cols + Math.floor((x - x0) / size);
    const up = y >= high - 1e-4 ? HEAD : y * scale;
    if (up > top[at]!) top[at] = up;
  };
  for (let t = 0; t + 2 < count; t += 3) {
    poly = [];
    let lowest = Infinity;
    let highest = -Infinity;
    for (let k = 0; k < 3; k += 1) {
      const v = index ? index.getX(t + k) : t + k;
      const y = pos.getY(v);
      lowest = Math.min(lowest, y);
      highest = Math.max(highest, y);
      poly.push(pos.getX(v), y, pos.getZ(v));
    }
    if (highest < low || lowest > high) continue;
    cut(low, true);
    if (poly.length >= 3) cut(high, false);
    // Walk the outline of the piece; flat pieces are filled fan by fan
    for (let i = 3; i + 5 < poly.length; i += 3) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [poly[0]!, poly[1]!, poly[2]!, poly[i]!, poly[i + 1]!, poly[i + 2]!, poly[i + 3]!, poly[i + 4]!, poly[i + 5]!];
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) / (size * 0.6)));
      for (let u = 0; u <= n; u += 1) for (let w = 0; w <= n - u; w += 1) mark(ax + ((bx - ax) * u + (cx - ax) * w) / n, ay + ((by - ay) * u + (cy - ay) * w) / n, az + ((bz - az) * u + (cz - az) * w) / n);
    }
  }
  // Whatever cannot be reached from outside is the inside of a building
  const free = new Uint8Array(cols * rows);
  const stack = [0];
  free[0] = 1;
  while (stack.length > 0) {
    const at = stack.pop()!;
    const cx = at % cols;
    for (const next of [cx > 0 ? at - 1 : -1, cx < cols - 1 ? at + 1 : -1, at - cols, at + cols]) {
      if (next < 0 || next >= free.length || free[next] || top[next]! > STEP_OVER) continue;
      free[next] = 1;
      stack.push(next);
    }
  }
  for (let i = 0; i < top.length; i += 1) if (!free[i] && top[i]! <= STEP_OVER) top[i] = HEAD;
  return { x0, z0, size, cols, rows, top };
}

/** Straight borders of level tops at board height: benches, low walls, tables, planters. */
export function modelEdges(geometry: THREE.BufferGeometry, outline: Outline): ModelEdge[] {
  const pos = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const count = index ? index.count : pos.count;
  const seen = new Map<string, { edge: ModelEdge; times: number }>();
  const name = (x: number, z: number): string => `${Math.round(x * 50)},${Math.round(z * 50)}`;
  for (let t = 0; t + 2 < count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k)) as [number, number, number];
    const y = pos.getY(a);
    if (y < 0.28 || y > 1.15 || Math.abs(pos.getY(b) - y) > 0.01 || Math.abs(pos.getY(c) - y) > 0.01) continue;
    // Looking up, not the underside
    if ((pos.getZ(b) - pos.getZ(a)) * (pos.getX(c) - pos.getX(a)) - (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a)) <= 1e-5) continue;
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const edge: ModelEdge = [pos.getX(p), pos.getZ(p), pos.getX(q), pos.getZ(q), y];
      const ends = [name(edge[0], edge[1]), name(edge[2], edge[3])].sort();
      const key = `${ends[0]}|${ends[1]}|${Math.round(y * 50)}`;
      const known = seen.get(key);
      if (known) known.times += 1;
      else seen.set(key, { edge, times: 1 });
    }
  }
  const over = (x: number, z: number): boolean => (outline.top[Math.floor((z - outline.z0) / outline.size) * outline.cols + Math.floor((x - outline.x0) / outline.size)] ?? 0) >= HEAD;
  /** Room for a rider along the edge: no wall right beside it. */
  const reachable = ([ax, az, bx, bz]: ModelEdge): boolean => {
    const len = Math.hypot(bx - ax, bz - az);
    const [sx, sz] = [-(bz - az) / len, (bx - ax) / len];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) for (const side of [-0.45, -0.2, 0, 0.2, 0.45]) {
      if (over(ax + (bx - ax) * t + sx * side, az + (bz - az) * t + sz * side)) return false;
    }
    return true;
  };
  const long = [...seen.values()].filter(({ edge, edge: [ax, az, bx, bz], times }) => times === 1 && Math.hypot(bx - ax, bz - az) >= 1.4 && reachable(edge))
    .map(({ edge }) => edge).sort((p, q) => Math.hypot(q[2] - q[0], q[3] - q[1]) - Math.hypot(p[2] - p[0], p[3] - p[1]));
  // Slats side by side are one edge, the higher one counts
  const out: ModelEdge[] = [];
  for (const edge of long) {
    const [ax, az, bx, bz, y] = edge;
    const len = Math.hypot(bx - ax, bz - az);
    const same = out.some((o) => {
      const l = Math.hypot(o[2] - o[0], o[3] - o[1]);
      const [ux, uz] = [(o[2] - o[0]) / l, (o[3] - o[1]) / l];
      if (Math.abs(((bx - ax) * ux + (bz - az) * uz) / len) < 0.98 || Math.abs(o[4] - y) > 0.35) return false;
      const [mx, mz] = [(ax + bx) / 2 - o[0], (az + bz) / 2 - o[1]];
      return Math.abs(mx * uz - mz * ux) < 0.3 && mx * ux + mz * uz > 0 && mx * ux + mz * uz < l;
    });
    if (!same) out.push(edge);
  }
  return out;
}

/** The real height of the model on the squares of its outline, for climbing. Masts and aerials are left out. */
export function modelHeights(geometry: THREE.BufferGeometry, outline: Outline): Float32Array {
  const { x0, z0, size, cols, rows } = outline;
  const raw = new Float32Array(cols * rows);
  const pos = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const count = index ? index.count : pos.count;
  for (let t = 0; t + 2 < count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k)) as [number, number, number];
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [pos.getX(a), pos.getY(a), pos.getZ(a), pos.getX(b), pos.getY(b), pos.getZ(b), pos.getX(c), pos.getY(c), pos.getZ(c)];
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) / (size * 0.6)));
    for (let u = 0; u <= n; u += 1) for (let w = 0; w <= n - u; w += 1) {
      const at = Math.floor((az + ((bz - az) * u + (cz - az) * w) / n - z0) / size) * cols + Math.floor((ax + ((bx - ax) * u + (cx - ax) * w) / n - x0) / size);
      const y = ay + ((by - ay) * u + (cy - ay) * w) / n;
      if (y > raw[at]!) raw[at] = y;
    }
  }
  const spread = (from: Float32Array, pick: (a: number, b: number) => number): Float32Array => {
    const out = from.slice();
    for (let z = 1; z < rows - 1; z += 1) for (let x = 1; x < cols - 1; x += 1) {
      const at = z * cols + x;
      let v = from[at]!;
      for (const d of [-1, 1, -cols, cols, -cols - 1, -cols + 1, cols - 1, cols + 1]) v = pick(v, from[at + d]!);
      out[at] = v;
    }
    return out;
  };
  const broad = spread(spread(raw, Math.min), Math.max);
  for (let i = 0; i < raw.length; i += 1) if (raw[i]! > 2.6) raw[i] = Math.max(broad[i]!, 0);
  return raw;
}

interface Standing {
  of: SolidMesh;
  x: number;
  y: number;
  z: number;
  /** World to model, turn and size in one: the two axes of the model. */
  xx: number;
  xz: number;
  zx: number;
  zz: number;
  /** Stretched upwards. */
  yy: number;
}

export class CitySolids {
  /** Things up to this height do not stop anybody: a walker steps over them, a skateboard rides on or against them. */
  step = STEP_OVER;
  private readonly outlines = new WeakMap<THREE.BufferGeometry, Outline>();
  private readonly edges = new WeakMap<THREE.BufferGeometry, ModelEdge[]>();
  private readonly heights = new WeakMap<THREE.BufferGeometry, Float32Array>();
  private readonly nearLines = new Map<number, SkateLine[]>();
  private readonly cells = new Map<number, Standing[]>();
  private stamp = "";
  private lookedAt = -Infinity;

  constructor(private readonly meshes: () => SolidMesh[]) {}

  /** Lists anew what stands where, only after something was drawn differently and at most twice a second. */
  private refresh(): void {
    const now = performance.now();
    if (now - this.lookedAt < 500) return;
    this.lookedAt = now;
    const meshes = this.meshes();
    let stamp = "";
    for (const { mesh } of meshes) stamp += `${mesh.count}.${mesh.instanceMatrix.version}.${mesh.geometry.id},`;
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.cells.clear();
    this.nearLines.clear();
    for (const of of meshes) {
      const { mesh } = of;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!;
      const m = mesh.instanceMatrix.array;
      const round = of.round ?? 0;
      for (let slot = 0; slot < mesh.count; slot += 1) {
        const o = slot * 16;
        const [xx, xz, zx, zz, x, z] = [m[o]!, m[o + 2]!, m[o + 8]!, m[o + 10]!, m[o + 12]!, m[o + 14]!];
        const wide = xx * xx + xz * xz;
        const deep = zx * zx + zz * zz;
        if (wide < 1e-6 || deep < 1e-6) continue;
        const entry: Standing = { of, x, y: m[o + 13]!, z, xx: xx / wide, xz: xz / wide, zx: zx / deep, zz: zz / deep, yy: m[o + 5]! };
        let [left, right, back, front] = [Infinity, -Infinity, Infinity, -Infinity];
        if (round > 0) {
          const r = round * Math.sqrt(wide);
          [left, right, back, front] = [x - r, x + r, z - r, z + r];
        } else for (const px of [box.min.x, box.max.x]) for (const pz of [box.min.z, box.max.z]) {
          const wx = x + px * xx + pz * zx;
          const wz = z + px * xz + pz * zz;
          left = Math.min(left, wx); right = Math.max(right, wx);
          back = Math.min(back, wz); front = Math.max(front, wz);
        }
        for (let cz = Math.floor(back / CELL_SIZE); cz <= Math.floor(front / CELL_SIZE); cz += 1) {
          for (let cx = Math.floor(left / CELL_SIZE); cx <= Math.floor(right / CELL_SIZE); cx += 1) {
            const key = cx * 4096 + cz;
            const list = this.cells.get(key);
            if (list) list.push(entry);
            else this.cells.set(key, [entry]);
          }
        }
      }
    }
  }

  /** True or false where the drawing decides; null on a lot nothing is known about. */
  at(x: number, z: number): boolean | null {
    this.refresh();
    const list = this.cells.get(Math.floor(x / CELL_SIZE) * 4096 + Math.floor(z / CELL_SIZE));
    if (!list) return null;
    let known = false;
    for (const { of, x: ox, z: oz, xx, xz, zx, zz } of list) {
      if (of.building) known = true;
      if (of.round) {
        // The axes are divided by their length squared, so this is the distance in sizes of the tree
        if (Math.hypot((x - ox) * xx + (z - oz) * xz, (x - ox) * zx + (z - oz) * zz) < of.round) return true;
        continue;
      }
      const outline = this.outline(of);
      const dx = x - ox;
      const dz = z - oz;
      const u = Math.floor((dx * xx + dz * xz - outline.x0) / outline.size);
      const v = Math.floor((dx * zx + dz * zz - outline.z0) / outline.size);
      if (u >= 0 && v >= 0 && u < outline.cols && v < outline.rows && outline.top[v * outline.cols + u]! > this.step) return true;
    }
    return known ? false : null;
  }

  private outline(of: SolidMesh): Outline {
    const geometry = of.mesh.geometry;
    let outline = this.outlines.get(geometry);
    if (!outline) this.outlines.set(geometry, (outline = modelOutline(geometry, of.scale, of.trunk)));
    return outline;
  }

  /** World height of the bench, wall or box at a point, -Infinity where there is none low enough to ride on. */
  topAt(x: number, z: number): number {
    this.refresh();
    let best = -Infinity;
    for (const { of, x: ox, y, z: oz, xx, xz, zx, zz } of this.cells.get(Math.floor(x / CELL_SIZE) * 4096 + Math.floor(z / CELL_SIZE)) ?? []) {
      if (of.round) continue;
      const outline = this.outline(of);
      const dx = x - ox;
      const dz = z - oz;
      const u = Math.floor((dx * xx + dz * xz - outline.x0) / outline.size);
      const v = Math.floor((dx * zx + dz * zz - outline.z0) / outline.size);
      if (u < 0 || v < 0 || u >= outline.cols || v >= outline.rows) continue;
      const top = outline.top[v * outline.cols + u]!;
      if (top > KERB && top < HEAD) best = Math.max(best, y + top);
    }
    return best;
  }

  /** World height of whatever stands at a point, roofs included, -Infinity where nothing does. */
  roofAt(x: number, z: number): number {
    this.refresh();
    let best = -Infinity;
    for (const { of, x: ox, y, z: oz, xx, xz, zx, zz, yy } of this.cells.get(Math.floor(x / CELL_SIZE) * 4096 + Math.floor(z / CELL_SIZE)) ?? []) {
      if (of.round || of.trunk) continue;
      const outline = this.outline(of);
      const dx = x - ox;
      const dz = z - oz;
      const u = Math.floor((dx * xx + dz * xz - outline.x0) / outline.size);
      const v = Math.floor((dx * zx + dz * zz - outline.z0) / outline.size);
      if (u < 0 || v < 0 || u >= outline.cols || v >= outline.rows) continue;
      let heights = this.heights.get(of.mesh.geometry);
      if (!heights) this.heights.set(of.mesh.geometry, (heights = modelHeights(of.mesh.geometry, outline)));
      const top = heights[v * outline.cols + u]! * yy;
      if (top > KERB) best = Math.max(best, y + top);
    }
    return best;
  }

  /** Edges to grind around a point: its own cell and the eight next to it. */
  linesNear(x: number, z: number): SkateLine[] {
    this.refresh();
    const [cx, cz] = [Math.floor(x / CELL_SIZE), Math.floor(z / CELL_SIZE)];
    const key = cx * 4096 + cz;
    let lines = this.nearLines.get(key);
    if (lines) return lines;
    lines = [];
    const done = new Set<Standing>();
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) {
      for (const at of this.cells.get((cx + i) * 4096 + cz + j) ?? []) {
        if (at.of.round || at.of.trunk || done.has(at)) continue;
        done.add(at);
        const geometry = at.of.mesh.geometry;
        let edges = this.edges.get(geometry);
        if (!edges) this.edges.set(geometry, (edges = modelEdges(geometry, this.outline(at.of))));
        // Back from the divided axes to the drawn ones
        const wide = at.xx * at.xx + at.xz * at.xz;
        const deep = at.zx * at.zx + at.zz * at.zz;
        const out = (px: number, pz: number): [number, number] => [at.x + (px * at.xx) / wide + (pz * at.zx) / deep, at.z + (px * at.xz) / wide + (pz * at.zz) / deep];
        for (const [ax, az, bx, bz, y] of edges) {
          const a = out(ax, az);
          const b = out(bx, bz);
          lines.push({ ax: a[0], ay: at.y + y, az: a[1], bx: b[0], by: at.y + y, bz: b[1], m: "stone" });
        }
      }
    }
    this.nearLines.set(key, lines);
    return lines;
  }
}
