/** Draws fences and walls. Built anew only when a piece or the ground under one changed. */
import * as THREE from "three";
import { FENCE_GATE, FENCE_KINDS, FENCE_STEP, fenceAt, fencePoint, fenceProblem, type CityState } from "../../../shared/src/index.ts";
import type { SolidMesh } from "../walk/citySolids.ts";
import { fenceGate, fencePost, fenceRun, fenceTower } from "./fenceModels.ts";
import { streetGround } from "./roadTiles.ts";
import { seasonCaps } from "./seasonLook.ts";

const CASTLE = 8;
const RED = new THREE.Color(0xff5a3c);
const PLAIN = new THREE.Color(0xffffff);

export class FenceLayer {
  readonly group = new THREE.Group();
  /** For walking into them; the list stays the same, the meshes in it may grow. */
  readonly solids: SolidMesh[] = [];
  private readonly parts = new Map<string, SolidMesh>();
  private readonly material = seasonCaps(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86, metalness: 0 }), "fences");
  private readonly ghost = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, transparent: true, opacity: 0.82, emissive: 0xffffff, emissiveIntensity: 0.12 });
  private preview: THREE.InstancedMesh | null = null;
  private previewKind = -1;
  private readonly shapes = new Map<string, THREE.BufferGeometry>();
  private saved: Record<number, number> | undefined;
  private stamp = "";
  private readonly m = new THREE.Matrix4();

  private shape(key: string): THREE.BufferGeometry {
    let geometry = this.shapes.get(key);
    if (!geometry) {
      const kind = Number(key.slice(1));
      geometry = key[0] === "r" ? fenceRun(kind) : key[0] === "g" ? fenceGate(kind) : key[0] === "t" ? fenceTower() : fencePost(kind);
      this.shapes.set(key, geometry);
    }
    return geometry;
  }

  /** The highest drawn ground around a grid point: kerbs and lots meet there. */
  private ground(city: CityState, x: number, z: number): number {
    let y = -Infinity;
    for (const dx of [-0.25, 0.25]) for (const dz of [-0.25, 0.25]) y = Math.max(y, streetGround(city, x + dx, z + dz));
    return y;
  }

  /** A piece lies along its slope, its posts stay upright. */
  private lay(city: CityState, id: number, at: (gx: number, gy: number) => number): THREE.Matrix4 {
    const { gx, gy, dir } = fenceAt(city, id);
    const p = fencePoint(city, gx, gy);
    const a = at(gx, gy);
    const b = at(gx + (dir ? 0 : 1), gy + (dir ? 1 : 0));
    const slope = (b - a) / FENCE_STEP;
    const half = FENCE_STEP / 2;
    return dir === 0
      ? this.m.set(1, 0, 0, p.x + half, slope, 1, 0, (a + b) / 2, 0, 0, 1, p.z, 0, 0, 0, 1)
      : this.m.set(0, 0, -1, p.x, slope, 1, 0, (a + b) / 2, 1, 0, 0, p.z + half, 0, 0, 0, 1);
  }

  /** `built` changes with houses and streets; the revision covers the ground. */
  sync(city: CityState, built: string): void {
    const saved = city.progress?.fences;
    const stamp = saved ? `${city.revision}|${built}` : "";
    if (stamp === this.stamp && saved === this.saved) return;
    this.stamp = stamp;
    this.saved = saved;
    const wanted = new Map<string, number[]>();
    const put = (key: string, m: THREE.Matrix4): void => {
      const list = wanted.get(key) ?? [];
      if (list.length === 0) wanted.set(key, list);
      list.push(...m.elements);
    };
    const heights = new Map<number, number>();
    const row = city.width * 2 + 1;
    const at = (gx: number, gy: number): number => {
      const key = gy * row + gx;
      let y = heights.get(key);
      if (y === undefined) {
        const p = fencePoint(city, gx, gy);
        heights.set(key, (y = this.ground(city, p.x, p.z)));
      }
      return y;
    };
    /** Grid point -> the sturdiest kind there and which ways pieces leave it. */
    const points = new Map<number, { kind: number; ways: number }>();
    for (const [key, value] of Object.entries(saved ?? {})) {
      const id = Number(key);
      const kind = value & 15;
      if (!FENCE_KINDS[kind] || fenceProblem(city, id)) continue;
      put(`${value & FENCE_GATE ? "g" : "r"}${kind}`, this.lay(city, id, at));
      const { gx, gy, dir } = fenceAt(city, id);
      const ends = dir === 0 ? [[gx, gy, 1], [gx + 1, gy, 2]] : [[gx, gy, 4], [gx, gy + 1, 8]];
      for (const [x, y, way] of ends as [number, number, number][]) {
        const point = points.get(y * row + x);
        if (point) {
          point.kind = Math.max(point.kind, kind);
          point.ways |= way;
        } else points.set(y * row + x, { kind, ways: way });
      }
    }
    for (const [key, { kind, ways }] of points) {
      const [gx, gy] = [key % row, Math.floor(key / row)];
      const straight = ways === 3 || ways === 12;
      if (kind === CASTLE && straight) continue;
      const p = fencePoint(city, gx, gy);
      put(kind === CASTLE ? "t8" : `p${kind}`, this.m.makeTranslation(p.x, at(gx, gy), p.z));
    }
    for (const [key, part] of this.parts) if (!wanted.has(key)) {
      part.mesh.count = 0;
      part.mesh.visible = false;
    }
    for (const [key, list] of wanted) this.fill(key, list);
  }

  private fill(key: string, list: number[]): void {
    const count = list.length / 16;
    let part = this.parts.get(key);
    if (!part || part.mesh.instanceMatrix.count < count) {
      const mesh = new THREE.InstancedMesh(this.shape(key), this.material, Math.ceil(count * 1.5) + 16);
      mesh.castShadow = mesh.receiveShadow = true;
      if (part) {
        this.group.remove(part.mesh);
        part.mesh.dispose();
        part.mesh = mesh;
      } else {
        part = { mesh };
        this.parts.set(key, part);
        this.solids.push(part);
      }
      this.group.add(mesh);
    }
    const { mesh } = part;
    (mesh.instanceMatrix.array as Float32Array).set(list);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.count = count;
    mesh.visible = true;
    mesh.computeBoundingSphere();
  }

  /** While dragging: the pieces to come, red where nothing can stand. `value` -1 shows what goes. */
  show(city: CityState, ids: readonly number[], value: number): void {
    if (this.preview) this.preview.visible = ids.length > 0;
    if (ids.length === 0) return;
    const away = value < 0;
    const kind = away ? city.progress?.fences?.[ids[0]!] ?? 0 : value;
    if (!this.preview || this.previewKind !== kind || this.preview.instanceMatrix.count < ids.length) {
      if (this.preview) {
        this.group.remove(this.preview);
        this.preview.dispose();
      }
      this.preview = new THREE.InstancedMesh(this.shape(`${kind & FENCE_GATE ? "g" : "r"}${kind & 15}`), this.ghost, ids.length + 64);
      this.preview.frustumCulled = false;
      this.previewKind = kind;
      this.group.add(this.preview);
    }
    const at = (gx: number, gy: number): number => {
      const p = fencePoint(city, gx, gy);
      return this.ground(city, p.x, p.z) + 0.03;
    };
    ids.forEach((id, i) => {
      this.preview!.setMatrixAt(i, this.lay(city, id, at));
      this.preview!.setColorAt(i, away || fenceProblem(city, id) ? RED : PLAIN);
    });
    this.preview.count = ids.length;
    this.preview.instanceMatrix.needsUpdate = true;
    if (this.preview.instanceColor) this.preview.instanceColor.needsUpdate = true;
  }
}
