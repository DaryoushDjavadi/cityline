/** Tricks shortly after each other: every one counts more. Shared by wakeboard and pitbike. */

/** What a trick counts in a chain: 1, 1.5, 2 … 5. */
export function chainFactor(chain: number): number {
  return Math.min(5, 1 + Math.max(0, chain - 1) * 0.5);
}

export class TrickChain {
  count = 0;
  points = 0;
  private left = 0;

  constructor(private readonly seconds: number) {}

  /** A trick was landed: returns what it is worth in the chain. */
  land(points: number): number {
    this.count += 1;
    this.left = this.seconds;
    const worth = Math.round(points * chainFactor(this.count));
    this.points += worth;
    return worth;
  }

  /** `hold`: the clock stands still, e.g. in the air. Returns the points of a chain that has just ended. */
  step(dt: number, hold: boolean): number {
    if (hold || this.count === 0) return 0;
    this.left -= dt;
    if (this.left > 0) return 0;
    const done = this.count > 1 ? this.points : 0;
    this.reset();
    return done;
  }

  reset(): void {
    this.count = 0;
    this.points = 0;
    this.left = 0;
  }
}
