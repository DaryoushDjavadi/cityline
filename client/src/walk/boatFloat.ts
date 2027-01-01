/** A hull on the surf waves: rides up the face, tips over the crest and flies a little when the wave drops away under it. */

/** Half the length of the hull that lies on the water. */
const HALF = 2.1;
/** The hull may sink in this deep, no wave runs through the boat. */
const DRAFT = 0.25;

export type Swell = (x: number, z: number) => number;

export class BoatFloat {
  /** Height above the calm sea. */
  lift = 0;
  tilt = 0;
  private vy = 0;

  reset(): void {
    this.lift = this.tilt = this.vy = 0;
  }

  /** Returns true when the boat came down hard. */
  step(x: number, z: number, yaw: number, dt: number, swell: Swell): boolean {
    const fx = Math.sin(yaw) * HALF;
    const fz = Math.cos(yaw) * HALF;
    const bow = swell(x + fx, z + fz);
    const stern = swell(x - fx, z - fz);
    const water = Math.max((bow + stern) / 2, swell(x, z));
    const free = this.lift + this.vy * dt;
    const flying = free > water + 0.05;
    let hard = false;
    if (flying) {
      this.lift = free;
      this.vy -= 15.8 * dt;
    } else {
      hard = this.vy < -5;
      const y = Math.max(water - DRAFT, this.lift + (water - this.lift) * Math.min(1, dt * 16));
      // Only part of the push up is left when the crest lets go
      this.vy = Math.max(-9, Math.min(6, ((y - this.lift) / dt) * 0.6));
      this.lift = y;
    }
    const slope = Math.max(-0.5, Math.min(0.7, Math.atan2(bow - stern, HALF * 2)));
    const goal = flying && this.lift > water + 0.3 ? 0.08 : slope;
    this.tilt += (goal - this.tilt) * Math.min(1, dt * 12);
    return hard;
  }
}
