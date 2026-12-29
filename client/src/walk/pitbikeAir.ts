/**
 * Pitbike in the air: the player turns the bike, nothing finishes by itself. Pure logic, tested in scripts/ride-tests.ts.
 * Whip: the further the stick goes sideways, the further the bike swings out; bring the stick back to land straight.
 * Flip: leaning back (or forward) keeps the bike turning only while the stick is held.
 */
import { sportLevel } from "./sportLevel.ts";

/** Furthest whip, in radians (about 106 degrees). */
export const WHIP_MAX = 1.85;
const WHIP_RESPONSE = 5.2;
const WHIP_RATE = 5.4;
/** Turning speed with the stick fully back: one full flip in about a second. */
export const FLIP_RATE = 6.3;
const FLIP_RESPONSE = 9;
/** After letting go the bike keeps a little of its swing. */
const FLIP_COAST = 3.4;
export const BIKE_CLEAN_DEG = 26;
export const BIKE_CRASH_DEG = 52;

export type BikeLanding = "clean" | "shaky" | "crash";

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class PitbikeAir {
  whip = 0;
  /** Pitch since take-off, negative = nose up. Not limited: -2π is one backflip. */
  pitch = 0;
  pitchRate = 0;
  maxWhip = 0;

  takeOff(pitch: number): void {
    this.pitch = pitch;
    this.pitchRate = 0;
    this.whip = 0;
    this.maxWhip = 0;
  }

  /** `side` +1 = left, `lean` +1 = back. `level` is the pitch that would land flat right now. */
  step(dt: number, side: number, lean: number, level: number): void {
    const target = Math.abs(side) < 0.12 ? 0 : side * WHIP_MAX;
    const move = (target - this.whip) * (1 - Math.exp(-WHIP_RESPONSE * dt));
    this.whip += Math.max(-WHIP_RATE * dt, Math.min(WHIP_RATE * dt, move));
    this.maxWhip = Math.max(this.maxWhip, Math.abs(this.whip));

    if (Math.abs(lean) > 0.12) {
      this.pitchRate += (-lean * FLIP_RATE - this.pitchRate) * (1 - Math.exp(-FLIP_RESPONSE * dt));
    } else {
      this.pitchRate *= Math.exp(-FLIP_COAST * dt);
      // Hands off and almost level: the rider keeps the bike flat. Further round it stays where it was left.
      const rest = wrap(this.pitch - level);
      if (Math.abs(rest) < 0.5 && Math.abs(this.pitchRate) < 1.6) this.pitch -= rest * (1 - Math.exp(-2.6 * dt));
    }
    this.pitch += this.pitchRate * dt;
  }

  /** Finished flips: positive = backflips, negative = front flips. */
  get flips(): number {
    const turns = (Math.abs(this.pitch) + 0.75) / (Math.PI * 2);
    return Math.floor(turns) * (this.pitch < 0 ? 1 : -1) || 0;
  }

  land(level: number): BikeLanding {
    const off = Math.max(Math.abs(wrap(this.pitch - level)), Math.abs(this.whip)) * (180 / Math.PI);
    return off <= BIKE_CLEAN_DEG * sportLevel.ease ? "clean" : off < BIKE_CRASH_DEG * sportLevel.ease ? "shaky" : "crash";
  }
}

/** Angle where bike and rider balance on the rear wheel, and where they go over backwards. */
export const WHEELIE_BALANCE = 0.98;
export const WHEELIE_OVER = 1.42;
const WHEELIE_RATE = 1.3;

/**
 * Front wheel up while riding. Pulling back hard lifts it, gas helps, the rear brake and leaning forward bring it
 * down. Close to the balance point it needs little pull; past it the bike keeps going and tips over backwards.
 */
export class Wheelie {
  angle = 0;
  rate = 0;
  /** Seconds on the rear wheel. */
  time = 0;

  reset(): void {
    this.angle = 0;
    this.rate = 0;
    this.time = 0;
  }

  /** `lean` +1 = back. Returns "over" when the bike has tipped. */
  step(dt: number, lean: number, gas: boolean, brake: boolean, speed: number): "over" | null {
    const rolling = Math.min(1, Math.max(0, speed - 1.2) / 2.5);
    let pull = 0;
    if (lean > 0.45) pull = ((lean - 0.45) / 0.55) * 9.6 * rolling + (gas ? 2.6 : 0) * rolling;
    else if (lean < -0.1) pull = lean * 11;
    if (brake && this.angle > 0) pull -= 15;
    this.rate += (pull - 8.8 * Math.sin(WHEELIE_BALANCE - this.angle) - this.rate * 2.1) * dt;
    // Never faster than the rider can react to
    this.rate = Math.min(WHEELIE_RATE, this.rate);
    this.angle += this.rate * dt;
    if (this.angle <= 0) {
      this.reset();
      return null;
    }
    this.time = this.angle > 0.22 ? this.time + dt : this.time;
    return this.angle > WHEELIE_OVER + (sportLevel.ease - 1) * 0.3 ? "over" : null;
  }
}
