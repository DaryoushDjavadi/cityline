/** Car, BMX and snowmobile with their rider, for the player and for friends, and who rides along. +Z is the front, y = 0 the ground. */
import * as THREE from "three";
import { bikeTone } from "../walk/boardStyles.ts";
import type { LandKind } from "../walk/landPhysics.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { fleetObject, fleetWheelRadius } from "./cityFleet.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { BIKE_OUT, buildTruck, loadBed, poseBed, rollBike, type Truck, type TruckKind } from "./pickupModel.ts";
export { BIKE_OUT };
import { loft, makeWheel } from "./pitbikeModel.ts";
import { buildMxHelmet, buildSkateHelmet } from "./riderGear.ts";
import { poseSitting, type SittingPose } from "./riderRig.ts";
import { HUE, Yard, type P3 } from "./shipyard.ts";
import { softDotTexture } from "./softDot.ts";

export interface LandCar {
  name: string;
  /** Model of the city traffic; the convertible is an own one with open seats. */
  model: string | null;
  color: number;
  /** Pickup with a motocross bike in the bed (pickupModel.ts). */
  truck?: TruckKind;
  /** What it is called in the shop (SHOP), if it has to be bought. */
  item?: string;
  note?: string;
  /** Only for calls, not in the garage. */
  duty?: true;
}
export const LAND_CARS: readonly LandCar[] = [
  { name: "Cabrio", model: null, color: HUE.brick },
  { name: "Sportwagen", model: "sport", color: HUE.yellow },
  { name: "Geländewagen", model: "gelaende", color: HUE.teal },
  { name: "Oldtimer-Pickup", model: null, color: HUE.brick, truck: "retro", note: "Motocross auf der Ladefläche" },
  { name: "Kleinwagen", model: "klein", color: HUE.cream },
  { name: "Taxi", model: "taxi", color: 0xffffff },
  { name: "Geländemonster", model: null, color: HUE.teal, truck: "baja", item: "a_monster", note: "Riesige Reifen, fast so schnell durchs Gelände wie auf der Straße" },
  { name: "Teamwagen", model: null, color: HUE.yellow, truck: "team", item: "a_team", note: "Vier Sitze und zwei Motocross-Maschinen" },
  { name: "Löschzug", model: "feuer", color: 0xffffff, duty: true },
  { name: "Rettungswagen", model: "rtw", color: 0xffffff, duty: true },
  { name: "Streifenwagen", model: "streife", color: 0xffffff, duty: true },
];
export const CIVIL_CARS = LAND_CARS.filter((car) => !car.duty);
export const carNamed = (model: string): number => Math.max(0, LAND_CARS.findIndex((car) => car.model === model));

const BLUE_AT: Readonly<Record<string, readonly [side: number, y: number, z: number]>> = { feuer: [0.72, 2.62, 1.95], rtw: [0.72, 2.66, 1.1], streife: [0.42, 1.98, -0.15] };
/** The blue lamps on the roof flash in turn, with a soft glow. */
export function blueLights(model: string): { group: THREE.Group; blink: (time: number) => void; dispose: () => void } {
  const [side, y, z] = BLUE_AT[model] ?? BLUE_AT.streife!;
  const group = new THREE.Group();
  const shape = new THREE.BoxGeometry(0.34, 0.16, 0.24);
  const lamps = [-1, 1].map((s) => {
    const paint = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, toneMapped: false });
    const box = new THREE.Mesh(shape, paint);
    box.position.set(side * s, y, z);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDotTexture(), color: 0x3d8bff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set(side * s, y + 0.1, z);
    glow.scale.setScalar(1.7);
    group.add(box, glow);
    box.visible = glow.visible = false;
    return { box, paint, glow };
  });
  return {
    group,
    blink: (time) => lamps.forEach(({ box, glow }, i) => {
      const beat = (time * 2.1 + i * 0.5) % 1;
      box.visible = glow.visible = beat < 0.12 || (beat > 0.2 && beat < 0.32);
    }),
    dispose: () => {
      shape.dispose();
      for (const { paint, glow } of lamps) { paint.dispose(); glow.material.dispose(); }
    },
  };
}

export interface LandPose {
  speed: number;
  steer: number;
  airborne: boolean;
  /** 0 … 1 way through a fall, 0 = none. */
  crash: number;
  grab: boolean;
  /** Turn of the BMX frame under the rider. */
  whip: number;
  /** Turn of the bars in a barspin. */
  bar?: number;
  /** Weight of the rider: -1 back … 1 forward. */
  tilt?: number;
  /** On the pegs: nobody pedals. */
  grind?: boolean;
  load: number;
  /** Nose against the way of travel, for the front wheels while drifting. */
  slip: number;
}

export const LAND_SIZE: Record<LandKind, { eye: number; top: number }> = {
  car: { eye: 1.2, top: 2.1 },
  bmx: { eye: 1.45, top: 1.9 },
  sled: { eye: 1.45, top: 1.9 },
};
/** How many friends fit in or on the rope. */
export const GUEST_ROOM: Record<LandKind, number> = { car: 3, bmx: 0, sled: 2 };
/** Driver first; +X is the left side seen by the driver. */
const SEATS: readonly P3[] = [[0.4, 0.12, -0.02], [-0.4, 0.12, -0.02], [0.38, 0.2, -0.98], [-0.38, 0.2, -0.98]];
const ROPE = 5.2;

const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
/** The cab is open sheet metal: seen from both sides. */
const truckPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
const glass = new THREE.MeshStandardMaterial({ color: HUE.glass, transparent: true, opacity: 0.32, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
truckPaint.userData.shared = glass.userData.shared = true;
const DRIVE: SittingPose = { foot: [0.13, 0.28, 0.46], hand: [0.17, 0.92, 0.4], bend: -0.04, kneesOut: 0.12 };
const LOUNGE: SittingPose = { foot: [0.13, 0.28, 0.42], hand: [0.16, 0.68, 0.32], bend: -0.08, kneesOut: 0.12 };
const CHEER: SittingPose = { ...LOUNGE, hand: [0.32, 1.62, 0.05] };
const SLED_SIT: SittingPose = { foot: [0.27, 0.16, 0.16], hand: [0.3, 0.86, 0.44], bend: 0.3, kneesOut: 0.5 };
const SLED_GRAB: SittingPose = { ...SLED_SIT, foot: [0.16, 0.72, -0.72], bend: 1.15 };
const TUBE_SIT: SittingPose = { foot: [0.2, 0.46, 0.52], hand: [0.34, 0.6, 0.18], bend: -0.12, kneesOut: 0.2 };
const FLING: SittingPose = { foot: [0.3, 0.25, 0.2], hand: [0.6, 1.25, 0.25], bend: 0.2, kneesOut: 0.5 };

function figure(config: AvatarConfig, scale: number, pose: SittingPose): THREE.Group {
  const rig = buildAvatarRig(config, { articulated: true });
  rig.scale.setScalar(scale);
  poseSitting(rig, pose);
  return rig;
}
const headOf = (rig: THREE.Group): THREE.Object3D => (rig.userData.head as THREE.Group | undefined) ?? rig;
/** Nothing on the head but the helmet. */
const bareheaded = (config: AvatarConfig): AvatarConfig => ({ ...config, accessory: "none", hairStyle: config.hairStyle === "long" || config.hairStyle === "braid" ? config.hairStyle : "buzz" });
const winter = (config: AvatarConfig): AvatarConfig => ({ ...config, shirtStyle: "jacket", bottomStyle: "cargo", shoeStyle: "boots", accessory: config.accessory === "none" ? "beanie" : config.accessory });

/** Open car without wheels, engine in front. */
export function cabrioBody(main: number): THREE.BufferGeometry {
  const y = new Yard();
  const dark = new THREE.Color(main).multiplyScalar(0.72).getHex();
  // Floor, sills, bonnet, boot
  y.box([0, 0.32, -0.1], [1.56, 0.12, 3.9], HUE.plumDark);
  loft(y, [[0.62, 0.36, 0.9, 0.56, 0.8], [1.3, 0.36, 0.9, 0.5, 0.78], [1.85, 0.38, 0.85, 0.4, 0.7], [2.08, 0.42, 0.7, 0.26, 0.58]], main);
  loft(y, [[-2.08, 0.44, 0.7, 0.34, 0.6], [-1.92, 0.38, 0.86, 0.48, 0.74], [-1.5, 0.36, 0.9, 0.56, 0.8], [-1.32, 0.36, 0.9, 0.58, 0.82]], main);
  for (const s of [-1, 1]) {
    // Doors with a cream line, handle and mirror
    y.box([s * 0.85, 0.62, -0.35], [0.1, 0.52, 1.96], main).box([s * 0.904, 0.5, -0.35], [0.012, 0.07, 1.9], HUE.cream).box([s * 0.85, 0.895, -0.35], [0.13, 0.04, 1.98], dark);
    y.box([s * 0.915, 0.74, -0.52], [0.03, 0.035, 0.16], HUE.steel).box([s * 0.99, 0.98, 0.5], [0.16, 0.11, 0.07], main).bar([s * 0.88, 0.88, 0.52], [s * 0.96, 0.96, 0.5], 0.018, HUE.plum, 5);
    // Dark wheel arches with a painted rim
    for (const z of [1.28, -1.3]) y.cyl([s * 0.8, 0.4, z], 0.43, 0.225, HUE.plumDark, [0, 0, Math.PI / 2], 18).geo(new THREE.TorusGeometry(0.44, 0.03, 5, 18, Math.PI), dark, [s * 0.905, 0.4, z], [0, Math.PI / 2, 0]);
    // Lamps
    y.cyl([s * 0.52, 0.62, 2.05], 0.14, 0.08, HUE.steel, [Math.PI / 2, 0, 0], 12).cyl([s * 0.52, 0.62, 2.09], 0.11, 0.05, HUE.white, [Math.PI / 2, 0, 0], 12, 0.11);
    y.box([s * 0.52, 0.64, -2.075], [0.26, 0.12, 0.05], HUE.brickDark).box([s * 0.36, 0.64, -2.08], [0.06, 0.12, 0.05], HUE.yellow);
  }
  // Bumpers, grille, plates
  y.box([0, 0.42, 2.12], [1.5, 0.12, 0.1], HUE.steel).box([0, 0.42, -2.12], [1.5, 0.12, 0.1], HUE.steel).box([0, 0.6, 2.08], [0.62, 0.17, 0.05], HUE.plumDark);
  for (const h of [0.55, 0.6, 0.65]) y.box([0, h, 2.11], [0.6, 0.014, 0.02], HUE.steel);
  y.box([0, 0.42, 2.18], [0.42, 0.11, 0.015], HUE.white).box([0, 0.42, -2.18], [0.42, 0.11, 0.015], HUE.white);
  // Two cream stripes over the bonnet
  for (const s of [-0.16, 0.16]) y.quad([s - 0.06, 0.926, 0.64], [s - 0.06, 0.866, 1.3], [s + 0.06, 0.866, 1.3], [s + 0.06, 0.926, 0.64], HUE.cream).quad([s - 0.06, 0.866, 1.3], [s - 0.06, 0.786, 1.85], [s + 0.06, 0.786, 1.85], [s + 0.06, 0.866, 1.3], HUE.cream);
  // Inside: dashboard, seats, folded roof
  y.box([0, 0.82, 0.56], [1.6, 0.22, 0.2], HUE.plum).box([0, 0.94, 0.55], [1.62, 0.03, 0.26], HUE.plumDark);
  for (const s of [-1, 1]) y.cyl([0.4 + s * 0.09, 0.85, 0.45], 0.06, 0.03, HUE.white, [Math.PI / 2, 0, 0], 10);
  for (const s of [-1, 1]) {
    y.block([s * 0.4, 0.4, -0.06], [0.52, 0.2, 0.52], HUE.wood, 0.05).box([s * 0.4, 0.82, -0.36], [0.5, 0.6, 0.13], HUE.wood, [-0.16, 0, 0]).box([s * 0.4, 1.16, -0.42], [0.26, 0.14, 0.1], HUE.woodDark, [-0.16, 0, 0]);
  }
  y.block([0, 0.44, -0.98], [1.46, 0.22, 0.46], HUE.wood, 0.05).box([0, 0.86, -1.26], [1.46, 0.46, 0.13], HUE.wood, [-0.14, 0, 0]);
  y.geo(new THREE.CapsuleGeometry(0.11, 1.36, 4, 8), HUE.cream, [0, 1.0, -1.42], [0, 0, Math.PI / 2]);
  // Windscreen frame
  for (const s of [-1, 1]) y.bar([s * 0.78, 0.92, 0.66], [s * 0.66, 1.36, 0.42], 0.026, HUE.steel, 5);
  y.bar([-0.66, 1.36, 0.42], [0.66, 1.36, 0.42], 0.026, HUE.steel, 5).box([0, 1.29, 0.42], [0.22, 0.07, 0.03], HUE.plum);
  y.bar([-0.1, 0.72, -2.12], [-0.1, 0.72, -2.12], 0.01, HUE.steel, 3);
  for (const s of [0.42, 0.56]) y.bar([s, 0.34, -1.9], [s, 0.34, -2.2], 0.035, HUE.steel, 7);
  return y.done();
}

/** Frame, cranks and saddle of the BMX. The wheels and the bars are own parts. */
export function bmxFrame(main: number): THREE.BufferGeometry {
  const y = new Yard();
  const joint: Record<string, P3> = { head: [0, 0.66, 0.3], low: [0, 0.54, 0.34], crank: [0, 0.29, -0.04], seat: [0, 0.56, -0.2], hub: [0, 0.25, -0.44] };
  y.bar(joint.head!, joint.seat!, 0.02, main, 7).bar(joint.low!, joint.crank!, 0.026, main, 7).bar(joint.seat!, joint.crank!, 0.02, main, 7).bar([0, 0.69, 0.29], [0, 0.51, 0.35], 0.03, HUE.plum, 8);
  for (const s of [-1, 1]) y.bar([s * 0.03, 0.29, -0.06], [s * 0.062, 0.25, -0.44], 0.013, main, 5).bar([s * 0.02, 0.53, -0.21], [s * 0.062, 0.25, -0.44], 0.011, main, 5).cyl([s * 0.11, 0.25, -0.44], 0.02, 0.09, HUE.steel, [0, 0, Math.PI / 2], 7);
  y.bar(joint.seat!, [0, 0.62, -0.225], 0.014, HUE.steel, 6);
  loft(y, [[-0.36, 0.63, 0.06, 0.03, 0.045], [-0.26, 0.62, 0.055, 0.035, 0.04], [-0.1, 0.63, 0.018, 0.03, 0.012]], HUE.plumDark);
  y.bar([-0.055, 0.34, -0.04], [-0.055, 0.275, -0.44], 0.006, HUE.plumDark, 3).bar([-0.055, 0.24, -0.04], [-0.055, 0.225, -0.44], 0.006, HUE.plumDark, 3);
  return y.done();
}

function bmxBars(): THREE.BufferGeometry {
  // Local to the steering head
  const y = new Yard();
  for (const s of [-1, 1]) {
    y.bar([s * 0.045, -0.12, 0.05], [s * 0.05, -0.4, 0.17], 0.014, HUE.steel, 6).box([s * 0.05, -0.41, 0.17], [0.025, 0.05, 0.05], HUE.plum);
    y.bar([s * 0.05, 0.06, 0.03], [s * 0.15, 0.27, 0.0], 0.012, HUE.steel, 6).bar([s * 0.15, 0.27, 0.0], [s * 0.35, 0.29, -0.05], 0.012, HUE.steel, 6).bar([s * 0.23, 0.279, -0.02], [s * 0.36, 0.291, -0.052], 0.019, HUE.brick, 7);
  }
  y.box([0, 0.05, 0.02], [0.13, 0.05, 0.08], HUE.plum).bar([-0.115, 0.2, 0.01], [0.115, 0.2, 0.01], 0.011, HUE.steel, 6).box([0, -0.11, 0.05], [0.13, 0.04, 0.05], HUE.plum).cyl([0, 0.2, 0.012], 0.026, 0.13, HUE.yellow, [0, 0, Math.PI / 2], 8);
  return y.done();
}

const crankSet = (): THREE.BufferGeometry => {
  const y = new Yard();
  y.cyl([-0.055, 0, 0], 0.085, 0.012, HUE.yellow, [0, 0, Math.PI / 2], 16).cyl([0, 0, 0], 0.026, 0.13, HUE.steel, [0, 0, Math.PI / 2], 8);
  for (const s of [-1, 1]) y.bar([s * 0.075, 0, 0], [s * 0.09, 0, s * 0.14], 0.013, HUE.steel, 5);
  return y.done();
};
const pedal = (): THREE.BufferGeometry => new Yard().box([0, 0, 0], [0.1, 0.022, 0.085], HUE.plum).done();

/** Snowmobile without skis and handlebars. */
export function sledBody(main: number): THREE.BufferGeometry {
  const y = new Yard();
  const dark = new THREE.Color(main).multiplyScalar(0.7).getHex();
  // Track with its lugs
  const loop = 26;
  for (let i = 0; i < loop; i += 1) {
    const t = i / loop;
    const flat = 1.45;
    const r = 0.15;
    const round = Math.PI * r;
    const all = 2 * (flat + round);
    let d = t * all;
    let [z, h, a] = [0, 0, 0];
    if (d < flat) [z, h, a] = [-1.15 + d, 0.05, 0];
    else if ((d -= flat) < round) [z, h, a] = [0.3 + Math.sin(d / r) * r, 0.2 - Math.cos(d / r) * r, -d / r];
    else if ((d -= round) < flat) [z, h, a] = [0.3 - d, 0.35, 0];
    else [z, h, a] = [-1.15 - Math.sin((d - flat) / r) * r, 0.2 + Math.cos((d - flat) / r) * r, -(d - flat) / r];
    y.box([0, h, z], [0.42, 0.035, 0.115], i % 2 ? HUE.plumDark : 0x352a33, [a, 0, 0]);
  }
  for (const s of [-1, 1]) {
    for (const z of [-1.1, -0.65, -0.2, 0.24]) y.cyl([s * 0.16, 0.2, z], 0.115, 0.05, HUE.steel, [0, 0, Math.PI / 2], 10);
    // Running boards
    y.box([s * 0.36, 0.32, -0.35], [0.24, 0.04, 1.3], HUE.steel).box([s * 0.47, 0.35, -0.35], [0.03, 0.08, 1.3], dark);
  }
  loft(y, [[-1.3, 0.38, 0.24, 0.14, 0.18], [-1.1, 0.38, 0.26, 0.2, 0.2], [0.3, 0.38, 0.3, 0.2, 0.24]], main);
  // Bonnet, nose, belly
  loft(y, [[0.12, 0.42, 0.34, 0.42, 0.24], [0.45, 0.36, 0.44, 0.48, 0.3], [0.85, 0.34, 0.42, 0.36, 0.26], [1.18, 0.36, 0.26, 0.18, 0.14]], main);
  for (const s of [-1, 1]) {
    y.box([s * 0.42, 0.56, 0.62], [0.05, 0.13, 0.46], HUE.cream, [0, s * -0.08, 0]).box([s * 0.18, 0.62, 1.0], [0.17, 0.08, 0.08], HUE.white, [-0.5, 0, 0]);
    for (let i = 0; i < 3; i += 1) y.box([s * 0.443, 0.44, 0.45 + i * 0.1], [0.03, 0.07, 0.04], HUE.plumDark, [0.3, 0, 0]);
  }
  // Saddle and tail
  loft(y, [[-1.2, 0.58, 0.17, 0.12, 0.12], [-0.9, 0.56, 0.19, 0.16, 0.14], [-0.3, 0.56, 0.18, 0.13, 0.13], [0.16, 0.6, 0.13, 0.16, 0.09]], HUE.plumDark, HUE.plum);
  y.box([0, 0.55, -1.33], [0.3, 0.09, 0.05], HUE.brickDark).bar([-0.2, 0.62, -1.24], [0.2, 0.62, -1.24], 0.018, HUE.steel, 6);
  for (const s of [-1, 1]) y.bar([s * 0.2, 0.62, -1.24], [s * 0.2, 0.56, -1.05], 0.016, HUE.steel, 5);
  y.box([0, 0.28, -1.38], [0.1, 0.05, 0.14], HUE.steel);
  return y.done();
}

const sledSki = (side: number): THREE.BufferGeometry => {
  const y = new Yard();
  const at: P3[] = [[0, 0.02, -0.42], [0, 0.02, 0.42], [0, 0.1, 0.62], [0, 0.24, 0.72]];
  for (let i = 0; i < 3; i += 1) {
    const [a, b] = [at[i]!, at[i + 1]!];
    y.box([0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [0.15, 0.03, Math.hypot(b[1] - a[1], b[2] - a[2]) + 0.02], HUE.yellow, [-Math.atan2(b[1] - a[1], b[2] - a[2]), 0, 0]);
  }
  y.bar([0, 0.24, 0.7], [0, 0.06, 0.34], 0.014, HUE.plum, 5).box([0, 0.08, 0], [0.07, 0.12, 0.2], HUE.plum);
  y.bar([0, 0.12, 0], [-side * 0.2, 0.44, -0.06], 0.022, HUE.steel, 6).bar([0, 0.2, 0], [-side * 0.24, 0.34, -0.12], 0.016, HUE.steel, 5);
  return y.done();
};

function sledBars(): THREE.BufferGeometry {
  const y = new Yard();
  y.bar([0, -0.12, 0.08], [0, 0.06, 0], 0.022, HUE.plum, 6).box([0, 0.07, 0], [0.13, 0.06, 0.07], HUE.plumDark);
  for (const s of [-1, 1]) y.bar([s * 0.03, 0.07, 0], [s * 0.2, 0.12, -0.02], 0.014, HUE.steel, 6).bar([s * 0.19, 0.118, -0.02], [s * 0.34, 0.1, -0.06], 0.021, HUE.plumDark, 7);
  return y.done();
}

/** Tyre-shaped sledge for friends behind the snowmobile. */
export function snowTube(main: number): THREE.BufferGeometry {
  const y = new Yard();
  for (let i = 0; i < 12; i += 1) y.geo(new THREE.TorusGeometry(0.46, 0.2, 9, 3, Math.PI / 6), i % 2 ? main : HUE.cream, [0, 0.21, 0], [Math.PI / 2, 0, (i * Math.PI) / 6]);
  y.cyl([0, 0.1, 0], 0.42, 0.05, HUE.plum, undefined, 16);
  for (const s of [-1, 1]) y.geo(new THREE.TorusGeometry(0.09, 0.018, 5, 9, Math.PI), HUE.plumDark, [s * 0.42, 0.39, 0.02], [0, Math.PI / 2, 0]);
  y.box([0, 0.24, 0.67], [0.1, 0.05, 0.08], HUE.steel);
  return y.done();
}

export class LandCraft {
  readonly root = new THREE.Group();
  /** Only the person, hidden in first person. */
  readonly rider = new THREE.Group();
  /** Everything but the person, tips and shakes. */
  readonly body = new THREE.Group();
  readonly model: number;
  truck: Truck | null = null;
  /** Bikes in the bed right now. */
  bikes = 0;
  private rig: THREE.Group | null = null;
  private shell: THREE.Mesh | null = null;
  private readonly wheels: { at: THREE.Object3D; front: boolean; radius: number }[] = [];
  private bars: THREE.Object3D | null = null;
  private cranks: THREE.Object3D | null = null;
  private readonly pedals: THREE.Object3D[] = [];
  private readonly skis: THREE.Object3D[] = [];
  private roll = 0;
  private turn = 0;
  private pedalling = 0;
  private shift = 0;
  private mood = "";
  private spent = 0;
  private readonly blue: ReturnType<typeof blueLights> | null = null;

  constructor(readonly kind: LandKind, private readonly config: AvatarConfig, model = 0, design = 0) {
    this.model = LAND_CARS[model]?.truck || (LAND_CARS[model]?.model && fleetObject(LAND_CARS[model]!.model!)) ? model : 0;
    this.root.add(this.body, this.rider);
    if (kind === "car") this.buildCar();
    else if (kind === "bmx") this.buildBmx();
    else this.buildSled();
    this.wear(design);
    if (kind === "car" && LAND_CARS[this.model]!.duty) this.root.add((this.blue = blueLights(LAND_CARS[this.model]!.model!)).group);
    this.root.traverse((node) => {
      if ((node as THREE.Mesh).isMesh && (node as THREE.Mesh).material !== glass) node.castShadow = true;
    });
  }

  /** Friends sit where one sees them. */
  get open(): boolean {
    return this.kind !== "car" || this.model === 0 || this.truck !== null;
  }

  seat(index: number): P3 {
    return (this.truck?.seats ?? SEATS)[1 + (index % 3)]!;
  }

  private part(geometry: THREE.BufferGeometry, into: THREE.Object3D = this.body): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, paint);
    into.add(mesh);
    return mesh;
  }

  wear(design: number, art?: string): void {
    const main = design > 0 ? bikeTone(design, art) : null;
    const kind = LAND_CARS[this.model]!.truck;
    if (this.kind === "car" && kind) {
      const old = this.truck;
      if (old) {
        this.body.remove(old.root);
        disposeObject3D(old.root);
      }
      this.truck = buildTruck(kind, truckPaint, glass, main ?? undefined);
      this.truck.root.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh && mesh.material !== glass) mesh.castShadow = mesh.receiveShadow = true;
      });
      this.body.add(this.truck.root);
      this.wheels.length = 0;
      this.wheels.push(...this.truck.wheels);
      this.load(old ? this.bikes : this.truck.bikes.length);
      return;
    }
    if (this.kind === "car" && this.model > 0) {
      const { model, color } = LAND_CARS[this.model]!;
      const old = this.body.children[0];
      const next = fleetObject(model!, main ?? color)!;
      if (old) this.body.remove(old);
      this.body.add(next);
      this.wheels.length = 0;
      for (const node of next.children) {
        if (!node.userData.fleetWheel) continue;
        node.rotation.order = "YXZ";
        this.wheels.push({ at: node, front: node.position.z > 0, radius: fleetWheelRadius(model!) });
      }
      return;
    }
    const color = main ?? (this.kind === "bmx" ? HUE.teal : HUE.brick);
    const shape = this.kind === "car" ? cabrioBody(color) : this.kind === "bmx" ? bmxFrame(color) : sledBody(color);
    if (this.shell) {
      this.shell.geometry.dispose();
      this.shell.geometry = shape;
    } else this.shell = this.part(shape);
  }

  /** So many bikes stand in the bed, gate closed. */
  load(count: number): void {
    if (!this.truck) return;
    this.bikes = Math.max(0, Math.min(this.truck.bikes.length, count));
    loadBed(this.truck, this.bikes);
  }

  /** Taking the last bike off: 0 … 1, gate, ramp and then the bike. Backwards it goes on again. */
  unloading(way: number): void {
    if (!this.truck) return;
    poseBed(this.truck, Math.min(1, way / 0.2), Math.min(1, Math.max(0, (way - 0.14) / 0.26)));
    rollBike(this.truck, this.bikes - 1, bikeWay(way), Math.max(0, (way - 0.88) / 0.12));
  }

  private buildCar(): void {
    const kind = LAND_CARS[this.model]!.truck;
    if (kind) {
      // The seats are the same in every colour
      const probe = buildTruck(kind, truckPaint, glass);
      this.rig = figure(this.config, 0.92, DRIVE);
      this.rig.position.set(...probe.seats[0]!);
      disposeObject3D(probe.root);
      this.rider.add(this.rig);
      return;
    }
    if (this.model > 0) return;
    for (const [x, z] of [[0.8, 1.28], [-0.8, 1.28], [0.8, -1.3], [-0.8, -1.3]] as const) {
      const w = new Yard();
      w.cyl([0, 0, 0], 0.36, 0.22, HUE.plumDark, [0, 0, Math.PI / 2], 18).cyl([Math.sign(x) * 0.1, 0, 0], 0.24, 0.05, HUE.cream, [0, 0, Math.PI / 2], 14).cyl([Math.sign(x) * 0.115, 0, 0], 0.09, 0.05, HUE.steel, [0, 0, Math.PI / 2], 9);
      for (let i = 0; i < 5; i += 1) w.box([Math.sign(x) * 0.13, Math.sin((i / 5) * 6.283) * 0.15, Math.cos((i / 5) * 6.283) * 0.15], [0.02, 0.05, 0.05], HUE.plum, [-(i / 5) * 6.283, 0, 0]);
      const mesh = this.part(w.done());
      mesh.rotation.order = "YXZ";
      mesh.position.set(x, 0.36, z);
      this.wheels.push({ at: mesh, front: z > 0, radius: 0.36 });
    }
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.5), glass);
    pane.position.set(0, 1.14, 0.54);
    pane.rotation.x = -0.5;
    pane.renderOrder = 4;
    this.body.add(pane);
    const wheel = new Yard();
    wheel.geo(new THREE.TorusGeometry(0.17, 0.02, 6, 18), HUE.plumDark).cyl([0, 0, 0], 0.045, 0.03, HUE.steel, [Math.PI / 2, 0, 0], 9);
    for (const a of [0, 2.1, 4.2]) wheel.bar([0, 0, 0], [Math.sin(a) * 0.16, Math.cos(a) * 0.16, 0], 0.013, HUE.steel, 4);
    const column = new THREE.Group();
    column.position.set(0.4, 0.94, 0.36);
    column.rotation.x = 0.42;
    this.bars = this.part(wheel.done(), column);
    this.body.add(column);
    this.rig = figure(this.config, 0.92, DRIVE);
    this.rig.position.set(...SEATS[0]!);
    this.rider.add(this.rig);
  }

  private buildBmx(): void {
    for (const [z, front] of [[-0.44, false], [0.47, true]] as const) {
      const wheel = makeWheel(0.25, 0.055, front ? HUE.yellow : HUE.cream);
      wheel.position.set(0, 0.25, z);
      if (!front) this.body.add(wheel);
      this.wheels.push({ at: wheel, front: false, radius: 0.25 });
      if (!front) continue;
      this.bars = new THREE.Group();
      this.bars.position.set(0, 0.66, 0.3);
      this.part(bmxBars(), this.bars);
      wheel.position.sub(this.bars.position);
      this.bars.add(wheel);
      this.body.add(this.bars);
    }
    this.cranks = new THREE.Group();
    this.cranks.position.set(0, 0.29, -0.04);
    this.part(crankSet(), this.cranks);
    for (const s of [-1, 1]) {
      const p = this.part(pedal(), this.cranks);
      p.position.set(s * 0.15, 0, s * 0.14);
      this.pedals.push(p);
    }
    this.body.add(this.cranks);
    this.rig = figure(bareheaded(this.config), 0.82, FLING);
    headOf(this.rig).add(buildSkateHelmet(HUE.teal, HUE.yellow));
    this.rider.add(this.rig);
  }

  private buildSled(): void {
    for (const s of [-1, 1]) {
      const ski = this.part(sledSki(s));
      ski.position.set(s * 0.46, 0, 0.92);
      this.skis.push(ski);
    }
    this.bars = new THREE.Group();
    this.bars.position.set(0, 0.95, 0.28);
    this.part(sledBars(), this.bars);
    this.body.add(this.bars);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.34, 10, 1, true, -1.05, 2.1), glass);
    shield.position.set(0, 0.96, 0.3);
    shield.rotation.x = -0.35;
    shield.renderOrder = 4;
    this.body.add(shield);
    this.rig = figure({ ...bareheaded(this.config), shirtStyle: "jacket", bottomStyle: "cargo", shoeStyle: "boots" }, 0.92, SLED_SIT);
    this.rig.position.set(0, 0.2, -0.3);
    headOf(this.rig).add(buildMxHelmet(HUE.brick));
    this.rider.add(this.rig);
  }

  /** Call after the root got its place and rotation. */
  update(dt: number, pose: LandPose): void {
    this.spent += dt;
    this.blue?.blink(this.spent);
    const smooth = Math.min(1, dt * 9);
    this.turn += (Math.max(-0.6, Math.min(0.6, -pose.steer * 0.42 + pose.slip * 0.7)) - this.turn) * smooth;
    for (const wheel of this.wheels) {
      wheel.at.rotation.x += (pose.speed * dt) / wheel.radius;
      if (wheel.front) wheel.at.rotation.y = this.turn;
    }
    for (const ski of this.skis) ski.rotation.y = this.turn * 0.8;
    if (this.bars) {
      if (this.kind === "car") this.bars.rotation.z = -this.turn * 3.2;
      else this.bars.rotation.y = this.turn * (this.kind === "bmx" ? 0.7 : 0.9) + (pose.bar ?? 0);
    }
    this.body.rotation.set(0, 0, 0);
    // Thrown off and up again: the vehicle lies on its side meanwhile
    const c = pose.crash;
    const down = c > 0 ? Math.min(1, c * 5) * Math.min(1, (1 - c) * 5) : 0;
    this.rider.position.set(1.5 * down, 0.12 * down, 0.8 * down);
    this.rider.rotation.set(-1.45 * down, 0.5 * down, 0);
    if (down > 0) this.body.rotation.z = -1.35 * down;
    if (this.kind === "car") {
      if (this.model === 0) this.body.position.y = Math.sin(this.spent * 34) * 0.004;
      return;
    }
    if (this.kind === "bmx") this.stand(dt, pose, down);
    else this.sit(dt, pose, down);
  }

  private sit(dt: number, pose: LandPose, down: number): void {
    const f = this.rig!;
    const mood = down > 0.4 ? "fling" : pose.grab ? "grab" : "sit";
    if (mood !== this.mood) {
      this.mood = mood;
      poseSitting(f, mood === "fling" ? FLING : mood === "grab" ? SLED_GRAB : SLED_SIT);
    }
    f.rotation.z += (pose.steer * 0.24 - f.rotation.z) * Math.min(1, dt * 6);
    f.position.y += ((pose.airborne ? 0.3 : 0.2) - pose.load * 0.05 - f.position.y) * Math.min(1, dt * 8);
  }

  /** Feet on the pedals as they go round, hands on the grips. */
  private stand(dt: number, pose: LandPose, down: number): void {
    const f = this.rig!;
    const work = !pose.airborne && down === 0 && pose.speed > 0.4 && pose.speed < 10 && !pose.grab && !pose.grind && Math.abs(pose.tilt ?? 0) < 0.8;
    this.pedalling += ((work ? 1 : 0) - this.pedalling) * Math.min(1, dt * 5);
    // Standing on level pedals whenever nobody pushes
    if (this.pedalling > 0.3) this.roll += pose.speed * dt * 1.25;
    else this.roll += Math.atan2(Math.sin(-this.roll), Math.cos(-this.roll)) * Math.min(1, dt * 7);
    this.cranks!.rotation.x = this.roll;
    for (const p of this.pedals) p.rotation.x = -this.roll;
    this.body.rotation.y = pose.whip;
    const free = Math.abs(pose.whip) > 0.05;
    const size = f.scale.x;
    const high = 0.36 + (free ? 0.3 : 0) - pose.load * 0.12 + (pose.airborne ? 0.05 : 0) + this.pedalling * 0.015 * Math.sin(this.roll * 2);
    this.shift += ((pose.tilt ?? 0) - this.shift) * smoothStep(dt);
    const ahead = this.shift * 0.17;
    f.position.set(0, high, -0.14 + ahead);
    f.rotation.z += (pose.steer * 0.12 - f.rotation.z) * Math.min(1, dt * 6);
    if (down > 0.3) {
      poseSitting(f, FLING);
      return;
    }
    const foot = (side: number): [number, number, number] => {
      const a = this.roll + (side > 0 ? 0 : Math.PI);
      return free
        ? [0.14, 0.32, 0.2 * side]
        : [0.15 / size, (0.29 - Math.sin(a) * 0.14 + 0.012 - high) / size, (-0.04 + Math.cos(a) * 0.14 + 0.14 - ahead) / size];
    };
    const grab = pose.grab && pose.airborne && !free;
    const spin = (pose.bar ?? 0) !== 0;
    poseSitting(f, {
      foot: foot(1),
      footLeft: foot(-1),
      hand: grab ? [0.72, 1.12, -0.05] : spin ? [0.46, 0.98, 0.2] : [0.33 / size, (0.95 - high) / size, (0.25 + 0.14 - ahead) / size],
      bend: grab ? -0.05 : (spin ? 0.3 : 0.62) + this.shift * 0.22 + pose.load * 0.3,
      kneesOut: 0.3,
    });
  }

  dispose(): void {
    // Shared geometry of the city traffic must stay
    if (this.kind === "car" && this.model > 0 && !this.truck) this.body.clear();
  }
}

/** How far the bike has rolled at this moment of unloading. */
const bikeWay = (way: number): number => {
  const k = Math.min(1, Math.max(0, (way - 0.42) / 0.44));
  return k * k * (3 - 2 * k);
};

/** Pickup without anybody in it, for the roadside. */
export function parkedTruck(model: number, design: number, bikes: number, open: boolean): THREE.Group {
  const kind = LAND_CARS[model]?.truck ?? "retro";
  const truck = buildTruck(kind, truckPaint, glass, design > 0 ? (bikeTone(design) ?? undefined) : undefined);
  loadBed(truck, bikes);
  if (open) poseBed(truck, 1, 1);
  truck.root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && mesh.material !== glass) mesh.castShadow = mesh.receiveShadow = true;
  });
  return truck.root;
}

/** Who walks the bike down the ramp. */
export function bikeFigure(config: AvatarConfig): THREE.Group {
  const rig = figure(config, 0.92, { foot: [0.1, 0.03, 0], hand: [0.12, 0.95, 0.36], bend: 0.14 });
  rig.traverse((node) => { node.castShadow = true; });
  return rig;
}

export function stepBikeFigure(rig: THREE.Object3D, craft: LandCraft, way: number, time: number): void {
  const bike = craft.truck?.bikes[craft.bikes - 1];
  if (!bike) return;
  const rolling = way > 0.42 && way < 0.88;
  const swing = rolling ? Math.sin(time * 9) * 0.24 : 0;
  poseSitting(rig, { foot: [0.1, 0.03 + Math.max(0, swing) * 0.3, swing], footLeft: [0.1, 0.03 + Math.max(0, -swing) * 0.3, -swing], hand: way > 0.3 ? [0.12, 0.95, 0.36] : [0.16, 0.8, 0.3], bend: 0.14 });
  // Beside the ramp first, then along with the bike
  const { x, y, z } = bike.at.position;
  const beside = Math.min(1, Math.max(0, (way - 0.3) / 0.12));
  const gone = Math.max(0, (way - 0.88) / 0.12);
  const start = BIKE_OUT + 1.6;
  const [bx, bz] = [x - 0.62 - gone * 0.45, z + 0.12];
  rig.position.set(-1.25 + (bx + 1.25) * beside, beside * (y - (y > 0.4 ? 0.02 : 0)) + 0.02, start + (bz - start) * beside);
  rig.rotation.y = gone * 0.9;
}

/** The red canister. */
export function fuelCan(): THREE.Group {
  const y = new Yard();
  y.block([0, 0, 0], [0.34, 0.44, 0.17], HUE.brick, 0.04).box([0, 0.2, 0.09], [0.24, 0.05, 0.02], HUE.brickDark, [0, 0, 0.7]).box([0, 0.2, 0.09], [0.24, 0.05, 0.02], HUE.brickDark, [0, 0, -0.7]);
  y.bar([-0.12, 0.5, 0], [0.06, 0.5, 0], 0.018, HUE.brickDark, 5).bar([-0.12, 0.42, 0], [-0.12, 0.5, 0], 0.018, HUE.brickDark, 5).bar([0.06, 0.42, 0], [0.06, 0.5, 0], 0.018, HUE.brickDark, 5);
  y.bar([0.12, 0.42, 0], [0.24, 0.56, 0], 0.028, HUE.yellow, 6);
  const root = new THREE.Group();
  root.add(new THREE.Mesh(y.done(), paint));
  return root;
}

const smoothStep = (dt: number): number => 1 - Math.exp(-dt * 9);

/** A friend who rides along: in the car, or on a tube behind the snowmobile. */
export class LandGuest {
  readonly root = new THREE.Group();
  readonly rig: THREE.Group;
  private readonly tube: THREE.Mesh | null;
  private readonly rope: THREE.Line | null;
  private happy = false;
  private at: { x: number; z: number } | null = null;
  private readonly hitch = new THREE.Vector3();
  yaw = 0;
  eye = 1.15;

  constructor(readonly kind: LandKind, config: AvatarConfig) {
    const pulled = kind === "sled";
    this.rig = figure(pulled ? winter(config) : config, 0.92, pulled ? TUBE_SIT : LOUNGE);
    this.root.add(this.rig);
    this.tube = pulled ? new THREE.Mesh(snowTube(HUE.teal), paint) : null;
    this.rope = pulled ? new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: HUE.plumDark })) : null;
    if (this.tube && this.rope) {
      this.rope.frustumCulled = false;
      this.rig.position.set(0, -0.12, -0.06);
      this.root.add(this.tube, this.rope);
    }
    this.root.traverse((node) => { if ((node as THREE.Mesh).isMesh) node.castShadow = true; });
  }

  /** `host` is where the vehicle is drawn right now, `index` the place of this friend. */
  update(host: THREE.Object3D, craft: LandCraft, index: number, speed: number, groundAt: (x: number, z: number) => number): void {
    const { root } = this;
    host.updateMatrixWorld();
    if (!this.tube) {
      root.visible = craft.open;
      root.position.set(...craft.seat(index)).applyMatrix4(host.matrixWorld);
      root.quaternion.copy(host.quaternion);
      this.yaw = Math.atan2(2 * (host.quaternion.x * host.quaternion.z + host.quaternion.w * host.quaternion.y), 1 - 2 * (host.quaternion.x ** 2 + host.quaternion.y ** 2));
      const happy = speed > 13;
      if (happy !== this.happy) {
        this.happy = happy;
        poseSitting(this.rig, happy ? CHEER : LOUNGE);
      }
      return;
    }
    // Pulled along: always a rope's length behind, whichever way it went
    this.hitch.set(0, 0.3, -1.4).applyMatrix4(host.matrixWorld);
    const long = ROPE + index * 2.2;
    const back = Math.atan2(this.hitch.x - host.position.x, this.hitch.z - host.position.z);
    if (!this.at || Math.hypot(this.at.x - this.hitch.x, this.at.z - this.hitch.z) > long + 25) this.at = { x: this.hitch.x + Math.sin(back) * long, z: this.hitch.z + Math.cos(back) * long };
    const dx = this.at.x - this.hitch.x;
    const dz = this.at.z - this.hitch.z;
    const far = Math.hypot(dx, dz) || 0.01;
    if (far > long) this.at = { x: this.hitch.x + (dx / far) * long, z: this.hitch.z + (dz / far) * long };
    this.yaw = Math.atan2(-dx, -dz);
    const { x, z } = this.at;
    const [sx, sz] = [Math.sin(this.yaw) * 0.6, Math.cos(this.yaw) * 0.6];
    const [front, rear, mid] = [groundAt(x + sx, z + sz), groundAt(x - sx, z - sz), groundAt(x, z)];
    root.position.set(x, Math.max(mid, (front + rear) / 2) + 0.02, z);
    root.rotation.set(Math.atan2(rear - front, 1.2), this.yaw, 0, "YXZ");
    root.updateMatrixWorld();
    const line = this.rope!.geometry.getAttribute("position") as THREE.BufferAttribute;
    const end = root.worldToLocal(this.hitch);
    line.setXYZ(0, 0, 0.24, 0.7);
    line.setXYZ(1, end.x, end.y, end.z);
    line.needsUpdate = true;
  }
}
