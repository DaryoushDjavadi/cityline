/**
 * The right stick, the same in every board sport: it only moves the board. Down and up = ollie, up and down = nollie,
 * to a side = the board turns across, up to 90 degrees, in the air and on a rail. Riding, spins and flips are on the left stick.
 */
import { FlickStick } from "./flickStick.ts";

export interface BoardPop {
  /** 0..1, higher from bent knees. */
  power: number;
  nollie: boolean;
}

/** So long the weight has to rest on the nose before a flick down counts: pulling down is mostly just bending the knees. */
const NOSE_TIME = 0.14;

export class BoardStick {
  x = 0;
  y = 0;
  private readonly tail = new FlickStick();
  private readonly nose = new FlickStick();
  private upSince = -1;
  private upFor = 0;
  /** After a jump the finger is still at the edge, it has to pass the middle first. */
  private spent = false;

  reset(): void {
    this.x = this.y = 0;
    this.tail.reset();
    this.nose.reset();
    this.upSince = -1;
    this.upFor = 0;
    this.spent = false;
  }

  /** Bent, ready to jump: off the tail or off the nose. */
  get knees(): boolean {
    return this.tail.knees || (this.nose.knees && !this.spent);
  }

  /** Weight on the nose (1), on the tail (-1). */
  get weight(): number {
    return this.tail.knees ? -1 : this.nose.knees && !this.spent ? 1 : 0;
  }

  move(x: number, y: number, now: number): BoardPop | null {
    this.x = x;
    this.y = y;
    if (Math.abs(y) < 0.3) this.spent = false;
    if (y > 0.5 && !this.spent) {
      if (this.upSince < 0) this.upSince = now;
      this.upFor = now - this.upSince;
    } else if (y <= 0.5) this.upSince = -1;
    const up = this.tail.move(y, now);
    const down = this.nose.move(-y, now);
    if (up !== null) {
      this.spent = true;
      this.upFor = 0;
      return { power: up, nollie: false };
    }
    if (down === 1 && this.upFor >= NOSE_TIME) {
      this.spent = true;
      this.upFor = 0;
      return { power: 1, nollie: true };
    }
    return null;
  }
}

/** The board turned under the feet. Positive like yaw: the nose to the left. */
export class BoardTurn {
  angle = 0;

  reset(): void {
    this.angle = 0;
  }

  /** `stick` -1 left … 1 right; let go, the board comes back to `rest`. */
  step(dt: number, stick: number, rest = 0, quick = 11): number {
    const push = Math.max(0, Math.min(1, (Math.abs(stick) - 0.25) / 0.55));
    const want = push > 0 ? -Math.sign(stick) * push * (Math.PI / 2) : rest;
    this.angle += (want - this.angle) * (1 - Math.exp(-dt * quick));
    if (want === 0 && Math.abs(this.angle) < 0.004) this.angle = 0;
    return this.angle;
  }
}

/**
 * What a grind is called: how far the board lies across, where the weight is (-1 tail … 1 nose), and whether the tail
 * went over the rail first. Boards without trucks press instead of standing on one axle.
 */
export function grindName(turn: number, weight: number, tailOver: boolean, trucks: boolean): string {
  const across = Math.abs(Math.sin(turn));
  if (across > 0.8) return weight > 0.4 ? "Noseslide" : weight < -0.4 ? "Tailslide" : tailOver ? "Lipslide" : "Boardslide";
  if (across > 0.35) return weight > 0.4 ? "Crooked Grind" : weight < -0.4 ? "Smith Grind" : "Feeble Grind";
  if (!trucks) return weight > 0.4 ? "Nosepress" : weight < -0.4 ? "Tailpress" : "50-50";
  return weight > 0.4 ? "Nosegrind" : weight < -0.4 ? "5-0 Grind" : "50-50 Grind";
}

/** Changing the grind on the way counts: every new kind once, as soon as it is held for a moment. */
export class GrindMoves {
  name = "";
  private readonly seen = new Set<string>();
  private next = "";
  private held = 0;

  start(name: string): void {
    this.name = this.next = name;
    this.seen.clear();
    this.seen.add(name);
    this.held = 0;
  }

  /** All kinds this grind has had. */
  get names(): string[] {
    return [...this.seen].filter(Boolean);
  }

  /** How many kinds this grind has had. */
  get count(): number {
    return this.seen.size;
  }

  /** The name it has just changed to, and whether it is a new one; null while nothing changes. */
  step(dt: number, name: string): { name: string; fresh: boolean } | null {
    if (name !== this.next) {
      this.next = name;
      this.held = 0;
    }
    this.held += dt;
    if (this.next === this.name || this.held < 0.16) return null;
    this.name = this.next;
    const fresh = !this.seen.has(this.name);
    this.seen.add(this.name);
    return { name: this.name, fresh };
  }
}

/**
 * While grinding, the left stick turns the board on the rail and keeps turning while it is held,
 * so a slide can go all the way round (360). Let go, the board settles on the nearest quarter turn.
 */
export class GrindSpin {
  angle = 0;
  private turns = 0;

  reset(): void {
    this.angle = 0;
    this.turns = 0;
  }

  step(dt: number, stick: number): number {
    const push = Math.max(0, Math.min(1, (Math.abs(stick) - 0.25) / 0.55));
    if (push > 0) this.angle += -Math.sign(stick) * push * 5.2 * dt;
    else {
      const rest = Math.round(this.angle / (Math.PI / 2)) * (Math.PI / 2);
      this.angle += (rest - this.angle) * (1 - Math.exp(-dt * 8));
    }
    return this.angle;
  }

  /** True once for every full turn completed on the rail. */
  take360(): boolean {
    const n = Math.floor(Math.abs(this.angle) / (Math.PI * 2) + 0.06);
    if (n > this.turns) {
      this.turns = n;
      return true;
    }
    if (n < this.turns) this.turns = n;
    return false;
  }
}

/** Left stick wins while grinding; the old right-stick / J L turn still works if the left stick is centred. */
export function grindStick(left: number, right: number): number {
  return Math.abs(left) > 0.25 ? left : right;
}
