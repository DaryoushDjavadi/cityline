/**
 * The three pickups with room for the motocross bike: old-timer, off-roader on huge tyres, and the team truck for two bikes.
 * +Z is the front, y = 0 the ground. The tailgate folds down, the ramp slides out of the bed, each bike goes on and off by itself.
 */
import * as THREE from "three";
import { HUE, Yard, type P3 } from "./shipyard.ts";
import { buildPitbikeGroup } from "./pitbikeModel.ts";

const dark = (c: number, k = 0.72) => new THREE.Color(c).multiplyScalar(k).getHex();
export type TruckKind = "retro" | "baja" | "team";
interface Plan { main: number; second: number; lift: number; wheel: number; tyre: number; cab: number; bed: number; round: boolean; kind: TruckKind }

function tyres(y: Yard, side: number, r: number, w: number, rim: number, knobs: boolean): void {
  y.cyl([0, 0, 0], r, w, HUE.plumDark, [0, 0, Math.PI / 2], 22);
  if (knobs) for (let i = 0; i < 18; i += 1) { const a = (i / 18) * Math.PI * 2; y.box([0, Math.cos(a) * r, Math.sin(a) * r], [w * 0.96, 0.07, 0.1], 0x332832, [a, 0, 0]); }
  y.cyl([side * (w / 2 + 0.005), 0, 0], r * 0.6, 0.03, rim, [0, 0, Math.PI / 2], 16);
  y.cyl([side * (w / 2 + 0.025), 0, 0], r * 0.2, 0.05, HUE.steel, [0, 0, Math.PI / 2], 10);
  for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2; y.cyl([side * (w / 2 + 0.02), Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42], r * 0.09, 0.02, HUE.plumDark, [0, 0, Math.PI / 2], 8); }
}

export interface Truck {
  root: THREE.Group;
  wheels: { at: THREE.Object3D; front: boolean; radius: number }[];
  /** Turns down round its lower edge: 0 closed, 1 flat. */
  gate: THREE.Group;
  /** Lies in the bed and slides out: 0 in, 1 out. */
  ramp: THREE.Group;
  /** Bikes with their straps, in the bed. */
  bikes: { at: THREE.Group; home: THREE.Vector3; straps: THREE.Object3D }[];
  floor: number;
  back: number;
  /** Driver first, then those who sit in the cab, then the bed. */
  seats: P3[];
  eye: P3;
}

/** `main` paints another colour over the bodywork. */
export function buildTruck(kind: TruckKind, paint: THREE.Material, glass: THREE.Material, main?: number): Truck {
  const p = { ...PLANS[kind], ...(main !== undefined ? { main } : {}) };
  const g = new THREE.Group();
  const y = new Yard();
  const pane = new Yard();
  const wheels: Truck["wheels"] = [];
  const add = (yard: Yard, into: THREE.Object3D = g): THREE.Mesh => {
    const mesh = new THREE.Mesh(yard.done(), paint);
    into.add(mesh);
    return mesh;
  };
  const W = 0.94;
  const sill = 0.36 + p.lift, belt = sill + 0.68, roof = belt + 0.62;
  const back = BACK, bedFront = back + p.bed, cabFront = bedFront + p.cab, nose = cabFront + 1.25;
  const D = dark(p.main);
  // frame
  y.box([0, sill - 0.06, (nose + back) / 2], [1.3, 0.16, nose - back - 0.3], HUE.plumDark);
  // cab lower
  y.block([0, sill, (bedFront + cabFront) / 2 + 0.02], [W * 2, belt - sill, p.cab + 0.06], p.main, 0.05);
  y.box([0, sill + 0.2, (bedFront + cabFront) / 2], [W * 2 + 0.02, 0.2, p.cab - 0.04], p.second);
  // glass house
  const half = (h: number): number => W - 0.06 - ((h - belt) / (roof - belt)) * 0.14;
  const rake = p.kind === "retro" ? 0.3 : 0.42;
  pane.prism([[cabFront - 0.02, belt], [cabFront - rake, roof], [bedFront + 0.1, roof], [bedFront + 0.03, belt]], half, HUE.glass);
  for (const s of [-1, 1]) {
    y.bar([s * half(belt), belt, cabFront - 0.02], [s * half(roof), roof, cabFront - rake], 0.042, p.main, 6);
    y.bar([s * half(belt), belt, bedFront + 0.05], [s * half(roof), roof, bedFront + 0.12], 0.06, p.main, 6);
    const mids = p.cab > 1.6 ? [bedFront + p.cab * 0.46] : [];
    for (const m of mids) y.bar([s * half(belt), belt, m], [s * half(roof), roof, m - 0.04], 0.05, p.main, 6);
    // seams and handles
    for (const m of [bedFront + 0.12, ...mids, cabFront - 0.12]) y.box([s * (W + 0.012), sill + 0.35, m], [0.012, 0.6, 0.018], D);
    for (const m of mids.length ? [bedFront + 0.35, mids[0]! + 0.2] : [bedFront + 0.35]) y.box([s * (W + 0.03), belt - 0.12, m], [0.04, 0.04, 0.17], HUE.steel);
    y.box([s * (W + 0.14), belt + 0.13, cabFront - 0.3], [0.16, 0.2, 0.08], p.second).bar([s * W, belt, cabFront - 0.25], [s * (W + 0.12), belt + 0.08, cabFront - 0.28], 0.02, HUE.plum, 5);
  }
  const rl = p.cab - rake - 0.02;
  y.block([0, roof - 0.02, bedFront + 0.1 + rl / 2 - 0.02], [half(roof) * 2 + 0.1, 0.11, rl + 0.1], p.kind === "retro" ? p.second : p.main, 0.04);
  // bonnet and front
  const hood = nose - cabFront;
  y.block([0, sill, cabFront + hood / 2], [W * 2 - 0.02, belt - sill - 0.08, hood], p.main, p.round ? 0.14 : 0.06);
  y.box([0, belt - 0.07, cabFront + hood / 2 - 0.05], [0.8, 0.04, hood - 0.3], p.kind === "baja" ? HUE.plumDark : p.second);
  y.box([0, sill + 0.34, nose], [1.5, 0.28, 0.05], p.kind === "retro" ? HUE.cream : HUE.plumDark);
  for (const h of [0.27, 0.34, 0.41]) y.box([0, sill + h, nose + 0.03], [0.96, 0.02, 0.02], HUE.steel);
  for (const s of [-1, 1]) {
    if (p.kind === "team") y.box([s * 0.68, sill + 0.35, nose + 0.03], [0.3, 0.18, 0.06], HUE.white);
    else y.cyl([s * 0.66, sill + 0.34, nose + 0.03], 0.14, 0.07, HUE.steel, [Math.PI / 2, 0, 0], 14).cyl([s * 0.66, sill + 0.34, nose + 0.06], 0.11, 0.05, HUE.white, [Math.PI / 2, 0, 0], 14);
  }
  y.block([0, sill - 0.1, nose + 0.08], [W * 2 + 0.04, 0.2, 0.16], p.kind === "baja" ? HUE.plum : HUE.steel, 0.04);
  // bed
  const floor = sill + 0.26, rim = belt - 0.02, mid = (back + bedFront) / 2;
  y.box([0, floor - 0.06, mid], [W * 2 - 0.04, 0.12, p.bed], HUE.plum);
  for (let i = -3; i <= 3; i += 1) y.box([i * 0.22, floor + 0.01, mid], [0.12, 0.03, p.bed - 0.14], p.kind === "baja" ? HUE.steel : HUE.wood);
  for (const s of [-1, 1]) {
    y.box([s * (W - 0.05), (sill + rim) / 2, mid], [0.1, rim - sill, p.bed - 0.02], p.main);
    y.box([s * (W - 0.05), rim + 0.02, mid], [0.15, 0.05, p.bed], D);
    y.box([s * (W + 0.008), sill + 0.3, mid], [0.012, 0.2, p.bed - 0.1], p.second);
    y.box([s * (W - 0.02), sill + 0.42, back + 0.0], [0.13, 0.26, 0.06], HUE.brickDark).box([s * (W - 0.02), sill + 0.25, back], [0.13, 0.09, 0.06], HUE.yellow);
  }
  y.box([0, (floor + rim) / 2, bedFront - 0.04], [W * 2, rim - floor, 0.08], p.main);
  y.block([0, sill - 0.08, back - 0.05], [W * 2 - 0.1, 0.16, 0.16], HUE.steel, 0.04).box([0, sill + 0.02, back - 0.14], [0.42, 0.11, 0.015], HUE.white);
  // wheels and arches
  const front = nose - 0.62, rear = back + 0.82;
  for (const s of [-1, 1]) for (const z of [front, rear]) {
    y.cyl([s * (W - 0.13), p.wheel + 0.02, z], p.wheel + 0.1, 0.3, 0x332832, [0, 0, Math.PI / 2], 22);
    y.geo(new THREE.TorusGeometry(p.wheel + 0.12, p.kind === "baja" ? 0.085 : 0.05, 6, 20, Math.PI), p.kind === "baja" ? HUE.plumDark : D, [s * (W + 0.02), p.wheel + 0.02, z], [0, Math.PI / 2, 0]);
    const wheel = new Yard();
    tyres(wheel, s, p.wheel, p.tyre, p.kind === "retro" ? HUE.cream : p.kind === "baja" ? HUE.yellow : HUE.steel, p.kind === "baja");
    const at = add(wheel);
    at.rotation.order = "YXZ";
    at.position.set(s * (W - 0.04 + (p.kind === "baja" ? 0.1 : 0)), p.wheel, z);
    wheels.push({ at, front: z === front, radius: p.wheel });
  }
  const bikes: Truck["bikes"] = [];
  const bike = (color: number, x: number): void => {
    const z = bedFront - 1.12;
    const at = buildPitbikeGroup(color, { withRider: false }).root;
    at.position.set(x, floor + 0.03, z);
    const hold = (v: number): number => Math.max(-W + 0.12, Math.min(W - 0.12, v));
    const ties = new Yard();
    for (const s of [-1, 1]) ties.bar([x + s * 0.2, floor + 0.86, z + 0.42], [hold(x + s * 0.72), rim - 0.04, bedFront - 0.12], 0.014, HUE.yellow, 4).bar([x + s * 0.08, floor + 0.52, z - 0.45], [hold(x + s * 0.7), rim - 0.04, back + 0.16], 0.014, HUE.yellow, 4);
    g.add(at);
    bikes.push({ at, home: at.position.clone(), straps: add(ties) });
  };
  const gate = new THREE.Group();
  gate.position.set(0, floor - 0.02, back + 0.04);
  const door = new Yard();
  door.box([0, (rim - floor) / 2 + 0.02, 0], [W * 2 - 0.2, rim - floor, 0.08], p.main).box([0, rim - floor - 0.1, -0.05], [0.3, 0.06, 0.03], HUE.steel);
  add(door, gate);
  g.add(gate);
  const ramp = new THREE.Group();
  const rail = new Yard();
  for (const s of [-1, 1]) rail.box([s * 0.15, 0, -RAMP / 2], [0.05, 0.07, RAMP], HUE.steel);
  for (let i = 0; i < 10; i += 1) rail.box([0, 0.02, -RAMP * ((i + 0.5) / 10)], [0.32, 0.03, 0.06], HUE.steel);
  add(rail, ramp);
  ramp.visible = false;
  g.add(ramp);
  if (p.kind === "retro") {
    bike(HUE.teal, 0);
    // spare fuel can and helmet
    y.block([-0.66, floor + 0.02, bedFront - 0.3], [0.26, 0.4, 0.2], HUE.brick, 0.04);
  } else if (p.kind === "baja") {
    bike(HUE.brick, 0);
    // roll bar with lamps
    for (const s of [-1, 1]) y.bar([s * 0.8, rim, bedFront - 0.12], [s * 0.72, roof + 0.16, bedFront - 0.1], 0.05, HUE.plumDark, 8).bar([s * 0.74, roof, bedFront - 0.1], [s * 0.82, rim, bedFront - 0.75], 0.045, HUE.plumDark, 8);
    y.bar([-0.74, roof + 0.16, bedFront - 0.1], [0.74, roof + 0.16, bedFront - 0.1], 0.05, HUE.plumDark, 8);
    for (const x of [-0.5, -0.17, 0.17, 0.5]) y.cyl([x, roof + 0.3, bedFront - 0.06], 0.13, 0.12, HUE.plumDark, [Math.PI / 2, 0, 0], 12).cyl([x, roof + 0.3, bedFront + 0.01], 0.1, 0.03, HUE.yellow, [Math.PI / 2, 0, 0], 12);
    // bull bar
    for (const s of [-1, 1]) y.bar([s * 0.42, sill - 0.05, nose + 0.2], [s * 0.36, sill + 0.52, nose + 0.2], 0.04, HUE.steel, 7);
    y.bar([-0.36, sill + 0.52, nose + 0.2], [0.36, sill + 0.52, nose + 0.2], 0.04, HUE.steel, 7);
  } else {
    bike(HUE.brick, -0.4); bike(HUE.teal, 0.4);
    // roof rack with box
    for (const s of [-1, 1]) y.bar([s * 0.62, roof + 0.14, bedFront + 0.25], [s * 0.62, roof + 0.14, cabFront - rake - 0.15], 0.025, HUE.plumDark, 6);
    for (const z of [0.3, 0.75, 1.2]) y.bar([-0.62, roof + 0.14, bedFront + z], [0.62, roof + 0.14, bedFront + z], 0.02, HUE.plumDark, 6);
    y.block([0.15, roof + 0.15, bedFront + 0.6], [0.8, 0.22, 0.6], HUE.brick, 0.05);
  }
  // steering wheel, seats
  y.geo(new THREE.TorusGeometry(0.16, 0.022, 6, 16), HUE.plumDark, [0.4, belt + 0.02, cabFront - 0.42], [0.5, 0, 0]);
  const rows = p.cab > 1.6 ? [cabFront - 0.98, bedFront + 0.4] : [cabFront - 0.98];
  for (const z of rows) for (const s of [-1, 1]) y.block([s * 0.4, belt - 0.06, z - 0.32], [0.46, 0.34, 0.14], HUE.wood, 0.04);
  add(y);
  const window = new THREE.Mesh(pane.done(), glass);
  window.renderOrder = 4;
  g.add(window);
  const hip = roof - 1.48;
  const cab = rows.flatMap((z): P3[] => [[0.4, hip, z], [-0.4, hip, z]]);
  const bed: P3[] = [[-0.62, floor - 0.12, back + 0.62], [0.62, floor - 0.12, back + 0.62]];
  return { root: g, wheels, gate, ramp, bikes, floor, back, seats: [...cab, ...bed].slice(0, 4), eye: [0.4, belt + 0.36, cabFront - 0.6] };
}

/** Length of the ramp. */
const RAMP = 2.1;
const BACK = -2.75;
/** Where the bike stands on the ground, along the pickup. */
export const BIKE_OUT = BACK - 0.4 - RAMP - 0.6;

/** Tailgate and ramp, each 0 … 1. */
export function poseBed(truck: Truck, gate: number, ramp: number): void {
  truck.gate.rotation.x = -(Math.PI / 2) * gate;
  truck.ramp.visible = ramp > 0.02;
  // First out over the gate, then the end comes down to the ground
  const out = Math.min(1, ramp / 0.6);
  const down = Math.max(0, (ramp - 0.6) / 0.4);
  truck.ramp.position.set(truck.bikes.length > 1 ? truck.bikes[0]!.home.x : 0, truck.floor + 0.05, truck.back + RAMP * (1 - out) - 0.36 * out);
  truck.ramp.rotation.x = -Math.asin(Math.min(0.9, truck.floor / RAMP)) * down;
}

/** One bike on its way out of the bed: 0 in place, 1 behind the ramp on the ground. `turn` 1 = nose away from the pickup. */
export function rollBike(truck: Truck, index: number, way: number, turn = 0): void {
  const bike = truck.bikes[index];
  if (!bike) return;
  bike.straps.visible = way <= 0 && bike.at.visible;
  const edge = truck.back - 0.4;
  const end = BIKE_OUT;
  const z = bike.home.z + (end - bike.home.z) * way;
  const slope = Math.min(1, Math.max(0, (edge - z) / RAMP));
  const tilt = Math.asin(Math.min(0.9, truck.floor / RAMP));
  // Over the edge and down, nose up all the way
  bike.at.position.set(truck.bikes.length > 1 && index > 0 ? bike.home.x + (truck.bikes[0]!.home.x - bike.home.x) * Math.min(1, way * 2.5) : bike.home.x, bike.home.y * (1 - slope), z);
  bike.at.rotation.y = Math.PI * turn;
  bike.at.rotation.x = -tilt * Math.min(1, slope * 4) * Math.min(1, (1 - slope) * 4 + (z > end + 0.4 ? 0.2 : 0));
}

/** Everything back as it was, `count` bikes in the bed. */
export function loadBed(truck: Truck, count: number): void {
  truck.bikes.forEach((bike, i) => {
    bike.at.visible = i < count;
    rollBike(truck, i, 0);
  });
  poseBed(truck, 0, 0);
}

const PLANS: Record<TruckKind, Plan> = {
  retro: { kind: "retro", main: HUE.brick, second: HUE.cream, lift: 0.08, wheel: 0.4, tyre: 0.24, cab: 1.35, bed: 2.3, round: true },
  baja: { kind: "baja", main: HUE.teal, second: HUE.orange, lift: 0.42, wheel: 0.56, tyre: 0.38, cab: 1.4, bed: 2.3, round: false },
  team: { kind: "team", main: HUE.yellow, second: HUE.plum, lift: 0.14, wheel: 0.44, tyre: 0.27, cab: 2.1, bed: 2.3, round: false },
};
