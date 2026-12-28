/** A tap on a high mountain hits the field under the finger, not the inside of the mountain or the sea behind it. */
import assert from "node:assert/strict";
import { SHOW_TOWNS, cellCoords, cellHeight, cellToWorld, createShowTown, isWater, pickCityRay, terrainHeightAt } from "../shared/src/index.ts";

for (const town of SHOW_TOWNS) {
  const city = createShowTown(town.id);
  const high: number[] = [];
  for (let i = 0; i < city.terrain.length; i += 1) {
    const { x, y } = cellCoords(city, i);
    if (cellHeight(city, x, y) > 22) high.push(i);
  }
  if (high.length === 0) continue;
  let hit = 0;
  for (let k = 0; k < 200; k += 1) {
    const index = high[(k * 7919) % high.length]!;
    const { x, y } = cellCoords(city, index);
    const at = cellToWorld(city, x, y);
    const h = terrainHeightAt(city, at.x, at.z);
    const far = 60 + k;
    const from = { x: at.x + Math.cos(k * 2.4) * far, y: h + far * 1.3, z: at.z + Math.sin(k * 2.4) * far };
    const len = Math.hypot(at.x - from.x, h - from.y, at.z - from.z);
    const dir = { x: (at.x - from.x) / len, y: (h - from.y) / len, z: (at.z - from.z) / len };
    const pick = pickCityRay(city, from, dir, "ground");
    assert.ok(pick && !isWater(city, pick.index), `${town.id}: the mountain is not water`);
    if (pick.index === index) hit += 1;
  }
  // The rest is hidden behind a ridge
  assert.ok(hit >= 180, `${town.id}: ${hit} of 200 taps hit their field`);
}
console.log("mountain-pick-tests: ok");
