/** 0.212.1: building must not rescan the island for every ground point, and the chairlift takes its stations in any order. */
import { applyCommand, createCity } from "../shared/src/city.ts";
import { cellCoords, cellToWorld, worldToCell } from "../shared/src/grid.ts";
import { isSkiLiftStationFree, localSnowDepthAt, activeSnowCannonSprays, orderSkiLiftStations, suggestSkiLiftPartner, validateSkiLiftSpan } from "../shared/src/ski.ts";
import { rawHill, vertexHeight, withStillTerrain } from "../shared/src/terrain.ts";
import { sampleLiveTerrainHeight } from "../shared/src/terraforming.ts";
import { ServiceKind } from "../shared/src/types.ts";

let failed = 0;
function ok(cond: boolean, label: string): void {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed += 1;
}

const city = createCity();
city.funds = 1_000_000;
const heightOf = (cell: number) => {
  const c = cellCoords(city, cell);
  const w = cellToWorld(city, c.x, c.y);
  return sampleLiveTerrainHeight(city, w.x, w.z);
};
let top = -1;
for (let i = 0; i < city.terrain.length; i += 1) {
  if (isSkiLiftStationFree(city, i) && (top < 0 || heightOf(i) > heightOf(top))) top = i;
}

// 1) A full ground rebuild samples ~70 000 points: with the cannon list collected once that takes milliseconds
city.services[top + 3] = ServiceKind.SnowCannon;
city.budget[top + 3] = 150;
const sprays = activeSnowCannonSprays(city);
ok(sprays.length === 1, "running snow cannon is collected");
const started = performance.now();
for (let i = 0; i < 70_000; i += 1) localSnowDepthAt(city, (i % 600) - 300, ((i * 7) % 600) - 300, 3, sprays);
const spent = performance.now() - started;
ok(spent < 1500, `70 000 snow samples stay fast (${Math.round(spent)} ms)`);
const near = cellCoords(city, top + 3);
const spot = cellToWorld(city, near.x, near.y);
ok(localSnowDepthAt(city, spot.x, spot.z, 3, sprays) === localSnowDepthAt(city, spot.x, spot.z, 3), "same snow depth with and without the prepared list");
city.services[top + 3] = ServiceKind.None;

// 2) Remembered heights follow the terrain
const { x: tx, y: ty } = cellCoords(city, top);
const dry = rawHill(city, tx, ty);
const kept = city.terrain[top + 2];
city.terrain[top + 2] = 1;
ok(rawHill(city, tx, ty) !== dry, "digging water nearby lowers the remembered hill at once");
city.terrain[top + 2] = kept;
ok(rawHill(city, tx, ty) === dry, "filling it up again restores the hill");
const plain = vertexHeight(city, tx, ty);
ok(withStillTerrain(city, () => vertexHeight(city, tx, ty) === plain && vertexHeight(city, tx, ty) === plain), "one draw pass sees the same corner heights");
const road = applyCommand(city, { type: "road", cells: [top] });
ok(road.ok && vertexHeight(city, tx, ty) !== plain, "a road levels the ground right after the draw pass");
applyCommand(city, { type: "bulldoze", cells: [top] });

// 3) Chairlift
const partner = suggestSkiLiftPartner(city, top);
ok(partner !== null, "starting on the summit suggests a valley station");
if (partner !== null) {
  const a = orderSkiLiftStations(city, top, partner);
  const b = orderSkiLiftStations(city, partner, top);
  ok(a.summit === top && b.summit === top && a.valley === partner && b.valley === partner, "the higher station is the summit in either order");
  ok(validateSkiLiftSpan(city, a.valley, a.summit).ok, "the suggestion can be built");
  const up = suggestSkiLiftPartner(city, partner);
  ok(up !== null && heightOf(up) > heightOf(partner), "starting in the valley suggests a summit");
  const c1 = cellCoords(city, a.valley);
  const c2 = cellCoords(city, a.summit);
  const w1 = cellToWorld(city, c1.x, c1.y);
  const w2 = cellToWorld(city, c2.x, c2.y);
  // Water right under the cable: where it runs through the middle of a cell, not along its edge or over a corner
  let mid = -1;
  let inside = -1;
  for (let t = 0.3; t <= 0.7; t += 0.01) {
    const [x, z] = [w1.x + (w2.x - w1.x) * t, w1.z + (w2.z - w1.z) * t];
    const hit = worldToCell(city, x, z)!;
    const at = cellToWorld(city, hit.x, hit.y);
    const room = 5 - Math.max(Math.abs(x - at.x), Math.abs(z - at.z));
    if (room > inside) [inside, mid] = [room, hit.y * city.width + hit.x];
  }
  const before = city.terrain[mid];
  city.terrain[mid] = 1;
  ok(/Wasser/.test(validateSkiLiftSpan(city, a.valley, a.summit).reason ?? ""), "no lift across water");
  city.terrain[mid] = before;
  const built = applyCommand(city, { type: "service", index: a.valley, kind: ServiceKind.SkiLift, summitCell: a.summit });
  ok(built.ok && city.progress?.skiLifts?.[a.valley]?.summitCell === a.summit, "lift is built and remembers its summit");
}

if (failed > 0) {
  console.error(`${failed} FAILED`);
  process.exit(1);
}
console.log("build-speed-tests: ALL PASSED");
