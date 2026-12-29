/**
 * Riding on open water: jetski, dolphin, kite and sailing boat move by the same few rules, only the numbers differ.
 * No drawing here, so all of it can be tested. Heading as everywhere: 0 = +Z, +PI/2 = +X.
 */
import { sportLevel } from "./sportLevel.ts";
export type WaterKind = "jetski" | "dolphin" | "kite" | "sail";

export interface WaterInput {
  /** -1 left … 1 right; in the air it spins. */
  steer: number;
  /** -1 brake … 1 full; in the air a fresh push rolls over. */
  gas: number;
  /** Held: load up (dolphin: dive). Let go: jump. */
  jump: boolean;
  grab: boolean;
}

export interface WaterWorld {
  height(x: number, z: number): number;
  free(x: number, z: number): boolean;
  /** Where the wind blows to (unit vector) and how strong, about 0.35 … 1.15. */
  readonly wind: { x: number; z: number; power: number };
}

export type WaterEvent =
  | { type: "jump" }
  | { type: "splash"; hard: number }
  | { type: "trick"; name: string; points: number }
  | { type: "land"; clean: boolean }
  | { type: "bail"; why: string }
  | { type: "bump" };

interface Tuning {
  name: string;
  top: number;
  /** Seconds to get going. */
  haste: number;
  turn: number;
  /** Lean in a full turn. */
  lean: number;
  gravity: number;
  /** Highest speed upwards a wave can give. */
  kick: number;
  /** Jump speed at once and with full load. */
  hop: readonly [number, number];
  loadTime: number;
  spin: number;
  flip: number;
  grab: string;
  wind: boolean;
}

export const WATER_KINDS: Record<WaterKind, Tuning> = {
  jetski: { name: "Jetski", top: 21, haste: 1.1, turn: 1.75, lean: 0.46, gravity: 9.8, kick: 9.5, hop: [3.2, 7.2], loadTime: 0.6, spin: 5.2, flip: 5.4, grab: "Superman", wind: false },
  dolphin: { name: "Delfin", top: 14, haste: 0.8, turn: 2.3, lean: 0.5, gravity: 9.8, kick: 7.5, hop: [4.8, 12], loadTime: 1.1, spin: 6, flip: 6, grab: "Arme hoch", wind: false },
  kite: { name: "Kitesurfen", top: 16, haste: 0.9, turn: 2, lean: 0.52, gravity: 5.4, kick: 6.5, hop: [3.4, 9.4], loadTime: 0.9, spin: 5.4, flip: 5, grab: "Indy", wind: true },
  sail: { name: "Segelboot", top: 11, haste: 2.2, turn: 1.05, lean: 0.1, gravity: 9.8, kick: 0, hop: [0, 0], loadTime: 1, spin: 0, flip: 0, grab: "", wind: true },
};

export const wrapTurn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const FULL = Math.PI * 2;

/** Share of the top speed for a course to the wind: 0 straight into it, best with the wind from the side. */
export function windCourse(yaw: number, wind: { x: number; z: number }): number {
  const along = Math.sin(yaw) * wind.x + Math.cos(yaw) * wind.z;
  const t = clamp((along + 0.8) / 0.5, 0, 1);
  return t * t * (3 - 2 * t) * (1 - 0.32 * Math.max(0, along) ** 1.5);
}

export class WaterBody {
  x = 0;
  y = 0;
  z = 0;
  /** Direction of travel. */
  yaw = 0;
  speed = 0;
  vy = 0;
  mode: "water" | "under" | "air" | "crash" = "water";
  /** Turned further than the direction of travel, only in the air. */
  spin = 0;
  flip = 0;
  pitch = 0;
  roll = 0;
  airTime = 0;
  /** 0 … 1 */
  load = 0;
  /** Highest point above the water in this jump. */
  peak = 0;
  crashTime = 0;
  crashAll = 1;
  readonly events: WaterEvent[] = [];
  private held = false;
  /** Stick and pedal of the ride have to be let go before they turn anything in the air. */
  private steerFree = false;
  private gasFree = false;
  private spinRate = 0;
  private flipRate = 0;
  private grabTime = 0;
  private waveTime = 0;
  private bumpWait = 0;
  private side = 0;
  private wasUpwind = false;

  constructor(readonly kind: WaterKind) {}

  get tuning(): Tuning {
    return WATER_KINDS[this.kind];
  }

  place(x: number, z: number, yaw: number, world: WaterWorld): void {
    Object.assign(this, { x, z, yaw, y: world.height(x, z), speed: 0, vy: 0, mode: "water", spin: 0, flip: 0, pitch: 0, roll: 0, load: 0, airTime: 0, spinRate: 0, flipRate: 0, held: false, side: 0 });
  }

  step(dt: number, input: WaterInput, world: WaterWorld): void {
    const k = this.tuning;
    const here = world.height(this.x, this.z);
    this.bumpWait -= dt;
    if (this.mode === "crash") {
      this.crashTime -= dt;
      this.speed *= Math.exp(-2.4 * dt);
      this.travel(dt, world);
      this.y += (world.height(this.x, this.z) - this.y) * Math.min(1, dt * 8);
      if (this.crashTime > 0) return;
      this.mode = "water";
      this.vy = this.spin = this.flip = this.pitch = this.roll = this.spinRate = this.flipRate = this.speed = 0;
      this.held = input.jump;
      return;
    }

    if (this.mode === "air") this.fly(dt, input);
    else {
      const full = this.speed / k.top;
      // A jetski only steers with the jet running, everything else needs a little way
      const bite = Math.min(1, 0.25 + full * 2.2) * (1 - 0.3 * Math.max(0, full - 0.6));
      this.yaw = wrapTurn(this.yaw - input.steer * k.turn * bite * dt);
      const push = k.wind ? windCourse(this.yaw, world.wind) * (0.5 + 0.5 * world.wind.power) : 1;
      const want = k.wind ? Math.max(1.3, k.top * push * (input.gas < -0.2 ? 0.25 : 0.72 + 0.28 * Math.max(0, input.gas))) : input.gas > 0 ? k.top * input.gas * (1 - 0.22 * Math.abs(input.steer)) : 0;
      const pace = want > this.speed ? k.haste : input.gas < -0.2 ? 0.7 : this.kind === "sail" ? 3 : 1.9;
      this.speed += (want - this.speed) * (1 - Math.exp(-dt / pace));
      this.sailTricks(world);
      this.press(dt, input.jump, here);
      this.roll += (clamp(input.steer * k.lean * Math.min(1, full * 1.6) + this.heel(world), -0.75, 0.75) - this.roll) * Math.min(1, dt * 5);
    }
    this.travel(dt, world);
    this.float(dt, world, input);
  }

  /** Wind in the sail tips the boat to the other side; the kite rider leans against the pull. */
  private heel(world: WaterWorld): number {
    if (!this.tuning.wind) return 0;
    const across = Math.cos(this.yaw) * world.wind.x - Math.sin(this.yaw) * world.wind.z;
    return (this.kind === "sail" ? -0.3 : 0.34) * across * world.wind.power;
  }

  /** Through the wind (tack) or round with the wind behind (jibe). */
  private sailTricks(world: WaterWorld): void {
    if (!this.tuning.wind || this.speed < 1.2) return;
    const across = Math.cos(this.yaw) * world.wind.x - Math.sin(this.yaw) * world.wind.z;
    const along = Math.sin(this.yaw) * world.wind.x + Math.cos(this.yaw) * world.wind.z;
    if (Math.abs(across) < 0.25) {
      this.wasUpwind = along < 0;
      return;
    }
    const side = Math.sign(across);
    if (this.side !== 0 && side !== this.side) this.events.push({ type: "trick", name: this.wasUpwind ? "Wende" : "Halse", points: this.wasUpwind ? 160 : 120 });
    this.side = side;
  }

  private press(dt: number, jump: boolean, here: number): void {
    const k = this.tuning;
    if (k.hop[1] === 0) return;
    if (jump) {
      this.held = true;
      this.load = Math.min(1, this.load + dt / k.loadTime);
      if (this.kind === "dolphin") this.mode = "under";
      return;
    }
    if (!this.held) return;
    this.held = false;
    const load = this.load;
    this.load = 0;
    const lift = k.hop[0] + (k.hop[1] - k.hop[0]) * load;
    // Without speed there is only a small hop
    const go = this.kind === "kite" ? 0.65 + 0.35 * Math.min(1, this.speed / 7) : this.kind === "jetski" ? Math.min(1, this.speed / 9) : 1;
    this.leave(Math.max(this.vy, 0) * 0.6 + lift * go, here);
  }

  private leave(vy: number, here: number): void {
    this.vy = vy;
    this.mode = "air";
    this.airTime = 0;
    this.peak = 0;
    this.spin = this.flip = this.spinRate = this.flipRate = this.grabTime = 0;
    this.steerFree = this.gasFree = false;
    this.y = Math.max(this.y, here - 2.2);
    this.events.push({ type: "jump" });
  }

  private fly(dt: number, input: WaterInput): void {
    const k = this.tuning;
    this.airTime += dt;
    if (Math.abs(input.steer) < 0.25) this.steerFree = true;
    if (Math.abs(input.gas) < 0.25) this.gasFree = true;
    const steer = this.steerFree ? input.steer : 0;
    const gas = this.gasFree ? input.gas : 0;
    const rolls = Math.abs(gas) > 0.45 && Math.abs(gas) > Math.abs(steer) * 1.1;
    this.spinRate += ((rolls ? 0 : -steer * k.spin) - this.spinRate) * Math.min(1, dt * 7);
    this.flipRate += ((rolls ? gas * k.flip : 0) - this.flipRate) * Math.min(1, dt * 7);
    this.spin += this.spinRate * dt;
    this.flip += this.flipRate * dt;
    // Hands off: the last bit of a turn finishes itself
    const rest = (angle: number, pace: number): number => {
      const left = Math.round(angle / FULL) * FULL - angle;
      return Math.abs(left) < 1.5 ? clamp(left, -pace * dt, pace * dt) : 0;
    };
    if (Math.abs(steer) < 0.25) this.spin += rest(this.spin, 1.7);
    if (!rolls) this.flip += rest(this.flip, 2);
    if (input.grab) this.grabTime += dt;
    this.roll *= Math.exp(-2 * dt);
  }

  private travel(dt: number, world: WaterWorld): void {
    const nx = this.x + Math.sin(this.yaw) * this.speed * dt;
    const nz = this.z + Math.cos(this.yaw) * this.speed * dt;
    if (world.free(nx, nz)) {
      this.x = nx;
      this.z = nz;
      return;
    }
    // Along the shore instead of dead stop
    const slideX = world.free(nx, this.z);
    const slideZ = !slideX && world.free(this.x, nz);
    if (slideX) this.x = nx;
    if (slideZ) this.z = nz;
    if (this.bumpWait <= 0 && this.speed > 4) {
      this.events.push({ type: "bump" });
      this.bumpWait = 0.8;
    }
    this.speed *= Math.exp(-(slideX || slideZ ? 2.2 : 9) * dt);
  }

  private float(dt: number, world: WaterWorld, input: WaterInput): void {
    const k = this.tuning;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const here = world.height(this.x, this.z);
    const slope = (): number => Math.atan2(world.height(this.x + fx * 1.4, this.z + fz * 1.4) - world.height(this.x - fx * 1.4, this.z - fz * 1.4), 2.8);
    if (this.mode === "air") {
      const wet = this.y < here;
      this.vy -= k.gravity * dt;
      this.y += this.vy * dt;
      if (wet && this.y >= here) this.events.push({ type: "splash", hard: 0.6 });
      this.peak = Math.max(this.peak, this.y - here);
      this.pitch += (clamp(-this.vy * (this.kind === "dolphin" ? 0.13 : 0.05), -1, 0.9) - this.pitch) * Math.min(1, dt * 6);
      if (this.vy < 0 && this.y <= here) this.touch(here);
      return;
    }
    if (this.mode === "under") {
      this.pitch += ((this.load < 0.9 ? 0.45 : 0) - this.pitch) * Math.min(1, dt * 5);
      this.y += (here - 0.5 - 1.6 * this.load - this.y) * Math.min(1, dt * 6);
      this.vy = 0;
      return;
    }
    this.vy -= k.gravity * dt;
    const y = this.y + this.vy * dt;
    if (k.kick === 0 || y <= here) {
      this.vy = clamp((here - this.y) / dt, -6, k.kick);
      this.y = here;
    } else if (y - here > 0.3) {
      // A wave dropped away faster than anything can fall
      this.y = y;
      this.leave(this.vy, here);
      return;
    } else this.y = y;
    const nose = -slope() - 0.04 - (this.kind === "jetski" ? this.speed * 0.005 : 0) - this.load * 0.12;
    this.pitch += (nose - this.pitch) * Math.min(1, dt * 8);
    this.waveTime = here > 0.95 && this.speed > 6 ? this.waveTime + dt : 0;
    if (this.waveTime > 1.2) {
      this.waveTime = -2.5;
      this.events.push({ type: "trick", name: "Wellenritt", points: 140 });
    }
    void input;
  }

  private touch(here: number): void {
    const hard = -this.vy;
    this.y = here;
    this.vy = 0;
    const offSpin = Math.abs(wrapTurn(this.spin));
    const offFlip = Math.abs(wrapTurn(this.flip));
    if (hard > 1.5) this.events.push({ type: "splash", hard: Math.min(1.6, hard / 6) });
    const e = sportLevel.ease;
    if (offFlip > e || (offSpin > 1.05 * e && offSpin < Math.PI - 0.74 * e)) {
      this.mode = "crash";
      // The higher, the longer under
      this.crashAll = this.crashTime = 1.3 + Math.min(1.4, this.peak * 0.16);
      this.events.push({ type: "bail", why: offFlip > e ? "Kopfüber gelandet" : "Quer gelandet" });
      return;
    }
    this.mode = "water";
    const turns = Math.round(Math.abs(this.spin) / Math.PI) * 180;
    const flips = Math.round(Math.abs(this.flip) / FULL);
    if (offSpin >= 2.4) this.yaw = wrapTurn(this.yaw + Math.PI);
    if (offSpin >= 2.4) this.speed *= 0.5;
    if (flips > 0) this.events.push({ type: "trick", name: `${flips === 1 ? "" : flips === 2 ? "Doppelter " : `${flips}-facher `}${this.flip < 0 ? "Backflip" : "Frontflip"}`, points: 260 * flips * flips });
    if (turns >= 180) this.events.push({ type: "trick", name: String(turns), points: 0.8 * turns });
    if (this.grabTime > 0.35) this.events.push({ type: "trick", name: this.tuning.grab, points: 90 + 130 * Math.min(2.5, this.grabTime) });
    if (this.peak > 1.6) this.events.push({ type: "trick", name: this.peak > 6 ? `Riesensprung ${Math.round(this.peak)} m` : "Sprung", points: 45 * this.peak });
    if (this.airTime > 0.35) this.events.push({ type: "land", clean: offSpin < 0.5 && offFlip < 0.5 });
    this.spin = this.flip = this.spinRate = this.flipRate = 0;
  }
}
