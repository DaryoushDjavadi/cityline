/** Skate-style trick stick: pull down into the knees, then flick. The way of the flick picks the trick. Pure logic. */

export interface SkateTrick {
  id: string;
  name: string;
  points: number;
  /** Turns of the board about its long axis, + = towards the heels. */
  roll: number;
  /** Turns of the board flat under the feet, in half turns. */
  shove: number;
  /** Seconds until the board is under the feet again. */
  time: number;
}

const t = (id: string, name: string, points: number, roll: number, shove: number, time: number): SkateTrick => ({ id, name, points, roll, shove, time });

export const SKATE_TRICKS = {
  kickflip: t("kickflip", "Kickflip", 200, 1, 0, 0.46),
  heelflip: t("heelflip", "Heelflip", 200, -1, 0, 0.46),
  shove: t("shove", "Pop Shove-it", 150, 0, 1, 0.42),
  fsshove: t("fsshove", "Frontside Shove-it", 150, 0, -1, 0.42),
  varial: t("varial", "Varial Kickflip", 320, 1, 1, 0.52),
  varialheel: t("varialheel", "Varial Heelflip", 320, -1, -1, 0.52),
  tre: t("tre", "360 Flip", 500, 1, 2, 0.6),
  laser: t("laser", "Laserflip", 550, -1, -2, 0.6),
  shove360: t("shove360", "360 Shove-it", 380, 0, 2, 0.55),
  fsshove360: t("fsshove360", "Frontside 360 Shove-it", 380, 0, -2, 0.55),
  double: t("double", "Doppelter Kickflip", 480, 2, 0, 0.62),
} satisfies Record<string, SkateTrick>;
export type SkateTrickId = keyof typeof SKATE_TRICKS;

export interface SkateFlick {
  /** 0..1, higher from deep knees. */
  power: number;
  trick: SkateTrick | null;
  nollie: boolean;
}

const EDGE = 0.72;
const LOAD = 0.5;
/** Longest way from the bottom (or the middle) to the edge in seconds; slower is not a flick. */
const FLICK_TIME = 0.3;

export class TrickStick {
  /** Where the stick was pressed last: -1 bottom, 1 top, 0 = only the middle. */
  private side = 0;
  private corner = 0;
  private left = -9;
  private armed = false;
  private low = false;

  reset(): void {
    this.side = 0;
    this.corner = 0;
    this.left = -9;
    this.armed = false;
    this.low = false;
  }

  /** Bent knees: the next flick jumps higher. */
  get loaded(): boolean {
    return this.low;
  }

  /** x: -1 left … 1 right, y: -1 bottom … 1 top, now in seconds. */
  move(x: number, y: number, now: number): SkateFlick | null {
    const r = Math.hypot(x, y);
    const load = Math.abs(y) > LOAD && Math.abs(y) > Math.abs(x) * 0.75 ? Math.sign(y) : 0;
    this.low = load === -1;
    // Down in the knees: from here a flick begins, straight after another one as well
    if (load === -1 && (!this.armed || this.side !== 1)) {
      if (this.side !== -1 || Math.abs(x) > Math.abs(this.corner)) this.corner = x;
      this.side = -1;
      this.left = now;
      this.armed = true;
      return null;
    }
    // Resting on the nose, for a nollie. On the way up from the middle it is still a small ollie.
    if (load === 1 && this.armed && (this.side === 1 || (this.side === 0 && r < EDGE && now - this.left > FLICK_TIME))) {
      if (this.side !== 1 || Math.abs(x) > Math.abs(this.corner)) this.corner = x;
      this.side = 1;
      this.left = now;
      return null;
    }
    if (r < 0.32) {
      // Straight through the middle belongs to the flick, resting there starts again
      if (!this.armed || this.side === 0 || now - this.left > FLICK_TIME) {
        this.side = 0;
        this.corner = 0;
        this.left = now;
        this.armed = true;
      }
      return null;
    }
    if (!this.armed || r < EDGE) return null;
    this.armed = false;
    if (now - this.left > FLICK_TIME) return null;
    const nollie = this.side === 1;
    const up = nollie ? -y : y;
    const away = (Math.atan2(x, up) * 180) / Math.PI;
    const power = this.side === 0 ? 0.55 : 1;
    const from = this.corner;
    const pick = (): SkateTrick | null => {
      const T = SKATE_TRICKS;
      const a = Math.abs(away);
      if (a < 20) return null;
      if (a > 135) return null;
      if (a < 66) {
        if (away < 0) return from > 0.42 ? T.tre : from < -0.42 ? T.varial : T.kickflip;
        return from < -0.42 ? T.laser : from > 0.42 ? T.varialheel : T.heelflip;
      }
      if (away < 0) return from > 0.42 ? T.shove360 : T.shove;
      return from < -0.42 ? T.fsshove360 : T.fsshove;
    };
    return { power, trick: pick(), nollie };
  }
}
