/**
 * 3D renderer for the Santa Monica-style wave-beach Pier (progress.street pier_seg & pier_end).
 * Follows docs/STYLE.md ("Modellbau"): warm timber planks, cream railings, brick/teal/yellow stalls,
 * open-spoke Ferris wheel with upright counter-rotated gondolas, warm night lanterns, and
 * full resident/visitor character models (anglers with fishing rods, stall staff, strolling tourists).
 * Rebuilds only when the city's pier pieces change (zero per-frame geometry churn).
 */
import * as THREE from "three";
import {
  isPierStreet,
  pierPieceDeckY,
  PIER_DECK_Y,
  PIER_END_SIZE,
  PIER_PYLON_RADIUS,
  PIER_PYLON_SIDE,
  PIER_SEG_LEN,
  PIER_SEG_WIDTH,
  PIER_WHEEL_HUB_OVER_DECK,
  PIER_WHEEL_LOCAL_V,
  PIER_WHEEL_RADIUS,
  pierGroups,
  pierPieces,
  pieceTurn,
  sampleLiveTerrainHeight,
  type CityState,
  type PierWheel,
  type SkatePiece,
} from "../../../shared/src/index.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { buildAvatarRig, disposeObjectTree } from "./avatarBuilder.ts";
import { STYLE } from "./modelStyle.ts";

const WHEEL_GONDOLAS = 10;
/** Radians per second (~42 s per full turn — relaxed scenic view). */
export const PIER_WHEEL_SPEED = (Math.PI * 2) / 42;

const WOOD_PLANK_A = 0xb98452;
const WOOD_PLANK_B = 0xa87344;
const WOOD_BEAM = 0x7c5032;
const WOOD_PYLON = 0x67432a;
const WATER_BAND = 0x5b4c58;

const GONDOLA_COLORS = [STYLE.brick, STYLE.yellow, STYLE.teal, STYLE.tile, STYLE.cream];

interface WheelAnim {
  rim: THREE.Group;
  gondolas: THREE.Group[];
  worldX: number;
  worldZ: number;
}

interface WalkerAnim {
  deckY: number;
  root: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftKnee: THREE.Object3D | null;
  rightKnee: THREE.Object3D | null;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftElbow: THREE.Object3D | null;
  rightElbow: THREE.Object3D | null;
  ax: number;
  az: number;
  ux: number;
  uz: number;
  len: number;
  dist: number;
  dir: 1 | -1;
  speed: number;
  yaw: number;
  stride: number;
  pause: number;
  phase: number;
}

interface AnglerAnim {
  rod: THREE.Object3D;
  phase: number;
}

function makeMat(color: number, roughness = 0.72, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makePierSignMat(): THREE.MeshStandardMaterial {
  if (typeof document === "undefined") return makeMat(STYLE.teal, 0.65);
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#2f9c9c";
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = "#f5b83a";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 80);
    ctx.fillStyle = "#faf6ee";
    ctx.font = "900 58px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("P I E R", 256, 51);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0.05 });
}

let activeUnitBox: THREE.BoxGeometry | null = null;
function addBox(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = true): THREE.Mesh {
  const m = new THREE.Mesh(activeUnitBox ?? new THREE.BoxGeometry(1, 1, 1), mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(parent: THREE.Object3D, rt: number, rb: number, h: number, x: number, y: number, z: number, mat: THREE.Material, segs = 8, cast = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildBench(parent: THREE.Object3D, x: number, y: number, z: number, yaw: number, woodMat: THREE.Material, plumMat: THREE.Material): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  addBox(g, 1.9, 0.09, 0.48, 0, 0.46, 0, woodMat);
  addBox(g, 1.9, 0.36, 0.08, 0, 0.72, -0.2, woodMat);
  addBox(g, 0.1, 0.46, 0.44, -0.78, 0.23, 0, plumMat);
  addBox(g, 0.1, 0.46, 0.44, 0.78, 0.23, 0, plumMat);
  parent.add(g);
}

function buildLamp(parent: THREE.Object3D, x: number, y: number, z: number, plumMat: THREE.Material, bulbMat: THREE.Material): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addCyl(g, 0.07, 0.11, 2.7, 0, 1.35, 0, plumMat, 6);
  addBox(g, 0.38, 0.08, 0.38, 0, 2.72, 0, plumMat, false);
  const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), bulbMat);
  bulb.position.set(0, 2.92, 0);
  g.add(bulb);
  addCyl(g, 0.04, 0.26, 0.2, 0, 3.16, 0, plumMat, 6, false);
  parent.add(g);
}

function buildFoodStall(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  yaw: number,
  wallHex: number,
  stripeA: number,
  stripeB: number,
  staffSeed: string,
  mats: { cream: THREE.Material; wood: THREE.Material; plum: THREE.Material; bulb: THREE.Material },
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const wallMat = makeMat(wallHex, 0.74);
  const matA = makeMat(stripeA, 0.65);
  const matB = makeMat(stripeB, 0.65);

  addBox(g, 3.4, 1.05, 2.2, 0, 0.525, 0, wallMat);
  addBox(g, 3.55, 0.12, 0.55, 0, 1.1, 0.92, mats.wood);
  addBox(g, 3.4, 1.55, 0.22, 0, 1.82, -0.98, wallMat);
  addBox(g, 0.16, 1.55, 2.2, -1.62, 1.82, 0, wallMat);
  addBox(g, 0.16, 1.55, 2.2, 1.62, 1.82, 0, wallMat);
  addBox(g, 1.7, 0.65, 0.08, 0, 1.95, -0.84, mats.plum, false);
  addBox(g, 1.45, 0.1, 0.09, 0, 2.1, -0.82, mats.cream, false);
  addBox(g, 1.15, 0.08, 0.09, -0.1, 1.92, -0.82, mats.bulb, false);
  addBox(g, 3.7, 0.24, 2.55, 0, 2.68, 0.05, mats.cream);
  for (let i = 0; i < 6; i += 1) {
    const sx = -1.45 + i * 0.58;
    const awning = addBox(g, 0.56, 0.1, 0.95, sx, 2.48, 1.48, i % 2 === 0 ? matA : matB, true);
    awning.rotation.x = 0.28;
  }
  addBox(g, 2.8, 0.08, 0.12, 0, 2.42, 0.98, mats.bulb, false);

  const rig = buildAvatarRig(defaultAvatarForSeed(staffSeed));
  rig.position.set(0, 0, -0.15);
  rig.scale.setScalar(1.02);
  g.add(rig);
  parent.add(g);
}

function buildFerrisWheel(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  mats: { cream: THREE.Material; white: THREE.Material; brick: THREE.Material; yellow: THREE.Material; teal: THREE.Material; plum: THREE.Material; bulb: THREE.Material },
): WheelAnim {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const R = PIER_WHEEL_RADIUS;
  const hubY = PIER_WHEEL_HUB_OVER_DECK;

  addBox(g, 6.2, 0.22, 4.4, 0, 0.11, 0, mats.cream);
  addBox(g, 1.7, 2.1, 1.5, -3.5, 1.05, -1.2, mats.brick);
  addBox(g, 2.0, 0.22, 1.8, -3.5, 2.18, -1.2, mats.yellow);
  addBox(g, 1.0, 0.75, 0.08, -3.5, 1.4, -0.42, mats.cream, false);

  const legLen = Math.hypot(3.0, hubY);
  const legTilt = Math.atan2(3.0, hubY);
  for (const sideZ of [-1.25, 1.25]) {
    for (const signX of [-1, 1]) {
      const leg = addBox(g, 0.34, legLen, 0.34, signX * 1.5, hubY * 0.5, sideZ, mats.white);
      leg.rotation.z = signX * legTilt;
    }
    addBox(g, 3.6, 0.24, 0.26, 0, hubY * 0.42, sideZ, mats.cream);
  }
  const axle = addCyl(g, 0.38, 0.38, 3.1, 0, hubY, 0, mats.teal, 10);
  axle.rotation.x = Math.PI / 2;

  const rim = new THREE.Group();
  rim.position.set(0, hubY, 0);
  g.add(rim);

  for (const rimZ of [-0.72, 0.72]) {
    for (let i = 0; i < WHEEL_GONDOLAS; i += 1) {
      const a0 = (i / WHEEL_GONDOLAS) * Math.PI * 2;
      const a1 = ((i + 1) / WHEEL_GONDOLAS) * Math.PI * 2;
      const mx = (Math.cos(a0) + Math.cos(a1)) * 0.5;
      const my = (Math.sin(a0) + Math.sin(a1)) * 0.5;
      const chord = 2 * R * Math.sin(Math.PI / WHEEL_GONDOLAS);
      const seg = addBox(rim, chord + 0.08, 0.22, 0.16, mx * R, my * R, rimZ, mats.white, true);
      seg.rotation.z = Math.atan2(Math.sin(a1) - Math.sin(a0), Math.cos(a1) - Math.cos(a0));
      const rIn = R * 0.65;
      const chordIn = 2 * rIn * Math.sin(Math.PI / WHEEL_GONDOLAS);
      const segIn = addBox(rim, chordIn + 0.06, 0.14, 0.12, mx * rIn, my * rIn, rimZ, mats.teal, false);
      segIn.rotation.z = seg.rotation.z;
    }
  }

  const gondolas: THREE.Group[] = [];
  for (let i = 0; i < WHEEL_GONDOLAS; i += 1) {
    const a = (i / WHEEL_GONDOLAS) * Math.PI * 2;
    const cx = Math.cos(a) * R;
    const cy = Math.sin(a) * R;
    for (const rimZ of [-0.72, 0.72]) {
      const spoke = addBox(rim, R, 0.12, 0.12, cx * 0.5, cy * 0.5, rimZ, mats.cream, false);
      spoke.rotation.z = a;
      const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.bulb);
      bulb.position.set(cx * 1.03, cy * 1.03, rimZ * 1.12);
      rim.add(bulb);
    }
    const bar = addCyl(rim, 0.06, 0.06, 1.55, cx, cy, 0, mats.plum, 6, false);
    bar.rotation.x = Math.PI / 2;
    const gond = new THREE.Group();
    gond.position.set(cx, cy, 0);
    const gMat = makeMat(GONDOLA_COLORS[i % GONDOLA_COLORS.length]!, 0.62);
    addBox(gond, 0.08, 0.9, 0.08, -0.55, -0.45, 0, mats.plum, false);
    addBox(gond, 0.08, 0.9, 0.08, 0.55, -0.45, 0, mats.plum, false);
    addBox(gond, 1.35, 0.68, 1.18, 0, -1.24, 0, gMat, true);
    addBox(gond, 1.4, 0.1, 1.24, 0, -0.88, 0, mats.cream, false);
    addBox(gond, 1.44, 0.1, 1.26, 0, -0.02, 0, mats.white, false);
    rim.add(gond);
    gondolas.push(gond);
  }
  parent.add(g);
  return { rim, gondolas, worldX: x, worldZ: z };
}

export class PierLayer {
  readonly group = new THREE.Group();
  private readonly built = new THREE.Group();
  private readonly preview = new THREE.Group();
  private sign = "";
  private previewSign = "";
  private wheels: WheelAnim[] = [];
  private walkers: WalkerAnim[] = [];
  private anglers: AnglerAnim[] = [];
  private bulbMat: THREE.MeshStandardMaterial;
  private wheelAngle = 0;
  private clock = 0;

  constructor() {
    this.group.name = "pier-layer";
    this.bulbMat = new THREE.MeshStandardMaterial({
      color: STYLE.lamp,
      emissive: STYLE.lamp,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    this.group.add(this.built, this.preview);
  }

  sync(city: CityState): boolean {
    const pieces = pierPieces(city);
    const nextSign = pieces.length === 0 ? "" : pieces.map((p) => p.k + ":" + p.x + "," + p.z + "," + p.r + "," + p.c).join("|");
    if (nextSign === this.sign) return false;
    this.sign = nextSign;
    this.rebuild(city);
    return true;
  }

  private rebuild(city: CityState): void {
    disposeObjectTree(this.built);
    this.built.clear();
    this.wheels = [];
    this.walkers = [];
    this.anglers = [];

    const groups = pierGroups(city);
    if (groups.length === 0) return;
    activeUnitBox = new THREE.BoxGeometry(1, 1, 1);

    const plankA = makeMat(WOOD_PLANK_A, 0.82);
    const plankB = makeMat(WOOD_PLANK_B, 0.82);
    const beamMat = makeMat(WOOD_BEAM, 0.86);
    const pylonMat = makeMat(WOOD_PYLON, 0.9);
    const wetMat = makeMat(WATER_BAND, 0.72);
    const creamMat = makeMat(STYLE.cream, 0.72);
    const whiteMat = makeMat(STYLE.white, 0.68);
    const brickMat = makeMat(STYLE.brick, 0.7);
    const yellowMat = makeMat(STYLE.yellow, 0.68);
    const tealMat = makeMat(STYLE.teal, 0.68);
    const plumMat = makeMat(STYLE.plum, 0.78);
    const lineMat = makeMat(STYLE.white, 0.5);
    const mats = { cream: creamMat, white: whiteMat, wood: beamMat, brick: brickMat, yellow: yellowMat, teal: tealMat, plum: plumMat, bulb: this.bulbMat };

    groups.forEach((grp, gIdx) => {
      grp.segs.forEach((seg, sIdx) => {
        const sg = new THREE.Group();
        sg.position.set(seg.x, 0, seg.z);
        sg.rotation.y = (seg.r * Math.PI) / 4;
        const isShore = seg === grp.shoreSeg;
        const deckY = pierPieceDeckY(seg);

        const plankCount = 8;
        const pLen = PIER_SEG_LEN / plankCount;
        for (let i = 0; i < plankCount; i += 1) {
          const vz = -PIER_SEG_LEN / 2 + pLen * (i + 0.5);
          if (isShore && vz < -PIER_SEG_LEN / 2 + 7.4) continue;
          addBox(sg, PIER_SEG_WIDTH, 0.24, pLen - 0.06, 0, deckY - 0.12, vz, i % 2 === 0 ? plankA : plankB);
        }
        for (const ux of [-2.7, 0, 2.7]) {
          const len = isShore ? PIER_SEG_LEN - 7.2 : PIER_SEG_LEN;
          const offV = isShore ? 3.6 : 0;
          addBox(sg, 0.34, 0.42, len, ux, deckY - 0.42, offV, beamMat);
        }

        if (isShore) {
          const { sin, cos } = pieceTurn(seg);
          const shoreY = Math.max(0.25, sampleLiveTerrainHeight(city, seg.x - sin * (PIER_SEG_LEN / 2), seg.z - cos * (PIER_SEG_LEN / 2)));
          const rise = Math.max(0.1, deckY - shoreY);
          const run = 7.5;
          const rampLen = Math.hypot(run, rise);
          const ramp = addBox(sg, PIER_SEG_WIDTH, 0.26, rampLen, 0, shoreY + rise * 0.5 - 0.1, -PIER_SEG_LEN / 2 + run * 0.5, plankA);
          ramp.rotation.x = -Math.atan2(rise, run);
        }

        const pylonTop = deckY - 0.24;
        const pylonBot = -3.6;
        const pylonH = pylonTop - pylonBot;
        for (const ux of [-PIER_PYLON_SIDE, PIER_PYLON_SIDE]) {
          addCyl(sg, PIER_PYLON_RADIUS * 0.92, PIER_PYLON_RADIUS, pylonH, ux, pylonBot + pylonH * 0.5, 0, pylonMat, 8);
          addCyl(sg, PIER_PYLON_RADIUS * 1.03, PIER_PYLON_RADIUS * 1.04, 0.75, ux, 0.2, 0, wetMat, 8, false);
        }
        addBox(sg, PIER_SEG_WIDTH + 0.3, 0.36, 0.4, 0, deckY - 0.65, 0, beamMat);

        for (const side of [-1, 1]) {
          const rx = side * (PIER_SEG_WIDTH / 2 - 0.18);
          const railStart = isShore ? -PIER_SEG_LEN / 2 + 7.4 : -PIER_SEG_LEN / 2;
          const railLen = PIER_SEG_LEN / 2 - railStart;
          const railMid = (railStart + PIER_SEG_LEN / 2) * 0.5;
          addBox(sg, 0.14, 0.12, railLen, rx, deckY + 0.95, railMid, creamMat, false);
          addBox(sg, 0.1, 0.08, railLen, rx, deckY + 0.5, railMid, creamMat, false);
          for (let vz = railStart + 0.4; vz <= PIER_SEG_LEN / 2 - 0.2; vz += 2.8) {
            addBox(sg, 0.14, 0.98, 0.14, rx, deckY + 0.49, vz, creamMat, false);
          }
        }

        const lampSide = sIdx % 2 === 0 ? -1 : 1;
        buildLamp(sg, lampSide * (PIER_SEG_WIDTH / 2 - 0.42), deckY, isShore ? 3.4 : 0, plumMat, this.bulbMat);
        if (!isShore) {
          buildBench(sg, -lampSide * (PIER_SEG_WIDTH / 2 - 0.72), deckY, -2.2, lampSide > 0 ? Math.PI / 2 : -Math.PI / 2, plankB, plumMat);
        }

        if (!isShore && sIdx < grp.segs.length - 1 && sIdx % 2 === 0) {
          const side = sIdx % 4 === 0 ? 1 : -1;
          const rig = buildAvatarRig(defaultAvatarForSeed("pier-angler-" + gIdx + "-" + sIdx));
          rig.position.set(side * (PIER_SEG_WIDTH / 2 - 0.88), deckY, 2.4);
          rig.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
          sg.add(rig);
          const rodPivot = new THREE.Group();
          rodPivot.position.set(side * (PIER_SEG_WIDTH / 2 - 0.55), deckY + 1.02, 2.55);
          rodPivot.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
          const rod = addCyl(rodPivot, 0.018, 0.038, 3.2, 0, 0.65, 1.3, beamMat, 5, false);
          rod.rotation.x = 1.05;
          addCyl(rodPivot, 0.008, 0.008, 3.6, 0, -0.35, 2.65, lineMat, 4, false);
          sg.add(rodPivot);
          this.anglers.push({ rod: rodPivot, phase: gIdx * 1.7 + sIdx * 2.3 });
        }

        this.built.add(sg);
      });

      if (grp.end) {
        const end = grp.end;
        const eg = new THREE.Group();
        const deckY = pierPieceDeckY(end);
        eg.position.set(end.x, 0, end.z);
        eg.rotation.y = (end.r * Math.PI) / 4;

        addBox(eg, PIER_END_SIZE, 0.3, PIER_END_SIZE, 0, deckY - 0.15, 0, plankA);
        addBox(eg, PIER_END_SIZE - 0.8, 0.32, PIER_END_SIZE - 0.8, 0, deckY - 0.13, 0, plankB);
        for (const off of [-5.8, 0, 5.8]) {
          addBox(eg, PIER_END_SIZE + 0.2, 0.44, 0.42, 0, deckY - 0.52, off, beamMat);
          addBox(eg, 0.42, 0.44, PIER_END_SIZE + 0.2, off, deckY - 0.52, 0, beamMat);
        }

        const pylonTop = deckY - 0.3;
        const pylonBot = -4.0;
        const pylonH = pylonTop - pylonBot;
        for (const ux of [-5.8, 5.8]) {
          for (const vz of [-5.8, 5.8]) {
            addCyl(eg, PIER_PYLON_RADIUS * 1.05, PIER_PYLON_RADIUS * 1.15, pylonH, ux, pylonBot + pylonH * 0.5, vz, pylonMat, 8);
            addCyl(eg, PIER_PYLON_RADIUS * 1.18, PIER_PYLON_RADIUS * 1.2, 0.8, ux, 0.2, vz, wetMat, 8, false);
          }
        }

        const half = PIER_END_SIZE / 2 - 0.18;
        addBox(eg, PIER_END_SIZE - 0.4, 0.12, 0.14, 0, deckY + 0.95, half, creamMat, false);
        addBox(eg, PIER_END_SIZE - 0.4, 0.08, 0.1, 0, deckY + 0.5, half, creamMat, false);
        for (const side of [-1, 1]) {
          addBox(eg, 0.14, 0.12, PIER_END_SIZE - 0.4, side * half, deckY + 0.95, 0, creamMat, false);
          addBox(eg, 0.1, 0.08, PIER_END_SIZE - 0.4, side * half, deckY + 0.5, 0, creamMat, false);
          buildLamp(eg, side * (half - 0.3), deckY, half - 0.3, plumMat, this.bulbMat);
          buildLamp(eg, side * (half - 0.3), deckY, -half + 0.4, plumMat, this.bulbMat);
        }

        const archZ = -half + 0.4;
        addBox(eg, 0.34, 4.2, 0.34, -3.1, deckY + 2.1, archZ, whiteMat);
        addBox(eg, 0.34, 4.2, 0.34, 3.1, deckY + 2.1, archZ, whiteMat);
        const signMat = makePierSignMat();
        addBox(eg, 6.8, 0.78, 0.34, 0, deckY + 4.05, archZ, tealMat);
        const signFront = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 0.68), signMat);
        signFront.position.set(0, deckY + 4.05, archZ - 0.19);
        signFront.rotation.y = Math.PI;
        eg.add(signFront);
        const signBack = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 0.68), signMat);
        signBack.position.set(0, deckY + 4.05, archZ + 0.19);
        eg.add(signBack);
        addBox(eg, 6.4, 0.16, 0.42, 0, deckY + 4.44, archZ, yellowMat, false);
        for (let b = -2.6; b <= 2.6; b += 0.85) {
          const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.bulbMat);
          bulb.position.set(b, deckY + 3.62, archZ);
          eg.add(bulb);
        }

        buildFoodStall(eg, -4.8, deckY, -3.2, Math.PI / 2, STYLE.cream, STYLE.teal, STYLE.white, "pier-ice-" + gIdx, mats);
        buildFoodStall(eg, 4.8, deckY, -3.2, -Math.PI / 2, STYLE.yellow, STYLE.brick, STYLE.cream, "pier-fish-" + gIdx, mats);
        buildBench(eg, -4.5, deckY, 5.4, Math.PI, plankB, plumMat);
        buildBench(eg, 4.5, deckY, 5.4, Math.PI, plankB, plumMat);

        const wheel = buildFerrisWheel(eg, 0, deckY, PIER_WHEEL_LOCAL_V, mats);
        const { sin, cos } = pieceTurn(end);
        wheel.worldX = end.x + PIER_WHEEL_LOCAL_V * sin;
        wheel.worldZ = end.z + PIER_WHEEL_LOCAL_V * cos;
        this.wheels.push(wheel);

        const tipAngler = buildAvatarRig(defaultAvatarForSeed("pier-tip-angler-" + gIdx));
        tipAngler.position.set(0, deckY, half - 0.85);
        eg.add(tipAngler);
        const tipRod = new THREE.Group();
        tipRod.position.set(0.2, deckY + 1.02, half - 0.55);
        const rodMesh = addCyl(tipRod, 0.018, 0.038, 3.2, 0, 0.65, 1.3, beamMat, 5, false);
        rodMesh.rotation.x = 1.05;
        addCyl(tipRod, 0.008, 0.008, 3.6, 0, -0.35, 2.65, lineMat, 4, false);
        eg.add(tipRod);
        this.anglers.push({ rod: tipRod, phase: gIdx * 3.1 + 0.9 });

        this.built.add(eg);
      }

      if (grp.shoreSeg && grp.end) {
        const { sin, cos } = pieceTurn(grp.shoreSeg);
        const startX = grp.shoreSeg.x + sin * 2;
        const startZ = grp.shoreSeg.z + cos * 2;
        const endX = grp.end.x - sin * 2.5;
        const endZ = grp.end.z - cos * 2.5;
        const touristCount = Math.min(8, 3 + Math.floor(grp.segs.length / 2));
        for (let t = 0; t < touristCount; t += 1) {
          const lane = ((t % 3) - 1) * 1.45;
          const rig = buildAvatarRig(defaultAvatarForSeed("pier-tourist-" + gIdx + "-" + t));
          this.built.add(rig);
          const ax = startX + lane * cos;
          const az = startZ - lane * sin;
          const bx = endX + lane * cos;
          const bz = endZ - lane * sin;
          const len = Math.max(4, Math.hypot(bx - ax, bz - az));
          const ux = (bx - ax) / len;
          const uz = (bz - az) / len;
          const dir: 1 | -1 = t % 2 === 0 ? 1 : -1;
          const dist = ((t + 0.5) / touristCount) * len;
          const yaw = Math.atan2(ux * dir, uz * dir);
          rig.position.set(ax + ux * dist, pierPieceDeckY(grp.shoreSeg), az + uz * dist);
          rig.rotation.y = yaw;
          this.walkers.push({
            deckY: pierPieceDeckY(grp.shoreSeg),
            root: rig,
            leftLeg: (rig.userData.leftLeg as THREE.Object3D | undefined) ?? rig,
            rightLeg: (rig.userData.rightLeg as THREE.Object3D | undefined) ?? rig,
            leftKnee: (rig.userData.leftKnee as THREE.Object3D | undefined) ?? null,
            rightKnee: (rig.userData.rightKnee as THREE.Object3D | undefined) ?? null,
            leftArm: (rig.userData.leftArm as THREE.Object3D | undefined) ?? rig,
            rightArm: (rig.userData.rightArm as THREE.Object3D | undefined) ?? rig,
            leftElbow: (rig.userData.leftElbow as THREE.Object3D | undefined) ?? null,
            rightElbow: (rig.userData.rightElbow as THREE.Object3D | undefined) ?? null,
            ax,
            az,
            ux,
            uz,
            len,
            dist,
            dir,
            speed: 1.25 + (t % 4) * 0.22,
            yaw,
            stride: (t / touristCount) * Math.PI * 2,
            pause: 0,
            phase: (t / touristCount) * Math.PI * 2,
          });
        }
      }
    });
  }

  private previewDeckMat = new THREE.MeshStandardMaterial({
    color: 0x3dcc78,
    transparent: true,
    opacity: 0.82,
    roughness: 0.45,
    depthWrite: false,
    emissive: 0x1d7a45,
    emissiveIntensity: 0.35,
  });
  private previewPylonMat = new THREE.MeshStandardMaterial({
    color: 0x2ec4b6,
    transparent: true,
    opacity: 0.78,
    roughness: 0.5,
    depthWrite: false,
    emissive: 0x14665e,
    emissiveIntensity: 0.3,
  });
  private previewPool: THREE.Group[] = [];

  setPreview(pieces: readonly SkatePiece[] | null, ok: boolean): void {
    const nextSign = !pieces || pieces.length === 0
      ? ""
      : (ok ? "1;" : "0;") + pieces.map((p) => p.k + ":" + p.x + "," + p.z + "," + p.r + "," + p.c).join("|");
    if (nextSign === this.previewSign) return;
    this.previewSign = nextSign;
    if (!pieces || pieces.length === 0) {
      for (const g of this.previewPool) g.visible = false;
      return;
    }
    const deckColor = ok ? 0x3dcc78 : 0xe24b3b;
    const pylonColor = ok ? 0x2ec4b6 : 0xc43b32;
    this.previewDeckMat.color.setHex(deckColor);
    this.previewDeckMat.emissive.setHex(ok ? 0x1d7a45 : 0x7a1d16);
    this.previewPylonMat.color.setHex(pylonColor);
    this.previewPylonMat.emissive.setHex(ok ? 0x14665e : 0x6e1c18);

    let used = 0;
    for (const p of pieces) {
      if (!isPierStreet(p.k)) continue;
      let g = this.previewPool[used];
      if (!g) {
        g = this.makePreviewPiece();
        this.previewPool.push(g);
        this.preview.add(g);
      }
      used += 1;
      g.visible = true;
      g.position.set(p.x, 0, p.z);
      g.rotation.y = (p.r * Math.PI) / 4;
      const deckY = pierPieceDeckY(p);
      const seg = g.userData.seg as THREE.Object3D;
      const end = g.userData.end as THREE.Object3D;
      const pylons = g.userData.pylons as THREE.Mesh[];
      const isSeg = p.k === "pier_seg";
      seg.visible = isSeg;
      end.visible = !isSeg;
      seg.position.y = deckY - 0.15;
      end.position.y = deckY - 0.15;
      const wheel = g.userData.wheel as THREE.Object3D;
      wheel.visible = !isSeg;
      wheel.position.y = deckY + PIER_WHEEL_HUB_OVER_DECK;
      for (const pylon of pylons) {
        pylon.visible = isSeg;
        pylon.scale.y = (deckY + 2.5) / 7.5;
        pylon.position.y = (deckY - 2.5) * 0.5;
      }
    }
    for (let i = used; i < this.previewPool.length; i += 1) this.previewPool[i]!.visible = false;
  }

  private makePreviewPiece(): THREE.Group {
    const g = new THREE.Group();
    g.renderOrder = 8;
    const seg = addBox(g, PIER_SEG_WIDTH, 0.3, PIER_SEG_LEN - 0.1, 0, PIER_DECK_Y - 0.15, 0, this.previewDeckMat, false);
    const pylons = [-PIER_PYLON_SIDE, PIER_PYLON_SIDE].map((ux) => addCyl(g, PIER_PYLON_RADIUS, PIER_PYLON_RADIUS, 7.5, ux, 1.25, 0, this.previewPylonMat, 6, false));
    const end = addBox(g, PIER_END_SIZE, 0.35, PIER_END_SIZE, 0, PIER_DECK_Y - 0.15, 0, this.previewDeckMat, false);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(PIER_WHEEL_RADIUS, 0.28, 6, 16), this.previewDeckMat);
    wheel.position.set(0, PIER_DECK_Y + PIER_WHEEL_HUB_OVER_DECK, PIER_WHEEL_LOCAL_V);
    g.add(wheel);
    for (const m of [seg, end, wheel, ...pylons]) {
      m.renderOrder = 8;
      m.castShadow = false;
    }
    g.userData.seg = seg;
    g.userData.end = end;
    g.userData.pylons = pylons;
    g.userData.wheel = wheel;
    return g;
  }

  step(dt: number, isNight: boolean): void {
    const cdt = Math.min(0.1, Math.max(0, dt));
    this.clock += cdt;
    this.wheelAngle = (this.wheelAngle + cdt * PIER_WHEEL_SPEED) % (Math.PI * 2);
    this.bulbMat.emissiveIntensity = isNight ? 1.75 : 0.3;

    for (const w of this.wheels) {
      w.rim.rotation.z = this.wheelAngle;
      for (const gond of w.gondolas) gond.rotation.z = -this.wheelAngle;
    }
    for (const a of this.anglers) {
      a.rod.rotation.x = Math.sin(this.clock * 1.4 + a.phase) * 0.045;
    }
    for (const w of this.walkers) {
      let moveFactor = 1;
      if (w.pause > 0) {
        w.pause = Math.max(0, w.pause - cdt);
        moveFactor = 0;
      } else {
        w.dist += w.dir * w.speed * cdt;
        if (w.dist >= w.len) {
          w.dist = w.len;
          w.dir = -1;
          w.pause = 0.9 + ((w.phase * 1.7) % 1.3);
          moveFactor = 0;
        } else if (w.dist <= 0) {
          w.dist = 0;
          w.dir = 1;
          w.pause = 0.8 + ((w.phase * 2.3) % 1.2);
          moveFactor = 0;
        }
      }
      const targetYaw = Math.atan2(w.ux * w.dir, w.uz * w.dir);
      let dYaw = targetYaw - w.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      w.yaw += dYaw * Math.min(1, cdt * 7);
      if (moveFactor > 0) w.stride += w.speed * cdt * 3.1;
      const s = moveFactor > 0 ? Math.sin(w.stride) : 0;
      const bob = moveFactor > 0 ? Math.abs(Math.sin(w.stride)) * 0.045 : 0;
      w.root.position.set(w.ax + w.ux * w.dist, w.deckY + bob, w.az + w.uz * w.dist);
      w.root.rotation.y = w.yaw;
      const damp = moveFactor > 0 ? 1 : Math.max(0, 1 - cdt * 10);
      w.leftLeg.rotation.x = moveFactor > 0 ? s * 0.52 : w.leftLeg.rotation.x * damp;
      w.rightLeg.rotation.x = moveFactor > 0 ? -s * 0.52 : w.rightLeg.rotation.x * damp;
      if (w.leftKnee) w.leftKnee.rotation.x = moveFactor > 0 ? Math.max(0, -s) * 0.58 : w.leftKnee.rotation.x * damp;
      if (w.rightKnee) w.rightKnee.rotation.x = moveFactor > 0 ? Math.max(0, s) * 0.58 : w.rightKnee.rotation.x * damp;
      w.leftArm.rotation.x = moveFactor > 0 ? -s * 0.44 : w.leftArm.rotation.x * damp;
      w.rightArm.rotation.x = moveFactor > 0 ? s * 0.44 : w.rightArm.rotation.x * damp;
      if (w.leftElbow) w.leftElbow.rotation.x = moveFactor > 0 ? -0.18 - Math.max(0, s) * 0.28 : -0.16;
      if (w.rightElbow) w.rightElbow.rotation.x = moveFactor > 0 ? -0.18 - Math.max(0, -s) * 0.28 : -0.16;
    }
  }

  gondolaPosition(wheel: PierWheel, gondolaIndex = 0): { x: number; y: number; z: number } {
    const a = this.wheelAngle + (gondolaIndex / WHEEL_GONDOLAS) * Math.PI * 2;
    const localX = Math.cos(a) * wheel.radius;
    const localY = Math.sin(a) * wheel.radius - 0.55;
    const cosY = Math.cos(wheel.yaw);
    const sinY = Math.sin(wheel.yaw);
    return {
      x: wheel.x + localX * cosY,
      y: wheel.hubY + localY,
      z: wheel.z - localX * sinY,
    };
  }
}
