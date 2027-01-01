import { TERRAIN_CHUNK_TILES, chunkGridSize } from "./terraforming.ts";
import type { CityState } from "./types.ts";

/** Same 16×16 tiles as terrain chunks: one house click dirties 1–4 of these, not the whole island. */
export const VIEW_CHUNK_TILES = TERRAIN_CHUNK_TILES;

export type StaticLayer = ArrayLike<number>;

export function viewChunkId(x: number, y: number, chunksX: number): number {
  return Math.floor(y / VIEW_CHUNK_TILES) * chunksX + Math.floor(x / VIEW_CHUNK_TILES);
}

export function copyStaticLayers(city: CityState): Uint8Array[] {
  return [city.roads, city.zones, city.levels, city.utility, city.services, city.lines, city.pipes, city.skills, city.terrain].map(
    (layer) => Uint8Array.from(layer),
  );
}

/** Chunk indices that differ (plus a 1-cell halo so roads see new neighbours). `"all"` = first paint or a global layer. */
export function dirtyViewChunks(city: CityState, prev: Uint8Array[] | null, halo = 1): number[] | "all" {
  const count = city.width * city.height;
  if (!prev || prev.length !== 9 || prev[0]!.length !== count) return "all";
  const { chunksX, chunksY } = chunkGridSize(city);
  const nChunks = chunksX * chunksY;
  const dirty = new Uint8Array(nChunks);
  const layers: StaticLayer[] = [city.roads, city.zones, city.levels, city.utility, city.services, city.lines, city.pipes, city.skills, city.terrain];
  let any = false;
  for (let index = 0; index < count; index += 1) {
    let changed = false;
    for (let li = 0; li < 9; li += 1) {
      if (layers[li]![index] !== prev[li]![index]) {
        changed = true;
        break;
      }
    }
    if (!changed) continue;
    any = true;
    const x = index % city.width;
    const y = (index / city.width) | 0;
    for (let dy = -halo; dy <= halo; dy += 1) {
      for (let dx = -halo; dx <= halo; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        dirty[viewChunkId(nx, ny, chunksX)] = 1;
      }
    }
  }
  if (!any) return [];
  const ids: number[] = [];
  for (let id = 0; id < nChunks; id += 1) if (dirty[id]) ids.push(id);
  return ids;
}

export function cellInDirtyChunks(index: number, width: number, dirty: ReadonlySet<number>, chunksX: number): boolean {
  const x = index % width;
  const y = (index / width) | 0;
  return dirty.has(viewChunkId(x, y, chunksX));
}

/** Every cell in the given 16×16 chunks, so a build click can skip the rest of the island. */
export function viewChunkCells(width: number, height: number, chunkIds: readonly number[], chunksX: number): number[] {
  const out: number[] = [];
  for (const id of chunkIds) {
    const cx = id % chunksX;
    const cy = (id / chunksX) | 0;
    const x0 = cx * VIEW_CHUNK_TILES;
    const y0 = cy * VIEW_CHUNK_TILES;
    const x1 = Math.min(width, x0 + VIEW_CHUNK_TILES);
    const y1 = Math.min(height, y0 + VIEW_CHUNK_TILES);
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) out.push(y * width + x);
    }
  }
  return out;
}
