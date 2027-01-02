/** An island as it looks from far away: a coarse grid of ground, woods and houses, small enough to send along. */
import { computeVertexHeights, isBeach, natureCluster, snowLineOf } from "./terrain.ts";
import type { BiomeId, CityState } from "./types.ts";
import { isWater } from "./city.ts";

/** Cells of the grid in each direction. */
export const ISLE_GRID = 28;
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

export interface IsleOutline {
  biome: BiomeId;
  /** Width of the whole map in cells. */
  size: number;
  /** Height of the highest place in metres. */
  top: number;
  /** One letter per cell: . water, s sand, g grass, f woods, w snow, t town. */
  ground: string;
  /** One digit in base 36 per cell, 0 = sea level, z = `top`. */
  high: string;
}

export function isleOutline(city: CityState): IsleOutline {
  const { width, height } = city;
  const heights = computeVertexHeights(city);
  const snow = snowLineOf(city.gen);
  const seed = city.gen?.seed ?? 1;
  const woods = (city.gen?.forest ?? 50) / 100;
  const tall: number[] = [];
  let ground = "";
  for (let gy = 0; gy < ISLE_GRID; gy += 1) for (let gx = 0; gx < ISLE_GRID; gx += 1) {
    const [x0, x1] = [Math.floor((gx * width) / ISLE_GRID), Math.max(Math.floor((gx * width) / ISLE_GRID) + 1, Math.floor(((gx + 1) * width) / ISLE_GRID))];
    const [y0, y1] = [Math.floor((gy * height) / ISLE_GRID), Math.max(Math.floor((gy * height) / ISLE_GRID) + 1, Math.floor(((gy + 1) * height) / ISLE_GRID))];
    let all = 0, land = 0, sand = 0, houses = 0, sum = 0, most = 0, grove = 0;
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
      const i = y * width + x;
      all += 1;
      if (isWater(city, i)) continue;
      land += 1;
      if (isBeach(city, i)) sand += 1;
      if (city.levels[i]! > 0 || city.services[i]! > 0) houses += 1;
      const h = heights[y * (width + 1) + x]!;
      sum += h;
      most = Math.max(most, h);
      grove += natureCluster(x, y, seed);
    }
    if (land * 2 < all || land === 0) {
      ground += ".";
      tall.push(0);
      continue;
    }
    // Peaks stay peaks
    const h = Math.max(0, (sum / land) * 0.5 + most * 0.5);
    tall.push(h);
    ground += houses > land * 0.16 ? "t" : h > snow ? "w" : sand * 2 > land ? "s" : (grove / land) * woods > 0.27 ? "f" : "g";
  }
  const top = Math.max(1, ...tall);
  return { biome: city.gen?.biome ?? "temperate", size: width, top: Math.round(top), ground, high: tall.map((h) => DIGITS[Math.round((h / top) * 35)]).join("") };
}

export const isleHeight = (isle: IsleOutline, i: number): number => (Math.max(0, DIGITS.indexOf(isle.high[i] ?? "0")) / 35) * isle.top;

/** Only what really is an outline comes into the picture. */
export function cleanIsle(value: unknown): IsleOutline | null {
  if (!value || typeof value !== "object") return null;
  const { biome, size, top, ground, high } = value as Record<string, unknown>;
  const cells = ISLE_GRID * ISLE_GRID;
  if (typeof ground !== "string" || typeof high !== "string" || ground.length !== cells || high.length !== cells || !/^[.sgfwt]+$/.test(ground) || !/^[0-9a-z]+$/.test(high)) return null;
  if (typeof size !== "number" || !(size >= 16 && size <= 512) || typeof top !== "number" || !(top >= 1 && top <= 400)) return null;
  const known: readonly BiomeId[] = ["temperate", "alpine", "tropical", "arid", "archipelago"];
  return { biome: known.find((id) => id === biome) ?? "temperate", size, top, ground, high };
}
