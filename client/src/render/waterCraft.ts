/** Jetski, dolphin, kite and sailing boat with their rider, for the player and for friends. +Z is the bow, y = 0 the water line. */
import * as THREE from "three";
import { bikeTone } from "../walk/boardStyles.ts";
import type { WaterKind } from "../walk/waterPhysics.ts";
import { buildWakeboardRiderRig } from "../walk/wakeboardRide.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { mergeShapes } from "./figureShapes.ts";
import { jetskiCraft } from "./jetskiModel.ts";
import { buildLifeVest } from "./riderGear.ts";
import { poseSitting, type SittingPose } from "./riderRig.ts";
import { dolphinModel } from "./seaAnimalModels.ts";
import { buildResearchBoatGeometry } from "./boatModels.ts";
import { HUE, Yard } from "./shipyard.ts";

/** Where the wind blows to and how strong; the city view keeps it up to date once per frame. */
export const waterWind = { x: 1, z: 0, power: 0.7 };

export interface CraftPose {
  /** Whole turn on the water, spin included. */
  yaw: number;
  speed: number;
  airborne: boolean;
  /** 0 … 1 way through a fall, 0 = none. */
  crash: number;
  grab: boolean;
  steer: number;
  load: number;
  vy: number;
  /** Kite right-stick steering (-1..1). */
  kiteX?: number;
  kiteY?: number;
  /** Riding on a wakeboard rail/slider. */
  grinding?: boolean;
  /** Board turned across under the feet (rad). */
  across?: number;
}

export const CRAFT_SIZE: Record<WaterKind, { eye: number; top: number }> = {
  jetski: { eye: 1.55, top: 1.9 },
  dolphin: { eye: 1.15, top: 1.5 },
  kite: { eye: 1.6, top: 2 },
  sail: { eye: 1.35, top: 4.6 },
  boat: { eye: 2.55, top: 4.2 },
};

/** The research boat next to people. */
const BOAT_SIZE = 1.3;
export const BOAT_DECK = 0.62 * BOAT_SIZE;
/** Nobody on board. */
export function emptyBoat(): THREE.Group {
  const root = new THREE.Group();
  const hull = new THREE.Mesh(buildResearchBoatGeometry(), vehiclePaint);
  hull.scale.setScalar(BOAT_SIZE);
  hull.castShadow = true;
  root.add(hull);
  return root;
}

const vehiclePaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
const SAIL_CLOTH = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Cloth between two edges that bulges to -X: rows from the foot to the head, a coloured band on every few rows. */
function cloth(luff: (t: number) => THREE.Vector3, leech: (t: number) => THREE.Vector3, belly: number, colors: (t: number, s: number) => number): THREE.BufferGeometry {
  const rows = 14;
  const cols = 7;
  const position: number[] = [];
  const paint: number[] = [];
  const index: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= rows; i += 1) for (let j = 0; j <= cols; j += 1) {
    const t = i / rows;
    const s = j / cols;
    const p = luff(t).lerp(leech(t), s);
    p.x -= Math.sin(Math.PI * Math.min(1, s * 1.15) ** 0.8) * belly * (1 - t * 0.7);
    position.push(p.x, p.y, p.z);
    c.set(colors(t, s));
    paint.push(c.r, c.g, c.b);
    if (i === rows || j === cols) continue;
    const a = i * (cols + 1) + j;
    index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(paint, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

function sitter(config: AvatarConfig, pose: SittingPose, vest: number, scale = 0.94): THREE.Group {
  const rider = buildAvatarRig({ ...config, shirtStyle: "tee", accessory: config.accessory === "none" ? "sunglasses" : config.accessory }, { articulated: true });
  rider.scale.setScalar(scale);
  poseSitting(rider, pose);
  ((rider.userData.body as THREE.Group | undefined) ?? rider).add(buildLifeVest(vest, HUE.cream));
  return rider;
}

export class WaterCraft {
  readonly root = new THREE.Group();
  /** Only the person, hidden in first person. */
  readonly rider = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly own: { dispose(): void }[] = [];
  private figure: THREE.Group | null = null;
  private sitting: SittingPose | null = null;
  private shownGrab = false;
  private beat = 0;
  private readonly bend = { value: new THREE.Vector4(0, 0.03, 0, 3.4) };
  private boom: THREE.Group | null = null;
  private jib: THREE.Mesh | null = null;
  private belly = 1;
  private boomAt = 0;
  private wakeRig: ReturnType<typeof buildWakeboardRiderRig> | null = null;
  private kite: THREE.Mesh | null = null;
  private lines: THREE.LineSegments | null = null;
  private readonly kitePos = new THREE.Vector3(0, 9, 6);
  private readonly want = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly inv = new THREE.Quaternion();
  private readonly m = new THREE.Matrix4();
  private readonly tipVec = new THREE.Vector3();
  private readonly noseVec = new THREE.Vector3();
  private readonly sideVec = new THREE.Vector3();
  private readonly lineEnd = new THREE.Vector3();
  private readonly handleVec = new THREE.Vector3();
  private spent = 0;
  private hull: THREE.Mesh | null = null;

  constructor(readonly kind: WaterKind, config: AvatarConfig, design = 0) {
    this.root.add(this.body);
    this.body.add(this.rider);
    if (kind === "jetski") this.buildJetski(config, design);
    else if (kind === "dolphin") this.buildDolphin(config);
    else if (kind === "kite") this.buildKite(config, design);
    else if (kind === "boat") this.buildResearch(config);
    else this.buildBoat(config, design);
    this.body.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = true;
    });
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.own.push(thing);
    return thing;
  }

  /** Colours of the chosen design, 0 = as built. */
  wear(design: number, art?: string): void {
    const main = design > 0 ? bikeTone(design, art) : null;
    if (this.kind === "jetski") this.swap(this.hull!, jetskiCraft(main ?? HUE.brick, main === HUE.yellow ? HUE.plum : HUE.yellow));
    if (this.kind === "sail") {
      this.swap(this.hull!, boatHull(main ?? HUE.brick));
      this.swap(this.boom!.userData.sail as THREE.Mesh, mainSail(main ?? HUE.brick));
    }
    if (this.kind === "kite") this.swap(this.kite!, kiteShape(main ?? HUE.brick));
  }

  private swap(mesh: THREE.Mesh, next: THREE.BufferGeometry): void {
    mesh.geometry.dispose();
    mesh.geometry = next;
  }

  private buildJetski(config: AvatarConfig, design: number): void {
    this.hull = new THREE.Mesh(new THREE.BufferGeometry(), vehiclePaint);
    this.body.add(this.hull);
    this.sitting = { foot: [0.3, 0.09, 0.2], hand: [0.31, 0.85, 0.34], bend: 0.42, kneesOut: 0.42 };
    this.figure = sitter(config, this.sitting, HUE.yellow);
    this.figure.position.set(0, 0.24, -0.3);
    this.rider.add(this.figure);
    this.root.scale.setScalar(1.12);
    this.wear(design);
  }

  private buildResearch(config: AvatarConfig): void {
    this.body.add(emptyBoat());
    // At the wheel behind the deckhouse
    const captain = buildAvatarRig(config, { articulated: true });
    captain.position.set(0, BOAT_DECK, -1.25);
    const { rightArm, leftArm } = captain.userData as Record<string, THREE.Object3D | undefined>;
    rightArm?.rotation.set(-1.15, 0, 0.12);
    leftArm?.rotation.set(-1.15, 0, -0.12);
    this.rider.add(captain);
  }

  private buildDolphin(config: AvatarConfig): void {
    const skin = this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, side: THREE.DoubleSide }));
    skin.onBeforeCompile = (shader) => {
      shader.uniforms.uBend = this.bend;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform vec4 uBend;").replace("#include <begin_vertex>", `#include <begin_vertex>
        float along = position.z / uBend.w;
        float tail = clamp(0.42 - along, 0.0, 1.0);
        transformed.y += sin(uBend.x + along * 4.2) * uBend.y * tail * tail * uBend.w;`);
    };
    const mesh = new THREE.Mesh(dolphinModel(), skin);
    mesh.scale.setScalar(1.3);
    mesh.position.y = -0.12;
    this.body.add(mesh);
    // Astride behind the fin, both hands on it
    this.sitting = { foot: [0.4, 0.16, 0.1], hand: [0.06, 0.72, 0.42], bend: 0.5, kneesOut: 0.7 };
    this.figure = sitter(config, this.sitting, HUE.orange, 0.88);
    this.figure.position.set(0, -0.16, -0.72);
    this.rider.add(this.figure);
  }

  private buildKite(config: AvatarConfig, design: number): void {
    this.wakeRig = buildWakeboardRiderRig(config);
    this.rider.add(this.wakeRig.root);
    // The board stays when the camera looks out of the rider's eyes
    this.body.add(this.rider);
    this.kite = new THREE.Mesh(new THREE.BufferGeometry(), SAIL_CLOTH);
    this.kite.frustumCulled = false;
    this.root.add(this.kite);
    const geo = this.keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(4 * 6), 3));
    this.lines = new THREE.LineSegments(geo, this.keep(new THREE.LineBasicMaterial({ color: HUE.cream, transparent: true, opacity: 0.8 })));
    this.lines.frustumCulled = false;
    this.root.add(this.lines);
    this.wear(design);
  }

  private buildBoat(config: AvatarConfig, design: number): void {
    this.hull = new THREE.Mesh(new THREE.BufferGeometry(), vehiclePaint);
    this.body.add(this.hull);
    const boom = new THREE.Group();
    boom.position.set(0, 0, 0.62);
    const y = new Yard();
    y.bar([0, 0.95, -0.02], [0, 0.95, -2.35], 0.035, HUE.wood, 6);
    const spar = new THREE.Mesh(y.done(), vehiclePaint);
    const sail = new THREE.Mesh(new THREE.BufferGeometry(), SAIL_CLOTH);
    boom.userData.sail = sail;
    boom.add(spar, sail);
    this.boom = boom;
    this.body.add(boom);
    this.jib = new THREE.Mesh(jibShape(), SAIL_CLOTH);
    this.body.add(this.jib);
    this.sitting = { foot: [0.16, 0.3, 0.36], hand: [0.24, 0.72, 0.36], bend: 0.12 };
    this.figure = sitter(config, this.sitting, HUE.orange, 0.88);
    this.figure.position.set(0.42, 0.06, -0.85);
    this.rider.add(this.figure);
    this.root.scale.setScalar(1.2);
    this.wear(design);
  }

  /** Call after the root got its place and rotation. */
  update(dt: number, pose: CraftPose): void {
    const wind = waterWind;
    // Direction of the wind as the craft sees it
    const across = Math.cos(pose.yaw) * wind.x - Math.sin(pose.yaw) * wind.z;
    const along = Math.sin(pose.yaw) * wind.x + Math.cos(pose.yaw) * wind.z;
    this.spent += dt;
    // Thrown off: over the bow, under water and back up again
    const c = pose.crash;
    if (c > 0) {
      const t = Math.min(1, c * 2.2);
      this.rider.position.set(0.5 * t, Math.sin(t * Math.PI) * 1.1 - Math.min(1, Math.max(0, t - 0.55) * 3) * 1.5 * (1 - Math.max(0, c - 0.8) * 5), 1.6 * t * (1 - Math.max(0, c - 0.8) * 5));
      this.rider.rotation.set(t * 4.2 * (1 - Math.max(0, c - 0.8) * 5), 0, t * 1.2 * (1 - Math.max(0, c - 0.8) * 5));
    } else if (this.rider.position.lengthSq() > 0 || this.rider.rotation.x !== 0) {
      this.rider.position.set(0, 0, 0);
      this.rider.rotation.set(0, 0, 0);
    }
    if (this.figure && this.sitting && pose.grab !== this.shownGrab) {
      this.shownGrab = pose.grab;
      const up: SittingPose = this.kind === "dolphin" ? { ...this.sitting, hand: [0.45, 1.75, 0.1], bend: 0 } : { ...this.sitting, foot: [0.18, 0.75, -0.75], bend: 1.15 };
      poseSitting(this.figure, pose.grab ? up : this.sitting);
    }
    if (this.figure && this.kind !== "sail") {
      // Into the turn, and up out of the seat when it drops
      const f = this.figure;
      f.rotation.z += (pose.steer * 0.22 - f.rotation.z) * Math.min(1, dt * 6);
      f.rotation.x += ((pose.airborne ? -0.1 : 0) + pose.load * 0.12 - f.rotation.x) * Math.min(1, dt * 6);
    }
    if (this.kind === "dolphin") {
      this.beat += dt * (4 + pose.speed * 0.75);
      this.bend.value.x = -this.beat;
      this.bend.value.y = pose.airborne ? 0.03 : 0.055 + pose.speed * 0.0035;
    }
    if (this.boom && this.jib) {
      const off = wrap(Math.atan2(across, along) - Math.PI);
      const want = Math.max(-1.35, Math.min(1.35, off * 0.52));
      this.boomAt += (want - this.boomAt) * Math.min(1, dt * 3.4);
      const flap = along < -0.86 ? Math.sin(this.spent * 21) * 0.05 : 0;
      this.boom.rotation.y = this.boomAt + flap;
      const lee = across > 0 ? -1 : 1;
      this.belly += (lee * (along < -0.86 ? 0.25 : 1) - this.belly) * Math.min(1, dt * 4);
      const full = Math.abs(this.belly) < 0.05 ? 0.05 : this.belly;
      (this.boom.userData.sail as THREE.Mesh).scale.x = full;
      this.jib.scale.x = full * 1.1;
      this.figure!.position.x += ((across > 0 ? -0.42 : 0.42) - this.figure!.position.x) * Math.min(1, dt * 2.6);
      this.figure!.rotation.z = this.figure!.position.x * -0.35 * wind.power;
    }
    if (this.kite) this.flyKite(dt, pose);
  }

  private flyKite(dt: number, pose: CraftPose): void {
    const rig = this.wakeRig!;
    const kiteX = pose.kiteX ?? 0;
    const kiteY = pose.kiteY ?? 0;
    // Where the wind and the right stick place the kite: higher toward zenith, lower in the power zone, swept left/right
    const up = Math.max(0.16, Math.min(0.95, (pose.airborne ? 0.68 : 0.42) + kiteY * 0.28 + 0.04 * Math.sin(this.spent * 0.7)));
    const flat = Math.cos(up * 1.3);
    const crossX = -waterWind.z;
    const crossZ = waterWind.x;
    this.inv.copy(this.root.quaternion).invert();
    this.want.set(waterWind.x * flat, Math.sin(up * 1.3), waterWind.z * flat).multiplyScalar(11.5);
    this.want.x += Math.sin(pose.yaw) * 2.6 + crossX * kiteX * 6.5;
    this.want.z += Math.cos(pose.yaw) * 2.6 + crossZ * kiteX * 6.5;
    this.kitePos.lerp(this.want, Math.min(1, dt * 4.5));
    const at = this.kite!.position.copy(this.kitePos).applyQuaternion(this.inv);
    const pull = this.want.copy(at).normalize();
    this.hand.set(0, 1.12, 0.08).addScaledVector(pull, 0.34);
    // The bow faces up and away from the hands, the wing tips bank gently when steered
    this.tipVec.set(crossX, -kiteX * 0.38, crossZ).normalize().applyQuaternion(this.inv);
    this.noseVec.crossVectors(pull, this.tipVec).normalize();
    this.sideVec.crossVectors(this.noseVec, pull).negate();
    this.kite!.quaternion.setFromRotationMatrix(this.m.makeBasis(this.sideVec, pull, this.noseVec));
    this.kite!.updateMatrix();
    const spots = this.lines!.geometry.getAttribute("position") as THREE.BufferAttribute;
    let i = 0;
    for (const side of [-1, 1]) for (const back of [0.28, -0.55]) {
      this.lineEnd.set(side * (back > 0 ? 1.35 : 2.15), back > 0 ? 0.15 : -0.55, back).applyMatrix4(this.kite!.matrix);
      spots.setXYZ(i, this.hand.x + side * 0.16, this.hand.y, this.hand.z);
      spots.setXYZ(i + 1, this.lineEnd.x, this.lineEnd.y, this.lineEnd.z);
      i += 2;
    }
    spots.needsUpdate = true;
    this.handleVec.copy(this.hand);
    this.root.localToWorld(this.handleVec);
    rig.avatar.worldToLocal(this.handleVec);
    rig.animator.update(dt, {
      mode: pose.crash > 0 ? "crash" : "ride",
      boardY: this.root.position.y,
      lean: -pose.steer * 0.5,
      roll: this.root.rotation.z,
      speed: Math.min(1, pose.speed / 14),
      airborne: pose.airborne,
      vy: pose.vy,
      load: pose.load,
      grab: pose.grab ? "indy" : "none",
      handle: this.handleVec,
      across: pose.across ?? 0,
      grinding: pose.grinding ?? false,
    });
    rig.handleGroup.position.copy(this.hand);
    rig.handleGroup.lookAt(this.kite!.getWorldPosition(this.want));
  }

  dispose(): void {
    for (const mesh of [this.kite, this.hull, this.jib]) mesh?.geometry.dispose();
    for (const thing of this.own) thing.dispose();
  }
}

export function boatHull(main: number): THREE.BufferGeometry {
  const y = new Yard();
  y.hull({ stern: -1.75, bow: 1.95, beam: 1.42, keel: -0.24, bands: [[0.04, HUE.plumDark], [0.12, HUE.yellow], [0.2, HUE.white]], side: main, edge: 0.42, rise: 0.16, transom: 0.8, shoulder: 0.45, full: 2, rake: 0.3, deck: 0.16, rail: HUE.wood, planks: [HUE.wood, HUE.woodDark], plankCount: 8 });
  // Foredeck, side benches, centre case, rudder with tiller
  y.quad([-0.48, 0.5, 0.95], [0.48, 0.5, 0.95], [0.06, 0.6, 1.85], [-0.06, 0.6, 1.85], HUE.cream);
  for (const s of [-1, 1]) y.box([s * 0.5, 0.38, -0.6], [0.2, 0.05, 1.7], HUE.wood);
  y.box([0, 0.26, 0.1], [0.08, 0.24, 0.8], HUE.woodDark);
  y.box([0, 0.05, -1.86], [0.05, 0.8, 0.26], HUE.woodDark).bar([0, 0.5, -1.8], [0.05, 0.56, -1.05], 0.025, HUE.wood, 6);
  // Mast with a pennant at the top
  y.bar([0, 0.2, 0.62], [0, 4.45, 0.62], 0.042, HUE.wood, 7);
  for (const s of [-1, 1]) y.bar([s * 0.66, 0.42, 0.35], [0, 3.9, 0.62], 0.009, HUE.steel, 3);
  y.bar([0, 0.6, 1.9], [0, 3.95, 0.66], 0.009, HUE.steel, 3);
  y.quad([0, 4.45, 0.58], [0, 4.25, 0.58], [0, 4.33, 0.2], [0, 4.37, 0.2], HUE.orange).quad([0, 4.37, 0.2], [0, 4.33, 0.2], [0, 4.25, 0.58], [0, 4.45, 0.58], HUE.orange);
  return y.done();
}

/** Both sails as they stand in the harbour, for pictures. */
export const sailSet = (main: number): THREE.BufferGeometry => mergeShapes([mainSail(main).rotateY(0.5).translate(0, 0, 0.62), jibShape()]);

const jibShape = (): THREE.BufferGeometry => cloth((t) => v(0, 0.55 + 3.35 * t, 1.92 - 1.24 * t), (t) => v(0, 0.75 + 3.15 * t, 0.42 + 0.26 * t), 0.24, () => HUE.cream);

/** Cream sail with two coloured panels, the boom hangs at the mast. */
const mainSail = (main: number): THREE.BufferGeometry =>
  cloth((t) => v(0, 1.02 + 3.3 * t, -0.05), (t) => v(0, 1.0 + 3.3 * t, -2.3 * (1 - t) ** 0.72 - 0.08), 0.3, (t) => (t > 0.24 && t < 0.4 ? main : t > 0.7 && t < 0.8 ? HUE.yellow : HUE.cream));

/** Bow of a tube kite: local +Z the leading edge, -Y the side of the rider. */
export function kiteShape(main: number): THREE.BufferGeometry {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const c = new THREE.Color();
  const n = 20;
  const ribs = 5;
  for (let i = 0; i <= n; i += 1) for (let j = 0; j <= ribs; j += 1) {
    const s = (i / n) * 2 - 1;
    const a = s * 1.18;
    const deep = 1.35 * (1 - Math.abs(s) ** 2.4 * 0.72);
    const t = j / ribs;
    const lift = Math.sin(Math.PI * t) * 0.16;
    const r = 2.4 + lift;
    position.push(Math.sin(a) * r, Math.cos(a) * r - 1.55, 0.5 - deep * t - Math.abs(s) ** 2 * 0.35);
    c.set(j === 0 ? HUE.plum : Math.abs(s) > 0.72 ? HUE.yellow : Math.floor((s + 1) * 5) % 2 === 0 ? main : HUE.cream);
    color.push(c.r, c.g, c.b);
    if (i === n || j === ribs) continue;
    const p = i * (ribs + 1) + j;
    index.push(p, p + ribs + 1, p + 1, p + 1, p + ribs + 1, p + ribs + 2);
  }
  // Leading edge tube
  const ring = 6;
  const base = position.length / 3;
  for (let i = 0; i <= n; i += 1) for (let k = 0; k < ring; k += 1) {
    const s = (i / n) * 2 - 1;
    const a = s * 1.18;
    const w = (k / ring) * Math.PI * 2;
    const thick = 0.13 * (1 - Math.abs(s) * 0.45);
    const r = 2.4 + Math.cos(w) * thick;
    position.push(Math.sin(a) * r, Math.cos(a) * r - 1.55, 0.5 - Math.abs(s) ** 2 * 0.35 + Math.sin(w) * thick);
    c.set(HUE.plum);
    color.push(c.r, c.g, c.b);
    if (i === n) continue;
    const p = base + i * ring + k;
    const q = base + i * ring + ((k + 1) % ring);
    index.push(p, p + ring, q, q, p + ring, q + ring);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
