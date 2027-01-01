/** Breaks follow the coast: filled-up land pushes them out, and no wave runs on over land. npx tsx scripts/surf-coast-tests.ts */
import assert from "node:assert/strict";
import { CELL_SIZE, SURF_SHORE_DISTANCE, applyCommand, createCity, findSurfSpots, isWater, surfLocalToWorld, type CityState } from "../shared/src/index.ts";
import { SurfWaveSim } from "../client/src/render/surfWaves.ts";

const cellAt = (city: CityState, x: number, z: number): number => Math.floor(z / CELL_SIZE + city.height / 2) * city.width + Math.floor(x / CELL_SIZE + city.width / 2);
for (const biome of ["temperate", "alpine", "tropical"] as const) {
  const city = createCity(undefined, undefined, { v: 2, biome, seed: 77 });
  city.funds = 1e9;
  const before = findSurfSpots(city);
  const spot = before[0]!;
  // A broad tongue of land from the beach almost up to the break
  let filled = 0;
  for (let round = 0; round < 60; round += 1) {
    const cells = new Set<number>();
    for (let along = -50; along <= 50; along += 5) {
      for (let depth = spot.zoneDepth * 0.5 + 20; depth < spot.zoneDepth * 0.5 + 190; depth += 5) {
        const at = surfLocalToWorld(spot, along, depth);
        const cell = cellAt(city, at.x, at.z);
        if (isWater(city, cell)) cells.add(cell);
      }
    }
    const done = applyCommand(city, { type: "fill", cells: [...cells] }).applied.length;
    filled += done;
    if (done === 0) break;
  }
  assert.ok(filled > 40, `${biome}: only ${filled} cells filled`);
  const after = findSurfSpots(city);
  assert.equal(after.length, before.length, `${biome}: a break got lost`);
  after.slice(1).forEach((s, i) => assert.ok(Math.hypot(s.originX - before[i + 1]!.originX, s.originZ - before[i + 1]!.originZ) < 160, `${biome}: break ${i + 1} jumped`));
  const moved = -((after[0]!.originX - spot.originX) * spot.shoreDirX + (after[0]!.originZ - spot.originZ) * spot.shoreDirZ);
  assert.ok(moved > 15, `${biome}: break stays in front of the new land (${moved})`);
  let worst = 0;
  for (const s of after) {
    const sim = new SurfWaveSim(s);
    sim.readCoast(city);
    for (let t = 0; t < 400; t += 1) {
      sim.step(0.1);
      if (t % 4) continue;
      for (let along = -s.zoneLength * 0.8; along <= s.zoneLength * 0.8; along += 12) {
        const land = sim.landAt(along);
        for (let depth = land + 8; depth < land + 60; depth += 13) {
          const at = surfLocalToWorld(s, along, depth);
          worst = Math.max(worst, sim.heightAt(at.x, at.z));
        }
      }
    }
  }
  assert.ok(worst < 0.75, `${biome}: ${worst.toFixed(2)} m of water behind the shore`);
  console.log(biome, `filled ${filled}, moved ${moved.toFixed(0)} m of ${SURF_SHORE_DISTANCE}, behind the shore ${worst.toFixed(2)} m`);
}
console.log("surf-coast-tests ok");
