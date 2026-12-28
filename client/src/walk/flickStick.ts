/** Skate-style stick: quickly up out of the middle = ollie, first down into the knees = a higher one. */
const MIDDLE = 0.35;
const TOP = 0.72;
const KNEES = -0.5;
/** Longest way from the middle to the top in seconds; slower is steering, not a flick. */
const FLICK_TIME = 0.24;
/** So long the bent knees still count after the stick has left the bottom. */
const LOAD_TIME = 0.4;

export class FlickStick {
  private leftMiddle = -9;
  private leftKnees = -9;
  private low = false;
  private down = false;
  private done = true;

  /** Finger off, or a new touch: only a way that starts in the middle counts. */
  reset(): void {
    this.low = this.down = false;
    this.done = true;
    this.leftMiddle = this.leftKnees = -9;
  }

  get knees(): boolean {
    return this.down;
  }

  /** y: -1 bottom … 1 top, now in seconds. Strength of the ollie 0..1, or null for none. */
  move(y: number, now: number): number | null {
    if (y < KNEES) this.down = true;
    else if (this.down) {
      this.down = false;
      this.leftKnees = now;
    }
    if (y < MIDDLE) {
      this.low = true;
      this.done = false;
      return null;
    }
    if (this.low) {
      this.low = false;
      this.leftMiddle = now;
    }
    if (this.done || y < TOP) return null;
    this.done = true;
    if (now - this.leftMiddle > FLICK_TIME) return null;
    return now - this.leftKnees <= LOAD_TIME ? 1 : 0.35;
  }
}
