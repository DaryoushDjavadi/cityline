/** Names and colours of lifts, and the boards beside the runs. */
import assert from "node:assert/strict";
import { ServiceKind, SHOW_TOWNS, applyCommand, cellsWith, parseCommand, cloneProgress, computeSkiRunRoute, createShowTown, liftLabel, RUN_BOARDS, runBoards, runIsSmooth, pistePoint, pisteNear } from "../shared/src/index.ts";

const say = (raw: unknown) => parseCommand(raw)!;
let boards = 0;
for (const info of SHOW_TOWNS) {
  const city = createShowTown(info.id);
  if (!city) continue;
  const lifts = cellsWith(city.services, ServiceKind.SkiLift);
  if (lifts.length === 0) continue;
  const lift = lifts[0]!;
  assert.equal(liftLabel(city, lift), "Lift 1");
  assert.ok(applyCommand(city, say({ type: "liftStyle", index: lift, name: "  Gams\n <b>bahn und noch viel mehr  ", color: 3 })).ok);
  const name = city.progress!.skiLifts![lift]!.name!;
  assert.ok(name.length <= 20 && !/[<>\n]/.test(name), name);
  assert.equal(liftLabel(city, lift), name);
  const saved = cloneProgress(JSON.parse(JSON.stringify(city.progress)))!.skiLifts![lift]!;
  assert.equal(saved.name, name);
  assert.equal(saved.color, 3);
  assert.ok(applyCommand(city, say({ type: "liftStyle", index: lift, name: "", color: 0 })).ok);
  assert.equal(city.progress!.skiLifts![lift]!.name, undefined);
  assert.equal(city.progress!.skiLifts![lift]!.color, undefined);
  assert.equal(applyCommand(city, say({ type: "liftStyle", index: 0, name: "x" })).ok, false);
  const routes = lifts.map((cell) => computeSkiRunRoute(city, cell, true));
  for (const route of routes) {
    const t = performance.now();
    const there = runBoards(city, route, routes);
    console.log(info.id, route.liftCell, `${there.reduce((a, b) => a + b, 0)}/${there.length} boards, ${(performance.now() - t).toFixed(1)} ms`);
    there.forEach((on, i) => {
      if (!on) return;
      boards += 1;
      const at = pistePoint(route, ((i >> 1) + 0.5) * RUN_BOARDS.step, (i % 2 ? 1 : -1) * RUN_BOARDS.side);
      for (const other of routes) assert.ok(pisteNear(other, at.x, at.z).dist > RUN_BOARDS.side - 1, "no board on a run");
    });
  }
}
// Two runs laid across each other: both stay open where they meet, and have boards elsewhere
{
  const city = createShowTown("schau-gipfelbach")!;
  const [a, b] = cellsWith(city.services, ServiceKind.SkiLift);
  const mid = pistePoint(computeSkiRunRoute(city, a!, true), 180);
  const run = city.progress!.skiLifts![b!]!.run!;
  city.progress!.skiLifts![b!]!.run = [run[0]!, run[1]!, 0, mid.x, mid.z, 0, ...run.slice(-3)];
  const routes = [a!, b!].map((cell) => computeSkiRunRoute(city, cell, true));
  assert.ok(pisteNear(routes[1]!, mid.x, mid.z).dist < 4, "they cross");
  routes.forEach((route, k) => {
    const there = runBoards(city, route, routes);
    assert.ok(there.some(Boolean));
    there.forEach((on, i) => {
      if (!on) return;
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const at = pistePoint(route, ((i >> 1) + t) * RUN_BOARDS.step, (i % 2 ? 1 : -1) * RUN_BOARDS.side);
        assert.ok(pisteNear(routes[1 - k]!, at.x, at.z).dist > RUN_BOARDS.side - 0.5, "a board across the other run");
      }
    });
  });
}
// Bends too tight to ride are rounded off, lines that turn back on the spot are refused, planned runs stay as they are
assert.ok(runIsSmooth([0, 0, 0, 40, 50, 0, -40, 55, 0, 0, 120, 0]));
assert.equal(runIsSmooth([0, 0, 0, 0, 60, 0, 5, 20, 0, 0, 120, 0]), false);
{
  const city = createShowTown("schau-gipfelbach")!;
  for (const cell of cellsWith(city.services, ServiceKind.SkiLift)) assert.ok(runIsSmooth(city.progress!.skiLifts![cell]!.run!));
}
assert.ok(boards > 100);
assert.equal(parseCommand({ type: "liftStyle", index: 4, color: 99 }), null);
console.log("ok");
