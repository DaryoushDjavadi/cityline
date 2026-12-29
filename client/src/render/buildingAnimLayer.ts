import { artTexture } from "./artTextures.ts";
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import {
  cellCoords,
  cellToWorld,
  cityGroundY,
  CELL_SIZE,
  HARBOR_SEA_PUSH,
  isBigAirport,
  isWater,
  logisticsOf,
  ServiceKind,
  waterDir,
  Zone,
  type CityState,
} from "../../../shared/src/index.ts";
import { buildBoatGeometry } from "./boatModels.ts";
import { BOAT_SEA_Y, laneClear, type BoatRoute } from "./harborTraffic.ts";
import { box, compose, type Part } from "./models.ts";
import type { GfxLevel } from "./quality.ts";

interface Spot {
  cell: number;
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface AirportSpot extends Spot {
  big: boolean;
}

interface HarborSpot extends Spot {
  facing: number;
}

interface FlagSpot {
  /** On top of the city hall. */
  big?: true;
  x: number;
  y: number;
  z: number;
  phase: number;
  color: number;
}

interface SirenSpot {
  x: number;
  y: number;
  z: number;
  phase: number;
  pairIndex: number;
}

interface BuoySpot {
  x: number;
  z: number;
  phase: number;
  color: number;
}

interface SmokeStack {
  x: number;
  y: number;
  z: number;
  phase: number;
  scale: number;
  kind: "steam" | "smoke";
}

interface SailboatSpot {
  x: number;
  z: number;
  radius: number;
  speed: number;
  phase: number;
  color: number;
}

const MAX_WINDMILLS = 48;
const MAX_MINES = 32;
const MAX_DEPOTS = 24;
const MAX_AIRPORTS = 8;
const MAX_HARBORS = 12;
const MAX_FLAGS = 64;
const MAX_SIRENS = 64;
const MAX_SMOKE_PUFFS = 120;
const MAX_FOUNTAINS = 48;
const MAX_BUOYS = 32;
const MAX_SAWS = 32;
const MAX_RUNWAY_LIGHTS = MAX_AIRPORTS * 24;
const MAX_SAILBOATS = 14;
const SEA_SURFACE_Y = -0.32;

const CRANE_JIB_REACH = 4.65;
const CRANE_JIB_TIP_Y = 3.55;

function buildWindmillRotorGeo(): THREE.BufferGeometry {
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 0, z: 0, sx: 0.16, sy: 0.24, sz: 0.16, color: 0x3b444c, rx: Math.PI / 2 },
  ];
  const blades = 6;
  for (let i = 0; i < blades; i += 1) {
    const a = (i / blades) * Math.PI * 2;
    const cx = Math.cos(a) * 0.74;
    const cy = Math.sin(a) * 0.74;
    parts.push(box(cx, cy, 0, 1.18, 0.22, 0.05, i % 2 === 0 ? 0xf2e8d4 : 0xdfd3bc, { rz: a }));
  }
  return compose(parts);
}

function buildMineWheelGeo(): THREE.BufferGeometry {
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 0, z: 0, sx: 0.22, sy: 0.28, sz: 0.22, color: 0x262c32, rx: Math.PI / 2 },
  ];
  const spokes = 8;
  for (let i = 0; i < spokes; i += 1) {
    const a = (i / spokes) * Math.PI * 2;
    const r = 0.56;
    parts.push(box(Math.cos(a) * r, Math.sin(a) * r, 0, 1.12, 0.09, 0.1, 0x3e4750, { rz: a }));
    const rimA = a + Math.PI / spokes;
    parts.push(box(Math.cos(rimA) * 1.1, Math.sin(rimA) * 1.1, 0, 0.88, 0.12, 0.16, 0x525d66, { rz: rimA + Math.PI / 2 }));
  }
  return compose(parts);
}

function buildOreCartGeo(): THREE.BufferGeometry {
  const parts: Part[] = [
    box(0, 0.48, 0, 0.88, 0.52, 1.18, 0x454c54),
    box(0, 0.74, 0, 0.96, 0.08, 1.26, 0x626c75),
    { shape: "sphere", x: 0, y: 0.82, z: -0.15, sx: 0.34, sy: 0.26, sz: 0.38, color: 0x3a3735 },
    { shape: "sphere", x: 0.14, y: 0.84, z: 0.2, sx: 0.28, sy: 0.24, sz: 0.32, color: 0x8b6246 },
    { shape: "sphere", x: -0.16, y: 0.8, z: 0.18, sx: 0.25, sy: 0.22, sz: 0.28, color: 0x52565c },
    { shape: "cyl", x: -0.42, y: 0.18, z: -0.36, sx: 0.18, sy: 0.12, sz: 0.18, color: 0x24282c, rz: Math.PI / 2 },
    { shape: "cyl", x: 0.42, y: 0.18, z: -0.36, sx: 0.18, sy: 0.12, sz: 0.18, color: 0x24282c, rz: Math.PI / 2 },
    { shape: "cyl", x: -0.42, y: 0.18, z: 0.36, sx: 0.18, sy: 0.12, sz: 0.18, color: 0x24282c, rz: Math.PI / 2 },
    { shape: "cyl", x: 0.42, y: 0.18, z: 0.36, sx: 0.18, sy: 0.12, sz: 0.18, color: 0x24282c, rz: Math.PI / 2 },
  ];
  return compose(parts);
}

function buildBarrierArmGeo(): THREE.BufferGeometry {
  const parts: Part[] = [
    box(-0.35, 0, 0, 0.65, 0.14, 0.12, 0xc84032),
    box(-1.0, 0, 0, 0.65, 0.14, 0.12, 0xf2e8cf),
    box(-1.65, 0, 0, 0.65, 0.14, 0.12, 0xc84032),
    box(-2.3, 0, 0, 0.65, 0.14, 0.12, 0xf2e8cf),
    box(-2.85, 0, 0, 0.45, 0.14, 0.12, 0xc84032),
  ];
  return compose(parts);
}

function buildRadarDishGeo(): THREE.BufferGeometry {
  return compose([
    { shape: "cyl", x: 0, y: 0.25, z: 0, sx: 0.16, sy: 0.5, sz: 0.16, color: 0xc9c2b2 },
    box(0, 0.68, 0, 1.55, 0.62, 0.16, 0xf2e8cf, { rx: -0.25 }),
    box(0, 0.68, 0.1, 1.38, 0.44, 0.08, 0x265441, { rx: -0.25 }),
    box(0, 0.72, 0.42, 0.12, 0.12, 0.56, 0xe2b15a),
  ]);
}

/** Studio slewing harbor crane turret + angled lattice jib boom + counterweight (pivot at base y=0). */
function buildHarborCraneGeo(): THREE.BufferGeometry {
  const yellow = 0xe8a82e;
  const yellowDark = 0xc6861c;
  const dark = 0x2d3740;
  return compose([
    // Slewing ring & machinery house
    { shape: "cyl", x: 0, y: 0.18, z: 0, sx: 0.62, sy: 0.36, sz: 0.62, color: dark },
    box(0, 0.85, -0.15, 1.48, 1.15, 2.05, yellow),
    box(0, 1.48, -0.15, 1.56, 0.16, 2.15, yellowDark),
    // Glazed operator cab at front-right
    box(0.45, 0.92, 0.82, 0.72, 0.92, 0.78, 0x76b2d4),
    box(0.45, 1.42, 0.82, 0.78, 0.12, 0.84, yellowDark),
    // Rear dark concrete counterweight block
    box(0, 0.78, -1.45, 1.42, 0.95, 0.72, 0x454e56),
    // A-frame gantry mast
    box(-0.42, 2.15, -0.1, 0.16, 1.65, 0.18, yellowDark, { rx: 0.18 }),
    box(0.42, 2.15, -0.1, 0.16, 1.65, 0.18, yellowDark, { rx: 0.18 }),
    box(0, 2.9, 0.05, 1.02, 0.18, 0.22, dark),
    // Long angled jib boom extending along +Z to (0, CRANE_JIB_TIP_Y, CRANE_JIB_REACH)
    box(-0.24, 2.22, 2.38, 0.14, 0.16, 5.15, yellow, { rx: -0.49 }),
    box(0.24, 2.22, 2.38, 0.14, 0.16, 5.15, yellow, { rx: -0.49 }),
    box(0, 2.54, 2.28, 0.12, 0.14, 4.9, yellowDark, { rx: -0.49 }),
    // Guy cables from gantry top to jib tip
    box(-0.22, 3.22, 2.35, 0.05, 0.05, 4.65, dark, { rx: -0.14 }),
    box(0.22, 3.22, 2.35, 0.05, 0.05, 4.65, dark, { rx: -0.14 }),
    // Sheave pulley at tip
    { shape: "cyl", x: 0, y: CRANE_JIB_TIP_Y, z: CRANE_JIB_REACH, sx: 0.22, sy: 0.3, sz: 0.22, color: dark, rz: Math.PI / 2 },
  ]);
}

/** Hanging cable, spreader hook & cargo crate suspended from crane jib tip (pivot at top y=0). */
function buildHarborHookGeo(): THREE.BufferGeometry {
  return compose([
    // Vertical steel hoist cable
    { shape: "cyl", x: 0, y: -1.15, z: 0, sx: 0.045, sy: 2.3, sz: 0.045, color: 0x262d34 },
    // Yellow spreader bar
    box(0, -2.35, 0, 1.15, 0.16, 0.42, 0xe8a82e),
    // Suspended cargo crate/mini-container
    box(0, -2.92, 0, 1.32, 0.92, 1.05, 0xc84a36),
    box(0, -2.92, 0, 1.36, 0.12, 1.09, 0x9b3424),
  ]);
}

/** Rippling cloth flag banner (pivot at left pole edge x=0). Uses white vertex color so instanceColor tints it! */
function buildFlagGeo(): THREE.BufferGeometry {
  return compose([
    box(0.24, 0, 0, 0.48, 0.62, 0.05, 0xffffff),
    box(0.68, -0.02, 0.04, 0.44, 0.58, 0.05, 0xf2f2f2, { ry: -0.14 }),
    box(1.06, -0.05, 0.01, 0.36, 0.52, 0.05, 0xe6e6e6, { ry: 0.16 }),
  ]);
}

/** The flag the city painted: one cloth in waves instead of three boards, both sides readable. */
function buildPaintedFlagGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.5, 1, 14, 1);
  geo.translate(0.75, 0, 0);
  const at = geo.getAttribute("position");
  for (let i = 0; i < at.count; i += 1) at.setZ(i, Math.sin(at.getX(i) * 4.6) * 0.075 * at.getX(i));
  geo.computeVertexNormals();
  return geo;
}

/** Tiered shimmering water plume for Stadtpark fountains. */
function buildFountainJetGeo(): THREE.BufferGeometry {
  return compose([
    // Slender shimmering central water jet
    { shape: "cyl", x: 0, y: 0.42, z: 0, sx: 0.085, sy: 0.84, sz: 0.085, color: 0xcff4ff },
    { shape: "sphere", x: 0, y: 0.88, z: 0, sx: 0.13, sy: 0.11, sz: 0.13, color: 0xffffff },
    // Four delicate arching side spray streams
    { shape: "cyl", x: 0.18, y: 0.32, z: 0, sx: 0.045, sy: 0.56, sz: 0.045, color: 0x9ce4fc, rz: -0.46 },
    { shape: "cyl", x: -0.18, y: 0.32, z: 0, sx: 0.045, sy: 0.56, sz: 0.045, color: 0x9ce4fc, rz: 0.46 },
    { shape: "cyl", x: 0, y: 0.32, z: 0.18, sx: 0.045, sy: 0.56, sz: 0.045, color: 0x9ce4fc, rx: 0.46 },
    { shape: "cyl", x: 0, y: 0.32, z: -0.18, sx: 0.045, sy: 0.56, sz: 0.045, color: 0x9ce4fc, rx: -0.46 },
    // Soft sparkling splash collar at the upper bowl
    { shape: "cyl", x: 0, y: 0.04, z: 0, sx: 0.38, sy: 0.06, sz: 0.38, color: 0xdff7ff },
  ]);
}

/** Gleaming toothed circular saw blade for lumber sawmills (rotates around X axis). */
function buildSawBladeGeo(): THREE.BufferGeometry {
  const parts: Part[] = [
    { shape: "cyl", x: 0, y: 0, z: 0, sx: 0.56, sy: 0.055, sz: 0.56, rz: Math.PI / 2, color: 0xd4dce2 },
    { shape: "cyl", x: 0, y: 0, z: 0, sx: 0.18, sy: 0.095, sz: 0.18, rz: Math.PI / 2, color: 0xc89a42 },
    { shape: "cyl", x: 0, y: 0, z: 0, sx: 0.08, sy: 0.125, sz: 0.08, rz: Math.PI / 2, color: 0x3b4248 },
  ];
  const teeth = 10;
  for (let i = 0; i < teeth; i += 1) {
    const a = (i / teeth) * Math.PI * 2;
    const cy = Math.cos(a) * 0.56;
    const cz = Math.sin(a) * 0.56;
    parts.push(box(0, cy, cz, 0.05, 0.16, 0.11, 0xe8eff4, { rx: -a + 0.35 }));
  }
  return compose(parts);
}

/** Bobbing harbor channel buoy (red/green tinted via instanceColor). */
function buildBuoyGeo(): THREE.BufferGeometry {
  return compose([
    { shape: "cyl", x: 0, y: 0.18, z: 0, sx: 0.48, sy: 0.36, sz: 0.48, color: 0xffffff },
    { shape: "cone", x: 0, y: 0.72, z: 0, sx: 0.32, sy: 0.72, sz: 0.32, color: 0xf4f4f4 },
    { shape: "sphere", x: 0, y: 1.16, z: 0, sx: 0.15, sy: 0.15, sz: 0.15, color: 0xfff2b8 },
  ]);
}

/** Orange-and-white striped airport windsock pivoting cleanly around mast top (0, 0, 0). */
function buildWindsockGeo(): THREE.BufferGeometry {
  return compose([
    { shape: "cyl", x: 0.08, y: 0, z: 0, sx: 0.04, sy: 0.16, sz: 0.04, color: 0xd8dfe4, rz: Math.PI / 2 },
    { shape: "cyl", x: 0.28, y: 0, z: 0, sx: 0.18, sy: 0.24, sz: 0.18, color: 0xe85a32, rz: Math.PI / 2 },
    { shape: "cyl", x: 0.50, y: 0, z: 0, sx: 0.15, sy: 0.22, sz: 0.15, color: 0xf5f2ea, rz: Math.PI / 2 },
    { shape: "cone", x: 0.72, y: 0, z: 0, sx: 0.13, sy: 0.28, sz: 0.13, color: 0xe85a32, rz: -Math.PI / 2 },
  ]);
}

function makeInstanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.count = 0;
  m.frustumCulled = false;
  return m;
}

/**
 * 0.147–0.148: Studio-grade, ultra-performant instanced building animations:
 * Farm windmills, Mine winding wheels & moving ore carts, Spedition barrier gates & warning beacons,
 * Airport rotating radar dishes, Slewing Harbor Cranes with swinging cargo hooks,
 * Waving civic flags (School, Police, City Hall), subtle night emergency blue lights (Fire, Police),
 * and soft rising chimney smoke puffs.
 */
export class BuildingAnimLayer {
  private readonly windmills: THREE.InstancedMesh;
  private readonly mineWheels: THREE.InstancedMesh;
  private readonly oreCarts: THREE.InstancedMesh;
  private readonly barriers: THREE.InstancedMesh;
  private readonly beacons: THREE.InstancedMesh;
  private readonly radars: THREE.InstancedMesh;
  private readonly harborCranes: THREE.InstancedMesh;
  private readonly harborHooks: THREE.InstancedMesh;
  private readonly flags: THREE.InstancedMesh;
  /** Same poles, with the picture the players painted (progress.flag). */
  private readonly painted: THREE.InstancedMesh;
  private flagArt = "";
  private readonly sirens: THREE.InstancedMesh;
  private readonly smoke: THREE.InstancedMesh;
  private readonly fountains: THREE.InstancedMesh;
  private readonly buoys: THREE.InstancedMesh;
  private readonly buoyLights: THREE.InstancedMesh;
  private readonly sawBlades: THREE.InstancedMesh;
  private readonly windsocks: THREE.InstancedMesh;
  private readonly runwayLights: THREE.InstancedMesh;
  private readonly sailboats: THREE.InstancedMesh;

  private farmSpots: Spot[] = [];
  private mineSpots: Spot[] = [];
  private depotSpots: Spot[] = [];
  private airportSpots: AirportSpot[] = [];
  private harborSpots: HarborSpot[] = [];
  private flagSpots: FlagSpot[] = [];
  private sirenSpots: SirenSpot[] = [];
  private smokeStacks: SmokeStack[] = [];
  private fountainSpots: Spot[] = [];
  private buoySpots: BuoySpot[] = [];
  private towerSpots: Spot[] = [];
  private sawSpots: Spot[] = [];
  private sailboatSpots: SailboatSpot[] = [];
  /** Alle möglichen Plätze; gezeigt werden nur die abseits der Hafenrouten. */
  private sailboatPlaces: SailboatSpot[] = [];
  private seaLanes: readonly BoatRoute[] = [];
  private reefs: readonly { x: number; z: number }[] = [];
  private city: CityState | null = null;

  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.15 });
    const flagMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xf4efe6,
      roughness: 0.98,
      metalness: 0,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    this.windmills = makeInstanced(buildWindmillRotorGeo(), mat, MAX_WINDMILLS);
    this.mineWheels = makeInstanced(buildMineWheelGeo(), mat, MAX_MINES);
    this.oreCarts = makeInstanced(buildOreCartGeo(), mat, MAX_MINES);
    this.barriers = makeInstanced(buildBarrierArmGeo(), mat, MAX_DEPOTS);
    this.beacons = makeInstanced(new THREE.SphereGeometry(0.26, 8, 6), beaconMat, MAX_DEPOTS);
    this.radars = makeInstanced(buildRadarDishGeo(), mat, MAX_AIRPORTS);
    this.harborCranes = makeInstanced(buildHarborCraneGeo(), mat, MAX_HARBORS);
    this.harborHooks = makeInstanced(buildHarborHookGeo(), mat, MAX_HARBORS);
    this.flags = makeInstanced(buildFlagGeo(), flagMat, MAX_FLAGS);
    this.painted = makeInstanced(buildPaintedFlagGeo(), new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), MAX_FLAGS);
    this.sirens = makeInstanced(new THREE.SphereGeometry(0.19, 8, 6), beaconMat, MAX_SIRENS);
    const fountainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.82,
    });
    this.smoke = makeInstanced(new THREE.SphereGeometry(0.42, 7, 6), smokeMat, MAX_SMOKE_PUFFS);
    this.fountains = makeInstanced(buildFountainJetGeo(), fountainMat, MAX_FOUNTAINS);
    this.buoys = makeInstanced(buildBuoyGeo(), flagMat, MAX_BUOYS);
    this.buoyLights = makeInstanced(new THREE.SphereGeometry(0.19, 7, 5), beaconMat, MAX_BUOYS);
    const sawMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.78 });
    this.sawBlades = makeInstanced(buildSawBladeGeo(), sawMat, MAX_SAWS);
    this.windsocks = makeInstanced(buildWindsockGeo(), flagMat, MAX_AIRPORTS);
    this.runwayLights = makeInstanced(new THREE.SphereGeometry(0.17, 6, 5), beaconMat, MAX_RUNWAY_LIGHTS);
    this.sailboats = makeInstanced(buildBoatGeometry("sail"), flagMat, MAX_SAILBOATS);

    scene.add(
      this.windmills,
      this.mineWheels,
      this.oreCarts,
      this.barriers,
      this.beacons,
      this.radars,
      this.harborCranes,
      this.harborHooks,
      this.flags,
      this.painted,
      this.sirens,
      this.smoke,
      this.fountains,
      this.buoys,
      this.buoyLights,
      this.sawBlades,
      this.windsocks,
      this.runwayLights,
      this.sailboats,
    );
  }

  /** Another picture for the flags of the city, "" = plain ones. */
  setFlag(id: string): void {
    if (id === this.flagArt) return;
    this.flagArt = id;
    const cloth = this.painted.material as THREE.MeshStandardMaterial;
    cloth.map = artTexture(id, "flag");
    cloth.needsUpdate = true;
  }

  sync(city: CityState): void {
    this.city = city;
    this.farmSpots = [];
    this.mineSpots = [];
    this.depotSpots = [];
    this.airportSpots = [];
    this.harborSpots = [];
    this.flagSpots = [];
    this.sirenSpots = [];
    this.smokeStacks = [];
    this.fountainSpots = [];
    this.buoySpots = [];
    this.towerSpots = [];
    this.sawSpots = [];
    this.sailboatPlaces = [];

    const total = city.width * city.height;
    for (let i = 0; i < total; i += 1) {
      const zone = city.zones[i]!;
      const level = city.levels[i]!;
      const service = city.services[i]!;
      if (level <= 0 && service === ServiceKind.None) continue;

      const { x, y } = cellCoords(city, i);
      const w = cellToWorld(city, x, y);
      const gy = cityGroundY(city, w.x, w.z);
      const phase = (((i * 2654435761) >>> 0) % 1000) / 1000 * Math.PI * 2;

      if (level > 0 && zone === Zone.Farm && this.farmSpots.length < MAX_WINDMILLS) {
        this.farmSpots.push({ cell: i, x: w.x, y: gy, z: w.z, phase });
      } else if (level > 0 && zone === Zone.Mine && this.mineSpots.length < MAX_MINES) {
        this.mineSpots.push({ cell: i, x: w.x, y: gy, z: w.z, phase });
        if (this.smokeStacks.length < 32) {
          this.smokeStacks.push({ x: w.x - 3.1, y: gy + 7.1, z: w.z - 0.9, phase, scale: 1.0, kind: "smoke" });
        }
      } else if (level > 0 && zone === Zone.Lumber) {
        if (this.sawSpots.length < MAX_SAWS) {
          this.sawSpots.push({ cell: i, x: w.x + 2.2, y: gy + 1.56, z: w.z - 0.9, phase });
        }
        if (this.smokeStacks.length < 32) {
          this.smokeStacks.push({ x: w.x - 3.25, y: gy + 4.85, z: w.z - 1.95, phase, scale: 0.65, kind: "smoke" });
        }
      } else if (level > 0 && zone === Zone.Industrial && this.smokeStacks.length < 32) {
        if (level <= 2) {
          this.smokeStacks.push({ x: w.x + 1.9, y: gy + 6.85, z: w.z - 1.75, phase, scale: 0.72, kind: "smoke" });
        } else if (level <= 4) {
          this.smokeStacks.push({ x: w.x + 2.25, y: gy + 10.45, z: w.z - 2.35, phase, scale: 0.95, kind: "smoke" });
        } else {
          this.smokeStacks.push({ x: w.x - 3.1, y: gy + 12.15, z: w.z - 1.8, phase, scale: 1.15, kind: "smoke" });
        }
      }

      if (service === ServiceKind.Logistics && this.depotSpots.length < MAX_DEPOTS) {
        this.depotSpots.push({ cell: i, x: w.x, y: gy, z: w.z, phase });
      } else if (service === ServiceKind.Airport && this.airportSpots.length < MAX_AIRPORTS) {
        const big = isBigAirport(city, i);
        this.airportSpots.push({ cell: i, x: w.x, y: gy, z: w.z + (big ? CELL_SIZE * 0.5 : 0), phase, big });
      } else if (service === ServiceKind.Harbor && this.harborSpots.length < MAX_HARBORS) {
        const dir = waterDir(city, x, y);
        const facing = Math.atan2(dir.dx, dir.dy);
        const hx = w.x + dir.dx * HARBOR_SEA_PUSH;
        const hz = w.z + dir.dy * HARBOR_SEA_PUSH;
        // Local crane pedestal top in harborParts() is (-1.65, 3.53, 3.2)
        const lx = -1.65;
        const lz = 3.2;
        const wx = hx + lx * Math.cos(facing) + lz * Math.sin(facing);
        const wz = hz - lx * Math.sin(facing) + lz * Math.cos(facing);
        this.harborSpots.push({ cell: i, x: wx, y: gy + 3.53, z: wz, phase, facing });
        // Add a pair of bobbing channel navigation buoys safely over open water offshore from the harbor.
        const perpX = -dir.dy;
        const perpY = dir.dx;
        for (const [side, col] of [[-1, 0xd84336], [1, 0x2f9a58]] as const) {
          if (this.buoySpots.length >= MAX_BUOYS) break;
          const bx = x + dir.dx * 2 + perpX * side;
          const by = y + dir.dy * 2 + perpY * side;
          if (bx >= 1 && by >= 1 && bx < city.width - 1 && by < city.height - 1 && isWater(city, by * city.width + bx)) {
            const bw = cellToWorld(city, bx, by);
            this.buoySpots.push({
              x: bw.x + perpX * side * CELL_SIZE * 0.15,
              z: bw.z + perpY * side * CELL_SIZE * 0.15,
              phase: phase + side * 1.4,
              color: col,
            });
          }
        }
      } else if (service === ServiceKind.Power && this.smokeStacks.length < 32) {
        this.smokeStacks.push({ x: w.x + 2.35, y: gy + 7.45, z: w.z - 1.35, phase, scale: 1.35, kind: "steam" });
        if (this.smokeStacks.length < 32) {
          this.smokeStacks.push({ x: w.x + 0.65, y: gy + 12.1, z: w.z - 2.2, phase: phase + 1.1, scale: 0.95, kind: "smoke" });
        }
      } else if (service === ServiceKind.Park && this.fountainSpots.length < MAX_FOUNTAINS) {
        this.fountainSpots.push({ cell: i, x: w.x, y: gy, z: w.z, phase });
      } else if (service === ServiceKind.University && this.flagSpots.length < MAX_FLAGS) {
        this.flagSpots.push({ x: w.x + 3.7, y: gy + 4.35, z: w.z + 3.85, phase, color: 0x6b5698 });
      } else if (service === ServiceKind.School && this.flagSpots.length < MAX_FLAGS) {
        this.flagSpots.push({ x: w.x + 3.55, y: gy + 5.1, z: w.z + 3.25, phase, color: 0xe2b15a });
      } else if (service === ServiceKind.Police) {
        if (this.flagSpots.length < MAX_FLAGS) {
          this.flagSpots.push({ x: w.x - 3.45, y: gy + 5.06, z: w.z + 3.15, phase, color: 0x3b78b8 });
        }
        if (this.sirenSpots.length + 2 <= MAX_SIRENS) {
          this.sirenSpots.push({ x: w.x + 2.38, y: gy + 7.72, z: w.z - 0.2, phase, pairIndex: 0 });
          this.sirenSpots.push({ x: w.x + 3.12, y: gy + 7.72, z: w.z - 0.2, phase, pairIndex: 1 });
        }
      } else if (service === ServiceKind.Fire) {
        if (this.sirenSpots.length + 2 <= MAX_SIRENS) {
          this.sirenSpots.push({ x: w.x - 0.98, y: gy + 5.16, z: w.z + 1.65, phase, pairIndex: 0 });
          this.sirenSpots.push({ x: w.x - 0.12, y: gy + 5.16, z: w.z + 1.65, phase, pairIndex: 1 });
        }
      } else if (service === ServiceKind.CityHall && this.flagSpots.length < MAX_FLAGS) {
        this.flagSpots.push({ x: w.x, y: gy + 12.92, z: w.z, phase, color: 0x2f7d58, big: true });
      } else if (service === ServiceKind.Tower && this.towerSpots.length < 8) {
        this.towerSpots.push({ cell: i, x: w.x, y: gy + 34.15, z: w.z, phase });
      }
    }

    // 0.189: Scenic coastal sailboats / fishing cutters safely anchored over open water near harbors & shoreline.
    const sailColors = [0xffffff, 0xf8e7c4, 0xf4d2c6, 0xdbeaf4, 0xf5ecd8];
    const isOpenWater = (cx: number, cy: number): boolean => {
      if (cx < 2 || cy < 2 || cx >= city.width - 2 || cy >= city.height - 2) return false;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (!isWater(city, (cy + dy) * city.width + (cx + dx))) return false;
        }
      }
      return true;
    };
    const addSailboat = (cx: number, cy: number, seed: number) => {
      if (this.sailboatPlaces.length >= MAX_SAILBOATS || !isOpenWater(cx, cy)) return;
      const bw = cellToWorld(city, cx, cy);
      for (const existing of this.sailboatPlaces) {
        if (Math.hypot(existing.x - bw.x, existing.z - bw.z) < CELL_SIZE * 2.4) return;
      }
      this.sailboatPlaces.push({
        x: bw.x,
        z: bw.z,
        radius: 3.2 + (seed % 5) * 0.75,
        speed: (seed % 2 === 0 ? 1 : -1) * (0.14 + (seed % 4) * 0.03),
        phase: (seed % 628) / 100,
        color: sailColors[seed % sailColors.length]!,
      });
    };
    // Fill remaining scenic spots along calm coastal waters (2..4 tiles offshore)
    const stride = Math.max(3, Math.floor(total / 140));
    for (let i = 0; i < total && this.sailboatPlaces.length < MAX_SAILBOATS; i += stride) {
      if (!isWater(city, i)) continue;
      const { x, y } = cellCoords(city, i);
      // Must be near the coast (within ~5 tiles of land) so boats stay visible around the island
      let nearLand = false;
      for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < city.width && ny < city.height && !isWater(city, ny * city.width + nx)) {
          nearLand = true;
          break;
        }
      }
      if (nearLand) addSailboat(x, y, i);
    }
    this.keepSeaLanes(this.seaLanes, this.reefs);
  }

  /** Freizeitsegler bleiben den Schiffen am Hafen und den Surfspots aus dem Weg. */
  keepSeaLanes(lanes: readonly BoatRoute[], reefs: readonly { x: number; z: number }[]): void {
    this.seaLanes = lanes;
    this.reefs = reefs;
    this.sailboatSpots = this.sailboatPlaces.filter((spot) => laneClear(lanes, spot.x, spot.z, spot.radius + 8) && reefs.every((reef) => Math.hypot(reef.x - spot.x, reef.z - spot.z) > 78 + spot.radius));
  }

  paint(timeSec: number, nightAmt = 0, gfxLevel: GfxLevel = "high"): void {
    // 1. Farm windmills
    let n = 0;
    for (const s of this.farmSpots) {
      this.dummy.position.set(s.x + 3.35, s.y + 4.18, s.z - 1.77);
      this.dummy.rotation.set(0, 0, timeSec * 1.45 + s.phase);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.windmills.setMatrixAt(n++, this.dummy.matrix);
    }
    this.windmills.count = n;
    this.windmills.visible = n > 0;
    if (n > 0) uploadUsed(this.windmills.instanceMatrix, this.windmills.count);

    // 2. Mine winding wheels + moving ore carts
    n = 0;
    for (const s of this.mineSpots) {
      const wheelAngle = Math.sin(timeSec * 0.55 + s.phase) * 5.2;
      this.dummy.position.set(s.x + 2.6, s.y + 5.72, s.z - 2.4);
      this.dummy.rotation.set(0, 0, wheelAngle);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.mineWheels.setMatrixAt(n, this.dummy.matrix);

      const cartT = 0.5 - 0.5 * Math.cos(timeSec * 0.72 + s.phase);
      const cartZ = s.z - 0.3 + cartT * 3.25;
      const rumble = Math.sin(timeSec * 18 + s.phase) * 0.015;
      this.dummy.position.set(s.x + 1.9, s.y + 0.3 + rumble, cartZ);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.oreCarts.setMatrixAt(n, this.dummy.matrix);
      n += 1;
    }
    this.mineWheels.count = n;
    this.mineWheels.visible = n > 0;
    this.oreCarts.count = n;
    this.oreCarts.visible = n > 0;
    if (n > 0) {
      uploadUsed(this.mineWheels.instanceMatrix, this.mineWheels.count);
      uploadUsed(this.oreCarts.instanceMatrix, this.oreCarts.count);
    }

    // 3. Spedition barrier gates + pulsing amber dispatch beacons
    n = 0;
    for (const s of this.depotSpots) {
      const log = this.city ? logisticsOf(this.city) : undefined;
      const hasTrucks = log?.depots.some((d) => d.cell === s.cell && d.drivers > 0) ?? false;
      const openWave = hasTrucks ? Math.max(0, Math.sin(timeSec * 0.85 + s.phase)) : 0;
      const liftAngle = openWave > 0.35 ? Math.min(1, (openWave - 0.35) * 3.0) * 1.15 : 0;
      this.dummy.position.set(s.x + 3.9, s.y + 1.05, s.z + 3.15);
      this.dummy.rotation.set(0, 0, -liftAngle);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.barriers.setMatrixAt(n, this.dummy.matrix);

      const pulse = hasTrucks ? 0.55 + 0.45 * Math.sin(timeSec * 4.5 + s.phase) : 0.2;
      this.dummy.position.set(s.x + 3.55, s.y + 4.35, s.z + 2.45);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.75 + pulse * 0.35);
      this.dummy.updateMatrix();
      this.beacons.setMatrixAt(n, this.dummy.matrix);
      this.color.setHex(hasTrucks ? 0xffb830 : 0x5c6870).multiplyScalar(0.6 + pulse * 0.7);
      this.beacons.setColorAt(n, this.color);
      n += 1;
    }
    this.barriers.count = n;
    this.barriers.visible = n > 0;
    let bn = n;
    // TV Tower pulsing red aviation warning beacons (share beacon InstancedMesh)
    for (const t of this.towerSpots) {
      if (bn >= MAX_DEPOTS) break;
      const flash = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(timeSec * 3.2 + t.phase), 2);
      const glow = 0.75 + nightAmt * 0.65;
      this.dummy.position.set(t.x, t.y, t.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar((0.85 + flash * 0.45) * glow);
      this.dummy.updateMatrix();
      this.beacons.setMatrixAt(bn, this.dummy.matrix);
      this.color.setHex(0xff3828).multiplyScalar(0.55 + flash * 1.15);
      this.beacons.setColorAt(bn, this.color);
      bn += 1;
    }
    this.beacons.count = bn;
    this.beacons.visible = bn > 0;
    if (n > 0) uploadUsed(this.barriers.instanceMatrix, this.barriers.count);
    if (bn > 0) {
      uploadUsed(this.beacons.instanceMatrix, this.beacons.count);
      if (this.beacons.instanceColor) uploadUsed(this.beacons.instanceColor, this.beacons.count);
    }

    // 4. Airport rotating radar dishes, fluttering windsocks & dusk/night runway approach lights
    n = 0;
    let rn = 0;
    const runwayLit = nightAmt > 0.12 && this.airportSpots.length > 0;
    const runwayFade = Math.max(0, Math.min(1, (nightAmt - 0.12) * 1.65));
    const rabbitStep = Math.floor(timeSec * 3.8) % 4;
    for (const s of this.airportSpots) {
      if (s.big) {
        this.dummy.position.set(s.x + 2.0, s.y + 7.82, s.z + 7.0);
        this.dummy.rotation.set(0, timeSec * 1.15 + s.phase, 0);
        this.dummy.scale.setScalar(1);
      } else {
        this.dummy.position.set(s.x + 2.4, s.y + 5.15, s.z + 3.0);
        this.dummy.rotation.set(0, timeSec * 1.15 + s.phase, 0);
        this.dummy.scale.setScalar(0.75);
      }
      this.dummy.updateMatrix();
      this.radars.setMatrixAt(n, this.dummy.matrix);

      // Animated striped windsock pivoting at mast top
      const windYaw = 0.28 + Math.sin(timeSec * 0.95 + s.phase) * 0.34;
      const flutter = Math.sin(timeSec * 6.4 + s.phase * 1.3) * 0.08;
      if (s.big) {
        this.dummy.position.set(s.x - 12.8, s.y + 2.48, s.z - 0.8);
        this.dummy.scale.setScalar(1);
      } else {
        this.dummy.position.set(s.x - 3.8, s.y + 2.18, s.z + 0.4);
        this.dummy.scale.setScalar(0.75);
      }
      this.dummy.rotation.set(flutter * 0.4, windYaw, -0.06 + flutter);
      this.dummy.updateMatrix();
      this.windsocks.setMatrixAt(n, this.dummy.matrix);
      n += 1;

      if (runwayLit && rn + 24 <= MAX_RUNWAY_LIGHTS) {
        const setLight = (lx: number, ly: number, lz: number, hex: number, sc: number, intensity: number) => {
          this.dummy.position.set(s.x + lx, s.y + ly, s.z + lz);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.setScalar(sc * (0.65 + runwayFade * 0.55));
          this.dummy.updateMatrix();
          this.runwayLights.setMatrixAt(rn, this.dummy.matrix);
          this.runwayLights.setColorAt(rn, this.color.setHex(hex).multiplyScalar(intensity * runwayFade));
          rn += 1;
        };
        if (s.big) {
          const rz = -5.4;
          // West ALSF approach crossbar ("rabbit" chase towards threshold)
          const flash = rabbitStep === 0 || rabbitStep === 1 ? 1.85 : 0.72;
          const sc = rabbitStep === 0 || rabbitStep === 1 ? 1.22 : 0.82;
          for (const az of [-1.2, 0, 1.2]) {
            setLight(-14.22, 0.48, rz + az, 0xfff3cc, sc, flash);
          }
          // Green threshold lights (west)
          const threshBoost = rabbitStep === 2 ? 1.55 : 0.95;
          for (const tz of [-1.8, -0.6, 0.6, 1.8]) {
            setLight(-13.85, 0.46, rz + tz, 0x3ef080, 0.85, threshBoost);
          }
          // Warm amber runway edge lights (5 pairs along both sides)
          for (let ei = 0; ei < 5; ei += 1) {
            const ex = -10.4 + ei * 5.2;
            const edgePulse = 0.88 + 0.14 * Math.sin(timeSec * 2.2 + ei * 0.9 + s.phase);
            setLight(ex, 0.46, rz - 3.02, 0xffd87a, 0.78, edgePulse);
            setLight(ex, 0.46, rz + 3.02, 0xffd87a, 0.78, edgePulse);
          }
          // Ruby-red runway end lights (east)
          for (const tz of [-1.8, -0.6, 0.6, 1.8]) {
            setLight(13.85, 0.46, rz + tz, 0xff4838, 0.82, 1.05);
          }
        } else {
          const rz = -2.2;
          for (const tz of [-0.8, 0.8]) {
            setLight(-4.35, 0.42, rz + tz, 0x3ef080, 0.65, 1.1);
            setLight(4.35, 0.42, rz + tz, 0xff4838, 0.65, 1.0);
          }
          for (let ei = 0; ei < 4; ei += 1) {
            const ex = -3.0 + ei * 2.0;
            setLight(ex, 0.42, rz - 1.32, 0xffd87a, 0.58, 0.92);
            setLight(ex, 0.42, rz + 1.32, 0xffd87a, 0.58, 0.92);
          }
        }
      }
    }
    this.radars.count = n;
    this.radars.visible = n > 0;
    this.windsocks.count = n;
    this.windsocks.visible = n > 0;
    if (n > 0) {
      uploadUsed(this.radars.instanceMatrix, this.radars.count);
      uploadUsed(this.windsocks.instanceMatrix, this.windsocks.count);
    }
    this.runwayLights.count = rn;
    this.runwayLights.visible = rn > 0;
    if (rn > 0) {
      uploadUsed(this.runwayLights.instanceMatrix, this.runwayLights.count);
      if (this.runwayLights.instanceColor) uploadUsed(this.runwayLights.instanceColor, this.runwayLights.count);
    }

    // 5. Slewing Harbor Cranes + swinging cargo hooks
    n = 0;
    for (const s of this.harborSpots) {
      // Smoothly slew between quay container stack and seaward berth
      const swing = Math.sin(timeSec * 0.42 + s.phase) * 0.68;
      const yaw = s.facing + 0.32 + swing;
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.harborCranes.setMatrixAt(n, this.dummy.matrix);

      // Jib tip in world space (local 0, CRANE_JIB_TIP_Y, CRANE_JIB_REACH rotated by yaw)
      const tipX = s.x + Math.sin(yaw) * CRANE_JIB_REACH;
      const tipZ = s.z + Math.cos(yaw) * CRANE_JIB_REACH;
      const hoistLift = Math.sin(timeSec * 0.84 + s.phase) * 0.45;
      const sway = Math.cos(timeSec * 0.42 + s.phase) * 0.08;
      this.dummy.position.set(tipX, s.y + CRANE_JIB_TIP_Y + hoistLift, tipZ);
      this.dummy.rotation.set(sway * 0.5, yaw, sway);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.harborHooks.setMatrixAt(n, this.dummy.matrix);
      n += 1;
    }
    this.harborCranes.count = n;
    this.harborCranes.visible = n > 0;
    this.harborHooks.count = n;
    this.harborHooks.visible = n > 0;
    if (n > 0) {
      uploadUsed(this.harborCranes.instanceMatrix, this.harborCranes.count);
      uploadUsed(this.harborHooks.instanceMatrix, this.harborHooks.count);
    }

    // 6. Waving civic flags (School, Police, City Hall)
    n = 0;
    const cloth = this.flagArt ? this.painted : this.flags;
    for (const f of this.flagSpots) {
      const breezeYaw = 0.25 + Math.sin(timeSec * 2.4 + f.phase) * 0.22;
      const flutter = Math.sin(timeSec * 5.2 + f.phase * 1.7) * 0.09;
      this.dummy.position.set(f.x, f.y, f.z);
      this.dummy.rotation.set(flutter * 0.5, breezeYaw, flutter);
      this.dummy.scale.set(1 + Math.sin(timeSec * 4.1 + f.phase) * 0.04, 1, 1);
      if (this.flagArt) this.dummy.scale.multiplyScalar(f.big ? 1.9 : 1.15);
      if (this.flagArt && f.big) this.dummy.position.y += 0.35;
      this.dummy.updateMatrix();
      cloth.setMatrixAt(n, this.dummy.matrix);
      this.color.setHex(f.color);
      if (!this.flagArt) this.flags.setColorAt(n, this.color);
      n += 1;
    }
    cloth.count = n;
    this.flags.visible = n > 0 && !this.flagArt;
    this.painted.visible = n > 0 && this.flagArt !== "";
    if (n > 0) {
      uploadUsed(cloth.instanceMatrix, cloth.count);
      if (!this.flagArt && this.flags.instanceColor) uploadUsed(this.flags.instanceColor, this.flags.count);
    }

    // 7. Subtle alternating emergency blue lights on Fire & Police (brighter at night, calm by day)
    n = 0;
    const nightBoost = Math.max(0, Math.min(1, (nightAmt - 0.15) * 1.35));
    for (const s of this.sirenSpots) {
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 4.8 + s.phase + s.pairIndex * Math.PI);
      const glow = 0.25 + nightBoost * (0.35 + wave * 0.9);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.85 + nightBoost * wave * 0.32);
      this.dummy.updateMatrix();
      this.sirens.setMatrixAt(n, this.dummy.matrix);
      this.color.setHex(nightBoost > 0.2 && wave > 0.5 ? 0x45a8ff : 0x1c4c86).multiplyScalar(glow);
      this.sirens.setColorAt(n, this.color);
      n += 1;
    }
    this.sirens.count = n;
    this.sirens.visible = n > 0;
    if (n > 0) {
      uploadUsed(this.sirens.instanceMatrix, this.sirens.count);
      if (this.sirens.instanceColor) uploadUsed(this.sirens.instanceColor, this.sirens.count);
    }

    // 8. Soft rising chimney smoke & cooling-tower steam puffs (gfx-scaled, 0 per-frame allocations)
    let p = 0;
    for (const st of this.smokeStacks) {
      const puffsPerStack = gfxLevel === "low" ? (st.kind === "steam" ? 2 : 1) : gfxLevel === "medium" ? 3 : 4;
      const isSteam = st.kind === "steam";
      const speed = isSteam ? 0.24 : 0.29;
      for (let k = 0; k < puffsPerStack && p < MAX_SMOKE_PUFFS; k += 1) {
        const life = ((timeSec * speed + st.phase * 0.16 + k / puffsPerStack) % 1 + 1) % 1;
        const rise = life * (isSteam ? 5.1 : 4.2) * st.scale;
        const driftX = Math.sin(timeSec * 0.6 + st.phase + k) * 0.28 + life * (isSteam ? 1.1 : 1.45);
        const driftZ = Math.cos(timeSec * 0.5 + st.phase + k) * 0.2 - life * 0.42;
        const envelope = Math.sin(life * Math.PI);
        const rad = (isSteam ? 0.42 + life * 0.78 : 0.32 + life * 0.62) * envelope * st.scale;
        this.dummy.position.set(st.x + driftX, st.y + rise, st.z + driftZ);
        this.dummy.rotation.set(life * 1.4, life * 1.1 + st.phase, 0);
        this.dummy.scale.set(rad, rad * (isSteam ? 0.92 : 0.82), rad);
        this.dummy.updateMatrix();
        this.smoke.setMatrixAt(p, this.dummy.matrix);
        this.smoke.setColorAt(p, this.color.setHex(isSteam ? 0xf8fafc : 0xd8d1c6));
        p += 1;
      }
    }
    this.smoke.count = p;
    this.smoke.visible = p > 0;
    if (p > 0) {
      uploadUsed(this.smoke.instanceMatrix, this.smoke.count);
      if (this.smoke.instanceColor) uploadUsed(this.smoke.instanceColor, this.smoke.count);
    }
    // 9. Stadtpark shimmering fountain plumes
    n = 0;
    for (const s of this.fountainSpots) {
      const pulse = 0.86 + 0.22 * Math.sin(timeSec * 3.8 + s.phase) + 0.08 * Math.sin(timeSec * 7.3 + s.phase * 2);
      const spread = 0.92 + 0.12 * Math.cos(timeSec * 3.1 + s.phase);
      this.dummy.position.set(s.x, s.y + 1.66, s.z);
      this.dummy.rotation.set(0, timeSec * 1.4 + s.phase, 0);
      this.dummy.scale.set(spread, pulse, spread);
      this.dummy.updateMatrix();
      this.fountains.setMatrixAt(n++, this.dummy.matrix);
    }
    this.fountains.count = n;
    this.fountains.visible = n > 0;
    if (n > 0) uploadUsed(this.fountains.instanceMatrix, this.fountains.count);

    // 10. Offshore bobbing harbor navigation buoys + dusk/night flashing channel beacons
    n = 0;
    let bl = 0;
    const buoyLit = nightAmt > 0.15;
    const buoyFade = Math.max(0, Math.min(1, (nightAmt - 0.15) * 1.55));
    for (const b of this.buoySpots) {
      const bob = Math.sin(timeSec * 1.9 + b.phase) * 0.12;
      const pitch = Math.sin(timeSec * 1.45 + b.phase * 1.3) * 0.14;
      const roll = Math.cos(timeSec * 1.25 + b.phase * 0.9) * 0.16;
      this.dummy.position.set(b.x, SEA_SURFACE_Y + bob, b.z);
      this.dummy.rotation.set(pitch, b.phase, roll);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.buoys.setMatrixAt(n, this.dummy.matrix);
      const blink = buoyLit ? 0.85 + 0.35 * Math.max(0, Math.sin(timeSec * 3.2 + b.phase)) : 1.0;
      this.buoys.setColorAt(n, this.color.setHex(b.color).multiplyScalar(blink));
      if (buoyLit) {
        const flash = Math.pow(Math.max(0, Math.sin(timeSec * 2.8 + b.phase)), 2);
        const topX = b.x + Math.sin(roll) * 1.15;
        const topZ = b.z + Math.sin(pitch) * 1.15;
        this.dummy.position.set(topX, SEA_SURFACE_Y + bob + 1.18, topZ);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(0.7 + flash * 0.75 * buoyFade);
        this.dummy.updateMatrix();
        this.buoyLights.setMatrixAt(bl, this.dummy.matrix);
        const beaconHex = b.color === 0xd84336 ? 0xff4e40 : 0x42f582;
        this.buoyLights.setColorAt(bl, this.color.setHex(beaconHex).multiplyScalar((0.45 + flash * 1.35) * buoyFade));
        bl += 1;
      }
      n += 1;
    }
    this.buoys.count = n;
    this.buoys.visible = n > 0;
    if (n > 0) {
      uploadUsed(this.buoys.instanceMatrix, this.buoys.count);
      if (this.buoys.instanceColor) uploadUsed(this.buoys.instanceColor, this.buoys.count);
    }
    this.buoyLights.count = bl;
    this.buoyLights.visible = bl > 0;
    if (bl > 0) {
      uploadUsed(this.buoyLights.instanceMatrix, this.buoyLights.count);
      if (this.buoyLights.instanceColor) uploadUsed(this.buoyLights.instanceColor, this.buoyLights.count);
    }

    // 11. Spinning circular saw blades on lumber sawmills
    n = 0;
    for (const s of this.sawSpots) {
      const hum = Math.sin(timeSec * 32 + s.phase) * 0.008;
      this.dummy.position.set(s.x, s.y + hum, s.z);
      this.dummy.rotation.set(timeSec * 11.5 + s.phase, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.sawBlades.setMatrixAt(n++, this.dummy.matrix);
    }
    this.sawBlades.count = n;
    this.sawBlades.visible = n > 0;
    if (n > 0) uploadUsed(this.sawBlades.instanceMatrix, this.sawBlades.count);

    // 12. Gently bobbing & tacking coastal sailboats / fishing cutters
    const sailCap = gfxLevel === "low" ? 6 : gfxLevel === "medium" ? 10 : MAX_SAILBOATS;
    let sn = 0;
    for (let i = 0; i < this.sailboatSpots.length && sn < sailCap; i += 1) {
      const sb = this.sailboatSpots[i]!;
      const ang = timeSec * sb.speed + sb.phase;
      const sx = sb.x + Math.cos(ang) * sb.radius;
      const sz = sb.z + Math.sin(ang) * sb.radius * 0.72;
      const vx = -Math.sin(ang) * sb.radius * sb.speed;
      const vz = Math.cos(ang) * sb.radius * 0.72 * sb.speed;
      const yaw = Math.atan2(vx, vz);
      const bob = Math.sin(timeSec * 1.85 + sb.phase * 1.7) * 0.08;
      const pitch = Math.sin(timeSec * 1.5 + sb.phase) * 0.06;
      const heel = (sb.speed >= 0 ? 0.09 : -0.09) + Math.cos(timeSec * 1.35 + sb.phase * 1.2) * 0.06;
      this.dummy.position.set(sx, BOAT_SEA_Y + bob, sz);
      this.dummy.rotation.set(pitch, yaw, heel);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.sailboats.setMatrixAt(sn, this.dummy.matrix);
      this.sailboats.setColorAt(sn, this.color.setHex(sb.color));
      sn += 1;
    }
    this.sailboats.count = sn;
    this.sailboats.visible = sn > 0;
    if (sn > 0) {
      uploadUsed(this.sailboats.instanceMatrix, this.sailboats.count);
      if (this.sailboats.instanceColor) uploadUsed(this.sailboats.instanceColor, this.sailboats.count);
    }
  }

  dispose(): void {
    const mats = new Set<THREE.Material>();
    for (const m of [
      this.windmills,
      this.mineWheels,
      this.oreCarts,
      this.barriers,
      this.beacons,
      this.radars,
      this.harborCranes,
      this.harborHooks,
      this.flags,
      this.painted,
      this.sirens,
      this.smoke,
      this.fountains,
      this.buoys,
      this.buoyLights,
      this.sawBlades,
      this.windsocks,
      this.runwayLights,
      this.sailboats,
    ]) {
      m.geometry.dispose();
      mats.add(m.material as THREE.Material);
    }
    for (const mat of mats) mat.dispose();
  }
}
