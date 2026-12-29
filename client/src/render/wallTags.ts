/** Graffiti on the walls. A picture lies flat on what is really drawn there, and moves along when a house is rebuilt. */
import * as THREE from "three";
import { TAG_SIZES, TAG_TALL, tagsMeet, type WallTag } from "../../../shared/src/tags.ts";
import { artTexture } from "./artTextures.ts";
import type { SolidMesh } from "../walk/citySolids.ts";

export interface WallHit { x: number; y: number; z: number; nx: number; nz: number; far: number; /** Foot of the model that was hit. */ ox: number; oz: number }
export interface TagSpot { x: number; y: number; z: number; yaw: number; w: number; ox: number; oz: number }

const ray = new THREE.Raycaster();
const matrix = new THREE.Matrix4();
const probe = new THREE.Mesh();
const normal = new THREE.Vector3();
const turn = new THREE.Matrix3();
const hits: THREE.Intersection[] = [];
/** A building reaches this far from its middle. */
const WIDE = 17;

/** Looks along a line for an upright wall of a building. Only models close by are asked, so this is cheap. */
export function wallHit(meshes: readonly SolidMesh[], x: number, y: number, z: number, dx: number, dz: number, far: number): WallHit | null {
  ray.ray.origin.set(x, y, z);
  ray.ray.direction.set(dx, 0, dz);
  ray.near = 0;
  ray.far = far;
  let best: WallHit | null = null;
  for (const { mesh, building } of meshes) {
    if (!building || mesh.count === 0) continue;
    const at = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i += 1) {
      const ox = at[i * 16 + 12]!;
      const oz = at[i * 16 + 14]!;
      if (Math.abs(ox - x) > WIDE || Math.abs(oz - z) > WIDE) continue;
      mesh.getMatrixAt(i, matrix);
      if (Math.abs(matrix.determinant()) < 1e-6) continue;
      probe.geometry = mesh.geometry;
      probe.material = mesh.material;
      probe.matrixWorld.copy(matrix);
      hits.length = 0;
      probe.raycast(ray, hits);
      for (const hit of hits) {
        if (!hit.face || (best && hit.distance >= best.far)) continue;
        normal.copy(hit.face.normal).applyNormalMatrix(turn.getNormalMatrix(matrix));
        if (normal.x * dx + normal.z * dz > 0) normal.negate();
        const flat = Math.hypot(normal.x, normal.z);
        if (Math.abs(normal.y) > 0.25 || flat < 0.5) {
          // Something leans in the way: no wall here, unless one is even nearer
          best = { x: 0, y: 0, z: 0, nx: 0, nz: 0, far: hit.distance, ox, oz };
          continue;
        }
        best = { x: hit.point.x, y: hit.point.y, z: hit.point.z, nx: normal.x / flat, nz: normal.z / flat, far: hit.distance, ox, oz };
      }
    }
  }
  return best && (best.nx !== 0 || best.nz !== 0) ? best : null;
}

/** The biggest size that lies flat around this point; window sills may stick out a little. */
export function fitTag(meshes: readonly SolidMesh[], hit: WallHit, floor: number, sizes: readonly number[] = TAG_SIZES): TagSpot | null {
  const { nx, nz } = hit;
  // Best right on the wall, else across a window with its sill
  for (const deep of [0.16, 0.36]) for (const w of sizes) {
    const h = w * TAG_TALL;
    const y = Math.max(hit.y, floor + h / 2 + 0.15);
    let front = Infinity;
    let back = 0;
    let fits = true;
    for (const v of [-0.46, 0, 0.46]) for (const u of [-0.48, -0.24, 0, 0.24, 0.48]) {
      if (!fits) break;
      const one = wallHit(meshes, hit.x + nx * 0.8 + nz * u * w, y + v * h, hit.z + nz * 0.8 - nx * u * w, -nx, -nz, 1.4);
      if (!one || one.nx * nx + one.nz * nz < 0.9) fits = false;
      else {
        front = Math.min(front, one.far);
        back = Math.max(back, one.far);
      }
    }
    if (fits && back - front < deep) return { x: hit.x + nx * (0.82 - front), y, z: hit.z + nz * (0.82 - front), yaw: Math.atan2(nx, nz), w, ox: hit.ox, oz: hit.oz };
  }
  return null;
}

const sheet = new THREE.PlaneGeometry(1, TAG_TALL);

export function tagMesh(map: THREE.Texture | null): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> {
  const mesh = new THREE.Mesh(sheet, new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.03, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
  mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = true;
  return mesh;
}

export function hangTag(mesh: THREE.Object3D, at: { x: number; y: number; z: number; yaw: number; w: number }): void {
  mesh.position.set(at.x, at.y, at.z);
  mesh.rotation.set(0, at.yaw, 0);
  mesh.scale.setScalar(at.w);
  mesh.updateMatrix();
  mesh.updateMatrixWorld(true);
}

/** Further away nobody can make them out. */
const SEEN = 230;

export class WallTags {
  readonly group = new THREE.Group();
  private readonly shown = new Map<number, { tag: WallTag; mesh: ReturnType<typeof tagMesh>; wall: boolean }>();
  private list: readonly WallTag[] | undefined;
  private turn = 0;
  private wait = 0;

  /** Called with every state of the city; does something only when the list is another one. */
  sync(tags: readonly WallTag[] | undefined): void {
    if (tags === this.list && !this.fresh) return;
    this.list = tags;
    // Just sprayed: an older state of the city may still arrive without it
    if (this.fresh) {
      const { tag, until } = this.fresh;
      if (performance.now() > until || tags?.some((one) => one.art === tag.art && Math.hypot(one.x - tag.x, one.z - tag.z) < 0.1)) this.fresh = null;
      else tags = [...(tags ?? []).filter((one) => one.id !== tag.id && !tagsMeet(one, tag)), tag];
    }
    const keep = new Set<number>();
    for (const tag of tags ?? []) {
      keep.add(tag.id);
      const old = this.shown.get(tag.id);
      if (old && old.tag.art === tag.art && old.tag.x === tag.x && old.tag.y === tag.y && old.tag.z === tag.z) continue;
      if (old) this.remove(tag.id);
      const mesh = tagMesh(artTexture(tag.art, "tag"));
      hangTag(mesh, tag);
      this.group.add(mesh);
      this.shown.set(tag.id, { tag, mesh, wall: true });
    }
    for (const id of [...this.shown.keys()]) if (!keep.has(id)) this.remove(id);
  }

  private fresh: { tag: WallTag; until: number } | null = null;
  keep(tag: WallTag): void { this.fresh = { tag, until: performance.now() + 5000 }; }
  forget(): void { this.fresh = null; }

  private remove(id: number): void {
    const one = this.shown.get(id);
    if (!one) return;
    this.group.remove(one.mesh);
    one.mesh.material.dispose();
    this.shown.delete(id);
  }

  /** One picture after the other is held against its wall again: houses grow, get other roofs, are turned. */
  update(dt: number, eye: THREE.Vector3, meshes: () => readonly SolidMesh[]): void {
    this.wait -= dt;
    if (this.wait > 0 || this.shown.size === 0) return;
    this.wait = 0.2;
    for (const one of this.shown.values()) one.mesh.visible = one.wall && Math.hypot(one.mesh.position.x - eye.x, one.mesh.position.y - eye.y, one.mesh.position.z - eye.z) < SEEN;
    const all = [...this.shown.values()];
    const one = all[(this.turn += 1) % all.length]!;
    const { tag, mesh } = one;
    const nx = Math.sin(tag.yaw);
    const nz = Math.cos(tag.yaw);
    const here = wallHit(meshes(), mesh.position.x + nx * 0.6, mesh.position.y, mesh.position.z + nz * 0.6, -nx, -nz, 1.1);
    if (here && one.wall) return;
    const again = here ?? wallHit(meshes(), tag.x + nx * 5, tag.y, tag.z + nz * 5, -nx, -nz, 9);
    const spot = again && again.nx * nx + again.nz * nz > 0.9 ? fitTag(meshes(), again, tag.y - (tag.w * TAG_TALL) / 2 - 0.2, [tag.w, ...TAG_SIZES.filter((size) => size < tag.w)]) : null;
    one.wall = spot !== null;
    if (spot) hangTag(mesh, spot);
    else mesh.visible = false;
  }

  /** The one that hangs right here. */
  at(x: number, y: number, z: number): WallTag | null {
    for (const { tag, mesh, wall } of this.shown.values()) {
      const w = mesh.scale.x;
      if (wall && Math.hypot(mesh.position.x - x, mesh.position.z - z) < w * 0.52 && Math.abs(mesh.position.y - y) < w * TAG_TALL * 0.8) return tag;
    }
    return null;
  }
}
