/** Two or more players under water: what every diver tells the others, about ten times a second. */

/** Phases of the sea monster as numbers on the wire (0 = not there). */
export const MONSTER_PHASES = ["idle", "stalk", "telegraph", "lunge", "flee"] as const;
export type MonsterPhase = (typeof MONSTER_PHASES)[number];

export interface DiveMessage {
  /** Came up again. */
  gone?: true;
  /** Eyes of the diver and where they look: x, y, z, yaw, pitch. */
  p?: number[];
  /** The harpoon on its way: x, y, z. */
  s?: number[];
  /** The monster, from the one diver who leads it: phase, hits left, x, y, z, yaw, pitch. */
  m?: number[];
  /** Whom the monster is after. */
  t?: string;
  /** The shark after this diver: x, y, z, yaw. */
  h?: number[];
  /** Fish that were caught since the last message. */
  fish?: string[];
  /** Harpoon hits on the monster somebody else leads. */
  hit?: number;
  /** The monster has bitten this player. */
  bite?: string;
}

const numbers = (raw: unknown, count: number): number[] | undefined =>
  Array.isArray(raw) && raw.length === count && raw.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 100_000) ? (raw as number[]).slice() : undefined;

export function cleanDiveMessage(raw: unknown): DiveMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.gone === true) return { gone: true };
  const p = numbers(r.p, 5);
  if (!p) return null;
  const out: DiveMessage = { p };
  const s = numbers(r.s, 3);
  if (s) out.s = s;
  const m = numbers(r.m, 7);
  if (m && Number.isInteger(m[0]) && m[0]! > 0 && m[0]! < MONSTER_PHASES.length) out.m = m;
  if (out.m && typeof r.t === "string") out.t = r.t.slice(0, 64);
  const h = numbers(r.h, 4);
  if (h) out.h = h;
  if (Array.isArray(r.fish)) out.fish = r.fish.filter((key): key is string => typeof key === "string").slice(0, 6).map((key) => key.slice(0, 40));
  if (Number.isInteger(r.hit) && (r.hit as number) > 0) out.hit = Math.min(3, r.hit as number);
  if (typeof r.bite === "string") out.bite = r.bite.slice(0, 64);
  return out;
}
