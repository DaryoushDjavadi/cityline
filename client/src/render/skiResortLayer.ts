/** 0.207: Dynamic 3D Ski Resort Layer — animated Sessellift with real resident riders, piste poles, active Schneekanone snow-mist plumes, alpine staff, and multiplayer remote snowboarders. */

import { buildBoardModel } from "./boardModel.ts";
import * as THREE from "three";
import { disposeObject3D } from "./dispose3d.ts";
import {
  ServiceKind,
  cellCoords,
  cellToWorld,
  cityBuildingRot,
  cityRotYaw,
  citySnowDepth,
  computeSkiRunRoute,
  isSnowCannonActive,
  localSnowDepthMeters,
  sampleLiveTerrainHeight,
  type CityState,
  type SkiRunRoute,
  type SnowboardPosePayload,
} from "../../../shared/src/index.ts";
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

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Snowboard along +Z with both bindings. */
export function buildSnowboard(accentColor: number): THREE.Group {
  const boardGroup = new THREE.Group();
  const bindMat = new THREE.MeshStandardMaterial({ color: 0x1b2024, roughness: 0.6 });
  // Twin-tip along +Z with side cut and turned-up nose and tail (rider stands sideways)
  const deck = buildBoardModel({
    length: 2.16, width: 0.5, thickness: 0.035, rocker: 0.17, flat: 1, sidecut: 0.13, print: "peaks",
    colors: { base: "#f4e7c9", a: "#" + accentColor.toString(16).padStart(6, "0"), b: "#f2b33d", ink: "#1b2024" },
  });
  deck.position.y = 0.036;
  const bindF = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.18), bindMat);
  bindF.position.set(0, 0.09, 0.32);
  const bindR = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.18), bindMat);
  bindR.position.set(0, 0.09, -0.32);

  boardGroup.add(deck, bindF, bindR);
  return boardGroup;
}

/** Attach 3D ski goggles & optional winter helmet band directly onto a buildAvatarRig character. */
export function addWinterGearToRig(rig: THREE.Group, accentColor = 0xd9452c, withBoard = false): THREE.Group {
  const goggleFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e2428, roughness: 0.45, metalness: 0.2 });
  const goggleLensMat = new THREE.MeshStandardMaterial({
    color: accentColor === 0xd9452c ? 0xff9f2e : 0x52c7f2,
    roughness: 0.14,
    metalness: 0.55,
    emissive: accentColor === 0xd9452c ? 0x5a2a04 : 0x0b3a4f,
    emissiveIntensity: 0.28,
  });
  const strapMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.65 });

  // Curved goggles that sit on the face and turn with the head
  const goggles = new THREE.Group();
  const lensSide = goggleLensMat;
  lensSide.side = THREE.DoubleSide;
  goggleFrameMat.side = THREE.DoubleSide;
  const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.219, 0.214, 0.124, 20, 1, true, -1.06, 2.12), goggleFrameMat);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.224, 0.092, 20, 1, true, -0.94, 1.88), lensSide);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 8, 28), strapMat);
  strap.rotation.x = Math.PI * 0.5;
  strap.scale.z = 1.7;
  goggles.add(frame, lens, strap);
  const head = rig.userData.head as THREE.Group | undefined;
  if (head) {
    goggles.position.set(0, 0.026, 0);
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
  route: SkiRunRoute;
  group: THREE.Group;
  chairs: Array<{ group: THREE.Group; phase: number; goingUp: boolean }>;
}

interface CannonPlumeEmitter {
  cell: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface PlumeParticle {
  emitterIdx: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
}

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
  animator: RiderAnimator;
  speed: number;
  trick: string;
  curPitch: number;
  curRoll: number;
  airTime: number;
  lastSeenMs: number;
}

const MAX_PLUME_PARTICLES = 360;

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

export class SkiResortLayer {
  readonly group = new THREE.Group();
  private readonly liftsGroup = new THREE.Group();
  private readonly staffGroup = new THREE.Group();
  private readonly remoteGroup = new THREE.Group();
  private readonly previewGroup = new THREE.Group();
  private lastPreviewSig = "";

  private lifts: LiftVisual[] = [];
  private emitters: CannonPlumeEmitter[] = [];
  private readonly particles: PlumeParticle[] = [];
  private readonly plumeMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly remotes = new Map<string, RemoteRiderVisual>();

  private lastSignature = "";
  private animTime = 0;

  // Shared materials for lift structures
  private readonly steelMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.5, metalness: 0.45 });
  private readonly cableMat = new THREE.MeshStandardMaterial({ color: 0x262c31, roughness: 0.55, metalness: 0.5 });
  private readonly chairMat = new THREE.MeshStandardMaterial({ color: 0x213f33, roughness: 0.6 });
  private readonly redMat = new THREE.MeshStandardMaterial({ color: 0xd9452c, roughness: 0.55 });
  private readonly blueMat = new THREE.MeshStandardMaterial({ color: 0x2874b5, roughness: 0.55 });
  private readonly snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.85 });
  private readonly timberMat = new THREE.MeshStandardMaterial({ color: 0x7b4e2d, roughness: 0.78 });

  // 0.208: Shared geometries for lift stations, towers, cables, chairs & piste poles (dramatically fewer GPU geometries)
  private readonly stationBaseGeo = new THREE.BoxGeometry(5.6, 0.5, 5.2);
  private readonly stationCabinGeo = new THREE.BoxGeometry(3.2, 2.8, 3.2);
  private readonly stationRoofGeo = new THREE.BoxGeometry(3.6, 0.3, 3.6);
  private readonly stationPortalGeo = new THREE.BoxGeometry(0.36, 4.8, 0.36);
  private readonly stationTopBarGeo = new THREE.BoxGeometry(3.4, 0.38, 3.2);
  private readonly stationWheelGeo = new THREE.CylinderGeometry(1.45, 1.45, 0.2, 16);
  private readonly towerMastGeo = new THREE.CylinderGeometry(0.24, 0.38, 6.6, 8);
  private readonly towerCrossGeo = new THREE.BoxGeometry(4.4, 0.32, 0.42);
  private readonly towerSheaveGeo = new THREE.BoxGeometry(0.32, 0.34, 1.4);
  private readonly cableUnitGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 5);
  private readonly chairHangerGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.55, 6);
  private readonly chairSeatGeo = new THREE.BoxGeometry(1.45, 0.14, 0.72);
  private readonly chairBackGeo = new THREE.BoxGeometry(1.45, 0.75, 0.12);
  private readonly chairBarGeo = new THREE.BoxGeometry(1.45, 0.06, 0.06);
  private readonly pistePoleGeo = new THREE.CylinderGeometry(0.08, 0.085, 2.55, 8);
  private readonly pisteFlagGeo = new THREE.BoxGeometry(0.42, 0.24, 0.05);
  private readonly poleCapGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.14, 8);
  private readonly meterPlateGeo = new THREE.PlaneGeometry(0.56, 0.32);
  private readonly snowMoundGeo = new THREE.ConeGeometry(0.95, 1.0, 10);
  private readonly snowPoleMat: THREE.MeshStandardMaterial;
  private readonly reflectorMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x8a5200, emissiveIntensity: 0.45, roughness: 0.3 });
  private readonly plate1mMat: THREE.MeshBasicMaterial;
  private readonly plate2mMat: THREE.MeshBasicMaterial;
  private readonly poleTextures: THREE.Texture[] = [];
  private readonly upAxis = new THREE.Vector3(0, 1, 0);
  private readonly tmpDir = new THREE.Vector3();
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
      this.stationBaseGeo,
      this.stationCabinGeo,
      this.stationRoofGeo,
      this.stationPortalGeo,
      this.stationTopBarGeo,
      this.stationWheelGeo,
      this.towerMastGeo,
      this.towerCrossGeo,
      this.towerSheaveGeo,
      this.cableUnitGeo,
      this.chairHangerGeo,
      this.chairSeatGeo,
      this.chairBackGeo,
      this.chairBarGeo,
      this.pistePoleGeo,
      this.pisteFlagGeo,
    ]);
    this.sharedMats = new Set<THREE.Material>([
      this.steelMat,
      this.cableMat,
      this.chairMat,
      this.redMat,
      this.blueMat,
      this.snowMat,
      this.timberMat,
      this.snowPoleMat,
      this.reflectorMat,
      this.plate1mMat,
      this.plate2mMat,
    ]);
    this.group.name = "ski-resort-layer";
    this.group.add(this.liftsGroup, this.staffGroup, this.remoteGroup, this.previewGroup);

    const plumeGeo = new THREE.IcosahedronGeometry(0.42, 0);
    const plumeMat = new THREE.MeshBasicMaterial({
      color: 0xf7fbff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.plumeMesh = new THREE.InstancedMesh(plumeGeo, plumeMat, MAX_PLUME_PARTICLES);
    this.plumeMesh.count = 0;
    this.plumeMesh.frustumCulled = false;
    this.plumeMesh.renderOrder = 6;
    this.group.add(this.plumeMesh);

    for (let i = 0; i < MAX_PLUME_PARTICLES; i += 1) {
      this.particles.push({
        emitterIdx: 0,
        x: 0,
        y: -99,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: Math.random() * 1.4,
        maxAge: 0.9 + Math.random() * 0.8,
        scale: 0.5,
      });
    }
  }

  /** Sync placed SkiLifts, SnowCannons, SkiLodges & SkiRentals when city changes. */
  sync(city: CityState): void {
    const parts: string[] = [];
    const liftCells: number[] = [];
    const cannonCells: number[] = [];
    const staffCells: Array<{ cell: number; kind: number }> = [];

    for (let i = 0; i < city.services.length; i += 1) {
      const s = city.services[i];
      if (s === ServiceKind.SkiLift) {
        liftCells.push(i);
        const sc = city.progress?.skiLifts?.[i]?.summitCell ?? -1;
        parts.push("L" + i + ":" + (cityBuildingRot(city, i) ?? -1) + ":" + sc);
      } else if (s === ServiceKind.SnowCannon) {
        const active = isSnowCannonActive(city, i) ? 1 : 0;
        if (active) cannonCells.push(i);
        parts.push("C" + i + ":" + active + ":" + (cityBuildingRot(city, i) ?? -1));
      } else if (s === ServiceKind.SkiLodge || s === ServiceKind.SkiRental) {
        staffCells.push({ cell: i, kind: s });
        parts.push("S" + i + ":" + s);
      }
    }
    const sig = parts.join(",") + "|td:" + (city.terrainDeltas?.rev ?? 0) + "|sn:" + Math.round(citySnowDepth(city) / 5);
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    // Rebuild lifts
    this.clearGroup(this.liftsGroup);
    this.lifts = [];
    for (const cell of liftCells) {
      const route = computeSkiRunRoute(city, cell);
      this.lifts.push(this.buildLiftVisual(city, route));
    }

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

      const rig = buildAvatarRig(makeWinterAvatarConfig(entry.cell * 7 + idx + 3));
      addWinterGearToRig(rig, entry.kind === ServiceKind.SkiLodge ? 0xd9452c : 0x2e86c1, false);
      rig.scale.setScalar(1.35);
      rig.position.set(sx, sy + 0.25, sz);
      rig.rotation.y = yaw;
      this.staffGroup.add(rig);
    }

    // Rebuild active SnowCannon emitters
    this.emitters = [];
    for (const cell of cannonCells) {
      const { x, y } = cellCoords(city, cell);
      const spot = cellToWorld(city, x, y);
      const sy = sampleLiveTerrainHeight(city, spot.x, spot.z);
      const rot = cityBuildingRot(city, cell);
      const yaw = rot !== null ? cityRotYaw(rot) : 0;
      this.emitters.push({ cell, x: spot.x, y: sy + 2.55, z: spot.z, yaw });
    }
    // Place a Schwarzwald snow-depth gauge pole beside each SnowCannon so players can read valley snow accumulation live!
    for (let i = 0; i < city.services.length; i += 1) {
      if (city.services[i] !== ServiceKind.SnowCannon) continue;
      const { x, y } = cellCoords(city, i);
      const spot = cellToWorld(city, x, y);
      const rot = cityBuildingRot(city, i);
      const yaw = rot !== null ? cityRotYaw(rot) : 0;
      const px = spot.x + Math.sin(yaw) * 4.2 + Math.cos(yaw) * 2.2;
      const pz = spot.z + Math.cos(yaw) * 4.2 - Math.sin(yaw) * 2.2;
      const py = sampleLiveTerrainHeight(city, px, pz);
      this.liftsGroup.add(this.buildSnowDepthPole(city, px, py, pz, yaw + Math.PI * 0.5, true));
    }
    this.plumeMesh.visible = this.emitters.length > 0;
  }

  private buildLiftVisual(city: CityState, route: SkiRunRoute): LiftVisual {
    const group = new THREE.Group();
    const { valley, summit, upYaw, length, poles } = route;
    const dx = summit.x - valley.x;
    const dz = summit.z - valley.z;
    const perpX = Math.cos(upYaw);
    const perpZ = -Math.sin(upYaw);
    const cableHalfSep = 1.65;

    // 1. Summit station cabin & red bullwheel
    const summitGrp = new THREE.Group();
    summitGrp.position.set(summit.x, summit.y, summit.z);
    summitGrp.rotation.y = upYaw + Math.PI;
    const base = new THREE.Mesh(this.stationBaseGeo, this.steelMat);
    base.position.y = 0.25;
    const cabin = new THREE.Mesh(this.stationCabinGeo, this.timberMat);
    cabin.position.set(-1.1, 1.8, -0.4);
    const roof = new THREE.Mesh(this.stationRoofGeo, this.snowMat);
    roof.position.set(-1.1, 3.35, -0.4);
    const portalL = new THREE.Mesh(this.stationPortalGeo, this.steelMat);
    portalL.position.set(1.2, 2.5, -1.1);
    const portalR = new THREE.Mesh(this.stationPortalGeo, this.steelMat);
    portalR.position.set(1.2, 2.5, 1.1);
    const topBar = new THREE.Mesh(this.stationTopBarGeo, this.chairMat);
    topBar.position.set(1.2, 4.85, 0);
    const wheel = new THREE.Mesh(this.stationWheelGeo, this.redMat);
    wheel.position.set(1.2, 4.35, 0);
    summitGrp.add(base, cabin, roof, portalL, portalR, topBar, wheel);
    group.add(summitGrp);

    // 2. Intermediate 3D steel lift towers
    const towerCount = Math.max(2, Math.min(12, Math.floor(length / 36)));
    const cablePtsUp: THREE.Vector3[] = [];
    const cablePtsDown: THREE.Vector3[] = [];
    for (let i = 0; i <= towerCount + 1; i += 1) {
      const t = i / (towerCount + 1);
      const wx = valley.x + dx * t;
      const wz = valley.z + dz * t;
      const wy = sampleLiveTerrainHeight(city, wx, wz);
      const towerTopY = wy + (i === 0 || i === towerCount + 1 ? 4.4 : 6.4);

      cablePtsUp.push(new THREE.Vector3(wx + perpX * cableHalfSep, towerTopY, wz + perpZ * cableHalfSep));
      cablePtsDown.push(new THREE.Vector3(wx - perpX * cableHalfSep, towerTopY, wz - perpZ * cableHalfSep));

      if (i > 0 && i <= towerCount) {
        const tower = new THREE.Group();
        tower.position.set(wx, wy, wz);
        tower.rotation.y = upYaw;
        const mast = new THREE.Mesh(this.towerMastGeo, this.steelMat);
        mast.position.y = 3.3;
        const cross = new THREE.Mesh(this.towerCrossGeo, this.steelMat);
        cross.position.y = 6.35;
        const sheaveL = new THREE.Mesh(this.towerSheaveGeo, this.redMat);
        sheaveL.position.set(-cableHalfSep, 6.45, 0);
        const sheaveR = new THREE.Mesh(this.towerSheaveGeo, this.redMat);
        sheaveR.position.set(cableHalfSep, 6.45, 0);
        tower.add(mast, cross, sheaveL, sheaveR);
        group.add(tower);
      }
    }

    // 3. Overhead dual steel cables
    for (const pts of [cablePtsUp, cablePtsDown]) {
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        const segLen = a.distanceTo(b);
        const seg = new THREE.Mesh(this.cableUnitGeo, this.cableMat);
        seg.scale.set(1, segLen, 1);
        seg.position.copy(a).add(b).multiplyScalar(0.5);
        this.tmpDir.copy(b).sub(a).normalize();
        seg.quaternion.setFromUnitVectors(this.upAxis, this.tmpDir);
        group.add(seg);
      }
    }

    // 4. Moving 2-seater chairs carrying real resident character models (buildAvatarRig!)
    const chairs: LiftVisual["chairs"] = [];
    const chairsPerSide = Math.max(4, Math.min(10, Math.floor(length / 45)));
    for (let i = 0; i < chairsPerSide * 2; i += 1) {
      const goingUp = i < chairsPerSide;
      const phase = (i % chairsPerSide) / chairsPerSide;
      const chair = new THREE.Group();

      const hanger = new THREE.Mesh(this.chairHangerGeo, this.steelMat);
      hanger.position.y = -0.78;
      const seat = new THREE.Mesh(this.chairSeatGeo, this.chairMat);
      seat.position.set(0, -1.55, 0);
      const back = new THREE.Mesh(this.chairBackGeo, this.chairMat);
      back.position.set(0, -1.2, -0.32);
      const bar = new THREE.Mesh(this.chairBarGeo, this.redMat);
      bar.position.set(0, -1.12, 0.34);
      chair.add(hanger, seat, back, bar);

      // Put real winter resident riders on uphill chairs!
      if (goingUp) {
        const rider = buildAvatarRig(makeWinterAvatarConfig(route.liftCell * 13 + i * 5 + 1), { articulated: true });
        poseSitting(rider, LIFT_SEAT);
        addWinterGearToRig(rider, i % 2 === 0 ? 0xd9452c : 0x2e86c1, false);
        rider.scale.setScalar(0.86);
        rider.position.set(i % 2 === 0 ? -0.24 : 0.24, -1.92, 0.2);
        const board = buildSnowboard(i % 2 === 0 ? 0xd9452c : 0x2e86c1);
        board.scale.setScalar(0.74);
        board.position.set(0, LIFT_BOARD_Y, LIFT_BOARD_Z);
        board.rotation.y = Math.PI * 0.5;
        rider.add(board);
        chair.add(rider);
      }

      group.add(chair);
      chairs.push({ group: chair, phase, goingUp });
    }

    // 5. Schwarzwald-style red/white reflective snow-depth poles (Lawinenstäbe) lining the downhill ski corridor
    for (let idx = 0; idx < poles.length; idx += 1) {
      const pole = poles[idx]!;
      const faceYaw = upYaw + (pole.side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
      const snowPole = this.buildSnowDepthPole(city, pole.x, pole.y, pole.z, faceYaw, idx % 2 === 0);
      group.add(snowPole);
    }

    this.liftsGroup.add(group);
    return { cell: route.liftCell, route, group, chairs };
  }

  /**
   * Build a Schwarzwald-style reflective red-white striped snow-depth pole (2.5m scale, 25cm bands)
   * anchored at bare terrain height with 1m/2m meter plates and a rising snow-depth collar at local snow height.
   */
  private buildSnowDepthPole(
    city: CityState,
    x: number,
    bareY: number,
    z: number,
    faceYaw: number,
    showPlates: boolean,
  ): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, bareY, z);
    g.rotation.y = faceYaw;

    // Striped 2.5m measurement pole anchored on bare ground
    const shaft = new THREE.Mesh(this.pistePoleGeo, this.snowPoleMat);
    shaft.position.y = 1.275;
    g.add(shaft);

    // Reflective amber/yellow Schwarzwald cap at top
    const cap = new THREE.Mesh(this.poleCapGeo, this.reflectorMat);
    cap.position.y = 2.58;
    g.add(cap);

    // Meter-marker plates at 1.0 m and 2.0 m above bare ground
    if (showPlates) {
      const p1 = new THREE.Mesh(this.meterPlateGeo, this.plate1mMat);
      p1.position.set(0.34, 1.0, 0);
      const p2 = new THREE.Mesh(this.meterPlateGeo, this.plate2mMat);
      p2.position.set(0.34, 2.0, 0);
      g.add(p1, p2);
    }

    // Rising snow-drift collar around the pole base so snow visibly buries the lower red-white bands
    const snowM = localSnowDepthMeters(city, x, z, bareY);
    if (snowM >= 0.06) {
      const visH = Math.min(2.35, snowM);
      const mound = new THREE.Mesh(this.snowMoundGeo, this.snowMat);
      mound.scale.set(0.55 + Math.min(0.65, visH * 0.35), visH, 0.55 + Math.min(0.65, visH * 0.35));
      mound.position.y = visH * 0.5;
      g.add(mound);
    }
    return g;
  }

  /** Receive a real-time multiplayer snowboarder pose from another player in the room. */
  setRemoteSnowboarder(pose: SnowboardPosePayload): void {
    let vis = this.remotes.get(pose.playerId);
    if (!vis) {
      const rig = buildAvatarRig(makeWinterAvatarConfig(pose.lookSeed || 11), { articulated: true });
      const wrapped = addWinterGearToRig(rig, 0x2e86c1, true);
      wrapped.scale.setScalar(SNOW_RIDER_SCALE);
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
        animator: new RiderAnimator(rig, SNOW_RIDER),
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
  update(dt: number, city: CityState | null): void {
    const safeDt = Math.min(0.08, Math.max(0.001, dt));
    this.animTime += safeDt;

    // 1. Move Sessellift chairs along the cables
    if (city && this.lifts.length > 0) {
      const cableHalfSep = 1.65;
      for (const lift of this.lifts) {
        const { valley, summit, upYaw, length } = lift.route;
        const dx = summit.x - valley.x;
        const dz = summit.z - valley.z;
        const perpX = Math.cos(upYaw);
        const perpZ = -Math.sin(upYaw);
        const speedT = 6.2 / Math.max(24, length);

        for (const ch of lift.chairs) {
          ch.phase = (ch.phase + speedT * safeDt) % 1;
          const t = ch.goingUp ? ch.phase : 1 - ch.phase;
          const side = ch.goingUp ? 1 : -1;
          const wx = valley.x + dx * t + perpX * cableHalfSep * side;
          const wz = valley.z + dz * t + perpZ * cableHalfSep * side;
          const wy = sampleLiveTerrainHeight(city, wx, wz);
          const sag = Math.sin(t * Math.PI) * 0.45;
          const cableY = wy + (t < 0.08 || t > 0.92 ? 4.4 : 6.4) - sag;

          ch.group.position.set(wx, cableY, wz);
          ch.group.rotation.y = ch.goingUp ? upYaw : upYaw + Math.PI;
          ch.group.rotation.z = Math.sin(this.animTime * 1.6 + ch.phase * 12) * 0.04;
        }
      }
    }

    // 2. Animate active SnowCannon snow-mist plumes
    if (this.emitters.length > 0) {
      const nEmitters = this.emitters.length;
      const perEmitter = Math.min(MAX_PLUME_PARTICLES, nEmitters * 56);
      for (let i = 0; i < perEmitter; i += 1) {
        const p = this.particles[i]!;
        p.age += safeDt;
        if (p.age >= p.maxAge || p.y < -50) {
          const e = this.emitters[i % nEmitters]!;
          const sweep = Math.sin(this.animTime * 0.55 + e.cell) * 0.35;
          const aim = e.yaw + sweep;
          const spread = (Math.random() - 0.5) * 0.32;
          const spd = 9.5 + Math.random() * 5.5;
          p.x = e.x + Math.sin(aim) * 1.3;
          p.y = e.y;
          p.z = e.z + Math.cos(aim) * 1.3;
          p.vx = Math.sin(aim + spread) * spd;
          p.vy = 2.8 + Math.random() * 2.2;
          p.vz = Math.cos(aim + spread) * spd;
          p.age = 0;
          p.maxAge = 0.85 + Math.random() * 0.65;
          p.scale = 0.45 + Math.random() * 0.35;
        } else {
          p.x += p.vx * safeDt;
          p.y += p.vy * safeDt;
          p.z += p.vz * safeDt;
          p.vy -= 4.2 * safeDt;
          p.vx *= 1 - 0.55 * safeDt;
          p.vz *= 1 - 0.55 * safeDt;
        }
        const life = p.age / p.maxAge;
        const sc = p.scale * (0.65 + life * 1.85) * (1 - life * 0.55);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(life * 2, life * 3, 0);
        this.dummy.scale.setScalar(Math.max(0.05, sc));
        this.dummy.updateMatrix();
        this.plumeMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.plumeMesh.count = perEmitter;
      this.plumeMesh.instanceMatrix.needsUpdate = true;
      this.plumeMesh.visible = true;
    } else {
      this.plumeMesh.count = 0;
      this.plumeMesh.visible = false;
    }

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
    return this.emitters.length;
  }

  remoteCount(): number {
    return this.remotes.size;
  }

  /**
   * 0.211: Live 3D 2-point chairlift placement preview.
   * Shows Talstation ghost, Gipfelstation ghost, taut lift cable & terrain-following pylons.
   */
  setPreview(city: CityState, valleyCell: number | null, summitCell: number | null, valid: boolean): void {
    const sig = `${valleyCell ?? -1}:${summitCell ?? -1}:${valid ? 1 : 0}:td${city.terrainDeltas?.rev ?? 0}`;
    if (sig === this.lastPreviewSig) return;
    this.lastPreviewSig = sig;
    this.clearGroup(this.previewGroup);
    if (valleyCell === null) return;
    const both = summitCell !== null && summitCell !== valleyCell;

    const tintColor = valid ? 0x3ad17c : 0xef5b4c;
    const ghostMat = new THREE.MeshStandardMaterial({
      color: tintColor,
      emissive: valid ? 0x165c34 : 0x6b1d16,
      emissiveIntensity: 0.42,
      roughness: 0.5,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const cableGhostMat = new THREE.MeshBasicMaterial({
      color: valid ? 0x7effb0 : 0xff7b6b,
      transparent: true,
      opacity: 0.9,
    });

    const vc = cellCoords(city, valleyCell);
    const vw = cellToWorld(city, vc.x, vc.y);
    const vy = sampleLiveTerrainHeight(city, vw.x, vw.z);

    const vGrp = new THREE.Group();
    vGrp.position.set(vw.x, vy, vw.z);
    const vBase = new THREE.Mesh(this.stationBaseGeo, ghostMat);
    vBase.position.y = 0.25;
    const vCabin = new THREE.Mesh(this.stationCabinGeo, ghostMat);
    vCabin.position.set(-1.1, 1.8, -0.4);
    const vWheel = new THREE.Mesh(this.stationWheelGeo, cableGhostMat);
    vWheel.position.set(1.2, 4.35, 0);
    vGrp.add(vBase, vCabin, vWheel);
    this.previewGroup.add(vGrp);
    this.addStationSign(both ? "TAL" : "1. STATION", valid, vw.x, vy, vw.z);

    if (summitCell === null || summitCell === valleyCell) return;

    const sc = cellCoords(city, summitCell);
    const sw = cellToWorld(city, sc.x, sc.y);
    const sy = sampleLiveTerrainHeight(city, sw.x, sw.z);
    const dx = sw.x - vw.x;
    const dz = sw.z - vw.z;
    const length = Math.hypot(dx, dz);
    if (length < 4) return;
    const upYaw = Math.atan2(dx, dz);
    vGrp.rotation.y = upYaw;

    const sGrp = new THREE.Group();
    sGrp.position.set(sw.x, sy, sw.z);
    sGrp.rotation.y = upYaw + Math.PI;
    const sBase = new THREE.Mesh(this.stationBaseGeo, ghostMat);
    sBase.position.y = 0.25;
    const sCabin = new THREE.Mesh(this.stationCabinGeo, ghostMat);
    sCabin.position.set(-1.1, 1.8, -0.4);
    const sWheel = new THREE.Mesh(this.stationWheelGeo, cableGhostMat);
    sWheel.position.set(1.2, 4.35, 0);
    sGrp.add(sBase, sCabin, sWheel);
    this.previewGroup.add(sGrp);
    this.addStationSign("GIPFEL", valid, sw.x, sy, sw.z);

    const towerCount = Math.max(1, Math.min(12, Math.floor(length / 36)));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= towerCount + 1; i += 1) {
      const t = i / (towerCount + 1);
      const wx = vw.x + dx * t;
      const wz = vw.z + dz * t;
      const wy = sampleLiveTerrainHeight(city, wx, wz);
      const topY = wy + (i === 0 || i === towerCount + 1 ? 4.4 : 6.4);
      pts.push(new THREE.Vector3(wx, topY, wz));
      if (i > 0 && i <= towerCount) {
        const tower = new THREE.Group();
        tower.position.set(wx, wy, wz);
        tower.rotation.y = upYaw;
        const mast = new THREE.Mesh(this.towerMastGeo, ghostMat);
        mast.position.y = 3.3;
        const cross = new THREE.Mesh(this.towerCrossGeo, ghostMat);
        cross.position.y = 6.35;
        tower.add(mast, cross);
        this.previewGroup.add(tower);
      }
    }
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const seg = new THREE.Mesh(this.cableUnitGeo, cableGhostMat);
      seg.scale.set(2.2, a.distanceTo(b), 2.2);
      seg.position.copy(a).add(b).multiplyScalar(0.5);
      this.tmpDir.copy(b).sub(a).normalize();
      seg.quaternion.setFromUnitVectors(this.upAxis, this.tmpDir);
      this.previewGroup.add(seg);
    }
  }

  /** Sign on a pole above a station while placing the lift; keeps its size on screen so it reads from far away. */
  private addStationSign(text: string, valid: boolean, x: number, y: number, z: number): void {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 112;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = valid ? "#1f6b45" : "#a8352a";
    ctx.strokeStyle = "#f4ead2";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(8, 8, 368, 96, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f4ead2";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 56px system-ui, sans-serif";
    ctx.fillText(text, 192, 60, 336);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, sizeAttenuation: false, depthTest: false, transparent: true }));
    sign.material.addEventListener("dispose", () => texture.dispose());
    sign.scale.set(0.17, 0.17 * (112 / 384), 1);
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
    disposeObject3D(obj, this.sharedGeos, this.sharedMats);
  }

  dispose(): void {
    this.clearGroup(this.liftsGroup);
    this.clearGroup(this.staffGroup);
    this.clearGroup(this.remoteGroup);
    this.remotes.clear();
    this.plumeMesh.geometry.dispose();
    (this.plumeMesh.material as THREE.Material).dispose();
    this.plumeMesh.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
    for (const t of this.poleTextures) t.dispose();
  }
}
