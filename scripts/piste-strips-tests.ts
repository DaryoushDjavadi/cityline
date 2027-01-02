/** A new or moved run only renews the meadow next to it. */
import assert from "node:assert/strict";
import { cellsAtChangedStrips, type PisteStrip } from "../client/src/render/pisteStrips.ts";

const size = { width: 40, height: 30 };
const a: PisteStrip = { x0: -120, z0: -60, x1: 40, z1: 30, rSq: 196 };
const b: PisteStrip = { x0: 90, z0: 20, x1: 90, z1: 20, rSq: 169 };
assert.deepEqual(cellsAtChangedStrips(size, [a, b], [{ ...b }, { ...a }]), [], "the same strips: nothing to do");
const near = (strip: PisteStrip, x: number, z: number): boolean => {
  const [dx, dz] = [strip.x1 - strip.x0, strip.z1 - strip.z0];
  const long = dx * dx + dz * dz;
  const t = long ? Math.max(0, Math.min(1, ((x - strip.x0) * dx + (z - strip.z0) * dz) / long)) : 0;
  return (x - strip.x0 - dx * t) ** 2 + (z - strip.z0 - dz * t) ** 2 <= strip.rSq;
};
for (const [before, now] of [[[a], [a, b]], [[a, b], [a]], [[a], [b]]] as const) {
  const cells = new Set(cellsAtChangedStrips(size, before, now));
  const changed = [a, b].filter((strip) => before.includes(strip as never) !== now.includes(strip as never));
  for (let x = -199; x < 200; x += 3) for (let z = -149; z < 150; z += 3) {
    if (changed.some((strip) => near(strip, x, z))) assert.ok(cells.has(Math.floor(z / 10 + 15) * 40 + Math.floor(x / 10 + 20)), "no place at a changed strip is forgotten");
  }
  assert.ok(cells.size < 400, "the rest of the island stays");
}
console.log("piste-strips-tests: ok");
