import { climateAt, streetActivityAt } from "./climate.ts";
import { isDirt, isRoad } from "./city.ts";
import { cellCoords } from "./grid.ts";
import { RAIL_TRAFFIC_RELIEF, railNetwork } from "./monorail.ts";
import { Quadtree } from "./quadtree.ts";
import type { CityState } from "./types.ts";

const QUERY_RADIUS = 6;

/** Traffic weight per road cell, gathered through a quadtree of occupied buildings. */
export function computeTraffic(city: CityState): { load: Uint8Array; score: number } {
  const count = city.width * city.height;
  const load = new Uint8Array(count);
  const tree = new Quadtree({ x: 0, y: 0, w: city.width, h: city.height });
  const activity = streetActivityAt(climateAt(city.tick).hour);

  for (let index = 0; index < count; index += 1) {
    if (city.levels[index] <= 0) continue;
    const { x, y } = cellCoords(city, index);
    tree.insert({ x, y, weight: city.levels[index] });
  }

  const nearby: { x: number; y: number; weight: number }[] = [];
  // A working monorail station takes cars off the streets around it.
  const relief = railNetwork(city).relief;
  let total = 0;
  let roads = 0;
  for (let index = 0; index < count; index += 1) {
    if (!isRoad(city, index) || isDirt(city, index)) continue;
    const { x, y } = cellCoords(city, index);
    nearby.length = 0;
    tree.query({ x: x - QUERY_RADIUS, y: y - QUERY_RADIUS, w: QUERY_RADIUS * 2, h: QUERY_RADIUS * 2 }, nearby);
    let weight = 0;
    for (const building of nearby) weight += building.weight;
    const value = Math.min(255, Math.round(weight * (0.28 + activity * 1.05) * (relief[index] === 1 ? RAIL_TRAFFIC_RELIEF : 1)));
    load[index] = value;
    total += value;
    roads += 1;
  }

  const score = roads === 0 ? 0 : Math.max(0, Math.min(100, Math.round(total / roads / 1.6)));
  return { load, score };
}
