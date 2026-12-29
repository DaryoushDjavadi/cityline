/** Calls for fire brigade, ambulance and police: how the save keeps them (no imports from the city, so that no cycle arises). */
export const CALL_KINDS = ["fire", "rescue", "thief"] as const;
export type CallKind = (typeof CALL_KINDS)[number];

export interface CityCall {
  id: number;
  kind: CallKind;
  /** The burning building, or the road cell where somebody waits or the thief drives off. */
  cell: number;
  from: number;
  until: number;
  /** Fire: how strongly it burns, 100 … 0. */
  left: number;
  /** A player asked for it to practise: nothing can break. */
  drill?: true;
}
/** How the last one ended: a player, the crew of the city, or nobody helped. */
export interface CallEnd { id: number; kind: CallKind; how: "player" | "crew" | "lost"; cell: number; pay: number }
export interface CallBoard { next: number; list: CityCall[]; last?: CallEnd }

export type CallOp =
  | { act: "start"; kind: CallKind }
  /** Water on the fire. */
  | { act: "hose"; id: number; amount: number }
  /** Somebody is on it: it does not run out meanwhile. */
  | { act: "busy"; id: number }
  /** Patient delivered, thief stopped. */
  | { act: "done"; id: number };

export const CALLS_MAX = 3;
export const HOSE_MAX = 14;

const isKind = (raw: unknown): raw is CallKind => CALL_KINDS.includes(raw as CallKind);
const isWhole = (raw: unknown): raw is number => typeof raw === "number" && Number.isInteger(raw) && raw >= 0;

export function cleanCalls(raw: unknown): CallBoard | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { next, list, last } = raw as Partial<CallBoard>;
  const end = last as CallEnd | undefined;
  return {
    next: isWhole(next) ? next : 0,
    list: (Array.isArray(list) ? list : []).filter((c): c is CityCall => !!c && isKind(c.kind) && isWhole(c.id) && isWhole(c.cell) && isWhole(c.from) && isWhole(c.until) && Number.isFinite(c.left))
      .slice(0, CALLS_MAX).map((c) => ({ id: c.id, kind: c.kind, cell: c.cell, from: c.from, until: c.until, left: Math.max(0, Math.min(100, c.left)), ...(c.drill === true ? { drill: true as const } : {}) })),
    ...(end && isWhole(end.id) && isKind(end.kind) && isWhole(end.cell) && Number.isFinite(end.pay) && (end.how === "player" || end.how === "crew" || end.how === "lost") ? { last: { id: end.id, kind: end.kind, how: end.how, cell: end.cell, pay: end.pay } } : {}),
  };
}

export function parseCallOp(raw: unknown): CallOp | null {
  if (!raw || typeof raw !== "object") return null;
  const { act, kind, id, amount } = raw as Record<string, unknown>;
  if (act === "start") return isKind(kind) ? { act, kind } : null;
  if (!isWhole(id)) return null;
  if (act === "done" || act === "busy") return { act, id };
  return act === "hose" && typeof amount === "number" && amount > 0 && amount <= HOSE_MAX ? { act, id, amount } : null;
}
