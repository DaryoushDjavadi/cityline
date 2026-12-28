/** Moving, building and tearing down on top of a power line leaves the line alone. */
import assert from "node:assert/strict";
import { applyCommand, cellIndex, createCity, isLine, POWER_BIT, refreshUtilities, ServiceKind, Zone, type CityState, type Command } from "../shared/src/index.ts";

const city = createCity(undefined, undefined, { seed: 4242, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
city.funds = 1e6;
city.wood = 200;
const at = (x: number, y: number) => cellIndex(city, x, y);
const run = (c: CityState, command: Command) => {
  const result = applyCommand(c, command);
  refreshUtilities(c);
  assert.ok(result.ok, `${JSON.stringify(command).slice(0, 90)}: ${result.reason}`);
};
const row = Array.from({ length: 12 }, (_, i) => at(30 + i, 41));
for (const y of [39, 40, 41, 42]) for (let x = 28; x < 46; x += 1) city.terrain[at(x, y)] = 0;
run(city, { type: "road", cells: Array.from({ length: 14 }, (_, i) => at(29 + i, 40)) });
run(city, { type: "line", cells: row });
run(city, { type: "service", index: at(29, 41), kind: ServiceKind.Power });
run(city, { type: "build", cells: [at(33, 39)], kind: "cottage" });
const home = at(33, 39);
const lines = city.lines.slice();
const same = (what: string) => assert.deepEqual([...city.lines], [...lines], what);

const end = row.at(-1)!;
const lit = () => (city.utility[end]! & POWER_BIT) !== 0;
assert.ok(lit(), "the end of the line has power");
run(city, { type: "move", from: home, to: row[4]! });
same("a house on the line does not cut it");
assert.ok(lit(), "power passes below the house");
assert.ok((city.utility[row[4]!]! & POWER_BIT) !== 0, "and the house has some too");
run(city, { type: "move", from: row[4]!, to: row[7]! });
same("moving along the line leaves no gap");
run(city, { type: "move", from: row[7]!, to: home });
same("moving away gives the line back");
run(city, { type: "build", cells: [row[5]!], kind: "cottage" });
same("building on the line keeps it");
run(city, { type: "bulldoze", cells: [row[5]!] });
same("tearing the house down keeps it");
assert.equal(city.zones[row[5]!], Zone.None);
run(city, { type: "bulldoze", cells: [row[5]!] });
assert.ok(!isLine(city, row[5]!), "the second click takes the line");

// Older saves: the piece below the house is missing and comes back once it moves
run(city, { type: "line", cells: [row[5]!] });
run(city, { type: "strip", layer: "line", cells: [row[5]!] });
run(city, { type: "move", from: home, to: row[5]! });
assert.ok(!isLine(city, row[5]!));
run(city, { type: "move", from: row[5]!, to: home });
same("a gap from an older save is closed");
// Beside two lines that only pass by nothing is added
run(city, { type: "move", from: home, to: at(35, 39) });
run(city, { type: "move", from: at(35, 39), to: home });
same("no new line where none was");
console.log("move-line-tests ok");
