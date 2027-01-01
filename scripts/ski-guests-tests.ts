/** Guests of a lift go round: wait, move up, ride up, come down, queue again. Nobody gets lost, and the snow park is ridden. */
import assert from "node:assert/strict";
import * as THREE from "three";
import { pistePoint, runPath, ServiceKind, type FunparkObstacle, type SkiRunRoute } from "../shared/src/index.ts";
import { PisteLayer } from "../client/src/render/skiPiste.ts";
import { GUEST_LOOKS, SkiCrowds, type LiftPlace } from "../client/src/render/skiGuests.ts";

let checks = 0;
const ok = (value: unknown, text: string): void => {
  assert.ok(value, text);
  checks += 1;
};

// A straight run on an even slope, 200 m long, without a city around it
const path = runPath([0, 200, 0, 0, 100, 0, 0, 0, 0]);
const route = { liftCell: 7, path } as unknown as SkiRunRoute;
const layer = new PisteLayer(() => new THREE.BoxGeometry()) as PisteLayer & { runs: unknown[]; riderMeshes: THREE.InstancedMesh[] };
const rows = Math.ceil(path.length / 2.5) + 1;
const y = new Float32Array(rows * 9).map((_, i) => Math.floor(i / 9) * 2.5 * 0.25);
layer.runs = [{ route, rows, y, lo: new Float32Array(rows).fill(-7), hi: new Float32Array(rows).fill(7), from: 2.5, to: path.length - 2.5, park: [] }];
layer.riderMeshes = Array.from({ length: GUEST_LOOKS }, () => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 48));

const piece = (kind: number, along: number, len: number): FunparkObstacle => {
  const { x, z } = pistePoint(route, along);
  return { cell: along, kind: kind as FunparkObstacle["kind"], x, y: along * 0.25, z, yaw: path.yaw[Math.round(along / 2.5)]!, rise: -0.25, across: 0, len, scale: 1 };
};
layer.setPark([piece(ServiceKind.FunparkKicker, 140, 7.2), piece(ServiceKind.FunparkRail, 80, 8.6)]);

const CHAIRS = 12;
const SPEED = 4;
const LENGTH = 200;
const loop = 2 * LENGTH + 10;
const place: LiftPlace = { cell: 7, slot: (k) => ({ x: 20, z: -k * 1.25 }), faceYaw: 0, off: { x: 6, z: 200 }, seats: 2, carriers: CHAIRS, cabins: false };
const crowds = new SkiCrowds(layer, () => 0);
crowds.sync([place]);
crowds.setWaiting(7, 8);

const dt = 1 / 20;
let run = 0;
let flew = 0;
let slid = 0;
let down = 0;
let lowest = Infinity;
const looks = new Set<number>();
const moved = new Set<string>();
let before = "";
for (let t = 0; t < 400; t += dt) {
  run = (run + SPEED * dt) % loop;
  const fill = crowds.isNew(7);
  for (let i = 0; i < CHAIRS; i += 1) {
    const distance = (run + (i * loop) / CHAIRS) % loop;
    crowds.approach(7, i, (loop - distance) / SPEED, (s) => ({ x: s, z: 0 }));
    if (distance < loop / CHAIRS) crowds.depart(7, i);
    if (fill && distance < LENGTH) crowds.fill(7, i);
    if (distance >= LENGTH) crowds.arrive(7, i, () => ({ x: 0, z: 200 }));
  }
  layer.update(dt);
  down += layer.arrivals.length;
  crowds.update(dt);
  const count = crowds.count(7);
  const riding = layer.ridersNow();
  for (const rider of riding) {
    looks.add(rider.look);
    if (rider.air) flew += dt;
    if (rider.slide > 1) slid += dt;
    if (rider.y > -1e8) lowest = Math.min(lowest, rider.y - Math.max(0, (path.length - 2.5 - rider.at) * 0.25));
    assert.ok(Number.isFinite(rider.y), "height is a number");
  }
  assert.equal(count.queue + count.boarding + count.seated + count.walkers + riding.length, count.size, `nobody lost at ${t.toFixed(1)} s`);
  if (t > 30) assert.ok(count.queue >= 2 && count.queue <= 20, `the line stays a line: ${count.queue}`);
  const now = JSON.stringify(count);
  if (now !== before) moved.add(now);
  before = now;
}
ok(down > 25, `guests come down again and again: ${down}`);
ok(moved.size > 10, "the line moves");
ok(looks.size === GUEST_LOOKS, "skiers and snowboarders ride");
ok(flew > 3, `kicker and rail are jumped: ${flew.toFixed(1)} s in the air`);
ok(slid > 2, `the rail is ridden: ${slid.toFixed(1)} s`);
ok(lowest > -0.6, `nobody sinks into the snow: ${lowest.toFixed(2)}`);

// A lift without an open run: they still go up, glide back to the line, and the number stays the same
const closed = new SkiCrowds({ routesOf: () => [], startOf: () => ({ x: 0, z: 0 }), spawn: () => false, arrivals: [] }, () => 0);
closed.sync([place]);
closed.setWaiting(7, 5);
for (let t = 0; t < 120; t += dt) closed.update(dt);
ok(closed.count(7).queue >= 5, "people wait there too");
closed.sync([]);
ok(closed.count(7).size === 0, "the line goes with the lift");
// A new lift beside many busy ones: people ride it as well, they do not only stand in line
{
  const busy = new SkiCrowds({ routesOf: () => [], startOf: () => ({ x: 0, z: 0 }), spawn: () => false, arrivals: [] }, () => 0);
  const lifts = Array.from({ length: 9 }, (_, n): LiftPlace => ({ ...place, cell: n + 1, carriers: 24 }));
  let phase = 0;
  const ride = (cells: LiftPlace[], seconds: number): number => {
    let riding = 0;
    for (let t = 0; t < seconds; t += 0.1) {
      phase = (phase + SPEED * 0.1) % loop;
      for (const { cell } of cells) for (let i = 0; i < 24; i += 1) {
        const distance = (phase + (i * loop) / 24) % loop;
        if (busy.isNew(cell) && distance < LENGTH) busy.fill(cell, i);
        busy.approach(cell, i, (loop - distance) / SPEED, (s) => ({ x: s, z: 0 }));
        if (distance < loop / 24) busy.depart(cell, i);
        if (distance >= LENGTH) busy.arrive(cell, i, () => ({ x: 0, z: 30 }));
      }
      busy.update(0.1);
      if (t > seconds / 2) riding = Math.max(riding, busy.count(9).seated);
    }
    return riding;
  };
  const old = lifts.slice(0, 8);
  busy.sync(old);
  for (const { cell } of old) busy.setWaiting(cell, 14);
  ride(old, 120);
  busy.sync(lifts);
  busy.setWaiting(9, 14);
  const riding = ride(lifts, 240);
  ok(riding >= 3, `the new lift carries people (${riding})`);
}

// A Schlepplift whose track turned green: those on the way arrive, the line goes home, nobody gets on. With snow they come back
{
  const quiet = { routesOf: () => [], startOf: () => ({ x: 0, z: 0 }), spawn: () => false, arrivals: [] } as unknown as ConstructorParameters<typeof SkiCrowds>[0];
  const drag = new SkiCrowds(quiet, () => 0);
  drag.sync([place]);
  let phase = 0;
  const turn = (seconds: number): number => {
    let most = 0;
    for (let t = 0; t < seconds; t += dt) {
      phase = (phase + SPEED * dt) % loop;
      for (let i = 0; i < CHAIRS; i += 1) {
        const distance = (phase + (i * loop) / CHAIRS) % loop;
        if (drag.isNew(7) && distance < LENGTH) drag.fill(7, i);
        drag.approach(7, i, (loop - distance) / SPEED, (s) => ({ x: s, z: 0 }));
        if (distance < loop / CHAIRS) drag.depart(7, i);
        if (distance >= LENGTH) drag.arrive(7, i, () => ({ x: 6, z: 20 }));
      }
      drag.update(dt);
      if (t > seconds - 30) most = Math.max(most, drag.count(7).seated);
    }
    return most;
  };
  drag.setWaiting(7, 8);
  ok(turn(150) > 0, "with snow the Schlepplift carries guests");
  drag.setWaiting(7, 0);
  const late = turn(200);
  const left = drag.count(7);
  ok(late === 0 && left.queue === 0 && left.boarding === 0 && left.size === 0, `without snow it is empty: ${late} riding, ${JSON.stringify(left)}`);
  drag.setWaiting(7, 8);
  ok(turn(200) > 0, "and fills up again with the snow");
}

console.log(`ski-guests-tests: ${checks} checks ok`);
