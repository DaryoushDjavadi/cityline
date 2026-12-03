/**
 * Park stars and milestones (Erlebnispark). Pure functions over the shared park state:
 * the rating is computed from what already exists (visitor satisfaction, animal welfare, open rides,
 * bins and toilets for the crowd), nothing is stored except which milestones were paid out
 * (`zoo.milestones`, a bit mask). The zoo step claims milestones, so the server decides in coop.
 */

/** What the rating needs from `parkReport(zoo)` (kept structural so this file stays free of imports). */
export interface StarInput {
  satisfaction: number;
  visitors: number;
  /** Mood 0..100 and health 0..100 of every animal that visitors can see. */
  animals: { happy: number; health: number; species: string }[];
  /** Open rides with their excitement (0..10). */
  rides: { excitement: number }[];
  bins: number;
  toilets: number;
  /** 0–1 share of litter on the paths (missing = clean, like in old saves). */
  litter?: number;
  /** Hired janitors; each counts like two bins and keeps the paths clean. */
  janitors?: number;
}

export interface StarPart {
  key: "satisfaction" | "animals" | "rides" | "clean";
  name: string;
  /** 0..100 */
  value: number;
  /** Share of the total (sums to 1). */
  weight: number;
  /** One short German line on what lifts it. */
  tip: string;
}

export interface StarReport {
  /** 0..100 */
  score: number;
  /** 0..5 in halves. */
  stars: number;
  parts: StarPart[];
}

export const STAR_WEIGHTS = { satisfaction: 0.35, animals: 0.3, rides: 0.2, clean: 0.15 } as const;
/** One bin per 25 visitors, one toilet per 60 (the same rules the park hints use). */
export const VISITORS_PER_BIN = 25;
export const VISITORS_PER_TOILET = 60;

const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

export function starPartValues(input: StarInput): Record<StarPart["key"], number> {
  const satisfaction = clamp(input.satisfaction, 0, 100);
  const animals = input.animals.length === 0
    ? 0
    : clamp(input.animals.reduce((sum, animal) => sum + animal.happy * 0.55 + animal.health * 0.45, 0) / input.animals.length, 0, 100);
  // Rides: half is how good the open rides are, half is having two of them.
  const quality = input.rides.length === 0 ? 0 : input.rides.reduce((sum, ride) => sum + clamp(ride.excitement, 0, 10) * 10, 0) / input.rides.length;
  const rides = clamp(quality * 0.5 + Math.min(1, input.rides.length / 2) * 50, 0, 100);
  // Clean: enough bins and toilets for the crowd (a quiet park needs none).
  const binShare = input.visitors <= VISITORS_PER_BIN ? 1 : Math.min(1, ((input.bins + 2 * (input.janitors ?? 0)) * VISITORS_PER_BIN) / input.visitors);
  const toiletShare = input.visitors <= VISITORS_PER_TOILET ? 1 : Math.min(1, (input.toilets * VISITORS_PER_TOILET) / input.visitors);
  // Visible litter takes up to half of it away; a clean park (no litter, also every old save) is unchanged.
  const clean = clamp(100 * (binShare * 0.6 + toiletShare * 0.4) * (1 - 0.5 * clamp(input.litter ?? 0, 0, 1)), 0, 100);
  return { satisfaction, animals, rides, clean };
}

export function starsFromScore(score: number): number {
  return Math.min(10, Math.floor(clamp(score, 0, 100) / 9)) / 2;
}

const TIPS: Record<StarPart["key"], string> = {
  satisfaction: "Preise, Wartezeiten und Gedränge im Griff halten.",
  animals: "Futter, Wasser, Unterschlupf und Spielzeug für die Tiere.",
  rides: "Zwei offene Bahnen mit viel Aufregung.",
  clean: "Mülleimer, Hausmeister und Toiletten passend zur Besucherzahl, ohne Müll auf den Wegen.",
};
const NAMES: Record<StarPart["key"], string> = { satisfaction: "Zufriedenheit", animals: "Tierwohl", rides: "Bahnen", clean: "Sauberkeit" };

export function parkStars(input: StarInput): StarReport {
  const values = starPartValues(input);
  const keys = ["satisfaction", "animals", "rides", "clean"] as const;
  const parts: StarPart[] = keys.map((key) => ({ key, name: NAMES[key], value: Math.round(values[key]), weight: STAR_WEIGHTS[key], tip: TIPS[key] }));
  const score = Math.round(keys.reduce((sum, key) => sum + values[key] * STAR_WEIGHTS[key], 0));
  return { score, stars: starsFromScore(score), parts };
}

// ---------------------------------------------------------------- milestones

export interface Milestone {
  /** Bit in `zoo.milestones`. */
  bit: number;
  title: string;
  text: string;
  reward: number;
  /** 0..1 and a short label for the panel. */
  progress: (input: StarInput, report: StarReport) => { ratio: number; label: string };
}

const ratio = (have: number, need: number) => clamp(have / need, 0, 1);

export const MILESTONES: Milestone[] = [
  { bit: 1, title: "Erster Stern", text: "Bring die Parkwertung auf einen Stern.", reward: 2_000, progress: (_i, r) => ({ ratio: ratio(r.stars, 1), label: `${fmt(r.stars)} von 1 Stern` }) },
  { bit: 2, title: "Volles Haus", text: "50 Besucher gleichzeitig im Park.", reward: 4_000, progress: (i) => ({ ratio: ratio(i.visitors, 50), label: `${i.visitors} von 50 Besuchern` }) },
  { bit: 4, title: "Nervenkitzel", text: "Eine offene Achterbahn mit Aufregung 5 oder mehr.", reward: 5_000, progress: (i) => {
    const best = i.rides.reduce((top, ride) => Math.max(top, ride.excitement), 0);
    return { ratio: ratio(best, 5), label: i.rides.length === 0 ? "keine offene Bahn" : `beste Bahn: Aufregung ${fmt(best)}` };
  } },
  { bit: 8, title: "Artenvielfalt", text: "Vier verschiedene Tierarten, die Besucher sehen können.", reward: 5_000, progress: (i) => {
    const kinds = new Set(i.animals.map((animal) => animal.species)).size;
    return { ratio: ratio(kinds, 4), label: `${kinds} von 4 Arten` };
  } },
  { bit: 16, title: "Vier Sterne", text: "Bring die Parkwertung auf vier Sterne.", reward: 12_000, progress: (_i, r) => ({ ratio: ratio(r.stars, 4), label: `${fmt(r.stars)} von 4 Sternen` }) },
];
export const MILESTONE_MASK = MILESTONES.reduce((mask, entry) => mask | entry.bit, 0);

function fmt(value: number): string {
  return String(Math.round(value * 10) / 10).replace(".", ",");
}

/** Milestones reached right now that were not paid yet (bits), with the money. */
export function freshMilestones(claimed: number, input: StarInput, report: StarReport): { bits: number; pay: number } {
  let bits = 0;
  let pay = 0;
  for (const entry of MILESTONES) {
    if ((claimed & entry.bit) !== 0) continue;
    if (entry.progress(input, report).ratio < 1) continue;
    bits |= entry.bit;
    pay += entry.reward;
  }
  return { bits, pay };
}
