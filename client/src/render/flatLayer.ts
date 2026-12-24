/**
 * Studio-grade 2×2 flat rides: Karussell, Riesenrad, Autoscooter and Aussichtsturm. Each sits on four park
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
import { ballPart as ball, box, compose, cylPart as cyl, type Part } from "./models.ts";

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
const WOOD_DARK = 0x5c3a22;
const IRON = 0x263830;
const CREAM = 0xf4ead2;
const RED = 0xd94332;
const GOLD = 0xf0be42;
const BLUE = 0x2e6fd0;
const TEAL = 0x3fa8bf;

function carouselParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    // Warm sandstone apron + stepped timber/brass carousel plinth
    box(0, 0.06, 0, 3.76, 0.12, 3.76, 0xcabfa8),
    cyl(0, 0.18, 0, 1.84, 0.16, WOOD_DARK),
    cyl(0, 0.27, 0, 1.78, 0.05, GOLD),
    // Ornamental central column with paneled red/gold core
    cyl(0, 0.7, 0, 0.44, 0.85, RED),
    cyl(0, 0.7, 0, 0.47, 0.12, GOLD),
    cyl(0, 1.15, 0, 0.38, 0.1, CREAM),
    cyl(0, 1.62, 0, 0.28, 0.9, CREAM),
    cyl(0, 1.62, 0, 0.31, 0.1, GOLD),
  ];
  // Perimeter brass railing posts on the stationary apron
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.sin(a) * 1.82;
    const z = Math.cos(a) * 1.82;
    base.push(cyl(x, 0.46, z, 0.035, 0.48, IRON));
    base.push(ball(x, 0.72, z, 0.055, GOLD));
  }

  const spin: Part[] = [
    // Rotating inlaid turntable deck
    cyl(0, 0.31, 0, 1.68, 0.08, 0xc99658),
    cyl(0, 0.355, 0, 1.56, 0.02, 0x2c6a4a),
    // Ornate striped circus canopy with golden cornice & scalloped rim
    cyl(0, 2.08, 0, 1.88, 0.22, RED),
    cyl(0, 2.19, 0, 1.92, 0.06, GOLD),
    cyl(0, 1.96, 0, 1.9, 0.05, GOLD),
    { shape: "cone", x: 0, y: 2.6, z: 0, sx: 1.92, sy: 0.78, sz: 1.92, color: RED },
    { shape: "cone", x: 0, y: 2.61, z: 0, sx: 1.76, sy: 0.72, sz: 1.76, color: CREAM, ry: Math.PI / 8 },
    // Crown finial & spire
    cyl(0, 3.04, 0, 0.2, 0.14, GOLD),
    { shape: "cone", x: 0, y: 3.3, z: 0, sx: 0.14, sy: 0.42, sz: 0.14, color: GOLD },
    ball(0, 3.52, 0, 0.075, CREAM),
  ];
  // Decorative warm canopy rim bulbs
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    spin.push(ball(Math.sin(a) * 1.9, 2.08, Math.cos(a) * 1.9, 0.065, i % 2 === 0 ? 0xfff0b8 : GOLD));
  }
  // 8 sculpted carousel horses at alternating prancing heights
  const horses = [0xf7f2e8, 0xc8884e, 0x3b3530, 0xe8c492, 0xf5efe6, 0x9c5a34, 0xd8a86a, 0x4b423c];
  const saddles = [RED, BLUE, GOLD, 0x38984c, 0xd8488a, 0xe87a2e, TEAL, 0x8648b8];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 1.24 : 1.02;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const hY = i % 2 === 0 ? 0.88 : 0.72;
    const tangent = a + Math.PI / 2;
    const fx = Math.cos(a);
    const fz = -Math.sin(a);
    // Brass pole
    spin.push(cyl(x, 1.18, z, 0.032, 1.68, GOLD));
    // Horse torso & saddle
    spin.push(box(x, hY, z, 0.2, 0.2, 0.44, horses[i], { ry: tangent }));
    spin.push(box(x, hY + 0.07, z, 0.22, 0.09, 0.2, saddles[i], { ry: tangent }));
    // Arching neck & head facing forward along tangent
    spin.push(box(x + fx * 0.18, hY + 0.16, z + fz * 0.18, 0.11, 0.24, 0.12, horses[i], { ry: tangent, rx: 0.35 }));
    spin.push(box(x + fx * 0.24, hY + 0.26, z + fz * 0.24, 0.1, 0.11, 0.18, horses[i], { ry: tangent, rx: -0.2 }));
    // Legs
    spin.push(cyl(x + fx * 0.14, hY - 0.16, z + fz * 0.14, 0.032, 0.22, horses[i], { rx: -0.25 }));
    spin.push(cyl(x - fx * 0.14, hY - 0.16, z - fz * 0.14, 0.032, 0.22, horses[i], { rx: 0.25 }));
  }
  return { base, spin };
}

function wheelParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.76, 0.12, 3.76, 0xcabfa8),
    // Stepped boarding platform + entry railings + Parkschild ticket arch
    box(0, 0.18, 0, 2.1, 0.18, 1.4, WOOD),
    box(0, 0.28, 0.72, 1.5, 0.08, 0.35, WOOD_DARK),
    box(-0.92, 0.44, 0.56, 0.08, 0.42, 0.08, IRON),
    box(0.92, 0.44, 0.56, 0.08, 0.42, 0.08, IRON),
    box(0, 0.62, 0.62, 1.9, 0.05, 0.05, GOLD),
    // Forest-iron A-frame trusses on front and back
    box(-0.62, 1.24, 0.36, 0.14, 2.45, 0.14, IRON, { rz: 0.36 }),
    box(0.62, 1.24, 0.36, 0.14, 2.45, 0.14, IRON, { rz: -0.36 }),
    box(-0.62, 1.24, -0.36, 0.14, 2.45, 0.14, IRON, { rz: 0.36 }),
    box(0.62, 1.24, -0.36, 0.14, 2.45, 0.14, IRON, { rz: -0.36 }),
    // Horizontal cross-braces
    box(0, 1.15, 0.36, 1.25, 0.08, 0.08, IRON),
    box(0, 1.15, -0.36, 1.25, 0.08, 0.08, IRON),
    // Main axle & brass bearing housings
    cyl(0, 2.45, 0, 0.13, 0.92, 0x8e9aa6, { rx: Math.PI / 2 }),
    cyl(0, 2.45, 0.42, 0.2, 0.12, GOLD, { rx: Math.PI / 2 }),
    cyl(0, 2.45, -0.42, 0.2, 0.12, GOLD, { rx: Math.PI / 2 }),
  ];
  const spin: Part[] = [
    // Double structural outer & inner wheel rims
    cyl(0, 0, 0.18, 1.92, 0.07, BLUE, { rx: Math.PI / 2 }),
    cyl(0, 0, -0.18, 1.92, 0.07, BLUE, { rx: Math.PI / 2 }),
    cyl(0, 0, 0.16, 1.64, 0.05, CREAM, { rx: Math.PI / 2 }),
    cyl(0, 0, -0.16, 1.64, 0.05, CREAM, { rx: Math.PI / 2 }),
    // Golden starburst hub medallion
    cyl(0, 0, 0, 0.34, 0.48, GOLD, { rx: Math.PI / 2 }),
    cyl(0, 0, 0.26, 0.22, 0.06, RED, { rx: Math.PI / 2 }),
    cyl(0, 0, -0.26, 0.22, 0.06, RED, { rx: Math.PI / 2 }),
  ];
  const gondolaColors = [RED, BLUE, GOLD, 0x38984c, 0xd8488a, 0xe87a2e, TEAL, 0x8648b8];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    spin.push(box(0, 0, 0.18, 0.055, 3.7, 0.055, 0x5c7db5, { rz: a, rx: Math.PI / 2 }));
    spin.push(box(0, 0, -0.18, 0.055, 3.7, 0.055, 0x5c7db5, { rz: a, rx: Math.PI / 2 }));
    const x = Math.sin(a) * 1.68;
    const y = Math.cos(a) * 1.68;
    const col = gondolaColors[i]!;
    // Cross-bar & detailed scalloped gondola cabin
    spin.push(cyl(x, y, 0, 0.04, 0.46, GOLD, { rx: Math.PI / 2 }));
    spin.push(box(x, y - 0.1, 0, 0.36, 0.24, 0.42, col));
    spin.push(box(x, y + 0.03, 0, 0.32, 0.12, 0.38, 0x26323e));
    spin.push(box(x, y + 0.14, 0, 0.4, 0.07, 0.46, CREAM));
  }
  return { base, spin };
}

function bumperParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.82, 0.12, 3.82, 0xcabfa8),
    // Layered red/gold outer bumper skirt + open polished dark-slate arena floor on top!
    cyl(0, 0.22, 0, 1.8, 0.24, RED),
    cyl(0, 0.26, 0, 1.73, 0.22, GOLD),
    cyl(0, 0.3, 0, 1.64, 0.2, 0x364452),
    cyl(0, 0.405, 0, 1.54, 0.02, 0x4b5c6e),
    // Operator booth with striped awning & ticket window
    box(0, 0.62, -1.62, 1.32, 0.84, 0.34, CREAM),
    box(0, 0.72, -1.44, 0.86, 0.38, 0.05, 0x8ec8ea),
    box(0, 1.08, -1.58, 1.46, 0.14, 0.46, RED),
    box(0, 1.16, -1.58, 1.5, 0.05, 0.48, GOLD),
    // Festive open-air pavilion roof frame on 4 corner columns
    ...([-1, 1] as const).flatMap((sx) =>
      ([-1, 1] as const).map((sz) => cyl(sx * 1.64, 1.35, sz * 1.64, 0.08, 2.4, IRON)),
    ),
    ...([-1, 1] as const).flatMap((sx) =>
      ([-1, 1] as const).map((sz) => ball(sx * 1.64, 2.66, sz * 1.64, 0.11, GOLD)),
    ),
    // Perimeter roof cornice fascia (red + gold neon-style trim)
    box(0, 2.48, 1.64, 3.44, 0.26, 0.14, RED),
    box(0, 2.48, -1.64, 3.44, 0.26, 0.14, RED),
    box(1.64, 2.48, 0, 0.14, 0.26, 3.44, RED),
    box(-1.64, 2.48, 0, 0.14, 0.26, 3.44, RED),
    box(0, 2.63, 1.64, 3.5, 0.06, 0.18, GOLD),
    box(0, 2.63, -1.64, 3.5, 0.06, 0.18, GOLD),
    box(1.64, 2.63, 0, 0.18, 0.06, 3.5, GOLD),
    box(-1.64, 2.63, 0, 0.18, 0.06, 3.5, GOLD),
    // Overhead electric contact mesh crossbars
    box(0, 2.46, 0, 3.2, 0.04, 0.06, 0x8a9aa6),
    box(0, 2.46, 0, 0.06, 0.04, 3.2, 0x8a9aa6),
    box(0, 2.46, 0.8, 3.2, 0.03, 0.04, 0x768692),
    box(0, 2.46, -0.8, 3.2, 0.03, 0.04, 0x768692),
  ];
  const spin: Part[] = [];
  const colors = [RED, BLUE, GOLD, 0x4eb84e, 0xe8529a, TEAL];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const r = 0.72 + (i % 2) * 0.34;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const ry = a + Math.PI / 2;
    const fx = Math.cos(a) * 0.23;
    const fz = -Math.sin(a) * 0.23;
    // Rubber bumper skirt + glossy retro body
    spin.push(box(x, 0.47, z, 0.5, 0.1, 0.34, 0x262a30, { ry }));
    spin.push(box(x, 0.58, z, 0.44, 0.13, 0.28, colors[i], { ry }));
    // Chrome bumpers + headlights
    spin.push(box(x + fx, 0.5, z + fz, 0.08, 0.09, 0.34, CREAM, { ry }));
    spin.push(box(x - fx, 0.5, z - fz, 0.08, 0.09, 0.34, CREAM, { ry }));
    spin.push(ball(x + fx * 1.02, 0.6, z + fz * 1.02, 0.045, 0xfff0b0));
    // Cockpit, windshield, driver & power contact pole up to overhead grid
    spin.push(box(x - fx * 0.2, 0.72, z - fz * 0.2, 0.22, 0.15, 0.24, 0xf2efe8, { ry }));
    spin.push(box(x + fx * 0.1, 0.76, z + fz * 0.1, 0.06, 0.14, 0.22, 0x8ec8ea, { ry }));
    spin.push(ball(x - fx * 0.22, 0.86, z - fz * 0.22, 0.085, 0xf0cfa6));
    spin.push(cyl(x - fx * 0.85, 1.5, z - fz * 0.85, 0.018, 1.84, 0xd8dee4));
    spin.push(ball(x - fx * 0.85, 2.42, z - fz * 0.85, 0.04, GOLD));
  }
  return { base, spin };
}

/** Aussichtsturm: slim observation spire with panoramic rotating glass cabin. */
function towerParts(): { base: Part[]; spin: Part[] } {
  const base: Part[] = [
    box(0, 0.06, 0, 3.76, 0.12, 3.76, 0xcabfa8),
    cyl(0, 0.28, 0, 1.42, 0.32, 0x8e8678),
    cyl(0, 0.46, 0, 1.24, 0.12, CREAM),
    cyl(0, 0.62, 0, 0.82, 0.56, 0xe8e2d2),
    // Ornamental entrance canopy at base
    box(0, 0.72, 1.05, 1.15, 0.14, 0.62, RED),
    box(0, 0.8, 1.05, 1.2, 0.05, 0.66, GOLD),
    // Main spire shaft with alternating decorative bands
    cyl(0, 4.65, 0, 0.31, 8.3, 0xe8e2d2),
    cyl(0, 2.2, 0, 0.38, 0.16, RED),
    cyl(0, 4.4, 0, 0.38, 0.16, GOLD),
    cyl(0, 6.6, 0, 0.38, 0.16, RED),
    // Crowned top observation deck + balustrade + red pagoda roof + golden spire
    cyl(0, 8.6, 0, 1.28, 0.24, 0xe8e2d2),
    cyl(0, 8.76, 0, 1.32, 0.07, GOLD),
    cyl(0, 9.14, 0, 1.16, 0.08, 0xb8c4cc),
    { shape: "cone", x: 0, y: 9.85, z: 0, sx: 1.44, sy: 0.92, sz: 1.44, color: RED },
    cyl(0, 10.42, 0, 0.12, 0.22, GOLD),
    cyl(0, 10.85, 0, 0.045, 0.75, GOLD),
    ball(0, 11.25, 0, 0.085, 0xfff0b8),
  ];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    base.push(cyl(Math.sin(a) * 1.1, 8.96, Math.cos(a) * 1.1, 0.035, 0.68, IRON));
  }
  const spin: Part[] = [
    // Panoramic 360° glass cabin with golden upper/lower crown rings
    cyl(0, 0, 0, 0.86, 0.76, 0x8ec8ea),
    cyl(0, 0.42, 0, 0.96, 0.12, RED),
    cyl(0, 0.5, 0, 0.98, 0.05, GOLD),
    cyl(0, -0.42, 0, 0.96, 0.14, 0x5c646c),
    cyl(0, -0.34, 0, 0.98, 0.05, GOLD),
    cyl(0, 0, 0, 0.88, 0.08, CREAM),
  ];
  // Vertical window mullions on the panoramic cabin
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    spin.push(box(Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86, 0.05, 0.76, 0.05, CREAM, { ry: a }));
  }
  return { base, spin };
}

const BUILDERS: Record<FlatKind, () => { base: Part[]; spin: Part[] }> = {
  carousel: carouselParts,
  wheel: wheelParts,
  bumper: bumperParts,
  tower: towerParts,
};

/** Lowest and highest point of the tower cabin (spin group y). */
const TOWER_LOW = 0.95;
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
  time: number;
  /** 0.162: seated riders (children of the spin group, so they follow every ride animation). */
  riderBody: THREE.InstancedMesh;
  riderHead: THREE.InstancedMesh;
  seats: FlatSeat[];
};


const RIDER_CLOTHES = [0x3d88c8, 0xe24a32, 0xf0b43c, 0x3d8a4a, 0xa85a8a, 0xf2efe8, 0x2a3e5c, 0xe98a5a];

/** 0.162: seats for riding visitors on each flat ride, in the local space of the animated (spin) group. */
export type FlatSeat = { x: number; y: number; z: number; ry: number; scale: number };
export function flatSeats(kind: FlatKind): FlatSeat[] {
  const seats: FlatSeat[] = [];
  if (kind === "carousel") {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? 1.24 : 1.02;
      const hY = i % 2 === 0 ? 0.88 : 0.72;
      // Sit on the saddle, facing forward along the tangent.
      seats.push({ x: Math.sin(a) * r, y: hY + 0.08, z: Math.cos(a) * r, ry: a + Math.PI / 2, scale: 1 });
    }
  } else if (kind === "wheel") {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const x = Math.sin(a) * 1.68;
      const y = Math.cos(a) * 1.68;
      // Two riders per gondola cabin.
      // 0.163: the gondola cabin is a solid box; seat riders just in front of it
      // so they are actually visible instead of hidden inside the cabin.
      seats.push({ x: x - 0.09, y: y - 0.2, z: 0.25, ry: 0, scale: 0.8 });
      seats.push({ x: x + 0.09, y: y - 0.2, z: 0.25, ry: 0, scale: 0.8 });
    }
  } else if (kind === "bumper") {
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const r = 0.72 + (i % 2) * 0.34;
      const fx = Math.cos(a) * 0.23;
      const fz = -Math.sin(a) * 0.23;
      seats.push({ x: Math.sin(a) * r - fx * 0.2, y: 0.5, z: Math.cos(a) * r - fz * 0.2, ry: a + Math.PI / 2, scale: 0.9 });
    }
  } else {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      // 0.163: the tower cabin glass is opaque in the shared material — riders stand just outside it.
      seats.push({ x: Math.sin(a) * 0.93, y: -0.34, z: Math.cos(a) * 0.93, ry: a, scale: 0.9 });
    }
  }
  return seats;
}

/** Seated visitor: legs forward, torso, arms, head (head keeps skin colour, body takes the shirt tint). */
function seatedRiderGeometry(): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const body = compose([
    box(0, 0.2, 0, 0.24, 0.3, 0.18, 0xffffff),
    box(-0.06, 0.06, 0.12, 0.09, 0.09, 0.26, 0x2d3a4a),
    box(0.06, 0.06, 0.12, 0.09, 0.09, 0.26, 0x2d3a4a),
    box(-0.15, 0.2, 0.04, 0.06, 0.2, 0.07, 0xffffff),
    box(0.15, 0.2, 0.04, 0.06, 0.2, 0.07, 0xffffff),
  ]);
  const head = compose([ball(0, 0.44, 0, 0.1, 0xf0cfa6)]);
  return { body, head };
}

export class FlatLayer {
  readonly group = new THREE.Group();
  onDock: (id: number) => void = () => undefined;
  private readonly rides = new Map<number, RideMesh>();
  private readonly cache = new Map<FlatKind, { base: THREE.BufferGeometry; spin: THREE.BufferGeometry }>();
  private readonly material: THREE.MeshStandardMaterial;
  private ghost: THREE.Group | null = null;
  private ghostKey = "";
  private riderGeom: { body: THREE.BufferGeometry; head: THREE.BufferGeometry | null } | null = null;
  private externalRider: THREE.BufferGeometry | null = null;
  private readonly riderDummy = new THREE.Object3D();
  private readonly riderColor = new THREE.Color();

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
      mesh.riderBody.dispose();
      mesh.riderHead.dispose();
      this.rides.delete(id);
    }
    for (const flat of flats) {
      let mesh = this.rides.get(flat.id);
      if (!mesh || mesh.kind !== flat.kind || mesh.tile !== flat.tile) {
        if (mesh) {
          this.group.remove(mesh.root);
          mesh.riderBody.dispose();
          mesh.riderHead.dispose();
        }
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

  /** World centers and kinds of all placed flat rides (for ParkNightLights). */
  flatSpots(): { x: number; z: number; kind: FlatKind }[] {
    const out: { x: number; z: number; kind: FlatKind }[] = [];
    for (const mesh of this.rides.values()) {
      out.push({ x: mesh.root.position.x, z: mesh.root.position.z, kind: mesh.kind });
    }
    return out;
  }

  /** Wheel: the group sits on the axle so rotation.z spins the disc in place, not around the ground. */
  private spinGroup(kind: FlatKind, disc: THREE.Object3D): THREE.Group {
    const spin = new THREE.Group();
    if (kind === "wheel") spin.position.y = 2.45;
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
    this.riderGeom ??= seatedRiderGeometry();
    const seats = flatSeats(flat.kind);
    const riderBody = new THREE.InstancedMesh(this.riderGeom.body, this.material, seats.length);
    const riderHead = new THREE.InstancedMesh(this.riderGeom.head ?? this.riderGeom.body, this.material, seats.length);
    riderHead.visible = this.riderGeom.head !== null;
    for (const m of [riderBody, riderHead]) {
      m.count = 0;
      m.castShadow = false;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    spin.add(riderBody, riderHead);
    return { id: flat.id, kind: flat.kind, tile: flat.tile, state: flat.state, root, spin, lap: FLAT_INFO[flat.kind].lap, dock: 0, time: 0, riderBody, riderHead, seats };
  }

  /** 2×2 placement ghost: a tinted copy of the ride, or hidden. */
  setGhost(kind: FlatKind | null, tile: number, ok: boolean, rot = 0): void {
    const key = kind ? `${kind}:${tile}:${ok}:${rot}` : "";
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    if (this.ghost) {
      this.group.remove(this.ghost);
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
      mesh.time += dt;
      const speed = mesh.kind === "wheel" ? 0.36 : mesh.kind === "carousel" ? 0.92 : 1.45;
      if (mesh.kind === "tower") {
        // Up for the first half of the lap, back down for the second.
        const phase = mesh.dock / Math.max(1, mesh.lap);
        mesh.spin.position.y = TOWER_LOW + ((1 - Math.cos(phase * Math.PI * 2)) / 2) * (TOWER_HIGH - TOWER_LOW);
        mesh.spin.rotation.y += dt * 0.32;
      } else if (mesh.kind === "bumper") {
        // Lively swirling speed modulation so bumper cars feel playful rather than rigid.
        mesh.spin.rotation.y += dt * (speed + Math.sin(mesh.time * 2.4) * 0.35);
      } else if (mesh.kind === "wheel") {
        mesh.spin.rotation.z -= dt * speed;
      } else {
        mesh.spin.rotation.y += dt * speed;
        mesh.spin.position.y = Math.sin(mesh.time * 3.1) * 0.035;
      }
      mesh.dock += dt;
      if (mesh.dock >= mesh.lap) {
        mesh.dock -= mesh.lap;
        docks.push(mesh.id);
      }
    }
    return docks;
  }

  /**
   * 0.162: show the visitors riding each flat ride on its seats (carousel horses, wheel gondolas,
   * bumper cars, tower cabin) with their own shirt colours. Riders are children of the animated
   * spin group, so they turn, bob and rise exactly with the ride.
   */
  /** 0.163: use the same visitor model (sit pose) as the walking guests, so riders look like people. */
  setRiderModel(geometry: THREE.BufferGeometry | null): void {
    if (!geometry || geometry === this.externalRider) return;
    this.externalRider = geometry;
    this.riderGeom = { body: geometry, head: null };
    for (const mesh of this.rides.values()) {
      mesh.riderBody.geometry = geometry;
      mesh.riderHead.visible = false;
    }
  }

  setRiders(riders: { ride: number; color: number; id: number }[]): void {
    const byRide = new Map<number, { ride: number; color: number; id: number }[]>();
    for (const rider of riders) {
      const list = byRide.get(rider.ride);
      if (list) list.push(rider);
      else byRide.set(rider.ride, [rider]);
    }
    const dummy = this.riderDummy;
    for (const mesh of this.rides.values()) {
      const list = (byRide.get(mesh.id) ?? []).sort((a, b) => a.id - b.id);
      const n = Math.min(list.length, mesh.seats.length);
      for (let i = 0; i < n; i += 1) {
        const seat = mesh.seats[i]!;
        const rider = list[i]!;
        const kid = Math.abs((rider.id * 2654435761) | 0) % 6 === 0;
        // 0.163: visitors are ~0.9 tall; riders on the rides should read at the same size.
        const sc = seat.scale * (kid ? 0.8 : 1) * (this.externalRider ? (mesh.kind === "carousel" ? 0.82 : 0.72) : 1.6);
        dummy.position.set(seat.x, seat.y, seat.z);
        dummy.rotation.set(0, seat.ry, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        mesh.riderBody.setMatrixAt(i, dummy.matrix);
        mesh.riderHead.setMatrixAt(i, dummy.matrix);
        // The visitor model brings its own colours; tinting the whole body made riders look dark.
        mesh.riderBody.setColorAt(i, this.externalRider ? this.riderColor.setHex(0xffffff) : this.riderColor.setHex(RIDER_CLOTHES[rider.color % RIDER_CLOTHES.length]!));
        mesh.riderHead.setColorAt(i, this.riderColor.setHex(0xffffff));
      }
      mesh.riderBody.count = n;
      mesh.riderHead.count = this.riderGeom?.head ? n : 0;
      mesh.riderBody.instanceMatrix.needsUpdate = true;
      mesh.riderHead.instanceMatrix.needsUpdate = true;
      if (mesh.riderBody.instanceColor) mesh.riderBody.instanceColor.needsUpdate = true;
      if (mesh.riderHead.instanceColor) mesh.riderHead.instanceColor.needsUpdate = true;
    }
  }

  /** 0.162 (tests): riders currently drawn on flat rides, per ride id. */
  riderCounts(): Record<number, number> {
    const out: Record<number, number> = {};
    for (const mesh of this.rides.values()) out[mesh.id] = mesh.riderBody.count;
    return out;
  }

  dispose(): void {
    this.group.removeFromParent();
    if (!this.externalRider) this.riderGeom?.body.dispose();
    this.riderGeom?.head?.dispose();
    for (const geom of this.cache.values()) {
      geom.base.dispose();
      geom.spin.dispose();
    }
    this.cache.clear();
    this.rides.clear();
  }
}
