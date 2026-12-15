/**
 * Concept-art 2×2 flat rides: Karussell, Riesenrad and Autoscooter. Each sits on four park
 * tiles (4×4 world units). Open rides animate; a lap timer docks the shared visitor queue.
 */
import * as THREE from "three";
import {
  FLAT_INFO,
  PARK_SIZE,
  PARK_TILE,
  flatTiles,
  parkXY,
  type FlatKind,
  type FlatRide,
} from "../../../shared/src/index.ts";
import { box, compose, cylPart as cyl, type Part } from "./models.ts";

const PARK_HALF = (PARK_SIZE * PARK_TILE) / 2;

export function flatWorld(tile: number): { x: number; z: number } {
  const tiles = flatTiles(tile);
  if (tiles.length === 0) return { x: 0, z: 0 };
  // Center of the 2×2: midway between the first (NW) and last (SE) tile centres.
  const a = tileCenter(tiles[0]);
  const b = tileCenter(tiles[3] ?? tiles[0]);
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

function tileCenter(tile: number): { x: number; z: number } {
  const { x, y } = parkXY(tile);
  return { x: (x + 0.5) * PARK_TILE - PARK_HALF, z: (y + 0.5) * PARK_TILE - PARK_HALF };
}

const WOOD = 0x8a5a34;
const CREAM = 0xf4ead2;
const RED = 0xe24a32;
const GOLD = 0xf2c22e;
const BLUE = 0x2e6fd0;
const TEAL = 0x4ab0c8;

function carouselParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.6, 0.12, 3.6, 0xcfc4ae),
    cyl(0, 0.18, 0, 1.7, 0.2, 0x8ec8a0),
    cyl(0, 1.15, 0, 0.1, 1.9, GOLD),
    cyl(0, 0.55, 0, 0.28, 0.5, RED),
  ];
  const spin: Part[] = [
    { shape: "cone", x: 0, y: 2.35, z: 0, sx: 1.85, sy: 0.55, sz: 1.85, color: RED },
    { shape: "cone", x: 0, y: 2.36, z: 0, sx: 1.7, sy: 0.48, sz: 1.7, color: CREAM, ry: Math.PI / 8 },
    cyl(0, 2.62, 0, 0.16, 0.22, GOLD),
  ];
  const colors = [RED, BLUE, GOLD, 0x58b84a, 0xe8529a, 0xf28a3c, TEAL, 0x9a5ad0];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.sin(a) * 1.15;
    const z = Math.cos(a) * 1.15;
    spin.push(cyl(x, 1.15, z, 0.03, 1.5, 0xdcdcdc));
    spin.push(box(x, 0.62, z, 0.22, 0.12, 0.38, colors[i], { ry: a }));
    spin.push(box(x, 0.92, z, 0.16, 0.46, 0.12, colors[i], { ry: a }));
    spin.push(cyl(x, 1.2, z, 0.1, 0.16, 0xf0cfa6));
  }
  return { base, spin };
}

function wheelParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.6, 0.12, 3.6, 0xcfc4ae),
    box(-0.55, 1.15, 0, 0.16, 2.3, 0.16, WOOD, { rz: 0.38 }),
    box(0.55, 1.15, 0, 0.16, 2.3, 0.16, WOOD, { rz: -0.38 }),
    box(-0.55, 1.15, 0, 0.16, 2.3, 0.16, WOOD, { rz: -0.38 }),
    box(0.55, 1.15, 0, 0.16, 2.3, 0.16, WOOD, { rz: 0.38 }),
    box(0, 0.18, 0, 1.4, 0.2, 0.7, WOOD),
    cyl(0, 2.35, 0, 0.12, 0.5, 0x8e9aa6, { rx: Math.PI / 2 }),
  ];
  const spin: Part[] = [
    cyl(0, 0, 0, 1.85, 0.08, BLUE, { rx: Math.PI / 2 }),
    cyl(0, 0, 0, 1.55, 0.06, 0x9cc4f2, { rx: Math.PI / 2 }),
    cyl(0, 0, 0, 0.22, 0.18, GOLD, { rx: Math.PI / 2 }),
  ];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    spin.push(box(0, 0, 0, 0.06, 3.5, 0.06, 0x4a6aa0, { rz: a, rx: Math.PI / 2 }));
    const x = Math.sin(a) * 1.55;
    const y = Math.cos(a) * 1.55;
    const color = i % 2 ? RED : CREAM;
    spin.push(box(x, y, 0, 0.32, 0.28, 0.38, color));
  }
  return { base, spin };
}

function bumperParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.7, 0.12, 3.7, 0xcfc4ae),
    cyl(0, 0.16, 0, 1.7, 0.16, 0x3a4a5a),
    cyl(0, 0.34, 0, 1.72, 0.22, RED),
    cyl(0, 0.34, 0, 1.52, 0.18, 0x2a2e36),
    box(0, 0.55, -1.55, 1.2, 0.7, 0.28, CREAM),
    box(0, 0.95, -1.55, 1.3, 0.1, 0.36, RED),
  ];
  const spin: Part[] = [];
  const colors = [RED, BLUE, GOLD, 0x58b84a, 0xe8529a, TEAL];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const r = 0.7 + (i % 2) * 0.25;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    // Face along the circle (tangent), not outward.
    const ry = a + Math.PI / 2;
    const fx = Math.cos(a) * 0.22;
    const fz = -Math.sin(a) * 0.22;
    // Low chassis and body.
    spin.push(box(x, 0.30, z, 0.46, 0.10, 0.30, colors[i], { ry }));
    spin.push(box(x, 0.40, z, 0.40, 0.12, 0.26, colors[i], { ry }));
    // Front and back bumpers.
    spin.push(box(x + fx, 0.32, z + fz, 0.08, 0.10, 0.32, CREAM, { ry }));
    spin.push(box(x - fx, 0.32, z - fz, 0.08, 0.10, 0.32, CREAM, { ry }));
    // Small cabin and a driver.
    spin.push(box(x - fx * 0.25, 0.56, z - fz * 0.25, 0.20, 0.16, 0.22, 0xf2efe8, { ry }));
    spin.push(box(x - fx * 0.25, 0.66, z - fz * 0.25, 0.18, 0.06, 0.16, 0x8ec8ea, { ry }));
    spin.push(cyl(x - fx * 0.25, 0.72, z - fz * 0.25, 0.07, 0.12, 0xf0cfa6));
  }
  return { base, spin };
}

/** Aussichtsplattform: slim tower with a fixed deck on top; the glass cabin rides up the shaft and back down. */
function towerParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.6, 0.12, 3.6, 0xcfc4ae),
    cyl(0, 0.3, 0, 1.15, 0.36, 0x8e8a80),
    cyl(0, 0.34, 0, 0.62, 0.5, 0xe8e2d2),
    cyl(0, 4.4, 0, 0.3, 8.2, 0xd8d2c2),
    cyl(0, 2.2, 0, 0.36, 0.14, RED),
    cyl(0, 4.4, 0, 0.36, 0.14, CREAM),
    cyl(0, 6.6, 0, 0.36, 0.14, RED),
    // Fixed deck with railing and a little roof.
    cyl(0, 8.55, 0, 1.2, 0.22, 0xe8e2d2),
    cyl(0, 8.7, 0, 1.22, 0.06, RED),
    cyl(0, 9.1, 0, 1.12, 0.08, 0xb8c4cc),
    { shape: "cone", x: 0, y: 9.75, z: 0, sx: 1.35, sy: 0.8, sz: 1.35, color: RED },
    cyl(0, 10.3, 0, 0.05, 0.5, GOLD),
  ];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    base.push(cyl(Math.sin(a) * 1.05, 8.95, Math.cos(a) * 1.05, 0.035, 0.7, 0xdcdcdc));
  }
  const spin: Part[] = [
    cyl(0, 0, 0, 0.72, 0.78, 0x8ec8ea),
    cyl(0, 0.42, 0, 0.8, 0.1, RED),
    cyl(0, -0.4, 0, 0.8, 0.1, 0x6a7078),
    cyl(0, 0, 0, 0.74, 0.1, 0xf4f0e6),
  ];
  return { base, spin };
}

const BUILDERS: Record<FlatKind, () => { base: Part[]; spin: Part[] }> = {
  carousel: carouselParts,
  wheel: wheelParts,
  bumper: bumperParts,
  tower: towerParts,
};

/** Lowest and highest point of the tower cabin (spin group y). */
const TOWER_LOW = 0.75;
const TOWER_HIGH = 7.9;

type RideMesh = {
  id: number;
  kind: FlatKind;
  tile: number;
  state: string;
  root: THREE.Group;
  spin: THREE.Group;
  lap: number;
  dock: number;
};

export class FlatLayer {
  readonly group = new THREE.Group();
  onDock: (id: number) => void = () => undefined;
  private readonly rides = new Map<number, RideMesh>();
  private readonly cache = new Map<FlatKind, { base: THREE.BufferGeometry; spin: THREE.BufferGeometry }>();
  private readonly material: THREE.MeshStandardMaterial;
  private ghost: THREE.Group | null = null;
  private ghostKey = "";

  constructor(scene: THREE.Scene, material: THREE.MeshStandardMaterial) {
    this.material = material;
    scene.add(this.group);
  }

  private geom(kind: FlatKind): { base: THREE.BufferGeometry; spin: THREE.BufferGeometry } {
    let hit = this.cache.get(kind);
    if (!hit) {
      const parts = BUILDERS[kind]();
      hit = { base: compose(parts.base), spin: compose(parts.spin) };
      this.cache.set(kind, hit);
    }
    return hit;
  }

  setFlats(flats: FlatRide[]): void {
    const keep = new Set(flats.map((flat) => flat.id));
    for (const [id, mesh] of this.rides) {
      if (keep.has(id)) continue;
      this.group.remove(mesh.root);
      this.rides.delete(id);
    }
    for (const flat of flats) {
      let mesh = this.rides.get(flat.id);
      if (!mesh || mesh.kind !== flat.kind || mesh.tile !== flat.tile) {
        if (mesh) this.group.remove(mesh.root);
        mesh = this.build(flat);
        this.rides.set(flat.id, mesh);
        this.group.add(mesh.root);
      }
      // A broken ride stands still until a mechanic has fixed it.
      mesh.state = flat.broken ? "closed" : flat.state;
      mesh.lap = FLAT_INFO[flat.kind].lap;
      const at = flatWorld(flat.tile);
      mesh.root.position.set(at.x, 0, at.z);
      // 0.138: flat rides can be turned in 90° steps (Drehen); the 2×2 footprint stays the same.
      mesh.root.rotation.y = ((flat.rot ?? 0) % 4) * (Math.PI / 2);
    }
  }

  /** Wheel: the group sits on the axle so rotation.z spins the disc in place, not around the ground. */
  private spinGroup(kind: FlatKind, disc: THREE.Object3D): THREE.Group {
    const spin = new THREE.Group();
    if (kind === "wheel") spin.position.y = 2.35;
    if (kind === "tower") spin.position.y = TOWER_LOW;
    spin.add(disc);
    return spin;
  }

  private build(flat: FlatRide): RideMesh {

    const geom = this.geom(flat.kind);
    const root = new THREE.Group();
    const base = new THREE.Mesh(geom.base, this.material);
    const spin = this.spinGroup(flat.kind, new THREE.Mesh(geom.spin, this.material));
    root.add(base, spin);
    root.userData.flatId = flat.id;
    return { id: flat.id, kind: flat.kind, tile: flat.tile, state: flat.state, root, spin, lap: FLAT_INFO[flat.kind].lap, dock: 0 };
  }

  /** 2×2 placement ghost: a tinted copy of the ride, or hidden. */
  setGhost(kind: FlatKind | null, tile: number, ok: boolean, rot = 0): void {
    const key = kind ? `${kind}:${tile}:${ok}:${rot}` : "";
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    if (this.ghost) {
      this.group.remove(this.ghost);
      // 0.138: the tinted ghost material is made per ghost — free it (it leaked on every hover move before).
      const tinted = (this.ghost.children[0] as THREE.Mesh | undefined)?.material;
      if (tinted && !Array.isArray(tinted)) tinted.dispose();
      this.ghost = null;
    }
    if (!kind || tile < 0) return;
    const geom = this.geom(kind);
    const root = new THREE.Group();
    const tint = new THREE.MeshStandardMaterial({
      color: ok ? 0xa8ffa0 : 0xff7a6a,
      emissive: ok ? 0x1a4a1a : 0x5a1410,
      transparent: true,
      opacity: 0.72,
      roughness: 0.7,
    });
    root.add(new THREE.Mesh(geom.base, tint), this.spinGroup(kind, new THREE.Mesh(geom.spin, tint)));
    const at = flatWorld(tile);
    root.position.set(at.x, 0.04, at.z);
    root.rotation.y = (rot % 4) * (Math.PI / 2);
    this.ghost = root;
    this.group.add(root);
  }

  update(dt: number): void {
    for (const id of this.step(dt)) this.onDock(id);
  }

  /** Advance flat rides; returns ids that finished a lap (boarding pulse). */
  step(dt: number): number[] {
    const docks: number[] = [];
    for (const mesh of this.rides.values()) {
      const running = mesh.state === "open" || mesh.state === "test";
      if (!running) {
        // The tower cabin glides back down when the ride stops.
        if (mesh.kind === "tower" && mesh.spin.position.y > TOWER_LOW) mesh.spin.position.y = Math.max(TOWER_LOW, mesh.spin.position.y - dt * 2.4);
        continue;
      }
      const speed = mesh.kind === "wheel" ? 0.35 : mesh.kind === "carousel" ? 0.9 : 1.4;
      if (mesh.kind === "tower") {
        // Up for the first half of the lap, back down for the second.
        const phase = mesh.dock / Math.max(1, mesh.lap);
        mesh.spin.position.y = TOWER_LOW + ((1 - Math.cos(phase * Math.PI * 2)) / 2) * (TOWER_HIGH - TOWER_LOW);
        mesh.spin.rotation.y += dt * 0.25;
      } else if (mesh.kind === "bumper") {
        mesh.spin.rotation.y += dt * speed;
      } else if (mesh.kind === "wheel") {
        mesh.spin.rotation.z -= dt * speed;
      } else {
        mesh.spin.rotation.y += dt * speed;
      }
      mesh.dock += dt;
      if (mesh.dock >= mesh.lap) {
        mesh.dock -= mesh.lap;
        docks.push(mesh.id);
      }
    }
    return docks;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const geom of this.cache.values()) {
      geom.base.dispose();
      geom.spin.dispose();
    }
    this.cache.clear();
    this.rides.clear();
  }
}
