/**
 * Keep staff name signs inside the visible park view (below the header, above the
 * build bar, on the canvas). Positions are CSS pixels, y grows downward; the sign
 * is anchored at its bottom centre, same as the THREE.Sprite (center 0.5, 0).
 */
export type SignInset = { top: number; bottom: number; left?: number; right?: number };

export function clampSignRect(
  x: number,
  y: number,
  w: number,
  h: number,
  screenW: number,
  screenH: number,
  inset: SignInset,
  pad = 6,
): { x: number; y: number } {
  const minX = pad + (inset.left ?? 0);
  const maxX = screenW - pad - (inset.right ?? 0);
  const minY = pad + inset.top;
  const maxY = screenH - pad - inset.bottom;
  let sx = x;
  let sy = y;
  const availW = maxX - minX;
  const availH = maxY - minY;
  if (w <= availW) {
    if (sx - w / 2 < minX) sx = minX + w / 2;
    else if (sx + w / 2 > maxX) sx = maxX - w / 2;
  } else if (availW > 0) {
    sx = (minX + maxX) / 2;
  }
  if (h <= availH) {
    if (sy - h < minY) sy = minY + h;
    if (sy > maxY) sy = maxY;
    if (sy - h < minY) sy = minY + h;
  } else if (availH > 0) {
    sy = minY + h;
  }
  return { x: sx, y: sy };
}

/** Owner is still on the canvas / in the park gap, so the sign should stay there too. */
export function ownerOnScreen(x: number, y: number, screenW: number, screenH: number, inset: SignInset, slack = 48): boolean {
  return x >= -slack && x <= screenW + slack && y >= inset.top - slack && y <= screenH - inset.bottom + slack;
}

/** True if the sign's centre would sit closer to someone else than to its own figure. */
export function signWouldMislead(
  sx: number,
  sy: number,
  h: number,
  ownX: number,
  ownY: number,
  others: { x: number; y: number }[],
): boolean {
  const cx = sx;
  const cy = sy - h / 2;
  const own = Math.hypot(cx - ownX, cy - ownY);
  for (const other of others) {
    if (Math.hypot(cx - other.x, cy - other.y) + 8 < own) return true;
  }
  return false;
}
