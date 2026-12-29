/**
 * What really stands in the way on foot, on a board or on a bike: the outlines come from the drawn
 * models themselves, cut at body height. Lawns, drives, runways and gaps between houses stay free.
 */
import type * as THREE from "three";
import { CELL_SIZE } from "../../../shared/src/index.ts";

/** Lower things are stepped over, higher ones passed below (world units). */
const STEP_OVER = 0.5;
/** Leaves and awnings above the chest give way. */
const HEAD = 1.3;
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

/** Squares of a model that are solid between two heights; enclosed rooms count as solid. */
export interface Outline {
  x0: number;
  z0: number;
  size: number;
  cols: number;
  rows: number;
  solid: Uint8Array;
}

export function modelOutline(geometry: THREE.BufferGeometry, scale = 1, trunk = false): Outline {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = SQUARE / scale;
  const low = STEP_OVER / scale;
  const high = (trunk ? TRUNK : HEAD) / scale;
  // One free square all around, so the flood below reaches every side
  const x0 = box.min.x - size * 1.5;
  const z0 = box.min.z - size * 1.5;
  const cols = Math.max(1, Math.ceil((box.max.x - x0) / size) + 2);
  const rows = Math.max(1, Math.ceil((box.max.z - z0) / size) + 2);
  const solid = new Uint8Array(cols * rows);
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
  const mark = (x: number, z: number): void => {
    solid[Math.floor((z - z0) / size) * cols + Math.floor((x - x0) / size)] = 1;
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
      const [ax, az, bx, bz, cx, cz] = [poly[0]!, poly[2]!, poly[i]!, poly[i + 2]!, poly[i + 3]!, poly[i + 5]!];
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) / (size * 0.6)));
      for (let u = 0; u <= n; u += 1) for (let w = 0; w <= n - u; w += 1) mark(ax + ((bx - ax) * u + (cx - ax) * w) / n, az + ((bz - az) * u + (cz - az) * w) / n);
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
      if (next < 0 || next >= free.length || free[next] || solid[next]) continue;
      free[next] = 1;
      stack.push(next);
    }
  }
  for (let i = 0; i < solid.length; i += 1) solid[i] = free[i] ? 0 : 1;
  return { x0, z0, size, cols, rows, solid };
}

interface Standing {
  of: SolidMesh;
  x: number;
  z: number;
  /** World to model, turn and size in one: the two axes of the model. */
  xx: number;
  xz: number;
  zx: number;
  zz: number;
}

export class CitySolids {
  private readonly outlines = new WeakMap<THREE.BufferGeometry, Outline>();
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
        const entry: Standing = { of, x, z, xx: xx / wide, xz: xz / wide, zx: zx / deep, zz: zz / deep };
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
      const geometry = of.mesh.geometry;
      let outline = this.outlines.get(geometry);
      if (!outline) this.outlines.set(geometry, (outline = modelOutline(geometry, of.scale, of.trunk)));
      const dx = x - ox;
      const dz = z - oz;
      const u = Math.floor((dx * xx + dz * xz - outline.x0) / outline.size);
      const v = Math.floor((dx * zx + dz * zz - outline.z0) / outline.size);
      if (u >= 0 && v >= 0 && u < outline.cols && v < outline.rows && outline.solid[v * outline.cols + u]) return true;
    }
    return known ? false : null;
  }
}
