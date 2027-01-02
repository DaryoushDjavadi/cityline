import { climateAt, streetActivityAt } from "./climate.ts";
import { isDirt, isRoad } from "./city.ts";
import { cellCoords } from "./grid.ts";
import { RAIL_TRAFFIC_RELIEF, railNetwork } from "./monorail.ts";
import type { CityState } from "./types.ts";

const QUERY_RADIUS = 6;

/** Traffic weight per road cell, summed up over the occupied buildings around it. */
export function computeTraffic(city: CityState): { load: Uint8Array; score: number } {
  const count = city.width * city.height;
  const load = new Uint8Array(count);
  const activity = streetActivityAt(climateAt(city.tick).hour);

  // Sums of all levels above and left of a corner: every square around a road is then four look-ups.
  const wide = city.width + 1;
  const sums = new Uint32Array(wide * (city.height + 1));
  for (let y = 0; y < city.height; y += 1) {
    let row = 0;
    for (let x = 0; x < city.width; x += 1) {
      row += city.levels[y * city.width + x]!;
      sums[(y + 1) * wide + x + 1] = sums[y * wide + x + 1]! + row;
    }
  }
  // A working monorail station takes cars off the streets around it.
  const relief = railNetwork(city).relief;
  let total = 0;
  let roads = 0;
  for (let index = 0; index < count; index += 1) {
    if (!isRoad(city, index) || isDirt(city, index)) continue;
    const { x, y } = cellCoords(city, index);
    const x0 = Math.max(0, x - QUERY_RADIUS);
    const y0 = Math.max(0, y - QUERY_RADIUS);
    const x1 = Math.min(city.width, x + QUERY_RADIUS);
    const y1 = Math.min(city.height, y + QUERY_RADIUS);
    const weight = sums[y1 * wide + x1]! - sums[y0 * wide + x1]! - sums[y1 * wide + x0]! + sums[y0 * wide + x0]!;
    const value = Math.min(255, Math.round(weight * (0.28 + activity * 1.05) * (relief[index] === 1 ? RAIL_TRAFFIC_RELIEF : 1)));
    load[index] = value;
    total += value;
    roads += 1;
  }

  const score = roads === 0 ? 0 : Math.max(0, Math.min(100, Math.round(total / roads / 1.6)));
  return { load, score };
}
