/** 0.197: Tiered color classes & inline SVG icons for city cards on "Welche Stadt bauen wir?". */

export type StatTier = "danger" | "low" | "mid" | "high" | "rich";

export interface CityStatTiers {
  population: StatTier;
  funds: StatTier;
}

export function cityStatTiers(population: number, funds: number): CityStatTiers {
  const pop = Number.isFinite(population) ? population : 0;
  const cash = Number.isFinite(funds) ? funds : 0;

  const popTier: StatTier =
    pop >= 2000 ? "rich"
    : pop >= 500 ? "high"
    : pop >= 100 ? "mid"
    : "low";

  const fundsTier: StatTier =
    cash < 0 ? "danger"
    : cash >= 1_000_000 ? "rich"
    : cash >= 100_000 ? "mid"
    : "low";

  return { population: popTier, funds: fundsTier };
}

export const SVG_STAT_PEOPLE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="16.8" cy="9.5" r="2.4"/><path d="M15.8 14.3c2.1.4 3.8 1.9 4.4 4.7"/></svg>';
export const SVG_STAT_COIN = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2a3.6 3.6 0 1 0 0 5.6"/><path d="M8 10.8h4.5M8 13.2h4.5"/></svg>';
export const SVG_STAT_CLOCK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
