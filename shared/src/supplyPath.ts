import type { CityState } from "./types.ts";
import { POWER_BIT, ServiceKind, WATER_BIT, Zone } from "./types.ts";
import { canPlace, isLine, isRoad } from "./city.ts";
import { cellCoords, cellIndex, inBounds } from "./grid.ts";

const FAR = 40;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const AROUND = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Where power and water could come from: the bits any building of the town already has. */
function townHas(city: CityState): number {
  let has = 0;
  for (let index = 0; index < city.utility.length && has !== (POWER_BIT | WATER_BIT); index += 1) {
    if (city.levels[index]! > 0 || city.services[index] !== ServiceKind.None) has |= city.utility[index]!;
  }
  return has & (POWER_BIT | WATER_BIT);
}

/**
 * The shortest line that brings a building what it lacks: cells still to be built, from the building
 * outwards. Empty land first, a street costs a detour. Null when nothing is missing, there is nothing
 * to connect to, or the way is too long.
 */
export function supplyPath(city: CityState, building: number): number[] | null {
  const need = ~city.utility[building]! & townHas(city);
  if (need === 0) return null;
  const spot = cellCoords(city, building);
  const cost = new Map<number, number>();
  const from = new Map<number, number>();
  const rings: number[][] = [];
  const offer = (index: number, at: number, prev: number): void => {
    const live = isLine(city, index);
    if (!live && !canPlace(city, index, "line")) return;
    const sum = at + (live ? 0 : isRoad(city, index) ? 2 : 1);
    if (sum > FAR || sum >= (cost.get(index) ?? Infinity)) return;
    cost.set(index, sum);
    from.set(index, prev);
    (rings[sum] ??= []).push(index);
  };
  const near = (x: number, y: number, steps: readonly (readonly [number, number])[], visit: (index: number) => void): void => {
    for (const [dx, dy] of steps) if (inBounds(city, x + dx, y + dy)) visit(cellIndex(city, x + dx, y + dy));
  };
  const gives = (index: number): boolean =>
    index !== building && (city.utility[index]! & need) === need && ((city.levels[index]! > 0 && city.zones[index] !== Zone.None) || city.services[index] !== ServiceKind.None);
  near(spot.x, spot.y, AROUND, (index) => offer(index, 0, -1));
  for (let at = 0; at <= FAR; at += 1) {
    const ring = rings[at];
    for (let i = 0; ring && i < ring.length; i += 1) {
      const index = ring[i]!;
      if (cost.get(index) !== at) continue;
      const { x, y } = cellCoords(city, index);
      let there = isLine(city, index) && (city.utility[index]! & need) === need;
      near(x, y, AROUND, (next) => (there ||= gives(next)));
      if (there) {
        const path: number[] = [];
        for (let cell = index; cell >= 0; cell = from.get(cell)!) if (!isLine(city, cell)) path.push(cell);
        return path.length > 0 ? path.reverse() : null;
      }
      near(x, y, SIDES, (next) => offer(next, at, index));
    }
  }
  return null;
}

/** The first house, shop or workshop without power or water that a line could help. */
export function darkBuilding(city: CityState): { cell: number; path: number[] } | null {
  for (let cell = 0; cell < city.levels.length; cell += 1) {
    if (city.levels[cell] === 0 || city.zones[cell] === Zone.None || (city.utility[cell]! & 3) === 3) continue;
    const path = supplyPath(city, cell);
    if (path) return { cell, path };
  }
  return null;
}
