/** Jetski tours stay on the water, all around every island. */
import assert from "node:assert/strict";
import { cellToWorld, createCity, isWater, cellIndex, worldToCell, inBounds } from "../shared/src/index.ts";
import { jetskiTour } from "../client/src/render/jetskiLayer.ts";

for (const seed of [1, 7, 99, 4242]) {
  for (const biome of ["alpine", "islands", undefined] as const) {
    const city = createCity(128, 128, { seed, ...(biome ? { biome } : {}) } as Parameters<typeof createCity>[2]);
    const t0 = performance.now();
    const tour = jetskiTour(city);
    const ms = performance.now() - t0;
    let dry = 0;
    for (let i = 0; i < tour.length; i += 1) {
      const a = tour[i]!;
      const b = tour[(i + 1) % tour.length]!;
      for (let t = 0; t < 1; t += 0.05) {
        const c = worldToCell(city, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
        if (c && inBounds(city, c.x, c.y) && !isWater(city, cellIndex(city, c.x, c.y))) dry += 1;
      }
    }
    assert.equal(dry, 0, `seed ${seed} ${biome}: the tour crosses land`);
    assert.ok(ms < 60, `tour takes ${ms.toFixed(0)} ms`);
    const far = Math.max(...tour.map((p) => Math.hypot(p.x, p.z)));
    console.log(seed, biome ?? "-", "farthest", far.toFixed(0), "ms", ms.toFixed(1), "corner", cellToWorld(city, 0, 0).x);
  }
}
console.log("jetski-tests: ok");
