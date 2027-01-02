/** The nicer street: clay paving beside the kerb, trees in flower beds. Set again only when streets change. */
import * as THREE from "three";
import { CELL_SIZE, cellToWorld, isAvenue, isBridge, isPlaza, isWater, roadTrees, type CityState } from "../../../shared/src/index.ts";
import { box, compose, type Part } from "./models.ts";
import { growInstances } from "./instanceGrow.ts";
import { PLAZA_TOP, roadCellCorners, roadSurfaceAt } from "./roadTiles.ts";
import { seasonCaps } from "./seasonLook.ts";

const TREES = 1600;
/** Middle of the paving and of the tree line, from the middle of the road. */
const PAVED = 4.38;
const VERGE = 4.62;
const EAST = new THREE.Vector3(1, 0, 0);
const SIDES = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]] as const;

const bed = (): THREE.BufferGeometry => {
  const parts: Part[] = [box(0, 0.1, 0, 1.7, 0.2, 0.66, 0xf0e2c8), box(0, 0.19, 0, 1.54, 0.06, 0.5, 0x6e4a34)];
  const blooms = [0xd9482c, 0xf5b83a, 0xf6ebd9, 0xe58aa4];
  for (let i = 0; i < 10; i += 1) {
    const x = -0.66 + i * 0.147;
    const z = i % 2 ? 0.13 : -0.13;
    parts.push({ shape: "sphere", x, y: 0.27, z, sx: 0.11, sy: 0.09, sz: 0.11, color: 0x5d9a48 }, { shape: "sphere", x, y: 0.37, z, sx: 0.075, sy: 0.07, sz: 0.075, color: blooms[i % 4]! });
  }
  return compose(parts);
};

const clay = (): THREE.BufferGeometry => {
  // One unit long and wide; light joints between the slabs
  const parts: Part[] = [box(0, 0, 0, 1, 1, 1, 0xefe0c6)];
  for (let i = 0; i < 10; i += 1) parts.push(box(-0.45 + i * 0.1, 0.12, 0, 0.088, 1, 0.8, i % 2 ? 0xcf8a66 : 0xd9987a));
  return compose(parts);
};

export class AvenueLayer {
  readonly group = new THREE.Group();
  readonly beds: THREE.InstancedMesh;
  readonly trees: THREE.InstancedMesh[];
  private readonly paving: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly along = new THREE.Vector3();
  private stamp = "";
  private looks: unknown;
  /** Concrete squares: one mesh, made again only when one changes. */
  private readonly plaza: THREE.Mesh;

  constructor(trees: readonly THREE.BufferGeometry[], treeMaterial: THREE.Material) {
    const make = (geometry: THREE.BufferGeometry, material: THREE.Material, room: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geometry, material, room);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    const material = seasonCaps(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), "avenue");
    this.paving = make(clay(), material, TREES);
    this.beds = make(bed(), material, TREES);
    this.plaza = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.plaza.receiveShadow = true;
    this.plaza.visible = false;
    this.group.add(this.plaza);
    this.trees = trees.map((geometry) => {
      const mesh = make(geometry, treeMaterial, TREES);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TREES * 3).fill(1), 3);
      mesh.castShadow = true;
      return mesh;
    });
  }

  private set(mesh: THREE.InstancedMesh): void {
    this.dummy.updateMatrix();
    growInstances(mesh, mesh.count);
    if (mesh.count < mesh.instanceMatrix.count) mesh.setMatrixAt(mesh.count++, this.dummy.matrix);
  }

  /** Slabs of five metres that follow the ground, with an edge where the square ends. */
  private buildPlaza(city: CityState): void {
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const quad = (a: number[], b: number[], c: number[], d: number[], hex: number): void => {
      const [ux, uy, uz, vx, vy, vz] = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!, d[0]! - b[0]!, d[1]! - b[1]!, d[2]! - b[2]!];
      this.along.set(vy * uz - vz * uy, vz * ux - vx * uz, vx * uy - vy * ux).normalize().negate();
      this.tint.setHex(hex);
      for (const p of [a, b, c, a, c, d]) { pos.push(p[0]!, p[1]!, p[2]!); nor.push(this.along.x, this.along.y, this.along.z); col.push(this.tint.r, this.tint.g, this.tint.b); }
    };
    for (const key of Object.keys(city.progress?.roads ?? {})) {
      const index = Number(key);
      if (!isPlaza(city, index)) continue;
      const [x, y] = [index % city.width, Math.floor(index / city.width)];
      const mid = cellToWorld(city, x, y);
      const corners = roadCellCorners(city, x, y);
      const at = (dx: number, dz: number, up = PLAZA_TOP): number[] => [mid.x + dx, roadSurfaceAt(corners, dx, dz) + up, mid.z + dz];
      const H = CELL_SIZE / 2;
      for (const sx of [-H, 0]) for (const sz of [-H, 0]) {
        quad(at(sx, sz), at(sx, sz + H), at(sx + H, sz + H), at(sx + H, sz), 0x9a9188);
        const j = 0.05;
        const shade = ((x * 2 + (sx ? 1 : 0)) * 7 + (y * 2 + (sz ? 1 : 0)) * 13) % 3;
        quad(at(sx + j, sz + j, 0.04), at(sx + j, sz + H - j, 0.04), at(sx + H - j, sz + H - j, 0.04), at(sx + H - j, sz + j, 0.04), [0xd6cec3, 0xd1c8bd, 0xdad3c9][shade]!);
      }
      for (const [, dx, dz] of SIDES) {
        if (isPlaza(city, index + dx + dz * city.width)) continue;
        // Seen from outside the corners go around the other way
        const [ax, az] = [-dz * H, dx * H];
        const [p, q] = [[dx * H - ax, dz * H - az], [dx * H + ax, dz * H + az]] as const;
        quad(at(p[0]!, p[1]!), at(q[0]!, q[1]!), at(q[0]!, q[1]!, -0.6), at(p[0]!, p[1]!, -0.6), 0xb7aea3);
      }
    }
    this.plaza.visible = pos.length > 0;
    this.plaza.geometry.dispose();
    this.plaza.geometry = new THREE.BufferGeometry();
    if (!pos.length) return;
    for (const [name, list] of [["position", pos], ["normal", nor], ["color", col]] as const) this.plaza.geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  }

  /** `built` changes when streets or the ground did. */
  sync(city: CityState, built: string): void {
    const looks = city.progress?.roads;
    if (built === this.stamp && looks === this.looks) return;
    this.stamp = built;
    this.looks = looks;
    this.buildPlaza(city);
    const all = [this.paving, this.beds, ...this.trees];
    for (const mesh of all) mesh.count = 0;
    for (let index = 0; index < city.roads.length; index += 1) {
      const avenue = isAvenue(city, index);
      if ((!avenue && !looks?.[index]) || isBridge(city, index) || isWater(city, index)) continue;
      const row = roadTrees(city, index);
      const paved = avenue && !isPlaza(city, index);
      if (!row && !paved) continue;
      const x = index % city.width;
      const y = Math.floor(index / city.width);
      const mask = city.roads[index]! & 0b1111;
      const mid = cellToWorld(city, x, y);
      const corners = roadCellCorners(city, x, y);
      for (const [bit, dx, dz] of SIDES) {
        if (mask & bit) continue;
        // No row of trees through the middle of a square
        if (isPlaza(city, index) && x + dx >= 0 && x + dx < city.width && isPlaza(city, index + dx + dz * city.width)) continue;
        const [ax, az] = [Math.abs(dz), Math.abs(dx)];
        const height = (off: number, t: number): number => roadSurfaceAt(corners, dx * off + ax * t, dz * off + az * t) + 0.1;
        const from = height(PAVED, -4.99);
        const to = height(PAVED, 4.99);
        this.dummy.position.set(mid.x + dx * PAVED, (from + to) / 2 + 0.015, mid.z + dz * PAVED);
        this.along.set(ax * 10, to - from, az * 10);
        this.dummy.scale.set(this.along.length(), 0.06, 0.74);
        this.dummy.quaternion.setFromUnitVectors(EAST, this.along.normalize());
        if (paved) this.set(this.paving);
        for (const t of row?.at ?? []) {
          const seed = ((index * 2654435761 + (t > 0 ? 97 : 0) + bit * 31) >>> 7) % 1000;
          const wx = mid.x + dx * VERGE + ax * t;
          const wz = mid.z + dz * VERGE + az * t;
          this.dummy.position.set(wx, height(VERGE, t), wz);
          this.dummy.rotation.set(0, dx ? Math.PI / 2 : 0, 0);
          this.dummy.scale.setScalar(1);
          this.set(this.beds);
          this.dummy.position.y += 0.12;
          this.dummy.rotation.set(0, seed, 0);
          const size = 1.02 + (seed % 100) * 0.0018;
          // Slim enough for the houses behind
          this.dummy.scale.set(size * (row!.at.length > 2 ? 0.6 : 0.74), size * 1.12, size * (row!.at.length > 2 ? 0.6 : 0.74));
          // A row of one kind on each street
          const tree = this.trees[row!.kind > 2 ? row!.kind : (ax ? y : x) % 3]!;
          growInstances(tree, tree.count);
          tree.setColorAt(Math.min(tree.instanceMatrix.count - 1, tree.count), this.tint.setScalar(0.94 + (seed % 13) * 0.01));
          this.set(tree);
        }
      }
    }
    for (const mesh of all) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingSphere = null;
    }
  }
}
