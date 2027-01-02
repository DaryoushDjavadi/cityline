/**
 * Riding on open water: jetski, dolphin, kite and sailing boat move by the same few rules, only the numbers differ.
 * No drawing here, so all of it can be tested. Heading as everywhere: 0 = +Z, +PI/2 = +X.
 */
import { isKicker, WAKE_SHAPES, type WakeKind } from "../../../shared/src/index.ts";
import { BoardTurn, GrindMoves, GrindSpin, grindName, grindStick } from "./boardStick.ts";
import { sportLevel } from "./sportLevel.ts";
import { WAKE_REST } from "./wakeTrail.ts";
export type WaterKind = "jetski" | "dolphin" | "kite" | "sail" | "boat";

export interface WaterInput {
  /** -1 left … 1 right; in the air it spins. */
  steer: number;
  /** -1 brake … 1 full; in the air a fresh push rolls over. */
  gas: number;
  /** Held: load up (dolphin: dive). Let go: jump. */
  jump: boolean;
  grab: boolean;
  /** Kite right stick X: -1 left … 1 right (steers kite in wind window; turns board across on rails). */
  kiteX?: number;
  /** Kite right stick Y: -1 down (power zone / knees) … 1 up (zenith / float). */
  kiteY?: number;
  /** One-shot Ollie/Nollie strength (0..1) from the right stick flick or N key. */
  pop?: number;
  /** True when the one-shot pop is a Nollie. */
  nollie?: boolean;
}

export interface WaterObstacle {
  kind: WakeKind;
  x: number;
  z: number;
  yaw: number;
}

export interface WaterObstacleContact {
  obstacle: WaterObstacle;
  /** Height of the obstacle deck above the water surface. */
  height: number;
  /** 0 at the entry, 1 at the far end. */
  along: number;
  /** Metres beside the centre line, + = right. */
  beside: number;
}

export interface WaterWorld {
  height(x: number, z: number): number;
  free(x: number, z: number): boolean;
  /** Where the wind blows to (unit vector) and how strong, about 0.35 … 1.15. */
  readonly wind: { x: number; z: number; power: number };
  /** Floating wakeboard obstacle under this point, if any. */
  contact?(x: number, z: number): WaterObstacleContact | null;
}

export type WaterEvent =
  | { type: "jump" }
  | { type: "splash"; hard: number }
  | { type: "trick"; name: string; points: number }
  | { type: "land"; clean: boolean }
  | { type: "bail"; why: string }
  | { type: "bump" }
  | { type: "grindStart" }
  | { type: "grind"; name: string; bonus: number };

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
  boat: { name: "Forschungsboot", top: 12, haste: 1.7, turn: 1.15, lean: 0.12, gravity: 9.8, kick: 0, hop: [0, 0], loadTime: 1, spin: 0, flip: 0, grab: "", wind: false },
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
  /** Smoothed kite position in the wind window (-1..1). */
  kiteX = 0;
  kiteY = 0;
  /** Wakeboard obstacle currently under the kiteboard, if any. */
  onDeck: WaterObstacle | null = null;
  deckAlong = 0;
  readonly boardTurn = new BoardTurn();
  readonly grindSpin = new GrindSpin();
  readonly grindMoves = new GrindMoves();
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
  private slidePoints = 0;
  private slideSide = false;
  private grindDir: 1 | -1 = 1;
  private deckCooldown = 0;
  private lastSteer = 0;

  constructor(readonly kind: WaterKind) {}

  get tuning(): Tuning {
    return WATER_KINDS[this.kind];
  }

  /** True when grinding a wakeboard rail, slider, table or rainbow. */
  get grinding(): boolean {
    return this.onDeck !== null && !isKicker(this.onDeck.kind);
  }

  place(x: number, z: number, yaw: number, world: WaterWorld): void {
    Object.assign(this, {
      x, z, yaw, y: world.height(x, z), speed: 0, vy: 0, mode: "water",
      spin: 0, flip: 0, pitch: 0, roll: 0, load: 0, airTime: 0,
      spinRate: 0, flipRate: 0, held: false, side: 0,
      kiteX: 0, kiteY: 0, onDeck: null, deckAlong: 0, slidePoints: 0, deckCooldown: 0,
    });
    this.boardTurn.reset();
    this.grindMoves.start("");
  }

  step(dt: number, input: WaterInput, world: WaterWorld): void {
    const k = this.tuning;
    const here = world.height(this.x, this.z);
    this.lastSteer = input.steer;
    this.bumpWait -= dt;
    if (this.deckCooldown > 0) this.deckCooldown = Math.max(0, this.deckCooldown - dt);

    if (this.kind === "kite") {
      const kx = clamp(input.kiteX ?? 0, -1, 1);
      const ky = clamp(input.kiteY ?? 0, -1, 1);
      const follow = 1 - Math.exp(-dt * 4.5);
      this.kiteX += (kx - this.kiteX) * follow;
      this.kiteY += (ky - this.kiteY) * follow;
    }

    if (this.mode === "crash") {
      this.onDeck = null;
      this.slidePoints = 0;
      this.boardTurn.reset();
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

    if (this.mode === "air") {
      this.fly(dt, input);
    } else if (this.grinding) {
      // On a rail/slider: board stays aligned with the obstacle, right stick turns the board across
      const o = this.onDeck!;
      const targetYaw = this.grindDir > 0 ? o.yaw : wrapTurn(o.yaw + Math.PI);
      this.yaw = wrapTurn(this.yaw + wrapTurn(targetYaw - this.yaw) * Math.min(1, dt * 10));
      const minGrindSpeed = Math.max(this.speed, 6.5);
      this.speed += (minGrindSpeed - this.speed) * Math.min(1, dt * 4);
      this.roll += (clamp((input.steer ?? 0) * 0.25, -0.35, 0.35) - this.roll) * Math.min(1, dt * 8);
      if (input.pop !== undefined && input.pop > 0) {
        this.leaveDeck(true, input.pop, Boolean(input.nollie), here);
      } else {
        this.press(dt, input.jump, here);
      }
    } else {
      const full = this.speed / k.top;
      // A jetski only steers with the jet running, everything else needs a little way
      const bite = Math.min(1, 0.25 + full * 2.2) * (1 - 0.3 * Math.max(0, full - 0.6));
      const kiteSteer = this.kind === "kite" ? this.kiteX * 0.18 : 0;
      this.yaw = wrapTurn(this.yaw - (input.steer + kiteSteer) * k.turn * bite * dt);
      const push = k.wind ? windCourse(this.yaw, world.wind) * (0.5 + 0.5 * world.wind.power) : 1;
      const kitePower = this.kind === "kite"
        ? clamp(1 + (this.kiteY < 0 ? -this.kiteY * 0.28 : -this.kiteY * 0.3) + Math.max(0, Math.abs(this.kiteX) - 0.15) * 0.14, 0.55, 1.32)
        : 1;
      const rawWant = k.wind
        ? Math.max(1.3, k.top * push * kitePower * (input.gas < -0.2 ? 0.25 : 0.72 + 0.28 * Math.max(0, input.gas)))
        : input.gas > 0 ? k.top * input.gas * (1 - 0.22 * Math.abs(input.steer)) : 0;
      const want = this.kind === "kite" && kitePower <= 1 ? Math.min(k.top, rawWant) : Math.min(k.top * 1.18, rawWant);
      const pace = want > this.speed ? k.haste : input.gas < -0.2 ? 0.7 : this.kind === "sail" ? 3 : 1.9;
      this.speed += (want - this.speed) * (1 - Math.exp(-dt / pace));
      this.sailTricks(world);
      if (this.kind === "kite" && !this.grinding) this.boardTurn.step(dt, 0, 0);
      if (this.kind === "kite" && input.pop !== undefined && input.pop > 0) {
        if (this.onDeck) this.leaveDeck(true, input.pop, Boolean(input.nollie), here);
        else this.popWater(input.pop, Boolean(input.nollie), here);
      } else {
        this.press(dt, input.jump, here);
        // Right stick pulled down bends knees visually ready for an Ollie flick
        if (this.kind === "kite" && !input.jump && !this.held) {
          const wantLoad = (input.kiteY ?? 0) < -0.45 ? clamp((-(input.kiteY ?? 0) - 0.45) / 0.55, 0, 1) : 0;
          this.load += (wantLoad - this.load) * Math.min(1, dt * 8);
        }
      }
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

  private popWater(power: number, nollie: boolean, here: number): void {
    const k = this.tuning;
    this.held = false;
    const load = clamp(Math.max(power, this.load * 0.8), 0, 1);
    this.load = 0;
    const kiteLift = this.kiteY > 0.2 ? 1 + (this.kiteY - 0.2) * 0.15 : 1;
    const lift = (k.hop[0] + (k.hop[1] - k.hop[0]) * load) * kiteLift;
    const go = 0.65 + 0.35 * Math.min(1, this.speed / 7);
    this.leave(Math.max(this.vy, 0) * 0.6 + lift * go, here);
    if (nollie) this.events.push({ type: "trick", name: "Nollie", points: 90 });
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
    if (this.onDeck) {
      this.leaveDeck(true, load, false, here);
      return;
    }
    const lift = k.hop[0] + (k.hop[1] - k.hop[0]) * load;
    // Without speed there is only a small hop
    const go = this.kind === "kite" ? 0.65 + 0.35 * Math.min(1, this.speed / 7) : this.kind === "jetski" ? Math.min(1, this.speed / 9) : 1;
    this.leave(Math.max(this.vy, 0) * 0.6 + lift * go, here);
  }

  private bankSlide(): void {
    if (this.slidePoints >= 25) {
      this.events.push({ type: "trick", name: this.grindMoves.name || "Grind", points: Math.round(this.slidePoints) });
    }
    this.slidePoints = 0;
  }

  private leaveDeck(popped: boolean, power: number, nollie: boolean, here: number): void {
    const o = this.onDeck;
    if (!o) return;
    this.bankSlide();
    const kicker = isKicker(o.kind);
    let vy: number;
    if (kicker) {
      if (popped) {
        vy = 5 + this.deckAlong * (o.kind === "big" ? 6.5 : 4.5) + power * 1.6;
      } else if (this.deckAlong > 0.55) {
        vy = (o.kind === "big" ? 5.6 : 3.4) + this.speed * 0.27 + (this.load > 0.1 ? 2.2 : 0);
      } else {
        vy = 2.0;
      }
      if (this.deckAlong > 0.55 || popped) {
        this.events.push({ type: "trick", name: o.kind === "big" ? "Großer Kicker" : "Kicker", points: o.kind === "big" ? 180 : 120 });
      }
    } else {
      vy = popped ? 3.2 + power * 1.4 : 2.0;
      // Steering sideways pops off the rail to that side; straight up stays aligned for mid-grind 180 + re-grind
      if (popped && Math.abs(this.lastSteer) > 0.35) {
        const rx = -Math.cos(o.yaw);
        const rz = Math.sin(o.yaw);
        const side = Math.sign(this.lastSteer);
        this.x += rx * side * 0.55;
        this.z += rz * side * 0.55;
      }
    }
    if (popped && nollie) this.events.push({ type: "trick", name: "Nollie", points: 90 });
    else if (popped && !kicker) this.events.push({ type: "trick", name: "Ollie", points: 60 });
    this.onDeck = null;
    this.deckAlong = 0;
    this.load = 0;
    this.held = false;
    this.deckCooldown = popped && Math.abs(this.lastSteer) > 0.35 ? 0.32 : 0.16;
    this.leave(vy, here);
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
    if (this.kind === "kite") this.boardTurn.step(dt, input.kiteX ?? 0, 0);
    this.roll *= Math.exp(-2 * dt);
  }

  private travel(dt: number, world: WaterWorld): void {
    const nx = this.x + Math.sin(this.yaw) * this.speed * dt;
    const nz = this.z + Math.cos(this.yaw) * this.speed * dt;
    // While grinding a rail (or airborne over a rail) allow crossing land/islands without shore clamping
    const overRail = this.onDeck !== null || (this.mode === "air" && Boolean(world.contact?.(nx, nz) || world.contact?.(this.x, this.z)));
    if (world.free(nx, nz) || overRail) {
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
    const touch = this.kind === "kite" && this.deckCooldown <= 0 ? (world.contact?.(this.x, this.z) ?? null) : null;
    const deckAbove = touch ? touch.height - WAKE_REST : -99;
    const deckY = touch ? here + deckAbove : -99;
    const carried = touch !== null && deckAbove > -0.05 && (
      this.onDeck === touch.obstacle ||
      (this.onDeck !== null && Math.abs(this.y - deckY) < 1.1) ||
      this.y > deckY - 0.85 ||
      (touch.along < 0.25 && deckAbove < 1.15)
    );

    if (this.mode === "air") {
      const wet = this.y < here;
      const prevY = this.y;
      const airGravity = this.kind === "kite"
        ? k.gravity * (this.kiteY > 0 ? 1 - 0.22 * this.kiteY : 1 + 0.14 * (-this.kiteY))
        : k.gravity;
      this.vy -= airGravity * dt;
      this.y += this.vy * dt;
      if (wet && this.y >= here) this.events.push({ type: "splash", hard: 0.6 });
      this.peak = Math.max(this.peak, this.y - here);
      this.pitch += (clamp(-this.vy * (this.kind === "dolphin" ? 0.13 : 0.05), -1, 0.9) - this.pitch) * Math.min(1, dt * 6);
      if (this.vy < 0 && touch !== null && deckAbove > -0.05 && prevY >= deckY - 0.65 && this.y <= deckY) {
        this.touch(deckY, touch.obstacle, touch.beside, input.kiteY ?? 0);
        return;
      }
      if (this.vy < 0 && this.y <= here) this.touch(here, null, 0, 0);
      return;
    }
    if (this.mode === "under") {
      this.pitch += ((this.load < 0.9 ? 0.45 : 0) - this.pitch) * Math.min(1, dt * 5);
      this.y += (here - 0.5 - 1.6 * this.load - this.y) * Math.min(1, dt * 6);
      this.vy = 0;
      return;
    }

    // Wakeboard obstacle deck interaction (kite only)
    if (this.kind === "kite") {
      if (touch && !carried && deckY > this.y + 0.55) {
        // Side wall of a tall obstacle: nudge out to the side instead of snapping up
        const side = Math.sign(touch.beside) || 1;
        const rx = -Math.cos(touch.obstacle.yaw);
        const rz = Math.sin(touch.obstacle.yaw);
        const px = this.x + rx * side * 0.45;
        const pz = this.z + rz * side * 0.45;
        if (world.free(px, pz)) {
          this.x = px;
          this.z = pz;
        }
      }
      if (this.onDeck && !carried) {
        this.leaveDeck(false, 0, false, here);
        return;
      }
      if (carried) {
        const deck = touch!;
        if (this.onDeck !== deck.obstacle) {
          this.onDeck = deck.obstacle;
          this.slidePoints = 0;
          this.slideSide = deck.beside >= 0;
          this.grindDir = Math.cos(wrapTurn(this.yaw - deck.obstacle.yaw)) >= 0 ? 1 : -1;
          const initName = isKicker(deck.obstacle.kind) ? "" : grindName(this.boardTurn.angle, input.kiteY ?? 0, this.slideSide, false);
          this.grindMoves.start(initName);
          this.events.push({ type: "grindStart" });
          if (initName) this.events.push({ type: "grind", name: initName, bonus: 0 });
        }
        this.deckAlong = deck.along;
        this.y = deckY;
        this.vy = 0;
        if (!isKicker(deck.obstacle.kind)) {
          // Gently centre the board onto the rail/slider
          const rx = -Math.cos(deck.obstacle.yaw);
          const rz = Math.sin(deck.obstacle.yaw);
          const pull = -deck.beside * Math.min(1, dt * 5.5);
          const px = this.x + rx * pull;
          const pz = this.z + rz * pull;
          if (world.free(px, pz) || world.contact?.(px, pz)) {
            this.x = px;
            this.z = pz;
          }
          if (deckAbove > 0.15) {
            this.slidePoints += 190 * dt;
            this.grindSpin.step(dt, grindStick(input.steer ?? 0, input.kiteX ?? 0));
            this.boardTurn.angle = this.grindSpin.angle;
            if (this.grindSpin.take360()) this.slidePoints += 250;
                        const change = this.grindMoves.step(dt, grindName(this.boardTurn.angle, input.kiteY ?? 0, this.slideSide, false));
            if (change) {
              const bonus = this.grindMoves.count >= 2 && change.fresh ? 150 : 0;
              this.slidePoints += bonus;
              this.events.push({ type: "grind", name: change.name, bonus });
            }
          }
          this.pitch += (0 - this.pitch) * Math.min(1, dt * 10);
        } else {
          const shape = WAKE_SHAPES[deck.obstacle.kind];
          const slopeAngle = Math.atan2(shape.height * 1.5 * Math.pow(Math.max(0.05, deck.along), 0.5), shape.length);
          this.pitch += (-slopeAngle - this.pitch) * Math.min(1, dt * 12);
        }
        return;
      }
    }

    if (!world.free(this.x, this.z)) {
      this.onDeck = null;
      this.slidePoints = 0;
      this.boardTurn.reset();
      this.mode = "crash";
      this.crashTime = 1.1;
      this.events.push({ type: "bail", why: "Land" });
      return;
    }

    const slope = (): number => Math.atan2(world.height(this.x + fx * 1.4, this.z + fz * 1.4) - world.height(this.x - fx * 1.4, this.z - fz * 1.4), 2.8);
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

  private touch(surfaceY: number, ontoDeck: WaterObstacle | null, beside: number, weight = 0): void {
    const hard = -this.vy;
    this.y = surfaceY;
    this.vy = 0;
    const offSpin = Math.abs(wrapTurn(this.spin));
    const offFlip = Math.abs(wrapTurn(this.flip));
    const onRail = ontoDeck !== null && !isKicker(ontoDeck.kind);
    if (!onRail && hard > 1.5) this.events.push({ type: "splash", hard: Math.min(1.6, hard / 6) });
    const e = sportLevel.ease;
    // Landing sideways onto a rail is a boardslide, not a bail
    const badSpin = !onRail && offSpin > 1.05 * e && offSpin < Math.PI - 0.74 * e;
    if (offFlip > e || badSpin) {
      this.mode = "crash";
      this.onDeck = null;
      this.slidePoints = 0;
      // The higher, the longer under
      this.crashAll = this.crashTime = 1.3 + Math.min(1.4, this.peak * 0.16);
      this.events.push({ type: "bail", why: offFlip > e ? "Kopfüber gelandet" : "Quer gelandet" });
      return;
    }
    this.mode = "water";
    const turns = Math.round(Math.abs(this.spin) / Math.PI) * 180;
    const flips = Math.round(Math.abs(this.flip) / FULL);
    if (!onRail && offSpin >= 2.4) {
      this.yaw = wrapTurn(this.yaw + Math.PI);
      this.speed *= 0.5;
    }
    if (flips > 0) this.events.push({ type: "trick", name: `${flips === 1 ? "" : flips === 2 ? "Doppelter " : `${flips}-facher `}${this.flip < 0 ? "Backflip" : "Frontflip"}`, points: 260 * flips * flips });
    if (turns >= 180) this.events.push({ type: "trick", name: String(turns), points: 0.8 * turns });
    if (this.grabTime > 0.35) this.events.push({ type: "trick", name: this.tuning.grab, points: 90 + 130 * Math.min(2.5, this.grabTime) });
    if (this.peak > 1.6) this.events.push({ type: "trick", name: this.peak > 6 ? `Riesensprung ${Math.round(this.peak)} m` : "Sprung", points: 45 * this.peak });
    if (onRail) {
      this.onDeck = ontoDeck;
      this.slidePoints = 120;
      this.slideSide = beside >= 0;
      // Preserve sideways landing angle as immediate Boardslide!
      const relSpin = wrapTurn(this.spin);
      if (Math.abs(relSpin) > 0.6 && Math.abs(relSpin) < Math.PI - 0.6) {
        this.boardTurn.angle = Math.sign(relSpin) * (Math.PI / 2);
      }
      this.grindDir = Math.cos(wrapTurn(this.yaw - ontoDeck.yaw)) >= 0 ? 1 : -1;
      const initName = grindName(this.boardTurn.angle, weight, this.slideSide, false);
      this.grindMoves.start(initName);
      this.events.push({ type: "grindStart" });
      this.events.push({ type: "grind", name: initName, bonus: 0 });
    } else if (this.airTime > 0.35) {
      this.events.push({ type: "land", clean: offSpin < 0.5 && offFlip < 0.5 });
    }
    this.spin = this.flip = this.spinRate = this.flipRate = 0;
  }
}
