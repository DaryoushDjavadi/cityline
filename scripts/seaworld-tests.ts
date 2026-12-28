/** Meereswelt: unlock, building, keeping and selling fish, tickets, old saves, harpoons, whose hold a catch goes to. npx tsx scripts/seaworld-tests.ts */
import { strict as assert } from "node:assert";
import {
  applyCommand, applySea, canPlace, cloneSea, createShowTown, harpoonLevel, hasSeaworld, parseCommand, seaSpots, seaworldIncome,
  SEA_SPECIES, ServiceKind, TANK_MAX, type CityState, type ResearchBoat,
} from "../shared/src/index.ts";

const city: CityState = createShowTown("schau-siebeninseln")!;
const boatOf = (id: number, owner: string): ResearchBoat => ({ id, owner, home: 0, x: 0, z: 0, heading: 0, path: [], readyAt: 0, hold: [], divers: [], lastCatch: -99, lastBounty: 0 });
city.progress!.sea = { seq: 5, boats: [boatOf(1, "Ada"), boatOf(2, "Bo")], taken: {}, book: {}, tank: [], earned: 0 };
const sea = city.progress!.sea;
city.funds = 1_000_000;
city.tick = 1000;

// A place with a road beside it, once the city knows four kinds
const extra = { kind: ServiceKind.Seaworld };
const old = city.services.indexOf(ServiceKind.Seaworld);
assert.ok(old >= 0, "the ready-made town has one");
assert.ok(applyCommand(city, { type: "bulldoze", cells: [old] }).ok);
const spot = (): number => city.services.findIndex((_, i) => canPlace(city, i, "service", extra));
assert.equal(spot(), -1, "locked without fish");
for (const s of SEA_SPECIES.slice(0, 3)) sea.book[s.id] = 1;
assert.equal(spot(), -1, "three kinds are not enough");
sea.book[SEA_SPECIES[3]!.id] = 1;
const at = spot();
assert.ok(at >= 0, "four kinds open it");
assert.equal(applySea(city, { op: "keep", boat: 1, species: ["sardine"], who: "Ada" }).reason, "sea_no_world");
const place = { type: "service", kind: ServiceKind.Seaworld, index: at } as const;
const money = city.funds;
assert.ok(applyCommand(city, place).ok);
assert.ok(hasSeaworld(city));
assert.ok(city.funds < money);
assert.equal(city.services.filter((k) => k === ServiceKind.SeaworldPart).length, 8);
assert.equal(spot(), -1, "only one");

// Keeping
const fish = SEA_SPECIES[0]!.id;
const other = SEA_SPECIES[1]!.id;
sea.boats[0]!.hold = [fish, fish, other, "truhe"];
assert.ok(!applySea(city, { op: "keep", boat: 1, species: ["truhe"], who: "Ada" }).ok, "a chest is no fish");
assert.ok(!applySea(city, { op: "keep", boat: 1, species: [other, other], who: "Ada" }).ok, "not more than there are");
assert.equal(sea.boats[0]!.hold.length, 4, "nothing lost when refused");
assert.equal(seaworldIncome(city), 0);
assert.ok(applySea(city, { op: "keep", boat: 1, species: [fish, other], who: "Ada" }).ok);
assert.deepEqual(sea.boats[0]!.hold, [fish, "truhe"]);
assert.deepEqual(sea.tank.map((f) => [f.species, f.by]), [[fish, "Ada"], [other, "Ada"]]);
const two = seaworldIncome(city);
assert.ok(two > 0);
const before = city.funds;
assert.ok(applySea(city, { op: "untank", fish: sea.tank[1]!.id }).ok);
assert.ok(city.funds > before);
assert.ok(seaworldIncome(city) < two);
assert.ok(!applySea(city, { op: "untank", fish: 9999 }).ok);
while (sea.tank.length < TANK_MAX) sea.tank.push({ id: sea.seq++, species: fish, by: "Bo" });
assert.equal(applySea(city, { op: "keep", boat: 1, species: [fish], who: "Ada" }).reason, "sea_tank");

// Pulling it down: all nine cells free, the fish wait
const part = city.services.indexOf(ServiceKind.SeaworldPart);
assert.ok(applyCommand(city, { type: "bulldoze", cells: [part] }).ok);
assert.ok(!hasSeaworld(city));
assert.ok(!city.services.includes(ServiceKind.SeaworldPart));
assert.equal(sea.tank.length, TANK_MAX);
assert.equal(seaworldIncome(city), 0);

// Diving along: into the own hold when the own boat is there, else into the friend's
sea.boats[0]!.hold = [];
applySea(city, { op: "dive", boat: 1, who: "Ada", on: true });
applySea(city, { op: "dive", boat: 1, who: "Bo", on: true });
assert.ok(applySea(city, { op: "catch", boat: 1, species: fish, into: 2 }).ok);
assert.deepEqual([sea.boats[0]!.hold.length, sea.boats[1]!.hold.length], [0, 1], "own boat");
city.tick += 100;
assert.ok(applySea(city, { op: "catch", boat: 1, species: fish, into: 77 }).ok);
city.tick += 100;
assert.ok(applySea(city, { op: "catch", boat: 1, species: fish }).ok);
assert.deepEqual([sea.boats[0]!.hold.length, sea.boats[1]!.hold.length], [2, 1], "no own boat");

// Saves from before, broken values, commands
assert.deepEqual(cloneSea({ boats: [], book: {} })!.tank, []);
assert.deepEqual(cloneSea({ boats: [], tank: [{ id: 3, species: fish, by: "A" }, { id: 4, species: "ufo", by: "A" }, null] })!.tank, [{ id: 3, species: fish, by: "A" }]);
for (const op of [{ op: "keep", boat: 1, species: [fish], who: "" }, { op: "catch", boat: 1, species: fish, into: 2 }]) {
  const parsed = parseCommand({ type: "sea", sea: op }) as { sea: Record<string, unknown> } | null;
  assert.equal(parsed?.sea.op, op.op);
}
assert.equal(parseCommand({ type: "sea", sea: { op: "keep", boat: 1, species: [4] } }), null);
assert.deepEqual([0, 9, 10, 29, 30, 74, 75, 900].map(harpoonLevel), [0, 0, 1, 1, 2, 2, 3, 3]);
const spots = seaSpots(city);
assert.ok(spots.fish.length > 16 && spots.fish.every((f) => Number.isFinite(f.x + f.z) && f.count > 0), "a big sea has many schools");
console.log("seaworld-tests: ok");
