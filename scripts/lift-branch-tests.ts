/** Lifts that branch off at an intermediate station: place, mark, saving, changing over, tearing down. npx tsx scripts/lift-branch-tests.ts */
import {
  applyCommand, branchDock, cellCoords, cellToWorld, cityToSave, computeSkiRunRoute, createCity, distanceToLiftLine, isSkiLiftStationFree, liftBranches, liftJoint, liftMids,
  liftEditCost, liftTransfers, midStationNear, skiSpanRoute, validateSkiLiftRoute, orderSkiLiftStations, parseCommand, pickCityRay, reliefPlan, saveToCity, ServiceKind, suggestSkiLiftPartner, validateSkiLiftSpan, type Command,
} from "../shared/src/index.ts";
import { LiftBuilder } from "../client/src/ui/liftBuilder.ts";
import { RopeLine } from "../client/src/render/skiLiftModels.ts";

let checks = 0;
const ok = (yes: unknown, what: string): void => {
  checks += 1;
  if (!yes) throw new Error(what);
};
let built = 0;
let second = 0;
let longer = 0;
for (const seed of [77, 3]) {
  const city = createCity(undefined, undefined, { v: 3, biome: "alpine", seed });
  city.funds = 5_000_000;
  const run = (raw: Command) => applyCommand(city, parseCommand(raw)!);
  const spot = (cell: number) => { const c = cellCoords(city, cell); return cellToWorld(city, c.x, c.y); };
  const field = reliefPlan(city.gen!, city.width, city.height).field;
  const starts = field.reduce<number[]>((all, h, i) => (h > 8 && h < 24 && isSkiLiftStationFree(city, i) ? [...all, i] : all), []);
  for (const share of [0.15, 0.35, 0.55, 0.75, 0.95]) {
    const start = starts[Math.floor(starts.length * share)]!;
    const partner = suggestSkiLiftPartner(city, start);
    if (partner === null) continue;
    const { valley, summit } = orderSkiLiftStations(city, start, partner);
    if (!run({ type: "service", index: valley, kind: ServiceKind.SkiLift, summitCell: summit }).ok) continue;
    const auto = new RopeLine(city, computeSkiRunRoute(city, valley)).toNodes();
    // The editor only offers places that really work, and towers follow when the lift goes on to another summit
    const flat = (nodes: Array<{ x: number; z: number; type: number }> | null): number[] | null => nodes?.flatMap((n) => [n.x, n.z, n.type]) ?? null;
    const towers = (from: number, to: number) => { const n = new RopeLine(city, skiSpanRoute(city, from, to)).toNodes(); return Array.from({ length: n.length / 3 }, (_, k) => ({ x: n[k * 3]!, z: n[k * 3 + 1]!, type: 0 })); };
    const check = (draft: { summitCell: number; nodes: never }) => { const v = validateSkiLiftRoute(city, valley, draft.summitCell, flat(draft.nodes), valley); return { ...v, cost: v.ok ? liftEditCost(city, valley, draft.summitCell, flat(draft.nodes), valley) : 0 }; };
    const editor = new LiftBuilder() as unknown as { host: unknown; draft: { summitCell: number; nodes: Array<{ x: number; z: number; type: number }> | null }; seededNodes: unknown; chosen: unknown; findPlaces(): Array<{ draft: { summitCell: number; nodes: Array<{ type: number }> }; index: number }>; extendTo(cell: number): void };
    editor.host = { valleyCell: valley, cellWorld: spot, towers, validate: check };
    editor.draft = { summitCell: summit, nodes: null };
    editor.seededNodes = towers(valley, summit);
    for (const place of editor.findPlaces()) {
      ok(place.draft.nodes[place.index]!.type === 1, "a marked place becomes a station");
      ok(check(place.draft as never).ok, "a station fits at every marked place");
    }
    const top = cellCoords(city, summit);
    for (let turn = 0; turn < 24 && editor.draft.summitCell === summit; turn += 1) {
      const x = top.x + Math.round(Math.cos(turn * 0.26) * 12);
      const y = top.y + Math.round(Math.sin(turn * 0.26) * 12);
      if (x < 0 || y < 0 || x >= city.width || y >= city.height) continue;
      editor.extendTo(y * city.width + x);
    }
    if (editor.draft.summitCell !== summit) {
      longer += 1;
      ok(check(editor.draft as never).ok && editor.draft.nodes!.some((n) => n.type === 1 && Math.hypot(n.x - spot(summit).x, n.z - spot(summit).z) < 0.1), "the old summit becomes a station");
      ok(editor.draft.nodes!.at(-1)!.type === 0, "the new part gets towers");
    }
    // The first tower that may become an intermediate station
    let edited = false;
    for (let i = 3; i < auto.length && !edited; i += 3) edited = run({ type: "liftEdit", index: valley, summitCell: summit, nodes: auto.map((n, k) => (k === i + 2 ? 1 : n)) }).ok;
    const mid = liftMids(city, valley)[0];
    if (!mid) continue;
    ok(liftTransfers(city, valley, mid.x, mid.z).length === 0, "nothing to change to without a branch");
    const c = cellCoords(city, mid.cell);
    const goals: number[] = [];
    for (let y = Math.max(0, c.y - 30); y < Math.min(city.height, c.y + 30); y += 3) for (let x = Math.max(0, c.x - 30); x < Math.min(city.width, c.x + 30); x += 3) if (Math.hypot(x - c.x, y - c.y) > 8) goals.push(y * city.width + x);
    for (const goal of goals) {
      if (!isSkiLiftStationFree(city, goal)) continue;
      const before = liftBranches(city, valley).length;
      const dock = branchDock(city, mid, goal);
      if (before >= 2) { ok(dock === null, "no third branch at one station"); break; }
      if (dock === null) continue;
      const pair = orderSkiLiftStations(city, dock, goal);
      if (!validateSkiLiftSpan(city, pair.valley, pair.summit).ok) continue;
      const at = spot(dock);
      ok(distanceToLiftLine(computeSkiRunRoute(city, valley), at.x, at.z) >= 7, "the docked station leaves room for the chairs of the other lift");
      ok(midStationNear(city, dock)?.lift === valley, "it stands beside the intermediate station");
      ok(run({ type: "service", index: pair.valley, kind: ServiceKind.SkiLift, summitCell: pair.summit, branch: true }).ok, "a branch can be built");
      const joint = liftJoint(city, pair.valley);
      ok(joint?.mid.lift === valley && liftBranches(city, valley).length === before + 1, "it knows where it branches off");
      const there = liftTransfers(city, valley, mid.x, mid.z).some((to) => to.lift === pair.valley);
      ok(there === (joint!.end === "valley"), "one can change to it, if it starts here");
      const home = liftTransfers(city, pair.valley, at.x, at.z).find((to) => to.lift === valley);
      ok(home?.at && Math.hypot(home.at.x - mid.x, home.at.z - mid.z) < 0.1, "and back to the first lift at its intermediate station");
      const shape = new RopeLine(city, computeSkiRunRoute(city, pair.valley)).geometry(0);
      ok(Array.from(shape.getAttribute("position").array).every(Number.isFinite), "the footbridge has a proper shape");
      built += 1;
      if (before === 1) second += 1;
    }
    if (liftBranches(city, valley).length === 0) continue;
    const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Test"))))!;
    ok(liftBranches(loaded, valley).length === liftBranches(city, valley).length, "branches survive saving");
    const hit = pickCityRay(city, { x: mid.x, y: 200, z: mid.z }, { x: 0, y: -1, z: 0 }, "inspect");
    ok(hit?.kind === "building" && hit.index === valley, "a click on the intermediate station means its lift");
    const branch = liftBranches(city, valley)[0]!.branch;
    ok(run({ type: "bulldoze", cells: [valley] }).ok, "the first lift can be torn down");
    ok(city.services[branch] === ServiceKind.SkiLift && city.progress!.skiLifts![branch] && liftJoint(city, branch) === null, "its branch stays as a normal lift");
  }
  // The mark is no free pass: without an intermediate station beside it, it is dropped
  const lone = starts.find((cell) => isSkiLiftStationFree(city, cell) && !midStationNear(city, cell, 80) && suggestSkiLiftPartner(city, cell) !== null)!;
  const pair = orderSkiLiftStations(city, lone, suggestSkiLiftPartner(city, lone)!);
  if (!midStationNear(city, pair.summit, 80) && !midStationNear(city, pair.valley, 80) && run({ type: "service", index: pair.valley, kind: ServiceKind.SkiLift, summitCell: pair.summit, branch: true }).ok) ok(!city.progress!.skiLifts![pair.valley]!.branch, "no branch without an intermediate station");
}
ok(built >= 4 && second >= 1, `branches were built (${built}, second ones ${second})`);
ok(longer >= 2, `lifts were extended (${longer})`);
console.log(`lift-branch-tests: ${checks} checks ok, ${built} branches`);
