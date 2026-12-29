/** How forgiving boards, bikes and jumps are. Each player picks it for themselves in the star card; the server does not care. */
export const LEVELS = [
  /** `ease` widens every limit that ends in a fall, `pay` counts for the own money after a ride. */
  { name: "Einsteiger", ease: 1.45, pay: 1 },
  { name: "Normal", ease: 1, pay: 1 },
  { name: "Profi", ease: 0.72, pay: 1.5 },
] as const;

const KEY = "cityline-sport-stufe";

export const sportLevel = {
  index: 1,
  ease: 1 as number,
  pay: 1 as number,
  pick(index: number): void {
    const level = LEVELS[index] ?? LEVELS[1];
    this.index = LEVELS.indexOf(level);
    this.ease = level.ease;
    this.pay = level.pay;
  },
  save(index: number): void {
    this.pick(index);
    try {
      localStorage.setItem(KEY, String(this.index));
    } catch {
      // blocked storage: counts until the page is closed
    }
  },
  load(): void {
    try {
      this.pick(Number(localStorage.getItem(KEY) ?? 1));
    } catch {
      this.pick(1);
    }
  },
};
