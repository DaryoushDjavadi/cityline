/** Workbench and kitchen at home: what was caught becomes gear, baits and meals. The loot is what was caught minus what was used. */
import { applyFishingBuy, type FishingState } from "./fishing.ts";
import { applyHuntingBuy, type HuntingSaveState } from "./hunting.ts";

export interface Recipe {
  id: string;
  name: string;
  /** One line: what it is good for. */
  text: string;
  at: "bench" | "kitchen";
  fish: number;
  game: number;
  gear?: string;
  bait?: string;
  /** For so many minutes that much more Taler. */
  meal?: { minutes: number; more: number };
}
export const RECIPES: readonly Recipe[] = [
  { id: "lockruf", name: "Wild-Lockruf", text: "Lockt Hirsch, Fuchs und Hase an.", at: "bench", fish: 0, game: 3, gear: "lure_deer" },
  { id: "meisterlock", name: "Meister-Lockmittel", text: "Lockt alle friedlichen Tiere an.", at: "bench", fish: 2, game: 6, gear: "lure_all" },
  { id: "tarnung", name: "Wald-Tarnung", text: "Tiere bemerken dich später.", at: "bench", fish: 0, game: 8, gear: "camo_forest" },
  { id: "zielfernrohr", name: "Zielfernrohr 8×", text: "Sieht doppelt so weit.", at: "bench", fish: 0, game: 10, gear: "scope_8x" },
  { id: "honigmais", name: "Honig-Mais", text: "Köder für ruhige Gewässer.", at: "bench", fish: 3, game: 0, bait: "bait_mais" },
  { id: "blinker", name: "Silber-Blinker", text: "Köder für Räuber.", at: "bench", fish: 6, game: 0, bait: "bait_blinker" },
  { id: "suppe", name: "Fischsuppe", text: "10 Minuten lang 10 % mehr Taler.", at: "kitchen", fish: 1, game: 0, meal: { minutes: 10, more: 0.1 } },
  { id: "gulasch", name: "Wildgulasch", text: "10 Minuten lang 15 % mehr Taler.", at: "kitchen", fish: 0, game: 1, meal: { minutes: 10, more: 0.15 } },
  { id: "festessen", name: "Festessen", text: "15 Minuten lang 25 % mehr Taler.", at: "kitchen", fish: 2, game: 2, meal: { minutes: 15, more: 0.25 } },
];
export const recipeById = (id: unknown): Recipe | null => RECIPES.find((recipe) => recipe.id === id) ?? null;

/** What was used up so far. */
export interface CraftState { fish: number; game: number; /** Swapped for (barter.ts), on top of what was caught. */ gotFish?: number; gotGame?: number }
interface Progress { craft?: CraftState; fishing?: FishingState; hunting?: HuntingSaveState }

export function cleanCraft(raw: unknown): CraftState | undefined {
  const { fish, game, gotFish, gotGame } = (raw && typeof raw === "object" ? raw : {}) as Partial<CraftState>;
  const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1e6, Math.floor(value))) : 0);
  const state: CraftState = { fish: count(fish), game: count(game), ...(count(gotFish) ? { gotFish: count(gotFish) } : {}), ...(count(gotGame) ? { gotGame: count(gotGame) } : {}) };
  return state.fish + state.game + (state.gotFish ?? 0) + (state.gotGame ?? 0) > 0 ? state : undefined;
}

export const loot = (progress: Progress | undefined): { fish: number; game: number } => ({
  fish: Math.max(0, (progress?.fishing?.total ?? 0) + (progress?.craft?.gotFish ?? 0) - (progress?.craft?.fish ?? 0)),
  game: Math.max(0, (progress?.hunting?.total ?? 0) + (progress?.craft?.gotGame ?? 0) - (progress?.craft?.game ?? 0)),
});
export const hasMade = (progress: Progress | undefined, recipe: Recipe): boolean =>
  (!!recipe.gear && !!progress?.hunting?.gear.includes(recipe.gear as never)) || (!!recipe.bait && !!progress?.fishing?.baits.includes(recipe.bait));

/** Changes the progress; false = not enough loot, or it is there already. */
export function applyCraft(progress: Progress, id: string): boolean {
  const recipe = recipeById(id);
  const has = loot(progress);
  if (!recipe || has.fish < recipe.fish || has.game < recipe.game || hasMade(progress, recipe)) return false;
  if (recipe.gear) {
    const next = applyHuntingBuy(progress.hunting, recipe.gear);
    if (!next) return false;
    progress.hunting = next;
  }
  if (recipe.bait) {
    const next = applyFishingBuy(progress.fishing, recipe.bait);
    if (!next) return false;
    progress.fishing = next;
  }
  progress.craft = { ...progress.craft, fish: (progress.craft?.fish ?? 0) + recipe.fish, game: (progress.craft?.game ?? 0) + recipe.game };
  return true;
}
