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
  computeSkiRunRoute,
  liftLight,
  liftModelOf,
  pisteAcross,
  padHeight,
  skiSpanRoute,
  isSnowCannonActive,
  localSnowDepthMeters,
  sampleLiveTerrainHeight,
  withStillTerrain,
  type CityState,
  type LiftModel,
  type SnowboardPosePayload,
} from "../../../shared/src/index.ts";
import { compose } from "./models.ts";
import { PisteLayer } from "./skiPiste.ts";
import { PisteLights } from "./pisteLights.ts";
import { SnowPlumes } from "./snowPlume.ts";
import { CANNON_MOUTH, PISTE_HALF } from "./skiShapes.ts";
import { CABIN_PAINTS, RIDER_SPOTS, RopeLine, bakeFigure, carrierParts, cellTaken, playerSeat, stationParts } from "./skiLiftModels.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { buildSkateboard, buildSkater, SKATE_RIDER, SKATE_SCALE } from "./skateRider.ts";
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

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Snowboard along +Z with both bindings. */
export function buildSnowboard(accentColor: number): THREE.Group {
  const boardGroup = new THREE.Group();
  // Twin-tip along +Z with side cut and turned-up nose and tail (rider stands sideways)
  const deck = buildBoardModel({
    length: 2.16, width: 0.5, thickness: 0.035, rocker: 0.17, flat: 1, sidecut: 0.13, print: "peaks",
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
export function addWinterGearToRig(rig: THREE.Group, accentColor = 0xd9452c, withBoard = false): THREE.Group {
  const goggles = buildGoggles(accentColor === 0xd9452c ? 0xf2952b : 0x4fb8dc, accentColor);
  const head = rig.userData.head as THREE.Group | undefined;
  if (head) {
    head.add(goggles);
  } else {
    goggles.position.set(0, 1.396, 0);
    rig.add(goggles);
  }

  if (withBoard) {
    const boardGroup = buildSnowboard(accentColor);
    rig.rotation.y = Math.PI * 0.5; // Sideways snowboarding stance, feet on the bindings
    rig.position.y = 0.06;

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
  /** First slot of this lift in the shared chair mesh of its model. */
  first: number;
  chairs: number;
  /** Travelled distance of the rope. */
  run: number;
}

/** Distance between two chairs per lift model. */
const CHAIR_GAP = [20, 24, 32];
/** Riders per lift at most: they are detailed figures. */
const MAX_RIDERS = 14;
const RIDER_LOOKS = 4;

interface RemoteRiderVisual {
  playerId: string;
  name: string;
  group: THREE.Group;
  targetPos: THREE.Vector3;
  curPos: THREE.Vector3;
  targetYaw: number;
  curYaw: number;
  targetPitch: number;
  targetRoll: number;
  grinding: boolean;
  airborne: boolean;
  skate: boolean;
  animator: RiderAnimator;
  speed: number;
  trick: string;
  curPitch: number;
  curRoll: number;
  airTime: number;
  lastSeenMs: number;
}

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

const riderShapes: THREE.BufferGeometry[] = [];

/** Seated guest with goggles and board; the four looks are built once and shared by all lifts. */
function liftRider(look: number): THREE.BufferGeometry {
  riderShapes[look] ??= (() => {
    const accent = look % 2 === 0 ? 0xd9482c : 0x2f9c9c;
    const rider = buildAvatarRig(makeWinterAvatarConfig(look * 5 + 1), { articulated: true, detail: 0.35 });
    poseSitting(rider, LIFT_SEAT);
    addWinterGearToRig(rider, accent, false);
    rider.scale.setScalar(0.86);
    const board = buildSnowboard(accent);
    board.scale.setScalar(0.74);
    board.position.set(0, LIFT_BOARD_Y, LIFT_BOARD_Z);
    board.rotation.y = Math.PI * 0.5;
    rider.add(board);
    const shape = bakeFigure(rider);
    disposeObject3D(rider);
    return shape;
  })();
  return riderShapes[look]!;
}

const pisteShapes: THREE.BufferGeometry[] = [];

/** Snowboarder in riding stance for the groomed run, built once per look. */
function pisteRider(look: number): THREE.BufferGeometry {
  pisteShapes[look] ??= (() => {
    const accent = [0xd9482c, 0x2f9c9c, 0xf5b83a][look % 3]!;
    const rig = buildAvatarRig(makeWinterAvatarConfig(look * 7 + 2), { articulated: true, detail: 0.35 });
    const rider = addWinterGearToRig(rig, accent, true);
    rider.scale.setScalar(SNOW_RIDER_SCALE * 0.9);
    const pose = new RiderAnimator(rig, SNOW_RIDER);
    for (let i = 0; i < 40; i += 1) pose.update(1 / 30, { mode: "ride", boardY: 0, lean: look === 1 ? -0.35 : 0.35, roll: 0, speed: 0.6, airborne: false, airTime: 0, spinRate: 0, flip: 0, grab: "none", grinding: false });
    const shape = bakeFigure(rider);
    disposeObject3D(rider);
    return shape;
  })();
  return pisteShapes[look]!;
}

type SnowPole = { x: number; y: number; z: number; yaw: number; plates: boolean };

export class SkiResortLayer {
  readonly group = new THREE.Group();
  private readonly liftsGroup = new THREE.Group();
  private readonly staffGroup = new THREE.Group();
  private readonly remoteGroup = new THREE.Group();
  private readonly previewGroup = new THREE.Group();
  private lastPreviewSig = "";

  private lifts: LiftVisual[] = [];
  private readonly chairGroup = new THREE.Group();
  private readonly chairMeshes = new Map<number, THREE.InstancedMesh>();
  private riderMeshes: THREE.InstancedMesh[] = [];
  private readonly riderMatrix = new THREE.Matrix4();
  private readonly chairSpot = { x: 0, y: 0, z: 0, yaw: 0 };
  private readonly liftMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  private readonly plumes = new SnowPlumes();
  private cannonsOn = 0;
  private readonly piste = new PisteLayer(pisteRider);
  private readonly lights = new PisteLights();
  private pisteSignature = "";
  /** Fields under the ropes and beside them: only what is built there changes towers and runs. */
  private corridor: number[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly remotes = new Map<string, RemoteRiderVisual>();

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
  private readonly meterPlateGeo = new THREE.PlaneGeometry(0.56, 0.32);
  private readonly snowMoundGeo = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  private readonly snowPoleMat: THREE.MeshStandardMaterial;
  private readonly reflectorMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x8a5200, emissiveIntensity: 0.45, roughness: 0.3 });
  private readonly plate1mMat: THREE.MeshBasicMaterial;
  private readonly plate2mMat: THREE.MeshBasicMaterial;
  private readonly poleTextures: THREE.Texture[] = [];
  private readonly sharedGeos: ReadonlySet<THREE.BufferGeometry>;
  private readonly sharedMats: ReadonlySet<THREE.Material>;

  constructor() {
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
    this.plate1mMat = new THREE.MeshBasicMaterial({ map: p1Tex ?? undefined, color: 0xffffff, side: THREE.DoubleSide });
    this.plate2mMat = new THREE.MeshBasicMaterial({ map: p2Tex ?? undefined, color: 0xffffff, side: THREE.DoubleSide });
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
    this.group.add(this.liftsGroup, this.polesGroup, this.chairGroup, this.staffGroup, this.remoteGroup, this.previewGroup);

    this.group.add(this.plumes.mesh, this.piste.group, this.lights.group);
  }

  /** Sync placed SkiLifts, SnowCannons, SkiLodges & SkiRentals when city changes. */
  sync(city: CityState): void {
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
        lifts += "L" + i + ":" + (cityBuildingRot(city, i) ?? -1) + ":" + (span?.summitCell ?? -1) + ":" + (span?.model ?? 0);
      } else if (s === ServiceKind.SnowCannon) {
        const active = isSnowCannonActive(city, i);
        cannonCells.push(i);
        if (active) activeCells.push(i);
        cannons += "C" + i + ":" + (active ? 1 : 0) + ":" + (cityBuildingRot(city, i) ?? -1);
      } else if (s === ServiceKind.SkiLodge || s === ServiceKind.SkiRental) {
        staffCells.push({ cell: i, kind: s });
        staff += "S" + i + ":" + s + ":" + (cityBuildingRot(city, i) ?? -1);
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
    const poles = this.liftSignature + cannons + "|" + Math.round(citySnowDepth(city) / 5);
    const piste = this.liftSignature + cannons + "|" + Math.round(citySnowDepth(city) / 20);
    const lit = piste + "|" + this.lifts.map((lift) => liftLight(city, lift.cell)).join("");
    if (lit !== this.lightSignature) {
      this.lightSignature = lit;
      withStillTerrain(city, () => this.lights.build(city, this.lifts.map((lift) => ({ route: lift.line.route, stage: liftLight(city, lift.cell) })), activeSnowCannonSprays(city)));
    }
    if (piste !== this.pisteSignature) {
      this.pisteSignature = piste;
      withStillTerrain(city, () => this.piste.build(city, this.lifts.map((lift) => lift.line.route), activeSnowCannonSprays(city)));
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
      addWinterGearToRig(rig, entry.kind === ServiceKind.SkiLodge ? 0xd9452c : 0x2e86c1, false);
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

  /** Stations, towers and rope as one mesh; chairs and riders come from the shared instances. */
  private buildLifts(city: CityState, cells: number[]): void {
    this.clearGroup(this.chairGroup);
    this.chairMeshes.clear();
    this.riderMeshes = [];
    const used = [0, 0, 0];
    let riders = 0;
    const corridor = new Set<number>();
    for (const cell of cells) {
      const route = computeSkiRunRoute(city, cell);
      const model = liftModelOf(city, cell);
      const line = new RopeLine(city, route);
      const body = new THREE.Mesh(line.geometry(model.id), this.liftMat);
      body.castShadow = body.receiveShadow = true;
      this.liftsGroup.add(body);
      const chairs = Math.max(6, Math.round(line.loop / CHAIR_GAP[model.id]!));
      this.lifts.push({ cell, model, line, first: used[model.id]!, chairs, run: (cell * 7) % 30 });
      used[model.id]! += chairs;
      riders += MAX_RIDERS;
      for (let along = 0; along <= route.length; along += CELL_SIZE / 2) {
        for (let across = -5; across <= pisteAcross(route, along) + PISTE_HALF + 3; across += CELL_SIZE / 2) {
          const x = Math.floor((route.valley.x + Math.sin(route.upYaw) * along + Math.cos(route.upYaw) * across) / CELL_SIZE + city.width / 2);
          const y = Math.floor((route.valley.z + Math.cos(route.upYaw) * along - Math.sin(route.upYaw) * across) / CELL_SIZE + city.height / 2);
          if (x >= 0 && y >= 0 && x < city.width && y < city.height) corridor.add(y * city.width + x);
        }
      }
      route.poles.forEach((pole, idx) => {
        if (cellTaken(city, pole.x, pole.z)) return;
        const faceYaw = route.upYaw + (pole.side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
        this.liftPoles.push({ x: pole.x, y: pole.y, z: pole.z, yaw: faceYaw, plates: idx % 2 === 0 });
      });
    }
    this.corridor = [...corridor];
    used.forEach((count, id) => {
      if (count === 0) return;
      const mesh = new THREE.InstancedMesh(compose(carrierParts(id)), this.liftMat, count);
      mesh.frustumCulled = false;
      const paint = new THREE.Color();
      for (let i = 0; i < count; i += 1) mesh.setColorAt(i, paint.setHex(id === 2 ? CABIN_PAINTS[i % CABIN_PAINTS.length]! : 0xffffff));
      this.chairMeshes.set(id, mesh);
      this.chairGroup.add(mesh);
    });
    if (riders === 0) return;
    for (let look = 0; look < RIDER_LOOKS; look += 1) {
      const mesh = new THREE.InstancedMesh(liftRider(look), this.liftMat, riders);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.riderMeshes.push(mesh);
      this.chairGroup.add(mesh);
    }
  }

  /** Guests on lifts and runs, for drawing them simpler when they are far away. */
  guests(into: THREE.InstancedMesh[]): void {
    into.push(...this.riderMeshes, ...this.piste.guests);
  }

  private moveLifts(dt: number): void {
    const spot = this.chairSpot;
    const dummy = this.dummy;
    const riders = this.riderMeshes.map(() => 0);
    for (const lift of this.lifts) {
      const mesh = this.chairMeshes.get(lift.model.id)!;
      const loop = lift.line.loop;
      lift.run = (lift.run + lift.model.speed * dt) % loop;
      const gap = loop / lift.chairs;
      const seats = RIDER_SPOTS[lift.model.id]!;
      let seated = 0;
      for (let i = 0; i < lift.chairs; i += 1) {
        const distance = (lift.run + i * gap) % loop;
        lift.line.place(distance, spot);
        dummy.position.set(spot.x, spot.y, spot.z);
        dummy.rotation.set(0, spot.yaw, Math.sin(this.animTime * 1.6 + i * 2.3) * 0.035, "YXZ");
        const taken = playerSeat.cell === lift.cell && Math.abs(distance - playerSeat.along) < 7;
        dummy.scale.setScalar(taken ? 0 : 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(lift.first + i, dummy.matrix);
        // Guests ride up and get off at the top
        if (taken || distance > lift.line.length || i % 5 === 3) continue;
        for (let s = 0; s < seats.length && seated < MAX_RIDERS; s += 1) {
          if ((i * 3 + s * 5) % 4 === 1) continue;
          const look = (i + s * 3) % RIDER_LOOKS;
          this.riderMatrix.makeTranslation(seats[s]![0], -1.92, seats[s]![1]).premultiply(dummy.matrix);
          this.riderMeshes[look]!.setMatrixAt(riders[look]!++, this.riderMatrix);
          seated += 1;
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.riderMeshes.forEach((mesh, look) => {
      mesh.count = riders[look]!;
      mesh.instanceMatrix.needsUpdate = true;
    });
    dummy.rotation.set(0, 0, 0, "XYZ");
  }

  /** Receive a real-time multiplayer snowboarder pose from another player in the room. */
  setRemoteSnowboarder(pose: SnowboardPosePayload): void {
    let vis = this.remotes.get(pose.playerId);
    const skate = pose.gear === "skate";
    if (vis && vis.skate !== skate) {
      this.removeRemoteSnowboarder(pose.playerId);
      vis = undefined;
    }
    if (!vis) {
      const look = makeWinterAvatarConfig(pose.lookSeed || 11);
      const rig = skate ? buildSkater(look, 0.6) : buildAvatarRig(look, { articulated: true, detail: 0.6 });
      const wrapped = skate ? new THREE.Group() : addWinterGearToRig(rig, 0x2e86c1, true);
      if (skate) {
        wrapped.add(rig, buildSkateboard());
      }
      wrapped.scale.setScalar(skate ? SKATE_SCALE : SNOW_RIDER_SCALE);
      this.remoteGroup.add(wrapped);
      vis = {
        playerId: pose.playerId,
        name: pose.name,
        group: wrapped,
        targetPos: new THREE.Vector3(pose.x, pose.y, pose.z),
        curPos: new THREE.Vector3(pose.x, pose.y, pose.z),
        targetYaw: pose.yaw,
        curYaw: pose.yaw,
        targetPitch: pose.pitch,
        targetRoll: pose.roll,
        grinding: pose.grinding,
        airborne: pose.airborne,
        lastSeenMs: performance.now(),
        skate,
        animator: new RiderAnimator(rig, skate ? SKATE_RIDER : SNOW_RIDER),
        speed: pose.speed,
        trick: pose.trick,
        curPitch: pose.pitch,
        curRoll: pose.roll,
        airTime: 0,
      };
      this.remotes.set(pose.playerId, vis);
    }
    vis.targetPos.set(pose.x, pose.y, pose.z);
    vis.targetYaw = pose.yaw;
    vis.targetPitch = pose.pitch;
    vis.targetRoll = pose.roll;
    vis.grinding = pose.grinding;
    vis.airborne = pose.airborne;
    vis.speed = pose.speed;
    vis.trick = pose.trick;
    vis.lastSeenMs = performance.now();
  }

  removeRemoteSnowboarder(playerId: string): void {
    const vis = this.remotes.get(playerId);
    if (!vis) return;
    this.remoteGroup.remove(vis.group);
    this.disposeObject(vis.group);
    this.remotes.delete(playerId);
  }

  /** Advance chairlift motion, snow cannon mist plumes, and multiplayer snowboarder interpolation. */
  update(dt: number, city: CityState | null, light = 1, night = 0): void {
    this.lights.update(night);
    const safeDt = Math.min(0.08, Math.max(0.001, dt));
    this.animTime += safeDt;

    // 1. Chairs along the rope
    if (city && this.lifts.length > 0) this.moveLifts(safeDt);

    // 2. People on the run, groomer and the snow from the cannons
    this.piste.update(safeDt);
    if (this.cannonsOn > 0) this.plumes.update(this.animTime, light);

    // 3. Interpolate multiplayer remote snowboarders & expire stale ones (> 8s)
    const now = performance.now();
    const blend = Math.min(1, safeDt * 12);
    for (const [id, vis] of this.remotes) {
      if (now - vis.lastSeenMs > 8000) {
        this.removeRemoteSnowboarder(id);
        continue;
      }
      vis.curPos.lerp(vis.targetPos, blend);
      let dYaw = vis.targetYaw - vis.curYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      vis.curYaw += dYaw * blend;
      vis.group.position.copy(vis.curPos);
      vis.curPitch += wrapAngle(vis.targetPitch - vis.curPitch) * blend;
      vis.curRoll += wrapAngle(vis.targetRoll - vis.curRoll) * blend;
      vis.group.rotation.set(vis.curPitch, vis.curYaw, vis.curRoll, "YXZ");
      vis.airTime = vis.airborne ? vis.airTime + safeDt : 0;
      const crashed = vis.trick === "STURZ";
      vis.animator.update(safeDt, {
        mode: crashed ? "crash" : "ride",
        boardY: vis.curPos.y,
        lean: Math.max(-1, Math.min(1, -vis.curRoll / 0.62)),
        roll: vis.curRoll,
        speed: Math.min(1, vis.speed / 30),
        airborne: vis.airborne,
        airTime: vis.airTime,
        spinRate: vis.airborne ? Math.max(-9, Math.min(9, (dYaw * blend) / safeDt)) : 0,
        flip: vis.trick === "BACKFLIP" ? 0.5 : 0,
        grab: vis.trick === "INDY GRAB" ? "indy" : "none",
        grinding: vis.grinding,
      });
    }
  }

  activePlumeCount(): number {
    return this.cannonsOn;
  }

  remoteCount(): number {
    return this.remotes.size;
  }

  /** Lift in hand: the real stations, towers and rope, red while it cannot be built. */
  setPreview(city: CityState, valleyCell: number | null, summitCell: number | null, valid: boolean, model = 0, moving: "valley" | "summit" | null = null): void {
    const sig = `${moving}:${valleyCell ?? -1}:${summitCell ?? -1}:${valid ? 1 : 0}:${model}:td${city.terrainDeltas?.rev ?? 0}:${city.revision}`;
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
    const route = skiSpanRoute(city, valleyCell, summitCell);
    this.previewGroup.add(new THREE.Mesh(new RopeLine(city, route).geometry(model), material));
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
    disposeObject3D(obj, new Set([...this.sharedGeos, ...riderShapes]), this.sharedMats);
    obj.traverse((node) => (node as THREE.InstancedMesh).isInstancedMesh && (node as THREE.InstancedMesh).dispose());
  }

  dispose(): void {
    this.clearGroup(this.liftsGroup);
    for (const mesh of this.polesGroup.children) (mesh as THREE.InstancedMesh).dispose();
    this.polesGroup.clear();
    this.clearGroup(this.chairGroup);
    this.clearGroup(this.staffGroup);
    this.clearGroup(this.remoteGroup);
    this.remotes.clear();
    this.plumes.dispose();
    this.piste.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
    for (const t of this.poleTextures) t.dispose();
  }
}
