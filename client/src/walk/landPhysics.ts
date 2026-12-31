/**
 * Riding on land: car, BMX and snowmobile move by the same few rules, only the numbers differ.
 * No drawing here, so all of it can be tested. Heading as everywhere: 0 = +Z, +PI/2 = +X.
 */
import type { SkateLine } from "../../../shared/src/skatePieces.ts";
import { GrindMoves, GrindSpin, grindStick } from "./boardStick.ts";
import { sportLevel } from "./sportLevel.ts";

export type LandKind = "car" | "bmx" | "sled";

export interface LandInput {
  /** -1 left … 1 right; in the air it spins. */
  steer: number;
  /** -1 brake and back … 1 full; in the air a fresh push rolls over. */
  gas: number;
  /** Car: hand brake. Others: held loads a jump, let go jumps. */
  jump: boolean;
  /** BMX on the ground: manual. In the air: grab, with the stick to a side a tailwhip. */
  grab: boolean;
  /** BMX, right stick: -1 weight on the back … 1 on the front. In the air forward spins the bars. */
  tilt?: number;
  /** BMX, right stick: -1 left … 1 right. In the air it kicks the frame round. */
  side?: number;
}

export interface LandWorld {
  /** Edges and rails close by, for the pegs. */
  lines?: readonly SkateLine[];
  height(x: number, z: number): number;
  blocked(x: number, z: number, kind: LandKind): boolean;
  /** Share of the top speed this ground allows, and how well the wheels or skis hold on it (1 = dry road). */
  ground(x: number, z: number, kind: LandKind): { pace: number; grip: number };
}

export type LandEvent =
  | { type: "jump" }
  | { type: "grind"; name: string; change?: "new" | "again" }
  | { type: "trick"; name: string; points: number }
  | { type: "land"; clean: boolean; hard: number }
  | { type: "bail"; why: string }
  | { type: "bump"; hard: number };

interface Tuning {
  name: string;
  top: number;
  back: number;
  /** Seconds to get going. */
  haste: number;
  turn: number;
  lean: number;
  /** How fast the way of travel follows the nose on a dry road, per second. */
  grip: number;
  /** Half the length, for walls in front of the nose. */
  nose: number;
  gravity: number;
  /** Highest speed upwards a ramp can give. */
  kick: number;
  hop: readonly [number, number];
  loadTime: number;
  spin: number;
  flip: number;
  grab: string;
}

export const LAND_KINDS: Record<LandKind, Tuning> = {
  car: { name: "Auto", top: 25, back: 7, haste: 1.7, turn: 2, lean: 0.07, grip: 8.5, nose: 1.7, gravity: 14, kick: 7, hop: [0, 0], loadTime: 1, spin: 0, flip: 0, grab: "" },
  bmx: { name: "BMX", top: 11, back: 1.6, haste: 0.8, turn: 2.7, lean: 0.42, grip: 14, nose: 0.6, gravity: 10, kick: 8.5, hop: [2.7, 5.2], loadTime: 0.5, spin: 6.6, flip: 6.4, grab: "No Hander" },
  sled: { name: "Schneemobil", top: 21, back: 4, haste: 1.2, turn: 1.9, lean: 0.3, grip: 5, nose: 1.3, gravity: 9.8, kick: 9, hop: [2.4, 6], loadTime: 0.6, spin: 4.8, flip: 5.2, grab: "Superman" },
};

const FULL = Math.PI * 2;
const SUB = 1 / 120;
/** Steeper than this is a wall and not a ramp. */
const WALL = 3.2;
const WHIP_SECONDS = 0.55;
const MANUAL_SECONDS = 4;
const BAR_SECONDS = 0.42;
/** Hubs above the ground, and how far in front of and behind the middle they are. */
const HUB = 0.25;
const FRONT = 0.47;
const REAR = -0.44;

/** On the pegs: which one carries, by the weight on the right stick. */
export function pegName(tilt: number, side: number): string {
  if (tilt > 0.4) return "Toothpick";
  if (tilt < -0.4) return "Icepick";
  return side < -0.45 ? "Feeble Grind" : side > 0.45 ? "Smith Grind" : "Double Peg";
}

interface PegGrind { line: SkateLine; dir: 1 | -1; at: number; len: number; v: number; name: string;
  /** Pegs of this side: the bike hangs where it came from. */
  side: number;
  time: number;
  /** Which hub carries: 1 front, -1 rear, 0 both. */
  hub: number;
  twist: number;
  /** What is left of the way over to the rail. */
  off: [number, number, number] }
export const wrapTurn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export class LandBody {
  readonly grindSpin = new GrindSpin();
  x = 0;
  y = 0;
  z = 0;
  /** Where the nose points. */
  yaw = 0;
  /** Where it really goes: behind the nose while drifting. */
  way = 0;
  /** Along the way, below 0 backwards. */
  speed = 0;
  vy = 0;
  mode: "ground" | "air" | "grind" | "crash" = "ground";
  spin = 0;
  flip = 0;
  /** Tailwhip: turn of the frame under the rider. */
  whip = 0;
  /** Barspin: turn of the bars. */
  bar = 0;
  /** On two wheels the other one stays on the ground: how much higher the middle is. */
  lift = 0;
  grind: PegGrind | null = null;
  /** While grinding: over 1 to a side one falls off. */
  balance = 0;
  pitch = 0;
  roll = 0;
  airTime = 0;
  load = 0;
  peak = 0;
  crashTime = 0;
  crashAll = 1;
  drifting = false;
  manual = false;
  /** The manual is on the front wheel. */
  nose = false;
  /** The hand brake is pulled or the wheels spin: smoke. */
  skid = 0;
  readonly events: LandEvent[] = [];
  private held = false;
  private steerFree = false;
  private gasFree = false;
  private spinRate = 0;
  private flipRate = 0;
  private grabTime = 0;
  private whipping = false;
  private whipSide = 1;
  private whips = 0;
  private driftTime = 0;
  private driftTurn = 0;
  private driftWorth = 0;
  private straight = 0;
  private manualTime = 0;
  private manualRest = 0;
  private bumpWait = 0;
  private launchY = 0;
  private wobble = 0;
  private cool = 0;
  private barring = false;
  private bars = 0;
  private tiltTime = 0;
  /** After a hop the finger is still at the edge: it has to pass the middle first. */
  private tiltFree = true;
  private sideFree = true;
  private readonly moves = new GrindMoves();

  constructor(readonly kind: LandKind) {}

  get tuning(): Tuning {
    return LAND_KINDS[this.kind];
  }

  /** Points of the drift that is still going on. */
  get driftPoints(): number {
    return this.drifting ? Math.round(this.driftWorth) : 0;
  }

  /** In the middle of something: the combo clock stands still. */
  get busy(): boolean {
    return this.mode === "air" || this.mode === "grind" || this.manual || this.drifting;
  }

  place(x: number, z: number, yaw: number, world: LandWorld): void {
    Object.assign(this, { x, z, yaw, way: yaw, y: world.height(x, z), speed: 0, vy: 0, mode: "ground", spin: 0, flip: 0, whip: 0, pitch: 0, roll: 0, load: 0, airTime: 0, spinRate: 0, flipRate: 0, held: false, drifting: false, manual: false, manualTime: 0, driftTime: 0, skid: 0, whipping: false, whips: 0, bar: 0, bars: 0, barring: false, grind: null, balance: 0, lift: 0, nose: false, tiltFree: true });
  }

  step(dt: number, input: LandInput, world: LandWorld): void {
    const n = Math.max(1, Math.ceil(Math.min(dt, 0.1) / SUB));
    const h = Math.min(dt, 0.1) / n;
    for (let i = 0; i < n; i += 1) this.tick(h, input, world);
  }

  private tick(dt: number, input: LandInput, world: LandWorld): void {
    this.bumpWait -= dt;
    this.manualRest -= dt;
    this.cool -= dt;
    if (Math.abs(input.tilt ?? 0) < 0.3) this.tiltFree = true;
    if (Math.abs(input.side ?? 0) < 0.3) this.sideFree = true;
    this.lift += ((this.manual && this.mode === "ground" ? 0.17 : 0) - this.lift) * Math.min(1, dt * 11);
    if (this.mode === "crash") {
      this.crashTime -= dt;
      this.speed *= Math.exp(-2.6 * dt);
      this.travel(dt, world);
      this.y += (world.height(this.x, this.z) - this.y) * Math.min(1, dt * 9);
      if (this.crashTime <= 0) {
        Object.assign(this, { mode: "ground", vy: 0, spin: 0, flip: 0, whip: 0, bar: 0, pitch: 0, roll: 0, spinRate: 0, flipRate: 0, speed: 0, way: this.yaw, held: input.jump });
      }
      return;
    }
    if (this.mode === "grind") return this.slide(dt, input, world);
    if (this.mode === "air") {
      this.fly(dt, input);
      if (this.catchLine(input, world)) return;
    }
    else this.drive(dt, input, world);
    const crashed = !this.travel(dt, world);
    if (crashed) return;
    this.rest(dt, world);
  }

  private drive(dt: number, input: LandInput, world: LandWorld): void {
    const k = this.tuning;
    const { pace, grip } = world.ground(this.x, this.z, this.kind);
    const top = k.top * pace;
    const full = Math.min(1, Math.abs(this.speed) / k.top);
    const brake = k.hop[1] === 0 && input.jump;
    const slip = wrapTurn(this.yaw - this.way);
    // Nose: little at a standstill, less at full speed, more with the hand brake
    const bite = Math.min(1, Math.abs(this.speed) / 4.5) * (1 - 0.5 * full) * (brake || this.drifting ? 1.35 : 1) * (this.kind === "car" ? 0.55 + 0.45 * Math.min(1, grip + 0.3) : 1);
    // Weight to a side pulls a BMX tighter round the bend
    const steer = clamp(input.steer + (input.side ?? 0) * 0.45, -1, 1);
    const turn = -steer * k.turn * bite * Math.sign(this.speed || 1) * dt;
    this.yaw = wrapTurn(this.yaw + turn);
    const slide = this.kind === "car" && this.speed > 4 && (brake || (this.drifting && input.gas > 0.1 && Math.abs(slip) > 0.14));
    const hold = k.grip * grip * (slide ? (brake ? 0.13 : 0.24) : 1);
    this.way = wrapTurn(this.way + wrapTurn(this.yaw - this.way) * (1 - Math.exp(-hold * dt)));
    // More than sideways: it spins round and stands
    const off = wrapTurn(this.yaw - this.way);
    if (Math.abs(off) > 1.75) {
      this.speed *= Math.exp(-3 * dt);
      if (this.speed < 3) this.way = this.yaw;
    }
    let want = 0;
    let time = 2.6;
    if (input.gas > 0.05) {
      want = top * input.gas * (1 - 0.12 * Math.abs(input.steer));
      time = this.speed < 0 ? 0.35 : want > this.speed ? k.haste : 1.4;
    } else if (input.gas < -0.05) {
      want = this.speed > 0.4 ? 0 : k.back * input.gas;
      time = this.speed > 0.4 ? 0.55 : 0.7;
    }
    if (brake) {
      want = Math.min(want, this.speed * 0.6);
      time = 1.5;
    }
    this.speed += (want - this.speed) * (1 - Math.exp(-dt / time));
    if (Math.abs(this.speed) < 0.05 && input.gas === 0) this.speed = 0;
    // Down a hill it rolls by itself, up it gets slower
    const [sx, sz] = [Math.sin(this.way), Math.cos(this.way)];
    const rise = clamp((world.height(this.x + sx, this.z + sz) - world.height(this.x - sx, this.z - sz)) / 2, -1.5, 1.5);
    if (Math.abs(this.speed) > 0.6 || Math.abs(rise) > 0.12) this.speed -= k.gravity * (rise / Math.hypot(1, rise)) * (this.kind === "bmx" ? 0.55 : 0.3) * dt;
    this.speed = clamp(this.speed, -k.back * 1.5, k.top * 1.25);
    this.skid = brake && Math.abs(this.speed) > 3 ? 1 : Math.min(1, Math.max(0, (Math.abs(off) - 0.18) * 2) * Math.min(1, Math.abs(this.speed) / 8));
    this.drift(dt, off, turn);
    this.twoWheels(dt, input);
    if (k.hop[1] > 0) this.press(dt, input.jump, world);
    const lean = this.kind === "car" ? -clamp(off, -1, 1) * 0.09 - input.steer * k.lean * full : (input.steer + (input.side ?? 0) * 0.6) * k.lean * Math.min(1, full * 1.7);
    this.roll += (lean - this.roll) * Math.min(1, dt * 6);
  }

  private drift(dt: number, off: number, turn: number): void {
    if (this.kind !== "car") return;
    const wide = Math.abs(off);
    if (wide > 0.2 && wide < 1.75 && this.speed > 5) {
      if (!this.drifting) {
        this.drifting = true;
        this.driftTime = this.driftTurn = this.driftWorth = 0;
      }
      this.straight = 0;
      this.driftTime += dt;
      this.driftTurn += turn;
      this.driftWorth += (wide * 70 + this.speed * 3.2) * dt;
      return;
    }
    if (!this.drifting) return;
    this.straight += dt;
    // Swinging over to the other side is still the same drift
    if (this.straight > 0.35 || wide >= 1.75 || this.speed < 3) this.endDrift(wide < 1.75);
  }

  private endDrift(held: boolean): void {
    this.drifting = false;
    if (!held || this.driftTime < 0.55) return;
    const rounds = Math.floor(Math.abs(this.driftTurn) / (FULL * 0.92));
    const name = rounds > 0 ? (rounds > 1 ? `${rounds} Donuts` : "Donut") : this.driftTime > 3 ? "Langer Drift" : "Drift";
    this.events.push({ type: "trick", name, points: Math.round(this.driftWorth * (rounds > 0 ? 1.4 : 1)) });
  }

  private twoWheels(dt: number, input: LandInput): void {
    if (this.kind !== "bmx") return;
    const tilt = this.tiltFree ? input.tilt ?? 0 : 0;
    this.tiltTime = Math.abs(tilt) > 0.5 ? this.tiltTime + dt : 0;
    // A short pull back only bends the knees for a hop
    const by = this.tiltTime > 0.22 || (this.manual && Math.abs(tilt) > 0.35);
    const on = (input.grab || by) && this.speed > 2 && this.manualRest <= 0 && this.manualTime < MANUAL_SECONDS;
    if (on) {
      if (!this.manual) this.nose = !input.grab && tilt > 0;
      this.manual = true;
      this.manualTime += dt;
    } else if (this.manual) this.endManual();
  }

  private endManual(): void {
    if (this.manualTime > 0.45) this.events.push({ type: "trick", name: this.nose ? "Nose Manual" : "Manual", points: Math.round(60 + 90 * this.manualTime) });
    this.manual = this.nose = false;
    this.manualTime = 0;
    this.manualRest = 0.3;
  }

  private press(dt: number, jump: boolean, world: LandWorld): void {
    const k = this.tuning;
    if (jump) {
      this.held = true;
      this.load = Math.min(1, this.load + dt / k.loadTime);
      return;
    }
    if (!this.held) return;
    this.held = false;
    const load = this.load;
    this.load = 0;
    this.hop(load, world);
  }

  /** The flick of the right stick: up at once, from the ground or off a rail. */
  pop(power: number, world: LandWorld): void {
    if (this.mode === "ground" || this.mode === "grind") this.hop(clamp(power, 0, 1), world);
  }

  private hop(load: number, world: LandWorld): void {
    const k = this.tuning;
    const lift = k.hop[0] + (k.hop[1] - k.hop[0]) * load;
    const rail = this.mode === "grind";
    const go = this.kind === "sled" ? Math.min(1, Math.abs(this.speed) / 9) * Math.min(1, world.ground(this.x, this.z, this.kind).pace + 0.2) : 1;
    this.leave(Math.max(this.vy, 0) * 0.75 + lift * go);
    if (this.kind === "bmx" && !rail) this.events.push({ type: "trick", name: "Bunny Hop", points: 50 });
  }

  /** The pegs find a rail or an edge while coming down on it. */
  private catchLine(input: LandInput, world: LandWorld): boolean {
    if (this.kind !== "bmx" || !world.lines || this.cool > 0 || this.vy > 1.4) return false;
    if (Math.abs(wrapTurn(this.flip)) > 0.8 || (this.whipping && Math.min(Math.abs(this.whip), FULL - Math.abs(this.whip)) > 1.6)) return false;
    const [vx, vz] = [Math.sin(this.way) * this.speed, Math.cos(this.way) * this.speed];
    for (const line of world.lines) {
      const [dx, dz] = [line.bx - line.ax, line.bz - line.az];
      const len = Math.hypot(dx, dz);
      const part = clamp(((this.x - line.ax) * dx + (this.z - line.az) * dz) / (len * len), 0, 1);
      const [px, pz] = [line.ax + dx * part, line.az + dz * part];
      if (Math.hypot(px - this.x, pz - this.z) > 0.65) continue;
      const py = line.ay + (line.by - line.ay) * part;
      if (Math.abs(this.y - py) > 0.44) continue;
      const along = (vx * dx + vz * dz) / len;
      if (Math.abs(along) < Math.max(1.1, Math.abs(this.speed) * 0.42)) continue;
      const dir = along < 0 ? -1 : 1;
      const way = Math.atan2(dx * dir, dz * dir);
      const from = (this.x - px) * Math.cos(way) - (this.z - pz) * Math.sin(way);
      this.payAir();
      const tilt = this.tiltFree ? input.tilt ?? 0 : 0;
      const name = pegName(tilt, input.side ?? 0);
      const g: PegGrind = { line, dir, at: part * len, len, v: Math.max(1.8, Math.abs(along)), name, side: from < 0 ? -1 : 1, time: 0, hub: 0, twist: 0, off: [0, 0, 0] };
      this.moves.start(name);
      this.mode = "grind";
      this.grind = g;
      this.way = this.yaw = way;
      this.balance = Math.sin(this.x * 7 + this.z * 3) * 0.12;
      this.wobble = this.vy = 0;
      this.held = input.jump;
      this.load = 0;
      const { x, y, z } = this;
      this.hang(g);
      g.off = [x - this.x, y - this.y, z - this.z];
      Object.assign(this, { x, y, z });
      this.events.push({ type: "grind", name });
      return true;
    }
    return false;
  }

  /** The hub that carries stays on the rail, the bike turns about it. */
  private hang(g: PegGrind): void {
    const t = clamp(g.at / g.len, 0, 1);
    const { line } = g;
    const pivot = g.hub > 0 ? g.hub * FRONT : -g.hub * REAR;
    const up = HUB * Math.cos(this.pitch) - pivot * Math.sin(this.pitch);
    const on = HUB * Math.sin(this.pitch) + pivot * Math.cos(this.pitch);
    const [fx, fz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    this.x = line.ax + (line.bx - line.ax) * t + fz * g.side * 0.1 - fx * on + g.off[0];
    this.y = line.ay + (line.by - line.ay) * t + 0.03 - up + g.off[1];
    this.z = line.az + (line.bz - line.az) * t - fx * g.side * 0.1 - fz * on + g.off[2];
  }

  private slide(dt: number, input: LandInput, world: LandWorld): void {
    const g = this.grind!;
    const tilt = this.tiltFree ? input.tilt ?? 0 : 0;
    const spinStick = grindStick(input.steer, input.side ?? 0);
    this.grindSpin.step(dt, spinStick);
    const side = Math.abs(input.steer) > 0.25 ? Math.sin(this.grindSpin.angle) * Math.sign(Math.cos(this.grindSpin.angle) || 1) * -1 : input.side ?? 0;
    if (this.grindSpin.take360()) this.events.push({ type: "grind", name: "360 Peg Slide", change: "new" });
    const change = this.moves.step(dt, Math.abs(Math.sin(this.grindSpin.angle)) > 0.8 && Math.abs(tilt) < 0.4 ? (g.side * this.grindSpin.angle > 0 ? "Lipslide" : "Boardslide") : pegName(tilt, side));
    if (change) {
      g.name = change.name;
      this.events.push({ type: "grind", name: change.name, change: change.fresh ? "new" : "again" });
    }
    const pick = Math.abs(tilt) > 0.4 ? Math.sign(tilt) : 0;
    const fall = ((g.line.by - g.line.ay) * g.dir) / g.len;
    g.v += (-this.tuning.gravity * fall - 0.35) * dt;
    g.at += g.v * g.dir * dt;
    g.time += dt;
    this.speed = g.v;
    const soft = Math.min(1, dt * 9);
    g.hub += (pick - g.hub) * soft;
    const twistWant = Math.abs(input.steer) > 0.25 ? this.grindSpin.angle : pick === 0 && Math.abs(side) > 0.45 ? -Math.sign(side) * 0.4 : 0;
    g.twist += (twistWant - g.twist) * soft;
    this.yaw = wrapTurn(this.way + g.twist);
    this.pitch += (pick * 0.55 - Math.atan(fall) + (Math.abs(g.twist) > 0.1 ? Math.sign(g.twist) * 0.14 : 0) - this.pitch) * soft;
    for (const i of [0, 1, 2] as const) g.off[i] *= Math.exp(-dt * 13);
    // Harder on one peg and the longer it lasts
    const hard = ((pick ? 0.62 : 0.3) + g.time * (pick ? 0.34 : 0.2)) / sportLevel.ease ** 2;
    this.wobble += (this.balance * 2.6 * hard + Math.sin(g.time * 2.3 + g.len) * 0.5 * hard + (Math.abs(input.steer) > 0.25 ? 0 : input.steer) * 6.5 - this.wobble * 1.6) * dt;
    this.balance += this.wobble * dt;
    this.roll += (this.balance * 0.4 - this.roll) * Math.min(1, dt * 10);
    this.hang(g);
    if (Math.abs(this.balance) > 1) {
      this.grind = null;
      this.x += Math.cos(this.way) * Math.sign(this.balance) * -0.4;
      this.z -= Math.sin(this.way) * Math.sign(this.balance) * -0.4;
      return this.crash("Vom Rail gekippt");
    }
    if ((g.at < 0 || g.at > g.len) && !this.nextLine(g, world)) return this.leave(0.6 + Math.max(-1.5, fall * g.v));
    if (g.v < 0.7) return this.leave(0.8);
    this.press(dt, input.jump, world);
  }

  /** Bent rails and rows of edges are many short lines. */
  private nextLine(g: PegGrind, world: LandWorld): boolean {
    const end = g.at < 0 ? [g.line.ax, g.line.ay, g.line.az] as const : [g.line.bx, g.line.by, g.line.bz] as const;
    for (const line of world.lines ?? []) {
      if (line === g.line) continue;
      for (const dir of [1, -1] as const) {
        const [sx, sy, sz] = dir === 1 ? [line.ax, line.ay, line.az] : [line.bx, line.by, line.bz];
        if (Math.hypot(sx - end[0], sz - end[2]) > 0.6 || Math.abs(sy - end[1]) > 0.35) continue;
        const [dx, dz] = [(line.bx - line.ax) * dir, (line.bz - line.az) * dir];
        const len = Math.hypot(dx, dz);
        if ((dx * Math.sin(this.way) + dz * Math.cos(this.way)) / len < 0.7) continue;
        this.way = Math.atan2(dx, dz);
        Object.assign(g, { line, dir, len, at: dir === 1 ? 0 : len });
        return true;
      }
    }
    return false;
  }

  private leave(vy: number): void {
    if (this.grind) {
      // Off the edge first, so it does not count as landed on it at once
      this.y += 0.06 + HUB * 0.6;
      this.grind = null;
      this.balance = 0;
      this.yaw = this.way;
      this.cool = 0.16;
    }
    if (this.manual) this.endManual();
    if (this.drifting) this.endDrift(true);
    this.vy = vy;
    this.mode = "air";
    this.airTime = this.peak = 0;
    this.launchY = this.y;
    this.spin = this.flip = this.whip = this.spinRate = this.flipRate = this.grabTime = this.whips = this.bar = this.bars = this.tiltTime = 0;
    this.whipping = this.barring = this.tiltFree = this.sideFree = false;
    this.steerFree = this.gasFree = false;
    this.events.push({ type: "jump" });
  }

  private fly(dt: number, input: LandInput): void {
    const k = this.tuning;
    this.airTime += dt;
    this.skid = 0;
    if (Math.abs(input.steer) < 0.25) this.steerFree = true;
    if (Math.abs(input.gas) < 0.25) this.gasFree = true;
    this.roll *= Math.exp(-2 * dt);
    if (k.spin === 0) return;
    const steer = this.steerFree ? input.steer : 0;
    const gas = this.gasFree ? input.gas : 0;
    const tilt = this.tiltFree ? input.tilt ?? 0 : 0;
    if (this.kind === "bmx" && !this.whipping) {
      const kick = this.sideFree && Math.abs(input.side ?? 0) > 0.55 ? input.side! : input.grab && Math.abs(input.steer) > 0.5 ? input.steer : 0;
      if (kick !== 0) {
        this.whipping = true;
        this.whipSide = kick < 0 ? 1 : -1;
      }
    }
    if (tilt > 0.55 && !this.whipping) this.barring = true;
    if (this.barring) {
      this.bar += (FULL / BAR_SECONDS) * dt;
      if (this.bar >= FULL) {
        this.bar = 0;
        this.barring = false;
        this.bars += 1;
      }
    }
    const grab = input.grab || tilt < -0.55;
    if (this.whipping) {
      this.whip += (FULL / WHIP_SECONDS) * dt * this.whipSide;
      if (Math.abs(this.whip) >= FULL) {
        this.whip = 0;
        this.whipping = false;
        this.whips += 1;
      }
    } else if (grab) this.grabTime += dt;
    const rolls = Math.abs(gas) > 0.45 && Math.abs(gas) > Math.abs(steer) * 1.1;
    this.spinRate += ((rolls || input.grab ? 0 : -steer * k.spin) - this.spinRate) * Math.min(1, dt * 8);
    this.flipRate += ((rolls ? gas * k.flip : 0) - this.flipRate) * Math.min(1, dt * 8);
    this.spin += this.spinRate * dt;
    this.flip += this.flipRate * dt;
    // Hands off: the last bit of a turn finishes itself
    const settle = (angle: number, pace: number): number => {
      const left = Math.round(angle / FULL) * FULL - angle;
      return Math.abs(left) < 1.5 ? clamp(left, -pace * dt, pace * dt) : 0;
    };
    if (Math.abs(steer) < 0.25) this.spin += settle(this.spin, 1.9);
    if (!rolls) this.flip += settle(this.flip, 2.2);
  }

  /** False after running into something hard enough to fall. */
  private travel(dt: number, world: LandWorld): boolean {
    if (this.speed === 0) return true;
    const [sx, sz] = [Math.sin(this.way), Math.cos(this.way)];
    const here = world.height(this.x, this.z);
    // Along a steep ramp the same speed gets less far over the ground
    const rise = this.mode === "ground" ? clamp((world.height(this.x + sx * 0.3 * Math.sign(this.speed), this.z + sz * 0.3 * Math.sign(this.speed)) - here) / 0.3, 0, 3) : 0;
    const go = (this.speed * dt) / Math.hypot(1, rise);
    const dir = Math.sign(this.speed);
    const nose = this.tuning.nose;
    const solid = (x: number, z: number): boolean => world.blocked(x, z, this.kind) || world.height(x, z) - Math.max(this.y, here) > 0.45 + Math.abs(go) * WALL;
    const open = (yaw: number, step: number): boolean => {
      const [ax, az] = [Math.sin(yaw), Math.cos(yaw)];
      const [nx, nz] = [this.x + ax * step, this.z + az * step];
      return !solid(nx, nz) && !world.blocked(nx + ax * dir * nose, nz + az * dir * nose, this.kind);
    };
    if (open(this.way, go)) {
      this.x += sx * go;
      this.z += sz * go;
      return true;
    }
    const pace = Math.abs(this.speed);
    // A glancing touch slides along the wall
    for (const side of [0.35, -0.35, 0.7, -0.7]) {
      const look = dir * Math.max(0.4, Math.abs(go));
      if (!open(this.way + side, look)) continue;
      // Free on both sides alike: straight into it, not along it
      if (open(this.way - side, look)) break;
      this.way = wrapTurn(this.way + side * Math.min(1, dt * 14));
      if (this.speed > 0) this.yaw = wrapTurn(this.yaw + side * Math.min(1, dt * 9));
      this.x += Math.sin(this.way + side) * go * Math.cos(side);
      this.z += Math.cos(this.way + side) * go * Math.cos(side);
      this.speed *= Math.exp(-(0.6 + Math.abs(side) * 2) * dt);
      if (this.bumpWait <= 0 && pace > 7) this.bump(pace * 0.4);
      return true;
    }
    if (this.drifting) this.endDrift(false);
    if (this.kind !== "car" && pace > 8.5 * sportLevel.ease && this.mode !== "crash") {
      this.crash("Gegen die Wand");
      this.speed = -2 * dir;
      return false;
    }
    if (world.blocked(this.x, this.z, this.kind)) {
      // Something was built on top of the vehicle: let it out
      this.x += sx * go;
      this.z += sz * go;
      return true;
    }
    if (pace > 2.5) this.bump(pace);
    this.speed = pace > 2.5 ? -dir * Math.min(4, pace * 0.28) : 0;
    return true;
  }

  private bump(hard: number): void {
    if (this.bumpWait > 0) return;
    this.bumpWait = 0.7;
    this.events.push({ type: "bump", hard: Math.min(1, hard / 18) });
  }

  private crash(why: string): void {
    const drop = Math.max(this.peak, this.y - this.launchY);
    this.manual = this.nose = this.drifting = this.whipping = this.barring = false;
    this.bar = 0;
    this.manualTime = 0;
    this.mode = "crash";
    this.crashAll = this.crashTime = 1.3 + Math.min(1.3, Math.max(0, drop) * 0.18);
    this.events.push({ type: "bail", why });
  }

  /** On the ground, over an edge into the air, and down again. */
  private rest(dt: number, world: LandWorld): void {
    const k = this.tuning;
    const here = world.height(this.x, this.z);
    if (this.mode === "air") {
      this.vy -= k.gravity * dt;
      this.y += this.vy * dt;
      this.peak = Math.max(this.peak, this.y - Math.min(here, this.launchY));
      this.pitch += (clamp(-this.vy * 0.045, -0.5, 0.45) - this.pitch) * Math.min(1, dt * 4);
      if (this.y <= here) this.touch(here, world);
      return;
    }
    const y = this.y + (this.vy - k.gravity * dt) * dt;
    if (y > here + 0.02 && this.vy > 0.6) {
      this.leave(Math.min(this.vy, k.kick));
      return;
    }
    if (y > here + 0.35) {
      this.leave(Math.min(0, this.vy));
      return;
    }
    // The upward speed a slope gives, smoothed over a few steps so a kerb is no ramp
    const up = clamp((here - this.y) / dt, -8, k.kick);
    this.vy += (up - this.vy) * Math.min(1, dt * 28);
    this.y = here;
    this.tilt(dt, world);
  }

  private tilt(dt: number, world: LandWorld): void {
    const [fx, fz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const half = this.kind === "car" ? 1.35 : this.kind === "sled" ? 1 : 0.5;
    const ahead = world.height(this.x + fx * half, this.z + fz * half);
    const back = world.height(this.x - fx * half, this.z - fz * half);
    const slope = clamp(Math.atan2(ahead - back, half * 2), -1.1, 1.1);
    const want = -slope - (this.manual ? (this.nose ? -0.4 : 0.42) : 0) + (this.kind === "car" ? 0 : this.load * 0.06);
    this.pitch += (want - this.pitch) * Math.min(1, dt * 11);
  }

  private touch(here: number, world: LandWorld): void {
    const hard = -this.vy;
    this.y = here;
    this.vy = 0;
    if (this.kind === "car") {
      this.mode = "ground";
      if (this.peak > 0.9) this.events.push({ type: "trick", name: "Luftsprung", points: Math.round(90 * this.peak) });
      if (this.airTime > 0.25) this.events.push({ type: "land", clean: true, hard: Math.min(1, hard / 10) });
      return;
    }
    const e = sportLevel.ease;
    const offSpin = Math.abs(wrapTurn(this.spin));
    const offFlip = Math.abs(wrapTurn(this.flip));
    const midWhip = this.whipping && Math.min(Math.abs(this.whip), FULL - Math.abs(this.whip)) > 0.9 * e;
    if (offFlip > 0.95 * e || midWhip || (offSpin > e && offSpin < Math.PI - 0.72 * e)) {
      this.crash(offFlip > 0.95 * e ? "Kopfüber gelandet" : midWhip ? "Rad nicht gefangen" : "Quer gelandet");
      return;
    }
    this.mode = "ground";
    if (offSpin >= 2.2) {
      this.yaw = wrapTurn(this.yaw + Math.PI);
      this.way = this.yaw;
      this.speed *= 0.55;
    }
    this.payAir();
    if (this.airTime > 0.25) this.events.push({ type: "land", clean: offSpin < 0.5 && offFlip < 0.5, hard: Math.min(1, hard / 9) });
    this.tilt(0.05, world);
  }

  /** What was done in the air counts, on the ground and on a rail. */
  private payAir(): void {
    const turns = Math.round(Math.abs(this.spin) / Math.PI) * 180;
    const flips = Math.round(Math.abs(this.flip) / FULL);
    // Hands nearly back on the grips are good enough
    if (this.barring && this.bar > FULL * 0.6) this.bars += 1;
    if (this.whipping && Math.abs(this.whip) > FULL * 0.7) this.whips += 1;
    const many = (n: number): string => (n === 1 ? "" : n === 2 ? "Doppelter " : `${n}-facher `);
    if (flips > 0) this.events.push({ type: "trick", name: `${many(flips)}${this.flip < 0 ? "Backflip" : "Frontflip"}`, points: 260 * flips * flips });
    if (turns >= 180) this.events.push({ type: "trick", name: String(turns), points: 0.8 * turns });
    if (this.whips > 0) this.events.push({ type: "trick", name: `${many(this.whips)}Tailwhip`, points: 240 * this.whips * this.whips });
    if (this.bars > 0) this.events.push({ type: "trick", name: `${many(this.bars)}Barspin`, points: 180 * this.bars * this.bars });
    if (this.grabTime > 0.3) this.events.push({ type: "trick", name: this.tuning.grab, points: Math.round(90 + 130 * Math.min(2.5, this.grabTime)) });
    if (this.peak > 1.5) this.events.push({ type: "trick", name: this.peak > 5 ? `Riesensprung ${Math.round(this.peak)} m` : "Sprung", points: Math.round(45 * this.peak) });
    this.spin = this.flip = this.whip = this.bar = this.spinRate = this.flipRate = this.grabTime = this.whips = this.bars = this.peak = 0;
    this.whipping = this.barring = false;
  }
}
