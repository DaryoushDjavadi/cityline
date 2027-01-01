import * as THREE from "three";

/**
 * Coarser twins of small models for the view from afar. Corners snap to a grid of `cells` along the longest side and
 * take over everything from one corner of the original (colour, normal, picture, axle …), so every material still fits.
 */
function coarseCopy(source: THREE.BufferGeometry, cells: number): THREE.BufferGeometry {
  const pos = source.getAttribute("position");
  const index = source.getIndex();
  source.computeBoundingBox();
  const size = source.boundingBox!.getSize(new THREE.Vector3());
  const min = source.boundingBox!.min;
  const step = Math.max(size.x, size.y, size.z, 1e-3) / cells;
  const first = new Map<number, number>();
  const of = (i: number): number => {
    const key = Math.round((pos.getX(i) - min.x) / step) + 512 * (Math.round((pos.getY(i) - min.y) / step) + 512 * Math.round((pos.getZ(i) - min.z) / step));
    const known = first.get(key);
    if (known !== undefined) return known;
    first.set(key, i);
    return i;
  };
  const corners = index ? index.count : pos.count;
  const seen = new Set<string>();
  /** Place comes from the grid, everything else from the triangle itself: colours do not run into each other. */
  const place: number[] = [];
  const look: number[] = [];
  for (let k = 0; k + 2 < corners; k += 3) {
    const raw = [0, 1, 2].map((d) => (index ? index.getX(k + d) : k + d));
    const [a, b, c] = raw.map(of) as [number, number, number];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((p, q) => p - q).join();
    if (seen.has(key)) continue;
    seen.add(key);
    place.push(a, b, c);
    look.push(...raw);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, from] of Object.entries(source.attributes)) {
    // What belongs to a whole instance is shared
    if ((from as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) {
      out.setAttribute(name, from);
      continue;
    }
    const data = new Float32Array(place.length * from.itemSize);
    const list = name === "position" ? place : look;
    for (let i = 0; i < list.length; i += 1) for (let j = 0; j < from.itemSize; j += 1) data[i * from.itemSize + j] = from.getComponent(list[i]!, j);
    out.setAttribute(name, new THREE.BufferAttribute(data, from.itemSize));
  }
  out.boundingBox = source.boundingBox!.clone();
  out.computeBoundingSphere();
  return out;
}

const triangles = (g: THREE.BufferGeometry): number => (g.getIndex()?.count ?? g.getAttribute("position").count) / 3;

/** The coarse twin, or the model itself where a twin saves nothing. */
export function farShape(source: THREE.BufferGeometry, cells: number): THREE.BufferGeometry {
  const coarse = coarseCopy(source, cells);
  const n = triangles(coarse);
  if (n < 12 || n > triangles(source) * 0.7) {
    coarse.dispose();
    return source;
  }
  return coarse;
}

/** Swaps the shape of meshes between near and far. Twins are made when first needed, at most one per picture. */
export class FarShapes {
  private readonly pairs = new WeakMap<THREE.Mesh, { full: THREE.BufferGeometry; far: THREE.BufferGeometry }>();
  private made = false;

  constructor(private readonly cells: number) {}

  step(meshes: Iterable<THREE.Mesh>, far: boolean): void {
    this.made = false;
    for (const mesh of meshes) this.put(mesh, far);
  }

  private put(mesh: THREE.Mesh, far: boolean): void {
    let pair = this.pairs.get(mesh);
    // Somebody gave the mesh another model meanwhile
    if (pair && mesh.geometry !== pair.full && mesh.geometry !== pair.far) pair = undefined;
    if (!pair) {
      if (!far || !mesh.visible || this.made) return;
      this.made = true;
      pair = { full: mesh.geometry, far: farShape(mesh.geometry, this.cells) };
      this.pairs.set(mesh, pair);
    }
    const want = far ? pair.far : pair.full;
    if (mesh.geometry !== want) mesh.geometry = want;
  }
}
