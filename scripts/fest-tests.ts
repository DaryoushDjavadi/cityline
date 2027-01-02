/** Feasts, weather of the storms and many decorations at once. */
import assert from "node:assert/strict";
import { applyCommand, bigFest, contestRivals, createCity, DAY_TICKS, FEST_INFO, festCells, festFireworks, festProblem, parseCommand, ServiceKind, climateAt, isBeach, isWater, isRoad, type CityState, type Command } from "../shared/src/index.ts";
import { stepFests } from "../shared/src/fests.ts";

const city: CityState = createCity(48, 48, { seed: 4242 });
city.funds = 50_000;
const run = (command: Command) => applyCommand(city, command);
const free = city.levels.findIndex((_, i) => i % 48 > 4 && i % 48 < 30 && i > 48 * 6 && [0, 1, 2, 3, 48, 49, 50, 51].every((d) => !isWater(city, i + d) && !isBeach(city, i + d) && !isRoad(city, i + d)));
assert(free > 0);
const at = { x: ((free % 48) - 23.5) * 10, z: (Math.floor(free / 48) - 23.5) * 10 };

assert.equal(festProblem(city, "fest", at.x, at.z), null);
assert(run({ type: "fest", kind: "fest", ...at }).ok);
const fest = bigFest(city)!;
assert.equal(city.funds, 50_000 - FEST_INFO.fest.cost);
assert.equal(festCells(city, fest).length, 4);
assert(!run({ type: "fest", kind: "concert", ...at }).ok, "one big feast at a time");
assert.equal(city.funds, 50_000 - FEST_INFO.fest.cost, "a refused feast costs nothing");
assert(contestRivals(fest).every((rival, i, all) => rival.score > 0 && (i === 0 || rival.score <= all[i - 1]!.score)));
assert(Array.from({ length: DAY_TICKS }, (_, t) => festFireworks(fest, fest.from + t)).some(Boolean), "fireworks some time of the night");
city.tick = fest.until;
stepFests(city);
assert.equal(bigFest(city), null, "over after its time");
assert(!run({ type: "festEnd", id: 99 }).ok);

// Built over: the feast goes
run({ type: "fest", kind: "market", ...at });
const cell = festCells(city, bigFest(city)!)[0]!;
assert(run({ type: "road", cells: [cell] }).ok);
stepFests(city);
assert.equal(bigFest(city), null);
city.funds = 10;
assert.match(festProblem(city, "fest", at.x, at.z)!, /Stadtkasse/);
city.funds = 1e6;

// Many lamps at once
const parse = parseCommand;
const cells = [free + 48 * 2, free + 48 * 2 + 1, free + 48 * 2 + 2].filter((i) => !isRoad(city, i));
const sent = parse({ type: "service", index: cells[0], kind: ServiceKind.Park, cells: [...cells, -4, "x"] });
assert(sent && sent.type === "service");
assert.deepEqual(sent.cells, cells);
assert(run({ type: "road", cells: cells.map((i) => i + 48) }).ok);
const before = city.funds;
const done = run(sent);
assert(done.ok, JSON.stringify(done));
assert.equal(done.applied.length, cells.length);
assert(before - city.funds === done.spent && done.spent > 0);
const school = parse({ type: "service", index: cells[0], kind: ServiceKind.School, cells });
assert(school && school.type === "service" && !school.cells, "big buildings one by one");
assert(!parse({ type: "fest", kind: "unknown", x: 0, z: 0 }));

const extras = new Set<string | null>();
for (let t = 0; t < DAY_TICKS * 400; t += 20) extras.add(climateAt(t).extra);
assert(extras.has("storm") && extras.has("fog") && extras.has(null));
console.log("fest-tests: ok");
