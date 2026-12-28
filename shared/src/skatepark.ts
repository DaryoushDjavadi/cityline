/** The skate park as a plot in the city: four by four cells, one level slab. */
import { cellCoords, cellIndex, cellToWorld, inBounds } from "./grid.ts";
import { cellsWith } from "./cells.ts";
import { SKATE_HALF, SKATE_PLANS, skateHeight, type SkatePiece } from "./skatePieces.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import { skateLevel } from "./terrain.ts";
import { ServiceKind, type CityState } from "./types.ts";

/** The sixteen cells around an anchor (one before, two behind it in each direction), null at the edge of the map. */
export function skateparkCells(city: CityState, anchor: number): number[] | null {
  const { x, y } = cellCoords(city, anchor);
  if (x < 1 || y < 1 || x > city.width - 3 || y > city.height - 3) return null;
  const out = [anchor];
  for (let dy = -1; dy <= 2; dy += 1) for (let dx = -1; dx <= 2; dx += 1) if (dx || dy) out.push(cellIndex(city, x + dx, y + dy));
  return out;
}

/** The anchor a cell of a skate park belongs to, or -1. */
export function skateparkAnchorOf(city: CityState, index: number): number {
  const kind = city.services[index];
  if (kind === ServiceKind.Skatepark) return index;
  if (kind !== ServiceKind.SkateparkPart) return -1;
  const { x, y } = cellCoords(city, index);
  for (let dy = -2; dy <= 1; dy += 1) {
    for (let dx = -2; dx <= 1; dx += 1) {
      if (!inBounds(city, x + dx, y + dy)) continue;
      const other = cellIndex(city, x + dx, y + dy);
      if (city.services[other] === ServiceKind.Skatepark) return other;
    }
  }
  return -1;
}

export interface SkateSite {
  cell: number;
  /** Middle of the slab and height of its surface. */
  x: number;
  y: number;
  z: number;
  pieces: SkatePiece[];
}

function groundRange(city: CityState, x: number, z: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = -SKATE_HALF; i <= SKATE_HALF; i += 5) {
    for (let j = -SKATE_HALF; j <= SKATE_HALF; j += 5) {
      const h = sampleLiveTerrainHeight(city, x + i, z + j);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
  }
  return [lo, hi];
}

export function skateSlope(city: CityState, anchor: number): number {
  const at = cellCoords(city, anchor);
  const w = cellToWorld(city, at.x, at.y);
  const [lo, hi] = groundRange(city, w.x + 5, w.z + 5);
  return hi - lo;
}

const known = new WeakMap<CityState, { revision: number; ground: number; parks: unknown; sites: Map<number, SkateSite> }>();

/** Where the slab lies. It is level and covers the highest ground below it. Asked for every step of a walker, so it is kept until something changes. */
export function skateSite(city: CityState, anchor: number): SkateSite {
  const ground = city.terrainDeltas?.rev ?? 0;
  const parks = city.progress?.skateparks;
  let kept = known.get(city);
  if (!kept || kept.revision !== city.revision || kept.ground !== ground || kept.parks !== parks) known.set(city, (kept = { revision: city.revision, ground, parks, sites: new Map() }));
  let site = kept.sites.get(anchor);
  if (!site) kept.sites.set(anchor, (site = findSite(city, anchor)));
  return site;
}

function findSite(city: CityState, anchor: number): SkateSite {
  const at = cellCoords(city, anchor);
  const w = cellToWorld(city, at.x, at.y);
  const x = w.x + 5;
  const z = w.z + 5;
  // Not built yet: the height the ground is going to be levelled to
  const ground = city.services[anchor] === ServiceKind.Skatepark ? groundRange(city, x, z)[1] : skateparkCells(city, anchor) ? skateLevel(city, anchor) : 0;
  return { cell: anchor, x, y: ground + 0.12, z, pieces: skatePieces(city, anchor) };
}

export const skatePieces = (city: CityState, anchor: number): SkatePiece[] => city.progress?.skateparks?.[anchor]?.pieces ?? SKATE_PLANS[0]!.pieces;

export const skateSites = (city: CityState): SkateSite[] => [...cellsWith(city.services, ServiceKind.Skatepark)].map((cell) => skateSite(city, cell));

export const onSlab = (site: SkateSite, x: number, z: number): boolean => Math.abs(x - site.x) <= SKATE_HALF && Math.abs(z - site.z) <= SKATE_HALF;

/** Surface height at a world position on the slab. */
export const siteHeight = (site: SkateSite, x: number, z: number): number => site.y + skateHeight(site.pieces, x - site.x, z - site.z);
