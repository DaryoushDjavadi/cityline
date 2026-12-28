/**
 * What neighbours make of the empty lawns between their houses: allotments, picnic meadows, playgrounds, orchards
 * with a washing line, a small football pitch, a table-tennis corner. Nothing the player has to care for:
 * whoever builds there simply replaces it. Laid out again only when something was built (`sync`).
 */
import * as THREE from "three";
import { CELL_SIZE, ServiceKind, Zone, cellCoords, cellToWorld, isBeach, isRoad, isWater, sampleLiveTerrainHeight, type CityState } from "../../../shared/src/index.ts";
import { snowLineOf } from "../../../shared/src/terrain.ts";
import { box, compose, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";

export const GREEN_KINDS = 6;

export interface GreenGuest { x: number; y: number; z: number; yaw: number; pose: "sit" | "stand" | "cheer" | "jump" | "idle"; child: boolean; seed: number }

function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Slope of each cell asked for so far (1 level, 2 too steep or snow); the ground only changes with `forgetGround`. */
let ground = new Uint8Array(0);

export function forgetGround(cell?: number): void {
  if (cell === undefined) ground.fill(0);
  else ground[cell] = 0;
}

function level(city: CityState, cell: number, x: number, y: number): boolean {
  if (ground.length !== city.width * city.height) ground = new Uint8Array(city.width * city.height);
  if (ground[cell]) return ground[cell] === 1;
  const at = cellToWorld(city, x, y);
  let low = Infinity;
  let high = -Infinity;
  for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]] as const) {
    const g = sampleLiveTerrainHeight(city, at.x + dx, at.z + dz);
    low = Math.min(low, g);
    high = Math.max(high, g);
  }
  const fine = high - low <= 1.3 && high <= snowLineOf(city.gen) - 2;
  ground[cell] = fine ? 1 : 2;
  return fine;
}

/** Which kind of green belongs on this empty cell, or -1. Looks two cells far, no further (see `greeneryMemory.ts`). */
export function greenKind(city: CityState, cell: number): number {
  const { width, height } = city;
  const x = cell % width;
  const y = (cell - x) / width;
  if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) return -1;
  if (isRoad(city, cell) || city.lines[cell] || city.pipes[cell] || city.zones[cell] !== Zone.None || city.services[cell] !== ServiceKind.None) return -1;
  if (city.rail?.[cell]) return -1;
  let near = 0;
  let around = 0;
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const at = cell + dy * width + dx;
      if (!(city.levels[at]! > 0 && (city.zones[at] === Zone.Residential || city.zones[at] === Zone.Commercial))) continue;
      around += 1;
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) near += 1;
    }
  }
  if (near < 1 || around < 4) return -1;
  const h = mix(cell * 131 + 7);
  if (h % 10 > 6 || isWater(city, cell) || isBeach(city, cell)) return -1;
  if (!level(city, cell, x, y)) return -1;
  return (h >>> 6) % GREEN_KINDS;
}

const { brick, cream, teal, plum, white, yellow, wood, leaf, stone } = STYLE;
const DARK_LEAF = 0x47803a;
const EARTH = 0x7a4c34;
const GRAVEL = 0xe6d3b1;

const tree = (x: number, z: number, size: number, fruit?: number): Part[] => {
  const parts: Part[] = [
    { shape: "cyl", x, y: 0.7 * size, z, sx: 0.13 * size, sy: 1.4 * size, sz: 0.13 * size, color: wood },
    { shape: "blob", x, y: 2.05 * size, z, sx: 1.05 * size, sy: 0.95 * size, sz: 1.05 * size, color: leaf },
    { shape: "blob", x: x + 0.45 * size, y: 1.75 * size, z: z + 0.3 * size, sx: 0.62 * size, sy: 0.55 * size, sz: 0.62 * size, color: DARK_LEAF },
  ];
  if (fruit) for (let k = 0; k < 6; k += 1) parts.push(box(x + Math.cos(k * 1.05) * 0.95 * size, (1.7 + (k % 3) * 0.32) * size, z + Math.sin(k * 1.05) * 0.95 * size, 0.17, 0.17, 0.17, fruit));
  return parts;
};
const bench = (x: number, z: number, ry: number): Part[] => {
  const s = Math.sin(ry);
  const c = Math.cos(ry);
  return [box(x, 0.42, z, 1.5, 0.08, 0.42, brick, { ry }), box(x - s * 0.22, 0.74, z - c * 0.22, 1.5, 0.34, 0.07, brick, { ry }), box(x + c * 0.55, 0.2, z - s * 0.55, 0.09, 0.4, 0.38, plum, { ry }), box(x - c * 0.55, 0.2, z + s * 0.55, 0.09, 0.4, 0.38, plum, { ry })];
};
/** Picket fence along one side: `along` x or z at distance `off`. */
const fence = (alongX: boolean, off: number, from: number, to: number, color: number): Part[] => {
  const mid = (from + to) / 2;
  const long = to - from;
  const parts: Part[] = [0.28, 0.56].map((y) => (alongX ? box(mid, y, off, long, 0.07, 0.05, color) : box(off, y, mid, 0.05, 0.07, long, color)));
  const n = Math.round(long / 0.62);
  for (let k = 0; k <= n; k += 1) {
    const p = from + (long * k) / n;
    parts.push(alongX ? box(p, 0.37, off + 0.04, 0.15, 0.74, 0.05, color) : box(off + 0.04, 0.37, p, 0.05, 0.74, 0.15, color));
  }
  return parts;
};
const flowers = (x: number, z: number, sx: number, sz: number, colors: readonly number[]): Part[] => {
  const parts: Part[] = [box(x, 0.07, z, sx, 0.14, sz, EARTH)];
  const nx = Math.max(1, Math.round(sx / 0.42));
  const nz = Math.max(1, Math.round(sz / 0.42));
  for (let i = 0; i < nx; i += 1) for (let j = 0; j < nz; j += 1) parts.push(box(x - sx / 2 + ((i + 0.5) * sx) / nx, 0.24, z - sz / 2 + ((j + 0.5) * sz) / nz, 0.24, 0.24, 0.24, (i + j) % 3 === 2 ? leaf : colors[(i * 2 + j) % colors.length]!, { ry: i + j }));
  return parts;
};

export function greenGeometry(kind: number): THREE.BufferGeometry {
  const parts: Part[] = [];
  if (kind === 0) {
    // Allotment: four beds, a hut, a water butt, fence with a gap
    parts.push(...flowers(-2.4, 1.9, 2.4, 1.2, [0xe8652d, leaf]), ...flowers(-2.4, 0.1, 2.4, 1.2, [0x7fb24e, 0xc8433a]), ...flowers(0.9, 1.9, 2.4, 1.2, [yellow, 0xf6ebd9]), ...flowers(0.9, 0.1, 2.4, 1.2, [0x9b4f86, leaf]));
    parts.push(box(2.3, 0.95, -2.5, 2.1, 1.9, 1.7, teal), box(2.3, 2.1, -2.02, 2.4, 0.09, 1.2, brick, { rx: 0.45 }), box(2.3, 2.1, -2.98, 2.4, 0.09, 1.2, brick, { rx: -0.45 }), box(2.3, 0.75, -1.63, 0.7, 1.5, 0.06, cream), box(1.55, 1.1, -1.63, 0.42, 0.42, 0.05, white));
    parts.push({ shape: "cyl", x: 0.75, y: 0.45, z: -2.7, sx: 0.36, sy: 0.9, sz: 0.36, color: plum }, ...tree(-2.7, -2.4, 0.95, 0xd8432f));
    parts.push(...fence(true, 3.5, -3.6, -0.9, white), ...fence(true, 3.5, 0.4, 3.6, white), ...fence(false, -3.65, -3.4, 3.4, white), ...fence(false, 3.6, -3.4, 3.4, white));
  } else if (kind === 1) {
    // Picnic meadow
    for (const [x, z, a, b] of [[-1.4, 0.8, brick, cream], [1.9, -1.2, teal, yellow]] as const) {
      parts.push(box(x, 0.05, z, 2.1, 0.05, 1.7, a), box(x, 0.06, z, 0.3, 0.06, 1.7, b), box(x - 0.7, 0.06, z, 0.3, 0.06, 1.7, b), box(x + 0.7, 0.06, z, 0.3, 0.06, 1.7, b));
      parts.push(box(x + 0.5, 0.23, z - 0.3, 0.5, 0.3, 0.34, 0xc08a52), box(x + 0.5, 0.42, z - 0.3, 0.05, 0.16, 0.3, wood), { shape: "cyl", x: x - 0.05, y: 0.1, z: z - 0.1, sx: 0.2, sy: 0.04, sz: 0.2, color: white }, box(x - 0.05, 0.17, z - 0.1, 0.16, 0.12, 0.16, 0xe8652d));
    }
    parts.push(...tree(-2.7, -2.5, 1.25), ...tree(3, 2.6, 1.05), ...bench(0.6, 3.2, Math.PI), ...flowers(-3.1, 2.9, 1.1, 0.9, [0xf0a83c, 0xd8432f, white]));
  } else if (kind === 2) {
    // Playground: slide, swing, sandpit
    parts.push(box(-2.2, 0.06, 1.9, 2.4, 0.12, 2.4, 0xe9cf94));
    for (const [x, z, w, d] of [[-2.2, 3.1, 2.6, 0.18], [-2.2, 0.7, 2.6, 0.18], [-3.4, 1.9, 0.18, 2.5], [-1, 1.9, 0.18, 2.5]] as const) parts.push(box(x, 0.14, z, w, 0.28, d, wood));
    parts.push({ shape: "cone", x: -2.6, y: 0.32, z: 2.2, sx: 0.36, sy: 0.45, sz: 0.36, color: 0xd9b870 }, box(-1.6, 0.24, 1.4, 0.26, 0.26, 0.26, brick));
    for (const x of [1.5, 2.3]) for (const z of [-2.6, -1.8]) parts.push(box(x, 0.95, z, 0.1, 1.9, 0.1, yellow));
    parts.push(box(1.9, 1.3, -2.2, 0.95, 0.09, 0.95, teal), box(1.9, 2.05, -2.45, 1.15, 0.07, 0.7, brick, { rx: -0.5 }), box(1.9, 2.05, -1.95, 1.15, 0.07, 0.7, brick, { rx: 0.5 }), box(1.9, 0.68, -0.72, 0.62, 0.07, 2.5, brick, { rx: 0.52 }), box(1.58, 0.78, -0.72, 0.06, 0.18, 2.5, yellow, { rx: 0.52 }), box(2.22, 0.78, -0.72, 0.06, 0.18, 2.5, yellow, { rx: 0.52 }));
    for (let k = 0; k < 4; k += 1) parts.push(box(1.9, 0.25 + k * 0.3, -2.75, 0.8, 0.06, 0.1, cream));
    for (const x of [-3.2, -0.6]) parts.push(box(x, 1.05, -2.75, 0.1, 2.15, 0.1, plum, { rx: 0.2 }), box(x, 1.05, -2.25, 0.1, 2.15, 0.1, plum, { rx: -0.2 }));
    parts.push(box(-1.9, 2.1, -2.5, 2.8, 0.1, 0.1, plum));
    for (const x of [-2.5, -1.3]) parts.push(box(x, 0.55, -2.5, 0.55, 0.06, 0.26, yellow), box(x - 0.24, 1.32, -2.5, 0.03, 1.55, 0.03, stone), box(x + 0.24, 1.32, -2.5, 0.03, 1.55, 0.03, stone));
    parts.push(...bench(2.4, 2.7, Math.PI), ...tree(0.4, 3.1, 0.85));
  } else if (kind === 3) {
    // Orchard with a washing line
    parts.push(...tree(-2.6, -2.5, 1.1, 0xd8432f), ...tree(0.2, -2.8, 1, 0xf0a83c), ...tree(2.8, -2.4, 1.15, 0xd8432f), box(-1.75, 0.18, -1.7, 0.55, 0.34, 0.4, 0xc08a52), box(-1.75, 0.38, -1.7, 0.42, 0.1, 0.28, 0xd8432f));
    for (const x of [-2.7, 2.7]) parts.push(box(x, 1, 1.5, 0.1, 2, 0.1, wood), box(x, 1.95, 1.5, 0.1, 0.08, 0.9, wood));
    for (const z of [1.15, 1.85]) parts.push(box(0, 1.92, z, 5.4, 0.025, 0.025, white));
    const wash = [white, brick, yellow, teal, white, 0x9b4f86, cream];
    wash.forEach((color, k) => parts.push(box(-2 + k * 0.66, 1.92 - (k % 2 ? 0.36 : 0.5), k % 2 ? 1.85 : 1.15, k % 2 ? 0.46 : 0.6, k % 2 ? 0.7 : 1, 0.035, color, { rx: 0.09 })));
    parts.push({ shape: "cyl", x: 1.6, y: 0.18, z: 2.6, sx: 0.36, sy: 0.32, sz: 0.36, color: 0xc08a52 }, ...flowers(-2.9, 3.1, 1.6, 0.7, [0xe0644a, yellow, white]));
  } else if (kind === 4) {
    // Small football pitch
    for (const z of [-3.1, 3.1]) {
      const back = Math.sign(z);
      parts.push(box(-1.2, 0.65, z, 0.1, 1.3, 0.1, white), box(1.2, 0.65, z, 0.1, 1.3, 0.1, white), box(0, 1.3, z, 2.5, 0.1, 0.1, white), box(0, 0.03, z, 2.5, 0.04, 0.08, white), box(-1.2, 0.62, z + back * 0.4, 0.04, 0.04, 0.8, white), box(1.2, 0.62, z + back * 0.4, 0.04, 0.04, 0.8, white));
      for (let k = 0; k <= 5; k += 1) parts.push(box(-1.2 + k * 0.48, 0.66, z + back * 0.42, 0.025, 1.45, 0.025, cream, { rx: back * -0.55 }));
    }
    parts.push(box(0, 0.035, 0, 5.6, 0.03, 0.09, white), box(-2.8, 0.035, 0, 0.09, 0.03, 6.2, white), box(2.8, 0.035, 0, 0.09, 0.03, 6.2, white));
    for (let k = 0; k < 10; k += 1) parts.push(box(Math.cos((k * Math.PI) / 5) * 0.9, 0.035, Math.sin((k * Math.PI) / 5) * 0.9, 0.09, 0.03, 0.6, white, { ry: (-k * Math.PI) / 5 }));
    parts.push({ shape: "sphere", x: 0.5, y: 0.17, z: 0.6, sx: 0.17, sy: 0.17, sz: 0.17, color: white }, ...bench(3.6, 1.2, -Math.PI / 2), box(3.6, 0.2, -0.4, 0.4, 0.36, 0.55, teal));
  } else {
    // Paved corner: table tennis, planters, an old tree with a round bench
    parts.push(box(0, 0.03, 0, 7, 0.06, 5.2, GRAVEL), box(-1.5, 0.76, 0.2, 2.7, 0.08, 1.5, teal), box(-1.5, 0.81, 0.2, 2.7, 0.02, 0.05, white), box(-1.5, 0.89, 0.2, 0.04, 0.17, 1.6, white));
    for (const x of [-2.5, -0.5]) parts.push(box(x, 0.38, 0.2, 0.14, 0.74, 1.1, stone));
    parts.push(...tree(2.2, 0.3, 1.4), { shape: "cyl", x: 2.2, y: 0.42, z: 0.3, sx: 0.95, sy: 0.09, sz: 0.95, color: brick }, { shape: "cyl", x: 2.2, y: 0.2, z: 0.3, sx: 0.7, sy: 0.38, sz: 0.7, color: plum });
    parts.push(...flowers(-2.6, -2.2, 1.6, 0.7, [0xd8432f, yellow]), ...flowers(0.2, -2.2, 1.6, 0.7, [white, 0x9b4f86]), ...flowers(-0.6, 2.4, 2, 0.6, [yellow, 0xe8652d]));
  }
  return compose(parts);
}

/** Places of the people on each kind: x, z, yaw, pose, child, how high they sit. */
const GUESTS: readonly (readonly [number, number, number, GreenGuest["pose"], boolean, number])[][] = [
  [[-0.7, 1.1, Math.PI, "idle", false, 0], [2.3, -1.1, 0, "stand", false, 0]],
  [[-2, 0.8, Math.PI / 2, "sit", false, -0.3], [-0.9, 1.3, -Math.PI / 2, "sit", false, -0.3], [2.3, -0.7, Math.PI, "sit", false, -0.3], [1.5, -1.7, 0.5, "sit", true, -0.24]],
  [[-2.3, 1.3, 0, "sit", true, -0.2], [-1.3, -2.5, 0, "sit", true, 0.12], [2.4, 2.7, Math.PI, "sit", false, 0], [1.9, 1, Math.PI, "cheer", true, 0]],
  [[0.7, 2.3, Math.PI, "stand", false, 0], [-1.7, -1.2, Math.PI, "cheer", false, 0]],
  [[0.2, 1.3, Math.PI, "stand", true, 0], [-1, -0.8, 0.6, "cheer", true, 0], [1.4, -1.5, -0.4, "jump", true, 0], [0, 3, Math.PI, "idle", true, 0], [0, -3, 0, "idle", false, 0]],
  [[-3.3, 0.2, Math.PI / 2, "stand", false, 0], [0.3, 0.2, -Math.PI / 2, "idle", false, 0], [2.2, 1.15, 0, "sit", false, 0]],
];

export class CityGreens {
  readonly group = new THREE.Group();
  readonly guests: GreenGuest[] = [];
  private readonly meshes: THREE.InstancedMesh[] = [];
  private stamp = "";

  constructor(private readonly cap: number) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
    for (let kind = 0; kind < GREEN_KINDS; kind += 1) {
      const mesh = new THREE.InstancedMesh(greenGeometry(kind), material, cap);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }

  sync(city: CityState, stamp: string): void {
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.guests.length = 0;
    const used = new Array<number>(GREEN_KINDS).fill(0);
    const matrix = new THREE.Matrix4();
    const up = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const spin = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const spot = new THREE.Vector3();
    for (let cell = 0; cell < city.width * city.height; cell += 1) {
      const kind = greenKind(city, cell);
      if (kind < 0 || used[kind]! >= this.cap) continue;
      const { x, y } = cellCoords(city, cell);
      const at = cellToWorld(city, x, y);
      const g = (dx: number, dz: number): number => sampleLiveTerrainHeight(city, at.x + dx, at.z + dz);
      const reach = CELL_SIZE * 0.32;
      const west = g(-reach, 0);
      const east = g(reach, 0);
      const north = g(0, -reach);
      const south = g(0, reach);
      up.set((west - east) / (2 * reach), 1, (north - south) / (2 * reach)).normalize();
      const yaw = (mix(cell * 17 + 3) % 4) * (Math.PI / 2);
      turn.setFromUnitVectors(Y, up).multiply(spin.setFromAxisAngle(Y, yaw));
      matrix.compose(spot.set(at.x, (west + east + north + south) / 4 + 0.03, at.z), turn, one);
      this.meshes[kind]!.setMatrixAt(used[kind]!, matrix);
      used[kind]! += 1;
      for (const [k, [gx, gz, face, pose, child, lift]] of GUESTS[kind]!.entries()) {
        const seed = mix(cell * 29 + k * 7);
        if (seed % 5 === 0) continue;
        spot.set(gx, lift, gz).applyMatrix4(matrix);
        this.guests.push({ x: spot.x, y: spot.y, z: spot.z, yaw: face + yaw, pose, child, seed });
      }
    }
    this.meshes.forEach((mesh, kind) => {
      mesh.count = used[kind]!;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
}
