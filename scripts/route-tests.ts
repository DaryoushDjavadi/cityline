/** Boat routes with their obstacles: saved in the city, checked by the server, ridden by the boat. */
import assert from "node:assert/strict";
import { applyCommand, cleanRoutes, createCity, deckHeight, isWater, parseCommand, routePath, routeProblem, waterAround, WAKE_KINDS, WAKE_SHAPES, type BoatRoute, type CityState, type Command } from "../shared/src/index.ts";
import { cloneProgress } from "../shared/src/progressState.ts";

const city: CityState = createCity(64, 64);
city.terrain.fill(1);
const wet = (x: number, z: number, room: number): boolean => waterAround(city, x, z, room);
const run = (command: Command) => applyCommand(city, command);
const ring = (r: number): number[] => Array.from({ length: 8 }, (_, i) => [Math.round(Math.sin((i / 8) * 6.2832) * r), Math.round(Math.cos((i / 8) * 6.2832) * r)]).flat();
const route: BoatRoute = { id: 1, name: "Hausrunde", points: ring(90), pieces: [101, 0, 0, 0, -101, 0, 3.14, 4] };

const sent = parseCommand(JSON.parse(JSON.stringify({ type: "route", id: 1, route })));
assert(sent && sent.type === "route");
assert(run(sent).ok);
assert.equal(city.progress!.routes!.length, 1);
assert.deepEqual(cloneProgress(city.progress!).routes, city.progress!.routes, "survives saving");
assert(run({ type: "route", id: 1, route: { ...route, name: "Neu" } }).ok);
assert.equal(city.progress!.routes![0]!.name, "Neu");
assert.equal(city.progress!.routes!.length, 1);

// Nonsense stays outside
for (const bad of [{ ...route, name: " " }, { ...route, points: ring(90).slice(0, 4) }, { ...route, pieces: [1, 2, 3, 9] }, { ...route, pieces: [1, 2, 3] }, { ...route, points: [NaN, ...ring(90).slice(1)] }, { ...route, id: 2 }]) {
  assert.equal(parseCommand({ type: "route", id: 1, route: bad }), null, JSON.stringify(bad).slice(0, 80));
}
assert.equal(cleanRoutes([route, route, null, 5]).length, 1);
assert(routeProblem(ring(12), [], wet), "too small");
assert(routeProblem(ring(600), [], wet), "outside the map");

// Land in the way
const land = city.terrain.findIndex((_, i) => i % 64 === 32 && Math.floor(i / 64) === 41);
city.terrain[land] = 0;
assert(!isWater(city, land));
assert.equal(routeProblem(route.points, [], wet)?.text, "Hier läuft das Boot auf Grund.");
assert(!run({ type: "route", id: 2, route: { ...route, id: 2 } }).ok);
assert(run({ type: "route", id: 1, route: null }).ok);
assert.equal(city.progress!.routes, undefined);
assert(!run({ type: "route", id: 1, route: null }).ok);

const path = routePath(route.points);
assert(path.loop && Math.abs(path.length - Math.PI * 180) < 25);
for (const kind of WAKE_KINDS) {
  const tops = Array.from({ length: 101 }, (_, i) => deckHeight(kind, i / 100));
  assert(Math.abs(Math.max(...tops) - WAKE_SHAPES[kind].height) < 0.02, kind);
  assert(tops[0]! < 0.05, `${kind} starts at the water`);
  for (let i = 1; i < 101; i += 1) assert(Math.abs(tops[i]! - tops[i - 1]!) < 0.2, `${kind} has no step`);
}
console.log("route tests ok");
