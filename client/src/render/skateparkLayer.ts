/** Skate parks of the city: one mesh each, built anew only when its pieces or the ground change. */
import * as THREE from "three";
import { cellsWith, isPierStreet, onWater, SKATE_GROW, SKATE_SHAPES, streetPieces, ServiceKind, skateBounds, skateSite, skateSites, skateSlope, Zone, type CityState, type SkateExt, type SkatePiece } from "../../../shared/src/index.ts";
import { CitySkateWorld } from "../walk/skateRide.ts";
import { SkateCrowd } from "./skateCrowd.ts";
import { streetGround } from "./roadTiles.ts";
import { skateparkGeometry, streetGeometry } from "./skateModels.ts";

export class SkateparkLayer {
  readonly group = new THREE.Group();
  private readonly parks = new Map<number, { mesh: THREE.Mesh; sign: string }>();
  readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 });
  private readonly mark = new THREE.Group();
  /** Seen through houses as well, otherwise a new piece behind one looks like nothing happened. */
  private readonly paint = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true });
  private readonly through = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false, depthFunc: THREE.GreaterDepth });
  private ghost: THREE.Mesh | null = null;
  private readonly crowd = new SkateCrowd();
  private readonly pulls = new THREE.Group();
  private held: { cell: number; pieces: readonly SkatePiece[]; ext: SkateExt } | null = null;
  private seen = { services: null as unknown, revision: -1, terrain: -1, parks: null as unknown, street: null as unknown };
  /** Free pieces of the city; the one in the hand apart, so that dragging draws only that one. */
  private readonly street = [0, 1].map(() => ({ mesh: null as THREE.Mesh | null, sign: "" }));
  /** Somebody has moved in. */
  private lived = false;
  private heldStreet: { rest: readonly SkatePiece[]; hand: SkatePiece | null } | null = null;

  constructor() {
    this.mark.visible = false;
    const paint = this.paint;
    for (let i = 0; i < 4; i += 1) this.mark.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), paint));
    this.mark.add(new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 3).rotateX(Math.PI / 2).scale(1, 0.12, 1), paint));
    // Broad arrows beside the slab: pull one and the park grows that way
    const pull = new THREE.MeshBasicMaterial({ color: 0xf5b83a });
    const edge = new THREE.MeshBasicMaterial({ color: 0x5b4c58 });
    const arrow = new THREE.Shape([[-3.2, 0], [0, 3.4], [3.2, 0], [1.3, 0], [1.3, -1.8], [-1.3, -1.8], [-1.3, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
    const top = new THREE.ExtrudeGeometry(arrow, { depth: 0.3, bevelEnabled: false }).rotateX(Math.PI / 2);
    const rim = top.clone().scale(1.16, 0.8, 1.16).translate(0, -0.06, 0.12);
    for (let i = 0; i < 4; i += 1) {
      const one = new THREE.Group();
      one.add(new THREE.Mesh(top, pull), new THREE.Mesh(rim, edge));
      this.pulls.add(one);
    }
    this.pulls.visible = false;
    this.group.add(this.mark, this.pulls, this.crowd.group);
  }

  get meshes(): THREE.Mesh[] {
    return [...this.parks.values()].map((p) => p.mesh);
  }

  /** While somebody builds: show these pieces instead of the saved ones. */
  hold(city: CityState, cell: number, pieces: readonly SkatePiece[] | null, ext?: SkateExt): boolean {
    this.held = pieces ? { cell, pieces, ext: ext ?? skateSite(city, cell).ext } : null;
    this.seen.revision = -1;
    return this.sync(city);
  }

  /** While somebody builds in the street. */
  holdStreet(city: CityState, pieces: readonly SkatePiece[] | null, hand: SkatePiece | null, blocked = false): boolean {
    this.paint.color.setHex(blocked ? 0xff6b5b : 0xffffff);
    this.heldStreet = pieces ? { rest: pieces.filter((p) => p !== hand), hand } : null;
    if (hand) this.placeMark(hand, hand.x, streetGround(city, hand.x, hand.z) + 0.08, hand.z);
    else this.mark.visible = false;
    return this.syncStreet(city, this.seen.terrain);
  }

  private syncStreet(city: CityState, terrain: number): boolean {
    const held = this.heldStreet;
    const lists = held ? [held.rest.filter((p) => !isPierStreet(p.k)), held.hand && !isPierStreet(held.hand.k) ? [held.hand] : []] : [streetPieces(city).filter((p) => !isPierStreet(p.k)), []];
    let changed = false;
    this.street.forEach((part, i) => {
      const pieces = lists[i]!;
      // Roads change the ground as well, so its height at each piece belongs to the sign
      const sign = pieces.length ? `${terrain};` + pieces.map((p) => `${p.k}${p.x},${p.z},${p.r},${p.c},${streetGround(city, p.x, p.z).toFixed(2)}`).join(";") : "";
      if (sign === part.sign) return;
      part.sign = sign;
      changed = true;
      part.mesh?.geometry.dispose();
      if (!part.mesh) {
        part.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
        part.mesh.castShadow = part.mesh.receiveShadow = true;
        this.group.add(part.mesh);
      }
      part.mesh.visible = pieces.length > 0;
      part.mesh.geometry = pieces.length ? streetGeometry(pieces, (x, z) => streetGround(city, x, z), (x, z) => onWater(city, x, z)) : new THREE.BufferGeometry();
      if (pieces.length) part.mesh.geometry.computeBoundingSphere();
      if (i === 1) {
        if (!this.ghost) {
          this.ghost = new THREE.Mesh(part.mesh.geometry, this.through);
          this.ghost.renderOrder = 13;
          this.mark.renderOrder = 14;
          this.group.add(this.ghost);
        }
        this.ghost.geometry = part.mesh.geometry;
        this.ghost.visible = pieces.length > 0;
      }
    });
    return changed;
  }

  /** Arrows for growing, null = away. Order as in SkateExt: west, north, east, south. */
  setPulls(city: CityState, cell: number, ext: SkateExt | null): void {
    this.pulls.visible = ext !== null;
    if (!ext) return;
    const site = skateSite(city, cell);
    const at = pullSpots(ext);
    this.pulls.position.set(site.x, site.y + 0.5, site.z);
    this.pulls.children.forEach((one, k) => {
      one.position.set(at[k]!.x, 0, at[k]!.z);
      // The shape points to +z when lying down
      one.rotation.y = [-Math.PI / 2, Math.PI, Math.PI / 2, 0][k]!;
    });
  }

  /** Frame around the piece in the hand, with an arrow for the way up. */
  setMark(city: CityState, cell: number, piece: SkatePiece | null): void {
    this.mark.visible = piece !== null;
    if (!piece) return;
    const site = skateSite(city, cell);
    this.placeMark(piece, site.x + piece.x, site.y + 0.06, site.z + piece.z);
  }

  private placeMark(piece: SkatePiece, x: number, y: number, z: number): void {
    this.mark.visible = true;
    this.mark.position.set(x, y, z);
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
    // At the free ramps by daylight, when somebody lives here
    const hour = (city.tick % 600) / 25;
    const pieces = this.heldStreet || !this.lived || hour < 6.5 || hour > 21 ? [] : streetPieces(city).filter((p) => !isPierStreet(p.k));
    if (this.parks.size > 0 || pieces.length > 0 || this.crowd.busy) this.crowd.update(dt, () => skateSites(city), camera, this.held !== null, { pieces, world: () => new CitySkateWorld(city) });
  }

  /** True when something had to be drawn anew. */
  sync(city: CityState): boolean {
    const terrain = city.terrainDeltas?.rev ?? 0;
    const parks = city.progress?.skateparks;
    if (this.seen.services === city.services && this.seen.revision === city.revision && this.seen.terrain === terrain && this.seen.parks === parks && this.seen.street === city.progress?.street) return false;
    this.seen = { services: city.services, revision: city.revision, terrain, parks, street: city.progress?.street };
    this.lived = city.zones.some((zone, i) => zone === Zone.Residential && city.levels[i]! > 0);
    let changed = this.syncStreet(city, terrain);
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
      const held = this.held?.cell === cell ? this.held : null;
      const pieces = held?.pieces ?? site.pieces;
      const ext = held?.ext ?? site.ext;
      const depth = skateSlope(city, cell, ext) + 0.6;
      const sign = `${ext.join()};${site.x},${site.y.toFixed(3)},${site.z},${depth.toFixed(2)};` + pieces.map((p) => `${p.k}${p.x},${p.z},${p.r},${p.c}`).join(";");
      const known = this.parks.get(cell);
      if (known?.sign === sign) continue;
      const geometry = skateparkGeometry(pieces, depth, 0, 0, skateBounds(ext));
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
    // Ground around the slab counts too: that is where the arrows are and where it grows
    const room = 14 + SKATE_GROW * 10;
    return Math.abs(x) <= 20 + room && Math.abs(z) <= 20 + room ? { x, z } : null;
  }
}

/** Middle of each arrow beside the slab. */
export function pullSpots(ext: SkateExt): { x: number; z: number }[] {
  const b = skateBounds(ext);
  const [cx, cz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
  return [{ x: b.x0 - 4, z: cz }, { x: cx, z: b.z0 - 4 }, { x: b.x1 + 4, z: cz }, { x: cx, z: b.z1 + 4 }];
}
