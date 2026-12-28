import * as THREE from "three";
import {
  MINE_MATERIALS,
  MINE_HIT_POWER,
  MINE_LOAD,
  MINE_PASSAGE_COUNT,
  MINE_RING_PEAK,
  mineHitQuality,
  mineMaterialSpec,
  mineRingPeriod,
  type MineHit,
  type MineMaterial,
  type MinePassageSpec,
} from "../../../shared/src/mine.ts";
import { playSfx } from "../audio/sfx.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { MineFigure, buildPickaxe } from "./mineFigures.ts";

export interface MineVeinProgress {
  id: MineMaterial;
  active: boolean;
  discovered: boolean;
  veinCount: number;
  progress: number;
  workers: number;
}

export interface MineNearbyWall {
  id: number;
  label: string;
  deep: boolean;
  dist: number;
}

export interface MineBlastCountdown {
  id: number;
  label: string;
  remaining: number;
}

export interface MineFrameInfo {
  veins: MineVeinProgress[];
  targetVein: MineMaterial | null;
  nearbyVein: MineMaterial | null;
  nearbyWall: MineNearbyWall | null;
  blasting: MineBlastCountdown | null;
  locationLabel: string;
  blastedCount: number;
  discoveredCount: number;
  /** The vein within reach: what is left of the load, full hits in a row. Null too far away. */
  strike: { material: MineMaterial; left: number; streak: number; ready: boolean } | null;
}

/** What happened at a vein or wall, for friends in the same mine. */
export type MineAct = "fuse" | "hit" | "break";

export interface MineSceneHooks {
  onHarvest: (mat: MineMaterial, assisted: boolean, full: boolean) => void;
  /** The city does not know about these yet: tell it again. False = it cannot be (no money, no mine). */
  onRepeat: (blasted: number, discovered: number) => boolean;
  onLost: () => void;
  onAct: (act: MineAct, passageId: number, power: number) => void;
  onEnableMaterial: (mat: MineMaterial) => void;
  onBlastComplete: (passageId: number) => void;
  onDiscover: (passageId: number) => void;
}

interface Box2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface PassageLayout {
  id: number;
  parent: number;
  /** Direction vector from parent room into this passage. */
  dx: number;
  dz: number;
  wallPos: [number, number, number];
  /** Rotation Y of the blastable rock wall so its front faces into the parent room. */
  wallRotY: number;
  corridor: Box2D;
  chamber: Box2D;
  /** Extra doorway overlap box so wall-sliding never catches on the corridor seam. */
  seam: Box2D;
  featurePos: [number, number, number];
  /** Where the vein looks: miners and players stand on this side. */
  face: [number, number];
  lanternPos: [number, number, number];
  chamberLanternPos: [number, number, number];
}

export const HUB_BOX: Box2D = { minX: -5.2, maxX: 5.2, minZ: -4.8, maxZ: 4.8 };

export const PASSAGE_LAYOUTS: readonly PassageLayout[] = [
  // 0: Nord-Stollen (from Hub North)
  {
    id: 0, parent: -1, dx: 0, dz: -1,
    wallPos: [0, 0, -4.85], wallRotY: 0,
    corridor: { minX: -1.75, maxX: 1.75, minZ: -10.8, maxZ: -4.5 },
    chamber: { minX: -3.5, maxX: 3.5, minZ: -16.2, maxZ: -10.5 },
    seam: { minX: -1.65, maxX: 1.65, minZ: -11.3, maxZ: -4.2 },
    // Beside the way to the deep shaft, not in front of it
    featurePos: [-2.6, 0, -13.35],
    face: [1, 0],
    lanternPos: [1.35, 2.55, -7.6],
    chamberLanternPos: [-2.4, 2.9, -13.2],
  },
  // 1: West-Stollen (from Hub West)
  {
    id: 1, parent: -1, dx: -1, dz: 0,
    wallPos: [-5.25, 0, -1.2], wallRotY: Math.PI / 2,
    corridor: { minX: -11.2, maxX: -4.9, minZ: -2.9, maxZ: 0.5 },
    chamber: { minX: -16.8, maxX: -10.9, minZ: -4.4, maxZ: 2.0 },
    seam: { minX: -11.7, maxX: -4.6, minZ: -2.75, maxZ: 0.35 },
    featurePos: [-13.85, 0, -3.5],
    face: [0, 1],
    lanternPos: [-8.1, 2.55, -2.45],
    chamberLanternPos: [-13.8, 2.9, 1.1],
  },
  // 2: Ost-Stollen (from Hub East)
  {
    id: 2, parent: -1, dx: 1, dz: 0,
    wallPos: [5.25, 0, -1.2], wallRotY: -Math.PI / 2,
    corridor: { minX: 4.9, maxX: 11.2, minZ: -2.9, maxZ: 0.5 },
    chamber: { minX: 10.9, maxX: 16.8, minZ: -4.4, maxZ: 2.0 },
    seam: { minX: 4.6, maxX: 11.7, minZ: -2.75, maxZ: 0.35 },
    featurePos: [13.85, 0, -3.5],
    face: [0, 1],
    lanternPos: [8.1, 2.55, -2.45],
    chamberLanternPos: [13.8, 2.9, 1.1],
  },
  // 3: Südwest-Stollen (from Hub South-West)
  {
    id: 3, parent: -1, dx: 0, dz: 1,
    wallPos: [-3.4, 0, 4.85], wallRotY: Math.PI,
    corridor: { minX: -4.8, maxX: -2.0, minZ: 4.5, maxZ: 10.2 },
    chamber: { minX: -6.8, maxX: -1.2, minZ: 9.9, maxZ: 15.2 },
    seam: { minX: -4.7, maxX: -2.1, minZ: 4.2, maxZ: 10.7 },
    featurePos: [-4.0, 0, 14.3],
    face: [0, -1],
    lanternPos: [-2.35, 2.55, 7.4],
    chamberLanternPos: [-5.6, 2.9, 12.6],
  },
  // 4: Südost-Stollen (from Hub South-East)
  {
    id: 4, parent: -1, dx: 0, dz: 1,
    wallPos: [3.4, 0, 4.85], wallRotY: Math.PI,
    corridor: { minX: 2.0, maxX: 4.8, minZ: 4.5, maxZ: 10.2 },
    chamber: { minX: 1.2, maxX: 6.8, minZ: 9.9, maxZ: 15.2 },
    seam: { minX: 2.1, maxX: 4.7, minZ: 4.2, maxZ: 10.7 },
    featurePos: [4.0, 0, 14.3],
    face: [0, -1],
    lanternPos: [2.35, 2.55, 7.4],
    chamberLanternPos: [5.6, 2.9, 12.6],
  },
  // 5: Tiefer Nord-Schacht (off Chamber 0 North)
  {
    id: 5, parent: 0, dx: 0, dz: -1,
    wallPos: [0, 0, -16.25], wallRotY: 0,
    corridor: { minX: -1.65, maxX: 1.65, minZ: -21.8, maxZ: -15.9 },
    chamber: { minX: -3.6, maxX: 3.6, minZ: -27.2, maxZ: -21.5 },
    seam: { minX: -1.55, maxX: 1.55, minZ: -22.3, maxZ: -15.6 },
    featurePos: [0, 0, -26.3],
    face: [0, 1],
    lanternPos: [-1.25, 2.55, -18.8],
    chamberLanternPos: [2.4, 2.9, -24.3],
  },
  // 6: Tiefer West-Stollen (off Chamber 1 West)
  {
    id: 6, parent: 1, dx: -1, dz: 0,
    wallPos: [-16.85, 0, -1.2], wallRotY: Math.PI / 2,
    corridor: { minX: -22.4, maxX: -16.5, minZ: -2.85, maxZ: 0.45 },
    chamber: { minX: -27.8, maxX: -22.1, minZ: -4.4, maxZ: 2.0 },
    seam: { minX: -22.9, maxX: -16.2, minZ: -2.7, maxZ: 0.3 },
    featurePos: [-26.9, 0, -1.2],
    face: [1, 0],
    lanternPos: [-19.4, 2.55, -2.4],
    chamberLanternPos: [-24.9, 2.9, 1.1],
  },
  // 7: Tiefer Ost-Stollen (off Chamber 2 East)
  {
    id: 7, parent: 2, dx: 1, dz: 0,
    wallPos: [16.85, 0, -1.2], wallRotY: -Math.PI / 2,
    corridor: { minX: 16.5, maxX: 22.4, minZ: -2.85, maxZ: 0.45 },
    chamber: { minX: 22.1, maxX: 27.8, minZ: -4.4, maxZ: 2.0 },
    seam: { minX: 16.2, maxX: 22.9, minZ: -2.7, maxZ: 0.3 },
    featurePos: [26.9, 0, -1.2],
    face: [-1, 0],
    lanternPos: [19.4, 2.55, -2.4],
    chamberLanternPos: [24.9, 2.9, 1.1],
  },
];

interface PassageRuntime {
  spec: MinePassageSpec;
  layout: PassageLayout;
  wallGroup: THREE.Group;
  wallHit: THREE.Mesh;
  crackMat: THREE.MeshStandardMaterial;
  tunnelGroup: THREE.Group;
  featureGroup: THREE.Group;
  featureHit: THREE.Mesh | null;
  featureLight: THREE.PointLight | null;
  glowMats: THREE.MeshStandardMaterial[];
  pulse: number;
  /** Ore that breaks off blow by blow, power left in this load, seconds until the next one. */
  crystals: THREE.Mesh[];
  load: number;
  regrow: number;
  baseScale: number;
  discoveredVisual: boolean;
}

interface MinerRig {
  group: THREE.Group;
  figure: MineFigure;
  assignedPassage: number;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  phase: number;
  swingSpeed: number;
  lastHitCycle: number;
}

interface Spark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  spin: number;
}

interface Lantern {
  pivot: THREE.Group;
  light: THREE.PointLight | null;
  phase: number;
  baseIntensity: number;
}

export type MinePickResult =
  | { kind: "vein"; material: MineMaterial; passageId: number }
  | { kind: "wall"; passageId: number }
  | null;

const EYE_Y = 1.62;
const WALK_SPEED = 4.45;
export const WALL_MARGIN = 0.68;
const BLAST_DURATION = 1.35;
/** Near enough to swing at a vein, and how near the rock lets anybody. */
const REACH = 3.4;
const ROCK_RADIUS = 1.28;
const REGROW_SEC = 1.5;
/** A blast the city does not know after this time is told again, that many times. Only then the wall comes back. */
const DOUBT_SEC = 1.5;
const DOUBT_TRIES = 6;

interface MinePeer {
  figure: MineFigure;
  look: string;
  sign: THREE.Sprite;
  x: number;
  z: number;
  yaw: number;
  swing: number;
  at: number;
}

function insideBox(b: Box2D, x: number, z: number, margin: number): boolean {
  return x >= b.minX + margin && x <= b.maxX - margin && z >= b.minZ + margin && z <= b.maxZ - margin;
}

/**
 * Pure walkability check for the underground mine (hub + blasted passages).
 * Extends each blasted seam along its walking axis into both connected rooms by WALL_MARGIN
 * while keeping full lateral WALL_MARGIN so players never get stuck at seams or clip through walls.
 */
export function isMinePointWalkable(x: number, z: number, blastedMask: number): boolean {
  if (insideBox(HUB_BOX, x, z, WALL_MARGIN)) return true;
  for (let i = 0; i < PASSAGE_LAYOUTS.length; i += 1) {
    if ((blastedMask & (1 << i)) === 0) continue;
    const layout = PASSAGE_LAYOUTS[i]!;
    if (insideBox(layout.corridor, x, z, WALL_MARGIN)) return true;
    if (insideBox(layout.chamber, x, z, WALL_MARGIN)) return true;
    const marginX = layout.dx !== 0 ? -WALL_MARGIN : WALL_MARGIN;
    const marginZ = layout.dz !== 0 ? -WALL_MARGIN : WALL_MARGIN;
    if (
      x >= layout.seam.minX + marginX &&
      x <= layout.seam.maxX - marginX &&
      z >= layout.seam.minZ + marginZ &&
      z <= layout.seam.maxZ - marginZ
    ) {
      return true;
    }
  }
  return false;
}

function insideBoxRaw(b: Box2D, x: number, z: number): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

/**
 * 0.192: Walkable 3D underground mine with 8 blastable rock walls, branching tunnels & chambers,
 * dynamite countdowns with flying rock chunks, ore vein discovery (multiple Iron veins, Coal,
 * Copper, Gold & crystal caches), animated miners, first-person headlamp & pickaxe.
 */
export class MineScene {
  public active = false;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly lowGfx: boolean;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private hooks: MineSceneHooks | null = null;

  private passages: PassageRuntime[] = [];
  private blastedMask = 0;
  private discoveredMask = 0;
  private activeMats: MineMaterial[] = [];
  private matProgress = new Map<MineMaterial, number>();
  private workerCount = 3;
  private deepShaft = false;

  private wallHitMeshes: THREE.Object3D[] = [];
  private veinHitMeshes: THREE.Object3D[] = [];
  private miners: MinerRig[] = [];
  private lanterns: Lantern[] = [];
  private headlamp: THREE.PointLight | null = null;
  private blastFlash: THREE.PointLight | null = null;
  private blastFlashLife = 0;

  private cartGroup: THREE.Group | null = null;
  private cartWheels: THREE.Mesh[] = [];
  private hoistCage: THREE.Group | null = null;
  private pickPivot: THREE.Group | null = null;

  // Dynamite bundle during blast countdown
  private dynamiteGroup: THREE.Group | null = null;
  private dynamiteSparkLight: THREE.PointLight | null = null;
  private blastingPassage = -1;
  private blastRemaining = 0;
  private fuseSparkAcc = 0;

  // Spark & rock debris pool
  private sparks: Spark[] = [];
  private sparkGeo: THREE.BoxGeometry | null = null;
  private sparkMats: THREE.MeshBasicMaterial[] = [];
  private rockDebrisGeo: THREE.DodecahedronGeometry | null = null;
  private rockDebrisMat: THREE.MeshStandardMaterial | null = null;
  private debris: Spark[] = [];

  // Player walk & camera state
  private posX = 0;
  private posZ = 1.8;
  private velX = 0;
  private velZ = 0;
  private yaw = 0; // 0 = looking -Z (North)
  private pitch = -0.04;
  private walkBobPhase = 0;
  private stepTimer = 0;
  private shakeAmt = 0;

  private moveKeys = { fwd: false, back: false, left: false, right: false };
  private stickX = 0;
  private stickY = 0;

  // Pickaxe & combo
  private time = 0;
  private pickSwing = 0;
  private pickSwingPower = 1;
  private streak = 0;
  private ring: { group: THREE.Group; outer: THREE.Mesh; outerMat: THREE.MeshBasicMaterial; dotMat: THREE.MeshBasicMaterial } | null = null;
  private ringPhase = 0;
  private ringVein = -1;
  private ringLock = 0;
  /** Blows on this load: only full hits make a full cart. */
  private loadHits: Record<MineHit, number> = { perfect: 0, good: 0, weak: 0 };
  /** Turn towards the rock after a blow, until this runs out or the player looks around. */
  private faceTime = 0;
  /** The fuse belongs to a friend: they pay and tell the city. */
  private blastRemote = false;
  private doubt = 0;
  private doubtTries = 0;
  private readonly friends = new Map<string, MinePeer>();
  /** Only one player in a mine counts the work of the miners. */
  public autoLead = true;

  // Scratch objects (zero-allocation render loop)
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly _fwd = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _camDir = new THREE.Vector3();
  private readonly veinsScratch: MineVeinProgress[] = MINE_MATERIALS.map((spec) => ({
    id: spec.id,
    active: false,
    discovered: false,
    veinCount: 0,
    progress: 0,
    workers: 0,
  }));

  constructor(renderer: THREE.WebGLRenderer, lowGfx: boolean, private readonly sign: (name: string) => THREE.Sprite) {
    this.renderer = renderer;
    this.lowGfx = lowGfx;
  }

  public open(
    passageSpecs: readonly MinePassageSpec[],
    blastedMask: number,
    discoveredMask: number,
    activeMats: MineMaterial[],
    workerCount: number,
    deepShaft: boolean,
    hooks: MineSceneHooks,
  ): void {
    this.close();
    this.hooks = hooks;
    this.blastedMask = blastedMask & 0xff;
    this.discoveredMask = (discoveredMask & 0xff) & this.blastedMask;
    this.activeMats = [...activeMats];
    this.workerCount = Math.max(1, Math.min(8, workerCount || 2));
    this.deepShaft = deepShaft;

    this.matProgress.clear();
    for (const m of MINE_MATERIALS) this.matProgress.set(m.id, 0);

    this.posX = 0;
    this.posZ = 1.8;
    this.velX = 0;
    this.velZ = 0;
    this.yaw = 0;
    this.pitch = -0.04;
    this.walkBobPhase = 0;
    this.stepTimer = 0;
    this.shakeAmt = 0;
    this.time = 0;
    this.pickSwing = 0;
    this.streak = 0;
    this.ringVein = -1;
    this.ringPhase = 0;
    this.ringLock = 0;
    this.faceTime = 0;
    this.doubt = 0;
    this.doubtTries = 0;
    this.blastingPassage = -1;
    this.blastRemaining = 0;
    this.stickX = 0;
    this.stickY = 0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x3a2a33);
    scene.fog = new THREE.FogExp2(0x3a2a33, 0.03);

    const rect = this.renderer.domElement.getBoundingClientRect();
    const aspect = Math.max(0.4, (rect.width || window.innerWidth) / Math.max(1, rect.height || window.innerHeight));
    const camera = new THREE.PerspectiveCamera(64, aspect, 0.08, 48);
    scene.add(camera);

    this.scene = scene;
    this.camera = camera;

    this.buildLighting(scene, camera);
    this.buildHub(scene);
    this.buildRailsAndCart(scene);
    this.buildHoistCage(scene);
    this.buildPassages(scene, passageSpecs);
    this.buildDynamiteProp(scene);
    this.buildMiners(scene, this.workerCount);
    this.buildFirstPersonPickaxe(camera);
    this.buildParticlePools(scene);
    this.buildRing(scene);

    this.syncPassageVisibility();
    this.assignMinersToActiveVeins(true);
    this.applyCameraPose();
    this.active = true;
  }

  public close(): void {
    this.active = false;
    this.hooks = null;
    this.moveKeys = { fwd: false, back: false, left: false, right: false };
    this.stickX = 0;
    this.stickY = 0;
    this.blastingPassage = -1;
    this.blastRemaining = 0;
    this.blastFlashLife = 0;
    this.fuseSparkAcc = 0;
    if (this.dynamiteGroup) this.dynamiteGroup.visible = false;
    if (this.blastFlash) this.blastFlash.intensity = 0;
    if (this.dynamiteSparkLight) this.dynamiteSparkLight.intensity = 0;
    if (this.scene) {
      this.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          for (const m of mat) m.dispose();
        } else if (mat) {
          mat.dispose();
        }
      });
    }
    this.sparkGeo?.dispose();
    for (const m of this.sparkMats) m.dispose();
    this.rockDebrisGeo?.dispose();
    this.rockDebrisMat?.dispose();
    this.sparkGeo = null;
    this.sparkMats = [];
    this.rockDebrisGeo = null;
    this.rockDebrisMat = null;
    this.sparks = [];
    this.debris = [];
    this.passages = [];
    this.wallHitMeshes = [];
    this.veinHitMeshes = [];
    this.miners = [];
    this.friends.clear();
    this.ring = null;
    this.lanterns = [];
    this.headlamp = null;
    this.blastFlash = null;
    this.cartGroup = null;
    this.cartWheels = [];
    this.hoistCage = null;
    this.pickPivot = null;
    this.dynamiteGroup = null;
    this.dynamiteSparkLight = null;
    this.scene = null;
    this.camera = null;
  }

  public resize(width: number, height: number): void {
    if (!this.camera) return;
    this.camera.aspect = Math.max(0.4, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  public setExplorationState(blastedMask: number, discoveredMask: number, activeMats: MineMaterial[]): void {
    this.blastedMask = blastedMask & 0xff;
    this.discoveredMask = (discoveredMask & 0xff) & this.blastedMask;
    this.activeMats = [...activeMats];
    this.syncPassageVisibility();
    this.assignMinersToActiveVeins(false);
  }

  /** Same, but what is open here and not yet known to the city stays open. */
  public addExploration(blastedMask: number, discoveredMask: number, activeMats: MineMaterial[]): void {
    this.setExplorationState(this.blastedMask | blastedMask, this.discoveredMask | discoveredMask, activeMats);
  }

  public setActiveMaterials(mats: MineMaterial[]): void {
    this.activeMats = [...mats];
    this.assignMinersToActiveVeins(false);
  }

  public setMoveKey(dir: "fwd" | "back" | "left" | "right", down: boolean): void {
    this.moveKeys[dir] = down;
  }

  public setMoveStick(x: number, y: number): void {
    this.stickX = Math.max(-1, Math.min(1, x));
    this.stickY = Math.max(-1, Math.min(1, y));
  }

  public lookBy(dx: number, dy: number): void {
    this.faceTime = 0;
    this.yaw -= dx * 0.0052;
    this.pitch = Math.max(-0.82, Math.min(0.82, this.pitch - dy * 0.0046));
  }

  public isBlasting(): boolean {
    return this.blastingPassage >= 0;
  }

  /** Start the 1.35 s dynamite fuse countdown on a reachable, unblasted rock wall. */
  public startBlast(passageId: number, remote = false): boolean {
    if (!this.active || this.blastingPassage >= 0) return false;
    const p = this.passages[passageId];
    if (!p) return false;
    if ((this.blastedMask & (1 << passageId)) !== 0) return false;
    if (p.layout.parent >= 0 && (this.blastedMask & (1 << p.layout.parent)) === 0) return false;

    this.blastingPassage = passageId;
    this.blastRemote = remote;
    if (!remote) this.hooks?.onAct("fuse", passageId, 0);
    this.blastRemaining = BLAST_DURATION;
    this.fuseSparkAcc = 0;

    if (this.dynamiteGroup) {
      const [wx, , wz] = p.layout.wallPos;
      // Place dynamite on the player-facing side of the wall
      this.dynamiteGroup.position.set(
        wx - p.layout.dx * 0.42,
        1.15,
        wz - p.layout.dz * 0.42,
      );
      this.dynamiteGroup.rotation.y = p.layout.wallRotY;
      this.dynamiteGroup.visible = true;
    }
    playSfx("mineFuse");
    return true;
  }

  public pickAt(clientX: number, clientY: number, rect: DOMRect): MinePickResult {
    if (!this.camera || !this.active) return null;
    this.pointerNdc.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Check unblasted walls first if within interaction distance
    const activeWalls = this.wallHitMeshes.filter((m) => {
      const id = m.userData.blastPassage as number;
      if ((this.blastedMask & (1 << id)) !== 0) return false;
      const layout = PASSAGE_LAYOUTS[id];
      return layout.parent < 0 || (this.blastedMask & (1 << layout.parent)) !== 0;
    });
    const wallHits = this.raycaster.intersectObjects(activeWalls, false);
    if (wallHits.length > 0 && wallHits[0].distance <= 9.5) {
      const id = wallHits[0].object.userData.blastPassage as number;
      if (typeof id === "number") return { kind: "wall", passageId: id };
    }

    // Check discovered ore veins
    const activeVeins = this.veinHitMeshes.filter((m) => {
      const id = m.userData.veinPassage as number;
      return (this.discoveredMask & (1 << id)) !== 0;
    });
    const veinHits = this.raycaster.intersectObjects(activeVeins, false);
    if (veinHits.length > 0 && veinHits[0].distance <= 11.5) {
      const mat = veinHits[0].object.userData.mineVein as MineMaterial | undefined;
      const pid = veinHits[0].object.userData.veinPassage as number | undefined;
      if (mat && typeof pid === "number") return { kind: "vein", material: mat, passageId: pid };
    }

    return null;
  }

  // ------------------------------------------------------------------ Working a vein by hand

  /** One blow with the pickaxe at the vein in reach. What counts is the moment: the ring has to sit on the spot. */
  public strike(): MineHit | null {
    const near = this.active ? this.findNearbyVein() : null;
    if (!near || !this.ring) return null;
    const p = this.passages[near.passageId]!;
    if (p.regrow > 0 || this.ringLock > 0) return null;
    if (!this.activeMats.includes(near.material)) this.hooks?.onEnableMaterial(near.material);
    if (this.ringVein !== p.spec.id) this.placeRing(p);
    const hit = mineHitQuality(this.ringPhase, mineRingPeriod(this.streak));
    const power = MINE_HIT_POWER[hit];
    this.streak = hit === "perfect" ? Math.min(6, this.streak + 1) : hit === "good" ? this.streak : 0;
    this.loadHits[hit] += 1;
    this.pickSwing = 1;
    this.pickSwingPower = hit === "perfect" ? 1.35 : hit === "good" ? 1.05 : 0.7;
    this.faceTime = 0.35;
    this.shakeAmt = Math.max(this.shakeAmt, hit === "perfect" ? 0.09 : hit === "good" ? 0.05 : 0.015);
    const at = this.ring.group.position;
    this.emitSparks(at.x, at.y, at.z, near.material, hit === "perfect" ? 18 : hit === "good" ? 9 : 2);
    playSfx(hit === "perfect" ? "pickaxeHeavy" : "pickaxe");
    this.hooks?.onAct("hit", p.spec.id, power);
    this.chip(p, power);
    if (p.load <= 0) {
      const full = this.loadHits.perfect >= 3 && this.loadHits.weak === 0;
      this.breakLoad(p);
      this.hooks?.onAct("break", p.spec.id, 0);
      this.hooks?.onHarvest(near.material, true, full);
    }
    this.placeRing(p);
    this.ringLock = 0.16;
    return hit;
  }

  public get atVein(): boolean {
    return this.active && this.findNearbyVein() !== null;
  }

  private chip(p: PassageRuntime, power: number): void {
    p.load -= power;
    p.pulse = 1;
    this.showCrystals(p, 1);
  }

  /** The load comes off: rocks fly, the vein is bare for a moment. */
  private breakLoad(p: PassageRuntime): void {
    p.load = 0;
    p.regrow = REGROW_SEC;
    p.pulse = 1.4;
    this.loadHits = { perfect: 0, good: 0, weak: 0 };
    const [fx, , fz] = p.layout.featurePos;
    const [dx, dz] = p.layout.face;
    this.emitBlastDebris(fx + dx, 1.25, fz + dz, dx * 0.35, dz * 0.35, 14);
    this.emitSparks(fx + dx, 1.4, fz + dz, p.spec.material ?? "gold", 26);
    this.shakeAmt = Math.max(this.shakeAmt, 0.14);
    playSfx("mineYield");
    this.showCrystals(p, 1);
  }

  private showCrystals(p: PassageRuntime, grown: number): void {
    const shown = p.regrow > 0 ? (grown < 1 ? p.crystals.length : 0) : Math.ceil((Math.max(0, p.load) / MINE_LOAD) * p.crystals.length);
    p.crystals.forEach((crystal, i) => {
      crystal.visible = i < shown;
      crystal.scale.copy(crystal.userData.size as THREE.Vector3).multiplyScalar(Math.max(0.01, grown));
    });
  }

  private updateLoads(dt: number): void {
    for (const p of this.passages) {
      if (p.regrow <= 0) continue;
      p.regrow = Math.max(0, p.regrow - dt);
      if (p.regrow === 0) {
        p.load = MINE_LOAD;
        this.showCrystals(p, 1);
      } else if (p.regrow < REGROW_SEC * 0.6) this.showCrystals(p, 1 - p.regrow / (REGROW_SEC * 0.6));
    }
  }

  private buildRing(scene: THREE.Scene): void {
    const flat = (color: number, opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const group = new THREE.Group();
    const dotMat = flat(0xf5b83a, 0.95);
    const outerMat = flat(0xfaf3e4, 0.95);
    const shade = new THREE.Mesh(new THREE.CircleGeometry(0.235, 40), flat(0x3b2f39, 0.55));
    const goal = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.215, 40), dotMat);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), dotMat);
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.205, 48), outerMat);
    [shade, goal, dot, outer].forEach((mesh, i) => {
      mesh.renderOrder = 20 + i;
      group.add(mesh);
    });
    group.visible = false;
    scene.add(group);
    this.ring = { group, outer, outerMat, dotMat };
  }

  /** A new weak spot somewhere on the front of the vein. */
  private placeRing(p: PassageRuntime): void {
    const [fx, , fz] = p.layout.featurePos;
    const [dx, dz] = p.layout.face;
    const old = this.ring!.group.position.y;
    const across = (Math.random() * 2 - 1) * 0.62;
    let y = 0.95 + Math.random() * 0.75;
    if (Math.abs(y - old) < 0.2) y += y > 1.3 ? -0.3 : 0.3;
    this.ring!.group.position.set(fx + dx * 1.15 + dz * across, y, fz + dz * 1.15 - dx * across);
    this.ringPhase = 0;
    this.ringVein = p.spec.id;
  }

  private updateRing(dt: number): void {
    const ring = this.ring;
    if (!ring || !this.camera) return;
    this.ringLock = Math.max(0, this.ringLock - dt);
    const near = this.findNearbyVein();
    const p = near ? this.passages[near.passageId]! : null;
    ring.group.visible = Boolean(p && p.regrow <= 0);
    if (!p) {
      this.ringVein = -1;
      this.streak = 0;
      return;
    }
    if (p.regrow > 0) return;
    if (this.ringVein !== p.spec.id) {
      this.loadHits = { perfect: 0, good: 0, weak: 0 };
      this.placeRing(p);
    }
    const period = mineRingPeriod(this.streak);
    this.ringPhase += dt / period;
    if (this.ringPhase >= 1.12) this.ringPhase = 0;
    ring.outer.scale.setScalar(Math.max(0.45, 1 + (MINE_RING_PEAK - this.ringPhase) * 2.9));
    const hit = mineHitQuality(this.ringPhase, period);
    ring.outerMat.color.setHex(hit === "perfect" ? 0x5fd68b : hit === "good" ? 0xf5b83a : 0xfaf3e4);
    ring.dotMat.color.setHex(hit === "perfect" ? 0x5fd68b : 0xf5b83a);
    ring.group.quaternion.copy(this.camera.quaternion);
    if (this.faceTime > 0) {
      // Turn along, so that the next spot is in the picture
      this.faceTime = Math.max(0, this.faceTime - dt);
      const dx = ring.group.position.x - this.posX;
      const dz = ring.group.position.z - this.posZ;
      const turn = Math.atan2(-dx, -dz) - this.yaw;
      const k = 1 - Math.exp(-dt * 9);
      this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      this.pitch += (Math.atan2(ring.group.position.y - EYE_Y, Math.hypot(dx, dz)) * 0.6 - this.pitch) * k;
    }
  }

  // ------------------------------------------------------------------ Friends in the same mine

  public get pose(): { x: number; z: number; yaw: number } {
    return { x: this.posX, z: this.posZ, yaw: this.yaw };
  }

  public setFriend(id: string, name: string, config: AvatarConfig, x: number, z: number, yaw: number): void {
    if (!this.scene) return;
    const look = name + JSON.stringify(config);
    let friend = this.friends.get(id);
    if (friend && friend.look !== look) {
      this.removeFriend(id);
      friend = undefined;
    }
    if (!friend) {
      const figure = new MineFigure(config, 0.7, 0xd9482c);
      const sign = this.sign(name);
      sign.scale.set(0.26 * (sign.userData.ratio as number), 0.26, 1);
      sign.position.y = 2.1;
      figure.root.add(sign);
      figure.root.position.set(x, 0, z);
      this.scene.add(figure.root);
      friend = { figure, look, sign, x, z, yaw, swing: 0, at: 0 };
      this.friends.set(id, friend);
    }
    friend.x = x;
    friend.z = z;
    friend.yaw = yaw;
    friend.at = this.time;
  }

  public removeFriend(id: string): void {
    const friend = this.friends.get(id);
    if (!friend) return;
    friend.sign.material.map?.dispose();
    friend.sign.material.dispose();
    this.scene?.remove(friend.figure.root);
    this.friends.delete(id);
  }

  public friendIds(): string[] {
    return [...this.friends.keys()];
  }

  /** Fuse, blow or broken load of a friend, seen and heard here as well. */
  public friendAct(id: string, act: MineAct, passageId: number, power: number): void {
    const p = this.passages[passageId];
    if (!p || !this.active) return;
    if (act === "fuse") {
      this.startBlast(passageId, true);
      return;
    }
    const friend = this.friends.get(id);
    if (friend) friend.swing = 1;
    if (act === "break") {
      if (p.regrow <= 0) this.breakLoad(p);
      return;
    }
    if (p.regrow > 0) return;
    // The one who gives the last blow gets the load, so a bit stays until it is told
    this.chip(p, Math.min(power, Math.max(0, p.load - 0.2)));
    const [fx, , fz] = p.layout.featurePos;
    this.emitSparks(fx + p.layout.face[0], 1.35, fz + p.layout.face[1], p.spec.material ?? "gold", 4);
    if (Math.hypot(this.posX - fx, this.posZ - fz) < 9) playSfx("pickaxe");
  }

  private updateFriends(dt: number): void {
    for (const [id, friend] of this.friends) {
      if (this.time - friend.at > 5) {
        this.removeFriend(id);
        continue;
      }
      const at = friend.figure.root.position;
      const k = 1 - Math.exp(-dt * 11);
      const mx = (friend.x - at.x) * k;
      const mz = (friend.z - at.z) * k;
      at.x += mx;
      at.z += mz;
      // Walk yaw 0 looks along -z, figures along +z
      const turn = friend.yaw + Math.PI - friend.figure.root.rotation.y;
      friend.figure.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      friend.swing = Math.max(0, friend.swing - dt * 2.6);
      friend.figure.update(dt, Math.hypot(mx, mz) / dt, friend.swing > 0 ? Math.sin(friend.swing * Math.PI) : 0, friend.swing > 0);
      // Nobody looks at the inside of the other head
      friend.figure.root.visible = Math.hypot(at.x - this.posX, at.z - this.posZ) > 0.45;
    }
  }

  /**
   * What the room knows about this mine. Walls that others opened fall here too, own ones wait for the
   * answer; returns the chambers somebody else found.
   */
  public syncWithCity(blasted: number, discovered: number, mats: MineMaterial[], dt: number): number[] {
    const opened = blasted & ~this.blastedMask & 0xff;
    const found = discovered & ~this.discoveredMask & 0xff;
    for (let id = 0; id < MINE_PASSAGE_COUNT; id += 1) {
      if ((opened & (1 << id)) === 0) continue;
      if (this.blastingPassage === id) {
        this.blastingPassage = -1;
        if (this.dynamiteGroup) this.dynamiteGroup.visible = false;
      }
      this.blow(id);
    }
    const missing = this.blastedMask & ~blasted;
    const unseen = this.discoveredMask & ~discovered;
    if (!missing && !unseen) this.doubt = this.doubtTries = 0;
    else this.doubt += dt;
    let lost = false;
    if (this.doubt > DOUBT_SEC) {
      this.doubt = 0;
      this.doubtTries += 1;
      lost = this.doubtTries > DOUBT_TRIES || !(this.hooks?.onRepeat(missing, unseen) ?? false);
    }
    if (lost) {
      // The city says no for good (money gone, mine torn down): back to what is really there
      this.doubtTries = 0;
      this.hooks?.onLost();
      this.setExplorationState(blasted, discovered, mats);
      if (!isMinePointWalkable(this.posX, this.posZ, this.blastedMask)) {
        this.posX = 0;
        this.posZ = 1.8;
      }
      return [];
    }
    if (opened || found || mats.length !== this.activeMats.length || mats.some((mat) => !this.activeMats.includes(mat))) {
      this.setExplorationState(this.blastedMask | blasted, this.discoveredMask | discovered, mats);
    }
    const out: number[] = [];
    for (let id = 0; id < MINE_PASSAGE_COUNT; id += 1) if (found & (1 << id)) out.push(id);
    return out;
  }

  public update(dt: number): MineFrameInfo {
    const step = Math.min(0.05, Math.max(0.001, dt));
    this.time += step;

    this.updateMovement(step);
    this.updateLoads(step);
    this.updateFriends(step);
    this.updateRing(step);
    this.updateDynamite(step);
    this.checkDiscovery();
    this.updateAmbientAnimation(step);
    this.updateAutoMining(step);
    this.updateMiners(step);
    this.updatePickaxe(step);
    this.updateParticles(step);
    this.applyCameraPose();

    const nearbyWall = this.findNearbyWall();
    const nearbyVein = this.findNearbyVein();
    const targetVein = nearbyVein?.material ?? this.pickTargetMaterial();

    const veins = this.veinsScratch;
    for (let i = 0; i < MINE_MATERIALS.length; i += 1) {
      const spec = MINE_MATERIALS[i]!;
      const count = this.discoveredVeinCount(spec.id);
      let workers = 0;
      for (let j = 0; j < this.miners.length; j += 1) {
        const m = this.miners[j]!;
        if (m.assignedPassage < 0) continue;
        const p = this.passages[m.assignedPassage];
        if (p?.spec.kind === "vein" && p.spec.material === spec.id) workers += 1;
      }
      const slot = veins[i]!;
      slot.active = this.activeMats.includes(spec.id);
      slot.discovered = count > 0;
      slot.veinCount = count;
      slot.progress = this.matProgress.get(spec.id) ?? 0;
      slot.workers = workers;
    }

    let blastedCount = 0;
    let discoveredCount = 0;
    for (let i = 0; i < MINE_PASSAGE_COUNT; i += 1) {
      if ((this.blastedMask & (1 << i)) !== 0) blastedCount += 1;
      if ((this.discoveredMask & (1 << i)) !== 0) discoveredCount += 1;
    }

    return {
      veins,
      targetVein,
      nearbyVein: nearbyVein?.material ?? null,
      nearbyWall,
      blasting: this.blastingPassage >= 0
        ? {
          id: this.blastingPassage,
          label: this.passages[this.blastingPassage]?.spec.label ?? "Stollen",
          remaining: Math.max(0, this.blastRemaining),
        }
        : null,
      locationLabel: this.currentLocationLabel(),
      blastedCount,
      discoveredCount,
      strike: nearbyVein ? { material: nearbyVein.material, left: Math.max(0, this.passages[nearbyVein.passageId]!.load / MINE_LOAD), streak: this.streak, ready: this.passages[nearbyVein.passageId]!.regrow <= 0 } : null,
    };
  }

  public render(): void {
    if (!this.scene || !this.camera) return;
    this.renderer.render(this.scene, this.camera);
  }

  // ------------------------------------------------------------------ Movement & Collision

  private isWalkable(x: number, z: number): boolean {
    if (!isMinePointWalkable(x, z, this.blastedMask)) return false;
    // Nobody walks into the ore; whoever is in there gets out
    for (const p of this.passages) {
      if ((this.blastedMask & (1 << p.spec.id)) === 0) continue;
      const [fx, , fz] = p.layout.featurePos;
      const d = Math.hypot(x - fx, z - fz);
      if (d < ROCK_RADIUS && d < Math.hypot(this.posX - fx, this.posZ - fz)) return false;
    }
    return true;
  }

  private updateMovement(dt: number): void {
    // Combine keyboard & virtual stick
    const keyFwd = (this.moveKeys.fwd ? 1 : 0) - (this.moveKeys.back ? 1 : 0);
    const keySide = (this.moveKeys.right ? 1 : 0) - (this.moveKeys.left ? 1 : 0);
    let fwd = keyFwd - this.stickY; // stickY negative = push up = forward
    let side = keySide + this.stickX;

    const mag = Math.hypot(fwd, side);
    if (mag > 1) {
      fwd /= mag;
      side /= mag;
    }

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    // Forward direction at yaw=0 is (0, -1)
    this._fwd.set(-sinY, 0, -cosY);
    this._right.set(cosY, 0, -sinY);

    const targetVx = (this._fwd.x * fwd + this._right.x * side) * WALK_SPEED;
    const targetVz = (this._fwd.z * fwd + this._right.z * side) * WALK_SPEED;
    const accel = 1 - Math.exp(-14 * dt);
    this.velX += (targetVx - this.velX) * accel;
    this.velZ += (targetVz - this.velZ) * accel;

    const nx = this.posX + this.velX * dt;
    const nz = this.posZ + this.velZ * dt;

    if (this.isWalkable(nx, nz)) {
      this.posX = nx;
      this.posZ = nz;
    } else if (this.isWalkable(nx, this.posZ)) {
      this.posX = nx;
      this.velZ = 0;
    } else if (this.isWalkable(this.posX, nz)) {
      this.posZ = nz;
      this.velX = 0;
    } else {
      this.velX = 0;
      this.velZ = 0;
    }

    const speed = Math.hypot(this.velX, this.velZ);
    if (speed > 0.35) {
      this.walkBobPhase += dt * (4.6 + speed * 1.15);
      this.stepTimer -= dt * (speed / WALK_SPEED);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.44;
        playSfx("mineStep");
      }
    } else {
      this.stepTimer = Math.min(this.stepTimer, 0.12);
    }
  }

  private applyCameraPose(): void {
    if (!this.camera) return;
    const speedRatio = Math.min(1, Math.hypot(this.velX, this.velZ) / WALK_SPEED);
    const bobY = Math.sin(this.walkBobPhase * 2) * 0.048 * speedRatio;
    const bobX = Math.cos(this.walkBobPhase) * 0.025 * speedRatio;

    const sx = this.shakeAmt > 0.001 ? (Math.random() - 0.5) * this.shakeAmt : 0;
    const sy = this.shakeAmt > 0.001 ? (Math.random() - 0.5) * this.shakeAmt : 0;

    this.camera.position.set(this.posX + bobX + sx, EYE_Y + bobY + sy, this.posZ);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private currentLocationLabel(): string {
    if (insideBoxRaw(HUB_BOX, this.posX, this.posZ)) return "Hauptkammer";
    for (const p of this.passages) {
      if ((this.blastedMask & (1 << p.spec.id)) === 0) continue;
      if (insideBoxRaw(p.layout.corridor, this.posX, this.posZ) || insideBoxRaw(p.layout.chamber, this.posX, this.posZ)) {
        return p.spec.label;
      }
    }
    return "Stollen";
  }

  // ------------------------------------------------------------------ Dynamite & Discovery

  private updateDynamite(dt: number): void {
    if (this.blastFlashLife > 0) {
      this.blastFlashLife = Math.max(0, this.blastFlashLife - dt);
      if (this.blastFlash) {
        this.blastFlash.intensity = this.blastFlashLife > 0 ? (this.blastFlashLife / 0.35) * 18 : 0;
      }
    }

    if (this.blastingPassage < 0) return;
    this.blastRemaining -= dt;
    this.fuseSparkAcc += dt;

    if (this.dynamiteGroup && this.fuseSparkAcc >= 0.045) {
      this.fuseSparkAcc = 0;
      const p = this.dynamiteGroup.position;
      this.emitSparks(p.x, p.y + 0.24, p.z, "coal", 2);
      if (this.dynamiteSparkLight) {
        this.dynamiteSparkLight.intensity = 1.6 + Math.random() * 2.2;
      }
    }

    if (this.blastRemaining <= 0) {
      const pid = this.blastingPassage;
      this.blastingPassage = -1;
      this.blastRemaining = 0;
      if (this.dynamiteGroup) this.dynamiteGroup.visible = false;

      this.blow(pid);
      // Open at once for everybody; the room confirms it
      this.blastedMask |= 1 << pid;
      this.syncPassageVisibility();
      if (!this.blastRemote) this.hooks?.onBlastComplete(pid);
    }
  }

  /** Flash, flying rocks and thunder where the wall was. */
  private blow(pid: number): void {
      const p = this.passages[pid];
      if (p) {
        const [wx, , wz] = p.layout.wallPos;
        if (this.blastFlash) {
          this.blastFlash.position.set(wx - p.layout.dx * 0.6, 1.5, wz - p.layout.dz * 0.6);
          this.blastFlash.intensity = 18;
          this.blastFlashLife = 0.35;
        }
        this.emitBlastDebris(wx, 1.35, wz, -p.layout.dx, -p.layout.dz);
        this.emitSparks(wx, 1.3, wz, "gold", 16);
      }

      this.shakeAmt = 0.32;
      playSfx("mineBlast");
  }

  private checkDiscovery(): void {
    for (const p of this.passages) {
      const bit = 1 << p.spec.id;
      if ((this.blastedMask & bit) === 0) continue;
      if ((this.discoveredMask & bit) !== 0) continue;

      const [fx, , fz] = p.layout.featurePos;
      const inChamber = insideBoxRaw(p.layout.chamber, this.posX, this.posZ);
      const dist = Math.hypot(this.posX - fx, this.posZ - fz);
      if (inChamber || dist < 3) {
        this.discoveredMask |= bit;
        p.pulse = 1.25;
        p.discoveredVisual = true;
        playSfx("mineDiscover");
        this.emitSparks(fx, 1.5, fz, p.spec.material ?? "gold", 22);
        this.hooks?.onDiscover(p.spec.id);
      }
    }
  }

  private findNearbyWall(): MineNearbyWall | null {
    if (this.blastingPassage >= 0) return null;
    this._camDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    let best: MineNearbyWall | null = null;
    let bestScore = Infinity;

    for (const p of this.passages) {
      const bit = 1 << p.spec.id;
      if ((this.blastedMask & bit) !== 0) continue;
      if (p.layout.parent >= 0 && (this.blastedMask & (1 << p.layout.parent)) === 0) continue;

      const [wx, , wz] = p.layout.wallPos;
      const dx = wx - this.posX;
      const dz = wz - this.posZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 6.2) continue;

      const dot = dist > 0.01 ? (dx * this._camDir.x + dz * this._camDir.z) / dist : 1;
      if (dist > 4.4 && dot < 0.55) continue;

      const score = dist - dot * 1.4;
      if (score < bestScore) {
        bestScore = score;
        best = { id: p.spec.id, label: p.spec.label, deep: p.spec.deep, dist };
      }
    }
    return best;
  }

  private findNearbyVein(): { material: MineMaterial; passageId: number; dist: number } | null {
    let best: { material: MineMaterial; passageId: number; dist: number } | null = null;
    for (const p of this.passages) {
      if (p.spec.kind !== "vein" || !p.spec.material) continue;
      if ((this.discoveredMask & (1 << p.spec.id)) === 0) continue;
      const [fx, , fz] = p.layout.featurePos;
      const dist = Math.hypot(this.posX - fx, this.posZ - fz);
      if (dist <= REACH && (!best || dist < best.dist)) {
        best = { material: p.spec.material, passageId: p.spec.id, dist };
      }
    }
    return best;
  }

  private findBestVeinInstance(mat: MineMaterial): PassageRuntime | null {
    let best: PassageRuntime | null = null;
    let bestDist = Infinity;
    for (const p of this.passages) {
      if (p.spec.kind !== "vein" || p.spec.material !== mat) continue;
      if ((this.discoveredMask & (1 << p.spec.id)) === 0) continue;
      const [fx, , fz] = p.layout.featurePos;
      const d = Math.hypot(this.posX - fx, this.posZ - fz);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  private discoveredVeinCount(mat: MineMaterial): number {
    let count = 0;
    for (const p of this.passages) {
      if (p.spec.kind === "vein" && p.spec.material === mat && (this.discoveredMask & (1 << p.spec.id)) !== 0) {
        count += 1;
      }
    }
    return count;
  }

  private pickTargetMaterial(): MineMaterial | null {
    if (this.activeMats.length === 0) return null;
    let best: MineMaterial = this.activeMats[0];
    let bestDist = Infinity;
    for (const mat of this.activeMats) {
      const inst = this.findBestVeinInstance(mat);
      if (!inst) continue;
      const [fx, , fz] = inst.layout.featurePos;
      const d = Math.hypot(this.posX - fx, this.posZ - fz);
      if (d < bestDist) {
        bestDist = d;
        best = mat;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ Scene Building

  private buildLighting(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const hemi = new THREE.HemisphereLight(0xffe6c4, 0x6b4c5c, 1.5);
    scene.add(hemi);

    const hubWarm = new THREE.PointLight(0xffe0b4, 24, 24, 1.6);
    hubWarm.position.set(0, 3.8, 0.2);
    scene.add(hubWarm);

    // Player's personal headlamp attached to camera
    const headlamp = new THREE.PointLight(0xfff0d2, 14, 22, 1.5);
    headlamp.position.set(0, 0.14, -0.2);
    camera.add(headlamp);
    this.headlamp = headlamp;

    // Brief explosion flash light
    const blastFlash = new THREE.PointLight(0xff9a38, 0, 22, 1.2);
    scene.add(blastFlash);
    this.blastFlash = blastFlash;
  }

  private buildHub(scene: THREE.Scene): void {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x94808a, roughness: 0.94, metalness: 0, flatShading: true });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xb08a62, roughness: 0.96, metalness: 0 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x9c6238, roughness: 0.88 });

    // Hub floor & ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 10.6), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 10.6), rockMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 4.6;
    scene.add(ceiling);

    // Solid rock corner pillars & wall segments between the 5 hub passage openings
    const pillarGeo = new THREE.BoxGeometry(1, 4.7, 1);
    const addWallSeg = (x: number, z: number, sx: number, sz: number) => {
      const m = new THREE.Mesh(pillarGeo, rockMat);
      m.position.set(x, 2.35, z);
      m.scale.set(sx, 1, sz);
      scene.add(m);
    };

    // North wall (opening at x ∈ [-1.75, 1.75])
    addWallSeg(-3.7, -5.1, 3.9, 0.8);
    addWallSeg(3.7, -5.1, 3.9, 0.8);
    // West wall (opening at z ∈ [-2.9, 0.5])
    addWallSeg(-5.5, -4.1, 0.8, 2.4);
    addWallSeg(-5.5, 2.85, 0.8, 4.7);
    // East wall (opening at z ∈ [-2.9, 0.5])
    addWallSeg(5.5, -4.1, 0.8, 2.4);
    addWallSeg(5.5, 2.85, 0.8, 4.7);
    // South wall (openings at SW x ∈ [-4.8, -2.0] and SE x ∈ [2.0, 4.8]; center solid behind hoist)
    addWallSeg(0, 5.1, 4.0, 0.8);
    addWallSeg(-5.25, 5.1, 0.9, 0.8);
    addWallSeg(5.25, 5.1, 0.9, 0.8);

    // Timber support arches in hub
    this.addTimberArch(scene, 0, -4.4, 0, 3.6, 3.8, timberMat);
    this.addTimberArch(scene, -4.8, -1.2, Math.PI / 2, 3.5, 3.8, timberMat);
    this.addTimberArch(scene, 4.8, -1.2, Math.PI / 2, 3.5, 3.8, timberMat);
    this.addTimberArch(scene, -3.4, 4.4, 0, 2.9, 3.6, timberMat);
    this.addTimberArch(scene, 3.4, 4.4, 0, 2.9, 3.6, timberMat);

    // Decorative lanterns in hub
    this.addLantern(scene, -2.4, 3.25, -4.1, !this.lowGfx);
    this.addLantern(scene, 2.4, 3.25, -4.1, !this.lowGfx);
    this.addLantern(scene, -4.4, 3.1, 1.4, false);
    this.addLantern(scene, 4.4, 3.1, 1.4, false);

    // A few ambient rock outcrops in corners
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    const corners: [number, number, number][] = [
      [-4.6, 0.35, -4.2], [4.6, 0.32, -4.2], [-4.6, 0.36, 3.9], [4.6, 0.34, 3.9],
    ];
    for (const [cx, cy, cz] of corners) {
      const r = new THREE.Mesh(rockGeo, rockMat);
      r.position.set(cx, cy, cz);
      r.scale.set(1.2, 0.75, 1.1);
      scene.add(r);
    }
  }

  private addTimberArch(
    scene: THREE.Object3D,
    x: number,
    z: number,
    rotY: number,
    width: number,
    height: number,
    mat: THREE.Material,
  ): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const postGeo = new THREE.BoxGeometry(0.24, height, 0.24);
    const left = new THREE.Mesh(postGeo, mat);
    left.position.set(-width / 2, height / 2, 0);
    const right = new THREE.Mesh(postGeo, mat);
    right.position.set(width / 2, height / 2, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.45, 0.26, 0.28), mat);
    beam.position.set(0, height - 0.12, 0);
    g.add(left, right, beam);
    scene.add(g);
  }

  private addLantern(parent: THREE.Object3D, x: number, y: number, z: number, withLight: boolean): void {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);

    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6),
      new THREE.MeshStandardMaterial({ color: 0x2a2724, metalness: 0.7, roughness: 0.4 }),
    );
    chain.position.y = -0.21;
    pivot.add(chain);

    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 0.24, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffd27a,
        emissive: 0xff9830,
        emissiveIntensity: 1.8,
        roughness: 0.25,
      }),
    );
    glass.position.y = -0.5;
    pivot.add(glass);

    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b3530, metalness: 0.6, roughness: 0.5 }),
    );
    cap.position.y = -0.35;
    pivot.add(cap);

    let light: THREE.PointLight | null = null;
    if (withLight) {
      light = new THREE.PointLight(0xffb85e, 12, 15, 1.7);
      light.position.y = -0.52;
      pivot.add(light);
    }

    parent.add(pivot);
    this.lanterns.push({
      pivot,
      light,
      phase: Math.random() * Math.PI * 2,
      baseIntensity: light ? 1.45 : 0,
    });
  }

  private buildRailsAndCart(scene: THREE.Scene): void {
    const railMat = new THREE.MeshStandardMaterial({ color: 0x7d8790, metalness: 0.3, roughness: 0.35 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.9 });

    const railGeo = new THREE.BoxGeometry(8.2, 0.05, 0.07);
    for (const rz of [-0.36, 0.36]) {
      const r = new THREE.Mesh(railGeo, railMat);
      r.position.set(0, 0.05, -0.8 + rz);
      scene.add(r);
    }
    const tieGeo = new THREE.BoxGeometry(0.14, 0.04, 1.02);
    for (let x = -3.8; x <= 3.8; x += 0.65) {
      const t = new THREE.Mesh(tieGeo, tieMat);
      t.position.set(x, 0.02, -0.8);
      scene.add(t);
    }

    const cart = new THREE.Group();
    cart.position.set(-1.6, 0.06, -0.8);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.56, 0.76),
      new THREE.MeshStandardMaterial({ color: 0x4b535c, metalness: 0.55, roughness: 0.5 }),
    );
    body.position.y = 0.44;
    cart.add(body);

    const oreHeap = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({ color: 0x8d9eb0, roughness: 0.65, metalness: 0.35 }),
    );
    oreHeap.position.set(0, 0.74, 0);
    oreHeap.scale.set(1.25, 0.55, 0.85);
    cart.add(oreHeap);

    const wheelGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x262a2e, metalness: 0.7, roughness: 0.4 });
    this.cartWheels = [];
    for (const wx of [-0.36, 0.36]) {
      for (const wz of [-0.36, 0.36]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.15, wz);
        cart.add(w);
        this.cartWheels.push(w);
      }
    }
    scene.add(cart);
    this.cartGroup = cart;
  }

  private buildHoistCage(scene: THREE.Scene): void {
    const cage = new THREE.Group();
    cage.position.set(0, 0, 4.05);
    const metal = new THREE.MeshStandardMaterial({ color: 0x4d545c, metalness: 0.65, roughness: 0.42 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.3), metal);
    floor.position.y = 0.08;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.3), metal);
    roof.position.y = 2.45;
    cage.add(floor, roof);

    const barGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.38, 6);
    for (const bx of [-0.78, 0.78]) {
      for (const bz of [-0.58, 0.58]) {
        const b = new THREE.Mesh(barGeo, metal);
        b.position.set(bx, 1.26, bz);
        cage.add(b);
      }
    }
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6), metal);
    cable.position.y = 3.65;
    cage.add(cable);

    scene.add(cage);
    this.hoistCage = cage;
  }

  private buildPassages(scene: THREE.Scene, specs: readonly MinePassageSpec[]): void {
    const rockWallMat = new THREE.MeshStandardMaterial({ color: 0x8d7a86, roughness: 0.94, metalness: 0, flatShading: true });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xa8845e, roughness: 0.96, metalness: 0 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x9c6238, roughness: 0.88 });
    const warnWoodMat = new THREE.MeshStandardMaterial({ color: 0xc98a2c, roughness: 0.7 });
    const warnRedMat = new THREE.MeshStandardMaterial({ color: 0xb83528, roughness: 0.65 });

    for (let i = 0; i < PASSAGE_LAYOUTS.length; i += 1) {
      const layout = PASSAGE_LAYOUTS[i];
      const spec = specs[i];

      // 1) Blastable rock wall blocking the passage entrance
      const wallGroup = new THREE.Group();
      wallGroup.position.set(layout.wallPos[0], 0, layout.wallPos[2]);
      wallGroup.rotation.y = layout.wallRotY;

      const boulderGeo = new THREE.DodecahedronGeometry(0.88, 0);
      const boulderOffsets: [number, number, number, number][] = [
        [-0.85, 0.72, 0.06, 1.05],
        [0.05, 0.85, -0.05, 1.15],
        [0.88, 0.72, 0.08, 1.02],
        [-0.68, 1.95, -0.04, 1.08],
        [0.32, 2.05, 0.06, 1.12],
        [0.95, 1.88, -0.02, 0.92],
        [-0.1, 2.95, 0.02, 1.0],
      ];
      for (const [bx, by, bz, bs] of boulderOffsets) {
        const b = new THREE.Mesh(boulderGeo, rockWallMat);
        b.position.set(bx, by, bz);
        b.scale.set(bs, bs * 0.88, 0.72);
        b.rotation.set(bx * 0.8, by * 0.5, bz);
        wallGroup.add(b);
      }

      // Glowing amber-orange fracture cracks so the player spots blastable walls right away
      const crackMat = new THREE.MeshStandardMaterial({
        color: 0xffa840,
        emissive: 0xe66818,
        emissiveIntensity: 0.95,
        roughness: 0.4,
      });
      const crack1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.65, 0.08), crackMat);
      crack1.position.set(-0.22, 1.35, 0.46);
      crack1.rotation.z = 0.24;
      const crack2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.25, 0.08), crackMat);
      crack2.position.set(0.35, 1.55, 0.46);
      crack2.rotation.z = -0.32;
      wallGroup.add(crack1, crack2);

      // Crossed warning planks in front of the cracked rock wall
      const plank1 = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.18, 0.07), warnWoodMat);
      plank1.position.set(0, 1.25, 0.55);
      plank1.rotation.z = 0.18;
      const plank2 = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.18, 0.07), warnWoodMat);
      plank2.position.set(0, 1.25, 0.59);
      plank2.rotation.z = -0.18;
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.08), warnRedMat);
      badge.position.set(0, 1.25, 0.63);
      wallGroup.add(plank1, plank2, badge);

      // Invisible tap/click hit box for the wall
      const wallHit = new THREE.Mesh(
        new THREE.BoxGeometry(3.1, 3.3, 1.2),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      wallHit.position.set(0, 1.65, 0.2);
      wallHit.userData.blastPassage = spec.id;
      wallGroup.add(wallHit);
      this.wallHitMeshes.push(wallHit);
      scene.add(wallGroup);

      // 2) Tunnel & Chamber behind the rock wall (hidden until blasted)
      const tunnelGroup = new THREE.Group();
      this.buildTunnelShell(tunnelGroup, layout, rockWallMat, floorMat, timberMat);

      // Lanterns inside tunnel & chamber
      this.addLantern(tunnelGroup, layout.lanternPos[0], layout.lanternPos[1], layout.lanternPos[2], false);
      this.addLantern(tunnelGroup, layout.chamberLanternPos[0], layout.chamberLanternPos[1], layout.chamberLanternPos[2], !this.lowGfx);

      // 3) Chamber Feature: Ore Vein OR Crystal/Treasure Cache
      const featureGroup = new THREE.Group();
      featureGroup.position.set(layout.featurePos[0], 0, layout.featurePos[2]);
      // Front of the vein is +z
      featureGroup.rotation.y = Math.atan2(layout.face[0], layout.face[1]);
      const crystals: THREE.Mesh[] = [];
      const glowMats: THREE.MeshStandardMaterial[] = [];
      let featureHit: THREE.Mesh | null = null;
      let featureLight: THREE.PointLight | null = null;

      if (spec.kind === "vein" && spec.material) {
        const mSpec = mineMaterialSpec(spec.material);
        const baseCol = new THREE.Color(mSpec.color);
        const accCol = new THREE.Color(mSpec.accent);

        const rockBack = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color(0xc9b0a4).lerp(baseCol, 0.18), roughness: 0.92, flatShading: true }));
        rockBack.position.set(0, 1.25, 0);
        rockBack.scale.set(1.14, 1.12, 0.8);
        featureGroup.add(rockBack);

        const crystalGeo = new THREE.OctahedronGeometry(0.3, 0);
        for (let k = 0; k < 12; k += 1) {
          const mat = new THREE.MeshStandardMaterial({
            color: k % 2 === 0 ? accCol : baseCol,
            emissive: accCol,
            emissiveIntensity: 0.42,
            roughness: 0.28,
            metalness: spec.material === "gold" || spec.material === "copper" ? 0.72 : 0.42,
          });
          glowMats.push(mat);
          const c = new THREE.Mesh(crystalGeo, mat);
          // Set into the front of the rock, all of it in sight and in reach
          const side = ((k * 5) % 12) / 11 * 2 - 1;
          const up = 0.72 + (k % 4) * 0.38 + ((k * 7) % 3) * 0.07;
          const deep = 0.98 - Math.abs(side) * 0.42 - Math.abs(up - 1.3) * 0.2;
          c.position.set(side * 0.98, up, deep);
          c.scale.set(0.72 + (k % 3) * 0.2, 1 + (k % 2) * 0.4, 0.72);
          c.rotation.set(0.9 + (k % 3) * 0.22, side * 0.5, k * 0.9);
          c.userData.size = c.scale.clone();
          crystals.push(c);
          featureGroup.add(c);
        }

        featureLight = new THREE.PointLight(accCol.getHex(), 1.35, 9.5, 1.6);
        featureLight.position.set(0, 1.75, 1.7);
        featureGroup.add(featureLight);

        featureHit = new THREE.Mesh(
          new THREE.SphereGeometry(1.55, 8, 6),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        featureHit.position.set(0, 1.3, 0);
        featureHit.userData.mineVein = spec.material;
        featureHit.userData.veinPassage = spec.id;
        featureGroup.add(featureHit);
        this.veinHitMeshes.push(featureHit);
      } else {
        // Crystal Grotto / Treasure Cache
        const crystalCol = spec.deep ? 0x6ce8ff : 0xc07cff;
        const chestMat = new THREE.MeshStandardMaterial({ color: 0x7c4e24, roughness: 0.78 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0xe6b83c, metalness: 0.75, roughness: 0.3 });

        const chest = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.62), chestMat);
        chest.position.set(0, 0.28, 0);
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 0.66), trimMat);
        band.position.set(0, 0.42, 0);
        featureGroup.add(chest, band);

        const shardGeo = new THREE.ConeGeometry(0.18, 0.95, 5);
        for (let k = 0; k < 6; k += 1) {
          const mat = new THREE.MeshStandardMaterial({
            color: crystalCol,
            emissive: crystalCol,
            emissiveIntensity: 0.65,
            roughness: 0.2,
            metalness: 0.35,
          });
          glowMats.push(mat);
          const s = new THREE.Mesh(shardGeo, mat);
          const ang = (k / 6) * Math.PI * 2;
          s.position.set(Math.cos(ang) * 0.85, 0.45 + (k % 2) * 0.2, Math.sin(ang) * 0.85);
          s.rotation.set((k % 2 ? 0.2 : -0.2), ang, 0.18);
          featureGroup.add(s);
        }

        featureLight = new THREE.PointLight(crystalCol, 1.4, 9.5, 1.6);
        featureLight.position.set(0, 1.35, 0);
        featureGroup.add(featureLight);
      }

      tunnelGroup.add(featureGroup);
      scene.add(tunnelGroup);

      this.passages.push({
        spec,
        layout,
        wallGroup,
        wallHit,
        crackMat,
        tunnelGroup,
        featureGroup,
        featureHit,
        featureLight,
        glowMats,
        pulse: 0,
        crystals,
        load: MINE_LOAD,
        regrow: 0,
        baseScale: 1,
        discoveredVisual: (this.discoveredMask & (1 << spec.id)) !== 0,
      });
    }
  }

  private buildTunnelShell(
    parent: THREE.Group,
    layout: PassageLayout,
    rockMat: THREE.Material,
    floorMat: THREE.Material,
    timberMat: THREE.Material,
  ): void {
    const addBoxRoom = (b: Box2D, height: number, openNorth: boolean, openSouth: boolean, openWest: boolean, openEast: boolean) => {
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;

      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, d + 0.4), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, 0.004, cz);
      parent.add(floor);

      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, d + 0.4), rockMat);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(cx, height, cz);
      parent.add(ceil);

      const wallThick = 0.55;
      if (!openNorth) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w + wallThick, height + 0.2, wallThick), rockMat);
        m.position.set(cx, height / 2, b.minZ - wallThick / 2);
        parent.add(m);
      }
      if (!openSouth) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w + wallThick, height + 0.2, wallThick), rockMat);
        m.position.set(cx, height / 2, b.maxZ + wallThick / 2);
        parent.add(m);
      }
      if (!openWest) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(wallThick, height + 0.2, d + wallThick), rockMat);
        m.position.set(b.minX - wallThick / 2, height / 2, cz);
        parent.add(m);
      }
      if (!openEast) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(wallThick, height + 0.2, d + wallThick), rockMat);
        m.position.set(b.maxX + wallThick / 2, height / 2, cz);
        parent.add(m);
      }
    };

    const isZ = layout.dz !== 0;
    const hasChild = layout.id === 0 || layout.id === 1 || layout.id === 2;

    // Corridor: open on its two ends along movement axis
    addBoxRoom(layout.corridor, 3.35, isZ, isZ, !isZ, !isZ);

    // Chamber: open toward corridor, and if it has a deep child passage, open on the far wall (blocked by child's blastable rock wall until blasted)
    const openN = (layout.dz === 1) || (hasChild && layout.dz === -1);
    const openS = (layout.dz === -1) || (hasChild && layout.dz === 1);
    const openW = (layout.dx === 1) || (hasChild && layout.dx === -1);
    const openE = (layout.dx === -1) || (hasChild && layout.dx === 1);
    addBoxRoom(layout.chamber, 4.1, openN, openS, openW, openE);

    // Timber arch inside the corridor
    const ccx = (layout.corridor.minX + layout.corridor.maxX) / 2;
    const ccz = (layout.corridor.minZ + layout.corridor.maxZ) / 2;
    this.addTimberArch(parent, ccx, ccz, isZ ? 0 : Math.PI / 2, 3.1, 3.25, timberMat);
  }

  private buildDynamiteProp(scene: THREE.Scene): void {
    const g = new THREE.Group();
    g.visible = false;
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd42c24, roughness: 0.55 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x22201e, roughness: 0.8 });
    const stickGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.46, 8);
    for (const [sx, sz] of [[-0.06, 0], [0.06, 0], [0, 0.07]]) {
      const s = new THREE.Mesh(stickGeo, redMat);
      s.position.set(sx, 0, sz);
      g.add(s);
    }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.08, 10), bandMat);
    g.add(band);

    const sparkLight = new THREE.PointLight(0xffaa33, 2.2, 6.5, 1.5);
    sparkLight.position.set(0, 0.28, 0.06);
    g.add(sparkLight);
    this.dynamiteSparkLight = sparkLight;

    scene.add(g);
    this.dynamiteGroup = g;
  }

  private buildMiners(scene: THREE.Scene, count: number): void {
    const boots = ["miner-anna", "miner-emil", "miner-ida", "miner-karl", "miner-lena", "miner-max", "miner-rosa", "miner-theo"];
    for (let i = 0; i < count; i += 1) {
      const figure = new MineFigure({ ...defaultAvatarForSeed(boots[i % boots.length]!), shirtStyle: "jacket", bottomStyle: "jeans", shoeStyle: "boots" }, this.lowGfx ? 0.3 : 0.45);
      const g = figure.root;

      // Idle standby position in hub until veins are discovered
      const standbyX = -2.2 + (i % 3) * 2.1;
      const standbyZ = 2.6 - Math.floor(i / 3) * 1.4;
      g.position.set(standbyX, 0, standbyZ);
      scene.add(g);

      this.miners.push({
        group: g,
        figure,
        assignedPassage: -1,
        homePos: new THREE.Vector3(standbyX, 0, standbyZ),
        targetPos: new THREE.Vector3(standbyX, 0, standbyZ),
        phase: i * 1.35,
        swingSpeed: 2.9 + (i % 3) * 0.35,
        lastHitCycle: 0,
      });
    }
  }

  private buildFirstPersonPickaxe(camera: THREE.PerspectiveCamera): void {
    const pivot = new THREE.Group();
    pivot.position.set(0.46, -0.36, -0.58);
    pivot.rotation.set(-0.22, -0.35, 0.12);

    const pick = buildPickaxe();
    pick.scale.setScalar(0.86);
    pivot.add(pick);
    camera.add(pivot);
    this.pickPivot = pivot;
  }

  private buildParticlePools(scene: THREE.Scene): void {
    this.sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    this.sparkMats = MINE_MATERIALS.map((m) => new THREE.MeshBasicMaterial({ color: m.accent }));
    this.sparks = [];
    for (let i = 0; i < 48; i += 1) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMats[i % this.sparkMats.length]);
      mesh.visible = false;
      scene.add(mesh);
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5, spin: 0 });
    }

    this.rockDebrisGeo = new THREE.DodecahedronGeometry(0.18, 0);
    this.rockDebrisMat = new THREE.MeshStandardMaterial({ color: 0x857280, roughness: 0.92 });
    this.debris = [];
    for (let i = 0; i < 36; i += 1) {
      const mesh = new THREE.Mesh(this.rockDebrisGeo, this.rockDebrisMat);
      mesh.visible = false;
      scene.add(mesh);
      this.debris.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1.1, spin: 0 });
    }
  }

  private syncPassageVisibility(): void {
    for (const p of this.passages) {
      const bit = 1 << p.spec.id;
      const blasted = (this.blastedMask & bit) !== 0;
      const parentOpen = p.layout.parent < 0 || (this.blastedMask & (1 << p.layout.parent)) !== 0;
      p.wallGroup.visible = !blasted && parentOpen;
      p.tunnelGroup.visible = blasted;
    }
  }

  private assignMinersToActiveVeins(snap: boolean): void {
    // Collect all discovered vein passages whose material is currently active
    const activePassages: PassageRuntime[] = [];
    for (const p of this.passages) {
      if (p.spec.kind !== "vein" || !p.spec.material) continue;
      if ((this.discoveredMask & (1 << p.spec.id)) === 0) continue;
      if (!this.activeMats.includes(p.spec.material)) continue;
      activePassages.push(p);
    }

    for (let i = 0; i < this.miners.length; i += 1) {
      const m = this.miners[i];
      // Two to a vein, the others wait in the hall instead of standing in the way
      if (i >= activePassages.length * 2) {
        m.assignedPassage = -1;
        m.targetPos.copy(m.homePos);
        if (snap) m.group.position.copy(m.homePos);
        continue;
      }
      const p = activePassages[i % activePassages.length];
      m.assignedPassage = p.spec.id;
      const [fx, , fz] = p.layout.featurePos;
      const sideSlot = Math.floor(i / activePassages.length) - 0.5;
      // Left and right of the vein: the middle stays free for the players
      const [dirX, dirZ] = p.layout.face;
      const across = sideSlot < 0 ? -1.5 : 1.5;
      const back = 0.75;
      const tx = fx + dirX * back + dirZ * across;
      const tz = fz + dirZ * back - dirX * across;
      m.targetPos.set(tx, 0, tz);
      if (snap) m.group.position.set(tx, 0, tz);
    }
  }

  // ------------------------------------------------------------------ Frame Updates

  private updateAmbientAnimation(dt: number): void {
    if (this.headlamp) {
      this.headlamp.intensity = 2.55 + Math.sin(this.time * 7.3) * 0.1 + Math.sin(this.time * 17.1) * 0.05;
    }

    for (const l of this.lanterns) {
      l.pivot.rotation.z = Math.sin(this.time * 1.65 + l.phase) * 0.055;
      if (l.light) {
        l.light.intensity = l.baseIntensity * (0.93 + Math.sin(this.time * 6.4 + l.phase) * 0.07);
      }
    }

    if (this.cartGroup) {
      const prevX = this.cartGroup.position.x;
      const nextX = Math.sin(this.time * 0.36) * 2.5;
      this.cartGroup.position.x = nextX;
      const delta = (nextX - prevX) / 0.15;
      for (const w of this.cartWheels) w.rotation.z -= delta;
    }

    if (this.hoistCage) {
      this.hoistCage.position.y = Math.sin(this.time * 0.7) * 0.06;
    }

    // Pulse cracks on unblasted walls & glow on discovered veins
    for (const p of this.passages) {
      if (p.wallGroup.visible) {
        p.crackMat.emissiveIntensity = 0.75 + Math.sin(this.time * 3.2 + p.spec.id) * 0.35;
      }
      if (p.pulse > 0) p.pulse = Math.max(0, p.pulse - dt * 2.8);
      if (p.tunnelGroup.visible) {
        const discovered = (this.discoveredMask & (1 << p.spec.id)) !== 0;
        const active = p.spec.kind === "vein" && p.spec.material ? this.activeMats.includes(p.spec.material) : false;
        const glow = (discovered ? (active ? 0.65 : 0.32) : 0.48) + p.pulse * 0.9 + Math.sin(this.time * 2.8 + p.spec.id) * 0.08;
        for (const gm of p.glowMats) gm.emissiveIntensity = glow;
        if (p.featureLight) p.featureLight.intensity = (active ? 1.65 : 1.05) + p.pulse * 1.4;
      }
    }

    if (this.shakeAmt > 0) this.shakeAmt = Math.max(0, this.shakeAmt - dt * 0.95);
  }

  private updateAutoMining(dt: number): void {
    if (this.activeMats.length === 0) return;
    const share = 1 / Math.pow(this.activeMats.length, 0.72);
    const shaftMult = this.deepShaft ? 1.25 : 1;
    const workerFactor = Math.max(0.7, this.workerCount * 0.55);

    for (const mat of this.activeMats) {
      const veins = this.discoveredVeinCount(mat);
      if (veins <= 0) continue;
      const spec = mineMaterialSpec(mat);
      const veinSpeed = 1 + (veins - 1) * 0.35;
      const rate = (workerFactor * share * shaftMult * veinSpeed) / spec.cycleSec;
      const next = (this.matProgress.get(mat) ?? 0) + rate * dt;
      if (next >= 1) {
        this.matProgress.set(mat, next - 1);
        if (this.autoLead) this.hooks?.onHarvest(mat, false, false);
      } else {
        this.matProgress.set(mat, next);
      }
    }
  }

  private updateMiners(dt: number): void {
    for (const m of this.miners) {
      const dx = m.targetPos.x - m.group.position.x;
      const dz = m.targetPos.z - m.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.14) {
        const step = Math.min(dist, 2.8 * dt);
        m.group.position.x += (dx / dist) * step;
        m.group.position.z += (dz / dist) * step;
        m.group.rotation.y = Math.atan2(dx, dz);
        m.figure.update(dt, 2.8, 0, false);
      } else if (m.assignedPassage >= 0) {
        const p = this.passages[m.assignedPassage];
        if (p) {
          const [fx, , fz] = p.layout.featurePos;
          m.group.rotation.y = Math.atan2(fx - m.group.position.x, fz - m.group.position.z);
        }
        const cycle = this.time * m.swingSpeed + m.phase;
        m.figure.update(dt, 0, 0.5 + Math.sin(cycle) * 0.5, true);

        const hitIdx = Math.floor((cycle + Math.PI * 0.5) / (Math.PI * 2));
        if (hitIdx !== m.lastHitCycle && p?.spec.material) {
          m.lastHitCycle = hitIdx;
          const [fx, , fz] = p.layout.featurePos;
          this.emitSparks((fx + m.group.position.x) / 2, 1.15, (fz + m.group.position.z) / 2, p.spec.material, 2);
        }
      } else m.figure.update(dt, 0, 0, false);
    }
  }

  private updatePickaxe(dt: number): void {
    if (!this.pickPivot) return;
    if (this.pickSwing > 0) {
      this.pickSwing = Math.max(0, this.pickSwing - dt * 3.8);
      const s = Math.sin(this.pickSwing * Math.PI);
      this.pickPivot.rotation.set(-0.22 - s * 1.15 * this.pickSwingPower, -0.35 + s * 0.28, 0.12 + s * 0.18);
      this.pickPivot.position.set(0.46 - s * 0.14, -0.36 - s * 0.06, -0.58 - s * 0.14);
    } else {
      const idle = Math.sin(this.time * 2.2) * 0.015;
      this.pickPivot.rotation.set(-0.22 + idle, -0.35, 0.12);
      this.pickPivot.position.set(0.46, -0.36 + idle, -0.58);
    }
  }

  private emitSparks(x: number, y: number, z: number, mat: MineMaterial, count: number): void {
    const matIdx = Math.max(0, MINE_MATERIALS.findIndex((m) => m.id === mat));
    const sparkMat = this.sparkMats[matIdx] ?? this.sparkMats[0];
    if (!sparkMat) return;
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.life > 0) continue;
      s.mesh.material = sparkMat;
      s.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.35, z + (Math.random() - 0.5) * 0.4);
      s.vx = (Math.random() - 0.5) * 4.2;
      s.vy = 1.4 + Math.random() * 2.8;
      s.vz = (Math.random() - 0.5) * 4.2;
      s.maxLife = 0.35 + Math.random() * 0.35;
      s.life = s.maxLife;
      s.spin = (Math.random() - 0.5) * 10;
      s.mesh.visible = true;
      s.mesh.scale.setScalar(1);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private emitBlastDebris(x: number, y: number, z: number, outX: number, outZ: number, count = 99): void {
    let left = count;
    for (const d of this.debris) {
      if (count < 99 && d.life > 0) continue;
      if (left-- <= 0) break;
      d.mesh.position.set(
        x + (Math.random() - 0.5) * 2.2,
        y + (Math.random() - 0.4) * 1.6,
        z + (Math.random() - 0.5) * 2.2,
      );
      d.vx = outX * (3.2 + Math.random() * 5.2) + (Math.random() - 0.5) * 4.4;
      d.vy = 1.8 + Math.random() * 4.2;
      d.vz = outZ * (3.2 + Math.random() * 5.2) + (Math.random() - 0.5) * 4.4;
      d.maxLife = 0.85 + Math.random() * 0.65;
      d.life = d.maxLife;
      d.spin = (Math.random() - 0.5) * 9;
      d.mesh.visible = true;
      d.mesh.scale.setScalar(0.65 + Math.random() * 0.9);
    }
  }

  private updateParticles(dt: number): void {
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.vy -= 9.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.05, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(Math.max(0.15, s.life / s.maxLife));
    }
    for (const d of this.debris) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 11.5 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y = Math.max(0.12, d.mesh.position.y + d.vy * dt);
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.spin * dt;
      d.mesh.rotation.y += d.spin * 0.7 * dt;
      const t = Math.min(1, d.life / 0.25);
      d.mesh.scale.setScalar(Math.max(0.05, t));
    }
  }
}
