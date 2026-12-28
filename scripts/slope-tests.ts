/** Snow cannons stand beside the runs, walking starts where one clicked, ready-made towns do not count for a level. */
import assert from "node:assert/strict";
import { SHOW_TOWNS, ServiceKind, applyCommand, canPlace, cellToWorld, cityGroundY, cityToSave, cityWalkNear, createShowTown, isOnRun, isReadyMade, saveToCity, showTownCode, skiRuns, vertexHeight } from "../shared/src/index.ts";

const onRuns = (city: ReturnType<typeof createShowTown>): number =>
  [...city.services].filter((kind, i) => kind === ServiceKind.SnowCannon && isOnRun(city, skiRuns(city), i)).length;

for (const town of SHOW_TOWNS) {
  assert.ok(isReadyMade(showTownCode(town)) && isReadyMade(`${showTownCode(town)}-2`));
  const city = createShowTown(town.id);
  assert.equal(onRuns(city), 0, `${town.name}: cannon on a run`);
  const cells = [...city.services.keys()].filter((i) => city.services[i] === ServiceKind.None && isOnRun(city, skiRuns(city), i));
  assert.ok(cells.length > 20);
  for (const cell of cells) assert.ok(!canPlace(city, cell, "service", { kind: ServiceKind.SnowCannon }));
  // An older save with a cannon right on the run
  const at = cells.find((i) => !city.roads[i] && !city.zones[i] && !city.terrain[i])!;
  const before = [...city.services].filter((kind) => kind === ServiceKind.SnowCannon).length;
  city.services[at] = ServiceKind.SnowCannon;
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "x"))))!;
  assert.equal(onRuns(loaded), 0);
  assert.equal([...loaded.services].filter((kind) => kind === ServiceKind.SnowCannon).length, before + 1, "the cannon moved, it is not gone");
  city.services[at] = ServiceKind.None;
  assert.ok(!applyCommand(city, { type: "service", index: at, kind: ServiceKind.SnowCannon }).ok);

  for (let y = 2; y < city.height - 2; y += 3) for (let x = 2; x < city.width - 2; x += 3) {
    if (vertexHeight(city, x, y) < 14) continue;
    const spot = cityWalkNear(city, x, y);
    const middle = cellToWorld(city, x, y);
    assert.ok(spot, `${town.name} ${x}/${y}: nowhere to stand`);
    assert.ok(Math.hypot(spot.x - middle.x, spot.z - middle.z) <= 20 && Math.abs(cityGroundY(city, spot.x, spot.z) - cityGroundY(city, middle.x, middle.z)) < 8);
  }
}
assert.ok(!isReadyMade("claudehausen"));
console.log("slope-tests: ok");
