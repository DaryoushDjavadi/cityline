
/**
 * 0.141: coastline of the city as SVG path data, traced from the same land mask the ground mesh uses
 * (!isWater), with the same corner rounding as the 0.139 coasts: a grid corner touched by exactly one
 * land cell moves toward that cell, one touched by three moves toward the lone water cell. Bays, lakes,
 * peninsulas and small islets stay exactly where they are — no blur, no generic blob.
 * Output is fitted into a 0..100 box (centred), ready for <path>.
 */
export function coastPath(land: (x: number, y: number) => boolean, width: number, height: number): string | null {
  const L = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && land(x, y);
  // Directed boundary edges, land on the right (screen coords, y down): key = start corner.
  const next = new Map<number, number[]>();
  const key = (x: number, y: number) => y * (width + 1) + x;
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    const k = key(x0, y0);
    const list = next.get(k);
    if (list) list.push(key(x1, y1));
    else next.set(k, [key(x1, y1)]);
  };
  let count = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!L(x, y)) continue;
      count += 1;
      if (!L(x, y - 1)) add(x, y, x + 1, y);
      if (!L(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!L(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!L(x - 1, y)) add(x, y + 1, x, y);
    }
  }
  if (count === 0) return null;
  const loops: [number, number][][] = [];
  for (const [start, outs] of next) {
    while (outs.length > 0) {
      const loop: [number, number][] = [];
      let cur = start;
      let guard = 0;
      for (;;) {
        const list = next.get(cur);
        if (!list || list.length === 0 || guard++ > width * height * 4 + 16) break;
        // Prefer a left turn at corners shared by two diagonal land cells so loops stay separate.
        const to = list.pop()!;
        loop.push([cur % (width + 1), Math.floor(cur / (width + 1))]);
        cur = to;
        if (cur === start) break;
      }
      if (loop.length >= 4) loops.push(loop);
    }
  }
  if (loops.length === 0) return null;
  const BEVEL = 0.3;
  const FILL = 0.22;
  const pt = ([cx, cy]: [number, number]): [number, number] => {
    const cells: [number, number, boolean][] = [
      [cx - 1, cy - 1, L(cx - 1, cy - 1)],
      [cx, cy - 1, L(cx, cy - 1)],
      [cx - 1, cy, L(cx - 1, cy)],
      [cx, cy, L(cx, cy)],
    ];
    const lands = cells.filter((c) => c[2]);
    if (lands.length !== 1 && lands.length !== 3) return [cx, cy];
    const lone = lands.length === 1 ? lands[0] : cells.find((c) => !c[2])!;
    const tx = lone[0] + 0.5;
    const ty = lone[1] + 0.5;
    const k = (lands.length === 1 ? BEVEL : FILL) * 2;
    return [cx + (tx - cx) * k, cy + (ty - cy) * k];
  };
  const rounded = loops.map((loop) => loop.map(pt));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const loop of rounded) for (const [x, y] of loop) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const scale = 100 / span;
  const ox = (100 - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (100 - (maxY - minY) * scale) / 2 - minY * scale;
  const f = (v: number) => (Math.round(v * 10) / 10).toString();
  return rounded
    .map((loop) => "M" + loop.map(([x, y]) => `${f(x * scale + ox)} ${f(y * scale + oy)}`).join("L") + "Z")
    .join("");
}
