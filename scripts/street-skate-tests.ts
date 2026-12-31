/** Ramps and rails standing free in the city: rules, price, saving, two players, riding. */
import assert from "node:assert/strict";
import { applyCommand, cellIndex, cellToWorld, cloneProgress, createCity, parseCommand, ServiceKind, SKATE_SHAPES, STREET_MAX, streetPieces, streetProblem, streetTop, type SkatePiece } from "../shared/src/index.ts";
import { streetGround, streetY } from "../client/src/render/roadTiles.ts";
import { CitySkateWorld } from "../client/src/walk/skateRide.ts";
import { SkateBody } from "../client/src/walk/skatePhysics.ts";

const city = createCity(24, 24);
city.terrain.fill(0);
city.funds = 50_000;
const road = Array.from({ length: 12 }, (_, i) => cellIndex(city, 12, 6 + i));
assert.ok(applyCommand(city, { type: "road", cells: road }).ok);
const mid = cellToWorld(city, 12, 12);
const P = (k: SkatePiece["k"], x: number, z: number, r = 0): SkatePiece => ({ k, x: mid.x + x, z: mid.z + z, r, c: 0 });

const put = (fresh: SkatePiece[], gone: SkatePiece[] = []) => {
  const command = parseCommand(JSON.parse(JSON.stringify({ type: "street", gone, fresh })))!;
  assert.ok(command);
  return applyCommand(city, command);
};
const funds = city.funds;
const rail = P("rail", 0, 0);
const kicker = P("kicker", 0, -9);
assert.ok(put([rail, kicker]).ok);
assert.equal(city.funds, funds - SKATE_SHAPES.rail.cost - SKATE_SHAPES.kicker.cost);
assert.equal(streetPieces(city).length, 2);
assert.equal(streetPieces(city), streetPieces(city), "looked up once");
assert.ok(streetTop(city, kicker.x, kicker.z + 1) > 0.3 && streetTop(city, kicker.x + 3, kicker.z) === 0);
assert.ok(Math.abs(streetY(city, kicker.x, kicker.z + 1) - streetGround(city, kicker.x, kicker.z + 1) - streetTop(city, kicker.x, kicker.z + 1)) < 1e-9);

// Moving is free, the other player's piece stays, taking away gives half back
const own = P("bench", 6, 0);
assert.ok(put([own]).ok);
const before = city.funds;
assert.ok(put([{ ...rail, x: rail.x + 1 }], [rail]).ok);
assert.equal(city.funds, before);
assert.equal(streetPieces(city).length, 3);
assert.ok(put([], [own]).ok);
assert.equal(city.funds, before + SKATE_SHAPES.bench.cost / 2);
assert.ok(put([], [own]).ok);
assert.equal(city.funds, before + SKATE_SHAPES.bench.cost / 2, "nothing for a piece that is not there");

// Saved and loaded
const back = cloneProgress(JSON.parse(JSON.stringify(city.progress)));
assert.deepEqual(back?.street, city.progress?.street);

// Not on the sea, not off the island, not in a house, no bowl, not without end
city.terrain[cellIndex(city, 3, 3)] = 1;
city.revision += 1;
const sea = cellToWorld(city, 3, 3);
assert.equal(streetProblem(city, { ...rail, x: sea.x, z: sea.z }), null);
assert.ok(streetProblem(city, { ...rail, x: 5000 }));
assert.equal(parseCommand({ type: "street", gone: [], fresh: [{ k: "bowl", x: 0, z: 0, r: 0, c: 0 }] })!.type, "street");
assert.ok(put([P("rail", 0, 6), { ...rail, x: sea.x, z: sea.z }]).ok);
assert.equal(streetPieces(city).length, 4);
const many = Array.from({ length: STREET_MAX }, (_, i) => P("bench", 20 + (i % 10), Math.floor(i / 10) * 3));
assert.equal(put(many).ok, false);
city.funds = 10;
assert.equal(put([P("vert", 20, 0)]).reason, "funds");
city.funds = 50_000;

// A house on top hides a piece, and it comes back afterwards
const lot = cellIndex(city, 13, 12);
const side = P("bench", 10, 0);
assert.ok(put([side]).ok);
const count = streetPieces(city).length;
city.services[lot] = ServiceKind.School;
city.revision += 1;
assert.equal(streetPieces(city).length, count - 1);
city.services[lot] = ServiceKind.None;
city.revision += 1;
assert.equal(streetPieces(city).length, count);

// Riding: over the kicker into the air, and a grind on the rail
{
  put([rail], [{ ...rail, x: rail.x + 1 }]);
  const world = new CitySkateWorld(city);
  assert.ok(world.lines.length >= 1);
  assert.equal(world.rough(rail.x, rail.z), false);
  const board = new SkateBody(world);
  board.place(mid.x, mid.z - 20, 0);
  let air = 0;
  for (let t = 0; t < 5; t += 1 / 60) {
    board.step(1 / 60, { steer: 0, push: 1, crouch: false, grab: false, hold: false });
    if (board.mode === "air") air = Math.max(air, board.y - streetGround(city, board.x, board.z));
  }
  assert.ok(air > 0.8, `kicker lifts ${air}`);
  const rider = new SkateBody(world);
  put([], [kicker]);
  world.refresh(city);
  rider.world = world;
  rider.place(mid.x, mid.z - 14, 0);
  let ground = 0;
  let popped = false;
  for (let t = 0; t < 6; t += 1 / 60) {
    if (!popped && rider.z > mid.z - 5 && rider.mode === "ground") popped = rider.pop(1, null, false);
    rider.step(1 / 60, { steer: 0, push: 1, crouch: false, grab: false, hold: false });
    if (rider.mode === "grind") ground += 1;
  }
  assert.ok(ground > 10, `grind ${ground}`);
}
console.log("street-skate-tests: ok");
