/** Two players dive from one boat: seats at the boat, shared hold, reward, old saves, what the divers send. npx tsx scripts/dive-coop-tests.ts */
import { strict as assert } from "node:assert";
import { applySea, cleanDiveMessage, cloneSea, createShowTown, MONSTER_BOUNTY, parseCommand, type CityState } from "../shared/src/index.ts";

const city: CityState = createShowTown("schau-kokosbucht")!;
const harbor = city.progress!;
harbor.sea = { seq: 2, boats: [{ id: 1, owner: "Ada", home: 0, x: 0, z: 0, heading: 0, path: [], readyAt: 0, hold: [], divers: [], lastCatch: 0, lastBounty: 0 }], taken: {}, book: {}, tank: [], earned: 0 };
const boat = harbor.sea.boats[0]!;
city.tick = 1000;

assert.ok(applySea(city, { op: "dive", boat: 1, who: "Ada", on: true }).ok);
assert.ok(applySea(city, { op: "dive", boat: 1, who: "Bo", on: true }).ok, "the second diver may go down too");
assert.ok(applySea(city, { op: "dive", boat: 1, who: "Bo", on: true }).ok);
assert.deepEqual(boat.divers, ["Ada", "Bo"], "nobody counts twice");
assert.ok(applySea(city, { op: "catch", boat: 1, species: "sardine" }).ok);
assert.ok(applySea(city, { op: "catch", boat: 1, species: "sardine" }).ok, "both may hit in the same moment");
assert.equal(boat.hold.length, 2, "one hold for both");
assert.equal(applySea(city, { op: "scrap", boat: 1 }).reason, "sea_diving");
assert.ok(applySea(city, { op: "dive", boat: 1, who: "Ada", on: false }).ok);
assert.deepEqual(boat.divers, ["Bo"], "the friend stays down");
assert.equal(applySea(city, { op: "move", boat: 1, x: 5, z: 5 }).reason, "sea_diving", "the boat waits for the last diver");
const before = city.funds;
assert.ok(applySea(city, { op: "bounty", boat: 1 }).ok);
assert.ok(!applySea(city, { op: "bounty", boat: 1 }).ok, "one reward per monster");
assert.equal(city.funds, before + MONSTER_BOUNTY);
applySea(city, { op: "dive", boat: 1, who: "Bo", on: false });
assert.ok(!applySea(city, { op: "bounty", boat: 1 }).ok, "nobody under water, no reward");

// Saves from before carry one name
assert.deepEqual(cloneSea({ boats: [{ id: 1, diver: "Ada" }, { id: 2, diver: "" }, { id: 3, divers: ["A", "B"] }] })!.boats.map((b) => b.divers), [["Ada"], [], ["A", "B"]]);
assert.deepEqual(parseCommand({ type: "sea", sea: { op: "bounty", boat: 1 } }), { type: "sea", sea: { op: "bounty", boat: 1 } });

const p = [1, -4, 3, 0.5, 0.1];
assert.deepEqual(cleanDiveMessage({ p, s: [1, 2, 3], m: [2, 3, 0, -4, 0, 1, 0], t: "x", h: [1, 2, 3, 4], fish: ["s1:2", 5], hit: 9, bite: "y", junk: 1 }), { p, s: [1, 2, 3], m: [2, 3, 0, -4, 0, 1, 0], t: "x", h: [1, 2, 3, 4], fish: ["s1:2"], hit: 3, bite: "y" });
assert.equal(cleanDiveMessage({ p: [1, 2] }), null);
assert.equal(cleanDiveMessage({ p: [1, 2, 3, 4, NaN] }), null);
assert.deepEqual(cleanDiveMessage({ p, m: [9, 3, 0, 0, 0, 0, 0] }), { p });
assert.deepEqual(cleanDiveMessage({ gone: true, p }), { gone: true });
console.log("dive-coop-tests: ok");
