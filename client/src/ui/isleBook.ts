/** The islands on the sea map of one city: six to sail to, rolled anew as often as one likes, and up to ten kept ones. On this device only. */
import { errandsOf, ISLE_SIZES, isleCode, isleName, isleStage, barterDay, type Errand, type IsleSize, type IsleSpec } from "../../../shared/src/index.ts";
import { dice } from "../walk/voyage.ts";

/** "p" = the pirates, a small scene of its own. */
export interface Isle {
  seed: number;
  size: IsleSize | "p";
  biome: IsleSpec["biome"];
  /** Day it came onto the map, and how often one helped or traded there: both let a town grow. */
  born: number;
  favours: number;
  seen?: boolean;
  /** Errands done today and how far the others are. */
  day?: number;
  done?: number[];
  walked?: number;
}
export const KEEP_MAX = 10;
const BIOMES: readonly IsleSpec["biome"][] = ["temperate", "alpine", "arid", "tropical", "archipelago"];
const PIRATES = ["Krummsäbel", "Schattenkap", "Totenfels", "Rabennest", "Pulverklippe"];

/** Always something wild, somebody to fight, something small and something big. */
export function rollIsles(roll: () => number, day: number): Isle[] {
  const pick = <T>(from: readonly T[]): T => from[Math.floor(roll() * from.length)]!;
  const sizes: Isle["size"][] = ["p", "w", pick(["v", "s"]), pick(["l", "x"]), pick(["v", "s", "m"]), pick(["w", "m", "l"])];
  for (let i = sizes.length - 1; i > 0; i -= 1) {
    const k = Math.floor(roll() * (i + 1));
    [sizes[i], sizes[k]] = [sizes[k]!, sizes[i]!];
  }
  return sizes.map((size) => ({ size, biome: pick(BIOMES), seed: 1 + Math.floor(roll() * 9_999_998), born: day, favours: 0 }));
}

const isIsle = (raw: unknown): raw is Isle => {
  const one = raw as Partial<Isle> | null;
  return !!one && Number.isInteger(one.seed) && one.seed! > 0 && one.seed! < 1e7 && (one.size === "p" || Object.hasOwn(ISLE_SIZES, one.size ?? "")) && BIOMES.includes(one.biome!) && Number.isInteger(one.born) && Number.isInteger(one.favours);
};

export class IsleBook {
  near: Isle[] = [];
  kept: Isle[] = [];
  /** Sailed to with a friend, not on the own map. */
  private readonly others: Isle[] = [];

  constructor(readonly home: number, private readonly storage: Pick<Storage, "getItem" | "setItem">, private readonly today = (): number => barterDay(Date.now())) {
    try {
      const raw = JSON.parse(storage.getItem(this.key) ?? "null") as { near?: unknown[]; kept?: unknown[] } | null;
      this.near = (Array.isArray(raw?.near) ? raw.near : []).filter(isIsle).slice(0, 6);
      this.kept = (Array.isArray(raw?.kept) ? raw.kept : []).filter(isIsle).slice(0, KEEP_MAX);
    } catch {
      // Unreadable: the first map again
    }
    if (this.near.length < 6) this.near = rollIsles(dice(home * 31 + 11), today());
  }

  private get key(): string { return `cityline.isles.${this.home}`; }
  save(): void {
    try {
      this.storage.setItem(this.key, JSON.stringify({ near: this.near, kept: this.kept }));
    } catch {
      // Full storage: only this visit knows
    }
  }

  /** Others instead of these; `all` also lets go of the kept ones. */
  roll(all = false, random: () => number = Math.random): void {
    if (all) this.kept = [];
    this.near = rollIsles(random, this.today());
    this.save();
  }
  isKept(isle: Isle): boolean { return this.kept.some((one) => one.seed === isle.seed); }
  /** False = there are ten already. */
  keep(isle: Isle, on: boolean): boolean {
    if (on && !this.isKept(isle)) {
      if (this.kept.length >= KEEP_MAX) return false;
      this.kept.push(isle);
    } else if (!on) this.kept = this.kept.filter((one) => one.seed !== isle.seed);
    this.save();
    return true;
  }
  private each(seed: number): Isle[] { return [...this.near, ...this.kept, ...this.others].filter((one) => one.seed === seed); }
  /** The island of this code, also one that is not on the map. */
  at({ seed, size, biome }: IsleSpec): Isle {
    const known = this.find(seed);
    if (known) return known;
    const isle: Isle = { seed, size, biome, born: this.today(), favours: 0 };
    this.others.push(isle);
    return isle;
  }
  find(seed: number): Isle | null { return this.each(seed)[0] ?? null; }

  private change(seed: number, act: (isle: Isle) => void): void {
    for (const one of new Set(this.each(seed))) act(one);
    this.save();
  }
  saw(seed: number): void { this.change(seed, (one) => { one.seen = true; }); }
  favour(seed: number): void { this.change(seed, (one) => { one.favours += 1; }); }

  name(isle: Isle): string { return isle.size === "p" ? PIRATES[isle.seed % PIRATES.length]! : isleName({ size: isle.size, seed: isle.seed }); }
  stage(isle: Isle): number { return isle.size === "p" ? 0 : isleStage(isle.size, isle.born, this.today(), isle.favours); }
  code(isle: Isle): string { return isleCode({ size: isle.size as IsleSize, biome: isle.biome, seed: isle.seed, stage: this.stage(isle) }); }

  errands(seed: number): { errand: Errand; done: boolean }[] {
    const isle = this.find(seed);
    const today = this.today();
    return errandsOf(seed, today, isle?.size === "w").map((errand, k) => ({ errand, done: isle?.day === today && isle.done?.includes(k) === true }));
  }
  /** True the first time today. */
  finish(seed: number, k: number): boolean {
    const isle = this.find(seed);
    const today = this.today();
    if (!isle || (isle.day === today && isle.done?.includes(k))) return false;
    this.change(seed, (one) => {
      const before = one.day === today ? one.done ?? [] : [];
      if (!before.includes(k)) {
        one.done = [...before, k];
        one.favours += 1;
      }
      one.day = today;
    });
    return true;
  }
}
