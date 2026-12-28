/** Skate-style stick: a quick pull up = ollie, from the middle or while steering to a side; out of bent knees a higher one. */
const KNEES = -0.5;
/** How far up the finger has to go … */
const RISE = 0.6;
/** … within this time in seconds; slower is steering, not a flick. */
const FLICK_TIME = 0.24;
/** Letting the bent knees go must not jump: the finger ends above the middle. */
const ABOVE = 0.35;
/** So long the bent knees still count after the stick has left the bottom. */
const LOAD_TIME = 0.4;

export class FlickStick {
  private way: { y: number; at: number }[] = [];
  private leftKnees = -9;
  private down = false;
  /** Highest point since the last ollie, null = ready for the next one. */
  private peak: number | null = null;

  /** Finger off, or a new touch. */
  reset(): void {
    this.way = [];
    this.down = false;
    this.peak = null;
    this.leftKnees = -9;
  }

  get knees(): boolean {
    return this.down;
  }

  /** y: height of the finger, -1 bottom … 1 top and beyond, now in seconds. Strength of the ollie 0..1, or null for none. */
  move(y: number, now: number): number | null {
    if (y < KNEES) this.down = true;
    else if (this.down) {
      this.down = false;
      this.leftKnees = now;
    }
    // A finger that rested somewhere starts from there, however long ago it came
    while (this.way.length > 1 && now - this.way[1]!.at > FLICK_TIME) this.way.shift();
    const first = this.way[0];
    if (first && now - first.at > FLICK_TIME) first.at = now - FLICK_TIME;
    this.way.push({ y, at: now });
    if (this.peak !== null) {
      this.peak = Math.max(this.peak, y);
      if (this.peak - y < 0.35) return null;
      this.peak = null;
      this.way = [{ y, at: now }];
      return null;
    }
    const low = Math.min(...this.way.map((p) => p.y));
    if (y < ABOVE || y - low < RISE) return null;
    this.peak = y;
    return now - this.leftKnees <= LOAD_TIME ? 1 : 0.35;
  }
}
