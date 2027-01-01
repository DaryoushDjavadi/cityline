import { CELL_SIZE, ROAD_FLAG, cellIndex, inBounds } from "./grid.ts";
import { fbm } from "./noise.ts";
import { ensureBeaches, SCULPT_CLEARED, SCULPT_RECLAIMED, SCULPT_SHAPED, TERRAIN_LAND, TERRAIN_WATER, vertexHeight, withStillTerrain } from "./terrain.ts";
import { ServiceKind, Zone, cloneRunSnow, cleanClearedCells, type CityState, type TerrainBrushMode, type TerrainDeltaMap, type TerrainMaterialId } from "./types.ts";

/** Sub-cells per tile edge (2 => 2x2 sub-cells per tile, (w*2+1)*(h*2+1) sub-vertices). */
export const TERRAIN_SUB_DIV = 2;
/** Tiles per chunk edge (8 => 8x8 tiles per chunk). */
export const TERRAIN_CHUNK_TILES = 16;
/** Quantization step for stored height deltas in world units (1/20 unit = 0.05). */
export const TERRAIN_DELTA_STEP = 0.05;
/** Water surface Y level in world units (matches CityRenderer sea plane). */
export const TERRAIN_WATER_LEVEL = -0.14;
/** Min/max height delta relative to base terrain. */
export const TERRAIN_DELTA_MIN = -3.4;
export const TERRAIN_DELTA_MAX = 160.0;
/** Smoothing and terraces may also cut deep into a mountain that was there from the start. */
export const TERRAIN_DELTA_DEEPEST = -230;
/** Min/max absolute world terrain height. */
export const TERRAIN_HEIGHT_MIN = -1.25;
export const TERRAIN_HEIGHT_MAX = 240.0;
/** Widest brush in tiles. Brushes wider than MOUNTAIN_BRUSH pile up a whole mountain with ridges. */
export const TERRAIN_BRUSH_MAX = 18;
const MOUNTAIN_BRUSH = 6;
/** Angle-of-repose max height difference between adjacent sub-vertices (5 world units apart). */
const MAX_SLOPE_STEP = 1.35;
/** The same for mountains: steep flanks up to about 50 degrees. */
const MOUNTAIN_SLOPE_STEP = 6;
/** Height of one step of the terrace brush. */
const TERRACE_STEP = 6;
/** Brushes that make land out of water, in lakes and far out in the open sea. */
const FILLERS: ReadonlySet<TerrainBrushMode> = new Set<TerrainBrushMode>(["raise", "peak", "ridge", "flatten"]);
/** Piled up this far above the bottom a water cell becomes land; dug down this far it is water again. */
const LAND_FROM = 0.3;
const WATER_FROM = -0.3;
/** Brushes that shape mountains: steep flanks allowed in every size, the ground keeps its natural look. */
const SHAPERS: ReadonlySet<TerrainBrushMode> = new Set<TerrainBrushMode>(["peak", "ridge", "terrace", "smooth"]);

export interface TerrainBrushOp {
  /** Tile-space float X in [0..width] */
  tx: number;
  /** Tile-space float Z in [0..height] */
  tz: number;
  /** Brush radius in tiles (e.g. 1.0..4.0) */
  radius: number;
  mode: TerrainBrushMode;
  /** Optional strength multiplier (default 1.0) */
  strength?: number;
  /** Target height for "flatten" mode, height where the stroke began for "ridge" */
  targetY?: number;
  /** Painted material for "paint" mode (1=Gras, 2=Erde, 3=Sand, 4=Fels) */
  material?: TerrainMaterialId;
  /** Whether to run natural angle-of-repose slumping (default true) */
  slump?: boolean;
}

export interface TerrainBrushResult {
  changed: boolean;
  /** Chunk indices (cy * chunksX + cx) that need geometry rebuild */
  changedChunks: number[];
  /** Total earth volume moved (positive when raising/lowering) */
  movedVolume: number;
}

export function subGridCols(city: CityState): number {
  return city.width * TERRAIN_SUB_DIV + 1;
}

export function subGridRows(city: CityState): number {
  return city.height * TERRAIN_SUB_DIV + 1;
}

export function subVertexIndex(city: CityState, sx: number, sy: number): number {
  return sy * (city.width * TERRAIN_SUB_DIV + 1) + sx;
}

export function chunkGridSize(city: CityState): { chunksX: number; chunksY: number } {
  return {
    chunksX: Math.ceil(city.width / TERRAIN_CHUNK_TILES),
    chunksY: Math.ceil(city.height / TERRAIN_CHUNK_TILES),
  };
}

export function ensureTerrainDeltas(city: CityState): TerrainDeltaMap {
  if (!city.terrainDeltas) {
    city.terrainDeltas = { h: {}, rev: 0 };
  }
  if (!city.terrainDeltas.h || typeof city.terrainDeltas.h !== "object") {
    city.terrainDeltas.h = {};
  }
  if (typeof city.terrainDeltas.rev !== "number" || !Number.isFinite(city.terrainDeltas.rev)) {
    city.terrainDeltas.rev = 0;
  }
  return city.terrainDeltas;
}

let editedIn: object | null = null;
let editedRev = -1;
/**
 * Was the ground of this city reshaped anywhere? Asked for every single height, so the answer is kept: looking into the
 * list of edits makes the browser walk through all of them, and a mountain has thousands.
 */
export function hasTerrainEdits(city: CityState): boolean {
  const d = city.terrainDeltas;
  if (!d) return false;
  if (d.s) return true;
  if (!d.h) return false;
  if (d.h === editedIn && d.rev === editedRev) return true;
  // Only a yes is kept: an empty list costs nothing to look at
  for (const _ in d.h) {
    editedIn = d.h;
    editedRev = d.rev;
    return true;
  }
  return false;
}

const clearedOf = new WeakMap<TerrainDeltaMap, { text: string; bits: Uint8Array }>();
function clearedBits(d: TerrainDeltaMap | undefined): Uint8Array | null {
  if (!d?.c) return null;
  const known = clearedOf.get(d);
  if (known?.text === d.c) return known.bits;
  const bits = Uint8Array.from(atob(d.c), (ch) => ch.charCodeAt(0));
  clearedOf.set(d, { text: d.c, bits });
  return bits;
}

/** Did somebody take the trees, rocks and bushes off this cell? */
export function isCellCleared(city: CityState, index: number): boolean {
  const bits = clearedBits(city.terrainDeltas);
  return bits !== null && ((bits[index >> 3] ?? 0) & (1 << (index & 7))) !== 0;
}

export function clearedCells(city: CityState): number[] {
  const bits = clearedBits(city.terrainDeltas);
  const out: number[] = [];
  if (bits) for (let i = 0; i < bits.length; i += 1) if (bits[i]) for (let b = 0; b < 8; b += 1) if (bits[i]! & (1 << b)) out.push(i * 8 + b);
  return out;
}

/** Cells whose middle lies under the brush. */
export function cellsUnderBrush(city: CityState, tx: number, tz: number, radius: number): number[] {
  const out: number[] = [];
  for (let y = Math.max(0, Math.floor(tz - radius)); y <= Math.min(city.height - 1, Math.ceil(tz + radius)); y += 1) {
    for (let x = Math.max(0, Math.floor(tx - radius)); x <= Math.min(city.width - 1, Math.ceil(tx + radius)); x += 1) {
      if (Math.hypot(x + 0.5 - tx, y + 0.5 - tz) <= radius) out.push(cellIndex(city, x, y));
    }
  }
  return out;
}

/** Takes trees, rocks and bushes away or lets them grow back. The ground itself stays as it is. */
function brushPlants(city: CityState, op: TerrainBrushOp): TerrainBrushResult {
  const deltas = ensureTerrainDeltas(city);
  const size = Math.ceil((city.width * city.height) / 8);
  const bits = new Uint8Array(size);
  bits.set((clearedBits(deltas) ?? bits).subarray(0, size));
  const chunks = new Set<number>();
  const { chunksX } = chunkGridSize(city);
  for (const cell of cellsUnderBrush(city, op.tx, op.tz, Math.max(0.75, Math.min(TERRAIN_BRUSH_MAX, op.radius)))) {
    const bit = 1 << (cell & 7);
    const bare = (bits[cell >> 3]! & bit) !== 0;
    if (bare === (op.mode === "clear")) continue;
    bits[cell >> 3]! ^= bit;
    chunks.add(Math.floor(Math.floor(cell / city.width) / TERRAIN_CHUNK_TILES) * chunksX + Math.floor((cell % city.width) / TERRAIN_CHUNK_TILES));
  }
  if (chunks.size === 0) return { changed: false, changedChunks: [], movedVolume: 0 };
  if (bits.some((byte) => byte !== 0)) {
    let text = "";
    for (const byte of bits) text += String.fromCharCode(byte);
    deltas.c = btoa(text);
    clearedOf.set(deltas, { text: deltas.c, bits });
  } else delete deltas.c;
  deltas.rev = ((deltas.rev + 1) >>> 0) || 1;
  return { changed: true, changedChunks: [...chunks], movedVolume: 0 };
}

export function cloneTerrainDeltas(raw: TerrainDeltaMap | undefined): TerrainDeltaMap | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const h: Record<string, number> = {};
  let hasAny = false;
  if (raw.h && typeof raw.h === "object") {
    for (const [k, v] of Object.entries(raw.h)) {
      if (typeof v === "number" && Number.isFinite(v) && v !== 0) {
        h[k] = Math.max(TERRAIN_DELTA_DEEPEST / TERRAIN_DELTA_STEP, Math.min(TERRAIN_DELTA_MAX / TERRAIN_DELTA_STEP, Math.round(v)));
        hasAny = true;
      }
    }
  }
  let m: Record<string, TerrainMaterialId> | undefined;
  if (raw.m && typeof raw.m === "object") {
    for (const [k, v] of Object.entries(raw.m)) {
      if (v === 1 || v === 2 || v === 3 || v === 4 || v === 5) {
        if (!m) m = {};
        m[k] = v;
        hasAny = true;
      }
    }
  }
  const s = cloneRunSnow(raw.s);
  const rev = typeof raw.rev === "number" && Number.isFinite(raw.rev) ? (raw.rev >>> 0) : 0;
  const c = cleanClearedCells(raw.c);
  if (!hasAny && !s && !c && rev === 0) return undefined;
  return { h, ...(m ? { m } : {}), ...(s ? { s } : {}), ...(c ? { c } : {}), rev };
}

/** True if tile (x, y) holds a structure (road, building, service, rail) whose footprint must not float. */
export function isTileTerrainProtected(city: CityState, x: number, y: number): boolean {
  if (!inBounds(city, x, y)) return true;
  const i = cellIndex(city, x, y);
  if ((city.roads[i] & ROAD_FLAG) !== 0) return true;
  if (city.levels[i] > 0) return true;
  if ((city.rail[i] ?? 0) !== 0) return true;
  const s = city.services[i];
  if (s !== ServiceKind.None && s !== ServiceKind.Lamp) return true;
  return false;
}

/**
 * Protection factor at sub-vertex (sx, sy):
 * 1.0 = locked (directly on or touching an occupied building/road/rail/park/harbor/airport tile or map border)
 * 0.55 = feathered shoulder ring (1 sub-cell away from occupied tile)
 * 0.0 = freely editable
 */
export function subVertexProtection(city: CityState, sx: number, sy: number): number {
  const sCols = subGridCols(city);
  const sRows = subGridRows(city);
  if (sx <= 1 || sy <= 1 || sx >= sCols - 2 || sy >= sRows - 2) return 1;

  // Tiles directly touching sub-vertex (sx, sy)
  const txMin = Math.floor((sx - 1) / TERRAIN_SUB_DIV);
  const txMax = Math.floor(sx / TERRAIN_SUB_DIV);
  const tyMin = Math.floor((sy - 1) / TERRAIN_SUB_DIV);
  const tyMax = Math.floor(sy / TERRAIN_SUB_DIV);
  for (let ty = tyMin; ty <= tyMax; ty += 1) {
    for (let tx = txMin; tx <= txMax; tx += 1) {
      if (isTileTerrainProtected(city, tx, ty)) return 1;
    }
  }

  // Feather ring: 1 sub-cell around protected tiles
  const fxMin = Math.floor((sx - 2) / TERRAIN_SUB_DIV);
  const fxMax = Math.floor((sx + 1) / TERRAIN_SUB_DIV);
  const fyMin = Math.floor((sy - 2) / TERRAIN_SUB_DIV);
  const fyMax = Math.floor((sy + 1) / TERRAIN_SUB_DIV);
  for (let ty = fyMin; ty <= fyMax; ty += 1) {
    for (let tx = fxMin; tx <= fxMax; tx += 1) {
      if (inBounds(city, tx, ty) && isTileTerrainProtected(city, tx, ty)) return 0.55;
    }
  }
  return 0;
}

/** Base (unedited) height at sub-vertex (sx, sy) via exact bilinear interpolation of tile corner vertexHeight(). */
export function baseSubVertexHeight(city: CityState, sx: number, sy: number): number {
  const vx0 = Math.max(0, Math.min(city.width, Math.floor(sx / TERRAIN_SUB_DIV)));
  const vy0 = Math.max(0, Math.min(city.height, Math.floor(sy / TERRAIN_SUB_DIV)));
  const vx1 = Math.min(city.width, vx0 + 1);
  const vy1 = Math.min(city.height, vy0 + 1);
  const fx = (sx / TERRAIN_SUB_DIV) - vx0;
  const fy = (sy / TERRAIN_SUB_DIV) - vy0;
  if (fx === 0 && fy === 0) return vertexHeight(city, vx0, vy0);
  const h00 = vertexHeight(city, vx0, vy0);
  const h10 = vertexHeight(city, vx1, vy0);
  const h01 = vertexHeight(city, vx0, vy1);
  const h11 = vertexHeight(city, vx1, vy1);
  const top = h00 + (h10 - h00) * fx;
  const bot = h01 + (h11 - h01) * fx;
  return top + (bot - top) * fy;
}

/** Height delta in world units at sub-vertex (sx, sy). */
export function subVertexDelta(city: CityState, sx: number, sy: number): number {
  const map = city.terrainDeltas?.h;
  if (!map) return 0;
  const q = map[String(subVertexIndex(city, sx, sy))];
  return typeof q === "number" ? q * TERRAIN_DELTA_STEP : 0;
}

/** Snow piled up for ski runs at sub-vertex (sx, sy), in world units (piste.ts). */
export function subVertexSnow(city: CityState, sx: number, sy: number): number {
  const map = city.terrainDeltas?.s;
  if (!map) return 0;
  const q = map[subVertexIndex(city, sx, sy)];
  return typeof q === "number" ? q * TERRAIN_DELTA_STEP : 0;
}

/** Sculpted ground at sub-vertex (sx, sy) without the snow of the ski runs. */
export function groundSubVertexHeight(city: CityState, sx: number, sy: number): number {
  const base = baseSubVertexHeight(city, sx, sy);
  const d = subVertexDelta(city, sx, sy);
  if (d === 0) return base;
  return Math.max(TERRAIN_HEIGHT_MIN, Math.min(TERRAIN_HEIGHT_MAX, base + d));
}

/** Live sculpted height at sub-vertex (sx, sy) in world units. */
export function liveSubVertexHeight(city: CityState, sx: number, sy: number): number {
  const base = baseSubVertexHeight(city, sx, sy);
  const d = subVertexDelta(city, sx, sy) + subVertexSnow(city, sx, sy);
  if (d === 0) return base;
  return Math.max(TERRAIN_HEIGHT_MIN, Math.min(TERRAIN_HEIGHT_MAX, base + d));
}

/**
 * Continuous live terrain height at any world position (wx, wz).
 * Bilinearly interpolates the 4 enclosing sub-vertices, matching the chunked 3D terrain mesh exactly.
 */
export function sampleLiveTerrainHeight(city: CityState, wx: number, wz: number): number {
  return sampleHeight(city, wx, wz, liveSubVertexHeight);
}

/** The same without the snow of the ski runs. */
export function sampleGroundHeight(city: CityState, wx: number, wz: number): number {
  return sampleHeight(city, wx, wz, groundSubVertexHeight);
}

function sampleHeight(city: CityState, wx: number, wz: number, at: (city: CityState, sx: number, sy: number) => number): number {
  const halfW = (city.width * CELL_SIZE) / 2;
  const halfH = (city.height * CELL_SIZE) / 2;
  const fx = ((wx + halfW) / CELL_SIZE) * TERRAIN_SUB_DIV;
  const fy = ((wz + halfH) / CELL_SIZE) * TERRAIN_SUB_DIV;
  const maxSx = city.width * TERRAIN_SUB_DIV;
  const maxSy = city.height * TERRAIN_SUB_DIV;
  const sx0 = Math.max(0, Math.min(maxSx - 1, Math.floor(fx)));
  const sy0 = Math.max(0, Math.min(maxSy - 1, Math.floor(fy)));
  const sx1 = Math.min(maxSx, sx0 + 1);
  const sy1 = Math.min(maxSy, sy0 + 1);
  const tx = Math.max(0, Math.min(1, fx - sx0));
  const ty = Math.max(0, Math.min(1, fy - sy0));

  const h00 = at(city, sx0, sy0);
  const h10 = at(city, sx1, sy0);
  const h01 = at(city, sx0, sy1);
  const h11 = at(city, sx1, sy1);
  const top = h00 + (h10 - h00) * tx;
  const bot = h01 + (h11 - h01) * tx;
  return top + (bot - top) * ty;
}

/**
 * Resolve surface material layer at sub-vertex (sx, sy) based on painted overrides, dig depth, raised dirt, and slope.
 * Returns { mat: 0=auto, 1=Gras, 2=Erde, 3=Sand, 4=Fels, weight: 0..1 }.
 */
export function resolveSubVertexMaterial(
  city: CityState,
  sx: number,
  sy: number,
  delta: number,
  slope: number,
): { mat: TerrainMaterialId; weight: number } {
  const painted = city.terrainDeltas?.m?.[String(subVertexIndex(city, sx, sy))];
  if (painted === 1 || painted === 2 || painted === 3 || painted === 4) {
    return { mat: painted, weight: 1 };
  }
  if (painted === 5) return { mat: 0, weight: 0 };
  // Dug below original surface -> reveal layered soil: Gras -> Erde -> Sand -> Fels
  if (delta < -0.10) {
    const depth = -delta;
    if (depth >= 1.25) return { mat: 4, weight: Math.min(1, 0.72 + (depth - 1.25) * 0.4) }; // Fels
    if (depth >= 0.58) return { mat: 3, weight: Math.min(1, 0.65 + (depth - 0.58) * 0.55) }; // Sand
    return { mat: 2, weight: Math.min(1, (depth - 0.10) / 0.32) }; // Erde
  }
  // Freshly raised / dumped mound -> exposed earth
  // A whole mountain is no heap of earth: from here on it looks like any other mountain
  if (delta > 7) return { mat: 0, weight: 0 };
  if (delta > 0.16) {
    if (slope > 0.18 && delta > 1.2) return { mat: 4, weight: Math.min(0.85, (slope - 0.18) * 3.5, (7 - delta) / 4) };
    return { mat: 2, weight: Math.min(0.92, (delta - 0.16) / 0.45, (7 - delta) / 4) };
  }
  if (Math.abs(delta) > 0.08 && slope > 0.13) {
    return { mat: 2, weight: Math.min(0.75, (slope - 0.13) * 4.0) };
  }
  return { mat: 0, weight: 0 };
}

/** Convert a sub-vertex coordinate to all chunk indices it touches (1 to 4 chunks at chunk borders). */
function addTouchedChunks(city: CityState, sx: number, sy: number, out: Set<number>): void {
  const { chunksX, chunksY } = chunkGridSize(city);
  const tMinX = Math.max(0, Math.floor((sx - 1) / TERRAIN_SUB_DIV));
  const tMaxX = Math.min(city.width - 1, Math.floor(sx / TERRAIN_SUB_DIV));
  const tMinY = Math.max(0, Math.floor((sy - 1) / TERRAIN_SUB_DIV));
  const tMaxY = Math.min(city.height - 1, Math.floor(sy / TERRAIN_SUB_DIV));
  const cMinX = Math.max(0, Math.floor(tMinX / TERRAIN_CHUNK_TILES));
  const cMaxX = Math.min(chunksX - 1, Math.floor(tMaxX / TERRAIN_CHUNK_TILES));
  const cMinY = Math.max(0, Math.floor(tMinY / TERRAIN_CHUNK_TILES));
  const cMaxY = Math.min(chunksY - 1, Math.floor(tMaxY / TERRAIN_CHUNK_TILES));
  for (let cy = cMinY; cy <= cMaxY; cy += 1) {
    for (let cx = cMinX; cx <= cMaxX; cx += 1) {
      out.add(cy * chunksX + cx);
    }
  }
}

/** True if all tiles around sub-vertex (sx, sy) are water: only the brushes that fill up work there. */
function isOpenWaterSubVertex(city: CityState, sx: number, sy: number): boolean {
  const txMin = Math.floor((sx - 1) / TERRAIN_SUB_DIV);
  const txMax = Math.floor(sx / TERRAIN_SUB_DIV);
  const tyMin = Math.floor((sy - 1) / TERRAIN_SUB_DIV);
  const tyMax = Math.floor(sy / TERRAIN_SUB_DIV);
  let land = 0;
  for (let ty = tyMin; ty <= tyMax; ty += 1) {
    for (let tx = txMin; tx <= txMax; tx += 1) {
      if (inBounds(city, tx, ty) && city.terrain[cellIndex(city, tx, ty)] !== TERRAIN_WATER) {
        land += 1;
      }
    }
  }
  return land === 0;
}

/**
 * Apply a live Dirt-Town-style terraforming brush stroke to city.terrainDeltas.
 * Handles raise, lower, flatten, waterpit, paint, protection around buildings/roads, and natural slumping.
 */
export function applyTerrainBrush(city: CityState, op: TerrainBrushOp): TerrainBrushResult {
  if (op.mode === "clear" || op.mode === "grow") return brushPlants(city, op);
  // Only the deltas change, the ground below stays: every corner is worked out once
  const result = withStillTerrain(city, () => brush(city, op));
  if (result.changed && op.mode !== "paint") settleCoast(city, op, result);
  return result;
}

/** Water that was piled up becomes building land, and such land that was dug away becomes water again. */
function settleCoast(city: CityState, op: TerrainBrushOp, result: TerrainBrushResult): void {
  const reach = Math.max(0.45, Math.min(TERRAIN_BRUSH_MAX, op.radius)) + 2;
  const touched = new Set(result.changedChunks);
  let moved = false;
  for (let y = Math.max(0, Math.floor(op.tz - reach)); y <= Math.min(city.height - 1, Math.floor(op.tz + reach)); y += 1) {
    for (let x = Math.max(0, Math.floor(op.tx - reach)); x <= Math.min(city.width - 1, Math.floor(op.tx + reach)); x += 1) {
      const index = cellIndex(city, x, y);
      const wet = city.terrain[index] === TERRAIN_WATER;
      if (!wet && ((city.sculpt[index] ?? 0) & SCULPT_SHAPED) === 0) continue;
      if (isTileTerrainProtected(city, x, y) || city.services[index] !== ServiceKind.None || city.zones[index] !== Zone.None) continue;
      const mx = x * TERRAIN_SUB_DIV + 1;
      const my = y * TERRAIN_SUB_DIV + 1;
      if (wet ? !FILLERS.has(op.mode) || subVertexDelta(city, mx, my) < LAND_FROM : groundSubVertexHeight(city, mx, my) > WATER_FROM) continue;
      city.terrain[index] = wet ? TERRAIN_LAND : TERRAIN_WATER;
      const marks = SCULPT_CLEARED | SCULPT_RECLAIMED | SCULPT_SHAPED;
      city.sculpt[index] = wet ? (city.sculpt[index] ?? 0) | marks : (city.sculpt[index] ?? 0) & ~marks;
      for (const [dx, dy] of [[-1, -1], [3, -1], [-1, 3], [3, 3]] as const) {
        addTouchedChunks(city, Math.max(0, Math.min(subGridCols(city) - 1, mx - 1 + dx)), Math.max(0, Math.min(subGridRows(city) - 1, my - 1 + dy)), touched);
      }
      moved = true;
    }
  }
  if (!moved) return;
  ensureBeaches(city);
  result.changedChunks = [...touched];
}

function brush(city: CityState, op: TerrainBrushOp): TerrainBrushResult {
  const radius = Math.max(0.45, Math.min(TERRAIN_BRUSH_MAX, op.radius));
  const strength = Math.max(0.1, Math.min(3.0, op.strength ?? 1.0));
  const mountain = radius > MOUNTAIN_BRUSH;
  const shaper = SHAPERS.has(op.mode);
  const fills = FILLERS.has(op.mode);
  const steepest = mountain || shaper ? MOUNTAIN_SLOPE_STEP : MAX_SLOPE_STEP;
  const deepest = shaper ? TERRAIN_DELTA_DEEPEST : TERRAIN_DELTA_MIN;
  const sCols = subGridCols(city);
  const sRows = subGridRows(city);
  const cx = op.tx * TERRAIN_SUB_DIV;
  const cz = op.tz * TERRAIN_SUB_DIV;
  const rSub = radius * TERRAIN_SUB_DIV;

  const minSx = Math.max(1, Math.floor(cx - rSub - 1));
  const maxSx = Math.min(sCols - 2, Math.ceil(cx + rSub + 1));
  const minSy = Math.max(1, Math.floor(cz - rSub - 1));
  const maxSy = Math.min(sRows - 2, Math.ceil(cz + rSub + 1));
  if (minSx > maxSx || minSy > maxSy) return { changed: false, changedChunks: [], movedVolume: 0 };

  const deltas = ensureTerrainDeltas(city);
  const touchedChunks = new Set<number>();
  let changed = false;
  let movedVolume = 0;

  // For flatten mode, determine target height once if not provided
  let flattenTarget = op.targetY;
  if (op.mode === "flatten" && (typeof flattenTarget !== "number" || !Number.isFinite(flattenTarget))) {
    const csx = Math.max(0, Math.min(sCols - 1, Math.round(cx)));
    const csy = Math.max(0, Math.min(sRows - 1, Math.round(cz)));
    flattenTarget = groundSubVertexHeight(city, csx, csy);
  }

  // The ground before the stroke: smoothing reads it, and slopes that were already steep may stay steep
  const pad = 4;
  const wasX = Math.max(0, minSx - pad);
  const wasY = Math.max(0, minSy - pad);
  const wasWide = Math.min(sCols - 1, maxSx + pad) - wasX + 1;
  const wasHigh = Math.min(sRows - 1, maxSy + pad) - wasY + 1;
  const before = new Float32Array(op.mode === "paint" ? 0 : wasWide * wasHigh);
  for (let i = 0; i < before.length; i += 1) before[i] = groundSubVertexHeight(city, wasX + (i % wasWide), wasY + Math.floor(i / wasWide));
  const was = (sx: number, sy: number): number => before[(sy - wasY) * wasWide + sx - wasX]!;
  const lift = (0.45 + Math.min(radius, 11) * 0.2) * strength;
  let crest = 0;
  if (op.mode === "ridge") {
    const here = was(Math.max(1, Math.min(sCols - 2, Math.round(cx))), Math.max(1, Math.min(sRows - 2, Math.round(cz))));
    crest = Math.max(here, op.targetY ?? here) + lift;
  }

  for (let sy = minSy; sy <= maxSy; sy += 1) {
    for (let sx = minSx; sx <= maxSx; sx += 1) {
      const dist = Math.hypot(sx - cx, sy - cz);
      if (dist > rSub) continue;
      if (!fills && isOpenWaterSubVertex(city, sx, sy)) continue;

      const prot = subVertexProtection(city, sx, sy);
      if (op.mode !== "paint" && prot >= 1) continue;

      const t = dist / rSub;
      const falloff = (1 - t * t) * (1 - t * t);
      const key = String(subVertexIndex(city, sx, sy));

      if (op.mode === "paint") {
        const mat = op.material ?? 2;
        if (mat >= 1 && mat <= 4) {
          if (!deltas.m) deltas.m = {};
          if (deltas.m[key] !== mat) {
            deltas.m[key] = mat;
            changed = true;
            addTouchedChunks(city, sx, sy, touchedChunks);
          }
        }
        continue;
      }

      const allow = 1 - prot;
      const baseH = baseSubVertexHeight(city, sx, sy);
      const oldQ = deltas.h[key] ?? 0;
      const oldDelta = oldQ * TERRAIN_DELTA_STEP;
      const oldH = baseH + oldDelta;
      let nextH = oldH;

      if (op.mode === "raise") {
        if (mountain) {
          // Pointed in the middle, with ridges and hollows that stay in place from stroke to stroke
          const ridge = 1 - Math.abs(fbm(sx, sy, 4177, 0.11) * 2 - 1);
          nextH = oldH + 2.6 * strength * Math.pow(1 - t, 1.35) * (0.45 + ridge * 0.85) * allow;
        } else nextH = oldH + 0.58 * strength * falloff * allow;
      } else if (op.mode === "lower") {
        nextH = oldH - 0.42 * strength * falloff * allow;
      } else if (op.mode === "waterpit") {
        const pitGoal = TERRAIN_WATER_LEVEL - 0.58;
        if (oldH > pitGoal) {
          const step = Math.min(oldH - pitGoal, 0.55 * strength * falloff * allow);
          nextH = oldH - step;
        }
      } else if (op.mode === "flatten") {
        const goal = flattenTarget ?? oldH;
        const blend = Math.min(1, 0.55 * strength * falloff * allow);
        nextH = oldH + (goal - oldH) * blend;
      } else if (op.mode === "peak") {
        // A sharp tip in the middle, flanks with ribs that stay in place from stroke to stroke
        const rib = 1 - Math.abs(fbm(sx, sy, 4177, 0.11) * 2 - 1);
        nextH = oldH + lift * Math.pow(1 - t, 1.6) * (t < 0.12 ? 1.2 : 0.6 + rib * 0.6) * allow;
      } else if (op.mode === "ridge") {
        // An edge that keeps the height where the stroke began, falling off to both sides
        const fill = Math.min(lift * 2.5, crest - dist * 4 - oldH);
        nextH = oldH + Math.max(lift * Math.pow(1 - t, 1.3), fill) * allow;
      } else if (op.mode === "terrace") {
        const band = Math.floor(oldH / TERRACE_STEP);
        const part = oldH / TERRACE_STEP - band;
        const edge = Math.max(0, Math.min(1, (part - 0.5) / 0.25));
        const goal = Math.max(Math.min(oldH, 0.4), (band + edge * edge * (3 - 2 * edge)) * TERRACE_STEP);
        nextH = oldH + (goal - oldH) * Math.min(1, 0.6 * strength * Math.sqrt(falloff) * allow);
      } else if (op.mode === "smooth") {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) sum += was(sx + dx, sy + dy);
        const goal = Math.max(Math.min(oldH, 0.4), sum / 9);
        nextH = oldH + (goal - oldH) * Math.min(1, 1.2 * strength * Math.sqrt(falloff) * allow);
      }

      nextH = Math.max(TERRAIN_HEIGHT_MIN, Math.min(TERRAIN_HEIGHT_MAX, nextH));
      const newDelta = Math.max(Math.min(deepest, oldDelta), Math.min(TERRAIN_DELTA_MAX, nextH - baseH));
      const newQ = Math.round(newDelta / TERRAIN_DELTA_STEP);
      if (newQ !== oldQ) {
        if (newQ === 0) delete deltas.h[key];
        else deltas.h[key] = newQ;
        if (shaper) {
          deltas.m ??= {};
          deltas.m[key] ??= 5;
        }
        movedVolume += Math.abs(newQ - oldQ) * TERRAIN_DELTA_STEP;
        changed = true;
        addTouchedChunks(city, sx, sy, touchedChunks);
      }
    }
  }

  // Local angle-of-repose slumping (2 fast passes over bounding box + 2 sub-cells)
  if (changed && op.mode !== "paint" && op.slump !== false) {
    const sMinX = Math.max(2, minSx - 2);
    const sMaxX = Math.min(sCols - 3, maxSx + 2);
    const sMinY = Math.max(2, minSy - 2);
    const sMaxY = Math.min(sRows - 3, maxSy + 2);
    // How firmly each spot is held (1 = not at all movable), known after the first look
    const wide = sMaxX - sMinX + 1;
    const holds = new Float32Array(wide * (sMaxY - sMinY + 1)).fill(-1);
    const hold = (sx: number, sy: number): number => {
      const at = (sy - sMinY) * wide + sx - sMinX;
      if (holds[at]! < 0) holds[at] = !fills && isOpenWaterSubVertex(city, sx, sy) ? 1 : subVertexProtection(city, sx, sy);
      return holds[at]!;
    };

    for (let pass = 0; pass < 2; pass += 1) {
      for (let sy = sMinY; sy <= sMaxY; sy += 1) {
        for (let sx = sMinX; sx <= sMaxX; sx += 1) {
          const protA = hold(sx, sy);
          if (protA >= 1) continue;
          const hA = groundSubVertexHeight(city, sx, sy);

          for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
            const nx = sx + dx;
            const ny = sy + dy;
            if (nx > sMaxX || ny > sMaxY) continue;
            const protB = hold(nx, ny);
            if (protB >= 1) continue;
            const hB = groundSubVertexHeight(city, nx, ny);
            const diff = hA - hB;
            // Only what this stroke made steeper slides down: a small brush no longer wears away the mountain around it
            const most = Math.max(steepest, Math.abs(was(sx, sy) - was(nx, ny)));
            if (Math.abs(diff) <= most) continue;

            const excess = (Math.abs(diff) - most) * 0.38;
            const sign = diff > 0 ? 1 : -1;
            const keyA = String(subVertexIndex(city, sx, sy));
            const keyB = String(subVertexIndex(city, nx, ny));
            const baseA = baseSubVertexHeight(city, sx, sy);
            const baseB = baseSubVertexHeight(city, nx, ny);

            const nHA = Math.max(TERRAIN_HEIGHT_MIN, Math.min(TERRAIN_HEIGHT_MAX, hA - sign * excess * (1 - protA)));
            const nHB = Math.max(TERRAIN_HEIGHT_MIN, Math.min(TERRAIN_HEIGHT_MAX, hB + sign * excess * (1 - protB)));
            const qA = Math.round(Math.max(Math.min(deepest, hA - baseA), Math.min(TERRAIN_DELTA_MAX, nHA - baseA)) / TERRAIN_DELTA_STEP);
            const qB = Math.round(Math.max(Math.min(deepest, hB - baseB), Math.min(TERRAIN_DELTA_MAX, nHB - baseB)) / TERRAIN_DELTA_STEP);

            if (qA !== (deltas.h[keyA] ?? 0)) {
              if (qA === 0) delete deltas.h[keyA];
              else deltas.h[keyA] = qA;
              addTouchedChunks(city, sx, sy, touchedChunks);
            }
            if (qB !== (deltas.h[keyB] ?? 0)) {
              if (qB === 0) delete deltas.h[keyB];
              else deltas.h[keyB] = qB;
              addTouchedChunks(city, nx, ny, touchedChunks);
            }
          }
        }
      }
    }
  }

  if (changed) {
    deltas.rev = ((deltas.rev + 1) >>> 0) || 1;
  }

  return { changed, changedChunks: [...touchedChunks], movedVolume };
}

/** World (wx, wz) -> tile-space float (tx, tz) in [0..width, 0..height]. */
export function worldToTileFloat(city: CityState, wx: number, wz: number): { tx: number; tz: number } {
  const halfW = (city.width * CELL_SIZE) / 2;
  const halfH = (city.height * CELL_SIZE) / 2;
  return {
    tx: (wx + halfW) / CELL_SIZE,
    tz: (wz + halfH) / CELL_SIZE,
  };
}
