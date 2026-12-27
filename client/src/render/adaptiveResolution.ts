/**
 * Keeps the game fluid on weak graphics chips: draws fewer pixels while frames take too long and goes back up
 * when there is room. Pure logic, the renderer applies `scale`.
 */
const STEPS = [1, 0.86, 0.74, 0.64];
/** Slower than about 38 pictures a second. */
const SLOW_MS = 26;
/** Room to spare (60 Hz screens sit at 16.7). */
const FAST_MS = 17.6;
const WINDOW = 45;

export class AdaptiveResolution {
  private step = 0;
  private sum = 0;
  private busy = 0;
  private count = 0;
  private calm = 0;
  /** Quiet windows needed before trying more pixels again. Doubles after every failed try. */
  private patience = 6;
  private triedUp = false;

  get scale(): number {
    return STEPS[this.step]!;
  }

  reset(): void {
    this.step = 0;
    this.sum = this.busy = this.count = this.calm = 0;
    this.patience = 6;
    this.triedUp = false;
  }

  /** `interval` = time since the last picture, `cpu` = own computing time in it. True when `scale` changed. */
  frame(interval: number, cpu: number): boolean {
    // Loading, tab in the background, a single hitch: says nothing about the graphics chip
    if (interval > 250 || interval <= 0) return false;
    this.sum += interval;
    this.busy += cpu;
    this.count += 1;
    if (this.count < WINDOW) return false;
    const mean = this.sum / this.count;
    const cpuMean = this.busy / this.count;
    this.sum = this.busy = this.count = 0;
    if (mean > SLOW_MS && cpuMean < mean * 0.6 && this.step < STEPS.length - 1) {
      if (this.triedUp) this.patience = Math.min(96, this.patience * 2);
      this.triedUp = false;
      this.step += 1;
      this.calm = 0;
      return true;
    }
    if (mean < FAST_MS && this.step > 0) {
      this.calm += 1;
      if (this.calm >= this.patience) {
        this.calm = 0;
        this.triedUp = true;
        this.step -= 1;
        return true;
      }
    } else this.calm = 0;
    return false;
  }
}
