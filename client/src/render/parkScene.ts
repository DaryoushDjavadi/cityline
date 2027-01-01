/**
 * Tierpark level renderer: its own Three.js scene with a 40×40 tile park (2 world units per tile).
 * Paths, curbs, every object kind, border hedges, outside trees, grass tufts and visitors are
 * instanced (one draw call per kind); habitats are dressed by a HabitatDressing (merged decor,
 * ground atlas, grass, water, furniture) and animals and jeeps come from a ZooLayer. The habitat
 * build mode (grid, furniture preview, removal marker), animal selection and care reactions
 * (hearts, stars) live here too – there is no separate interior scene anymore.
 */
import { seasonCaps } from "./seasonLook.ts";
import { finishInstances, uploadUsed } from "./instanceUpload.ts";
import { personPoseKey as personKey } from "./personKey.ts";
import * as THREE from "three";
import { RideFeel } from "./rideFeel.ts";
import {
  HABITAT_TILES,
  ITEM_GRID,
  PARK_SIZE,
  TOSS_SEC,
  PARK_TILE,
  PARK_TILES,
  ParkCrowd,
  TILE,
  occupancy,
  parkIndex,
  parkXY,
  pickParkRay,
  boardTile,
  isBroken,
  parkRides,
  ENTRY_DEFAULT,
  parkReport,
  walkable,
  autoRot,
  objectRot,
  rotYaw,
  type ParkState,
  type CrowdEvent,
  type ItemKind,
  type ParkObject,
  type Walker,
  type ZooState,
  type Climate,
  isTraining,
} from "../../../shared/src/index.ts";
import { goldenAmount, nightAmount, sunElevation, skyGradient } from "./look.ts";
import { ZooLayer, type Reaction, type ZooSite } from "./zooLayer.ts";
import { buildWildFlowerGeometry, buildPersonModels } from "./models.ts";
import { HabitatDressing, SPOT_SIZE, itemScale, spotFromOffset, spotOffset } from "./habitatDressing.ts";
import { NatureLod } from "./natureLod.ts";
import { UMBRELLA_COLORS, handUmbrellaGeometry, photoCameraGeometry } from "./pedLife.ts";
import { StyleFx } from "./styleFx.ts";
import { boothGeometry, borderGeometry, noticeBoardGeometry, outerTreeGeometry, parkBushGeometry, parkFountainGeometry, parkLanternGeometry, parkObjectGeometry, planterGeometry, rideSignPostGeometry } from "./parkModels.ts";
import { rng, setWindTime, swayMaterial, tuftGeometry } from "./zooDecor.ts";
import { CoasterLayer, type RideSound } from "./coasterLayer.ts";
import { ParkNightLights, type ParkLightLayout } from "./parkNightLights.ts";
import { glowCompile } from "./nightGlow.ts";
import { orbitSens, panSens, viewClimate, zoomSens } from "../game/devPrefs.ts";
import { FlatLayer } from "./flatLayer.ts";
import { PitbikeTrackLayer } from "./pitbikeTrackLayer.ts";
import { StaffLayer } from "./staffLayer.ts";
import { ParkBrawlLayer, type ParkBrawlInfo } from "./parkBrawlLayer.ts";
import { ParkBrawlFightRenderer } from "./parkBrawlFight.ts";
import type { BrawlMatchState, BrawlSide } from "../../../shared/src/brawl.ts";
import { RideCareLayer } from "./rideCareLayer.ts";
import {
  externalPeopleAnimated,
  externalPeopleReady,
  externalPersonGeometry,
  externalPersonPoseKeys,
  personFrameKey,
  personIdleKey,
  walkCycleDistance,
  loadExternalModels,
  PERSON_VARIANT_COUNT,
} from "./externalModels.ts";
import { faceted } from "./figureShapes.ts";
import { civilianVariantFor } from "./characterModels.ts";

export const PARK_HALF = (PARK_SIZE * PARK_TILE) / 2;
const GLYPH: Record<Reaction, { text: string; color: string }> = {
  pet: { text: "♥", color: "#ff5f8f" },
  play: { text: "★", color: "#ffd04a" },
  feed: { text: "♥", color: "#ff9a3c" },
  vet: { text: "✚", color: "#5fd08a" },
};

function glyphTexture(kind: Reaction): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 128);
  const accent = GLYPH[kind].color;
  // Unified Parkschild mini-plaque
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#16261f";
  ctx.beginPath();
  ctx.arc(64, 64, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f4e8cf";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(64, 64, 41, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = accent;
  if (kind === "pet" || kind === "feed") {
    // Crisp vector heart
    ctx.beginPath();
    ctx.moveTo(64, 88);
    ctx.bezierCurveTo(36, 70, 34, 44, 50, 40);
    ctx.bezierCurveTo(58, 38, 63, 45, 64, 50);
    ctx.bezierCurveTo(65, 45, 70, 38, 78, 40);
    ctx.bezierCurveTo(94, 44, 92, 70, 64, 88);
    ctx.fill();
  } else if (kind === "play") {
    // Crisp 5-point vector star
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 28 : 12;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = 64 + Math.cos(a) * r;
      const py = 66 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    // Crisp vector medical cross
    ctx.beginPath();
    ctx.roundRect(55, 38, 18, 52, 5);
    ctx.roundRect(38, 55, 52, 18, 5);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
const OBJECT_KINDS: Exclude<ParkObject, "path">[] = ["food", "drink", "souvenir", "bench", "bin", "toilet", "tree", "flowers", "entrance"];
const CLOTHES = [0x3d88c8, 0xe24a32, 0xf0b43c, 0x3d8a4a, 0xa85a8a, 0xf2efe8, 0x2a3e5c, 0xe98a5a];
const VISITOR_CAP = 160;
/** 0.159: Parkschild balloon palette (signal red, marquee gold, turquoise, park green, warm cream). */
const BALLOON_COLORS = [0xe03b2d, 0xf5b93d, 0x2ab0a8, 0x2e9458, 0xfaf0d7] as const;
const BALLOON_UP = new THREE.Vector3(0, 1, 0);
/** 0.194: snack colours (fries gold, waffle) and drink colours (turquoise, signal red). */
const SNACK_COLORS = [0xf2b632, 0xd99e4c] as const;
const DRINK_COLORS = [0x2ab0a8, 0xc9382d] as const;

/** Plump glossy RCT3-style balloon with tied knot at y = 0 (classic ~38 cm fairground helium proportion). */
function balloonGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.19, 14, 12);
  geo.scale(1.0, 1.18, 1.0);
  geo.translate(0, 0.23, 0);
  return geo;
}
/** Length of the clapping clip (Quaternius Clapping, 1.67 s). */
const CHEER_SECONDS = 1.67;
const NEIGHBOURS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
/** 0.138: sideways seat offset on a bench by group slot (0 = alone in the middle). */
const SEAT_SIDE = [0, -0.4, 0.4, 0];

/** World centre of a tile. */
const tileAtWorld = (x: number, z: number): number => parkIndex(Math.floor((x + PARK_HALF) / PARK_TILE), Math.floor((z + PARK_HALF) / PARK_TILE));
export function tileWorld(tile: number): { x: number; z: number } {
  const { x, y } = parkXY(tile);
  return { x: (x + 0.5) * PARK_TILE - PARK_HALF, z: (y + 0.5) * PARK_TILE - PARK_HALF };
}

/** World centre of a habitat (anchor = top-left tile). */
export function habitatWorld(anchor: number): { x: number; z: number } {
  const { x, y } = parkXY(anchor);
  return { x: (x + HABITAT_TILES / 2) * PARK_TILE - PARK_HALF, z: (y + HABITAT_TILES / 2) * PARK_TILE - PARK_HALF };
}

/** Seamless meadow: soft blotches drawn with wrap-around, tiny flowers. */
function meadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const random = rng(4711);
  ctx.fillStyle = "#a2c26c";
  ctx.fillRect(0, 0, size, size);
  const blob = (color: string, count: number, rMin: number, rMax: number, alpha: number) => {
    const hex = parseInt(color.slice(1), 16);
    const clear = `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},0)`;
    for (let i = 0; i < count; i += 1) {
      const x0 = random() * size;
      const y0 = random() * size;
      const r = rMin + random() * (rMax - rMin);
      const a = alpha * (0.6 + random() * 0.4);
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const x = x0 + ox;
          const y = y0 + oy;
          if (x + r < 0 || y + r < 0 || x - r > size || y - r > size) continue;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, color);
          g.addColorStop(1, clear);
          ctx.globalAlpha = a;
          ctx.fillStyle = g;
          ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
      }
    }
    ctx.globalAlpha = 1;
  };
  blob("#8db65a", 30, 32, 94, 0.58);
  blob("#b6d07e", 26, 26, 74, 0.52);
  blob("#c9cf86", 14, 20, 54, 0.34);
  blob("#86ab56", 12, 18, 46, 0.32);
  for (let i = 0; i < 700; i += 1) {
    ctx.fillStyle = ["#84a852", "#bcd488", "#7a9e4c"][i % 3];
    ctx.globalAlpha = 0.5;
    ctx.fillRect(random() * size, random() * size, 1.6, 1.6);
  }
  for (let i = 0; i < 160; i += 1) {
    ctx.fillStyle = ["#ffffff", "#ffe066", "#f4a6c8", "#b8a0f0"][i % 4];
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(random() * size, random() * size, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  return texture;
}

/** 0.166: Warm European park sandstone-paver & fine gravel blend (256px, seamless, mipmapped). */
function gravelTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const random = rng(99);
  ctx.fillStyle = "#e4d0a6";
  ctx.fillRect(0, 0, size, size);
  // Subtle warm stone paver grid with organic color variation
  const cols = 4;
  const rows = 4;
  const pw = size / cols;
  const ph = size / rows;
  const tones = ["#e7d4ac", "#dec99d", "#ead9b4", "#d8c295", "#e2cea4"];
  for (let r = 0; r < rows; r += 1) {
    const offset = (r % 2) * (pw * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const px = c * pw + offset;
      const py = r * ph;
      ctx.fillStyle = tones[(r * 7 + (c + 2) * 3) % tones.length]!;
      ctx.globalAlpha = 0.62;
      ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
      ctx.strokeStyle = "#c3ae83";
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.34;
      ctx.strokeRect(px + 1.5, py + 1.5, pw - 3, ph - 3);
    }
  }
  // Fine decorative gravel pebbles over the sandstone pavers
  for (let i = 0; i < 650; i += 1) {
    ctx.fillStyle = ["#cbb487", "#f0e0ba", "#bfa477", "#d8c196", "#b69a6e"][i % 5]!;
    ctx.globalAlpha = 0.42 + random() * 0.36;
    const x = random() * size;
    const y = random() * size;
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + random() * 1.9, 0.8 + random() * 1.3, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  return texture;
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, cap: number, shadows: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, cap);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  return mesh;
}

/** `gaze.id` für einen Gruß an den Spieler (Prügeleien zählen ab 1). */
const GREETING = -1;

export class ParkScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.5, 600);
  readonly crowd = new ParkCrowd(7);
  readonly target = new THREE.Vector3(0, 0, 14);
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly rain: THREE.LineSegments;
  private readonly rainPositions: Float32Array;
  private readonly bgColor = new THREE.Color();
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();
  private tick = 0;
  private lookKey = "";
  /** Graphics style (Standard / Pixel-Art / Comic). */
  private fx!: StyleFx;
  azimuth = 0;
  distance = 74;
  /** When set (screenshot / e2e), replaces the usual distance-based polar angle. */
  polarOverride: number | null = null;
  /** Extra pitch from two-finger vertical drag, on top of the distance-based polar. */
  polarTilt = 0;
  private readonly low: boolean;
  /** Everybody made of flat faces (docs/STYLE.md §5). */
  private readonly people = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86 });
  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  private readonly paths: THREE.InstancedMesh;
  private readonly curbs: THREE.InstancedMesh;
  private readonly planters: THREE.InstancedMesh;
  private readonly parkBushes: THREE.InstancedMesh;
  private readonly parkLanterns: THREE.InstancedMesh;
  private readonly rideSigns: THREE.InstancedMesh;
  /** 0.181: decorative plaza fountain on a grass tile beside a path junction (+ animated spray). */
  private fountain: THREE.Mesh | null = null;
  private fountainSpray: THREE.Points | null = null;
  private fountainSprayMat: THREE.ShaderMaterial | null = null;
  private readonly objects = new Map<string, THREE.InstancedMesh>();
  readonly dressing: HabitatDressing;
  /** Build mode: grid over the focused habitat, furniture preview and removal marker. */
  private readonly buildGrid: THREE.LineSegments;
  private readonly itemGhost = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.7, roughness: 0.8, depthWrite: false }));
  private readonly spotMark: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private selected = -1;
  private readonly bursts: { sprite: THREE.Sprite; born: number; vx: number; vz: number }[] = [];
  private readonly glyphs = new Map<Reaction, THREE.CanvasTexture>();
  /** Camera flight (habitat click / track editor): from → to over `duration` seconds. Optional `p` is polar angle. */
  private flight: { t: number; duration: number; from: { x: number; z: number; y: number; d: number; a: number; p: number }; to: { x: number; z: number; y: number; d: number; a: number; p: number }; polar: boolean } | null = null;
  private readonly booth: THREE.Mesh;
  /** The Feedback-Tafel: a wooden notice board beside the gate (clicking it opens the board). */
  private readonly noticeBoard: THREE.Mesh;
  /** Park tile and world position of the board; null when the park has no gate yet. */
  boardAt: { tile: number; x: number; z: number } | null = null;
  /** First-person walk ("Zu Fuß") pose; null = the normal park camera. */
  private walking: { x: number; y: number; z: number; yaw: number; pitch: number; fov?: number; roll?: number } | null = null;
  private readonly grass: THREE.InstancedMesh;
  /** 0.203: Dynamic natural vegetation on unbuilt park grass tiles (auto-cleared on build). */
  private readonly wildTrees: THREE.InstancedMesh[] = [];
  /** Tile → wild tree on it, for rides that must not drive or look through it. */
  private readonly wildSpots = new Map<number, { x: number; z: number; size: number }>();
  private readonly wildBushes: THREE.InstancedMesh;
  private readonly wildFlowers: THREE.InstancedMesh;
  /** Trees, hedges and flowers of the whole park: only what is in view, simpler when far away. */
  private readonly natureLod: NatureLod;
  private readonly visitorMeshes = new Map<string, { body: THREE.InstancedMesh; head: THREE.InstancedMesh }>();
  /** Kenney full-body visitors keyed `${pose}:${variant}` once external packs load. */
  private externalVisitors = false;
  private readonly visitorByKey = new Map<string, THREE.InstancedMesh>();
  /** 0.159: RCT3-style visitor balloons (2 instanced draw calls: glossy body + taut string). */
  private readonly balloons: THREE.InstancedMesh;
  private readonly balloonStrings: THREE.InstancedMesh;
  /** 0.194: snacks in visitors' hands (food cone / drink cup), one instanced draw call. */
  private readonly snacks: THREE.InstancedMesh;
  /** Umbrellas in the rain, cameras at the fences. */
  private readonly umbrellas: THREE.InstancedMesh;
  private readonly cameras: THREE.InstancedMesh;
  private rainy = false;
  private readonly balloonDir = new THREE.Vector3();
  private readonly balloonQuat = new THREE.Quaternion();
  private readonly ghost: THREE.InstancedMesh;
  private readonly ghostBox: THREE.Mesh;
  /** Translucent preview of the stand/decor model under the cursor. */
  private readonly ghostModel = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.62, roughness: 0.8, depthWrite: false }));
  readonly zoo: ZooLayer;
  readonly coasters: CoasterLayer;
  readonly flats: FlatLayer;
  readonly pitbikes: PitbikeTrackLayer;
  /** 0.203: When true, an external vehicle controller (e.g. PitbikeRide) owns this.camera. */
  externalCamera = false;
  getScene(): THREE.Scene { return this.scene; }
  getCamera(): THREE.PerspectiveCamera { return this.camera; }
  /** Litter on the paths, janitors, entertainers (drawn from the sim state). */
  readonly staff: StaffLayer;
  readonly brawls = new ParkBrawlLayer();
  private gawkAt = 0;
  private shadowsAt = -1e9;
  private readonly brawlFight = new ParkBrawlFightRenderer();
  private brawlFightState: { match: BrawlMatchState; localSide: BrawlSide } | null = null;
  /** Fotopunkt cameras, breakdown signs, Schaufütterung signs and working mechanics. */
  readonly care: RideCareLayer;
  /** Gäste anklicken: the chosen walker (crowd id) and its ring. */
  private guest = -1;
  private readonly guestRing: THREE.Mesh;
  /** Shows already announced to the crowd (habitat → start tick). */
  private readonly showSeen = new Map<number, number>();
  /** First-person ride ("Mitfahren"): coaster id + seat, or null for the normal park camera. */
  private riding: { id: number; seat: number; started: number } | null = null;
  private rideKmh = 0;
  /** Seat view without the head movement on top. */
  private readonly rideSeat = new THREE.Quaternion();
  private readonly rideLook = new THREE.Matrix4();
  private readonly rideQuat = new THREE.Quaternion();
  readonly feel = new RideFeel();
  private photo: ((shot: HTMLCanvasElement) => void) | null = null;
  /** Ride camera presets: 0 in the seat, 1 chase, 2 side, 3 helicopter, 4 fixed trackside. */
  private rideCam = 0;
  private rideBlend = 1;
  private readonly rideFrom = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 68 };
  private readonly rideSmooth = new THREE.Vector3();
  private readonly rideAim = new THREE.Vector3();
  private rideAimReady = false;
  private rideFocus = new THREE.Vector3();
  /** 0.138: per-frame scratch (no new Set / Vector3 every frame). */
  private readonly aliveScratch = new Set<number>();
  private readonly walkFocus = new THREE.Vector3();
  private readonly rideUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpCamUp = new THREE.Vector3();
  private readonly tmpProj = new THREE.Vector3();
  private readonly tmpRideWish = new THREE.Vector3();
  private readonly tmpRideAim = new THREE.Vector3();
  private layoutKey = "";
  private grid: Uint8Array = new Uint8Array(PARK_TILES);
  /** 0.138: the park the layout was built from (stored facings of stands and benches). */
  private parkState: ParkState | null = null;
  private time = 0;
  private width = 1;
  private height = 1;
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly inset = { right: 0, bottom: 0, top: 0 };

  constructor(readonly canvas: HTMLCanvasElement, low: boolean) {
    this.low = low;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV; // Reading the logs waits for the graphics driver
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.fx = new StyleFx(this.renderer);
    this.fx.low = low;
    if (!low) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
    }
    // Warm late-morning light like the concept art.
    this.scene.background = new THREE.Color(0xcfe3ea);
    this.scene.fog = new THREE.Fog(0xd8e6e2, 165, 380);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), skyGradient());
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -20;
    this.sky.onBeforeRender = (_renderer, _scene, camera) => {
      this.sky.position.copy(camera.position);
      this.sky.updateMatrixWorld();
    };
    this.scene.add(this.sky);
    const hemi = new THREE.HemisphereLight(0xfff1da, 0x6e6044, 1.45);
    const sun = new THREE.DirectionalLight(0xffe2b4, 2.5);
    this.hemi = hemi;
    this.sun = sun;
    sun.position.set(34, 58, 22);
    if (!low) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      const r = PARK_HALF + 6;
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 210 });
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.04;
      sun.shadow.radius = 3;
    }
    this.scene.add(hemi, sun);
    this.rainPositions = new Float32Array(700 * 6);
    for (let i = 0; i < 700; i += 1) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 28;
      const rz = (Math.random() - 0.5) * 90;
      const len = 1.15 + (i % 4) * 0.22;
      const o = i * 6;
      this.rainPositions[o] = rx;
      this.rainPositions[o + 1] = ry;
      this.rainPositions[o + 2] = rz;
      this.rainPositions[o + 3] = rx + len * 0.22;
      this.rainPositions[o + 4] = ry - len;
      this.rainPositions[o + 5] = rz + len * 0.14;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(this.rainPositions, 3));
    this.rain = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xd6e8f8, transparent: true, opacity: 0.52, depthWrite: false }),
    );
    this.rain.visible = false;
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);

    const meadow = meadowTexture();
    meadow.repeat.set(6, 6);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(PARK_HALF * 2, PARK_HALF * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: meadow, color: 0xffffff, roughness: 1 }));
    ground.receiveShadow = true;
    const outsideTex = meadow.clone();
    outsideTex.repeat.set(14, 14);
    outsideTex.needsUpdate = true;
    // 0.184: Park sits on a sunny coastal island surrounded by open ocean (visible from the air & for plane ditching).
    const outside = new THREE.Mesh(new THREE.CircleGeometry(168, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: outsideTex, color: 0xf2f0dc, roughness: 1 }));
    outside.position.y = -0.04;
    outside.receiveShadow = true;
    const shore = new THREE.Mesh(new THREE.RingGeometry(162, 178, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe6d4a4, roughness: 0.94 }));
    shore.position.y = -0.08;
    const ocean = new THREE.Mesh(new THREE.RingGeometry(172, 580, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f9fb4, roughness: 0.36, metalness: 0.08 }));
    ocean.position.y = -0.26;
    this.scene.add(ocean, shore, outside, ground);

    const gravel = gravelTexture();
    const pathGeo = new THREE.BoxGeometry(PARK_TILE, 0.08, PARK_TILE);
    pathGeo.translate(0, 0.04, 0);
    this.paths = instanced(pathGeo, new THREE.MeshStandardMaterial({ map: gravel, roughness: 0.95 }), PARK_TILES, false);
    const curbGeo = new THREE.BoxGeometry(PARK_TILE + 0.02, 0.14, 0.16);
    curbGeo.translate(0, 0.07, 0);
    this.curbs = instanced(curbGeo, new THREE.MeshStandardMaterial({ color: 0xf0e4cd, roughness: 0.84 }), PARK_TILES * 2, false);
    // 0.171: Small decorative props skip shadow map casting to cut shadow-pass triangles & draw calls.
    this.planters = instanced(planterGeometry(), this.material, 80, false);
    this.parkBushes = instanced(parkBushGeometry(), this.material, 240, false);
    this.parkLanterns = instanced(parkLanternGeometry(), this.material, 72, false);
    this.rideSigns = instanced(rideSignPostGeometry(), this.material, 32, false);
    this.scene.add(this.paths, this.curbs, this.planters, this.parkBushes, this.parkLanterns, this.rideSigns);

    const SHADOW_OBJECTS = new Set<string>(["entrance", "tree", "food", "drink", "toilet", "souvenir"]);
    for (const kind of OBJECT_KINDS) {
      const mesh = instanced(parkObjectGeometry(kind), this.material, kind === "entrance" ? 1 : 400, !low && SHADOW_OBJECTS.has(kind));
      mesh.visible = false;
      this.objects.set(kind, mesh);
      this.scene.add(mesh);
    }
    this.dressing = new HabitatDressing(this.scene, low);
    this.booth = new THREE.Mesh(boothGeometry(), this.material);
    this.booth.castShadow = !low;
    this.scene.add(this.booth);
    this.noticeBoard = new THREE.Mesh(noticeBoardGeometry(), this.material);
    this.noticeBoard.castShadow = !low;
    this.noticeBoard.visible = false;
    this.scene.add(this.noticeBoard);
    const flagGeo = new THREE.BoxGeometry(0.62, 0.3, 0.025);
    flagGeo.translate(0.31, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0.04 });
    this.entranceFlags = new THREE.InstancedMesh(flagGeo, flagMat, 6);
    this.entranceFlags.count = 0;
    this.entranceFlags.frustumCulled = false;
    this.scene.add(this.entranceFlags);
    // 0.143: "Feedback Board" header plaque on top of the board (Parkschild: cream Bungee on dark green, brass rim).
    this.noticeBoard.add(feedbackPlaque());

    // Border hedge + fence and trees outside.
    const border = instanced(borderGeometry(), this.material, PARK_SIZE * 4, false);
    this.scene.add(border);
    this.border = border;
    const random = rng(321);
    const treeSwayMat = swayMaterial(0.055);
    for (const kind of [0, 1, 2]) {
      const trees = instanced(outerTreeGeometry(kind), treeSwayMat, 120, false);
      let n = 0;
      for (let k = 0; k < 105; k += 1) {
        if (Math.floor(random() * 3) !== kind) continue;
        const angle = random() * Math.PI * 2;
        const side = Math.floor(random() * 4);
        const along = (random() * 2 - 1) * (PARK_HALF + 14);
        const out = PARK_HALF + 4 + random() * 22;
        const [x, z] = side === 0 ? [along, -out] : side === 1 ? [out, along] : side === 2 ? [along, out + 8] : [-out, along];
        if (side === 2 && Math.abs(x) < 10) continue;
        this.dummy.position.set(x, 0, z);
        this.dummy.rotation.set(0, angle, 0);
        this.dummy.scale.setScalar(0.9 + random() * 0.7);
        this.dummy.updateMatrix();
        trees.setMatrixAt(n++, this.dummy.matrix);
      }
      trees.count = n;
      uploadUsed(trees.instanceMatrix, trees.count);
      this.scene.add(trees);
    }

    this.grass = instanced(tuftGeometry(6, 5), swayMaterial(0.8), low ? 1400 : 4200, false);
    this.grass.receiveShadow = true;
    this.scene.add(this.grass);
    for (const kind of [0, 1, 2]) {
      const wt = instanced(outerTreeGeometry(kind), treeSwayMat, low ? 80 : 180, false);
      wt.count = 0;
      this.wildTrees.push(wt);
      this.scene.add(wt);
    }
    this.wildBushes = instanced(parkBushGeometry(), this.material, low ? 100 : 240, false);
    this.wildBushes.count = 0;
    this.wildFlowers = instanced(buildWildFlowerGeometry(), this.material, low ? 160 : 420, false);
    this.wildFlowers.count = 0;
    this.scene.add(this.wildBushes, this.wildFlowers);
    this.natureLod = new NatureLod(this.scene);
    for (const mesh of [border, this.parkBushes, this.wildBushes, this.wildFlowers, ...this.wildTrees]) this.natureLod.add(mesh);
    // Stands and furniture lose their burgers and signs when simplified: full model, but only in view
    for (const [kind, mesh] of this.objects) this.natureLod.add(mesh, kind === "tree" ? 1 : kind === "flowers" ? 4 : 0);

    for (const model of buildPersonModels()) {
      if (!["idle", "walkL", "walkR", "sit"].includes(model.key)) continue;
      const body = instanced(model.body, this.material, VISITOR_CAP, !low);
      const head = instanced(model.head, this.material, VISITOR_CAP, false);
      this.visitorMeshes.set(model.key, { body, head });
      this.scene.add(body, head);
    }

    const balloonMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.06 });
    this.balloons = instanced(balloonGeometry(), balloonMat, VISITOR_CAP, false);
    this.balloons.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(VISITOR_CAP * 3), 3);
    this.balloons.visible = false;
    const stringGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 1, 5);
    stringGeo.translate(0, 0.5, 0);
    const stringMat = new THREE.MeshStandardMaterial({ color: 0xe8dec6, roughness: 0.88, metalness: 0 });
    this.balloonStrings = instanced(stringGeo, stringMat, VISITOR_CAP, false);
    this.balloonStrings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(VISITOR_CAP * 3), 3);
    this.balloonStrings.visible = false;
    this.scene.add(this.balloons, this.balloonStrings);
    // 0.194: a small cup with a snack on top; instance colour tints the snack (food warm, drink cool).
    const snackGeo = new THREE.CylinderGeometry(0.075, 0.055, 0.2, 7);
    snackGeo.translate(0, 0.1, 0);
    this.snacks = instanced(snackGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), VISITOR_CAP, false);
    this.snacks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(VISITOR_CAP * 3), 3);
    this.snacks.visible = false;
    this.scene.add(this.snacks);
    const props = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    this.umbrellas = instanced(handUmbrellaGeometry(), props, VISITOR_CAP, false);
    this.umbrellas.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(VISITOR_CAP * 3), 3);
    this.cameras = instanced(photoCameraGeometry(), props, 48, false);
    for (const mesh of [this.umbrellas, this.cameras]) mesh.visible = false;
    this.scene.add(this.umbrellas, this.cameras);

    const ghostGeo = new THREE.BoxGeometry(PARK_TILE * 0.94, 0.12, PARK_TILE * 0.94);
    ghostGeo.translate(0, 0.12, 0);
    this.ghost = new THREE.InstancedMesh(ghostGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }), 420);
    this.ghost.count = 0;
    this.ghost.frustumCulled = false;
    this.ghost.renderOrder = 3;
    this.ghostBox = new THREE.Mesh(new THREE.BoxGeometry(PARK_TILE * HABITAT_TILES, 0.3, PARK_TILE * HABITAT_TILES), new THREE.MeshBasicMaterial({ color: 0x7cd67c, transparent: true, opacity: 0.4, depthWrite: false }));
    this.ghostBox.visible = false;
    this.ghostBox.renderOrder = 3;
    this.ghostModel.visible = false;
    this.ghostModel.renderOrder = 4;
    this.scene.add(this.ghost, this.ghostBox, this.ghostModel);

    this.nightLights = new ParkNightLights(low, PARK_HALF);
    // 0.138.1: meadow, paths, curbs and park objects sample the park light map at night.
    const glowed: [THREE.Material, number, number, string][] = [
      [ground.material as THREE.Material, 0.62, 0.016, "park-ground-glow"],
      [this.paths.material as THREE.Material, 0.85, 0.024, "park-path-glow"],
      [this.curbs.material as THREE.Material, 0.7, 0.016, "park-curb-glow"],
      [this.material, 0.5, 0.012, "park-object-glow"],
    ];
    for (const [mat, gain, air, key] of glowed) {
      mat.onBeforeCompile = (shader) => glowCompile(shader, this.nightLights.glowMap.uniforms, gain, air);
      mat.customProgramCacheKey = () => key;
      if (key === "park-ground-glow" || key === "park-object-glow") seasonCaps(mat, key);
    }
    this.scene.add(this.nightLights.group);
    this.buildFountain();
    this.zoo = new ZooLayer(this.scene);
    this.coasters = new CoasterLayer(this.scene, this.material, low);
    this.flats = new FlatLayer(this.scene, this.material);
    this.pitbikes = new PitbikeTrackLayer(this.scene);
    this.flats.onDock = (id) => this.dockEvents.push(...this.crowd.dock(id).events);
    this.staff = new StaffLayer(this.scene, this.people, low);
    this.care = new RideCareLayer(this.scene, this.people, low);
    this.scene.add(this.brawls.group);
    this.scene.add(this.brawlFight.group);
    // Trains pulling in tell the crowd: riders get off, the next ones in line board.
    this.crowd.external = true;
    this.coasters.onDock = (id) => this.dockEvents.push(...this.crowd.dock(id).events);
    this.coasters.seats = (id) => (this.crowd.hasQueue(id) ? this.crowd.riding(id) : undefined);
    void this.installExternalModels();

    // Build-mode helpers (hidden until a habitat is in build mode).
    const lines: number[] = [];
    const half = (ITEM_GRID * SPOT_SIZE) / 2;
    for (let i = 0; i <= ITEM_GRID; i += 1) {
      const t = -half + i * SPOT_SIZE;
      lines.push(t, 0, -half, t, 0, half, -half, 0, t, half, 0, t);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
    this.buildGrid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.55, depthWrite: false }));
    this.buildGrid.visible = false;
    this.buildGrid.renderOrder = 2;
    this.spotMark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8604c, transparent: true, opacity: 0.45, depthWrite: false }));
    this.spotMark.visible = false;
    this.spotMark.renderOrder = 3;
    this.itemGhost.visible = false;
    this.itemGhost.renderOrder = 4;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.85, depthWrite: false }));
    this.ring.visible = false;
    this.ring.renderOrder = 3;
    this.guestRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7ad0ff, transparent: true, opacity: 0.9, depthWrite: false }));
    this.guestRing.visible = false;
    this.guestRing.renderOrder = 3;
    this.scene.add(this.buildGrid, this.spotMark, this.itemGhost, this.ring, this.guestRing);
  }


  /** 0.181: fountain body + GPU-animated spray (one mesh, one points draw call). */
  private buildFountain(): void {
    this.fountain = new THREE.Mesh(parkFountainGeometry(), this.material);
    this.fountain.castShadow = !this.low;
    this.fountain.visible = false;
    const drops = this.low ? 22 : 48;
    const pos = new Float32Array(drops * 3);
    const phase = new Float32Array(drops);
    const angle = new Float32Array(drops);
    const tier = new Float32Array(drops);
    for (let i = 0; i < drops; i += 1) {
      pos[i * 3 + 1] = 1.5;
      phase[i] = i / drops;
      angle[i] = (i * 2.39996) % (Math.PI * 2);
      // 0 = crisp tall center plume, 1 = wide graceful arcing outer ring
      tier[i] = i % 3 === 0 ? 0 : 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("phase", new THREE.BufferAttribute(phase, 1));
    geo.setAttribute("angle", new THREE.BufferAttribute(angle, 1));
    geo.setAttribute("tier", new THREE.BufferAttribute(tier, 1));
    this.fountainSprayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uScale: { value: 260 }, uNight: { value: 0 } },
      vertexShader: `
        attribute float phase;
        attribute float angle;
        attribute float tier;
        uniform float uTime;
        uniform float uScale;
        varying float vAlpha;
        varying float vTier;
        void main() {
          float speed = mix(0.76, 0.58, tier);
          float t = fract(uTime * speed + phase);
          float r = t * mix(0.24, 0.78, tier);
          float h = mix(1.65, 1.18, tier) * t - mix(1.78, 1.32, tier) * t * t;
          vec3 p = position + vec3(cos(angle) * r, h, sin(angle) * r);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vAlpha = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.8, 1.0, t)) * mix(0.92, 0.82, tier);
          vTier = tier;
          gl_PointSize = mix(0.3, 0.24, tier) * uScale / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uNight;
        varying float vAlpha;
        varying float vTier;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.22, r) * vAlpha;
          if (a < 0.02) discard;
          vec3 dayCol = mix(vec3(0.92, 0.98, 1.0), vec3(0.82, 0.94, 1.0), vTier);
          vec3 nightCol = mix(vec3(0.76, 0.96, 1.0), vec3(1.0, 0.92, 0.72), vTier * 0.45);
          gl_FragColor = vec4(mix(dayCol, nightCol, uNight * 0.85), a);
        }`,
    });
    this.fountainSpray = new THREE.Points(geo, this.fountainSprayMat);
    this.fountainSpray.frustumCulled = false;
    this.fountainSpray.visible = false;
    this.fountainSpray.renderOrder = 3;
    this.scene.add(this.fountain, this.fountainSpray);
  }

  /**
   * 0.181: place the fountain on an empty grass tile diagonally off a path junction, preferring spots
   * a few tiles in from the entrance. Never on walkways; purely visual (no save data).
   */
  private placeFountain(entrance: number): void {
    if (!this.fountain || !this.fountainSpray) return;
    let best: { tile: number; score: number } | null = null;
    const ex = entrance >= 0 ? parkXY(entrance) : { x: PARK_SIZE / 2, y: PARK_SIZE - 1 };
    for (let tile = 0; tile < PARK_TILES; tile += 1) {
      if (this.grid[tile] !== TILE.grass) continue;
      const { x, y } = parkXY(tile);
      if (x < 2 || y < 2 || x >= PARK_SIZE - 2 || y >= PARK_SIZE - 2) continue;
      let junction = false;
      for (const [cx, cy] of [[1, 1], [-1, -1], [-1, 1], [1, -1]] as const) {
        const jx = x + cx;
        const jy = y + cy;
        if (this.grid[parkIndex(jx, jy)] !== TILE.path) continue;
        let walk = 0;
        for (const [dx, dy] of NEIGHBOURS) {
          const nx = jx + dx;
          const ny = jy + dy;
          if (nx >= 0 && ny >= 0 && nx < PARK_SIZE && ny < PARK_SIZE && walkable(this.grid[parkIndex(nx, ny)])) walk += 1;
        }
        if (walk >= 3) junction = true;
      }
      if (!junction) continue;
      // keep clear of neighbouring objects: all 4 orthogonal neighbours should be grass or path
      let clear = true;
      for (const [dx, dy] of NEIGHBOURS) {
        const c = this.grid[parkIndex(x + dx, y + dy)];
        if (c !== TILE.grass && c !== TILE.path) clear = false;
      }
      if (!clear) continue;
      const d = Math.hypot(x - ex.x, y - ex.y);
      const score = Math.abs(d - 6) + ((x * 7 + y * 3) % 5) * 0.1;
      if (!best || score < best.score) best = { tile, score };
    }
    if (!best) {
      this.fountain.visible = false;
      this.fountainSpray.visible = false;
      return;
    }
    const at = tileWorld(best.tile);
    this.fountain.position.set(at.x, 0, at.z);
    this.fountain.scale.setScalar(0.74);
    this.fountain.visible = true;
    this.fountainSpray.position.set(at.x, 0, at.z);
    this.fountainSpray.scale.setScalar(0.74);
    this.fountainSpray.visible = true;
  }

  private readonly border: THREE.InstancedMesh;
  /** 0.137: lanterns, stall glow, ride lights, steam and gate flags. */
  private readonly nightLights: ParkNightLights;
  private lastEntrance = -1;
  /** 0.137 + 0.189: smoothed on-screen pose & post-ride joy window per visitor (zero per-frame allocs). */
  private readonly walkerVis = new Map<number, { x: number; z: number; h: number; turn: number; dist: number; speed: number; joyUntil: number }>();
  private readonly recentRiders = new Set<number>();
  private readonly entranceFlags: THREE.InstancedMesh;
  private readonly tallLanterns: { x: number; z: number }[] = [];
  /** Every lantern that stands there by itself, with the tile it is remembered by. */
  private lampSpots: { x: number; z: number; tile: number }[] = [];
  /** Tiles whose lantern or bush somebody took away. */
  private bare = new Set<number>();
  private entranceFlagAnchors: { x: number; y: number; z: number; phase: number; color: number }[] = [];
  private readonly avoidGrid = new Map<number, number[]>();

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    if (!this.brawlFight.isActive()) {
      this.camera.fov = this.camera.aspect < 0.8 ? 50 : 40;
    }
    this.applyInset();
  }

  /** Keep the view centred in the part of the screen not covered by bars/panels. */
  setInset(right: number, bottom: number, top = 0): void {
    if (Math.abs(right - this.inset.right) < 2 && Math.abs(bottom - this.inset.bottom) < 2 && Math.abs(top - this.inset.top) < 2) return;
    Object.assign(this.inset, { right, bottom, top });
    this.applyInset();
  }

  private applyInset(): void {
    if (this.brawlFight.isActive()) {
      this.camera.clearViewOffset();
      this.camera.updateProjectionMatrix();
      return;
    }
    const { right, bottom, top } = this.inset;
    if (right > 0 || bottom > 0 || top > 0) this.camera.setViewOffset(this.width, this.height, right / 2, (bottom - top) / 2, this.width, this.height);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  private readonly dockEvents: CrowdEvent[] = [];
  /** 0.163: open flat rides (for immediate boarding when the platform is empty). */
  private flatIds: number[] = [];
  private fairKey = "";
  private fairCache = 4;

  /** Gate price and what the park is worth (cached; recomputed when the park changes). */
  private entryInfo(zoo: ZooState, cached = false): { price: number; fair: number } {
    if (!cached) this.fairCache = parkReport(zoo)?.economy.entry.fair ?? this.fairCache;
    return { price: zoo.entry ?? ENTRY_DEFAULT, fair: this.fairCache };
  }

  /** After Kenney packs bake, swap park stands / gate, coaster trains and visitors. */
  private async installExternalModels(): Promise<void> {
    await loadExternalModels();
    if (externalPeopleReady() && !this.externalVisitors) {
      // Every baked clip frame (idle sway, 6 walk frames, sit, clapping) gets one InstancedMesh per look.
      const poses = externalPersonPoseKeys();
      const cap = Math.max(24, Math.ceil(VISITOR_CAP / PERSON_VARIANT_COUNT) + 4);
      for (const pose of poses) {
        for (let variant = 0; variant < PERSON_VARIANT_COUNT; variant += 1) {
          const geo = externalPersonGeometry(pose, variant);
          if (!geo) continue;
          const mesh = instanced(geo, this.people, cap, !this.low);
          mesh.visible = false;
          this.visitorByKey.set(`${pose}:${variant}`, mesh);
          this.scene.add(mesh);
        }
      }
      this.externalVisitors = this.visitorByKey.size > 0;
      // 0.163 / 0.171: riders on flat rides and coasters use the same high-detail seated visitor models.
      if (this.externalVisitors) {
        this.flats.setRiderModel(faceted(externalPersonGeometry("sit", 0)));
        const coasterRiderGeos: THREE.BufferGeometry[] = [];
        for (const v of [0, 4, 8, 12, 16, 20]) {
          const g = externalPersonGeometry("sit", v % PERSON_VARIANT_COUNT);
          if (g) coasterRiderGeos.push(faceted(g));
        }
        this.coasters.setRiderGeometries(coasterRiderGeos);
        for (const meshes of this.visitorMeshes.values()) {
          meshes.body.count = 0;
          meshes.body.visible = false;
          meshes.head.count = 0;
          meshes.head.visible = false;
        }
      }
    }
  }

  /** Rebuild the layout (only when tiles/habitats changed) and the animals. */
  sync(zoo: ZooState, tick: number): void {
    this.tick = tick;
    const climate = viewClimate(this.tick);
    this.applyClimate(climate);
    const park = zoo.park;
    if (!park) return;
    const rides = parkRides(zoo);
    const rideKey = rides.map((r) => `${r.id}:${r.track.map((t) => t.tile).join(".")}:${r.state}:${r.price}:${r.photo ?? 0}:${r.cars ?? 4}:${r.excitement}:${(r.queue ?? []).join(".")}`).join(",");
    this.parkState = park;
    const key = `${park.tiles}|${park.entrance}|${park.rot ? JSON.stringify(park.rot) : ""}|${park.bare?.join(".") ?? ""}|${zoo.habitats.map((h) => `${h.cell}:${h.type}`).join(",")}|${rideKey}`;
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.grid = occupancy(park, zoo.habitats, rides);
      this.buildLayout(zoo);
      this.crowd.setLayout(park, zoo.habitats, rides, zoo.prices, this.entryInfo(zoo));
    }
    // The fair gate price changes with animals, habitats and open rides.
    const fairKey = `${zoo.animals.length}|${rideKey}|${zoo.habitats.length}`;
    if (fairKey !== this.fairKey) {
      this.fairKey = fairKey;
      this.crowd.setPrices(zoo.prices, this.entryInfo(zoo));
    }
    this.crowd.setPrices(zoo.prices, this.entryInfo(zoo, true));
    // A broken coaster stands still (its train waits in the station) until a mechanic has fixed it.
    this.coasters.setCoasters((zoo.coasters ?? []).map((coaster) => (isBroken(coaster) ? { ...coaster, state: "closed" as const } : coaster)), this.grid);
    const prevFlats = this.flats.flatSpots().length;
    this.flats.setFlats(zoo.flats ?? []);
    this.pitbikes.sync(zoo.pitbikes);
    this.flatIds = (zoo.flats ?? []).filter((flat) => !flat.broken && flat.state === "open").map((flat) => flat.id);
    if (this.flats.flatSpots().length !== prevFlats && this.lastEntrance >= 0) {
      this.nightLights.setLayout(this.lightLayout(this.lastEntrance));
      this.placeRideSigns();
    }
    this.staff.setState(zoo, this.grid, tick);
    this.crowd.setActs((zoo.acts ?? []).filter((act) => !isTraining(act.trainUntil, tick)));
    this.care.setState(zoo, this.grid, tick);
    this.announceShows(zoo, tick);
    const placed = zoo.habitats.map((habitat) => ({ habitat, ...habitatWorld(habitat.cell) }));
    this.dressing.setHabitats(placed.map(({ habitat, x, z }) => ({ cell: habitat.cell, type: habitat.type, x, z })));
    this.dressing.setItems(placed);
    // Animals stand on the painted ground (ZooLayer adds its city plinth height of 0.25).
    const sites: ZooSite[] = placed.map(({ habitat, x, z }) => ({ cell: habitat.cell, type: habitat.type, x, y: -0.21, z, animals: zoo.animals.filter((animal) => animal.cell === habitat.cell), roads: [], keeper: habitat.keeper }));
    this.zoo.setSites(sites, tick, zoo.visitors);
  }

  /** A new Schaufütterung: guests on their way drop by, the animals perk up. */
  private announceShows(zoo: ZooState, tick: number): void {
    const live = new Set<number>();
    for (const habitat of zoo.habitats) {
      if (typeof habitat.show !== "number" || habitat.show <= tick) continue;
      live.add(habitat.cell);
      if (this.showSeen.get(habitat.cell) === habitat.showAt) continue;
      this.showSeen.set(habitat.cell, habitat.showAt ?? 0);
      this.crowd.attract(habitat.cell, 18);
      for (const animal of zoo.animals) if (animal.cell === habitat.cell) this.react(animal.id, "feed");
    }
    for (const cell of [...this.showSeen.keys()]) if (!live.has(cell)) this.showSeen.delete(cell);
  }

  /** Which way a 1-tile object faces: 0.138 its stored facing, else toward its first neighbouring path. */
  private facing(tile: number): number {
    return rotYaw(this.parkState ? objectRot(this.parkState, this.grid, tile) : autoRot(this.grid, tile));
  }

  private buildLayout(zoo: ZooState): void {
    const park = zoo.park!;
    const random = rng(17);
    let paths = 0;
    let curbs = 0;
    const counts = new Map<string, number>();
    for (let tile = 0; tile < PARK_TILES; tile += 1) {
      const code = this.grid[tile];
      if (code === TILE.grass || code === TILE.habitat || code === TILE.board) continue;
      const at = tileWorld(tile);
      if (walkable(code)) {
        this.dummy.position.set(at.x, 0, at.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.paths.setMatrixAt(paths, this.dummy.matrix);
        this.paths.setColorAt(paths, this.color.setScalar(0.94 + random() * 0.08));
        paths += 1;
        const { x, y } = parkXY(tile);
        for (const [dx, dy] of NEIGHBOURS) {
          const nx = x + dx;
          const ny = y + dy;
          const inside = nx >= 0 && ny >= 0 && nx < PARK_SIZE && ny < PARK_SIZE;
          if (inside && walkable(this.grid[parkIndex(nx, ny)])) continue;
          if (!inside) continue;
          this.dummy.position.set(at.x + dx * (PARK_TILE / 2 - 0.08), 0, at.z + dy * (PARK_TILE / 2 - 0.08));
          this.dummy.rotation.set(0, dx !== 0 ? Math.PI / 2 : 0, 0);
          this.dummy.updateMatrix();
          this.curbs.setMatrixAt(curbs++, this.dummy.matrix);
        }
      }
      const kind = OBJECT_KINDS.find((entry) => (entry === "entrance" ? TILE.entrance : TILE[entry]) === code);
      if (!kind) continue;
      const mesh = this.objects.get(kind)!;
      const n = counts.get(kind) ?? 0;
      if (n >= mesh.instanceMatrix.count) continue;
      let facing = this.facing(tile);
      let scale = 1;
      if (kind === "entrance") {
        // The gate looks outward across the edge.
        const { x, y } = parkXY(tile);
        facing = y === PARK_SIZE - 1 ? 0 : y === 0 ? Math.PI : x === 0 ? -Math.PI / 2 : Math.PI / 2;
        // Ticket booth outside the gate, to its left (outward o, sideways s).
        const ox = Math.sin(facing);
        const oz = Math.cos(facing);
        this.booth.position.set(at.x + ox * 1.6 - Math.cos(facing) * 2.5, 0, at.z + oz * 1.6 + Math.sin(facing) * 2.5);
        this.booth.rotation.set(0, facing, 0);
      } else if (kind === "tree") {
        facing = random() * Math.PI * 2;
        scale = 0.85 + random() * 0.35;
      }
      this.dummy.position.set(at.x, 0, at.z);
      this.dummy.rotation.set(0, facing, 0);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(n, this.dummy.matrix);
      counts.set(kind, n + 1);
    }
    this.paths.count = paths;
    uploadUsed(this.paths.instanceMatrix, this.paths.count);
    if (this.paths.instanceColor) uploadUsed(this.paths.instanceColor, this.paths.count);
    this.lastEntrance = park.entrance;
    this.placePlanters(park.entrance);
    this.placeRideSigns();
    this.placeFountain(park.entrance);
    this.nightLights.setLayout(this.lightLayout(park.entrance));
    this.curbs.count = curbs;
    uploadUsed(this.curbs.instanceMatrix, this.curbs.count);
    for (const [kind, mesh] of this.objects) {
      const c = counts.get(kind) ?? 0;
      mesh.count = c;
      mesh.visible = c > 0;
      if (c > 0) uploadUsed(mesh.instanceMatrix, mesh.count);
    }
    // Border hedge with a gap at the gate.
    let b = 0;
    for (let i = 0; i < PARK_SIZE; i += 1) {
      for (const [x, y, ry] of [[i, 0, 0], [i, PARK_SIZE - 1, Math.PI], [0, i, Math.PI / 2], [PARK_SIZE - 1, i, -Math.PI / 2]] as const) {
        const tile = parkIndex(x, y);
        if (tile === park.entrance) continue;
        const at = tileWorld(tile);
        const out = 1.35;
        const ox = x === 0 && ry === Math.PI / 2 ? -out : x === PARK_SIZE - 1 && ry === -Math.PI / 2 ? out : 0;
        const oz = y === 0 && ry === 0 ? -out : y === PARK_SIZE - 1 && ry === Math.PI ? out : 0;
        this.dummy.position.set(at.x + ox, 0, at.z + oz);
        this.dummy.rotation.set(0, ry, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.border.setMatrixAt(b++, this.dummy.matrix);
      }
    }
    this.border.count = b;
    uploadUsed(this.border.instanceMatrix, this.border.count);
    this.plantGrass();
    this.placeBoard(park);
  }

  /** 0.158: Parkschild flower planters framing the park gate and curated path junctions (never blocking walkways). */
  private placePlanters(entrance: number): void {
    let n = 0;
    const cap = this.planters.instanceMatrix.count;
    const put = (x: number, z: number, ry: number, s = 1) => {
      if (n >= cap) return;
      this.dummy.position.set(x, 0, z);
      this.dummy.rotation.set(0, ry, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.planters.setMatrixAt(n++, this.dummy.matrix);
    };
    if (entrance >= 0) {
      const { x, y } = parkXY(entrance);
      const at = tileWorld(entrance);
      const facing = y === PARK_SIZE - 1 ? 0 : y === 0 ? Math.PI : x === 0 ? -Math.PI / 2 : Math.PI / 2;
      const sx = Math.cos(facing);
      const sz = -Math.sin(facing);
      const ox = Math.sin(facing);
      const oz = Math.cos(facing);
      // Pair of welcoming planters flanking the gate arch just inside the park
      put(at.x - sx * 1.48 - ox * 0.55, at.z - sz * 1.48 - oz * 0.55, facing, 1.05);
      put(at.x + sx * 1.48 - ox * 0.55, at.z + sz * 1.48 - oz * 0.55, facing, 1.05);
    }
    const used = new Set<number>();
    for (let tile = 0; tile < PARK_TILES && n < cap; tile += 1) {
      if (this.grid[tile] !== TILE.path) continue;
      const { x, y } = parkXY(tile);
      let walkCount = 0;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < PARK_SIZE && ny < PARK_SIZE && walkable(this.grid[parkIndex(nx, ny)])) {
          walkCount += 1;
        }
      }
      if (walkCount < 3 || (walkCount === 3 && (x * 5 + y * 11) % 2 !== 0)) continue;
      // Place planters on adjacent empty grass corners so walkways stay 100% unobstructed
      const corners: [number, number][] = [[1, 1], [-1, -1], [-1, 1], [1, -1]];
      let placedHere = 0;
      const maxHere = walkCount >= 4 ? 2 : 1;
      for (const [cx, cy] of corners) {
        if (placedHere >= maxHere) break;
        const gx = x + cx;
        const gy = y + cy;
        if (gx < 1 || gy < 1 || gx >= PARK_SIZE - 1 || gy >= PARK_SIZE - 1) continue;
        const gTile = parkIndex(gx, gy);
        if (this.grid[gTile] !== TILE.grass || used.has(gTile)) continue;
        used.add(gTile);
        const at = tileWorld(gTile);
        put(at.x - cx * 0.36, at.z - cy * 0.36, ((x + y + placedHere) % 4) * (Math.PI / 2), 0.96 + ((x * 3 + y) % 3) * 0.06);
        placedHere += 1;
      }
    }
    this.planters.count = n;
    uploadUsed(this.planters.instanceMatrix, this.planters.count);

    // 0.166: Lush flowering shrub islands & pathside lanterns around entrance, walkways & habitat edges.
    let bushN = 0;
    let lanternN = 0;
    const bushCap = this.parkBushes.instanceMatrix.count;
    const lanternCap = this.parkLanterns.instanceMatrix.count;
    const putBush = (wx: number, wz: number, rot: number, sc: number) => {
      if (bushN >= bushCap) return;
      this.dummy.position.set(wx, 0, wz);
      this.dummy.rotation.set(0, rot, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.parkBushes.setMatrixAt(bushN++, this.dummy.matrix);
    };
    this.tallLanterns.length = 0;
    this.bare = new Set(this.parkState?.bare ?? []);
    const putLantern = (wx: number, wz: number, rot: number) => {
      if (lanternN >= lanternCap || this.bare.has(tileAtWorld(wx, wz))) return;
      this.dummy.position.set(wx, 0, wz);
      this.dummy.rotation.set(0, rot, 0);
      this.dummy.scale.setScalar(0.95);
      this.dummy.updateMatrix();
      this.parkLanterns.setMatrixAt(lanternN++, this.dummy.matrix);
      this.tallLanterns.push({ x: wx, z: wz });
    };

    // Inviting entrance forecourt: flanking lanterns & flowering bush islands
    if (entrance >= 0) {
      const { x, y } = parkXY(entrance);
      const at = tileWorld(entrance);
      const ox = x === 0 ? -1 : x === PARK_SIZE - 1 ? 1 : 0;
      const oz = y === 0 ? -1 : y === PARK_SIZE - 1 ? 1 : 0;
      const sx = -oz;
      const sz = ox;
      const facing = Math.atan2(ox, oz);
      putLantern(at.x - sx * 1.95 - ox * 1.25, at.z - sz * 1.95 - oz * 1.25, facing);
      putLantern(at.x + sx * 1.95 - ox * 1.25, at.z + sz * 1.95 - oz * 1.25, facing);
      putBush(at.x - sx * 2.55 - ox * 0.65, at.z - sz * 2.55 - oz * 0.65, facing, 1.12);
      putBush(at.x + sx * 2.55 - ox * 0.65, at.z + sz * 2.55 - oz * 0.65, facing, 1.12);
    }

    // Pathside lanterns & flowering bushes on adjacent empty grass tiles (never blocking paths!)
    for (let tile = 0; tile < PARK_TILES; tile += 1) {
      if (this.grid[tile] !== TILE.grass || used.has(tile) || this.bare.has(tile)) continue;
      const { x, y } = parkXY(tile);
      if (x < 1 || y < 1 || x >= PARK_SIZE - 1 || y >= PARK_SIZE - 1) continue;
      let pathAdj = 0;
      let pathDx = 0;
      let pathDz = 0;
      for (const [dx, dy] of NEIGHBOURS) {
        if (this.grid[parkIndex(x + dx, y + dy)] === TILE.path) {
          pathAdj += 1;
          pathDx = dx;
          pathDz = dy;
        }
      }
      if (pathAdj === 0) continue;
      const h = (x * 37 + y * 53) & 255;
      const at = tileWorld(tile);
      if (pathAdj >= 2 && h % 5 === 0 && lanternN < lanternCap) {
        used.add(tile);
        putLantern(at.x + pathDx * 0.35, at.z + pathDz * 0.35, Math.atan2(pathDx, pathDz));
      } else if (h % 4 === 0 && bushN < bushCap) {
        used.add(tile);
        putBush(at.x + ((h % 3) - 1) * 0.22, at.z + (((h >> 2) % 3) - 1) * 0.22, (h % 6) * 1.05, 0.85 + (h % 4) * 0.1);
      }
    }
    this.parkBushes.count = bushN;
    uploadUsed(this.parkBushes.instanceMatrix, this.parkBushes.count);
    this.parkLanterns.count = lanternN;
    uploadUsed(this.parkLanterns.instanceMatrix, this.parkLanterns.count);
  }

  /** 0.158: Parkschild attraction entrance sign & velvet-rope bollards at the path edge of flat rides. */
  private placeRideSigns(): void {
    let n = 0;
    const cap = this.rideSigns.instanceMatrix.count;
    for (const flat of this.flats.flatSpots()) {
      if (n >= cap) break;
      // Find nearest walkable path tile around the 2×2 flat ride center
      const baseX = Math.floor((flat.x + PARK_HALF) / PARK_TILE);
      const baseY = Math.floor((flat.z + PARK_HALF) / PARK_TILE);
      let best: { px: number; pz: number; ry: number; d: number } | null = null;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const tx = baseX + dx;
          const ty = baseY + dy;
          if (tx < 0 || ty < 0 || tx >= PARK_SIZE || ty >= PARK_SIZE) continue;
          if (!walkable(this.grid[parkIndex(tx, ty)])) continue;
          const pAt = tileWorld(parkIndex(tx, ty));
          const vx = pAt.x - flat.x;
          const vz = pAt.z - flat.z;
          const d = Math.hypot(vx, vz);
          if (d < 1.8 || d > 3.6) continue;
          if (!best || d < best.d) {
            const ax = Math.abs(vx) >= Math.abs(vz) ? Math.sign(vx) : 0;
            const az = Math.abs(vz) > Math.abs(vx) ? Math.sign(vz) : 0;
            best = {
              px: flat.x + ax * (PARK_TILE - 0.12),
              pz: flat.z + az * (PARK_TILE - 0.12),
              ry: Math.atan2(ax, az),
              d,
            };
          }
        }
      }
      if (!best) continue;
      this.dummy.position.set(best.px, 0, best.pz);
      this.dummy.rotation.set(0, best.ry, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.rideSigns.setMatrixAt(n++, this.dummy.matrix);
    }
    this.rideSigns.count = n;
    uploadUsed(this.rideSigns.instanceMatrix, this.rideSigns.count);
  }

  /** 0.137: where lanterns, stall lights and ride bulbs go (from the occupancy grid). */
  private lightLayout(entrance: number): ParkLightLayout {
    const fountain = this.fountain?.visible ? { x: this.fountain.position.x, z: this.fountain.position.z } : null;
    this.lampSpots = this.tallLanterns.map((spot) => ({ ...spot, tile: tileAtWorld(spot.x, spot.z) }));
    const layout: ParkLightLayout = { lanterns: [], tall: this.tallLanterns, stalls: [], entrance: null, rides: [], flats: this.flats.flatSpots(), stations: this.coasters.stationSpots(), fountain };
    for (let tile = 0; tile < PARK_TILES; tile += 1) {
      const code = this.grid[tile];
      const { x, y } = parkXY(tile);
      const at = tileWorld(tile);
      if (code === TILE.food || code === TILE.drink || code === TILE.souvenir || code === TILE.toilet) {
        layout.stalls.push({ x: at.x, z: at.z, kind: code === TILE.food ? "food" : code === TILE.drink ? "drink" : code === TILE.souvenir ? "souvenir" : "toilet" });
        continue;
      }
      if (code === TILE.coaster) {
        if ((x + y) % 2 === 0) layout.rides.push({ x: at.x, z: at.z });
        continue;
      }
      if (code !== TILE.path || (x * 7 + y * 3) % 4 !== 0 || this.bare.has(tile)) continue;
      // Lantern on the path edge (next to grass or a building), never in the middle of the way.
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE) continue;
        if (walkable(this.grid[parkIndex(nx, ny)])) continue;
        layout.lanterns.push({ x: at.x + dx * (PARK_TILE / 2 - 0.25), z: at.z + dy * (PARK_TILE / 2 - 0.25) });
        this.lampSpots.push({ ...layout.lanterns.at(-1)!, tile });
        break;
      }
    }
    if (entrance >= 0) {
      const { x, y } = parkXY(entrance);
      const at = tileWorld(entrance);
      const facing = y === PARK_SIZE - 1 ? 0 : y === 0 ? Math.PI : x === 0 ? -Math.PI / 2 : Math.PI / 2;
      layout.entrance = { x: at.x, z: at.z, facing };
    }
    return layout;
  }

  /** Grass tufts on free meadow tiles (fewer on the low preset). */
  private plantGrass(): void {
    const random = rng(2024);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const colors = [0x7fa648, 0x8cb250, 0x9abe5c, 0xaaca6c];
    const cap = this.grass.instanceMatrix.count;
    const per = this.low ? 0.7 : 2.1;
    let n = 0;
    for (let tile = 0; tile < PARK_TILES && n < cap; tile += 1) {
      if (this.grid[tile] !== TILE.grass) continue;
      const k = Math.floor(per + random());
      const at = tileWorld(tile);
      for (let j = 0; j < k && n < cap; j += 1) {
        const h = 0.35 + random() * 0.35;
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, random() * Math.PI * 2);
        s.set(h * (0.9 + random() * 0.4), h, h * (0.9 + random() * 0.4));
        p.set(at.x + (random() - 0.5) * PARK_TILE * 0.9, 0, at.z + (random() - 0.5) * PARK_TILE * 0.9);
        this.grass.setMatrixAt(n, m.compose(p, q, s));
        this.grass.setColorAt(n, this.color.setHex(colors[Math.floor(random() * colors.length)]).multiplyScalar(0.9 + random() * 0.2));
        n += 1;
      }
    }
    this.grass.count = n;
    uploadUsed(this.grass.instanceMatrix, this.grass.count);
    if (this.grass.instanceColor) uploadUsed(this.grass.instanceColor, this.grass.count);

    // 0.203: Dynamic natural vegetation (trees, leafy bushes & wildflower clusters) on unbuilt grass tiles.
    // Automatically disappears whenever a path, ride, habitat, coaster or pitbike track is built on the tile.
    const treeCounts = [0, 0, 0];
    this.wildSpots.clear();
    let bushCount = 0;
    let flowerCount = 0;
    const bushCap = this.wildBushes.instanceMatrix.count;
    const flowerCap = this.wildFlowers.instanceMatrix.count;
    const nearBuilt = (tx: number, ty: number): boolean => {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nx = tx + dx;
          const ny = ty + dy;
          if (nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE) continue;
          const code = this.grid[parkIndex(nx, ny)];
          if (code !== TILE.grass) return true;
        }
      }
      return false;
    };
    for (let tile = 0; tile < PARK_TILES; tile += 1) {
      if (this.grid[tile] !== TILE.grass) continue;
      const { x, y } = parkXY(tile);
      if (x < 1 || y < 1 || x >= PARK_SIZE - 1 || y >= PARK_SIZE - 1) continue;
      // Organic grove wave + deterministic per-tile hash
      const grove = Math.sin(x * 0.27 + 0.7) * Math.cos(y * 0.24 - 0.5) + Math.sin((x + y) * 0.16) * 0.45;
      const h = ((Math.imul(x + 17, 73856093) ^ Math.imul(y + 31, 19349663)) >>> 0) % 1000;
      const at = tileWorld(tile);
      const jitterX = (((h % 23) / 22) - 0.5) * 0.7;
      const jitterZ = ((((h >> 4) % 23) / 22) - 0.5) * 0.7;
      const rot = ((h % 360) * Math.PI) / 180;
      // Wild trees in natural groves (kept 1 tile clear of built paths/attractions)
      const treeChance = grove > 0.35 ? 115 : grove > -0.1 ? 42 : 16;
      if (h < treeChance && !nearBuilt(x, y)) {
        const species = h % 3;
        const mesh = this.wildTrees[species];
        if (mesh && treeCounts[species] < mesh.instanceMatrix.count) {
          const sc = 0.62 + ((h % 17) / 16) * 0.42;
          this.dummy.position.set(at.x + jitterX * 0.55, 0, at.z + jitterZ * 0.55);
          this.dummy.rotation.set(0, rot, 0);
          this.dummy.scale.setScalar(sc);
          this.dummy.updateMatrix();
          mesh.setMatrixAt(treeCounts[species]++, this.dummy.matrix);
          this.wildSpots.set(tile, { x: this.dummy.position.x, z: this.dummy.position.z, size: sc });
          continue;
        }
      }
      // Leafy bushes
      if (h >= 200 && h < (grove > 0.2 ? 270 : 238) && bushCount < bushCap && !nearBuilt(x, y)) {
        const sc = 0.72 + ((h % 11) / 10) * 0.45;
        this.dummy.position.set(at.x + jitterX, 0, at.z + jitterZ);
        this.dummy.rotation.set(0, rot, 0);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.wildBushes.setMatrixAt(bushCount++, this.dummy.matrix);
        continue;
      }
      // Wildflower & meadow clusters
      if (h >= 400 && h < 465 && flowerCount < flowerCap) {
        const sc = 0.75 + ((h % 9) / 8) * 0.6;
        this.dummy.position.set(at.x + jitterX * 0.6, 0, at.z + jitterZ * 0.6);
        this.dummy.rotation.set(0, rot, 0);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.wildFlowers.setMatrixAt(flowerCount++, this.dummy.matrix);
      }
    }
    for (let sIdx = 0; sIdx < this.wildTrees.length; sIdx += 1) {
      const wt = this.wildTrees[sIdx]!;
      wt.count = treeCounts[sIdx]!;
      wt.visible = wt.count > 0;
      if (wt.count > 0) uploadUsed(wt.instanceMatrix, wt.count);
    }
    this.wildBushes.count = bushCount;
    this.wildBushes.visible = bushCount > 0;
    if (bushCount > 0) uploadUsed(this.wildBushes.instanceMatrix, this.wildBushes.count);
    this.wildFlowers.count = flowerCount;
    this.wildFlowers.visible = flowerCount > 0;
    if (flowerCount > 0) uploadUsed(this.wildFlowers.instanceMatrix, this.wildFlowers.count);
  }

  /** Ghost preview: tiles (green = ok, red = blocked) or a habitat footprint. */
  setGhost(tiles: { tile: number; ok: boolean }[], habitat: { anchor: number; ok: boolean } | null, model: Exclude<ParkObject, "path"> | null = null, rot?: number): void {
    this.ghostModel.visible = model !== null && tiles.length === 1 && tiles[0].ok;
    if (this.ghostModel.visible && model) {
      this.ghostModel.geometry = parkObjectGeometry(model);
      const at = tileWorld(tiles[0].tile);
      this.ghostModel.position.set(at.x, 0.05, at.z);
      // 0.138: the ghost shows the facing the building will get (front = counter / seat side).
      this.ghostModel.rotation.set(0, rot !== undefined ? rotYaw(rot) : this.facing(tiles[0].tile), 0);
    }
    let n = 0;
    for (const entry of tiles.slice(0, 420)) {
      const at = tileWorld(entry.tile);
      this.dummy.position.set(at.x, 0, at.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.ghost.setMatrixAt(n, this.dummy.matrix);
      this.ghost.setColorAt(n, this.color.setHex(entry.ok ? 0x7cd67c : 0xe8604c));
      n += 1;
    }
    this.ghost.count = n;
    uploadUsed(this.ghost.instanceMatrix, this.ghost.count);
    if (this.ghost.instanceColor) uploadUsed(this.ghost.instanceColor, this.ghost.count);
    this.ghostBox.visible = habitat !== null;
    if (habitat) {
      const at = habitatWorld(habitat.anchor);
      this.ghostBox.position.set(at.x, 0.2, at.z);
      (this.ghostBox.material as THREE.MeshBasicMaterial).color.setHex(habitat.ok ? 0x7cd67c : 0xe8604c);
    }
  }

  // ------------------------------------------------------------ habitat build mode

  /** Show the furniture grid over a habitat (anchor tile), or hide it. */
  setBuildGrid(anchor: number | null, type = "savanne"): void {
    this.buildGrid.visible = anchor !== null;
    // Dark lines on light floors (sand, snow, meadow), light lines on forest and shore.
    const light = type === "wald" || type === "wasser";
    const material = this.buildGrid.material as THREE.LineBasicMaterial;
    material.color.setHex(light ? 0xfff6d8 : 0x4a3418);
    material.opacity = light ? 0.6 : 0.42;
    if (anchor === null) {
      this.itemGhost.visible = false;
      this.spotMark.visible = false;
      return;
    }
    const at = habitatWorld(anchor);
    this.buildGrid.position.set(at.x, 0.06, at.z);
  }

  /** Furniture preview on a spot (tinted green/red), or null. */
  setItemGhost(anchor: number, ghost: { kind: ItemKind; x: number; y: number; size: number; rot: number; ok: boolean } | null): void {
    this.itemGhost.visible = ghost !== null;
    if (!ghost) return;
    const at = habitatWorld(anchor);
    const off = spotOffset(ghost.x, ghost.y, ghost.size);
    this.itemGhost.geometry = this.dressing.itemGeometry(ghost.kind, 100);
    this.itemGhost.position.set(at.x + off.x, 0.04, at.z + off.z);
    this.itemGhost.rotation.set(0, (ghost.rot * Math.PI) / 2, 0);
    this.itemGhost.scale.setScalar(itemScale(ghost.kind));
    const material = this.itemGhost.material as THREE.MeshStandardMaterial;
    material.color.setHex(ghost.ok ? 0xa8ffa0 : 0xff7a6a);
    material.emissive.setHex(ghost.ok ? 0x1a4a1a : 0x5a1410);
  }

  /** Red marker over the spots of the item that would be removed, or null. */
  setSpotMark(anchor: number, spot: { x: number; y: number; size: number; color?: number } | null): void {
    this.spotMark.visible = spot !== null;
    if (!spot) return;
    const at = habitatWorld(anchor);
    const off = spotOffset(spot.x, spot.y, spot.size);
    this.spotMark.position.set(at.x + off.x, 0.07, at.z + off.z);
    this.spotMark.scale.set(SPOT_SIZE * spot.size * 0.96, 1, SPOT_SIZE * spot.size * 0.96);
    (this.spotMark.material as THREE.MeshBasicMaterial).color.setHex(spot.color ?? 0xe8604c);
  }

  /** Grid spot of a habitat under a screen point, or null outside its grid. */
  pickSpot(anchor: number, clientX: number, clientY: number): { x: number; y: number } | null {
    const hit = this.pick(clientX, clientY);
    const at = habitatWorld(anchor);
    return spotFromOffset(hit.x - at.x, hit.z - at.z);
  }

  /** Screen position (canvas px) of a habitat grid spot. */
  spotScreen(anchor: number, x: number, y: number): { x: number; y: number } {
    const at = habitatWorld(anchor);
    const off = spotOffset(x, y);
    const p = this.project(at.x + off.x, 0.05, at.z + off.z);
    return { x: p.x, y: p.y };
  }

  /** The tile of the lantern under a screen point, or −1. `reach` in pixels beside the pole. */
  pickLantern(clientX: number, clientY: number, reach: number): number {
    const rect = this.canvas.getBoundingClientRect();
    const [sx, sy] = [clientX - rect.left, clientY - rect.top];
    let best = -1;
    let bestD = reach;
    for (const spot of this.lampSpots) {
      const foot = this.project(spot.x, 0, spot.z);
      const top = this.project(spot.x, 2.7, spot.z);
      if (foot.behind || top.behind) continue;
      const [lx, ly] = [top.x - foot.x, top.y - foot.y];
      const t = Math.max(0, Math.min(1, ((sx - foot.x) * lx + (sy - foot.y) * ly) / Math.max(1, lx * lx + ly * ly)));
      const d = Math.hypot(sx - foot.x - lx * t, sy - foot.y - ly * t);
      if (d < bestD) [best, bestD] = [spot.tile, d];
    }
    return best;
  }

  /** Of these tiles the meadow ones with a lantern of their own. */
  lanternsOn(tiles: readonly number[]): number[] {
    const own = new Set(this.lampSpots.map((spot) => spot.tile));
    return tiles.filter((tile) => own.has(tile) && this.grid[tile] !== TILE.path);
  }

  /** Nearest animal to a screen point (within ~30 px of its body), or −1. */
  pickAnimal(clientX: number, clientY: number, among?: Set<number>, maxReach = Infinity): number {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    let best = -1;
    let bestD = Infinity;
    for (const [id, pose] of this.zoo.poses) {
      if (among && !among.has(id)) continue;
      const p = this.project(pose.x, pose.y + pose.height * 0.5, pose.z);
      if (p.behind) continue;
      // Allow a bigger radius for big animals seen close up.
      const top = this.project(pose.x, pose.y + pose.height, pose.z);
      const reach = Math.min(maxReach, Math.max(26, Math.abs(top.y - p.y) * 1.6));
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < reach && d < bestD) {
        best = id;
        bestD = d;
      }
    }
    return best;
  }

  /** Screen position (canvas px) of an animal's head, or null. */
  animalScreen(id: number): { x: number; y: number } | null {
    const pose = this.zoo.poses.get(id);
    if (!pose) return null;
    const p = this.project(pose.x, pose.y + pose.height * 0.55, pose.z);
    return p.behind ? null : { x: p.x, y: p.y };
  }

  /** Select an animal (ring under it, it stands still), −1 = none. */
  select(id: number): void {
    this.selected = id;
    this.zoo.hold(id);
    this.ring.visible = false;
  }

  /** Hearts/stars rise from the animal; it hops, spins or squashes. */
  react(id: number, kind: Reaction): void {
    this.zoo.react(id, kind);
    const pose = this.zoo.poses.get(id);
    if (!pose) return;
    let texture = this.glyphs.get(kind);
    if (!texture) {
      texture = glyphTexture(kind);
      this.glyphs.set(kind, texture);
    }
    const size = Math.max(0.45, Math.min(0.9, pose.height * 0.45));
    for (let i = 0; i < 7; i += 1) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
      sprite.position.set(pose.x + (Math.random() - 0.5) * 0.6, pose.y + pose.height + 0.15 + Math.random() * 0.3, pose.z + (Math.random() - 0.5) * 0.6);
      sprite.scale.setScalar(size * (0.8 + Math.random() * 0.45));
      sprite.visible = false;
      sprite.renderOrder = 5;
      this.scene.add(sprite);
      this.bursts.push({ sprite, born: this.time + i * 0.08, vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6 });
    }
  }

  /** Visible care bursts (for tests). */
  balloonStats(): { count: number; visible: boolean; m0: number[] } {
    return {
      count: this.balloons.count,
      visible: this.balloons.visible,
      m0: Array.from(this.balloons.instanceMatrix.array.slice(0, 16)).map((v) => Math.round(v * 100) / 100),
    };
  }

  burstCount(): number {
    return this.bursts.length;
  }

  private updateBursts(dt: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const burst = this.bursts[i];
      const age = this.time - burst.born;
      if (age < 0) continue;
      burst.sprite.visible = true;
      burst.sprite.position.y += dt * 1.2;
      burst.sprite.position.x += burst.vx * dt;
      burst.sprite.position.z += burst.vz * dt;
      (burst.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - age / 1.3);
      if (age > 1.3) {
        this.scene.remove(burst.sprite);
        (burst.sprite.material as THREE.SpriteMaterial).dispose();
        this.bursts.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------ camera

  /** Smooth camera flight to a point (habitat click, track editor). Any manual pan/zoom/rotate stops it. Optional `polar` sets the pitch (smaller = more from above). */
  flyTo(x: number, z: number, distance: number, azimuth = this.azimuth, duration = 0.75, y = 0, polar?: number): void {
    // Shortest way round.
    let a = azimuth;
    while (a - this.azimuth > Math.PI) a -= Math.PI * 2;
    while (a - this.azimuth < -Math.PI) a += Math.PI * 2;
    const d = Math.max(10, Math.min(125, distance));
    const usePolar = polar !== undefined;
    const p = usePolar ? Math.max(0.38, Math.min(1.28, polar)) : this.polar();
    if (
      this.flight
      && Math.hypot(this.flight.to.x - x, this.flight.to.z - z) < 0.05
      && Math.abs((this.flight.to.y ?? 0) - y) < 0.05
      && Math.abs(this.flight.to.d - d) < 0.2
      && Math.abs(this.flight.to.a - a) < 0.05
      && (!usePolar || Math.abs(this.flight.to.p - p) < 0.04)
    ) return;
    if (
      !this.flight
      && Math.hypot(this.target.x - x, this.target.z - z) < 0.08
      && Math.abs(this.target.y - y) < 0.08
      && Math.abs(this.distance - d) < 0.25
      && Math.abs(this.azimuth - a) < 0.08
      && (!usePolar || Math.abs(this.polar() - p) < 0.04)
    ) {
      if (usePolar) this.bakePolar(p, d);
      return;
    }
    this.flight = {
      t: 0,
      duration,
      polar: usePolar,
      from: { x: this.target.x, z: this.target.z, y: this.target.y, d: this.distance, a: this.azimuth, p: this.polar() },
      to: { x, z, y, d, a, p },
    };
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  private fly(dt: number): void {
    const flight = this.flight;
    if (!flight) return;
    flight.t = Math.min(flight.duration, flight.t + dt);
    const k = flight.t / flight.duration;
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    this.target.x = flight.from.x + (flight.to.x - flight.from.x) * e;
    this.target.y = flight.from.y + (flight.to.y - flight.from.y) * e;
    this.target.z = flight.from.z + (flight.to.z - flight.from.z) * e;
    this.distance = flight.from.d + (flight.to.d - flight.from.d) * e;
    this.azimuth = flight.from.a + (flight.to.a - flight.from.a) * e;
    if (flight.polar) {
      const p = flight.from.p + (flight.to.p - flight.from.p) * e;
      this.bakePolar(p, this.distance);
    }
    if (k >= 1) this.flight = null;
  }

  /** Store a polar angle as tilt so the usual distance formula keeps it after the flight. */
  private bakePolar(polar: number, distance: number): void {
    const t = Math.min(1, Math.max(0, (distance - 18) / 90));
    this.polarTilt = Math.max(-0.7, Math.min(0.7, polar - (0.98 - t * 0.3)));
  }

  private polar(): number {
    if (this.polarOverride != null) return this.polarOverride;
    // Close up the view flattens a little (like the city camera).
    const t = Math.min(1, Math.max(0, (this.distance - 18) / 90));
    return Math.max(0.38, Math.min(1.28, 0.98 - t * 0.3 + this.polarTilt));
  }

  /** Test hook: current polar angle (smaller = more from above). */
  get polarAngle(): number {
    return this.polar();
  }

  /** World-space camera up, from the quaternion (the ride camera rolls with the track and does not write camera.up). */
  cameraUp(): { x: number; y: number; z: number } {
    const u = this.tmpCamUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    return { x: u.x, y: u.y, z: u.z };
  }

  private placeCamera(): void {
    const polar = this.polar();
    const d = this.distance;
    const rawY = this.target.y + Math.cos(polar) * d;
    const minY = 2.2;
    const diff = rawY - minY;
    const camY = diff > 4.2 ? rawY : minY + 0.5 * (diff + Math.sqrt(diff * diff + 1.96));
    this.camera.position.set(
      this.target.x + Math.sin(this.azimuth) * Math.sin(polar) * d,
      camY,
      this.target.z + Math.cos(this.azimuth) * Math.sin(polar) * d,
    );
    this.camera.lookAt(this.target);
  }

  /** Drag in screen pixels moves the park under the finger. */
  pan(dx: number, dy: number): void {
    this.flight = null;
    const k = ((this.distance * 1.15) / Math.max(320, this.height)) * panSens();
    const cos = Math.cos(this.azimuth);
    const sin = Math.sin(this.azimuth);
    this.target.x += (-dx * cos - dy * sin) * k;
    this.target.z += (dx * sin - dy * cos) * k;
    this.clampTarget();
  }

  rotate(delta: number): void {
    this.flight = null;
    this.azimuth += delta * orbitSens();
  }

  /** Two-finger vertical drag: pitch, clamped like the city orbit (0.38–1.28). */
  tilt(delta: number): void {
    this.flight = null;
    this.polarTilt = Math.max(-0.7, Math.min(0.7, this.polarTilt + delta));
  }

  /** Same as the city camera: yaw + pitch around the focus (right-drag / Orbit mode). */
  orbit(dAzimuth: number, dPolar: number): void {
    this.flight = null;
    // 0.137: calmer default orbit + Dev-Menü slider.
    const k = orbitSens();
    this.azimuth += dAzimuth * k;
    this.polarTilt = Math.max(-0.7, Math.min(0.7, this.polarTilt + dPolar * k));
  }

  zoom(factor: number): void {
    this.flight = null;
    this.distance = Math.max(10, Math.min(125, this.distance * Math.pow(factor, zoomSens())));
  }

  /** 0.137 Dev-Menü: camera numbers and a reset to the park overview. */
  devCamera(): string {
    const t = this.target;
    return `x ${t.x.toFixed(1)} · z ${t.z.toFixed(1)} · Abstand ${this.distance.toFixed(0)} · Winkel ${((this.azimuth * 180) / Math.PI).toFixed(0)}° · Neigung ${this.polarTilt.toFixed(2)}`;
  }

  devResetCamera(): void {
    this.flight = null;
    this.target.set(0, 0, 14);
    this.azimuth = 0;
    this.distance = 74;
    this.polarTilt = 0;
  }

  /** 0.137: what the coaster audio should play right now (riding or the loudest train nearby). */
  rideSound(): RideSound | null {
    const listener = this.riding ? this.rideFocus : this.walking ? this.camera.position : this.target;
    return this.coasters.soundSample(listener, this.riding?.id ?? -1, this.walking ? 0 : this.distance);
  }

  lookAt(x: number, z: number, distance?: number): void {
    this.flight = null;
    this.target.set(x, 0, z);
    if (distance !== undefined) this.distance = Math.max(10, Math.min(125, distance));
    this.clampTarget();
  }

  private clampTarget(): void {
    const r = PARK_HALF + 4;
    this.target.x = Math.max(-r, Math.min(r, this.target.x));
    this.target.z = Math.max(-r, Math.min(r, this.target.z));
  }

  /** 0.198: 3D AABB + ground tile under a screen point (client coordinates), or −1. */
  pick(clientX: number, clientY: number, mode: "inspect" | "ground" = "inspect"): { tile: number; x: number; z: number; kind?: "object" | "ground"; t?: number } {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hit = pickParkRay(this.grid, this.ray.ray.origin, this.ray.ray.direction, mode);
    if (!hit) return { tile: -1, x: 0, z: 0 };
    return { tile: hit.tile, x: hit.x, z: hit.z, kind: hit.kind, t: hit.t };
  }

  /** 0.210.1: 3D mesh raycast against pitbike start gates & tracks (catches taps on the tall red arch). */
  pickPitbike(clientX: number, clientY: number): number {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.pitbikes.pickTrack(this.ray);
  }

  /** Nearest visitor to a screen point (client px, within `reach` px of its body), or −1. People riding a train are not on the paths and cannot be picked. */
  pickWalker(clientX: number, clientY: number, reach = 24): number {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    let best = -1;
    let bestD = reach;
    for (const walker of this.crowd.walkers) {
      if (walker.state === "gone" || walker.state === "ride") continue;
      if (walker.inside) continue;
      const at = this.walkerWorld(walker);
      const p = this.project(at.x, 0.95, at.z);
      if (p.behind) continue;
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestD) {
        best = walker.id;
        bestD = d;
      }
    }
    return best;
  }

  /** Mark a visitor (blue ring under it); −1 clears. */
  /** Visitor whose own mesh is hidden while the camera sits in their eyes (-1 = none). */
  private egoGuest = -1;

  setEgoGuest(id: number): void {
    this.egoGuest = id;
    this.flats.hiddenGuest = id;
    this.pitbikes.hiddenGuest = id;
  }

  selectGuest(id: number): void {
    this.guest = id;
    if (id < 0) this.guestRing.visible = false;
  }

  /** The visitor with this crowd id, or undefined once they left. */
  guestById(id: number): Walker | undefined {
    return this.crowd.walkers.find((walker) => walker.id === id && walker.state !== "gone");
  }
  /** 0.167: Trigger a park visitor brawl for testing (spawns 3 visitors if < 2 exist) & fly camera to it. */
  triggerTestBrawl(): ParkBrawlInfo | null {
    const entrance = this.parkState?.entrance ?? -1;
    const info = this.brawls.triggerTestBrawl(this.crowd.walkers, this.grid, entrance, (tile, count) => {
      const tx = (tile % PARK_SIZE) + 0.5;
      const ty = Math.floor(tile / PARK_SIZE) + 0.5;
      const spawned: Walker[] = [];
      let maxId = 1000;
      for (const w of this.crowd.walkers) if (w.id >= maxId) maxId = w.id + 1;
      for (let i = 0; i < count; i += 1) {
        const w: Walker = {
          id: maxId + i,
          x: tx + (i - 1) * 0.15,
          y: ty,
          heading: 0,
          route: [tile],
          leg: 0,
          progress: 0,
          goals: [],
          state: "walk",
          wait: 0,
          faceX: tx,
          faceY: ty,
          looking: -1,
          color: i % 8,
          lane: 0,
          speed: 0.9,
          name: ["Tim", "Lena", "Max", "Sara"][i % 4]!,
          happy: 42,
          hunger: 25,
          thirst: 25,
          energy: 75,
          nausea: 0,
          cash: 35,
          spent: 5,
          photos: 0,
          age: 60,
        };
        this.crowd.walkers.push(w);
        spawned.push(w);
      }
      return spawned;
    });
    if (info) this.flyTo(info.x, info.z, 15, this.azimuth, 0.7, 0.8, 0.88);
    return info;
  }

  pickBrawl(clientX: number, clientY: number): ParkBrawlInfo | null {
    return this.brawls.pickBrawl(this.camera, this.canvas, clientX, clientY);
  }

  brawlForGuest(walkerId: number): ParkBrawlInfo | null {
    return this.brawls.brawlForGuest(walkerId);
  }

  calmBrawl(brawlId: number): boolean {
    return this.brawls.calmBrawl(brawlId, this.crowd.walkers);
  }

  dispatchPoliceToBrawl(brawlId: number): boolean {
    return this.brawls.dispatchPolice(brawlId, this.grid, this.parkState?.entrance ?? -1);
  }

  activeParkPoliceCalls(): number {
    return this.brawls.activePoliceCallCount();
  }

  getBrawl(brawlId: number): ParkBrawlInfo | null {
    return this.brawls.getBrawl(brawlId);
  }

  /** 0.177: Enter First-Person Park-Prügelei fight mode at the given brawl spot. */
  startBrawlFight(match: BrawlMatchState, localSide: BrawlSide): void {
    this.brawlFightState = { match, localSide };
    this.brawls.setHiddenBrawl(match.brawlId);
    const local = match.fighters[localSide];
    const opp = match.fighters[localSide === "A" ? "B" : "A"];
    this.brawlFight.start({
      x: match.x,
      z: match.z,
      localSide,
      localShirt: local.shirtColor,
      oppShirt: opp.shirtColor,
      facing: this.pathDirection(match.x, match.z),
      camera: this.camera,
      camTarget: this.target,
    });
  }

  /** Richtung, in der von (x, z) aus am meisten Weg liegt: vor allem unter beiden Kämpfern (1,3 m), dann als freier Blick. */
  private pathDirection(x: number, z: number): { x: number; z: number } {
    const onPath = (px: number, pz: number): boolean => {
      const tx = Math.floor((px + PARK_HALF) / PARK_TILE);
      const ty = Math.floor((pz + PARK_HALF) / PARK_TILE);
      return tx >= 0 && ty >= 0 && tx < PARK_SIZE && ty < PARK_SIZE && walkable(this.grid[parkIndex(tx, ty)]!);
    };
    let best = { x: 0, z: -1 };
    let most = -1;
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      let score = 0;
      for (const [at, worth] of [[1.35, 20], [-1.35, 20], [2, 6], [-2, 3], [4, 3], [6, 2], [8, 1]] as const) if (onPath(x + dx * at, z + dz * at)) score += worth;
      if (score > most) {
        most = score;
        best = { x: dx, z: dz };
      }
    }
    return best;
  }

  /** 0.177: Keep the 3D fight renderer synced with the latest match state (Solo or Multiplayer). */
  setBrawlFightState(match: BrawlMatchState, localSide: BrawlSide): void {
    this.brawlFightState = { match, localSide };
  }

  /** 0.177: Exit First-Person fight mode and restore normal park camera. */
  stopBrawlFight(clearBrawlId?: number): void {
    this.brawlFightState = null;
    this.brawlFight.stop();
    this.camera.fov = this.camera.aspect < 0.8 ? 50 : 40;
    this.applyInset();
    this.brawls.setHiddenBrawl(null);
    if (typeof clearBrawlId === "number") {
      this.brawls.calmBrawl(clearBrawlId, this.crowd.walkers);
    }
  }

  isBrawlFighting(): boolean {
    return this.brawlFight.isActive();
  }

  /** 0.182: True if (x, z) lies inside the hidden ring around the active First-Person fight (camera or centre). */
  private brawlFightHideRadius(x: number, z: number): boolean {
    if (!this.brawlFight.isActive()) return false;
    const r = 5.5;
    const cam = this.camera.position;
    if ((x - cam.x) * (x - cam.x) + (z - cam.z) * (z - cam.z) < r * r) return true;
    const c = this.brawlFight.brawlCenter();
    return !!c && (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < r * r;
  }

  /** 0.203: Live 3D eye/seat pose of a visitor currently riding ANY park attraction (coaster, flat ride, pitbike). */
  guestRidePose(id: number): { x: number; y: number; z: number; yaw: number; pitch: number } | null {
    const walker = this.guestById(id);
    if (!walker || walker.state !== "ride" || walker.ride === undefined) return null;
    if (this.coasters.running(walker.ride)) {
      const p = this.coasters.pose(walker.ride, walker.id % 4);
      if (p) {
        const yaw = Math.atan2(-p.forward.x, -p.forward.z);
        const pitch = Math.asin(Math.max(-0.92, Math.min(0.92, p.forward.y)));
        return { x: p.position.x, y: p.position.y, z: p.position.z, yaw, pitch };
      }
    }
    const fp = this.flats.seatPose(walker.ride, walker.id);
    if (fp) return fp;
    const pb = this.pitbikes.riderPose(walker.ride, walker.id);
    if (pb) return pb;
    return null;
  }

  /** World position (x/z) of a visitor, for the follow camera (including while riding any attraction). */
  guestWorld(id: number): { x: number; z: number } | null {
    const walker = this.guestById(id);
    if (!walker) return null;
    if (walker.state === "ride") {
      const rp = this.guestRidePose(id);
      return rp ? { x: rp.x, z: rp.z } : null;
    }
    const at = this.walkerWorld(walker);
    return { x: at.x, z: at.z };
  }

  /** Screen position (client px relative to the canvas) of a world point. */
  project(x: number, y: number, z: number): { x: number; y: number; behind: boolean } {
    const v = this.tmpProj.set(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (-v.y * 0.5 + 0.5) * this.height, behind: v.z > 1 };
  }

  walkerWorld(walker: Walker): { x: number; z: number; heading: number } {
    if (walker.state === "sit") {
      // 0.138: sit on the seat in front of the backrest, looking the way the bench faces (any rotation).
      // The seated pose has its hips ~0.2 behind the model origin, so the origin goes ~0.42 in front of the
      // bench centre (seat at +0.25). Pairs and groups share the bench side by side.
      const bx = Math.floor(walker.faceX);
      const by = Math.floor(walker.faceY);
      const tile = bx >= 0 && by >= 0 && bx < PARK_SIZE && by < PARK_SIZE ? parkIndex(bx, by) : -1;
      const yaw = tile >= 0 && this.grid[tile] === TILE.bench ? this.facing(tile) : Math.atan2(walker.x - walker.faceX, walker.y - walker.faceY);
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const side = SEAT_SIDE[walker.slot ?? 0] ?? 0;
      return {
        x: (bx + 0.5) * PARK_TILE - PARK_HALF + fx * 0.42 + fz * side,
        z: (by + 0.5) * PARK_TILE - PARK_HALF + fz * 0.42 - fx * side,
        heading: yaw,
      };
    }
    return { x: walker.x * PARK_TILE - PARK_HALF, z: walker.y * PARK_TILE - PARK_HALF, heading: walker.heading };
  }

  /** Advance visitors and animals, render. Returns crowd events (sales, looks) for the overlay. */
  /** 0.140: the lifted object's old spot pulses and the carried ghost wobbles (iPhone-style). */
  private moveRing: THREE.Mesh | null = null;
  private moveFrom = -1;
  setMoveSource(tile: number): void {
    this.moveFrom = tile;
    if (tile < 0) {
      if (this.moveRing) this.moveRing.visible = false;
      this.ghostModel.rotation.z = 0;
      return;
    }
    if (!this.moveRing) {
      this.moveRing = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.8, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xf2b33d, transparent: true, opacity: 0.9, depthWrite: false }),
      );
      this.moveRing.renderOrder = 5;
      this.scene.add(this.moveRing);
    }
    const at = tileWorld(tile);
    this.moveRing.position.set(at.x, 0.08, at.z);
    this.moveRing.visible = true;
  }

  private wobbleMove(): void {
    if (this.moveFrom < 0) return;
    const t = performance.now() / 1000;
    this.ghostModel.rotation.z = Math.sin(t * 22) * 0.07;
    this.ghostModel.position.y = 0.05 + 0.12 + Math.abs(Math.sin(t * 11)) * 0.06;
    if (this.moveRing) {
      const k = 1 + Math.sin(t * 8) * 0.08;
      this.moveRing.scale.set(k, 1, k);
      this.moveRing.rotation.y = Math.sin(t * 22) * 0.06;
    }
  }

  frame(dt: number, want: number, simDt = dt): CrowdEvent[] {
    this.wobbleMove();
    // 0.137: visitors, rides, animals and staff run on game time (simDt, 0 = paused); cameras on real dt.
    this.time += simDt;
    setWindTime(this.time);
    const frameDt = Math.min(simDt, 0.1);
    const events = frameDt > 0 ? this.crowd.update(frameDt, want) : [];
    // Coaster trains docking run inside coasters.update below; their events arrive next frame.
    if (this.dockEvents.length) events.push(...this.dockEvents.splice(0));
    this.paintWalkers(frameDt);
    if (this.entranceFlagAnchors.length > 0) {
      let fi = 0;
      for (const a of this.entranceFlagAnchors) {
        const gust = 0.72 + 0.35 * Math.sin(this.time * 0.65 + a.phase * 0.7);
        const wave = (Math.sin(this.time * 2.9 + a.phase) * 0.26 + Math.sin(this.time * 4.7 + a.phase * 1.4) * 0.09) * gust;
        const flutter = (Math.sin(this.time * 6.2 + a.phase) * 0.09 + Math.cos(this.time * 9.1 + a.phase * 0.5) * 0.04) * gust;
        this.dummy.position.set(a.x, a.y, a.z);
        this.dummy.rotation.set(flutter * 0.42, 0.3 + wave, flutter);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.entranceFlags.setMatrixAt(fi, this.dummy.matrix);
        this.entranceFlags.setColorAt(fi, this.color.setHex(a.color));
        fi += 1;
      }
      this.entranceFlags.visible = true;
      finishInstances(this.entranceFlags, fi);
    } else {
      this.entranceFlags.count = 0;
      this.entranceFlags.visible = false;
    }
    this.coasters.update(frameDt);
    this.flats.update(frameDt);
    this.pitbikes.update(frameDt);
    this.boardIdleFlats();
    this.syncFlatRiders();
    this.care.update(frameDt, this.camera, (id) => this.coasters.trainS(id));
    this.fly(dt);
    if (this.externalCamera) {
      // PitbikeRide owns camera this frame
    } else if (this.brawlFightState && this.brawlFight.isActive()) {
      this.brawlFight.update(frameDt, this.brawlFightState.match, this.brawlFightState.localSide, this.camera);
    } else if (this.riding) this.rideCamera(dt);
    else if (this.walking) this.walkCamera();
    else this.placeCamera();
    // After the camera for this frame, so scale and UI-clamp match what is drawn.
    this.staff.update(frameDt, this.camera, this.width, this.height, !!this.walking, this.walking || this.riding ? { top: 0, bottom: 0 } : this.inset);
    // 0.182: Hide staff, mechanics & their name signs near the First-Person fight camera.
    if (this.brawlFight.isActive()) {
      const c = this.brawlFight.brawlCenter();
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      this.staff.hideNearFight(cx, cz, c?.x ?? cx, c?.z ?? cz, 34);
      this.care.hideNearFight(cx, cz, c?.x ?? cx, c?.z ?? cz, 5.5);
      this.brawls.hideNearFight(cx, cz, c?.x ?? cx, c?.z ?? cz, 5.5);
    } else {
      this.brawls.hideNearFight(0, 0, 0, 0, 0);
    }
    this.brawls.update(frameDt, this.crowd.walkers, this.grid, this.parkState?.entrance ?? -1);
    if (this.time > this.gawkAt) {
      this.gawkAt = this.time + 0.5;
      for (const spot of this.brawls.spots) this.crowd.gather(spot.id, (spot.x + PARK_HALF) / PARK_TILE, (spot.z + PARK_HALF) / PARK_TILE);
    }
    this.zoo.setCamera(this.camera.position);
    this.zoo.update(this.time);
    this.updateBursts(frameDt);
    const pose = this.selected >= 0 ? this.zoo.poses.get(this.selected) : undefined;
    this.ring.visible = !!pose;
    if (pose) {
      const r = Math.max(0.35, pose.height * 0.55);
      this.ring.position.set(pose.x, 0.08, pose.z);
      this.ring.scale.setScalar(r * (1 + Math.sin(this.time * 4) * 0.05));
    }
    const guest = this.guest >= 0 ? this.crowd.walkers.find((walker) => walker.id === this.guest) : undefined;
    this.guestRing.visible = !!guest && guest.state !== "gone" && guest.state !== "ride" && guest.id !== this.egoGuest;
    if (guest && this.guestRing.visible) {
      const at = this.walkerWorld(guest);
      this.guestRing.position.set(at.x, 0.1, at.z);
      this.guestRing.scale.setScalar(0.75 * (1 + Math.sin(this.time * 5) * 0.06));
    }
    const climate = viewClimate(this.tick);
    this.applyClimate(climate);
    const rainLit = (climate.weather === "rain" && !climate.snowing) ? 0.55 : 0;
    const duskLit = goldenAmount(climate.hour) * 0.24;
    const nightGlow = Math.max(nightAmount(climate.hour), duskLit, rainLit);
    this.coasters.setNight(nightGlow);
    // In daytime rain the lamps are on, but they hardly light the ground.
    const groundLit = Math.max(nightAmount(climate.hour), duskLit, rainLit * 0.2);
    this.nightLights.update(this.time, nightGlow, this.height, this.renderer.getPixelRatio(), groundLit);
    this.stepRain(Math.min(dt, 0.1));
    if (this.fountainSprayMat && this.fountainSpray?.visible) {
      this.fountainSprayMat.uniforms.uTime.value = this.time;
      this.fountainSprayMat.uniforms.uNight.value = nightGlow;
    }
    const focus = this.riding ? this.rideFocus : this.walking ? this.walkFocus.set(0, 0, -8).applyQuaternion(this.camera.quaternion).add(this.camera.position) : this.target;
    const night = nightAmount(climate.hour);
    const rainy = (climate.weather === "rain" && !climate.snowing);
    const haze = rainy ? 0.62 : 0.45 * (1 - night * 0.35);
    this.cullNature(this.camera);
    if (!this.shadersReady()) return events;
    // Schattenkarte des ganzen Parks höchstens 30-mal je Sekunde neu zeichnen.
    const now = performance.now();
    if (now - this.shadowsAt > 31) {
      this.shadowsAt = now;
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (this.photo) {
      this.shootRide(haze);
      this.cullNature(this.camera);
    }
    if (!this.fx.render(this.scene, this.camera, { focus, sun: this.sun, hazeRange: [0.9, 3.2], hazeAmount: haze })) this.renderer.render(this.scene, this.camera);
    return events;
  }

  private cullNature(camera: THREE.Camera): void {
    this.natureLod.update(camera, this.renderer.domElement.height, { fullPx: this.low ? 44 : 34, minPx: 0.9, cells: this.low ? 6 : 7 }, this.low ? 1 : 24);
  }

  /** On-ride photo in the next picture: the train from the front, as the booth beside the track takes it. */
  requestRidePhoto(done: (shot: HTMLCanvasElement) => void): void {
    this.photo = done;
  }

  private shootRide(haze: number): void {
    const done = this.photo;
    this.photo = null;
    const id = this.riding?.id ?? -1;
    const front = this.coasters.frame(id, 2.5);
    const seats = this.coasters.frame(id, -0.55);
    if (!done || !front || !seats) return;
    const cam = this.camera.clone();
    const right = front.forward.clone().cross(front.up).normalize();
    cam.position.copy(front.position).addScaledVector(front.up, 1.35).addScaledVector(right, 0.75);
    cam.up.copy(seats.up);
    cam.near = 0.1;
    // 40 degrees over the cut-out, whatever the shape of the screen
    cam.fov = 2 * Math.atan(Math.tan(20 * THREE.MathUtils.DEG2RAD) * Math.max(1, 1.5 / this.camera.aspect)) * THREE.MathUtils.RAD2DEG;
    cam.lookAt(seats.position.clone().addScaledVector(seats.up, 0.78));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const restore = this.coasters.showRiddenSeat();
    this.cullNature(cam);
    if (!this.fx.render(this.scene, cam, { focus: seats.position, sun: this.sun, hazeRange: [0.9, 3.2], hazeAmount: haze })) this.renderer.render(this.scene, cam);
    restore();
    // Same task as the drawing: the canvas still holds the picture
    const from = this.renderer.domElement;
    const w = Math.min(from.width, from.height * 1.5);
    const h = w / 1.5;
    const shot = document.createElement("canvas");
    shot.width = 720;
    shot.height = 480;
    shot.getContext("2d")?.drawImage(from, (from.width - w) / 2, (from.height - h) / 2, w, h, 0, 0, 720, 480);
    done(shot);
  }

  /** Until then the loading sign stays up. */
  drawn = false;
  private compiling = 0;

  /**
   * The first picture needs some thirty shaders. Asked for one after the other they block the page for up to a second;
   * handed over together the driver builds them side by side while the page keeps moving.
   */
  private shadersReady(): boolean {
    if (this.drawn) return true;
    const now = performance.now();
    if (this.compiling === 0) {
      this.compiling = now;
      this.fx.compile(this.scene, this.camera);
      return false;
    }
    const programs = (this.renderer.info.programs ?? []) as unknown as { isReady?: () => boolean }[];
    if (now - this.compiling < 4000 && !programs.every((program) => program.isReady?.() ?? true)) return false;
    this.drawn = true;
    return true;
  }

  private readonly walkerUsed = new Map<string, number>();

  /**
   * 0.137: on-screen pose per visitor — smooth heading and position (no snapping at eye height),
   * a gentle push away from neighbours and from the player in "Zu Fuß", watchers face the habitat
   * or ride, queues shuffle and look around, and passers-by glance at (or wave to) the player.
   */
  private visPose(walker: Walker, dt: number, player: THREE.Vector3 | null): { x: number; z: number; heading: number; wave: boolean; turn: number; dist: number; speed: number; joyUntil: number } {
    const raw = this.walkerWorld(walker);
    let tx = raw.x;
    let tz = raw.z;
    let th = raw.heading;
    let wave = false;
    const still = walker.state === "look" || walker.state === "queue" || walker.state === "buy";
    if (still) {
      const fx = walker.faceX * PARK_TILE - PARK_HALF - raw.x;
      const fz = walker.faceY * PARK_TILE - PARK_HALF - raw.z;
      if (fx * fx + fz * fz > 0.04) th = Math.atan2(fx, fz);
      if (walker.state === "queue") {
        // Waiting: shift weight, look around a little.
        th += Math.sin(this.time * 0.42 + walker.id * 1.3) * 0.45;
        tx += Math.sin(this.time * 0.5 + walker.id) * 0.06;
        tz += Math.cos(this.time * 0.37 + walker.id * 0.7) * 0.06;
      } else if (walker.state === "look") {
        th += Math.sin(this.time * 0.3 + walker.id) * 0.18;
      }
    }
    if (walker.state !== "sit") {
      // Neighbours (spatial hash of the previous frame): keep a little personal space.
      const key = Math.floor((tx + 200) / 1.2) * 4096 + Math.floor((tz + 200) / 1.2);
      let px = 0;
      let pz = 0;
      for (let ox = -1; ox <= 1; ox += 1) {
        for (let oz = -1; oz <= 1; oz += 1) {
          const ids = this.avoidGrid.get(key + ox * 4096 + oz);
          if (!ids) continue;
          for (const id of ids) {
            if (id === walker.id) continue;
            const other = this.walkerVis.get(id);
            if (!other) continue;
            const dx = tx - other.x;
            const dz = tz - other.z;
            const d2 = dx * dx + dz * dz;
            if (d2 > 0.52 || d2 < 1e-6) continue;
            const d = Math.sqrt(d2);
            px += (dx / d) * (0.72 - d) * 0.58;
            pz += (dz / d) * (0.72 - d) * 0.58;
          }
        }
      }
      if (player) {
        const dx = tx - player.x;
        const dz = tz - player.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.4 && d > 1e-3) {
          px += (dx / d) * (1.4 - d) * 0.7;
          pz += (dz / d) * (1.4 - d) * 0.7;
        }
        // Passers-by coming towards the player: some stop for a moment and wave.
        if (walker.state === "walk" && d < 3.4 && d > 1.2 && walker.happy > 45 && walker.id % 3 === 0 && this.crowd.time > (walker.gaze?.until ?? -99) + 40) {
          if (-(dx * Math.sin(raw.heading) + dz * Math.cos(raw.heading)) / d > 0.35) {
            walker.gaze = { id: GREETING, x: (player.x + PARK_HALF) / PARK_TILE, y: (player.z + PARK_HALF) / PARK_TILE, until: this.crowd.time + 1.9 };
          }
        }
        if (walker.gaze?.id === GREETING && this.crowd.time < walker.gaze.until) wave = true;
        // Standing guests glance at the player; every few wave briefly.
        if (still && d < 4) {
          const look = Math.atan2(player.x - tx, player.z - tz);
          let diff = look - th;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          th += diff * 0.7;
          wave = walker.id % 4 === 0 && (this.time + walker.id) % 9 < 1.6;
        }
      }
      const pl = Math.hypot(px, pz);
      if (pl > 0.42) {
        px *= 0.42 / pl;
        pz *= 0.42 / pl;
      }
      tx += px;
      tz += pz;
    }
    let vis = this.walkerVis.get(walker.id);
    if (!vis || Math.hypot(vis.x - tx, vis.z - tz) > 3) {
      vis = { x: tx, z: tz, h: th, turn: 0, dist: 0, speed: 0, joyUntil: vis?.joyUntil ?? 0 };
      this.walkerVis.set(walker.id, vis);
    } else {
      const safeDt = Math.max(0.001, Math.min(0.1, dt));
      const kp = 1 - Math.exp(-safeDt * 8.2);
      const kh = 1 - Math.exp(-safeDt * 5.4);
      const prevX = vis.x;
      const prevZ = vis.z;
      vis.x += (tx - vis.x) * kp;
      vis.z += (tz - vis.z) * kp;
      const stepDist = Math.hypot(vis.x - prevX, vis.z - prevZ);
      vis.dist += stepDist;
      const instSpeed = stepDist / safeDt;
      vis.speed += (instSpeed - vis.speed) * (1 - Math.exp(-safeDt * 7));
      // When actually moving, gently align heading to true velocity so guests never slide sideways.
      const moveHeading = stepDist > 0.004 && walker.state === "walk" ? Math.atan2(vis.x - prevX, vis.z - prevZ) : th;
      let diff = moveHeading - vis.h;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const stepH = diff * kh;
      vis.h += stepH;
      const targetTurn = walker.state === "walk" && vis.speed > 0.25 ? Math.max(-0.14, Math.min(0.14, (stepH / safeDt) * 0.032)) : 0;
      vis.turn += (targetTurn - vis.turn) * (1 - Math.exp(-safeDt * 7));
    }
    return { x: vis.x, z: vis.z, heading: vis.h, wave, turn: vis.turn, dist: vis.dist, speed: vis.speed, joyUntil: vis.joyUntil };
  }

  /**
   * 0.163: an open flat ride with an empty platform boards its queue right away instead of letting
   * guests wait a whole lap (carousel 36 s, wheel 48 s) in front of empty seats.
   */
  private boardIdleFlats(): void {
    for (const flat of this.flatIds) {
      if (this.crowd.riding(flat) > 0 || this.crowd.queueLength(flat) === 0) continue;
      if (this.crowd.walkers.some((walker) => walker.state === "board" && walker.ride === flat)) continue;
      this.crowd.dock(flat);
      continue;
    }
    // Riders already aboard: let more guests from the queue fill the remaining seats.
    for (const flat of this.flatIds) this.crowd.fillSeats(flat);
  }

  /** 0.162: visitors in state "ride" on a flat ride are skipped by the walker loop — seat them on the ride. */
  private readonly flatRidersScratch: { ride: number; color: number; id: number }[] = [];

  private syncFlatRiders(): void {
    const riders = this.flatRidersScratch;
    riders.length = 0;
    for (const walker of this.crowd.walkers) {
      if (walker.state !== "ride" || walker.ride === undefined) continue;
      riders.push({ ride: walker.ride, color: walker.color, id: walker.id });
    }
    this.flats.setRiders(riders);
    this.pitbikes.setRiders(riders);
  }

  private paintWalkers(dt = 0.016): void {
    const used = this.walkerUsed;
    used.clear();
    let balloonCount = 0;
    let snackCount = 0;
    let umbrellaCount = 0;
    let cameraCount = 0;
    const player = this.walking ? this.camera.position : null;
    // Rebuild the avoidance hash from last frame's smoothed poses; forget visitors who left.
    this.avoidGrid.clear();
    const alive = this.aliveScratch;
    alive.clear();
    for (const walker of this.crowd.walkers) {
      if (walker.state === "ride") {
        this.recentRiders.add(walker.id);
        continue;
      }
      if (walker.state === "gone") {
        this.recentRiders.delete(walker.id);
        continue;
      }
      alive.add(walker.id);
      const vis = this.walkerVis.get(walker.id);
      if (this.recentRiders.delete(walker.id) && vis) {
        vis.joyUntil = this.time + 3.8;
      }
      if (!vis) continue;
      const key = Math.floor((vis.x + 200) / 1.2) * 4096 + Math.floor((vis.z + 200) / 1.2);
      const list = this.avoidGrid.get(key);
      if (list) list.push(walker.id);
      else this.avoidGrid.set(key, [walker.id]);
    }
    if (this.walkerVis.size > alive.size + 32) for (const id of [...this.walkerVis.keys()]) if (!alive.has(id)) this.walkerVis.delete(id);
    for (const walker of this.crowd.walkers) {
      if (walker.state === "gone" || walker.state === "ride" || walker.id === this.egoGuest || this.brawls.isBrawling(walker.id)) continue;
      if (walker.inside) {
        // Behind the door; steps out again where it went in.
        this.walkerVis.delete(walker.id);
        continue;
      }
      const gait = Math.floor(this.time * 5.5 + walker.id * 0.7);
      const pose = walker.state === "sit" ? "sit" : walker.state === "walk" ? (gait % 2 ? "walkL" : "walkR") : "idle";
      const at = this.visPose(walker, dt, player);
      // 0.182: During the First-Person Park-Prügelei nobody may walk through the ego camera:
      // hide every other visitor (and their balloon) within ~5.5 units of the camera or the fight centre.
      if (this.brawlFightHideRadius(at.x, at.z)) continue;
      // Zu Fuß: wer direkt vor der Nase steht, würde das halbe Bild verdecken.
      if (player && Math.hypot(at.x - player.x, at.z - player.z) < 1.15) continue;
      // 0.147: individualized stature, build & organic gait/reaction variations per park visitor
      const wSeed = Math.abs((walker.id * 2654435761) | 0);
      const isKid = wSeed % 6 === 0;
      const wHeight = isKid ? 1.02 + ((wSeed % 9) / 100) : 1.04 + ((wSeed % 14) / 100);
      const wWidth = 0.94 + (((wSeed >> 4) % 13) / 100);
      const isEnergetic = isKid || wSeed % 7 === 0;
      const glanceFreq = 0.72 + ((wSeed >> 7) % 35) / 100;
      const strollGlance = walker.state === "walk" ? Math.sin(this.time * 0.55 * glanceFreq + walker.id * 1.7) * 0.09 : 0;
      const lookSway = walker.state !== "walk" && walker.state !== "sit" ? Math.sin(this.time * glanceFreq + walker.id * 1.1) * 0.3 : strollGlance;
      const idleShift = walker.state !== "walk" && walker.state !== "sit" ? Math.sin(this.time * 1.65 + walker.id * 2.1) * 0.012 : 0;
      const isHappyGuest = walker.mood === "happy" || (typeof walker.mood === "number" && walker.mood >= 70);
      const nearFountain =
        this.fountain?.visible === true &&
        walker.state !== "sit" &&
        Math.hypot(at.x - this.fountain.position.x, at.z - this.fountain.position.z) < 3.6;
      const fountainJoy = nearFountain && isHappyGuest && ((this.time + walker.id * 2.3) % 8.5) < 1.5;
      const celebrating = (at.joyUntil > this.time && walker.state !== "sit") || fountainJoy;
      const joyHop = celebrating
        ? Math.abs(Math.sin(this.time * (walker.state === "walk" ? 7.2 : 6.4) + walker.id)) * (walker.state === "walk" ? 0.065 : 0.11)
        : 0;
      const bob = (walker.state === "walk" && !externalPeopleAnimated() ? Math.abs(Math.sin(this.time * Math.PI * (5.1 + (wSeed % 9) * 0.1) + walker.id)) * 0.07 : 0) + idleShift + joyHop;
      // 0.159: RCT3 visitor balloon (souvenir buyers + a cheerful ~38% of park guests).
      const hasBalloon = walker.balloon !== undefined || walker.id % 3 === 1 || (isKid && walker.id % 2 === 0);
      const dry = this.rainy && !isKid && wSeed % 10 < 8 && walker.state !== "sit";
      if (dry && umbrellaCount < VISITOR_CAP) {
        const heading = at.heading + lookSway;
        this.dummy.position.set(at.x + Math.cos(heading) * 0.2 * wHeight, (0.86 + bob) * wHeight, at.z - Math.sin(heading) * 0.2 * wHeight);
        this.dummy.rotation.set(0, heading, 0);
        this.dummy.scale.set(wHeight, wHeight, wHeight);
        this.dummy.updateMatrix();
        this.umbrellas.setMatrixAt(umbrellaCount, this.dummy.matrix);
        this.umbrellas.setColorAt(umbrellaCount, this.color.setHex(UMBRELLA_COLORS[(wSeed >> 3) % UMBRELLA_COLORS.length]!));
        umbrellaCount += 1;
      }
      if (walker.snapUntil !== undefined && walker.snapUntil > this.crowd.time && walker.state === "look" && cameraCount < 48) {
        this.dummy.position.set(at.x, 0.08, at.z);
        this.dummy.rotation.set(0, at.heading + lookSway, 0);
        this.dummy.scale.set(wHeight, wHeight, wHeight);
        this.dummy.updateMatrix();
        this.cameras.setMatrixAt(cameraCount, this.dummy.matrix);
        cameraCount += 1;
      }
      if (hasBalloon && !dry && balloonCount < VISITOR_CAP) {
        const palIdx = walker.balloon ?? ((wSeed + walker.id) % BALLOON_COLORS.length);
        const heading = at.heading + lookSway;
        const rightX = Math.cos(heading) * 0.26 * wHeight * wWidth;
        const rightZ = -Math.sin(heading) * 0.26 * wHeight * wWidth;
        const handX = at.x + rightX;
        const handY = (walker.state === "sit" ? 0.58 : 0.86 + bob) * wHeight;
        const handZ = at.z + rightZ;
        const strLen = 0.82 + ((wSeed >> 2) % 5) * 0.06;
        const trail = walker.state === "walk" ? 0.16 : 0.04;
        const bFreq = 0.85 + ((wSeed >> 8) % 32) / 100;
        const swayX = (Math.sin(this.time * 2.1 * bFreq + walker.id * 1.37) * 0.11 + Math.sin(this.time * 3.7 * bFreq + walker.id) * 0.035) - Math.sin(heading) * trail;
        const swayZ = (Math.cos(this.time * 1.7 * bFreq + walker.id * 0.91) * 0.11 + Math.cos(this.time * 2.9 * bFreq + walker.id * 0.6) * 0.03) - Math.cos(heading) * trail;
        const liftY = strLen + Math.sin(this.time * 3.1 * bFreq + walker.id * 2.1) * 0.045;
        this.balloonDir.set(swayX, liftY, swayZ);
        const len = this.balloonDir.length();
        this.balloonDir.divideScalar(len || 1);
        this.balloonQuat.setFromUnitVectors(BALLOON_UP, this.balloonDir);
        this.dummy.position.set(handX, handY, handZ);
        this.dummy.quaternion.copy(this.balloonQuat);
        this.dummy.scale.set(1, len, 1);
        this.dummy.updateMatrix();
        this.balloonStrings.setMatrixAt(balloonCount, this.dummy.matrix);
        this.balloonStrings.setColorAt(balloonCount, this.color.setHex(0xf4ecd8));

        const bScale = 0.92 + ((wSeed >> 5) % 4) * 0.06;
        this.dummy.position.set(handX + swayX, handY + liftY, handZ + swayZ);
        this.dummy.quaternion.copy(this.balloonQuat);
        this.dummy.scale.set(bScale, bScale, bScale);
        this.dummy.updateMatrix();
        this.balloons.setMatrixAt(balloonCount, this.dummy.matrix);
        this.balloons.setColorAt(balloonCount, this.color.setHex(BALLOON_COLORS[palIdx % BALLOON_COLORS.length]!));
        balloonCount += 1;
      }

      // 0.194: visitors who bought food or a drink carry it in the free (left) hand.
      if (walker.state === "buy" && walker.toss !== undefined && snackCount < VISITOR_CAP) {
        // Rubbish in the raised hand, then in a little arc into the bin
        const p = 1 - walker.wait / TOSS_SEC;
        const fly = Math.min(1, Math.max(0, (p - 0.4) / 0.38));
        if (fly < 1) {
          const bin = tileWorld(walker.toss);
          const lift = Math.min(1, p / 0.3);
          const hx = at.x + (bin.x - at.x) * 0.24;
          const hz = at.z + (bin.z - at.z) * 0.24;
          this.dummy.position.set(hx + (bin.x - hx) * fly, (0.74 + lift * 0.24) * wHeight * (1 - fly) + 0.82 * fly + Math.sin(fly * Math.PI) * (0.25 + Math.hypot(bin.x - hx, bin.z - hz) * 0.22), hz + (bin.z - hz) * fly);
          this.dummy.rotation.set(fly * 7, at.heading, fly * 4);
          this.dummy.scale.setScalar(wHeight * (1 - fly * 0.35));
          this.dummy.updateMatrix();
          this.snacks.setMatrixAt(snackCount, this.dummy.matrix);
          this.snacks.setColorAt(snackCount, this.color.setHex(walker.tossed === undefined ? 0xf6ebd9 : walker.tossed === 0 ? SNACK_COLORS[wSeed % 2]! : DRINK_COLORS[(wSeed >> 3) % 2]!));
          snackCount += 1;
        }
      }
      if (walker.snack !== undefined && snackCount < VISITOR_CAP && walker.state !== "queue") {
        const heading = at.heading + lookSway;
        const leftX = -Math.cos(heading) * 0.27 * wHeight * wWidth;
        const leftZ = Math.sin(heading) * 0.27 * wHeight * wWidth;
        this.dummy.position.set(at.x + leftX, (walker.state === "sit" ? 0.5 : 0.74 + bob) * wHeight, at.z + leftZ);
        this.dummy.rotation.set(0, heading, 0);
        this.dummy.scale.set(wHeight, wHeight, wHeight);
        this.dummy.updateMatrix();
        this.snacks.setMatrixAt(snackCount, this.dummy.matrix);
        this.snacks.setColorAt(snackCount, this.color.setHex(walker.snack === 0 ? SNACK_COLORS[wSeed % 2]! : DRINK_COLORS[(wSeed >> 3) % 2]!));
        snackCount += 1;
      }

      this.dummy.position.set(at.x, walker.state === "sit" ? 0.0 : 0.08 + bob, at.z);
      this.dummy.rotation.set(0, at.heading + lookSway, -at.turn);
      this.dummy.scale.set(wHeight * wWidth, wHeight, wHeight * wWidth);
      this.dummy.updateMatrix();
      if (this.externalVisitors) {
        const variant = civilianVariantFor(walker.id, isKid);
        const cadence = isEnergetic ? 1.14 : (wSeed % 5 === 0 ? 0.88 : 1.0);
        const actuallyMoving = walker.state === "walk" && at.speed > 0.18;
        const cycles = (walker.speed * PARK_TILE / walkCycleDistance(wHeight)) * cadence;
        let logical: string = actuallyMoving ? (isEnergetic && wSeed % 2 === 0 && at.speed > 1.2 ? "run" : "walk") : walker.state === "walk" ? "idle" : pose;
        let phase = this.time * cycles + walker.id * 0.37;
        if (logical === "idle") {
          phase = this.time * 0.3 + walker.id * 0.37;
          if (celebrating) {
            logical = isEnergetic || walker.id % 2 === 0 ? "jump" : "cheer";
            phase = ((this.time * 1.15 + walker.id * 0.31) % 1.2) / 1.2;
          } else if (at.wave) {
            logical = "cheer";
            phase = ((this.time + walker.id) % 9) / 1.6;
          } else if (walker.state === "queue" || walker.state === "look") {
            const t = (this.time + walker.id * 3.1) % 11;
            if (isEnergetic && t < 1.25 && (walker.mood === "happy" || (typeof walker.mood === "number" && walker.mood >= 72))) {
              logical = "jump";
              phase = t / 1.25;
            } else if (walker.watching && (this.time * 0.9 + walker.id * 1.7) % 4.5 < CHEER_SECONDS) {
              // Applause for the entertainer.
              logical = "cheer";
              phase = ((this.time * 0.9 + walker.id * 1.7) % 4.5) / CHEER_SECONDS;
            } else if (walker.id % 2 === 0 && t < CHEER_SECONDS) {
              logical = "cheer";
              phase = t / CHEER_SECONDS;
            } else if (wSeed % 2 === 0) {
              logical = "stand";
            }
          } else if (wSeed % 2 === 0) {
            logical = "stand";
          }
        }
        let key = personKey(personFrameKey(logical, phase), variant);
        let mesh = this.visitorByKey.get(key);
        if (!mesh) {
          key = personKey(personIdleKey(), variant);
          mesh = this.visitorByKey.get(key);
        }
        if (!mesh) continue;
        const n = used.get(key) ?? 0;
        if (n >= mesh.instanceMatrix.count) continue;
        mesh.setMatrixAt(n, this.dummy.matrix);
        mesh.setColorAt(n, this.color.setHex(0xffffff));
        used.set(key, n + 1);
        continue;
      }
      const meshes = this.visitorMeshes.get(pose)!;
      const n = used.get(pose) ?? 0;
      if (n >= VISITOR_CAP) continue;
      meshes.body.setMatrixAt(n, this.dummy.matrix);
      meshes.body.setColorAt(n, this.color.setHex(CLOTHES[walker.color % CLOTHES.length]));
      meshes.head.setMatrixAt(n, this.dummy.matrix);
      meshes.head.setColorAt(n, this.color.setHex(0xffffff));
      used.set(pose, n + 1);
    }
    for (const [mesh, count] of [[this.umbrellas, umbrellaCount], [this.cameras, cameraCount]] as const) {
      mesh.count = count;
      mesh.visible = count > 0;
      if (count === 0) continue;
      uploadUsed(mesh.instanceMatrix, count);
      if (mesh.instanceColor) uploadUsed(mesh.instanceColor, count);
    }
    this.snacks.count = snackCount;
    this.snacks.visible = snackCount > 0;
    if (snackCount > 0) {
      uploadUsed(this.snacks.instanceMatrix, this.snacks.count);
      if (this.snacks.instanceColor) uploadUsed(this.snacks.instanceColor, this.snacks.count);
    }
    this.balloons.count = balloonCount;
    this.balloons.visible = balloonCount > 0;
    if (balloonCount > 0) {
      uploadUsed(this.balloons.instanceMatrix, this.balloons.count);
      if (this.balloons.instanceColor) uploadUsed(this.balloons.instanceColor, this.balloons.count);
    }
    this.balloonStrings.count = balloonCount;
    this.balloonStrings.visible = balloonCount > 0;
    if (balloonCount > 0) {
      uploadUsed(this.balloonStrings.instanceMatrix, this.balloonStrings.count);
      if (this.balloonStrings.instanceColor) uploadUsed(this.balloonStrings.instanceColor, this.balloonStrings.count);
    }

    if (this.externalVisitors) {
      for (const [key, mesh] of this.visitorByKey) {
        const n = used.get(key) ?? 0;
        mesh.count = n;
        mesh.visible = n > 0;
        if (n > 0) {
          uploadUsed(mesh.instanceMatrix, mesh.count);
          if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
        }
      }
      return;
    }
    for (const [pose, meshes] of this.visitorMeshes) {
      const n = used.get(pose) ?? 0;
      for (const mesh of [meshes.body, meshes.head]) {
        mesh.count = n;
        mesh.visible = n > 0;
        if (n > 0) {
          uploadUsed(mesh.instanceMatrix, mesh.count);
          if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
        }
      }
    }
  }

  // ------------------------------------------------------------ walk camera (Zu Fuß)

  /** Eye-height pose (yaw 0 looks along −z). The first call switches the camera over. */
  setWalkPose(x: number, y: number, z: number, yaw: number, pitch: number, fovOverride?: number, roll = 0): void {
    const first = !this.walking;
    if (first) {
      this.flight = null;
      this.camera.near = 0.08;
      this.camera.clearViewOffset();
    }
    const wantFov = fovOverride ?? (this.camera.aspect < 0.8 ? 78 : 70);
    if (first || Math.abs(this.camera.fov - wantFov) > 0.05) {
      this.camera.fov = wantFov;
      this.camera.updateProjectionMatrix();
    }
    this.walking = { x, y, z, yaw, pitch, fov: fovOverride, roll };
    this.walkCamera();
  }

  endWalk(): void {
    if (!this.walking) return;
    this.walking = null;
    this.camera.near = 0.5;
    this.camera.up.set(0, 1, 0);
    this.resize(this.width, this.height);
  }

  get isWalking(): boolean {
    return this.walking !== null;
  }

  private walkCamera(): void {
    const w = this.walking;
    if (!w) return;
    const cp = Math.cos(w.pitch);
    this.camera.position.set(w.x, w.y, w.z);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(w.x - Math.sin(w.yaw) * cp, w.y + Math.sin(w.pitch), w.z - Math.cos(w.yaw) * cp);
    if (w.roll && Math.abs(w.roll) > 0.0005) {
      this.camera.rotateZ(w.roll);
    }
    this.camera.updateMatrixWorld();
    // The park level's detail and animal behaviour follow the walker.
    this.target.set(w.x, 0, w.z);
  }

  /**
   * What is under the crosshair / finger when walking: march the view ray and return the first park
   * tile whose object is taller than the ray there (fence, stand, tree, coaster), else the ground tile.
   */
  pickWalk(clientX: number, clientY: number, reach = 20): { tile: number; board: boolean } {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    this.camera.updateMatrixWorld();
    if (this.noticeBoard.visible) {
      const hit = this.ray.intersectObject(this.noticeBoard, false)[0];
      if (hit && hit.distance <= reach) return { tile: this.boardAt?.tile ?? -1, board: true };
    }
    const o = this.ray.ray.origin;
    const d = this.ray.ray.direction;
    const height = (code: number): number => (code === TILE.habitat ? 2.4 : code === TILE.coaster ? 14 : code === TILE.tree ? 5.5 : code === TILE.grass || code === TILE.path || code === TILE.entrance || code === TILE.flowers ? 0.05 : 2.9);
    for (let t = 0.3; t <= reach; t += 0.15) {
      const x = o.x + d.x * t;
      const y = o.y + d.y * t;
      const z = o.z + d.z * t;
      const tx = Math.floor((x + PARK_HALF) / PARK_TILE);
      const ty = Math.floor((z + PARK_HALF) / PARK_TILE);
      if (tx < 0 || ty < 0 || tx >= PARK_SIZE || ty >= PARK_SIZE) return { tile: -1, board: false };
      const code = this.grid[parkIndex(tx, ty)];
      if (y <= height(code)) return { tile: parkIndex(tx, ty), board: false };
      if (y < 0) break;
    }
    return { tile: -1, board: false };
  }

  /** Is the click on the notice board? (orbit camera) */
  pickBoard(clientX: number, clientY: number): boolean {
    if (!this.noticeBoard.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.intersectObject(this.noticeBoard, false).length > 0;
  }

  /** The occupancy grid (what stands where) and the coaster support posts, for walking collision. */
  get walkGrid(): { grid: Uint8Array; posts: { x: number; z: number }[] } {
    return { grid: this.grid, posts: [...this.coasters.posts, ...this.staff.posts] };
  }

  /** Something solid for a bike at this place: stands, toilets, trunks, enclosures, coaster posts. `crown`: whole tree tops, for cameras. */
  solidAt(x: number, z: number, crown = false): boolean {
    const half = (PARK_SIZE * PARK_TILE) / 2;
    const tx = Math.floor((x + half) / PARK_TILE);
    const ty = Math.floor((z + half) / PARK_TILE);
    if (tx < 0 || ty < 0 || tx >= PARK_SIZE || ty >= PARK_SIZE) return !crown;
    const code = this.grid[parkIndex(tx, ty)];
    if (code === TILE.food || code === TILE.drink || code === TILE.souvenir || code === TILE.toilet) return true;
    if (!crown && (code === TILE.habitat || code === TILE.board)) return true;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (tx + dx < 0 || ty + dy < 0 || tx + dx >= PARK_SIZE || ty + dy >= PARK_SIZE) continue;
        const tile = parkIndex(tx + dx, ty + dy);
        const wild = this.wildSpots.get(tile);
        const at = wild ?? (this.grid[tile] === TILE.tree ? tileWorld(tile) : null);
        if (at && Math.hypot(at.x - x, at.z - z) < (crown ? 2 * (wild?.size ?? 0.9) : 0.55)) return true;
      }
    }
    return !crown && this.coasters.posts.some((post) => Math.abs(post.x - x) < 0.45 && Math.abs(post.z - z) < 0.45);
  }

  /** Place the board on its reserved tile (older parks that built there already get the first free tile nearby). */
  private placeBoard(park: { entrance: number }): void {
    const entrance = park.entrance;
    this.boardAt = null;
    this.noticeBoard.visible = false;
    this.entranceFlagAnchors = [];
    if (entrance < 0) return;
    {
      const eAt = tileWorld(entrance);
      const { x: ex, y: ey } = parkXY(entrance);
      const sx = (ey === 0 || ey === PARK_SIZE - 1) ? 1 : 0;
      const sy = (ex === 0 || ex === PARK_SIZE - 1) ? 1 : 0;
      this.entranceFlagAnchors.push(
        { x: eAt.x - sx * 1.42, y: 5.02, z: eAt.z - sy * 1.42, phase: 0.2, color: 0xf5b83a },
        { x: eAt.x + sx * 1.42, y: 5.02, z: eAt.z + sy * 1.42, phase: 1.9, color: 0x2f9c9c },
      );
    }
    const { x, y } = parkXY(entrance);
    // Inward direction (from the edge) and the sideways direction along the edge.
    const ix = x === 0 ? 1 : x === PARK_SIZE - 1 ? -1 : 0;
    const iy = y === 0 ? 1 : y === PARK_SIZE - 1 ? -1 : 0;
    const sx = iy !== 0 ? 1 : 0;
    const sy = ix !== 0 ? 1 : 0;
    const reserved = boardTile(park);
    const candidates: [number, number][] = [[2, 1], [1, 2], [-1, 2], [1, 1], [-1, 1], [-2, 1]];
    for (const [side, depth] of candidates) {
      const tx = x + ix * depth + sx * side;
      const ty = y + iy * depth + sy * side;
      if (tx < 0 || ty < 0 || tx >= PARK_SIZE || ty >= PARK_SIZE) continue;
      const tile = parkIndex(tx, ty);
      const legacy = this.grid[tile] === TILE.grass && !(reserved >= 0 && this.grid[reserved] === TILE.board);
      if (this.grid[tile] !== TILE.board && !legacy) continue;
      const at = tileWorld(tile);
      // Faces the gate side (outward), tilted a little toward the path.
      const facing = Math.atan2(-ix, -iy) + Math.sign(side) * 0.35;
      this.noticeBoard.position.set(at.x, 0, at.z);
      this.noticeBoard.rotation.set(0, facing, 0);
      this.noticeBoard.visible = true;
      this.boardAt = { tile, x: at.x, z: at.z };
      return;
    }
  }

  // ------------------------------------------------------------ ride camera

  /** Sit in a seat of a running coaster. False when its train is not running. */
  startRide(id: number, seat = 0): boolean {
    if (!this.coasters.running(id)) return false;
    this.flight = null;
    this.riding = { id, seat: Math.max(0, Math.floor(seat)), started: this.time };
    this.rideCam = 0;
    this.feel.reset();
    this.photo = null;
    this.rideBlend = 1;
    this.rideAimReady = false;
    this.coasters.riding = id;
    this.coasters.ridingSeat = this.riding.seat;
    this.camera.near = 0.06;
    this.camera.fov = this.camera.aspect < 0.8 ? 80 : 68;
    this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    const pose = this.coasters.pose(id, this.riding.seat);
    if (pose) {
      this.camera.position.copy(pose.position);
      this.rideLook.lookAt(pose.position, pose.position.clone().add(pose.forward), pose.up);
      this.camera.quaternion.setFromRotationMatrix(this.rideLook);
      this.rideSeat.copy(this.camera.quaternion);
    }
    return true;
  }

  stopRide(): void {
    if (!this.riding) return;
    this.riding = null;
    this.coasters.riding = -1;
    this.coasters.ridingSeat = -1;
    this.camera.near = 0.5;
    this.camera.up.set(0, 1, 0);
    this.resize(this.width, this.height);
  }

  get ridingId(): number {
    return this.riding?.id ?? -1;
  }

  get ridingSeat(): number {
    return this.riding?.seat ?? -1;
  }

  get speedKmh(): number {
    return this.rideKmh;
  }

  /** Names of the ride cameras (German, for the on-screen label). */
  static readonly RIDE_CAMS = ["Im Sitz", "Verfolgung", "Seitenansicht", "Übersicht", "Streckenrand"] as const;

  get rideCamIndex(): number {
    return this.rideCam;
  }

  /** Cycles to the next ride camera (the trackside one is skipped when the layout has no clear spot). */
  cycleRideCam(step = 1): number {
    const count = ParkScene.RIDE_CAMS.length;
    let next = this.rideCam;
    for (let tries = 0; tries < count; tries += 1) {
      next = (next + step + count) % count;
      if (next !== 4 || (this.riding && this.coasters.trackside(this.riding.id))) break;
    }
    this.setRideCam(next);
    return this.rideCam;
  }

  setRideCam(index: number): void {
    if (!this.riding || index === this.rideCam) return;
    this.rideFrom.position.copy(this.camera.position);
    this.rideFrom.quaternion.copy(this.camera.quaternion);
    this.rideFrom.fov = this.camera.fov;
    this.rideCam = index;
    this.rideBlend = 0;
    this.rideAimReady = false;
    // Only the seat camera hides the local body / front NPC riders (it sits where they are).
    this.coasters.riding = index === 0 ? this.riding.id : -1;
    this.coasters.ridingSeat = index === 0 ? this.riding.seat : -1;
    this.camera.near = index === 0 ? 0.06 : 0.12;
    this.camera.updateProjectionMatrix();
  }

  private rideFov(): number {
    const tall = this.camera.aspect < 0.8;
    return [tall ? 80 : 68, tall ? 70 : 58, tall ? 70 : 58, tall ? 64 : 52, tall ? 56 : 44][this.rideCam];
  }

  /** Test hook: the camera pose (restoring after a ride). */
  cameraPose(): number[] {
    const { x, y, z } = this.camera.position;
    return [x, y, z, this.camera.fov, this.camera.near].map((v) => Math.round(v * 100) / 100);
  }

  /** Test hook: where the ride camera is and how far from rails, posts and the ground. */
  rideCamState(): { preset: number; name: string; x: number; y: number; z: number; track: number; post: number; blend: number; fov: number } | null {
    if (!this.riding) return null;
    const room = this.coasters.clearance(this.riding.id, this.camera.position);
    const { x, y, z } = this.camera.position;
    return { preset: this.rideCam, name: ParkScene.RIDE_CAMS[this.rideCam], x, y, z, track: room.track, post: room.post, blend: this.rideBlend, fov: this.camera.fov };
  }

  private rideCamera(dt: number): void {
    const id = this.riding!.id;
    const pose = this.coasters.pose(id, this.riding!.seat);
    if (!pose) {
      this.stopRide();
      this.placeCamera();
      return;
    }
    this.rideKmh = pose.kmh;
    this.feel.step(dt, pose.forward, pose.up, pose.kmh);
    const preset = this.rideCam;
    // Look slightly ahead along the track, roll with it; smooth so joints don't jerk.
    if (preset === 0) {
      this.rideLook.lookAt(pose.position, pose.position.clone().add(pose.forward), pose.up);
      this.rideQuat.setFromRotationMatrix(this.rideLook);
      this.rideFocus.copy(pose.position).addScaledVector(pose.forward, 8);
      if (this.rideBlend >= 1) {
        this.camera.position.copy(pose.position);
        this.rideSeat.slerp(this.rideQuat, 1 - Math.exp(-dt * 30));
        this.camera.quaternion.copy(this.rideSeat);
        this.feel.apply(this.camera.position, this.camera.quaternion, pose.forward, pose.up, pose.kmh);
        this.camera.fov += (this.rideFov() + RideFeel.wide(pose.kmh) - this.camera.fov) * (1 - Math.exp(-dt * 8));
        this.camera.updateProjectionMatrix();
        this.camera.updateMatrixWorld();
        return;
      }
      this.rideSeat.copy(this.rideQuat);
      this.blendRide(dt, pose.position, this.rideQuat);
      return;
    }
    const front = this.coasters.frame(id, -0.45);
    const middle = this.coasters.frame(id, -2.1);
    if (!front || !middle) return;
    const wish = this.tmpRideWish.set(0, 0, 0);
    const aim = this.tmpRideAim.set(0, 0, 0);
    let follow = 8;
    let aimRate = 12;
    if (preset === 1) {
      // Chase: behind the train along its recent direction of travel (not along the rails, which curl up
      // in a loop), a little above, looking at the front of the train.
      const back = this.coasters.frame(id, -0.45 - 3.4 - 5);
      const chord = front.position.clone().sub((back ?? front).position).setY(0);
      if (chord.lengthSq() < 1e-4) chord.copy(front.forward).setY(0);
      if (chord.lengthSq() < 1e-4) chord.set(0, 0, 1);
      chord.normalize();
      wish.copy(front.position).addScaledVector(chord, -7.2);
      wish.y += 2.7;
      aim.copy(front.position).addScaledVector(front.forward, 0.8);
      aim.y += 0.3;
      follow = 6;
    } else if (preset === 2) {
      // Side: alongside the middle of the train, at rail height plus a little, looking across at it.
      const lateral = front.forward.clone().cross(front.up).normalize();
      wish.copy(middle.position).addScaledVector(lateral, 6);
      wish.y += 1.6;
      aim.copy(middle.position).addScaledVector(front.forward, 0.6);
      aim.y += 0.35;
      follow = 7;
    } else if (preset === 3) {
      // Helicopter: high above the whole layout, drifting after the train.
      const flat = front.forward.clone().setY(0);
      if (flat.lengthSq() < 1e-4) flat.set(0, 0, 1);
      flat.normalize();
      wish.copy(middle.position).addScaledVector(flat, -3.2);
      wish.y = Math.max(this.coasters.topY(id) + 6.5, 12);
      aim.copy(middle.position);
      follow = 2.4;
      aimRate = 5;
    } else {
      const spot = this.coasters.trackside(id);
      if (!spot) {
        this.setRideCam(0);
        return;
      }
      wish.copy(spot.position);
      aim.copy(front.position).addScaledVector(front.forward, 0.8);
      follow = 100;
      aimRate = 6;
    }
    wish.y = Math.max(wish.y, 0.8);
    if (preset !== 4) this.coasters.keepClear(id, wish, 2.2);
    if (!this.rideAimReady) {
      this.rideSmooth.copy(wish);
      this.rideAim.copy(aim);
      this.rideAimReady = true;
    } else {
      this.rideSmooth.lerp(wish, 1 - Math.exp(-dt * follow));
      this.rideAim.lerp(aim, 1 - Math.exp(-dt * aimRate));
    }
    if (preset !== 4) this.coasters.keepClear(id, this.rideSmooth, 1.6);
    this.rideSmooth.y = Math.max(this.rideSmooth.y, 0.8);
    const dir = this.rideAim.clone().sub(this.rideSmooth);
    const up = Math.abs(dir.normalize().dot(this.rideUp)) > 0.94 ? front.up : this.rideUp;
    this.rideLook.lookAt(this.rideSmooth, this.rideAim, up);
    this.rideQuat.setFromRotationMatrix(this.rideLook);
    this.rideFocus.copy(this.rideAim);
    if (this.rideBlend >= 1) {
      this.camera.position.copy(this.rideSmooth);
      this.camera.quaternion.copy(this.rideQuat);
      this.camera.fov += (this.rideFov() - this.camera.fov) * (1 - Math.exp(-dt * 8));
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      return;
    }
    this.blendRide(dt, this.rideSmooth, this.rideQuat);
  }

  /** Smooth hand-over from the previous preset's last pose to the new target. */
  private blendRide(dt: number, position: THREE.Vector3, quaternion: THREE.Quaternion): void {
    this.rideBlend = Math.min(1, this.rideBlend + dt / 0.85);
    const t = this.rideBlend * this.rideBlend * (3 - 2 * this.rideBlend);
    this.camera.position.copy(this.rideFrom.position).lerp(position, t);
    this.camera.quaternion.copy(this.rideFrom.quaternion).slerp(quaternion, t);
    this.camera.fov = this.rideFrom.fov + (this.rideFov() - this.rideFrom.fov) * t;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Counts for tests and the perf check. */
  stats(): { walkers: number; drawCalls: number; triangles: number; grass: number; paths: number; habitatGrass: number; habitatMeshes: number; coasters: ReturnType<CoasterLayer["stats"]> } {
    return {
      coasters: this.coasters.stats(),
      habitatGrass: this.dressing.stats().grass,
      habitatMeshes: this.dressing.meshes(),
      walkers: this.crowd.walkers.filter((walker) => walker.state !== "gone").length,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      grass: this.grass.count,
      paths: this.paths.count,
    };
  }


  /**
   * Park light follows the city's clock and weather. Night is only slightly darker and stays
   * readable; evening is a soft gold, not a gloomy filter. The usual concept-art look is the noon baseline.
   */
  private applyClimate(climate: Climate): void {
    const key = `${climate.clock}:${climate.weather}${climate.snowing ? "s" : ""}:${climate.daylight.toFixed(3)}`;
    if (key === this.lookKey) return;
    this.lookKey = key;
    const night = nightAmount(climate.hour);
    const gold = goldenAmount(climate.hour);
    const elev = sunElevation(climate.hour);
    const rainy = (climate.weather === "rain" && !climate.snowing);
    const cloudy = climate.weather === "cloud" || rainy;
    this.rainy = rainy;
    this.crowd.setRain(rainy);
    // 0.137: a real night (same clock as the city) — dark blue, moonlit, silhouettes stay readable; lanterns do the rest.
    const shade = Math.max(0.3, Math.min(1, 0.3 + 0.7 * ((climate.daylight - 0.14) / 0.86)));
    const wet = rainy ? 0.78 : cloudy ? 0.9 : 1;

    const bg = this.bgColor
      .setHex(0xdce8ea)
      .lerp(this.tmpColorA.setHex(0xf7c4a4), Math.min(1, gold * 1.15) * (1 - night))
      .lerp(this.tmpColorB.setHex(0x22336c), night * 0.96);
    if (rainy) bg.lerp(this.tmpColorA.setHex(0x7c9cb8), 0.48 * (1 - night * 0.8));
    this.scene.background = bg;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(bg).lerp(this.tmpColorA.setHex(rainy ? 0x8eaac2 : 0xd8e6e2), 0.25 * (1 - night)).lerp(this.tmpColorA.setHex(0xbfe0f2), rainy ? 0 : 0.8 * (1 - night) * (1 - gold));
    // Himmelskuppel: Horizont in Nebelfarbe, nach oben dunkler.
    const u = this.sky.material.uniforms;
    u.uHorizon!.value.copy(fog.color);
    u.uDay!.value = rainy ? 0 : (1 - night) * (1 - gold);
        u.uZenith!.value.copy(bg).multiplyScalar(0.55 + 0.1 * (1 - night)).lerp(this.tmpColorA.setHex(rainy ? 0x587a9e : 0x3282c8), 0.6 * (1 - night) * (1 - gold * 0.6));
    u.uNight!.value = night;
    u.uGolden!.value = gold * (rainy ? 0.35 : 1);
    u.uGlow!.value = rainy ? 0.1 : 0.4;
    u.uSunDir!.value.set(Math.sin(0.55), 0.2 + elev * 0.8, Math.cos(0.55)).normalize();
    u.uMoonDir!.value.set(-0.45, 0.55, -0.7).normalize();
    fog.near = rainy ? 110 : 140;
    fog.far = rainy ? 260 : 320;

    this.hemi.color
      .setHex(rainy ? 0xd2e2f2 : 0xfff6ea)
      .lerp(this.tmpColorA.setHex(0xffe0d2), gold * 0.8 * (1 - night))
      .lerp(this.tmpColorB.setHex(0x93abec), night);
    this.hemi.groundColor.setHex(rainy ? 0x4c5e5a : 0x8a7f5e).lerp(this.tmpColorA.setHex(0x3a4a70), night);
    this.hemi.intensity = 1.85 * shade * (rainy ? 0.9 : 1) + night * 0.42 + gold * 0.35 * (1 - night);

    this.sun.color
      .setHex(rainy ? 0xc8dcf0 : 0xffecc8)
      .lerp(this.tmpColorA.setHex(0xffbd84), gold * 0.9 * (1 - night))
      .lerp(this.tmpColorB.setHex(0xa8bef2), night);
    this.sun.intensity = 3.0 * shade * wet * (0.92 + elev * 0.08) + night * 0.2;
    const heading = 0.55;
    const height = 22 + elev * 42 - gold * 12;
    const ring = 36 + (1 - elev) * 22;
    this.sun.position.set(Math.sin(heading) * ring, height, Math.cos(heading) * ring);
    this.sun.castShadow = !this.low && night < 0.85;
    this.rain.visible = rainy;
    // 0.181: warmer golden hour, and nights stay a touch brighter so paths & visitors remain readable.
    this.renderer.toneMappingExposure = 1.02 + gold * 0.05 - night * 0.04;
  }

  private stepRain(dt: number): void {
    if (!this.rain.visible) return;
    this.rain.position.set(this.target.x, 0, this.target.z);
    const speed = 28 * dt;
    for (let i = 0; i < 700; i += 1) {
      const o = i * 6;
      const drop = speed * (0.75 + (i % 5) * 0.1);
      let rx = this.rainPositions[o] + drop * 0.22;
      let ry = this.rainPositions[o + 1] - drop;
      let rz = this.rainPositions[o + 2] + drop * 0.14;
      if (ry < 0) {
        ry = 12 + Math.random() * 18;
        rx = (Math.random() - 0.5) * 90;
        rz = (Math.random() - 0.5) * 90;
      }
      const len = 1.15 + (i % 4) * 0.22;
      this.rainPositions[o] = rx;
      this.rainPositions[o + 1] = ry;
      this.rainPositions[o + 2] = rz;
      this.rainPositions[o + 3] = rx + len * 0.22;
      this.rainPositions[o + 4] = ry - len;
      this.rainPositions[o + 5] = rz + len * 0.14;
    }
    const attr = this.rain.geometry.getAttribute("position") as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  dispose(): void {
    // Free the WebGL context & owned GPU buffers right away: every visit makes a fresh canvas,
    // and leaked contexts or buffers push the browser over its limit.
    this.rain.geometry.dispose();
    (this.rain.material as THREE.LineBasicMaterial).dispose();
    this.buildGrid.geometry.dispose();
    (this.buildGrid.material as THREE.Material).dispose();
    this.spotMark.geometry.dispose();
    (this.spotMark.material as THREE.Material).dispose();
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    this.guestRing.geometry.dispose();
    (this.guestRing.material as THREE.Material).dispose();
    this.planters.dispose();
    this.natureLod.dispose();
    if (this.fountainSpray) {
      this.fountainSpray.geometry.dispose();
      this.fountainSprayMat?.dispose();
    }
    this.rideSigns.dispose();
    this.balloons.geometry.dispose();
    (this.balloons.material as THREE.Material).dispose();
    this.balloons.dispose();
    this.balloonStrings.geometry.dispose();
    (this.balloonStrings.material as THREE.Material).dispose();
    this.balloonStrings.dispose();
    this.snacks.geometry.dispose();
    (this.snacks.material as THREE.Material).dispose();
    this.snacks.dispose();
    this.nightLights.dispose();
    this.zoo.dispose();
    this.fx.dispose();
    this.dressing.dispose();
    this.coasters.dispose();
    this.flats.dispose();
    this.pitbikes.dispose();
    this.staff.dispose();
    this.care.dispose();
    this.scene.remove(this.brawls.group);
    this.brawls.dispose();
    this.scene.remove(this.brawlFight.group);
    this.brawlFight.dispose();
    for (const texture of this.glyphs.values()) texture.dispose();
    this.glyphs.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** 0.143: readable header plaque for the Feedback-Tafel, drawn once into a canvas texture. */
function feedbackPlaque(): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f2b33d";
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = "#5b4c58";
    ctx.fillRect(6, 6, 500, 84);
    ctx.fillStyle = "#f3e9d2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '52px "CL Sign", "Bungee", "Arial Black", sans-serif';
    ctx.fillText("FEEDBACK BOARD", 256, 52, 480);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.29), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  mesh.position.set(0, 1.74, 0.11);
  // Fonts may still be loading on first draw: redraw once they are ready.
  document.fonts?.ready.then(() => {
    if (!ctx) return;
    ctx.fillStyle = "#5b4c58";
    ctx.fillRect(6, 6, 500, 84);
    ctx.fillStyle = "#f3e9d2";
    ctx.fillText("FEEDBACK BOARD", 256, 52, 480);
    texture.needsUpdate = true;
  }).catch(() => undefined);
  return mesh;
}
