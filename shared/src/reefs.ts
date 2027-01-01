/** Reefs that somebody rebuilt: which kind of wave breaks at a beach. No runtime imports: progressState.ts needs this without cycles. */

/** One rebuilt reef: middle of the break in metres of the world, and the kind (index into WAVE_KINDS). */
export interface ReefPick { x: number; z: number; kind: number }

export const REEF_COST = 2000;
export const REEF_KINDS = 5;
/** The breaks lie at least 150 m apart; where land was filled up one may lie some way further out. */
const SAME = 74;

export function cleanReefs(raw: unknown): ReefPick[] {
  if (!Array.isArray(raw)) return [];
  const out: ReefPick[] = [];
  for (const entry of raw.slice(0, 8)) {
    const { x, z, kind } = (entry ?? {}) as Partial<ReefPick>;
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x!) > 4000 || Math.abs(z!) > 4000 || !Number.isInteger(kind) || kind! < 0 || kind! >= REEF_KINDS) continue;
    out.push({ x: Math.round(x!), z: Math.round(z!), kind: kind! });
  }
  return out;
}

const near = (pick: ReefPick, x: number, z: number): boolean => Math.hypot(pick.x - x, pick.z - z) < SAME;

/** Kind somebody chose for the break around this spot, -1 = as nature made it. */
export const reefKind = (reefs: readonly ReefPick[] | undefined, x: number, z: number): number => reefs?.find((pick) => near(pick, x, z))?.kind ?? -1;

/** The list after a change; kind -1 brings back the natural reef. */
export function withReef(reefs: readonly ReefPick[], x: number, z: number, kind: number): ReefPick[] {
  const rest = reefs.filter((pick) => !near(pick, x, z));
  return kind < 0 ? rest : [...rest, { x: Math.round(x), z: Math.round(z), kind }];
}
