/** The nicer street: clay paving beside the kerb, trees in flower beds. Set again only when streets change. */
import * as THREE from "three";
import { cellToWorld, isAvenue, isBridge, isWater, type CityState } from "../../../shared/src/index.ts";
import { box, compose, type Part } from "./models.ts";
import { roadCellCorners, roadSurfaceAt } from "./roadTiles.ts";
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
    this.trees = trees.map((geometry) => {
      const mesh = make(geometry, treeMaterial, TREES);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TREES * 3).fill(1), 3);
      mesh.castShadow = true;
      return mesh;
    });
  }

  private set(mesh: THREE.InstancedMesh): void {
    this.dummy.updateMatrix();
    if (mesh.count < TREES) mesh.setMatrixAt(mesh.count++, this.dummy.matrix);
  }

  /** `built` changes when streets or the ground did. */
  sync(city: CityState, built: string): void {
    if (built === this.stamp) return;
    this.stamp = built;
    const all = [this.paving, this.beds, ...this.trees];
    for (const mesh of all) mesh.count = 0;
    for (let index = 0; index < city.roads.length; index += 1) {
      if (!isAvenue(city, index) || isBridge(city, index) || isWater(city, index)) continue;
      const x = index % city.width;
      const y = Math.floor(index / city.width);
      const mask = city.roads[index]! & 0b1111;
      const mid = cellToWorld(city, x, y);
      const corners = roadCellCorners(city, x, y);
      for (const [bit, dx, dz] of SIDES) {
        if (mask & bit) continue;
        const [ax, az] = [Math.abs(dz), Math.abs(dx)];
        const height = (off: number, t: number): number => roadSurfaceAt(corners, dx * off + ax * t, dz * off + az * t) + 0.1;
        const from = height(PAVED, -4.99);
        const to = height(PAVED, 4.99);
        this.dummy.position.set(mid.x + dx * PAVED, (from + to) / 2 + 0.015, mid.z + dz * PAVED);
        this.along.set(ax * 10, to - from, az * 10);
        this.dummy.scale.set(this.along.length(), 0.06, 0.74);
        this.dummy.quaternion.setFromUnitVectors(EAST, this.along.normalize());
        this.set(this.paving);
        for (const t of [-2.6, 2.6]) {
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
          this.dummy.scale.set(size * 0.74, size * 1.12, size * 0.74);
          // A row of one kind on each street
          const tree = this.trees[(ax ? y : x) % this.trees.length]!;
          tree.setColorAt(Math.min(TREES - 1, tree.count), this.tint.setScalar(0.94 + (seed % 13) * 0.01));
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
