/** Wakeboard cable park: masts, rope, price, guests, saving. */
import assert from "node:assert/strict";
import { applyCommand, cableCarriers, cableCost, cablePath, cableStart, cableTrade, cleanRoutes, createCity, parseCommand, pathPoint, routeProblem, waterAround, type BoatRoute, type Command } from "../shared/src/index.ts";
import { CableTow } from "../client/src/wake/cableTow.ts";
import { cloneProgress } from "../shared/src/progressState.ts";

const city = createCity(64, 64);
city.terrain.fill(1);
city.funds = 20000;
const wet = (x: number, z: number, room: number): boolean => waterAround(city, x, z, room);
const run = (command: Command) => applyCommand(city, command);
const box = [-60, -45, 60, -45, 60, 45, -60, 45];
const park: BoatRoute = { id: 1, name: "Wakeboard-Anlage", points: box, pieces: [0, -45, 1.57, 0], cable: { speed: 1, price: 15 } };

const path = cablePath(box);
assert(path.length > 320 && path.length < 420, `length ${path.length}`);
assert.equal(path.marks.length, 4);
for (let i = 0; i < path.x.length; i += 1) assert(Math.abs(path.x[i]!) < 60.5 && Math.abs(path.z[i]!) < 45.5, "the masts stand outside of the rope");
for (let i = 1; i < path.yaw.length; i += 1) {
  const turn = path.yaw[i]! - path.yaw[i - 1]!;
  assert(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.3, "no kink");
}
for (const [i, mark] of path.marks.entries()) {
  const at = pathPoint(path, mark);
  assert(Math.hypot(at.x - box[i * 2]!, at.z - box[i * 2 + 1]!) > 5, "room between mast and rope");
}
const start = pathPoint(path, cableStart(box));
assert(Math.abs(Math.abs(start.z) - 45) < 1 && Math.abs(start.x) < 25, "the start lies on a straight");
assert(cableCarriers(box) >= 6);

const sent = parseCommand(JSON.parse(JSON.stringify({ type: "route", id: 1, route: park })));
assert(sent);
const first = run(sent);
assert(first.ok && first.spent === cableCost(box) && city.funds === 20000 - first.spent, "building costs money");
assert.deepEqual(cloneProgress(city.progress!).routes, [park], "survives saving");
assert.equal(run({ type: "route", id: 1, route: { ...park, cable: { speed: 2, price: 20 } } }).spent, 0, "price and speed are free");
const wide = box.map((v) => v * 1.2);
assert.equal(run({ type: "route", id: 1, route: { ...park, points: wide } }).spent, cableCost(wide) - cableCost(box), "only what is added");
city.funds = 10;
assert(!run({ type: "route", id: 2, route: { ...park, id: 2 } }).ok, "no money, no park");
assert(run({ type: "route", id: 2, route: { id: 2, name: "Boot", points: box, pieces: [] } }).ok, "boat routes stay free");

for (const cable of [{ speed: 3, price: 15 }, { speed: 1, price: -1 }, { speed: 1, price: 61 }, { speed: 1, price: 1.5 }, 5]) assert.equal(parseCommand({ type: "route", id: 1, route: { ...park, cable } }), null);
assert.equal(cleanRoutes([{ ...park, cable: undefined }])[0]!.cable, undefined, "old routes load as before");
assert(routeProblem(box.slice(0, 4), [], wet, true));
assert(routeProblem(box.map((v) => v / 4), [], wet, true));
assert.equal(routeProblem(box, park.pieces, wet, true), null);

const guests = (price: number, pieces = 1): number => cableTrade(city, { ...park, pieces: Array.from({ length: pieces }, () => park.pieces).flat(), cable: { speed: 1, price } }).visitors;
// Some people live here
for (let i = 0; i < 400; i += 1) { city.zones[i] = 1; city.levels[i] = 3; }
assert(guests(15) > guests(35) && guests(60) === 0, `too dear: ${guests(15)}, ${guests(35)}, ${guests(60)}`);
assert(guests(20, 10) > guests(20, 0), "obstacles attract guests");
console.log("cable-tests: ok");

// Together on one carrier: the one who comes later gets to the carrier of the friend and stays there
{
  const base = { path, start: cableStart(box), side: 3.6, speed: 15.5, jump: false, ski: false, tell: () => undefined };
  const lead = new CableTow({ ...base, mate: null, next: () => 40 });
  const at = (): { x: number; z: number; speed: number } => ({ ...pathPoint(path, lead.s - 15), speed: 15.5 });
  const second = new CableTow({ ...base, mate: { name: "B", at }, next: () => 36 });
  for (let t = 0; t < 400; t += 1) {
    lead.step(0.05);
    second.join(0.05);
    second.step(0.05);
  }
  const off = Math.hypot(lead.state.x - second.state.x, lead.state.z - second.state.z);
  assert(off < 2.5, `same carrier: ${off.toFixed(2)} m apart`);
  assert(lead.laps >= 0 && lead.tight > 15 && lead.tight < 16);
}
console.log("cable-tests: tow ok");
