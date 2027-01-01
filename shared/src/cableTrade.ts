/** Guests and money of a wakeboard cable park. */
import type { BoatRoute } from "./boatRoutes.ts";
import { cableCarriers } from "./cablePark.ts";
import { populationOf } from "./progress.ts";
import type { CityState } from "./types.ts";

export interface CableTrade { visitors: number; income: number; upkeep: number; fair: number; waiting: number; riding: number }

/** What a visit is worth: obstacles attract guests, a ticket that is too dear keeps them away. */
export function cableTrade(city: CityState, route: BoatRoute): CableTrade {
  const pieces = route.pieces.length / 4;
  const price = route.cable?.price ?? 0;
  const fair = 14 + Math.min(12, pieces) * 1.5;
  const pull = (0.7 + Math.min(12, pieces) * 0.06) * Math.max(0, Math.min(1.25, 1.55 - (price / fair) * 0.6));
  const carriers = cableCarriers(route.points);
  const visitors = Math.round(Math.min(carriers * 3, 4 + populationOf(city) / 90) * pull);
  const upkeep = Math.round(10 + carriers * 1.5);
  return { visitors, income: Math.round(visitors * price * 0.4), upkeep, fair, waiting: Math.min(7, Math.round(visitors / 4)), riding: Math.min(carriers - 1, Math.round(visitors / 2.5)) };
}

export function cableIncome(city: CityState): number {
  let sum = 0;
  for (const route of city.progress?.routes ?? []) if (route.cable) {
    const trade = cableTrade(city, route);
    sum += trade.income - trade.upkeep;
  }
  return sum;
}
