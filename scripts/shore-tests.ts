/** 0.217: after a splash with the snowboard the rider climbs out on free dry ground close by. */
import assert from "node:assert/strict";
import { cellIndex, cellToWorld, createCity, isWater, worldToCell } from "../shared/src/index.ts";
import { nearestShore } from "../client/src/walk/snowboardRide.ts";

let checks = 0;
for (const seed of [4242, 7, 99]) {
  const city = createCity(128, 128, { seed });
  for (let i = 0; i < city.terrain.length; i += 7) {
    if (!isWater(city, i)) continue;
    const at = cellToWorld(city, i % city.width, Math.floor(i / city.width));
    const x = at.x + ((i * 13) % 9) - 4;
    const z = at.z + ((i * 29) % 9) - 4;
    const shore = nearestShore(city, x, z);
    let nearest = Infinity;
    for (let k = 0; k < city.terrain.length; k += 1) {
      if (isWater(city, k) || city.levels[k] || city.services[k]) continue;
      const w = cellToWorld(city, k % city.width, Math.floor(k / city.width));
      nearest = Math.min(nearest, Math.hypot(w.x - x, w.z - z));
    }
    if (nearest > 130) continue;
    assert.ok(shore, "Close to land there must be a way out");
    const c = worldToCell(city, shore.x, shore.z)!;
    assert.ok(!isWater(city, cellIndex(city, c.x, c.y)), "The rider must stand on dry ground");
    assert.ok(Math.hypot(shore.x - x, shore.z - z) <= nearest + 0.01, "It must be the closest place");
    checks += 1;
  }
}
assert.ok(checks > 500);
console.log(`shore-tests: ${checks} checks ok`);
