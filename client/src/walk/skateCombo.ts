/** Points while skating: tricks add up, their number multiplies, only a clean roll away banks them. */
export class SkateCombo {
  base = 0;
  names: string[] = [];
  total = 0;
  best = 0;
  /** Time left to go on with a manual or the next jump. */
  left = 0;
  private readonly seen = new Map<string, number>();

  static readonly GRACE = 1.1;

  get factor(): number {
    return this.names.length;
  }

  get worth(): number {
    return Math.round(this.base) * this.factor;
  }

  /** The same trick again and again is worth less and less. */
  add(name: string, points: number): void {
    const times = this.seen.get(name) ?? 0;
    this.seen.set(name, times + 1);
    this.base += points / (1 + times * 0.5);
    this.names.push(name);
    this.left = SkateCombo.GRACE;
  }

  /** Points that run while grinding or on two wheels. */
  run(points: number): void {
    if (this.names.length > 0) this.base += points;
  }

  /** busy = in the air, on a rail, on two wheels: the clock stands still. Returns what was just banked. */
  step(dt: number, busy: boolean): number {
    if (this.names.length === 0) return 0;
    if (busy) {
      this.left = SkateCombo.GRACE;
      return 0;
    }
    this.left -= dt;
    if (this.left > 0) return 0;
    const won = this.worth;
    this.total += won;
    this.best = Math.max(this.best, won);
    this.clear();
    return won;
  }

  /** Fallen: all open points are gone. */
  drop(): number {
    const lost = this.worth;
    this.clear();
    return lost;
  }

  private clear(): void {
    this.base = 0;
    this.names = [];
    this.seen.clear();
    this.left = 0;
  }
}
