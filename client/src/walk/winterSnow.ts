/** Snow under a board, a sled or a shoe: what lies on the mountain, and in winter the meadows in the valley. */
import { CELL_SIZE, inBounds, localSnowDepthMeters, sampleLiveTerrainHeight, type CityState, type SnowCannonSpray } from "../../../shared/src/index.ts";
import { seasonUniforms } from "../render/seasonLook.ts";

/** Enough to ride on, roads and building plots are cleared. */
const COVER = 0.26;

export function snowUnder(city: CityState, x: number, z: number, y?: number, sprays?: readonly SnowCannonSpray[]): number {
  const lies = localSnowDepthMeters(city, x, z, y, sprays);
  const cover = seasonUniforms.uSnow.value > 0.6 ? COVER : 0;
  if (lies >= cover) return lies;
  const cx = Math.floor(x / CELL_SIZE + city.width / 2);
  const cy = Math.floor(z / CELL_SIZE + city.height / 2);
  if (!inBounds(city, cx, cy)) return lies;
  const cell = cy * city.width + cx;
  if (city.roads[cell] || city.zones[cell]) return lies;
  return (y ?? sampleLiveTerrainHeight(city, x, z)) > 0.9 ? cover : lies;
}
