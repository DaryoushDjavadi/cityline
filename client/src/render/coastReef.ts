/** The fringing reef: one shallow band that grows out of the shore, bulges out to the surf breaks and comes back to land. */
import * as THREE from "three";
import { CELL_SIZE, type CityState, type SurfBreakSpot } from "../../../shared/src/index.ts";

const STEP = CELL_SIZE / 2;
/** So far beside a break the reef edge needs to reach the beach again. */
const ARM = 250;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

function hash(x: number, y: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = smooth(x - ix);
  const v = smooth(y - iy);
  const a = hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u;
  const b = hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u;
  return a * (1 - v) + b * v;
}

/** How shallow it is (0 open sea … 1 on top of the reef) and how much coral grows there. */
export function reefFloor(spot: SurfBreakSpot, x: number, z: number): { shelf: number; coral: number } {
  const dx = x - spot.originX;
  const dz = z - spot.originZ;
  const along = (dx * spot.alongDirX + dz * spot.alongDirZ) * spot.peelDir;
  const depth = dx * spot.shoreDirX + dz * spot.shoreDirZ;
  const { zoneLength: L, zoneDepth: D } = spot;
  const over = Math.max(0, Math.abs(along) - L * 0.42);
  if (over > ARM || depth < -D * 0.6 - 30 || depth > D * 0.5 + 170) return { shelf: 0, coral: 0 };
  // Same edge as the waves break on, beside the break it swings round to the land
  const ride = clamp01((along + L * 0.36) / (L * 0.76));
  const edge = -D * 0.3 + D * 0.56 * ride + (over * over) / 270 + (noise(x * 0.035 + 11, z * 0.035) - 0.5) * 22 + (noise(x * 0.11, z * 0.11 + 5) - 0.5) * 9;
  const inside = depth - edge;
  if (inside < -46) return { shelf: 0, coral: 0 };
  const rise = smooth((inside + 16) / 26);
  // In front of the crest the bottom comes up slowly out of the blue, and a wide bay gets deep again
  const slope = 0.34 * smooth((inside + 46) / 44) + 0.66 * smooth((inside + 18) / 34);
  const tail = (1 - smooth((over - ARM * 0.55) / (ARM * 0.45))) * (1 - smooth((depth - D * 0.5 - 60) / 110));
  // Behind the crest lies the lagoon: light sand, a little deeper, with single heads of coral
  const lagoon = smooth((inside - 20) / 34);
  // The crest has gaps where the water of the lagoon runs out again, but never under the breaking wave
  const gap = over > 14 ? smooth((noise(along * 0.021 + spot.originX, spot.originZ * 0.01) - 0.66) / 0.1) : 0;
  const heads = smooth((noise(x * 0.055 + 40, z * 0.055 + 9) - 0.6) / 0.16);
  return {
    shelf: slope * (1 - 0.26 * lagoon) * (1 - 0.55 * gap * (1 - lagoon)) * tail,
    coral: rise * Math.max((1 - lagoon) * (0.72 + 0.28 * noise(x * 0.08, z * 0.08)) * (1 - gap), lagoon * heads * 0.85) * tail,
  };
}

/** Metres to the nearest land for every corner of the grid (chamfer distance, two passes). */
function shoreDistance(nx: number, nz: number, wet: (gx: number, gz: number) => boolean): Float32Array {
  const d = new Float32Array(nx * nz).fill(1e6);
  for (let gz = 0; gz < nz - 1; gz += 1) {
    for (let gx = 0; gx < nx - 1; gx += 1) {
      if (wet(gx, gz)) continue;
      const i = gz * nx + gx;
      d[i] = d[i + 1] = d[i + nx] = d[i + nx + 1] = 0;
    }
  }
  const near = (i: number, j: number, step: number): void => {
    if (d[j]! + step < d[i]!) d[i] = d[j]! + step;
  };
  const slant = STEP * Math.SQRT2;
  for (let i = nx + 1; i < nx * nz - 1; i += 1) {
    near(i, i - 1, STEP);
    near(i, i - nx, STEP);
    near(i, i - nx - 1, slant);
    near(i, i - nx + 1, slant);
  }
  for (let i = nx * nz - nx - 2; i > 0; i -= 1) {
    near(i, i + 1, STEP);
    near(i, i + nx, STEP);
    near(i, i + nx + 1, slant);
    near(i, i + nx - 1, slant);
  }
  return d;
}

/** Water that is open to the sea; lakes have no corals. */
function seaCells(city: CityState): Uint8Array {
  const { width: w, height: h, terrain } = city;
  const sea = new Uint8Array(w * h);
  const todo: number[] = [];
  const add = (i: number): void => {
    if (sea[i] || terrain[i] !== 1) return;
    sea[i] = 1;
    todo.push(i);
  };
  for (let x = 0; x < w; x += 1) { add(x); add((h - 1) * w + x); }
  for (let y = 0; y < h; y += 1) { add(y * w); add(y * w + w - 1); }
  while (todo.length > 0) {
    const i = todo.pop()!;
    const x = i % w;
    if (x > 0) add(i - 1);
    if (x < w - 1) add(i + 1);
    if (i >= w) add(i - w);
    if (i < w * (h - 1)) add(i + w);
  }
  return sea;
}

/**
 * One quiet sheet just below the surface: the sand that slopes down from every shore, and the reefs on it.
 * aShelf: 0 open sea, 1 on top of the reef, up to 1.3 where one could stand. Built once per map.
 */
export function buildCoastReef(city: CityState, spots: readonly SurfBreakSpot[], y: number, material: THREE.Material): THREE.Mesh {
  const { width: w, height: h } = city;
  const sea = seaCells(city);
  const margin = 12;
  const nx = (w + margin * 2) * 2 + 1;
  const nz = (h + margin * 2) * 2 + 1;
  const x0 = -(w / 2 + margin) * CELL_SIZE;
  const z0 = -(h / 2 + margin) * CELL_SIZE;
  const shelf = new Float32Array(nx * nz);
  const coral = new Float32Array(nx * nz);
  // Steps from the shore, so the sheet fades out into the clear water at the beach
  const water = (gx: number, gz: number): boolean => {
    const cx = Math.floor(gx / 2) - margin;
    const cz = Math.floor(gz / 2) - margin;
    return cx < 0 || cz < 0 || cx >= w || cz >= h || sea[cz * w + cx] === 1;
  };
  const wet = (gx: number, gz: number): boolean => {
    const cx = Math.floor(gx / 2) - margin;
    const cz = Math.floor(gz / 2) - margin;
    return cx < 0 || cz < 0 || cx >= w || cz >= h || city.terrain[cz * w + cx] === 1;
  };
  const toLand = shoreDistance(nx, nz, wet);
  for (let gz = 0; gz < nz; gz += 1) {
    const z = z0 + gz * STEP;
    for (let gx = 0; gx < nx; gx += 1) {
      const i = gz * nx + gx;
      const x = x0 + gx * STEP;
      // Sand along the shore: wide in some places, narrow in others
      const reach = 15 + 20 * noise(x * 0.028 + 3, z * 0.028 + 8);
      const m = toLand[i]!;
      const sand = m >= reach ? 0 : 0.8 * smooth(1 - m / reach) + 0.5 * smooth(1 - m / 5);
      const sea = water(gx, gz) || water(Math.max(0, gx - 1), Math.max(0, gz - 1));
      if (sea) for (const spot of spots) {
        const f = reefFloor(spot, x, z);
        if (f.shelf > shelf[i]!) shelf[i] = f.shelf;
        if (f.coral > coral[i]!) coral[i] = f.coral;
      }
      // The sheet ends in the open sea without an edge
      const rim = smooth(Math.min(gx, gz, nx - 1 - gx, nz - 1 - gz) / 20);
      // No coral dry on the sand
      coral[i] = coral[i]! * smooth((m - 1.5) / 5) * rim;
      const a = shelf[i]!;
      // Reef and beach flow into each other
      shelf[i] = (Math.max(a, sand) + 0.18 * Math.min(a, sand) * (1 - Math.max(a, sand) / 1.3)) * rim;
    }
  }
  const at = new Int32Array(nx * nz).fill(-1);
  const pos: number[] = [];
  const S: number[] = [];
  const C: number[] = [];
  const index: number[] = [];
  const corner = (i: number): number => {
    if (at[i]! >= 0) return at[i]!;
    at[i] = S.length;
    pos.push(x0 + (i % nx) * STEP, y, z0 + Math.floor(i / nx) * STEP);
    S.push(shelf[i]!);
    C.push(coral[i]!);
    return at[i]!;
  };
  for (let gz = 0; gz < nz - 1; gz += 1) {
    for (let gx = 0; gx < nx - 1; gx += 1) {
      const i = gz * nx + gx;
      if (Math.max(shelf[i]!, shelf[i + 1]!, shelf[i + nx]!, shelf[i + nx + 1]!) < 0.02) continue;
      const [a, b, c, d] = [corner(i), corner(i + 1), corner(i + nx), corner(i + nx + 1)];
      index.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("aShelf", new THREE.BufferAttribute(new Float32Array(S), 1));
  geo.setAttribute("aReef", new THREE.BufferAttribute(new Float32Array(C), 1));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = "coast-reef";
  mesh.renderOrder = 2;
  return mesh;
}
