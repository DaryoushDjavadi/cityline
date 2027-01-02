import { Zone, type CityState } from "./types.ts";

/**
 * All cells with this value, in order. The search itself runs natively and takes microseconds for the whole island,
 * so use it instead of a loop over every cell when only a few cells are wanted.
 */
export function cellsWith(layer: Uint8Array, value: number): number[] {
  const out: number[] = [];
  for (let index = layer.indexOf(value); index >= 0; index = layer.indexOf(value, index + 1)) out.push(index);
  return out;
}

/** All cells with any entry at all, in order. */
export function filledCells(layer: Uint8Array): number[] {
  const out: number[] = [];
  for (let index = 0; index < layer.length; index += 1) if (layer[index] !== 0) out.push(index);
  return out;
}

/** Cells with a built home. */
export function homeCells(city: CityState): number[] {
  return cellsWith(city.zones, Zone.Residential).filter((index) => city.levels[index]! > 0);
}
