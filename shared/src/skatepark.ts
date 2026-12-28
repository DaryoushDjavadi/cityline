/** The skate park as a plot in the city: four by four cells, one level slab. */
import { cellCoords, cellIndex, cellToWorld, inBounds } from "./grid.ts";
import { cellsWith } from "./cells.ts";
import { NO_EXT, SKATE_PLANS, skateBounds, skateHeight, type SkateBounds, type SkateExt, type SkatePiece } from "./skatePieces.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import { skateAnchor, skateLevel } from "./terrain.ts";
import { ServiceKind, type CityState } from "./types.ts";

export const skateExt = (city: CityState, anchor: number): SkateExt => city.progress?.skateparks?.[anchor]?.ext ?? NO_EXT;

/** The sixteen cells around an anchor (one before, two behind it in each direction) and those added later, null at the edge of the map. */
export function skateparkCells(city: CityState, anchor: number, ext: SkateExt = skateExt(city, anchor)): number[] | null {
  const { x, y } = cellCoords(city, anchor);
  const [w, n, e, s] = ext;
  if (x < 1 + w || y < 1 + n || x > city.width - 3 - e || y > city.height - 3 - s) return null;
  const out = [anchor];
  for (let dy = -1 - n; dy <= 2 + s; dy += 1) for (let dx = -1 - w; dx <= 2 + e; dx += 1) if (dx || dy) out.push(cellIndex(city, x + dx, y + dy));
  return out;
}

/** The anchor a cell of a skate park belongs to, or -1. */
export function skateparkAnchorOf(city: CityState, index: number): number {
  const { x, y } = cellCoords(city, index);
  return inBounds(city, x, y) ? skateAnchor(city, x, y) : -1;
}

export interface SkateSite {
  cell: number;
  /** Middle of the first sixteen cells and height of the surface. */
  x: number;
  y: number;
  z: number;
  pieces: SkatePiece[];
  ext: SkateExt;
  /** Edges of the slab, counted from x and z. */
  bounds: SkateBounds;
}

function groundRange(city: CityState, x: number, z: number, b: SkateBounds): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = b.x0; i <= b.x1; i += 5) {
    for (let j = b.z0; j <= b.z1; j += 5) {
      const h = sampleLiveTerrainHeight(city, x + i, z + j);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
  }
  return [lo, hi];
}

export function skateSlope(city: CityState, anchor: number, ext = skateExt(city, anchor)): number {
  const at = cellCoords(city, anchor);
  const w = cellToWorld(city, at.x, at.y);
  const [lo, hi] = groundRange(city, w.x + 5, w.z + 5, skateBounds(ext));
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
  const ext = skateExt(city, anchor);
  const bounds = skateBounds(ext);
  // Not built yet: the height the ground is going to be levelled to
  const ground = city.services[anchor] === ServiceKind.Skatepark ? groundRange(city, x, z, bounds)[1] : skateparkCells(city, anchor) ? skateLevel(city, anchor) : 0;
  return { cell: anchor, x, y: ground + 0.12, z, pieces: skatePieces(city, anchor), ext, bounds };
}

export const skatePieces = (city: CityState, anchor: number): SkatePiece[] => city.progress?.skateparks?.[anchor]?.pieces ?? SKATE_PLANS[0]!.pieces;

export const skateSites = (city: CityState): SkateSite[] => [...cellsWith(city.services, ServiceKind.Skatepark)].map((cell) => skateSite(city, cell));

/** Metres from the slab, 0 on it. */
export const slabGap = ({ x: sx, z: sz, bounds: b }: SkateSite, x: number, z: number): number => Math.max(0, sx + b.x0 - x, x - sx - b.x1, sz + b.z0 - z, z - sz - b.z1);
export const onSlab = (site: SkateSite, x: number, z: number): boolean => slabGap(site, x, z) === 0;

/** Surface height at a world position on the slab. */
export const siteHeight = (site: SkateSite, x: number, z: number): number => site.y + skateHeight(site.pieces, x - site.x, z - site.z);
