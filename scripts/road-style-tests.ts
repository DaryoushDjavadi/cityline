/** Trees, lanterns and concrete on single streets. */
import assert from "node:assert/strict";
import { applyCommand, avenueLantern, cellIndex, changeRoadStyles, cloneProgress, cleanRoadStyle, createCity, isBridge, isPlaza, isRoad, packRoad, parseCommand, PLAIN_STYLE, readRoad, roadLamp, roadTrees, squareOf, streetOf, type CityState } from "../shared/src/index.ts";

const flat = (): CityState => {
  const city = createCity(40, 40);
  city.funds = 1e9;
  city.terrain.fill(0);
  return city;
};
const row = (city: CityState, y: number, x0: number, x1: number): number[] => Array.from({ length: x1 - x0 + 1 }, (_, i) => cellIndex(city, x0 + i, y));
const col = (city: CityState, x: number, y0: number, y1: number): number[] => Array.from({ length: y1 - y0 + 1 }, (_, i) => cellIndex(city, x, y0 + i));
const city = flat();
const street = row(city, 10, 5, 20);
assert.ok(applyCommand(city, { type: "road", cells: street }).ok);
assert.ok(applyCommand(city, { type: "road", cells: col(city, 12, 10, 18) }).ok);
assert.ok(applyCommand(city, { type: "avenue", cells: row(city, 30, 5, 16) } as never).ok);
const avenue = row(city, 30, 5, 16);

// As built nothing is different from before
for (let i = 0; i < city.roads.length; i += 1) {
  const old = avenue.includes(i) && !isBridge(city, i) && (i % 40 + Math.floor(i / 40)) % 3 === 0;
  assert.equal(avenueLantern(city, i), old);
  if (isRoad(city, i)) assert.deepEqual(roadTrees(city, i), avenue.includes(i) ? { kind: 0, at: [-2.6, 2.6] } : null);
}
assert.deepEqual([...streetOf(city, street[3]!)].sort((a, b) => a - b), street, "straight on over the crossing, not into the side street");
assert.equal(streetOf(city, cellIndex(city, 12, 15)).length, 9);
assert.deepEqual(squareOf(city, street[3]!), []);

const style = packRoad({ ...PLAIN_STYLE, trees: 5, treeMuch: 2, lamps: 3, lampMuch: 2 });
assert.deepEqual(readRoad(style), { trees: 5, treeMuch: 2, lamps: 3, lampMuch: 2, top: 0 });
const before = city.funds;
assert.ok(applyCommand(city, { type: "roadStyle", cells: street, style }).ok);
assert.equal(city.funds, before);
assert.equal(roadTrees(city, street[0]!)!.at.length, 4);
assert.ok(street.every((cell) => roadLamp(city, cell) === 3));
assert.ok(!applyCommand(city, { type: "roadStyle", cells: street, style }).ok, "the same again changes nothing");
assert.ok(!applyCommand(city, { type: "roadStyle", cells: [0, 1], style }).ok, "only on streets");
// Trees and lanterns apart from each other
applyCommand(city, { type: "roadStyle", cells: avenue, style: packRoad({ ...PLAIN_STYLE, lamps: 1 }) });
assert.ok(avenue.every((cell) => !avenueLantern(city, cell) && roadTrees(city, cell)?.kind === 0));
// Two streets side by side become one square
const both = [...row(city, 24, 20, 27), ...row(city, 25, 20, 27)];
applyCommand(city, { type: "road", cells: both });
assert.equal(squareOf(city, both[2]!).length, 16);
applyCommand(city, { type: "roadStyle", cells: squareOf(city, both[2]!), style: packRoad({ ...PLAIN_STYLE, top: 1 }) });
assert.ok(both.every((cell) => isPlaza(city, cell)));
// Saved and read again, nonsense thrown out, a street that is gone is forgotten
const again = cloneProgress(JSON.parse(JSON.stringify(city.progress)))!;
assert.deepEqual(again.roads, city.progress!.roads);
assert.equal(cloneProgress({ ...JSON.parse(JSON.stringify(city.progress)), roads: { x: 3, 7: -1, 8: 9e9 } })!.roads, undefined);
city.roads[both[0]!] = 0;
assert.ok(!(both[0]! in changeRoadStyles(city, [both[1]!], 0).next!));
for (const bad of [{ cells: [], style: 0 }, { cells: [1], style: -1 }, { cells: [1.5], style: 0 }, { cells: "1", style: 0 }, { cells: [1], style: 1e9 }, { cells: Array(401).fill(1), style: 0 }]) assert.equal(parseCommand({ type: "roadStyle", ...bad }), null);
assert.equal(cleanRoadStyle(7), 0, "a kind that does not exist is as built");
console.log("road-style-tests: ok");
