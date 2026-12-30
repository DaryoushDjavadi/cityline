/** Petrol for the players' cars: what it costs the city, the first station as a present, and the way to the next one. */
import { canPlace, isRoad } from "./city.ts";
import { cellCoords, cellToWorld } from "./grid.ts";
import { PRICE_TIERS, retailPriceTier } from "./politics.ts";
import { cellSlope } from "./ski.ts";
import { ServiceKind, Zone, type CityState } from "./types.ts";

export const TANK_LITRES = 60;
/** World units one gets with a full tank, once across the island and back. */
export const TANK_RANGE = 4500;
/** From here on the lamp is on and the next station is shown. */
export const TANK_LOW = 0.2;
export const CANISTER_LITRES = 10;
export const TOW_COST = 150;
/** Streets a city needs before somebody opens a station there. */
const GIFT_ROADS = 12;

const litrePrice = (city: CityState, cell: number): number => {
  const tier = city.services[cell] === ServiceKind.GasStation ? retailPriceTier(city, cell) : "normal";
  return Number(PRICE_TIERS[tier].fuelPriceText.replace(",", ".").replace(/[^\d.]/g, "")) || 1.85;
};

/** Euros for the city. The till being empty never leaves anybody at the roadside: then it is on the house. */
export function fuelCost(city: CityState, act: "pump" | "tow", cell: number, litres: number): number {
  const euros = Math.round(litrePrice(city, cell) * Math.max(0, Math.min(TANK_LITRES, litres))) + (act === "tow" ? TOW_COST : 0);
  return Math.max(0, Math.min(euros, Math.floor(city.funds)));
}

const stamps = new WeakMap<CityState, { revision: number; list: number[] }>();
export function gasStations(city: CityState): readonly number[] {
  const known = stamps.get(city);
  if (known?.revision === city.revision) return known.list;
  const list: number[] = [];
  city.services.forEach((kind, cell) => { if (kind === ServiceKind.GasStation) list.push(cell); });
  stamps.set(city, { revision: city.revision, list });
  return list;
}

export function nextStation(city: CityState, x: number, z: number): { cell: number; x: number; z: number; far: number } | null {
  let best: { cell: number; x: number; z: number; far: number } | null = null;
  for (const cell of gasStations(city)) {
    const at = cellCoords(city, cell);
    const spot = cellToWorld(city, at.x, at.y);
    const far = Math.hypot(spot.x - x, spot.z - z);
    if (!best || far < best.far) best = { cell, ...spot, far };
  }
  return best;
}

/** Where the present goes: free ground at a road, near the middle of the streets. -1 = nowhere, or too early. */
export function giftSpot(city: CityState): number {
  const roads: number[] = [];
  for (let cell = 0; cell < city.roads.length; cell += 1) if (isRoad(city, cell)) roads.push(cell);
  if (roads.length < GIFT_ROADS) return -1;
  const middle = roads.map((cell) => cellCoords(city, cell)).reduce((sum, at) => ({ x: sum.x + at.x / roads.length, y: sum.y + at.y / roads.length }), { x: 0, y: 0 });
  const tried = new Set<number>();
  let best = -1;
  let worth = Infinity;
  for (const road of roads) for (const cell of [road - 1, road + 1, road - city.width, road + city.width]) {
    if (cell < 0 || cell >= city.roads.length || tried.has(cell)) continue;
    tried.add(cell);
    if (city.zones[cell] !== Zone.None || city.levels[cell]! > 0 || !canPlace(city, cell, "service", { kind: ServiceKind.GasStation })) continue;
    const at = cellCoords(city, cell);
    const score = Math.hypot(at.x - middle.x, at.y - middle.y) + Math.hypot(cellSlope(city, cell).gx, cellSlope(city, cell).gz) * 20;
    if (score < worth) [worth, best] = [score, cell];
  }
  return best;
}
