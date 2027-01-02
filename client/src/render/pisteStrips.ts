/** Strips along lifts and ski runs where no summer plants grow. */
import { CELL_SIZE } from "../../../shared/src/index.ts";

export interface PisteStrip { x0: number; z0: number; x1: number; z1: number; rSq: number }

const keyOf = (strip: PisteStrip): string => `${strip.x0},${strip.z0},${strip.x1},${strip.z1},${strip.rSq}`;

/** Cells at strips that are new or gone: only there the meadow has to grow anew, not on the whole island. */
export function cellsAtChangedStrips(size: { width: number; height: number }, before: readonly PisteStrip[], now: readonly PisteStrip[]): number[] {
  const old = new Map(before.map((strip) => [keyOf(strip), strip]));
  const changed: PisteStrip[] = [];
  for (const strip of now) if (!old.delete(keyOf(strip))) changed.push(strip);
  changed.push(...old.values());
  const cells = new Set<number>();
  for (const { x0, z0, x1, z1, rSq } of changed) {
    // A plant may stand anywhere in its cell
    const reach = Math.sqrt(rSq) + CELL_SIZE;
    const from = (low: number, count: number): number => Math.max(0, Math.floor((low - reach) / CELL_SIZE + count / 2));
    const to = (high: number, count: number): number => Math.min(count - 1, Math.floor((high + reach) / CELL_SIZE + count / 2));
    const [dx, dz] = [x1 - x0, z1 - z0];
    const long = dx * dx + dz * dz;
    for (let y = from(Math.min(z0, z1), size.height); y <= to(Math.max(z0, z1), size.height); y += 1) {
      for (let x = from(Math.min(x0, x1), size.width); x <= to(Math.max(x0, x1), size.width); x += 1) {
        const px = (x + 0.5 - size.width / 2) * CELL_SIZE;
        const pz = (y + 0.5 - size.height / 2) * CELL_SIZE;
        const t = long > 0.001 ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / long)) : 0;
        if (Math.hypot(px - x0 - dx * t, pz - z0 - dz * t) <= reach) cells.add(y * size.width + x);
      }
    }
  }
  return [...cells];
}
