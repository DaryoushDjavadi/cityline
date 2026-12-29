/**
 * Ten things of the season lie hidden near the roads. Everybody looks for their own: what was found is kept on this
 * device for the city and the season. The places come from the number of the season, so they are new every time.
 */
import { CELL_SIZE, isWater, sampleLiveTerrainHeight, type CityState } from "../../../shared/src/index.ts";

export const FINDS = 10;
export const FIND_COINS = 10;
export const FIND_ALL_COINS = 50;
const REACH = 2.4;
const KEY = "cityline-finds";

export interface FindSpot { id: number; x: number; y: number; z: number }

function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** On free grass, at most two cells from a road. Fewer than ten on an island without roads. */
export function findSpots(city: CityState, round: number): FindSpot[] {
  const spots: FindSpot[] = [];
  const taken = new Set<number>();
  const count = city.width * city.height;
  for (let id = 0; id < FINDS; id += 1) {
    for (let turn = 0; turn < 260; turn += 1) {
      const roll = mix(round * 7919 + id * 104729 + turn * 1299709 + (city.gen?.seed ?? 0));
      const cell = roll % count;
      if (taken.has(cell) || city.zones[cell] || city.services[cell] || city.roads[cell] || city.rail[cell] || isWater(city, cell)) continue;
      const x = cell % city.width;
      const y = (cell / city.width) | 0;
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy += 1) for (let dx = -2; dx <= 2 && !near; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        near = nx >= 0 && ny >= 0 && nx < city.width && ny < city.height && city.roads[ny * city.width + nx]! > 0;
      }
      if (!near) continue;
      const wx = (x - city.width / 2 + 0.25 + ((roll >>> 9) % 50) / 100) * CELL_SIZE;
      const wz = (y - city.height / 2 + 0.25 + ((roll >>> 17) % 50) / 100) * CELL_SIZE;
      const wy = sampleLiveTerrainHeight(city, wx, wz);
      if (wy < 0.4) continue;
      taken.add(cell);
      spots.push({ id, x: wx, y: wy, z: wz });
      break;
    }
  }
  return spots;
}

export class SeasonFinds {
  private key = "";
  private built = "";
  private all: FindSpot[] = [];
  private got = new Set<number>();

  get open(): FindSpot[] { return this.all.filter((spot) => !this.got.has(spot.id)); }
  get found(): number { return this.got.size; }

  /** True when the places are new. */
  sync(city: CityState, code: string, round: number, built: string): boolean {
    const key = `${code}:${round}`;
    if (key === this.key && built === this.built) return false;
    if (key !== this.key) {
      this.key = key;
      this.got = new Set(this.read());
    }
    this.built = built;
    this.all = findSpots(city, round);
    return true;
  }

  /** Picks up what is within reach. */
  take(x: number, y: number, z: number): { found: number; last: boolean } | null {
    for (const spot of this.all) {
      if (this.got.has(spot.id) || Math.abs(spot.x - x) > REACH || Math.abs(spot.z - z) > REACH || Math.abs(spot.y - y) > 4) continue;
      this.got.add(spot.id);
      this.write();
      return { found: this.got.size, last: this.got.size >= this.all.length };
    }
    return null;
  }

  get total(): number { return this.all.length; }

  private read(): number[] {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
      const list = kept[this.key];
      return Array.isArray(list) ? list.filter((id): id is number => Number.isInteger(id) && id >= 0 && id < FINDS) : [];
    } catch {
      return [];
    }
  }

  private write(): void {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
      delete kept[this.key];
      // Only the last few seasons, the older ones are over
      const entries = Object.entries(kept).slice(-11);
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...entries, [this.key, [...this.got]]])));
    } catch {
      /* private mode: found again next time */
    }
  }
}
