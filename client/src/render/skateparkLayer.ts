/** Skate parks of the city: one mesh each, built anew only when its pieces or the ground change. */
import * as THREE from "three";
import { cellsWith, SKATE_HALF, SKATE_SHAPES, ServiceKind, skateSite, skateSites, skateSlope, type CityState, type SkatePiece } from "../../../shared/src/index.ts";
import { SkateCrowd } from "./skateCrowd.ts";
import { skateparkGeometry } from "./skateModels.ts";

export class SkateparkLayer {
  readonly group = new THREE.Group();
  private readonly parks = new Map<number, { mesh: THREE.Mesh; sign: string }>();
  readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 });
  private readonly mark = new THREE.Group();
  private readonly crowd = new SkateCrowd();
  private held: { cell: number; pieces: SkatePiece[] } | null = null;
  private seen = { services: null as unknown, revision: -1, terrain: -1, parks: null as unknown };

  constructor() {
    this.mark.visible = false;
    const paint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 4; i += 1) this.mark.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), paint));
    this.mark.add(new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 3).rotateX(Math.PI / 2).scale(1, 0.12, 1), paint));
    this.group.add(this.mark, this.crowd.group);
  }

  get meshes(): THREE.Mesh[] {
    return [...this.parks.values()].map((p) => p.mesh);
  }

  /** While somebody builds: show these pieces instead of the saved ones. */
  hold(city: CityState, cell: number, pieces: SkatePiece[] | null): boolean {
    this.held = pieces ? { cell, pieces } : null;
    this.seen.revision = -1;
    return this.sync(city);
  }

  /** Frame around the piece in the hand, with an arrow for the way up. */
  setMark(city: CityState, cell: number, piece: SkatePiece | null): void {
    this.mark.visible = piece !== null;
    if (!piece) return;
    const site = skateSite(city, cell);
    this.mark.position.set(site.x + piece.x, site.y + 0.06, site.z + piece.z);
    this.mark.rotation.y = (piece.r * Math.PI) / 4;
    const shape = SKATE_SHAPES[piece.k];
    const [w, d] = [shape.w / 2 + 0.25, shape.d / 2 + 0.25];
    for (const [i, bar] of this.mark.children.entries()) {
      const across = i < 2;
      const side = i % 2 ? 1 : -1;
      if (i === 4) bar.position.set(0, 0, -d - 0.9);
      else {
        bar.scale.set(across ? w * 2 + 0.2 : 0.2, 0.08, across ? 0.2 : d * 2 + 0.2);
        bar.position.set(across ? 0 : side * w, 0, across ? side * d : 0);
      }
    }
  }

  /** Moves the skaters of the park nearby. */
  update(dt: number, city: CityState, camera: THREE.Camera | null): void {
    if (this.parks.size > 0 || this.crowd.busy) this.crowd.update(dt, () => skateSites(city), camera, this.held !== null);
  }

  /** True when something had to be drawn anew. */
  sync(city: CityState): boolean {
    const terrain = city.terrainDeltas?.rev ?? 0;
    const parks = city.progress?.skateparks;
    if (this.seen.services === city.services && this.seen.revision === city.revision && this.seen.terrain === terrain && this.seen.parks === parks) return false;
    this.seen = { services: city.services, revision: city.revision, terrain, parks };
    let changed = false;
    const cells = new Set(cellsWith(city.services, ServiceKind.Skatepark));
    for (const [cell, park] of this.parks) {
      if (cells.has(cell)) continue;
      this.group.remove(park.mesh);
      park.mesh.geometry.dispose();
      this.parks.delete(cell);
      changed = true;
    }
    for (const cell of cells) {
      const site = skateSite(city, cell);
      const pieces = this.held?.cell === cell ? this.held.pieces : site.pieces;
      const depth = skateSlope(city, cell) + 0.6;
      const sign = `${site.x},${site.y.toFixed(3)},${site.z},${depth.toFixed(2)};` + pieces.map((p) => `${p.k}${p.x},${p.z},${p.r},${p.c}`).join(";");
      const known = this.parks.get(cell);
      if (known?.sign === sign) continue;
      const geometry = skateparkGeometry(pieces, depth);
      geometry.computeBoundingSphere();
      const mesh = known?.mesh ?? new THREE.Mesh(geometry, this.material);
      if (known) {
        known.mesh.geometry.dispose();
        known.mesh.geometry = geometry;
        known.sign = sign;
      } else {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.parks.set(cell, { mesh, sign });
      }
      mesh.position.set(site.x, site.y, site.z);
      changed = true;
    }
    return changed;
  }

  /** Where a ray meets the slab, in metres from its middle. */
  pick(city: CityState, cell: number, ray: THREE.Ray): { x: number; z: number } | null {
    const site = skateSite(city, cell);
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    const t = (site.y - ray.origin.y) / ray.direction.y;
    if (t < 0) return null;
    const x = ray.origin.x + ray.direction.x * t - site.x;
    const z = ray.origin.z + ray.direction.z * t - site.z;
    return Math.abs(x) <= SKATE_HALF + 1.5 && Math.abs(z) <= SKATE_HALF + 1.5 ? { x, z } : null;
  }
}
