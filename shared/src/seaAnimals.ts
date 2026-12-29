/** Dolphins, whales and manatees around the island. Where they are follows from the city and the clock alone, so everybody in a room sees the same. */
import { oceanMask } from "./terrain.ts";
import type { CityState } from "./types.ts";

export type SeaAnimalKind = "dolphin" | "whale" | "manatee";
export const SEA_ANIMALS: readonly SeaAnimalKind[] = ["dolphin", "whale", "manatee"];
/** City money for the first photo of a kind, and for one more on a later day. */
export const PHOTO_PRICE: Record<SeaAnimalKind, readonly [first: number, again: number]> = { dolphin: [1500, 300], whale: [3000, 600], manatee: [1200, 250] };
/** Ticks until the newspaper pays for the same kind again. */
export const PHOTO_EVERY = 600;

export interface AnimalSpot { x: number; z: number; /** Free water around the middle, in metres. */ room: number }

const hash = (n: number): number => {
  let h = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
export { hash as animalHash };

/** Quiet places in rivers and lagoons for the manatees, spread over the island. */
export function manateeSpots(city: CityState, open: ArrayLike<number>, limit = 4): AnimalSpot[] {
  const { width: w, height: h, terrain } = city;
  const sea = oceanMask(city);
  const wet = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && terrain[y * w + x] === 1;
  const found: { x: number; y: number; room: number; rank: number }[] = [];
  for (let y = 2; y < h - 2; y += 1) for (let x = 2; x < w - 2; x += 1) {
    const i = y * w + x;
    if (terrain[i] !== 1 || !sea[i] || open[i]! > 0.15) continue;
    let near = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (wet(x + dx, y + dy)) near += 1;
    if (near < 3) continue;
    found.push({ x, y, room: near === 9 ? 9 : 3.2, rank: hash(i * 7 + 13) + (near === 9 ? 0 : 0.35) });
  }
  found.sort((a, b) => a.rank - b.rank);
  const taken: typeof found = [];
  for (const spot of found) {
    if (taken.length >= limit) break;
    if (taken.every((t) => Math.hypot(t.x - spot.x, t.y - spot.y) > 11)) taken.push(spot);
  }
  return taken.map(({ x, y, room }) => ({ x: (x - w / 2 + 0.5) * 10, z: (y - h / 2 + 0.5) * 10, room }));
}

export interface AnimalPhotos { [kind: string]: { n: number; tick: number } }

/** What a photo is worth right now. */
export function photoValue(photos: AnimalPhotos | undefined, kind: SeaAnimalKind, tick: number): number {
  const known = photos?.[kind];
  if (!known) return PHOTO_PRICE[kind][0];
  return tick - known.tick >= PHOTO_EVERY || tick < known.tick ? PHOTO_PRICE[kind][1] : 0;
}
