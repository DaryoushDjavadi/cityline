/** Which water belongs to the open sea, and which way a river runs. Worked out with the shore map, once per coastline. */
import { oceanMask, type CityState } from "../../../shared/src/index.ts";

const REACH = 5;

/** 1 = wide open sea, 0 = land, lake or the inside of a river. */
export function openSea(city: CityState): Float32Array {
  const { width: w, height: h } = city;
  const sea = oceanMask(city);
  // Sums over any rectangle in one go
  const sum = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    sum[(y + 1) * (w + 1) + x + 1] = sea[y * w + x]! + sum[y * (w + 1) + x + 1]! + sum[(y + 1) * (w + 1) + x]! - sum[y * (w + 1) + x]!;
  }
  const open = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (!sea[y * w + x]) continue;
    const [x0, y0, x1, y1] = [Math.max(0, x - REACH), Math.max(0, y - REACH), Math.min(w, x + REACH + 1), Math.min(h, y + REACH + 1)];
    const wet = sum[y1 * (w + 1) + x1]! - sum[y0 * (w + 1) + x1]! - sum[y1 * (w + 1) + x0]! + sum[y0 * (w + 1) + x0]!;
    // Beyond the edge of the map there is only sea
    const share = (wet + (2 * REACH + 1) ** 2 - (x1 - x0) * (y1 - y0)) / (2 * REACH + 1) ** 2;
    open[y * w + x] = Math.max(0, Math.min(1, (share - 0.27) / 0.17));
  }
  return open;
}

/** Writes green = open sea (rivers and lakes 0) and blue/alpha = direction of the current into the shore map. */
export function paintCurrents(city: CityState, data: Uint8Array, size: number): void {
  const { width: w, height: h, terrain } = city;
  const open = openSea(city);
  // Every river cell runs to the neighbour that is nearer to the sea
  const far = new Int32Array(w * h).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < w * h; i += 1) if (open[i]! > 0.5) { far[i] = 0; queue.push(i); }
  const next = (i: number): number[] => {
    const x = i % w;
    return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w].filter((j) => j >= 0 && j < w * h && terrain[j] === 1);
  };
  for (let k = 0; k < queue.length; k += 1) for (const j of next(queue[k]!)) if (far[j]! < 0) { far[j] = far[queue[k]!]! + 1; queue.push(j); }
  const fx = new Float32Array(w * h);
  const fy = new Float32Array(w * h);
  for (const i of queue) {
    if (far[i] === 0) continue;
    for (const j of next(i)) {
      const d = far[i]! - far[j]!;
      fx[i]! += ((j % w) - (i % w)) * d;
      fy[i]! += (Math.floor(j / w) - Math.floor(i / w)) * d;
    }
  }
  for (let ty = 0; ty < size; ty += 1) for (let tx = 0; tx < size; tx += 1) {
    const cx = Math.floor(((tx + 0.5) / size) * w);
    const cy = Math.floor(((ty + 0.5) / size) * h);
    let green = 0;
    let vx = 0;
    let vy = 0;
    const own = open[cy * w + cx]!;
    // The banks take part, so the colours do not change right at the water's edge
    if (own === 1) green = 1;
    else for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
      const [x, y] = [cx + dx, cy + dy];
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const j = y * w + x;
      if (terrain[cy * w + cx] !== 1) green = Math.max(green, open[j]!);
      else if (dx * dx + dy * dy <= 1) green = Math.max(green, own, open[j]! * 0.7);
      vx += fx[j]!;
      vy += fy[j]!;
    }
    const len = Math.hypot(vx, vy);
    const at = (ty * size + tx) * 4;
    data[at + 1] = Math.round(green * 255);
    data[at + 2] = Math.round(127.5 + (len > 0.01 ? (vx / len) * 127 : 0));
    data[at + 3] = Math.round(127.5 + (len > 0.01 ? (vy / len) * 127 : 0));
  }
}
