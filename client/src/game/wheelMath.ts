/** Which field of the wheel a finger is on, and where the wheel fits on the screen. */
/** Size of the hole in the middle, as part of the radius. */
export const HOLE = 0.36;

/** Field under a point relative to the middle (first field on top, clockwise), or -1 in the hole and far outside. Pure logic. */
export function wheelField(dx: number, dy: number, radius: number, count: number, reach = 1.5): number {
  const r = Math.hypot(dx, dy) / radius;
  if (count < 1 || r < HOLE || r > reach) return -1;
  const turn = Math.atan2(dx, -dy) / (Math.PI * 2);
  return ((Math.round(turn * count) % count) + count) % count;
}

/** Middle of the wheel so that all of it stays on the screen. Pure logic. */
export function wheelPlace(at: number, radius: number, size: number, pad = 8): number {
  return size < 2 * (radius + pad) ? size / 2 : Math.max(radius + pad, Math.min(size - radius - pad, at));
}
