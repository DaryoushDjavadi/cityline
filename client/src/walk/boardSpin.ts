/** Free spin for board riders: turns as long as the button is held. Pure logic, shared by snowboard and wakeboard. */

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
  const grade: LandingGrade = off <= LAND_CLEAN_DEG ? "clean" : off < LAND_CRASH_DEG ? "shaky" : "crash";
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
