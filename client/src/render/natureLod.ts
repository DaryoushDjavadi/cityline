import * as THREE from "three";
import { finishInstances } from "./instanceUpload.ts";

/**
 * Trees, bushes, flowers and stones cover the whole island in a handful of instanced meshes. Drawn as they are,
 * that is close to a million triangles per frame, most of them behind the camera or smaller than a pixel.
 *
 * The source meshes stay what they were: the city writes its instances into them and nothing else changes.
 * They are no longer drawn themselves. Before each frame the visible instances are copied into two draw
 * meshes per source: the full model close by and a simplified one far away.
 */

/** Hides an object from every camera without touching its `visible` flag. */
const NO_LAYER = 0;

export interface NatureLodSettings {
  /** On-screen radius in pixels from which the full model is drawn. */
  fullPx: number;
  /** Anything smaller than this on screen is left out. */
  minPx: number;
  /** Corners along the longest side of the simplified model. */
  cells: number;
}

/**
 * Coarse copy of a flat-shaded model: corners snap to a grid of `cells` along the longest side,
 * triangles that collapse are dropped. Colours are kept per triangle.
 */
export function simplifyByClustering(source: THREE.BufferGeometry, cells: number): THREE.BufferGeometry {
  const pos = source.getAttribute("position");
  const col = source.getAttribute("color");
  const index = source.getIndex();
  source.computeBoundingBox();
  const box = source.boundingBox!;
  const size = box.getSize(new THREE.Vector3());
  const step = Math.max(size.x, size.y, size.z, 1e-3) / cells;
  const clusters = new Map<number, { x: number; y: number; z: number; n: number; id: number }>();
  const of = (i: number) => {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = Math.round((x - box.min.x) / step) + 512 * (Math.round((y - box.min.y) / step) + 512 * Math.round((z - box.min.z) / step));
    let c = clusters.get(key);
    if (!c) {
      c = { x: 0, y: 0, z: 0, n: 0, id: clusters.size };
      clusters.set(key, c);
    }
    c.x += x;
    c.y += y;
    c.z += z;
    c.n += 1;
    return c;
  };
  const corners = index ? index.count : pos.count;
  const at = (k: number): number => (index ? index.getX(k) : k);
  const triangles: { a: number; c: ReturnType<typeof of>[] }[] = [];
  for (let k = 0; k + 2 < corners; k += 3) triangles.push({ a: at(k), c: [of(at(k)), of(at(k + 1)), of(at(k + 2))] });
  const seen = new Set<number>();
  const outPos: number[] = [];
  const outCol: number[] = [];
  for (const t of triangles) {
    const [a, b, c] = t.c as [ReturnType<typeof of>, ReturnType<typeof of>, ReturnType<typeof of>];
    if (a === b || b === c || a === c) continue;
    const low = Math.min(a.id, b.id, c.id);
    const high = Math.max(a.id, b.id, c.id);
    const key = (low * 131_072 + (a.id + b.id + c.id - low - high)) * 131_072 + high;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const q of [a, b, c]) {
      outPos.push(q.x / q.n, q.y / q.n, q.z / q.n);
      if (col) outCol.push(col.getX(t.a), col.getY(t.a), col.getZ(t.a));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(outPos, 3));
  if (col) out.setAttribute("color", new THREE.Float32BufferAttribute(outCol, 3));
  out.computeVertexNormals();
  return out;
}

/** Simplified models are kept as long as their original: guests on lifts and pistes share their shapes across rebuilds. */
const coarseShapes = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();
function coarseOf(source: THREE.BufferGeometry, cells: number): THREE.BufferGeometry {
  let known = coarseShapes.get(source);
  if (!known) {
    const shapes = new Map<number, THREE.BufferGeometry>();
    coarseShapes.set(source, (known = shapes));
    source.addEventListener("dispose", () => {
      for (const shape of shapes.values()) shape.dispose();
      shapes.clear();
    });
  }
  let coarse = known.get(cells);
  if (!coarse) {
    coarse = simplifyByClustering(source, cells);
    // A model that is simple already, or falls apart, keeps its shape
    if (triangleCount(coarse) < 12 || triangleCount(coarse) > triangleCount(source) * 0.75) coarse = source.clone();
    known.set(cells, coarse);
  }
  return coarse;
}

const triangleCount = (g: THREE.BufferGeometry): number => (g.getIndex()?.count ?? g.getAttribute("position")?.count ?? 0) / 3;

class LodMesh {
  private near: THREE.InstancedMesh | null = null;
  private far: THREE.InstancedMesh | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private cells = 0;
  private version = -1;
  private count = -1;
  /** x, y, z, radius per instance. */
  private spheres = new Float32Array(0);

  constructor(
    private readonly scene: THREE.Object3D,
    readonly source: THREE.InstancedMesh,
    private readonly finer = 1,
  ) {
    source.layers.mask = NO_LAYER;
  }

  private rebuild(cells: number): void {
    const { source } = this;
    if (this.geometry !== source.geometry || this.cells !== cells) {
      this.cells = cells;
      this.dropMeshes();
      this.geometry = source.geometry;
      this.near = this.make(source.geometry);
      this.far = this.make(this.finer ? coarseOf(source.geometry, cells * this.finer) : source.geometry);
    }
    const need = Math.max(16, source.count);
    for (const mesh of [this.near!, this.far!]) {
      if (mesh.instanceMatrix.count >= need) continue;
      const room = Math.ceil(need * 1.3);
      mesh.dispose();
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(room * 16), 16).setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(THREE.DynamicDrawUsage);
    }
    // Moving guests come by here every frame, their shape never changes
    if (!source.geometry.boundingSphere) source.geometry.computeBoundingSphere();
    const ball = source.geometry.boundingSphere!;
    if (this.spheres.length < source.count * 4) this.spheres = new Float32Array(Math.ceil(source.count * 1.3) * 4);
    const m = source.instanceMatrix.array;
    for (let i = 0; i < source.count; i += 1) {
      const o = i * 16;
      const { x, y, z } = ball.center;
      this.spheres[i * 4] = m[o]! * x + m[o + 4]! * y + m[o + 8]! * z + m[o + 12]!;
      this.spheres[i * 4 + 1] = m[o + 1]! * x + m[o + 5]! * y + m[o + 9]! * z + m[o + 13]!;
      this.spheres[i * 4 + 2] = m[o + 2]! * x + m[o + 6]! * y + m[o + 10]! * z + m[o + 14]!;
      const scale = Math.max(
        Math.hypot(m[o]!, m[o + 1]!, m[o + 2]!),
        Math.hypot(m[o + 4]!, m[o + 5]!, m[o + 6]!),
        Math.hypot(m[o + 8]!, m[o + 9]!, m[o + 10]!),
      );
      this.spheres[i * 4 + 3] = ball.radius * scale;
    }
    this.version = source.instanceMatrix.version;
    this.count = source.count;
  }

  private make(geometry: THREE.BufferGeometry): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, this.source.material, 16);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(16 * 3), 3);
    mesh.frustumCulled = false;
    mesh.renderOrder = this.source.renderOrder;
    mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  private dropMeshes(): void {
    for (const mesh of [this.near, this.far]) {
      if (!mesh) continue;
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.near = null;
    this.far = null;
  }

  /** `true` if the instances changed since the last frame. */
  get stale(): boolean {
    return this.geometry !== this.source.geometry || this.version !== this.source.instanceMatrix.version || this.count !== this.source.count;
  }

  update(planes: Float32Array, eye: THREE.Vector3, pxPerUnit: number, settings: NatureLodSettings, margin: number, moved: boolean): void {
    const { source } = this;
    let shown = source.count > 0;
    for (let o: THREE.Object3D | null = source; o && shown; o = o.parent) shown = o.visible;
    if (!shown) {
      if (this.near) this.near.visible = false;
      if (this.far) this.far.visible = false;
      return;
    }
    const wasHidden = !this.near || (!this.near.visible && !this.far!.visible);
    if (this.stale || this.cells !== settings.cells) this.rebuild(settings.cells);
    else if (!moved && !wasHidden) return;
    const near = this.near!;
    const far = this.far!;
    near.castShadow = far.castShadow = source.castShadow;
    near.receiveShadow = far.receiveShadow = source.receiveShadow;
    const s = this.spheres;
    const from = source.instanceMatrix.array;
    const tint = source.instanceColor?.array;
    let n = 0;
    let f = 0;
    for (let i = 0; i < source.count; i += 1) {
      const x = s[i * 4]!;
      const y = s[i * 4 + 1]!;
      const z = s[i * 4 + 2]!;
      const r = s[i * 4 + 3]!;
      if (r <= 0) continue;
      let inside = true;
      for (let p = 0; p < 20 && inside; p += 4) inside = planes[p]! * x + planes[p + 1]! * y + planes[p + 2]! * z + planes[p + 3]! >= -(r + margin);
      if (!inside) continue;
      const px = (r * pxPerUnit) / Math.max(1, Math.hypot(x - eye.x, y - eye.y, z - eye.z) - r);
      if (px < settings.minPx) continue;
      const close = !this.finer || px >= settings.fullPx;
      const to = close ? near : far;
      const slot = close ? n++ : f++;
      const matrix = to.instanceMatrix.array;
      for (let k = 0; k < 16; k += 1) matrix[slot * 16 + k] = from[i * 16 + k]!;
      const color = to.instanceColor!.array;
      for (let k = 0; k < 3; k += 1) color[slot * 3 + k] = tint ? tint[i * 3 + k]! : 1;
    }
    this.commit(near, n);
    this.commit(far, f);
  }

  private commit(mesh: THREE.InstancedMesh, count: number): void {
    mesh.visible = count > 0;
    finishInstances(mesh, count);
  }

  drawn(): { full: number; coarse: number; triangles: number } {
    const n = this.near?.visible ? this.near.count : 0;
    const f = this.far?.visible ? this.far.count : 0;
    return { full: n, coarse: f, triangles: (this.near ? n * triangleCount(this.near.geometry) : 0) + (this.far ? f * triangleCount(this.far.geometry) : 0) };
  }

  dispose(): void {
    this.dropMeshes();
  }
}

export class NatureLod {
  private readonly items: LodMesh[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly combined = new THREE.Matrix4();
  private readonly last = new THREE.Matrix4();
  private readonly planes = new Float32Array(24);
  private readonly eye = new THREE.Vector3();
  private lastHeight = 0;
  private lastSettings = "";

  constructor(private readonly scene: THREE.Object3D) {}

  /** `finer`: how much finer than usual the far model is. 0 = always the full model, only left out when out of view. */
  add(source: THREE.InstancedMesh, finer = 1): void {
    this.items.push(new LodMesh(this.scene, source, finer));
  }

  /** Take over exactly these meshes: new ones join, ones that are gone leave. For layers that rebuild their guests. */
  track(sources: readonly THREE.InstancedMesh[]): void {
    if (sources.length === this.items.length && sources.every((source, i) => this.items[i]!.source === source)) return;
    const known = new Map(this.items.map((item) => [item.source, item]));
    this.items.length = 0;
    for (const source of sources) {
      this.items.push(known.get(source) ?? new LodMesh(this.scene, source));
      known.delete(source);
    }
    for (const item of known.values()) item.dispose();
  }

  /** `height`: drawing height in pixels. `margin`: extra metres around the view, for shadows falling into it. */
  update(camera: THREE.Camera, height: number, settings: NatureLodSettings, margin: number): void {
    camera.updateMatrixWorld();
    this.combined.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const stamp = `${settings.fullPx}/${settings.minPx}/${settings.cells}/${margin}`;
    const moved = height !== this.lastHeight || stamp !== this.lastSettings || !this.combined.equals(this.last);
    if (moved) {
      this.lastSettings = stamp;
      this.last.copy(this.combined);
      this.lastHeight = height;
      this.frustum.setFromProjectionMatrix(this.combined);
      this.frustum.planes.forEach((plane, i) => {
        this.planes[i * 4] = plane.normal.x;
        this.planes[i * 4 + 1] = plane.normal.y;
        this.planes[i * 4 + 2] = plane.normal.z;
        this.planes[i * 4 + 3] = plane.constant;
      });
      this.eye.setFromMatrixPosition(camera.matrixWorld);
    }
    // projectionMatrix[5] = 1 / tan(fov / 2)
    const pxPerUnit = (camera.projectionMatrix.elements[5]! * height) / 2;
    for (const item of this.items) item.update(this.planes, this.eye, pxPerUnit, settings, margin, moved);
  }

  stats(): { full: number; coarse: number; triangles: number } {
    const sum = { full: 0, coarse: 0, triangles: 0 };
    for (const item of this.items) {
      const d = item.drawn();
      sum.full += d.full;
      sum.coarse += d.coarse;
      sum.triangles += d.triangles;
    }
    return sum;
  }

  dispose(): void {
    for (const item of this.items) item.dispose();
    this.items.length = 0;
  }
}
