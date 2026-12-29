/** Free spin for board riders: turns as long as the button is held. Pure logic, shared by snowboard and wakeboard. */
import { sportLevel } from "./sportLevel.ts";

/** Spin speed while holding, in radians per second (one full turn in about 0.75 s). */
export const SPIN_RATE = 8.6;
/** How fast the spin starts and stops (1/s). About 0.1 s to coast out. */
export const SPIN_RESPONSE = 16;
/** Landing limits: how far the board may be off the travel direction. */
export const LAND_CLEAN_DEG = 30;
export const LAND_CRASH_DEG = 60;

export type LandingGrade = "clean" | "shaky" | "crash";

export interface SpinLanding {
  grade: LandingGrade;
  /** Finished half turns (2 = 360 degrees). */
  halfTurns: number;
  /** Angle that is left to the nearest straight position, in radians (-PI/2..PI/2). */
  rest: number;
  /** True when the rider now stands the other way round. */
  flipped: boolean;
}

export function judgeSpinLanding(angle: number): SpinLanding {
  const turns = Math.round(angle / Math.PI);
  const rest = angle - turns * Math.PI;
  const off = Math.abs(rest) * (180 / Math.PI);
  const grade: LandingGrade = off <= LAND_CLEAN_DEG * sportLevel.ease ? "clean" : off < Math.min(89, LAND_CRASH_DEG * sportLevel.ease) ? "shaky" : "crash";
  return { grade, halfTurns: Math.abs(turns), rest, flipped: Math.abs(turns) % 2 === 1 };
}

/** Style points: 110 per half turn, and longer spins are worth more per turn. */
export function spinPoints(halfTurns: number): number {
  return halfTurns <= 0 ? 0 : Math.round((110 * halfTurns * (1 + Math.max(0, halfTurns - 2) * 0.15)) / 10) * 10;
}

export function spinLabel(halfTurns: number): string {
  return halfTurns <= 0 ? "SPIN" : halfTurns * 180 + "° SPIN";
}

export class BoardSpin {
  held = false;
  /** Angle since take-off. */
  angle = 0;
  rate = 0;
  private dir = 1;
  /** Scripted tricks let go by themselves near this angle. */
  private autoStop: number | null = null;

  press(dir: number, autoStop: number | null = null): void {
    if (dir !== 0 && Math.abs(this.rate) < 1) this.dir = Math.sign(dir);
    this.held = true;
    this.autoStop = autoStop;
  }

  release(): void {
    this.held = false;
    this.autoStop = null;
  }

  reset(): void {
    this.release();
    this.angle = 0;
    this.rate = 0;
  }

  get halfTurns(): number {
    return Math.floor((Math.abs(this.angle) + 0.35) / Math.PI);
  }

  /** Advance in the air. After letting go, the rider levels out slightly toward the nearest straight position. */
  step(dt: number): void {
    if (this.held && this.autoStop !== null && Math.abs(this.angle) + Math.abs(this.rate) / SPIN_RESPONSE >= this.autoStop) this.release();
    const target = this.held ? this.dir * SPIN_RATE : 0;
    this.rate += (target - this.rate) * (1 - Math.exp(-SPIN_RESPONSE * dt));
    this.angle += this.rate * dt;
    if (!this.held && Math.abs(this.rate) < 1.2 && this.angle !== 0) {
      const rest = this.angle - Math.round(this.angle / Math.PI) * Math.PI;
      if (Math.abs(rest) < 0.45) this.angle -= Math.sign(rest) * Math.min(Math.abs(rest), dt * 0.7);
    }
  }
}

/** Flip speed while holding: a full turn in about 0.9 s, so it has to be started early and finished in time. */
export const FLIP_RATE = 7.1;
const FULL_TURN = Math.PI * 2;

export interface FlipLanding {
  grade: LandingGrade;
  /** Finished full turns. */
  turns: number;
}

/** A flip only counts when the board points at the snow again: up to 40 degrees off is clean, beyond 75 it is a fall. */
export function judgeFlipLanding(angle: number): FlipLanding {
  const turns = Math.round(Math.abs(angle) / FULL_TURN);
  const off = Math.abs(Math.abs(angle) - turns * FULL_TURN) * (180 / Math.PI);
  return { grade: off <= 40 * sportLevel.ease ? "clean" : off < 75 * sportLevel.ease ? "shaky" : "crash", turns };
}

/** Free flip: the rider turns over as long as the button is held. Nothing finishes by itself. */
export class BoardFlip {
  held = false;
  /** Angle since take-off, positive = backwards. */
  angle = 0;
  rate = 0;
  private dir = 1;
  private autoStop = false;

  /** `once`: scripted flip that lets go after one turn. */
  press(dir: 1 | -1, once = false): void {
    if (Math.abs(this.rate) < 1) this.dir = dir;
    this.held = true;
    this.autoStop = once;
  }

  release(): void {
    this.held = false;
    this.autoStop = false;
  }

  reset(): void {
    this.release();
    this.angle = 0;
    this.rate = 0;
  }

  get active(): boolean {
    return this.held || Math.abs(this.angle) > 0.02;
  }

  /** Share of the current turn, 0..1. */
  get part(): number {
    return (Math.abs(this.angle) % FULL_TURN) / FULL_TURN;
  }

  step(dt: number): void {
    if (this.held && this.autoStop && Math.abs(this.angle) >= FULL_TURN - 0.4) this.release();
    // Letting go opens the body: it turns on slowly instead of stopping dead
    const target = this.held ? this.dir * FLIP_RATE : 0;
    this.rate += (target - this.rate) * (1 - Math.exp(-(this.held ? 11 : 7) * dt));
    this.angle += this.rate * dt;
    if (this.held || this.angle === 0) return;
    const rest = this.angle - Math.round(this.angle / FULL_TURN) * FULL_TURN;
    if (Math.abs(rest) < 0.7) this.angle -= Math.sign(rest) * Math.min(Math.abs(rest), dt * 1.5);
  }
}
