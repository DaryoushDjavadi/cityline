/** What is kept about the electricity of a city (no imports, so progressState.ts can use it without cycles). */
export interface PowerState {
  v: 1;
  /** Old cities were built before homes used this much: they keep a grid connection to the mainland for the difference. */
  gift: number;
  /** Energy in the batteries. */
  charge: number;
  /** Load that is switched off right now. */
  shed: number;
  /** Steps in a row in which it was not enough. */
  tight: number;
  order: number;
  sell: boolean;
  /** Emergency generators started by hand. */
  boost: { amount: number; until: number } | null;
  /** All the money made with power so far. */
  sold: number;
}

export type PowerCommand = { type: "power"; action: "sell"; on: boolean } | { type: "power"; action: "order"; order: number } | { type: "power"; action: "boost"; stars: number };

export function clonePower(raw: unknown): PowerState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const p = raw as Partial<PowerState>;
  const n = (value: unknown, max: number): number => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0);
  return {
    v: 1, gift: n(p.gift, 1e6), charge: n(p.charge, 1e7), shed: n(p.shed, 1e6), tight: n(p.tight, 1000) | 0,
    order: n(p.order, 2) | 0, sell: p.sell !== false,
    boost: p.boost && typeof p.boost === "object" ? { amount: n(p.boost.amount, 1e5), until: n(p.boost.until, 1e12) } : null,
    sold: n(p.sold, 1e12),
  };
}

/** Cities whose map just came from the server: what was counted of the power net is out of date. */
export const staleNets = new WeakSet<object>();
