/** Houses may stand on the first row at the sea; the sand comes back when they go. */
import assert from "node:assert/strict";
import { applyCommand, cellIndex, createCity, isBeach, isRoad, isWater, nearRoad, ServiceKind, type Command } from "../shared/src/index.ts";

const city = createCity(undefined, undefined, { seed: 4242, biome: "temperate" });
city.funds = 1e7;
city.wood = 500;
const run = (command: Command) => {
  const result = applyCommand(city, command);
  assert.ok(result.ok, `${JSON.stringify(command).slice(0, 90)}: ${result.reason}`);
};
const pair: [number, number][] = [];
for (let y = 4; y < city.height - 4 && pair.length < 3; y += 1) {
  for (let x = 4; x < city.width - 4 && pair.length < 3; x += 1) {
    const sand = cellIndex(city, x, y);
    const road = cellIndex(city, x, y - 1);
    if (!isBeach(city, sand) || isWater(city, road) || isBeach(city, road) || isRoad(city, road) || nearRoad(city, sand)) continue;
    pair.push([sand, road]);
  }
}
assert.equal(pair.length, 3);
for (const [, road] of pair) run({ type: "road", cells: [road] });
const [a, b, c] = pair.map(([sand]) => sand) as [number, number, number];
run({ type: "build", cells: [a], kind: "cottage" });
assert.ok(!isBeach(city, a) && city.levels[a] === 1, "a house right at the water");
run({ type: "move", from: a, to: b });
assert.ok(isBeach(city, a) && !isBeach(city, b), "moving along the shore gives the sand back");
run({ type: "bulldoze", cells: [b] });
assert.ok(isBeach(city, b), "and so does tearing down");
run({ type: "service", index: c, kind: ServiceKind.Park });
assert.ok(!isBeach(city, c), "a park at the sea");
assert.ok(!applyCommand(city, { type: "service", index: a, kind: ServiceKind.SnowCannon }).ok, "no snow cannon on the beach");
console.log("shore-build-tests ok");
