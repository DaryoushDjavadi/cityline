import assert from "node:assert/strict";
import {
  applyCommand, cleanRunPoints, cloneRunSnow, liftRuns, cellsWith, cityToSave, computeSkiRunRoute, createShowTown, isOnRun, layRuns, pisteNear, pistePoint, runFacts, runPath, sampleGroundHeight,
  sampleLiveTerrainHeight, parseCommand, saveToCity, ServiceKind, skiRuns, RUN_STEP, TERRAIN_DELTA_STEP,
} from "../shared/src/index.ts";

const town = createShowTown("schau-gipfelbach");
const lifts = cellsWith(town.services, ServiceKind.SkiLift);
const run = (cell: number): number[] => town.progress!.skiLifts![cell]!.run!;

for (const cell of lifts) {
  const route = computeSkiRunRoute(town, cell, true);
  const { mean, steepest, length } = runFacts(town, route);
  assert.ok(length > 60 && mean < 0.5 && steepest < 0.75, `run ${cell} is gentle: ${length} m, ${mean}, ${steepest}`);
  // Along the curve the direction is right and the nearest place is found again
  for (let along = 10; along < length - 10; along += 17) {
    const at = pistePoint(route, along);
    assert.ok(Math.abs(pisteNear(route, at.x, at.z).along - along) <= RUN_STEP * 2);
    const a = pistePoint(route, along + 1);
    const b = pistePoint(route, along - 1);
    const side = pistePoint(route, along, 5);
    assert.ok(Math.abs((b.x - a.x) * (side.x - at.x) + (b.z - a.z) * (side.z - at.z)) < 1.6, "sideways is sideways");
  }
}
assert.ok([...town.services].every((kind, i) => kind !== ServiceKind.SnowCannon || !isOnRun(town, skiRuns(town), i)), "cannons stand beside the runs");

const cell = lifts[0]!;
const before = [...run(cell)];
const snow = JSON.stringify(town.terrainDeltas!.s);

// Raise a point: snow grows there, houses and roads keep their ground
const i = 3 * Math.floor(before.length / 6);
const high = [...before];
high[i + 2] = 12;
const y0 = sampleLiveTerrainHeight(town, before[i]!, before[i + 1]!);
const roads = [...town.roads.keys()].filter((k) => town.roads[k]).map((k) => [((k % town.width) + 0.5 - town.width / 2) * 10, (Math.floor(k / town.width) + 0.5 - town.height / 2) * 10] as const);
const roadY = roads.map(([x, z]) => sampleLiveTerrainHeight(town, x, z));
assert.ok(applyCommand(town, { type: "piste", index: cell, points: high }).ok);
const y1 = sampleLiveTerrainHeight(town, before[i]!, before[i + 1]!);
assert.ok(y1 > y0 + 4 && y1 >= sampleGroundHeight(town, before[i]!, before[i + 1]!) + 9, `raised: ${y0} → ${y1}`);
roads.forEach(([x, z], k) => assert.ok(Math.abs(sampleLiveTerrainHeight(town, x, z) - roadY[k]!) < 0.01, "roads stay"));

// A new point, then back: exactly the snow from before
const more = [...before];
more.splice(i, 0, (before[i - 3]! + before[i]!) / 2 + 9, (before[i - 2]! + before[i + 1]!) / 2 + 9, 0);
assert.ok(applyCommand(town, { type: "piste", index: cell, points: more }).ok && run(cell).length === before.length + 3);
assert.ok(applyCommand(town, { type: "piste", index: cell, points: before }).ok);
assert.equal(JSON.stringify(Object.entries(town.terrainDeltas!.s!).sort()), JSON.stringify(Object.entries(JSON.parse(snow)).sort()), "taking a change back takes its snow away");

// Saved, loaded, and not planned a second time
const again = saveToCity(JSON.parse(JSON.stringify(cityToSave(town, "Test", "test"))))!;
assert.deepEqual(again.progress!.skiLifts![cell]!.run, before);
assert.deepEqual(again.terrainDeltas!.s, town.terrainDeltas!.s);

// A second run: own line, own snow, own place in the list; gone again without a trace
{
  const first = [...run(cell)];
  const shift = first.map((v, k) => (k % 3 === 0 && k > 0 && k < first.length - 3 ? v + 34 : v));
  const count = skiRuns(town).length;
  assert.equal(applyCommand(town, { type: "piste", index: cell, points: shift, run: 2 }).ok, false, "no gap in the list");
  assert.ok(applyCommand(town, { type: "piste", index: cell, points: shift, run: 1 }).ok);
  assert.equal(skiRuns(town).length, count + 1);
  assert.deepEqual(run(cell), first, "the first run stays");
  const two = liftRuns(town, cell)[1]!;
  assert.equal(two.run, 1);
  assert.ok([...town.services].every((kind, i) => kind !== ServiceKind.SnowCannon || !isOnRun(town, [two], i)), "cannons make room for the new run");
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(town, "Test", "test"))))!;
  assert.deepEqual(loaded.progress!.skiLifts![cell]!.more, town.progress!.skiLifts![cell]!.more);
  assert.deepEqual(parseCommand({ type: "piste", index: cell, points: shift, run: 1 }), { type: "piste", index: cell, points: cleanRunPoints(shift), run: 1 });
  assert.equal(parseCommand({ type: "piste", index: cell, points: shift, run: 9 }), null);
  assert.ok(applyCommand(town, { type: "piste", index: cell, points: null, run: 1 }).ok);
  assert.equal(skiRuns(town).length, count);
  assert.equal(town.progress!.skiLifts![cell]!.more, undefined);
}

// Nonsense from outside
assert.equal(parseCommand({ type: "piste", index: cell, points: [1, 2, "x", 4, 5, 6] }), null);
assert.equal(parseCommand({ type: "piste", index: cell, points: [1, 2, NaN, 4, 5, 6] }), null);
assert.equal(applyCommand(town, { type: "piste", index: cell, points: [0, 0, 0, 400, 400, 0] }).ok, false, "a run stays with its lift");
assert.equal(applyCommand(town, { type: "piste", index: 5, points: before }).ok, false);
assert.ok(runPath([0, 0, 0, 0, 5, 0]).length > 0);

assert.equal(cleanRunPoints([0, 0, -20, 20, 20, -12])![2], -20);
assert.equal(cleanRunPoints([0, 0, -35, 20, 20, 0])![2], -20);
const deepSteps = Math.round(-20 / TERRAIN_DELTA_STEP);
const copied = cloneRunSnow({ "12": deepSteps, "13": -60 })!;
assert.equal(copied["12"], deepSteps, "cloneRunSnow keeps -20 m snow");
assert.equal(copied["13"], -60);
const carved = [...before];
carved[i + 2] = -20;
assert.ok(applyCommand(town, { type: "piste", index: cell, points: carved }).ok);
const savedDeep = saveToCity(JSON.parse(JSON.stringify(cityToSave(town, "Tief", "tief"))))!;
const minS = Math.min(...Object.values(savedDeep.terrainDeltas!.s!));
assert.ok(minS <= Math.round(-10 / TERRAIN_DELTA_STEP), `deep piste survives save (${minS})`);

// An old save without a run gets one
delete town.progress!.skiLifts![cell]!.run;
delete town.terrainDeltas!.s;
layRuns(town);
assert.ok(run(cell).length >= 6 && Object.keys(town.terrainDeltas!.s!).length > 50);

// Without its lift the snow goes as well
for (const lift of lifts) applyCommand(town, { type: "bulldoze", cells: [lift] });
assert.equal(town.terrainDeltas?.s, undefined, "no lift, no snow");
console.log("piste-tests ok");
