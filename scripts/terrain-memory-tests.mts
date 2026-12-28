/**
 * Remembered corner heights: after filling up water, digging or building, the cheap update must give exactly what a
 * calculation from nothing gives. And: a skate park levels its plot, however steep it was.
 */
import { strict as assert } from "node:assert";
import { applyCommand, cellIndex, createCity, sampleLiveTerrainHeight, ServiceKind, skateparkCells, skateparkProblem, skateSite, skateSlope, vertexHeight, vertexSand, withStillTerrain, type BiomeId, type CityState } from "../shared/src/index.ts";

const all = (city: CityState): number[] => withStillTerrain(city, () => {
  const out: number[] = [];
  for (let y = 0; y <= city.height; y += 1) for (let x = 0; x <= city.width; x += 1) out.push(vertexHeight(city, x, y), vertexSand(city, x, y));
  return out;
});

for (const v of [1, 2]) {
  for (const biome of ["temperate", "alpine", "archipelago"] as BiomeId[]) {
    const city = createCity(undefined, undefined, { v, biome, seed: 13 } as never);
    city.funds = 1e9;
    all(city);
    // Fill up some coast
    const shore: number[] = [];
    for (let i = 0; i < city.terrain.length && shore.length < 30; i += 37) {
      const x = i % city.width;
      if (city.terrain[i] === 1 && x > 1 && x < city.width - 2 && (city.terrain[i + 1] !== 1 || city.terrain[i - 1] !== 1)) shore.push(i);
    }
    for (const cell of shore) applyCommand(city, { type: "fill", cells: [cell] });
    const t = performance.now();
    const quick = all(city);
    const ms = performance.now() - t;
    const slow = all({ ...city });
    let worst = 0;
    quick.forEach((h, i) => { worst = Math.max(worst, Math.abs(h - slow[i]!)); });
    assert.ok(worst < 1e-9, `v${v} ${biome}: remembered heights are off by ${worst}`);
    // The steepest free plot takes a level skate park
    let best = -1;
    let steep = 0;
    for (let y = 4; y < city.height - 4; y += 3) for (let x = 4; x < city.width - 4; x += 3) {
      const i = cellIndex(city, x, y);
      if (skateparkProblem(city, i)) continue;
      const s = skateSlope(city, i);
      if (s > steep) [best, steep] = [i, s];
    }
    assert.ok(best >= 0, `v${v} ${biome}: no place for a skate park`);
    const planned = skateSite(city, best).y;
    assert.ok(applyCommand(city, { type: "service", kind: ServiceKind.Skatepark, index: best }).ok);
    assert.ok(skateSlope(city, best) < 0.01, "plot is not level");
    const site = skateSite(city, best);
    assert.ok(Math.abs(site.y - planned) < 0.01, "preview and result differ in height");
    assert.ok(site.y >= sampleLiveTerrainHeight(city, site.x, site.z), "ground sticks out of the slab");
    assert.equal(skateparkCells(city, best)!.length, 16);
    console.log(`v${v} ${biome}: ${shore.length} filled, update ${ms.toFixed(1)} ms, steepest plot ${steep.toFixed(1)} m → level`);
  }
}
console.log("terrain-memory-tests: ok");
