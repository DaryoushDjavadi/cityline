/** 0.207: Dynamic 3D Ski Resort Layer — animated Sessellift with real resident riders, piste poles, active Schneekanone snow-mist plumes, alpine staff, and multiplayer remote snowboarders. */

import { buildBoardModel } from "./boardModel.ts";
import * as THREE from "three";
import { snowBalance } from "./look.ts";
import { buildBinding, buildGoggles } from "./riderGear.ts";
import { disposeObject3D } from "./dispose3d.ts";
import {
  CELL_SIZE,
  ServiceKind,
  activeSnowCannonSprays,
  cellCoords,
  cellToWorld,
  cityBuildingRot,
  cityRotYaw,
  citySnowDepth,
  snowSeasonOf,
  computeSkiRunRoute,
  liftRuns,
  type SkiRunRoute,
  liftLight,
  liftModelOf,
  summitRestaurantOf,
  liftQueueInfo,
  pisteDownYaw,
  pisteNear,
  pistePoint,
  padHeight,
  skiSpanRoute,
  collectFunparkObstacles,
  isFunparkService,
  isSnowCannonActive,
  localSnowDepthMeters,
  sampleLiveTerrainHeight,
  withStillTerrain,
  SNOW_KITS,
  type CityState,
  type LiftModel,
  type SnowKit,
} from "../../../shared/src/index.ts";
import { compose, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";
import { Sculptor, pillow, strand } from "./figureShapes.ts";
import { PisteLayer } from "./skiPiste.ts";
import { GUEST_LOOKS, SkiCrowds, type Guest, type LiftPlace } from "./skiGuests.ts";
import { PisteLights } from "./pisteLights.ts";
import { SnowPlumes } from "./snowPlume.ts";
import { CANNON_MOUTH, PISTE_HALF } from "./skiShapes.ts";
import { CABIN_PAINTS, CHAIR_PAINT, RIDER_SPOTS, RopeLine, TRAM_RESTAURANT, bakeFigure, chairFrameParts, chairPaintParts, liftPaint, nameBoards, cellTaken, friendSeats, playerSeat, stationParts } from "./skiLiftModels.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { LIFT_BOARD_Y, LIFT_BOARD_Z, LIFT_SEAT, RiderAnimator, poseSitting, type RiderRigOptions } from "./riderRig.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";

/** Build a deterministic winter resident AvatarConfig with winter jacket & beanie/scarf. */
export function makeWinterAvatarConfig(seed: number): AvatarConfig {
  const s = Math.abs(seed | 0);
  const hairStyles: AvatarConfig["hairStyle"][] = ["short", "quiff", "sidepart", "bob", "ponytail", "curly"];
  const expressions: AvatarConfig["expression"][] = ["friendly", "grin", "cool"];
  const accessories: AvatarConfig["accessory"][] = ["beanie", "beanie", "scarf", "sunglasses"];
  return {
    skin: s % 5,
    hairStyle: hairStyles[s % hairStyles.length]!,
    hairColor: (s * 3) % 6,
    expression: expressions[s % expressions.length]!,
    facialDetail: "none",
    shirtStyle: "jacket",
    shirtColor: (s * 5 + 1) % 8,
    pantsColor: (s * 2) % 5,
    accessory: accessories[s % accessories.length]!,
    backdrop: 0,
    bottomStyle: "jeans",
    shoeStyle: "boots",
    build: "normal",
    height: "medium",
  };
}

/** Rider scale and stance on the snowboard built by addWinterGearToRig. */
export const SNOW_RIDER_SCALE = 1.38;
export const SNOW_RIDER: RiderRigOptions = { front: -1, footY: 0.07, stance: 0.31, scale: SNOW_RIDER_SCALE };
const SKI_RIDER: RiderRigOptions = { front: -1, footY: 0.055, stance: 0.115, scale: SNOW_RIDER_SCALE, skis: true };
export const snowRider = (kit: SnowKit): RiderRigOptions => (kit.kind === "board" ? SNOW_RIDER : SKI_RIDER);
/** How the figure stands on it: sideways on a board, facing the tips on skis. */
export function standOnKit(rig: THREE.Object3D, gear: THREE.Object3D | null): void {
  rig.rotation.set(0, gear?.userData.skis ? 0 : Math.PI * 0.5, 0);
  rig.position.set(0, 0.06, 0);
  gear?.position.set(0, 0, 0);
  gear?.rotation.set(0, 0, 0);
}

/** A pair of skis or snowblades along +Z, left one first. */
export function buildSkis(kit: SnowKit, accentColor: number): THREE.Group {
  const pair = new THREE.Group();
  const short = kit.kind === "blades";
  pair.userData.skis = [-1, 1].map((side) => {
    const ski = new THREE.Group();
    const deck = buildBoardModel({
      length: kit.length, width: kit.width, thickness: 0.03, rocker: short ? 0.08 : 0.13, flat: 1, sidecut: kit.id === "racer" ? 0.2 : 0.14, print: "peaks",
      colors: { base: "#f4e7c9", a: "#" + accentColor.toString(16).padStart(6, "0"), b: "#f2b33d", ink: "#1b2024" },
    });
    deck.position.y = 0.036;
    ski.add(deck);
    const s = new Sculptor(ski);
    s.add(pillow(0.085, 0.035, 0.36, 0.4, 14), 0x3a343d, { at: [0, 0.076, 0.02] });
    s.add(pillow(0.1, 0.06, 0.07, 0.5, 14), accentColor, { at: [0, 0.1, 0.17] });
    s.add(pillow(0.1, 0.1, 0.06, 0.5, 14), accentColor, { at: [0, 0.12, -0.12] });
    s.close();
    ski.position.x = side * SKI_RIDER.stance;
    pair.add(ski);
    return ski;
  });
  return pair;
}

/** Ski pole hanging down from the grip. */
function buildPole(accentColor: number): THREE.Group {
  const pole = new THREE.Group();
  const s = new Sculptor(pole);
  s.add(strand([[0, 0.05, 0], [0, -0.06, 0]], [0.018, 0.016], { seg: 8, rows: 3 }), 0x3a343d);
  s.add(strand([[0, -0.05, 0], [0, -0.5, 0], [0, -0.9, 0]], [0.0095, 0.0085, 0.005], { seg: 7, rows: 4 }), accentColor);
  s.add(pillow(0.085, 0.014, 0.085, 1, 12), 0xf4e7c9, { at: [0, -0.82, 0] });
  s.close();
  return pole;
}

/** Board or skis of a kit; skiers get their poles into the hands. */
export function buildSnowGear(kit: SnowKit, accentColor: number, rig?: THREE.Group): THREE.Group {
  if (kit.kind === "board") return buildSnowboard(accentColor, kit);
  if (rig && kit.kind === "ski") {
    rig.userData.poles = ["leftHand", "rightHand"].flatMap((name) => {
      const hand = rig.userData[name] as THREE.Object3D | undefined;
      if (!hand) return [];
      const pole = buildPole(accentColor);
      hand.add(pole);
      return [pole];
    });
  }
  const skis = buildSkis(kit, accentColor);
  if (rig) rig.userData.skis = skis.userData.skis;
  return skis;
}

/** Snowboard along +Z with both bindings. */
export function buildSnowboard(accentColor: number, kit = SNOW_KITS[0]!): THREE.Group {
  const boardGroup = new THREE.Group();
  // Twin-tip along +Z with side cut and turned-up nose and tail (rider stands sideways)
  const deck = buildBoardModel({
    length: kit.length, width: kit.width, thickness: 0.035, rocker: 0.17, flat: 1, sidecut: 0.13, print: "peaks",
    colors: { base: "#f4e7c9", a: "#" + accentColor.toString(16).padStart(6, "0"), b: "#f2b33d", ink: "#1b2024" },
  });
  deck.position.y = 0.036;
  boardGroup.add(deck);
  for (const dir of [-1, 1]) {
    const binding = buildBinding(0x3a343d, false);
    binding.position.set(0, 0.056, dir * 0.32);
    binding.rotation.y = -dir * 0.2;
    boardGroup.add(binding);
  }
  return boardGroup;
}

/** Attach 3D ski goggles & optional winter helmet band directly onto a buildAvatarRig character. */
export function addWinterGearToRig(rig: THREE.Group, accentColor = 0xd9452c, kit: SnowKit | null = null): THREE.Group {
  const goggles = buildGoggles(accentColor === 0xd9452c ? 0xf2952b : 0x4fb8dc, accentColor);
  const head = rig.userData.head as THREE.Group | undefined;
  if (head) {
    head.add(goggles);
  } else {
    goggles.position.set(0, 1.396, 0);
    rig.add(goggles);
  }

  if (kit) {
    const boardGroup = buildSnowGear(kit, accentColor, rig);
    standOnKit(rig, boardGroup);

    const wrapper = new THREE.Group();
    wrapper.add(boardGroup, rig);
    return wrapper;
  }

  return rig;
}

interface LiftVisual {
  cell: number;
  model: LiftModel;
  line: RopeLine;
  /** Colour the player chose, null = as built. */
  paint: number | null;
  /** First slot of this lift in the shared chair mesh of its model. */
  first: number;
  chairs: number;
  /** Travelled distance of the rope. */
  run: number;
}

/** Distance between two chairs per lift model. */
const CHAIR_GAP = [20, 24, 32, 14, 0];
/** Places per look for guests on chairs and on the snow. */
const SEAT_ROOM = 96;
const STAND_ROOM = 128;
/** Most places a waiting line has. */
const LINE_MAX = 12;

/** Create a crisp Schwarzwald-style red/white reflective snow-depth pole texture (25 cm bands up to 2.5 m). */
function makeSnowPoleTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  // 10 bands of 25 cm each = 2.5 m total
  const bands = 10;
  const bh = c.height / bands;
  for (let i = 0; i < bands; i += 1) {
    const y = c.height - (i + 1) * bh;
    ctx.fillStyle = i % 2 === 0 ? "#d93426" : "#f7f9fb";
    ctx.fillRect(0, y, c.width, bh + 1);
    // Crisp dark tick at each 25cm edge
    ctx.fillStyle = "#162026";
    ctx.fillRect(0, y, c.width, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Small high-contrast meter plate ("1m" / "2m") mounted on Schwarzwald snow-depth poles. */
/** Readable from the front and from behind. */
function bothSides(front: THREE.BufferGeometry): THREE.BufferGeometry {
  const back = front.clone().rotateY(Math.PI);
  const count = front.getAttribute("position").count;
  const geo = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "uv"]) {
    const [a, b] = [front.getAttribute(name), back.getAttribute(name)];
    geo.setAttribute(name, new THREE.Float32BufferAttribute([...a.array, ...b.array], a.itemSize));
  }
  const index = [...front.getIndex()!.array];
  geo.setIndex([...index, ...index.map((i) => i + count)]);
  front.dispose();
  back.dispose();
  return geo;
}

function makeMeterPlateTexture(label: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 36;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#f7f9fb";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = "#d93426";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
  ctx.fillStyle = "#162026";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, c.width / 2, c.height / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** The guests of the lifts: the same person waits, sits on the chair and comes down. Every other one is a skier. */
const GUESTS = [
  { seed: 2, accent: 0xd9482c, kit: 0 }, { seed: 5, accent: 0x2f9c9c, kit: 2 }, { seed: 16, accent: 0xf5b83a, kit: 0 },
  { seed: 27, accent: 0x3b6fb6, kit: 3 }, { seed: 13, accent: 0xe9e2d0, kit: 1 }, { seed: 38, accent: 0xd9482c, kit: 2 },
] as const;

const riderShapes: THREE.BufferGeometry[] = [];

/** Seated guest with goggles and board or skis; the looks are built once and shared by all lifts. */
function liftRider(look: number): THREE.BufferGeometry {
  riderShapes[look] ??= (() => {
    const { seed, accent, kit: id } = GUESTS[look]!;
    const kit = SNOW_KITS[id]!;
    const rider = buildAvatarRig(makeWinterAvatarConfig(seed), { articulated: true, detail: 0.35 });
    poseSitting(rider, LIFT_SEAT);
    addWinterGearToRig(rider, accent);
    rider.scale.setScalar(0.86);
    const onBoard = kit.kind === "board";
    const board = onBoard ? buildSnowboard(accent, kit) : buildSkis(kit, accent);
    for (const [i, ski] of ((board.userData.skis as THREE.Object3D[] | undefined) ?? []).entries()) ski.position.x = (i === 0 ? -1 : 1) * (LIFT_SEAT.foot[0] / 0.74);
    board.scale.setScalar(0.74);
    board.position.set(0, LIFT_BOARD_Y, LIFT_BOARD_Z);
    board.rotation.y = onBoard ? Math.PI * 0.5 : 0;
    rider.add(board);
    const shape = bakeFigure(rider);
    disposeObject3D(rider);
    return shape;
  })();
  return riderShapes[look]!;
}

const pisteShapes: THREE.BufferGeometry[] = [];

/** Snowboarder or skier in riding stance for the groomed run, built once per look. */
function pisteRider(look: number): THREE.BufferGeometry {
  pisteShapes[look] ??= (() => {
    const { seed, accent, kit: id } = GUESTS[look]!;
    const rig = buildAvatarRig(makeWinterAvatarConfig(seed), { articulated: true, detail: 0.35 });
    const kit = SNOW_KITS[id]!;
    const rider = addWinterGearToRig(rig, accent, kit);
    rider.scale.setScalar(SNOW_RIDER_SCALE * 0.9);
    const pose = new RiderAnimator(rig, snowRider(kit));
    const lean = kit.kind === "board" ? (look % 4 ? -0.35 : 0.35) : 0;
    for (let i = 0; i < 40; i += 1) pose.update(1 / 30, { mode: "ride", boardY: 0, lean, roll: 0, speed: 0.6, airborne: false, airTime: 0, spinRate: 0, flip: 0, grab: "none", grinding: false });
    const shape = bakeFigure(rider);
    disposeObject3D(rider);
    return shape;
  })();
  return pisteShapes[look]!;
}

const queueShapes: THREE.BufferGeometry[] = [];

/** Skier or snowboarder standing in line, built once per look (resident model with winter gear). */
function queueGuest(look: number): THREE.BufferGeometry {
  queueShapes[look] ??= (() => {
    const { seed, accent, kit: id } = GUESTS[look]!;
    const rig = buildAvatarRig(makeWinterAvatarConfig(seed), { articulated: true, detail: 0.35 });
    const rider = addWinterGearToRig(rig, accent, SNOW_KITS[id]!);
    rider.scale.setScalar(SNOW_RIDER_SCALE * 0.9);
    standOnKit(rig, rider.children.find((c) => c !== rig) ?? null);
    const shape = bakeFigure(rider);
    disposeObject3D(rider);
    return shape;
  })();
  return queueShapes[look]!;
}

/** Guest sitting in the summit restaurant. */
function restaurantGuest(look: number): THREE.BufferGeometry {
  const rig = buildAvatarRig(makeWinterAvatarConfig(look * 13 + 9), { articulated: true, detail: 0.35 });
  poseSitting(rig, LIFT_SEAT);
  addWinterGearToRig(rig, look % 2 ? 0x2f9c9c : 0xd9482c);
  rig.scale.setScalar(1.25);
  const shape = bakeFigure(rig);
  disposeObject3D(rig);
  return shape;
}

type SnowPole = { x: number; y: number; z: number; yaw: number; plates: boolean };

export class SkiResortLayer {
  readonly group = new THREE.Group();
  private readonly liftsGroup = new THREE.Group();
  private readonly staffGroup = new THREE.Group();
  private readonly previewGroup = new THREE.Group();
  private readonly queues = new THREE.Group();
  private lastPreviewSig = "";

  private lifts: LiftVisual[] = [];
  private readonly chairGroup = new THREE.Group();
  private readonly chairMeshes = new Map<number, THREE.InstancedMesh>();
  private riderMeshes: THREE.InstancedMesh[] = [];
  private dragMeshes: THREE.InstancedMesh[] = [];
  private readonly crowds: SkiCrowds;
  private city: CityState | null = null;
  /** Lift attendants stand still at the boarding point. */
  private attendants: { look: number; m: THREE.Matrix4 }[] = [];
  private parkSignature = "";
  private readonly cabinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, color: 0xffffff });
  private readonly riderMatrix = new THREE.Matrix4();
  private readonly chairSpot = { x: 0, y: 0, z: 0, yaw: 0 };
  private readonly liftMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  private readonly ceilingGeo = new THREE.PlaneGeometry(TRAM_RESTAURANT.x1 - TRAM_RESTAURANT.x0 - 0.5, TRAM_RESTAURANT.z1 - TRAM_RESTAURANT.z0 - 0.5).rotateX(Math.PI / 2);
  private readonly ceilingMat = new THREE.MeshLambertMaterial({ color: 0xf1e6d2, emissive: 0xf1e6d2, emissiveIntensity: 0.55, side: THREE.DoubleSide });
  private readonly plumes = new SnowPlumes();
  private cannonsOn = 0;
  private readonly piste = new PisteLayer(pisteRider);
  private readonly lights = new PisteLights();
  private pisteSignature = "";
  /** Fields under the ropes and beside them: only what is built there changes towers and runs. */
  private corridor: number[] = [];
  private readonly dummy = new THREE.Object3D();

  /** Was wovon abhängt: Seile und Figuren nur vom Bauzustand, die Schneestangen auch von der Schneehöhe. */
  private liftSignature = "";
  private staffSignature = "";
  private cannonSignature = "";
  private poleSignature = "";
  private lightSignature = "";
  private readonly polesGroup = new THREE.Group();
  private liftPoles: SnowPole[] = [];
  private animTime = 0;

  // Shared materials for lift structures
  private readonly chairMat = new THREE.MeshStandardMaterial({ color: 0x213f33, roughness: 0.6 });
  private readonly redMat = new THREE.MeshStandardMaterial({ color: 0xd9452c, roughness: 0.55 });
  private readonly snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.85 });

  // 0.208: Shared geometries for lift stations, towers, cables, chairs & piste poles (dramatically fewer GPU geometries)
  private readonly cableUnitGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 5);
  private readonly pistePoleGeo = new THREE.CylinderGeometry(0.08, 0.085, 2.55, 8);
  private readonly poleCapGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.14, 8);
  private readonly meterPlateGeo = bothSides(new THREE.PlaneGeometry(0.56, 0.32));
  private readonly snowMoundGeo = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  private readonly snowPoleMat: THREE.MeshStandardMaterial;
  private readonly reflectorMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x8a5200, emissiveIntensity: 0.45, roughness: 0.3 });
  private readonly plate1mMat: THREE.MeshBasicMaterial;
  private readonly plate2mMat: THREE.MeshBasicMaterial;
  private readonly poleTextures: THREE.Texture[] = [];
  private readonly sharedGeos: ReadonlySet<THREE.BufferGeometry>;
  private readonly sharedMats: ReadonlySet<THREE.Material>;

  constructor() {
    this.crowds = new SkiCrowds(this.piste, (x, z) => (this.city ? sampleLiveTerrainHeight(this.city, x, z) : 0));
    const poleTex = makeSnowPoleTexture();
    const p1Tex = makeMeterPlateTexture("1m");
    const p2Tex = makeMeterPlateTexture("2m");
    if (poleTex) this.poleTextures.push(poleTex);
    if (p1Tex) this.poleTextures.push(p1Tex);
    if (p2Tex) this.poleTextures.push(p2Tex);
    this.snowPoleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: poleTex ?? undefined,
      roughness: 0.42,
      emissive: 0x220806,
      emissiveIntensity: 0.14,
    });
    this.plate1mMat = new THREE.MeshBasicMaterial({ map: p1Tex ?? undefined, color: 0xffffff });
    this.plate2mMat = new THREE.MeshBasicMaterial({ map: p2Tex ?? undefined, color: 0xffffff });
    this.sharedGeos = new Set<THREE.BufferGeometry>([
      this.poleCapGeo,
      this.meterPlateGeo,
      this.snowMoundGeo,
      this.cableUnitGeo,
      this.pistePoleGeo,
    ]);
    this.sharedMats = new Set<THREE.Material>([
      this.liftMat,
      this.chairMat,
      this.redMat,
      this.snowMat,
      this.snowPoleMat,
      this.reflectorMat,
      this.plate1mMat,
      this.plate2mMat,
    ]);
    this.group.name = "ski-resort-layer";
    this.group.add(this.liftsGroup, this.polesGroup, this.chairGroup, this.staffGroup, this.previewGroup, this.queues);

    this.group.add(this.plumes.mesh, this.piste.group, this.lights.group);
  }

  /** Sync placed SkiLifts, SnowCannons, SkiLodges & SkiRentals when city changes. */
  sync(city: CityState): void {
    this.city = city;
    let park = "";
    const land = "|" + (city.terrainDeltas?.rev ?? 0);
    let lifts = land;
    let staff = land;
    let cannons = land;
    const liftCells: number[] = [];
    const cannonCells: number[] = [];
    const activeCells: number[] = [];
    const staffCells: Array<{ cell: number; kind: number }> = [];

    for (let i = 0; i < city.services.length; i += 1) {
      const s = city.services[i];
      if (s === ServiceKind.SkiLift) {
        liftCells.push(i);
        const span = city.progress?.skiLifts?.[i];
        lifts += "L" + i + ":" + (cityBuildingRot(city, i) ?? -1) + ":" + (span?.summitCell ?? -1) + ":" + (span?.model ?? 0) + ":" + (span?.nodes?.join(",") ?? "") + (span?.branch ? "b" : "") + ":" + (span?.run?.join(",") ?? "") + (span?.more?.join("+") ?? "") + ":" + (span?.color ?? 0) + ":" + (span?.name ?? "");
      } else if (s === ServiceKind.SnowCannon) {
        const active = isSnowCannonActive(city, i);
        cannonCells.push(i);
        if (active) activeCells.push(i);
        cannons += "C" + i + ":" + (active ? 1 : 0) + ":" + (cityBuildingRot(city, i) ?? -1);
      } else if (s === ServiceKind.SkiLodge || s === ServiceKind.SkiRental) {
        staffCells.push({ cell: i, kind: s });
        staff += "S" + i + ":" + s + ":" + (cityBuildingRot(city, i) ?? -1);
      } else if (s !== undefined && isFunparkService(s)) {
        const tune = city.progress?.funpark?.[i];
        park += "P" + i + ":" + s + ":" + (cityBuildingRot(city, i) ?? -1) + (tune ? Object.values(tune).join(",") : "");
      }
    }
    let built = 7;
    for (const cell of this.corridor) built = (built * 31 + city.services[cell]! * 7 + city.levels[cell]! * 3 + (city.roads[cell] ? 1 : 0) + (city.zones[cell] ? 2 : 0)) | 0;
    if (lifts + "#" + built !== this.liftSignature) {
      this.clearGroup(this.liftsGroup);
      this.lifts = [];
      this.liftPoles = [];
      this.buildLifts(city, liftCells);
      built = 7;
      for (const cell of this.corridor) built = (built * 31 + city.services[cell]! * 7 + city.levels[cell]! * 3 + (city.roads[cell] ? 1 : 0) + (city.zones[cell] ? 2 : 0)) | 0;
      this.liftSignature = lifts + "#" + built;
    }
    if (staff !== this.staffSignature) {
      this.staffSignature = staff;
      this.buildStaff(city, staffCells);
    }
    if (cannons !== this.cannonSignature) {
      this.cannonSignature = cannons;
      this.placeEmitters(city, activeCells);
    }
    for (const lift of this.lifts) this.crowds.setWaiting(lift.cell, Math.min(LINE_MAX, liftQueueInfo(city, lift.cell).waiting));
    const poles = this.liftSignature + cannons + "|" + Math.round(citySnowDepth(city) / 5) + "|" + snowSeasonOf(city);
    const piste = this.liftSignature + cannons + "|" + Math.round(citySnowDepth(city) / 20) + "|" + snowSeasonOf(city);
    const lit = piste + "|" + this.lifts.map((lift) => liftLight(city, lift.cell)).join("");
    if (lit !== this.lightSignature) {
      this.lightSignature = lit;
      withStillTerrain(city, () => this.lights.build(city, this.runs.map((route) => ({ route, stage: liftLight(city, route.liftCell) })), activeSnowCannonSprays(city)));
    }
    if (piste !== this.pisteSignature) {
      this.pisteSignature = piste;
      withStillTerrain(city, () => this.piste.build(city, this.runs, activeSnowCannonSprays(city), park ? collectFunparkObstacles(city) : []));
      this.parkSignature = park + land;
    }
    if (park + land !== this.parkSignature) {
      this.parkSignature = park + land;
      this.piste.setPark(park ? collectFunparkObstacles(city) : []);
    }
    if (poles !== this.poleSignature) {
      this.poleSignature = poles;
      this.placePoles(city, cannonCells);
    }
  }

  private buildStaff(city: CityState, staffCells: Array<{ cell: number; kind: number }>): void {
    // Rebuild staff outside Berghütte & Equipment-Verleih (real buildAvatarRig models!)
    this.clearGroup(this.staffGroup);
    for (let idx = 0; idx < staffCells.length; idx += 1) {
      const entry = staffCells[idx]!;
      const { x, y } = cellCoords(city, entry.cell);
      const spot = cellToWorld(city, x, y);
      const rot = cityBuildingRot(city, entry.cell);
      const yaw = rot !== null ? cityRotYaw(rot) : 0;
      const sx = spot.x + Math.sin(yaw) * 3.1 + Math.cos(yaw) * 1.4;
      const sz = spot.z + Math.cos(yaw) * 3.1 - Math.sin(yaw) * 1.4;
      const sy = sampleLiveTerrainHeight(city, sx, sz);

      const rig = buildAvatarRig(makeWinterAvatarConfig(entry.cell * 7 + idx + 3), { detail: 0.5 });
      addWinterGearToRig(rig, entry.kind === ServiceKind.SkiLodge ? 0xd9452c : 0x2e86c1);
      rig.scale.setScalar(1.35);
      rig.position.set(sx, sy + 0.25, sz);
      rig.rotation.y = yaw;
      this.staffGroup.add(rig);
    }
  }

  private placeEmitters(city: CityState, cannonCells: number[]): void {
    this.cannonsOn = cannonCells.length;
    this.plumes.set(cannonCells.map((cell) => {
      const { x, y } = cellCoords(city, cell);
      const spot = cellToWorld(city, x, y);
      const rot = cityBuildingRot(city, cell);
      const yaw = rot !== null ? cityRotYaw(rot) : 0;
      return { x: spot.x + Math.sin(yaw) * CANNON_MOUTH.z, y: sampleLiveTerrainHeight(city, spot.x, spot.z) + CANNON_MOUTH.y, z: spot.z + Math.cos(yaw) * CANNON_MOUTH.z, yaw };
    }));
  }

  /** Snow-depth poles along the lifts and beside each cannon, all of them in at most five draw calls. */
  private placePoles(city: CityState, cannonCells: number[]): void {
    const poles = [...this.liftPoles];
    for (const cell of cannonCells) {
      const { x, y } = cellCoords(city, cell);
      const spot = cellToWorld(city, x, y);
      const rot = cityBuildingRot(city, cell);
      const yaw = rot !== null ? cityRotYaw(rot) : 0;
      const px = spot.x + Math.sin(yaw) * 4.2 + Math.cos(yaw) * 2.2;
      const pz = spot.z + Math.cos(yaw) * 4.2 - Math.sin(yaw) * 2.2;
      poles.push({ x: px, y: sampleLiveTerrainHeight(city, px, pz), z: pz, yaw: yaw + Math.PI * 0.5, plates: true });
    }
    for (const mesh of this.polesGroup.children) (mesh as THREE.InstancedMesh).dispose();
    this.polesGroup.clear();
    if (poles.length === 0) return;
    const sprays = activeSnowCannonSprays(city);
    const plated = poles.filter((pole) => pole.plates);
    const drifts = poles.map((pole) => ({ pole, snow: Math.min(2.35, localSnowDepthMeters(city, pole.x, pole.z, pole.y, sprays)) })).filter((drift) => drift.snow >= 0.06);
    const at = this.dummy;
    const put = (geometry: THREE.BufferGeometry, material: THREE.Material, list: SnowPole[], side: number, up: number): void => {
      if (list.length === 0) return;
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((pole, i) => {
        at.position.set(pole.x + Math.cos(pole.yaw) * side, pole.y + up, pole.z - Math.sin(pole.yaw) * side);
        at.rotation.set(0, pole.yaw, 0);
        at.scale.setScalar(1);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
      });
      this.polesGroup.add(mesh);
    };
    put(this.pistePoleGeo, this.snowPoleMat, poles, 0, 1.275);
    put(this.poleCapGeo, this.reflectorMat, poles, 0, 2.58);
    put(this.meterPlateGeo, this.plate1mMat, plated, 0.34, 1);
    put(this.meterPlateGeo, this.plate2mMat, plated, 0.34, 2);
    if (drifts.length === 0) return;
    this.snowMat.color.setHex(0xf4f8fc).multiply(snowBalance(city.gen?.biome ?? "temperate"));
    const mounds = new THREE.InstancedMesh(this.snowMoundGeo, this.snowMat, drifts.length);
    drifts.forEach(({ pole, snow }, i) => {
      // A low heap around the foot, no pointed cone
      const wide = 0.5 + snow * 0.16;
      at.position.set(pole.x, pole.y - 0.05, pole.z);
      at.rotation.set(0, pole.yaw, 0);
      at.scale.set(wide, 0.16 + snow * 0.14, wide);
      at.updateMatrix();
      mounds.setMatrixAt(i, at.matrix);
    });
    this.polesGroup.add(mounds);
  }

  private runs: SkiRunRoute[] = [];
  /** Valley and summit stations per lift model, never drawn: walkers learn from them where the walls are. */
  readonly stationWalls = [0, 1, 2, 3, 4].flatMap((id) => [false, true].map((summit) => {
    const mesh = new THREE.InstancedMesh(compose(stationParts(id, summit)), this.liftMat, 64);
    mesh.count = 0;
    return mesh;
  }));

  /** Stations, towers and rope as one mesh; chairs and riders come from the shared instances. */
  private buildLifts(city: CityState, cells: number[]): void {
    this.runs = [];
    for (const mesh of this.stationWalls) mesh.count = 0;
    this.clearGroup(this.chairGroup);
    this.clearGroup(this.queues);
    this.chairMeshes.clear();
    this.riderMeshes = [];
    this.dragMeshes = [];
    const used = [0, 0, 0, 0, 0];
    const corridor = new Set<number>();
    for (const cell of cells) {
      const route = computeSkiRunRoute(city, cell);
      const model = liftModelOf(city, cell);
      const line = new RopeLine(city, route, model.id);
      const body = new THREE.Mesh(line.geometry(model.id, liftPaint(city, cell)), this.liftMat);
      body.castShadow = body.receiveShadow = true;
      this.liftsGroup.add(body);
      if (model.id === 4) {
        // 0.303.48: the ceiling underside faces down and stayed almost black; a softly lit panel just below it.
        const R = TRAM_RESTAURANT;
        const restaurant = summitRestaurantOf(city, cell);
        const rise = restaurant ? restaurant.rise : 0;
        const panel = new THREE.Mesh(this.ceilingGeo, this.ceilingMat);
        const lx = (R.x0 + R.x1) / 2, lz = (R.z0 + R.z1) / 2;
        const yaw = line.summitYaw + Math.PI;
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        panel.position.set(route.summit.x + lx * c + lz * sn, route.summit.y + rise + R.wallTop - 0.1, route.summit.z - lx * sn + lz * c);
        panel.rotation.y = yaw;
        this.liftsGroup.add(panel);
      }
      for (const summit of [false, true]) {
        const wall = this.stationWalls[model.id * 2 + (summit ? 1 : 0)]!;
        if (wall.count >= 64) continue;
        const at = summit ? route.summit : route.valley;
        const yaw = summit ? line.summitYaw + Math.PI : line.valleyYaw;
        wall.setMatrixAt(wall.count++, new THREE.Matrix4().makeRotationY(yaw).setPosition(at.x, at.y, at.z));
        wall.instanceMatrix.needsUpdate = true;
      }
      const name = city.progress?.skiLifts?.[cell]?.name;
      if (name) this.liftsGroup.add(nameBoards(name, model.id, liftPaint(city, cell), [{ ...route.valley, yaw: line.valleyYaw }, { ...route.summit, yaw: line.summitYaw + Math.PI }]));
      const chairs = model.id === 4 ? 2 : Math.max(6, Math.round(line.loop / CHAIR_GAP[model.id]!));
      this.lifts.push({ cell, model, line, paint: liftPaint(city, cell), first: used[model.id]!, chairs, run: (cell * 7) % 30 });
      used[model.id]! += chairs;
      const mark = (wx: number, wz: number): void => {
        const x = Math.floor(wx / CELL_SIZE + city.width / 2);
        const y = Math.floor(wz / CELL_SIZE + city.height / 2);
        if (x >= 0 && y >= 0 && x < city.width && y < city.height) corridor.add(y * city.width + x);
      };
      for (let s = 0; s < line.stops.length - 1; s += 1) {
        const a = line.stops[s]!;
        const b = line.stops[s + 1]!;
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        const segYaw = Math.atan2(b.x - a.x, b.z - a.z);
        for (let along = 0; along <= segLen; along += CELL_SIZE / 2) {
          for (const across of [-5, 0, 5]) mark(a.x + Math.sin(segYaw) * along + Math.cos(segYaw) * across, a.z + Math.cos(segYaw) * along - Math.sin(segYaw) * across);
        }
      }
      for (const run of liftRuns(city, cell)) {
        this.runs.push(run);
        for (let along = 0; along <= run.path.length; along += CELL_SIZE / 2) {
          for (let side = -PISTE_HALF - 3; side <= PISTE_HALF + 3; side += (PISTE_HALF + 3) / 2) {
            const at = pistePoint(run, along, side);
            mark(at.x, at.z);
          }
        }
        run.poles.forEach((pole, idx) => {
          if (cellTaken(city, pole.x, pole.z)) return;
          const faceYaw = pisteDownYaw(run, pisteNear(run, pole.x, pole.z).along) + Math.PI + (pole.side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
          this.liftPoles.push({ x: pole.x, y: pole.y, z: pole.z, yaw: faceYaw, plates: idx % 2 === 0 });
        });
      }
    }
    this.corridor = [...corridor];
    this.buildQueues(city);
    // Where runs meet, the marker poles of one must not stand in the middle of the other
    this.liftPoles = this.liftPoles.filter((pole) => this.runs.every((route) => pisteNear(route, pole.x, pole.z).dist > PISTE_HALF + 0.8));
    used.forEach((count, id) => {
      if (count === 0) return;
      const mesh = new THREE.InstancedMesh(compose(chairFrameParts(id)), id === 2 || id === 4 ? this.cabinMat : this.liftMat, count);
      mesh.frustumCulled = false;
      const paint = new THREE.Color();
      // Bench backs and hoods hang on the same places as their chairs, only their colour differs from lift to lift
      const tinted = id === 2 || id >= 3 ? mesh : new THREE.InstancedMesh(compose(chairPaintParts(id)), this.liftMat, count);
      for (const lift of this.lifts) {
        if (lift.model.id !== id) continue;
        const own = liftPaint(city, lift.cell);
        for (let i = lift.first; i < lift.first + lift.chairs; i += 1) tinted.setColorAt(i, paint.setHex(own ?? (id === 2 || id === 4 ? CABIN_PAINTS[i % CABIN_PAINTS.length]! : id === 3 ? 0xffffff : CHAIR_PAINT[id as 0 | 1])));
      }
      if (tinted !== mesh) {
        tinted.instanceMatrix = mesh.instanceMatrix;
        tinted.frustumCulled = false;
        this.chairGroup.add(tinted);
      }
      this.chairMeshes.set(id, mesh);
      this.chairGroup.add(mesh);
    });
    if (this.lifts.length === 0) return;
    for (let look = 0; look < GUEST_LOOKS; look += 1) {
      const stand = new THREE.InstancedMesh(queueGuest(look), this.liftMat, STAND_ROOM);
      const seat = new THREE.InstancedMesh(liftRider(look), this.liftMat, SEAT_ROOM);
      for (const mesh of [stand, seat]) {
        mesh.frustumCulled = false;
        mesh.count = 0;
      }
      stand.castShadow = true;
      this.dragMeshes.push(stand);
      this.riderMeshes.push(seat);
      this.chairGroup.add(stand, seat);
    }
  }

  /**
   * Barriers, attendant and the places of the waiting line at every valley station, and guests in the summit
   * restaurant of a Pendelbahn. Built only when the lifts change; the people in the line come from `SkiCrowds`.
   */
  private buildQueues(city: CityState): void {
    this.clearGroup(this.queues);
    this.attendants = [];
    const places: LiftPlace[] = [];
    const diners: { look: number; m: THREE.Matrix4 }[] = [];
    const rails: Part[] = [];
    const dummy = new THREE.Object3D();
    const place = (x: number, y: number, z: number, yaw: number): THREE.Matrix4 => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    };
    for (const lift of this.lifts) {
      const stop = lift.line.stops[0]!;
      const yaw = lift.line.valleyYaw;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const px = stop.perpX;
      const pz = stop.perpZ;
      const tram = lift.model.id === 4;
      const side = tram ? 9.2 : 5.4;
      const n = LINE_MAX;
      const rows = tram ? 2 : 1;
      // Line beside the station, running back from the boarding point against the rope
      const at = (back: number, across: number): [number, number, number] => {
        const x = stop.x + px * across - fx * back;
        const z = stop.z + pz * across - fz * back;
        return [x, sampleLiveTerrainHeight(city, x, z), z];
      };
      const end = lift.line.stops[lift.line.stops.length - 1]!;
      const offSide = tram ? 9 : 6;
      places.push({
        cell: lift.cell, faceYaw: yaw + Math.PI, seats: tram ? 8 : lift.model.id === 3 ? 1 : RIDER_SPOTS[lift.model.id]!.length, carriers: lift.chairs, cabins: tram,
        off: { x: end.x + end.perpX * offSide, z: end.z + end.perpZ * offSide },
        slot: (k) => {
          const row = k % rows;
          const back = (tram ? -1.5 : 1.2) + Math.floor(k / rows) * 1.25 + (k % 3) * 0.12;
          const across = side + row * 1.5 + ((k * 7) % 3 - 1) * 0.12;
          return { x: stop.x + px * across - fx * back, z: stop.z + pz * across - fz * back };
        },
      });
      if (n > 0) {
        // Barriers on both sides of the line
        const len = (tram ? -1.5 : 1.2) + Math.ceil(n / rows) * 1.25 + 0.6;
        const start = (tram ? -1.5 : 1.2) - 0.9;
        for (const across of [side - 1.0, side + rows * 1.5 - 0.3]) {
          const posts = Math.max(2, Math.round((len - start) / 2.2) + 1);
          let prev: [number, number, number] | null = null;
          for (let p = 0; p < posts; p += 1) {
            const back = start + ((len - start) * p) / (posts - 1);
            const [x, y, z] = at(back, across);
            rails.push({ shape: "cyl", x, y: y + 0.55, z, sx: 0.06, sy: 1.1, sz: 0.07, color: STYLE.plum });
            rails.push({ shape: "cyl", x, y: y + 1.12, z, sx: 0.09, sy: 0.06, sz: 0.09, color: STYLE.yellow });
            if (prev) {
              const dx = x - prev[0];
              const dz = z - prev[2];
              const l = Math.hypot(dx, dz);
              for (const h of [0.62, 0.98]) {
                rails.push({ shape: "box", x: (x + prev[0]) / 2, y: (y + prev[1]) / 2 + h, z: (z + prev[2]) / 2, sx: 0.05, sy: 0.05, sz: l, color: p % 2 ? STYLE.brick : STYLE.yellow, ry: Math.atan2(dx, dz) });
              }
            }
            prev = [x, y, z];
          }
        }
      }
      // Lift attendant at the boarding point
      {
        const [x, y, z] = at(tram ? -2.5 : 0.2, side - 2.0);
        this.attendants.push({ look: (lift.cell + 1) % GUEST_LOOKS, m: place(x, y + 0.05, z, yaw + Math.PI * 0.5) });
      }
      if (tram) {
        const top = lift.line.stops[lift.line.stops.length - 1]!;
        const ty = lift.line.summitYaw + Math.PI;
        const c = Math.cos(ty);
        const s = Math.sin(ty);
        const R = TRAM_RESTAURANT;
        const local = (lx: number, lz: number): [number, number] => [top.x + lx * c + lz * s, top.z - lx * s + lz * c];
        const spots: [number, number, number][] = [[8.4, -2.6 - 0.78, 0], [8.4, 0.6 + 0.78, Math.PI], [10.8, -2.6 + 0.78, Math.PI], [5.6, 1.8 - 0.78, 0], [3.2, -3.2, 0.4]];
        spots.forEach(([lx, lz, turn], i) => {
          const [x, z] = local(lx, lz);
          // Sitting: the seat is at bench height
          diners.push({ look: i % 2, m: place(x, (summitRestaurantOf(city, lift.cell)?.floor ?? top.ground + R.floor) + 0.45 - 0.2, z, ty + turn) });
        });
      }
    }
    dummy.rotation.set(0, 0, 0);
    if (rails.length > 0) {
      const mesh = new THREE.Mesh(compose(rails), this.liftMat);
      mesh.castShadow = true;
      this.queues.add(mesh);
    }
    this.crowds.sync(places);
    for (let look = 0; look < 2; look += 1) {
      const mine = diners.filter((g) => g.look === look);
      if (mine.length === 0) continue;
      const mesh = new THREE.InstancedMesh(restaurantGuest(look), this.liftMat, mine.length);
      mine.forEach((g, i) => mesh.setMatrixAt(i, g.m));
      this.queues.add(mesh);
    }
  }

  /** Guests on lifts and runs, for drawing them simpler when they are far away. */
  guests(into: THREE.InstancedMesh[]): void {
    into.push(...this.riderMeshes, ...this.dragMeshes, ...this.piste.guests);
  }

  /** World place of a seat on a carrier that hangs at `along` metres. */
  private seatAt(lift: LiftVisual, along: number, seat: number): { x: number; z: number } {
    const spot = this.seatSpot;
    lift.line.place(along, spot);
    const [x, z] = lift.model.id === 3 ? [0, -0.05] : RIDER_SPOTS[lift.model.id]![seat]!;
    return { x: spot.x + Math.cos(spot.yaw) * x! + Math.sin(spot.yaw) * z!, z: spot.z - Math.sin(spot.yaw) * x! + Math.cos(spot.yaw) * z! };
  }

  private put(mesh: THREE.InstancedMesh | undefined, m: THREE.Matrix4): void {
    if (mesh && mesh.count < mesh.instanceMatrix.count) mesh.setMatrixAt(mesh.count++, m);
  }

  private moveLifts(dt: number): void {
    const spot = this.chairSpot;
    const dummy = this.dummy;
    for (const mesh of this.riderMeshes) mesh.count = 0;
    for (const mesh of this.dragMeshes) mesh.count = 0;
    for (const lift of this.lifts) {
      const mesh = this.chairMeshes.get(lift.model.id)!;
      if (lift.model.id === 4) {
        this.moveTram(lift, mesh, dt);
        continue;
      }
      const drag = lift.model.id === 3;
      const loop = lift.line.loop;
      const step = lift.model.speed * dt;
      lift.run = (lift.run + step) % loop;
      const gap = loop / lift.chairs;
      const seats = RIDER_SPOTS[lift.model.id]!;
      const fill = this.crowds.isNew(lift.cell);
      for (let i = 0; i < lift.chairs; i += 1) {
        const distance = (lift.run + i * gap) % loop;
        lift.line.place(distance, spot);
        dummy.position.set(spot.x, spot.y, spot.z);
        dummy.rotation.set(0, spot.yaw, Math.sin(this.animTime * 1.6 + i * 2.3) * 0.035, "YXZ");
        const taken = playerSeat.cell === lift.cell && Math.abs(distance - playerSeat.along) < 7 || friendSeats.some((seat) => seat.cell === lift.cell && Math.abs(distance - seat.along) < 7);
        dummy.scale.setScalar(taken ? 0 : 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(lift.first + i, dummy.matrix);
        // Guests get on in the valley, ride up and get off at the top
        if (!taken) this.crowds.approach(lift.cell, i, (loop - distance) / lift.model.speed, (s) => this.seatAt(lift, 0, s));
        if (distance < gap) this.crowds.depart(lift.cell, i);
        if (fill && distance < lift.line.length && i % 3 !== 1) this.crowds.fill(lift.cell, i);
        const guests = this.crowds.seated(lift.cell, i);
        if (guests.length === 0) continue;
        if (distance >= lift.line.length) {
          this.crowds.arrive(lift.cell, i, (s) => this.seatAt(lift, lift.line.length, s));
          continue;
        }
        if (taken) continue;
        for (let s = 0; s < guests.length; s += 1) {
          if (drag) {
            // Drag lift: riders stand on the snow under the bar, the empty bars go back down
            const ground = lift.line.groundAt(Math.min(lift.line.length, distance));
            this.riderMatrix.makeRotationY(Math.PI).setPosition(0, ground - spot.y, -0.05).premultiply(dummy.matrix);
            this.put(this.dragMeshes[guests[s]!.look], this.riderMatrix);
            continue;
          }
          this.riderMatrix.makeTranslation(seats[s]![0], -1.92, seats[s]![1]).premultiply(dummy.matrix);
          this.put(this.riderMeshes[guests[s]!.look], this.riderMatrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.crowds.update(dt);
    for (const { look, m } of this.attendants) this.put(this.dragMeshes[look], m);
    this.crowds.standing(this.drawGuest);
    for (const mesh of this.riderMeshes) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of this.dragMeshes) mesh.instanceMatrix.needsUpdate = true;
    dummy.rotation.set(0, 0, 0, "XYZ");
  }

  private readonly seatSpot = { x: 0, y: 0, z: 0, yaw: 0 };
  private readonly guestScale = new THREE.Vector3();
  private readonly drawGuest = (guest: Guest): void => {
    if (guest.size <= 0) return;
    this.riderMatrix.makeRotationY(guest.yaw).scale(this.guestScale.setScalar(guest.size)).setPosition(guest.x, guest.y + 0.05, guest.z);
    this.put(this.dragMeshes[guest.look], this.riderMatrix);
  };

  /** Pendelbahn: two big cabins shuttle, one up while the other comes down, with a short stop at the stations. */
  private moveTram(lift: LiftVisual, mesh: THREE.InstancedMesh, dt: number): void {
    const spot = this.chairSpot;
    const dummy = this.dummy;
    const length = lift.line.length;
    const travel = length / lift.model.speed;
    const stop = 9;
    const half = travel + stop;
    lift.run = (lift.run + dt) % (2 * half);
    for (let i = 0; i < 2; i += 1) {
      const side = i === 0 ? 1 : -1;
      // Up, stop at the top, down, stop in the valley
      const u = (lift.run + i * half) % (2 * half);
      const f = u < travel ? u / travel : u < half ? 1 : u < half + travel ? 1 - (u - half) / travel : 0;
      const eased = f * f * (3 - 2 * f);
      lift.line.shuttle(eased * length, side, spot);
      dummy.position.set(spot.x, spot.y, spot.z);
      dummy.rotation.set(0, spot.yaw, 0);
      const taken = i === 0 && playerSeat.cell === lift.cell;
      dummy.scale.setScalar(taken ? 0 : 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(lift.first + i, dummy.matrix);
      // Everybody goes in during the stop in the valley and comes out at the top
      if (u > half + travel + 2) this.crowds.approach(lift.cell, i, Math.min(3, 2 * half - u), () => ({ x: spot.x, z: spot.z }));
      if (u < travel) this.crowds.depart(lift.cell, i);
      else if (u < half) this.crowds.arrive(lift.cell, i, (s) => ({ x: spot.x + Math.cos(spot.yaw) * (s - 3.5) * 0.7, z: spot.z - Math.sin(spot.yaw) * (s - 3.5) * 0.7 }));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Rope and model of the lift with this valley station. */
  liftAt(cell: number): { line: RopeLine; model: LiftModel; paint: number | null } | null {
    return this.lifts.find((lift) => lift.cell === cell) ?? null;
  }

  /** Advance chairlift motion, snow cannon mist plumes. */
  update(dt: number, city: CityState | null, light = 1, night = 0): void {
    this.lights.update(night);
    const safeDt = Math.min(0.08, Math.max(0.001, dt));
    this.animTime += safeDt;

    // 1. Chairs along the rope
    if (city && this.lifts.length > 0) this.moveLifts(safeDt);

    // 2. People on the run, groomer and the snow from the cannons
    this.piste.update(safeDt);
    if (this.cannonsOn > 0) this.plumes.update(this.animTime, light);

  }

  activePlumeCount(): number {
    return this.cannonsOn;
  }

  /** Lift in hand: the real stations, towers and rope, red while it cannot be built. */
  setPreview(city: CityState, valleyCell: number | null, summitCell: number | null, valid: boolean, model = 0, moving: "valley" | "summit" | null = null, nodes?: readonly number[] | null): void {
    const nodeSig = nodes ? nodes.join(",") : "";
    const sig = `${moving}:${valleyCell ?? -1}:${summitCell ?? -1}:${valid ? 1 : 0}:${model}:${nodeSig}:td${city.terrainDeltas?.rev ?? 0}:${city.revision}`;
    if (sig === this.lastPreviewSig) return;
    this.lastPreviewSig = sig;
    this.clearGroup(this.previewGroup);
    if (valleyCell === null) return;
    const both = summitCell !== null && summitCell !== valleyCell;
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, color: valid ? 0xffffff : 0xff8070, emissive: valid ? 0x000000 : 0x7c1c14, roughness: 0.7, transparent: true, opacity: 0.93 });
    if (!both) {
      const { x, y } = cellCoords(city, valleyCell);
      const spot = cellToWorld(city, x, y);
      const ground = padHeight(city, valleyCell);
      const station = new THREE.Mesh(compose(stationParts(model, false)), material);
      station.position.set(spot.x, ground, spot.z);
      this.previewGroup.add(station);
      this.addStationSign("1. STATION", valid, spot.x, ground, spot.z);
      return;
    }
    const route = skiSpanRoute(city, valleyCell, summitCell, false, nodes);
    this.previewGroup.add(new THREE.Mesh(new RopeLine(city, route, model).geometry(model), material));
    this.addStationSign("TAL", valid, route.valley.x, route.valley.y, route.valley.z, moving === "valley");
    this.addStationSign("GIPFEL", valid, route.summit.x, route.summit.y, route.summit.z, moving === "summit");
  }

  /** Sign on a pole above a station while placing the lift; keeps its size on screen so it reads from far away. */
  private addStationSign(text: string, valid: boolean, x: number, y: number, z: number, moving = false): void {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 112;
    const ctx = canvas.getContext("2d")!;
    // Yellow: this is the station that a tap or drag moves
    ctx.fillStyle = !valid ? "#d9482c" : moving ? "#f2b632" : "#fbf3e2";
    ctx.strokeStyle = valid ? "#5b4c58" : "#fbf3e2";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(8, 8, 368, 96, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = valid ? "#382d36" : "#fbf3e2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 58px \"CL Text\", system-ui, sans-serif";
    ctx.fillText(text, 192, 60, 336);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, sizeAttenuation: false, depthTest: false, transparent: true }));
    sign.material.addEventListener("dispose", () => texture.dispose());
    sign.scale.set(0.12, 0.12 * (112 / 384), 1);
    sign.position.set(x, y + 19, z);
    sign.renderOrder = 40;
    const pole = new THREE.Mesh(this.cableUnitGeo, valid ? this.chairMat : this.redMat);
    pole.scale.set(3, 14, 3);
    pole.position.set(x, y + 11, z);
    this.previewGroup.add(pole, sign);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0]!;
      g.remove(child);
      this.disposeObject(child);
    }
  }

  private disposeObject(obj: THREE.Object3D): void {
    disposeObject3D(obj, new Set([...this.sharedGeos, ...riderShapes, ...queueShapes]), this.sharedMats);
    obj.traverse((node) => (node as THREE.InstancedMesh).isInstancedMesh && (node as THREE.InstancedMesh).dispose());
  }

  dispose(): void {
    this.clearGroup(this.liftsGroup);
    for (const mesh of this.polesGroup.children) (mesh as THREE.InstancedMesh).dispose();
    this.polesGroup.clear();
    this.clearGroup(this.chairGroup);
    this.clearGroup(this.staffGroup);
    this.plumes.dispose();
    this.piste.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
    for (const t of this.poleTextures) t.dispose();
  }
}
