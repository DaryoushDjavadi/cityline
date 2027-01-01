/**
 * Trampelpfade: a trodden strip that winds through the grass and lies exactly on the ground. Every cell carries a small
 * grid that only knows how far it is to the middle of the path; the ragged edge, the worn middle and the crumbs are
 * drawn per pixel. Stones and tufts stand at the edge, log steps on steep ground, a signpost where three ways meet.
 * Set again only when paths or the ground changed.
 */
import * as THREE from "three";
import { CELL_SIZE, cellToWorld, isBridge, isDirt, isWater, type CityState } from "../../../shared/src/index.ts";
import { box, compose, type Part } from "./models.ts";
import { openQuarters, roadCellCorners, roadSurfaceAt } from "./roadTiles.ts";
import { seasonCaps } from "./seasonLook.ts";

const DIV = 12;
const HALF = CELL_SIZE / 2;
/** From the middle to the edge, in metres. */
export const PATH_HALF = 1.55;
const REACH = PATH_HALF + 1.3;
const SIDES = [[1, 0, -1, 0], [2, 1, 0, 1], [4, 0, 1, 2], [8, -1, 0, 3]] as const;

/** Number between 0 and 1, always the same for the same place. */
const roll = (a: number, b: number, salt: number): number => {
  const s = Math.sin(a * 127.1 + b * 311.7 + salt * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

type Point = [number, number];

/** Middle line of the path in one cell, in metres from the middle of the cell. Neighbours meet at the same spot of the shared edge. */
export function pathLines(x: number, y: number, mask: number): Point[][] {
  const gates: Point[] = [];
  for (const [bit, dx, dz] of SIDES) {
    if (!(mask & bit)) continue;
    const shift = (dx ? roll(dx > 0 ? x : x - 1, y, 3) : roll(x, dz > 0 ? y : y - 1, 7)) * 1.8 - 0.9;
    gates.push(dx ? [dx * HALF, shift] : [shift, dz * HALF]);
  }
  const mid: Point = [(roll(x, y, 11) - 0.5) * 1.5, (roll(x, y, 13) - 0.5) * 1.5];
  if (gates.length === 0) return [[[mid[0] - 1, mid[1]], [mid[0] + 1, mid[1]]]];
  const line = (a: Point, c: Point, b: Point): Point[] => Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  });
  if (gates.length === 1) return [[gates[0]!, mid]];
  if (gates.length === 2) return [line(gates[0]!, mid, gates[1]!)];
  return gates.map((gate) => line(gate, [(gate[0] + mid[0]) / 2, (gate[1] + mid[1]) / 2], mid));
}

/** Distance from a spot of the cell to the nearest middle line. */
export function pathDistance(lines: readonly Point[][], px: number, pz: number): number {
  let best = Infinity;
  for (const line of lines) for (let i = 1; i < line.length; i += 1) {
    const [ax, az] = line[i - 1]!;
    const [bx, bz] = line[i]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(px - ax - dx * t, pz - az - dz * t));
  }
  return best;
}

function groundMaterial(): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aOff;\nvarying float vOff;\nvarying vec2 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvOff = aOff;\nvSpot = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying float vOff;
varying vec2 vSpot;
float pathHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float pathNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pathHash(i), pathHash(i + vec2(1.0, 0.0)), f.x), mix(pathHash(i + vec2(0.0, 1.0)), pathHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
  float big = pathNoise(vSpot * 0.85);
  float small = pathNoise(vSpot * 2.7 + 17.0);
  float off = vOff + (big - 0.5) * 0.95 + (small - 0.5) * 0.4;
  if (off > ${PATH_HALF.toFixed(2)}) discard;
  // Seen from high up the crumbs would only flicker
  float near = 1.0 - smoothstep(0.06, 0.3, fwidth(vSpot.x) + fwidth(vSpot.y));
  vec3 rim = vec3(0.235, 0.135, 0.07);
  vec3 earth = vec3(0.43, 0.27, 0.145);
  vec3 worn = vec3(0.63, 0.45, 0.27);
  vec3 c = mix(rim, earth, step(off, ${(PATH_HALF - 0.24).toFixed(2)}));
  c = mix(c, worn, smoothstep(0.95, 0.5, off + (small - 0.5) * 0.5));
  c *= 0.93 + big * 0.14;
  float crumb = pathHash(floor(vSpot * 5.5) + 3.0);
  vec2 inside = fract(vSpot * 5.5) - 0.5;
  float dot1 = step(length(inside), 0.16 + crumb * 0.2) * near;
  c = mix(c, vec3(0.72, 0.6, 0.45), dot1 * step(0.94, crumb) * 0.85);
  c = mix(c, vec3(0.27, 0.16, 0.085), dot1 * step(crumb, 0.06) * 0.6);
  diffuseColor.rgb = c;
}`);
  };
  return seasonCaps(material, "dirt-path");
}

const stone = (): THREE.BufferGeometry => compose([
  { shape: "sphere", x: 0, y: 0.07, z: 0, sx: 0.27, sy: 0.17, sz: 0.2, color: 0xa9a196 },
  { shape: "sphere", x: 0.3, y: 0.04, z: 0.12, sx: 0.13, sy: 0.1, sz: 0.11, color: 0x8f877c },
]);

const tuft = (): THREE.BufferGeometry => {
  const parts: Part[] = [];
  for (let i = 0; i < 6; i += 1) {
    const a = i * 1.05;
    const long = 0.42 + (i % 3) * 0.13;
    parts.push({ shape: "cone", x: Math.cos(a) * 0.13, y: long / 2 - 0.03, z: Math.sin(a) * 0.13, sx: 0.07, sy: long, sz: 0.07, rx: Math.sin(a) * 0.45, rz: -Math.cos(a) * 0.45, color: i % 2 ? 0x7fae4e : 0x5f9440 });
  }
  return compose(parts);
};

const step = (): THREE.BufferGeometry => compose([
  { shape: "cyl", x: 0, y: 0.04, z: 0, sx: 0.15, sy: 2.5, sz: 0.15, rz: Math.PI / 2, color: 0x8a5d38 },
  { shape: "cyl", x: 0, y: 0.04, z: 0, sx: 0.12, sy: 2.54, sz: 0.12, rz: Math.PI / 2, color: 0xd9b783 },
  box(-1, 0.06, 0.18, 0.11, 0.42, 0.11, 0x6e4a2e),
  box(1, 0.06, 0.18, 0.11, 0.42, 0.11, 0x6e4a2e),
]);

const signpost = (): THREE.BufferGeometry => compose([
  { shape: "cyl", x: 0, y: 1.05, z: 0, sx: 0.09, sy: 2.2, sz: 0.09, color: 0x7a5232 },
  { shape: "cone", x: 0, y: 2.24, z: 0, sx: 0.15, sy: 0.2, sz: 0.15, color: 0xc8432c },
  box(0.42, 1.83, 0, 1.0, 0.26, 0.08, 0xe9c48c),
  box(0.95, 1.83, 0, 0.18, 0.18, 0.075, 0xe9c48c, { rz: Math.PI / 4 }),
  box(0.06, 1.48, 0.36, 0.08, 0.24, 0.9, 0xd9ab6c),
  box(0.06, 1.48, 0.82, 0.075, 0.17, 0.17, 0xd9ab6c, { rx: Math.PI / 4 }),
  box(0.42, 1.83, 0.045, 0.62, 0.05, 0.02, 0x6e4a2e),
  { shape: "sphere", x: 0, y: 0.04, z: 0, sx: 0.28, sy: 0.14, sz: 0.25, color: 0x9a9186 },
]);

export class DirtPathLayer {
  readonly group = new THREE.Group();
  private readonly ground: THREE.Mesh;
  private readonly props: Record<"stone" | "tuft" | "step" | "sign", THREE.InstancedMesh>;
  private readonly dummy = new THREE.Object3D();
  private stamp = "";
  private revision = -1;
  private own = 0;

  constructor() {
    this.ground = new THREE.Mesh(new THREE.BufferGeometry(), groundMaterial());
    this.ground.receiveShadow = true;
    this.ground.visible = false;
    this.group.add(this.ground);
    const material = seasonCaps(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 }), "dirt-props");
    const make = (geometry: THREE.BufferGeometry, shadow: boolean): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geometry, material, 64);
      mesh.count = 0;
      mesh.receiveShadow = true;
      mesh.castShadow = shadow;
      this.group.add(mesh);
      return mesh;
    };
    this.props = { stone: make(stone(), false), tuft: make(tuft(), false), step: make(step(), false), sign: make(signpost(), true) };
  }

  /** `built` changes when streets or the ground did. */
  sync(city: CityState, built: string): void {
    if (built === this.stamp && city.revision === this.revision) return;
    this.revision = city.revision;
    const cells: number[] = [];
    let own = 17;
    for (let i = 0; i < city.roads.length; i += 1) {
      if (!isDirt(city, i) || isBridge(city, i) || isWater(city, i)) continue;
      cells.push(i);
      own = (Math.imul(own, 31) + i * 257 + city.roads[i]!) | 0;
    }
    // The paths look at their own cells as well: a new one never stays invisible
    if (built === this.stamp && own === this.own) return;
    this.stamp = built;
    this.own = own;
    const spots: Record<keyof DirtPathLayer["props"], THREE.Matrix4[]> = { stone: [], tuft: [], step: [], sign: [] };
    const pos: number[] = [];
    const off: number[] = [];
    const index: number[] = [];
    for (const cell of cells) this.lay(city, cell, pos, off, index, spots);

    this.ground.visible = cells.length > 0;
    this.ground.geometry.dispose();
    const geometry = new THREE.BufferGeometry();
    if (cells.length > 0) {
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geometry.setAttribute("aOff", new THREE.Float32BufferAttribute(off, 1));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
    }
    this.ground.geometry = geometry;
    for (const key of Object.keys(spots) as (keyof typeof spots)[]) this.fill(key, spots[key]);
  }

  private fill(key: keyof DirtPathLayer["props"], spots: readonly THREE.Matrix4[]): void {
    const mesh = this.props[key];
    if (mesh.instanceMatrix.count < spots.length) {
      mesh.dispose();
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(Math.ceil(spots.length * 1.5) * 16), 16);
    }
    spots.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.count = spots.length;
    mesh.visible = spots.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = null;
  }

  private lay(city: CityState, cell: number, pos: number[], off: number[], index: number[], spots: Record<keyof DirtPathLayer["props"], THREE.Matrix4[]>): void {
    const x = cell % city.width;
    const y = Math.floor(cell / city.width);
    const mid = cellToWorld(city, x, y);
    const corners = roadCellCorners(city, x, y);
    const mask = city.roads[cell]! & 0b1111;
    const lines = pathLines(x, y, mask);
    const height = (px: number, pz: number): number => roadSurfaceAt(corners, px, pz);
    // Paths side by side grow together to one trodden place
    const open = openQuarters(city, x, y);
    const distance = (px: number, pz: number): number => {
      let best = pathDistance(lines, px, pz);
      for (const [bit, sx, sz] of [[1, 1, -1], [2, 1, 1], [4, -1, 1], [8, -1, -1]] as const) if (open & bit) best = Math.min(best, Math.hypot(Math.max(0, -px * sx), Math.max(0, -pz * sz)));
      return best;
    };

    const row = DIV + 1;
    const far = new Float32Array(row * row);
    for (let iz = 0; iz <= DIV; iz += 1) for (let ix = 0; ix <= DIV; ix += 1) far[iz * row + ix] = distance((ix / DIV - 0.5) * CELL_SIZE, (iz / DIV - 0.5) * CELL_SIZE);
    const slot = new Int32Array(row * row).fill(-1);
    const corner = (k: number): number => {
      if (slot[k]! < 0) {
        const px = ((k % row) / DIV - 0.5) * CELL_SIZE;
        const pz = (Math.floor(k / row) / DIV - 0.5) * CELL_SIZE;
        slot[k] = pos.length / 3;
        pos.push(mid.x + px, height(px, pz) + 0.05, mid.z + pz);
        off.push(far[k]!);
      }
      return slot[k]!;
    };
    for (let iz = 0; iz < DIV; iz += 1) for (let ix = 0; ix < DIV; ix += 1) {
      const a = iz * row + ix;
      if (Math.min(far[a]!, far[a + 1]!, far[a + row]!, far[a + row + 1]!) > REACH) continue;
      // Split like the ground below, so nothing pokes through on slopes
      const [nw, ne, sw, se] = [corner(a), corner(a + 1), corner(a + row), corner(a + row + 1)];
      index.push(nw, se, ne, nw, sw, se);
    }

    const put = (key: keyof DirtPathLayer["props"], px: number, pz: number, turn: number, size: number, lift = 0): void => {
      this.dummy.position.set(mid.x + px, height(px, pz) + lift, mid.z + pz);
      this.dummy.rotation.set(0, turn, 0);
      this.dummy.scale.setScalar(size);
      this.dummy.updateMatrix();
      spots[key].push(this.dummy.matrix.clone());
    };
    for (let i = 0; i < 16; i += 1) {
      const px = (roll(cell, i, 21) - 0.5) * 9.4;
      const pz = (roll(cell, i, 23) - 0.5) * 9.4;
      const d = distance(px, pz);
      if (d < PATH_HALF + 0.1 || d > PATH_HALF + 1.1) continue;
      const kind = roll(cell, i, 29);
      put(kind < 0.3 ? "stone" : "tuft", px, pz, kind * 40, 0.75 + roll(cell, i, 31) * 0.65);
    }
    for (const line of lines) {
      for (let i = 1; i < line.length; i += 2) {
        const [ax, az] = line[i - 1]!;
        const [bx, bz] = line[i]!;
        const long = Math.hypot(bx - ax, bz - az);
        const rise = height(bx, bz) - height(ax, az);
        if (long < 0.3 || Math.abs(rise) / long < 0.24) continue;
        put("step", (ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az) + (rise > 0 ? Math.PI : 0), 0.95 + roll(cell, i, 37) * 0.12, 0.06);
      }
    }
    if (lines.length >= 3) {
      // In the grass between two ways
      for (const [px, pz] of [[2.7, 2.7], [-2.7, 2.7], [-2.7, -2.7], [2.7, -2.7]] as const) {
        if (distance(px, pz) < PATH_HALF + 0.35) continue;
        put("sign", px, pz, Math.floor(roll(cell, 1, 41) * 4) * (Math.PI / 2), 1);
        break;
      }
    }
  }
}
