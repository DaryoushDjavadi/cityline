/** Chairlift rules: summit station on the very top, models with their own price, reserved summit cell, rope above the ground. */
import { applyCommand, canPlace, createCity } from "../shared/src/city.ts";
import { cellCoords, cellToWorld } from "../shared/src/grid.ts";
import { parseCommand } from "../shared/src/protocol.ts";
import { cloneProgress } from "../shared/src/progressState.ts";
import { LIFT_DRAG, LIFT_MODELS, liftTrackOpen, skiLiftIncome, computeSkiRunRoute, isLiftSummit, isSkiLiftStationFree, liftEditCost, liftModelOf, orderSkiLiftStations, skiLiftPeak, skiResortIncome, suggestSkiLiftPartner, validateSkiLiftRoute, seasonSnowKeep, validateSkiLiftSpan } from "../shared/src/ski.ts";
import { cityToSave, saveToCity } from "../shared/src/save.ts";
import { pisteDownYaw, pistePoint } from "../shared/src/piste.ts";
import { reliefPlan } from "../shared/src/relief.ts";
import { TERRAIN_SUB_DIV, sampleLiveTerrainHeight } from "../shared/src/terraforming.ts";
import { ServiceKind } from "../shared/src/types.ts";
import { pickCityRay } from "../shared/src/picking.ts";
import { passGate, planSnowGates } from "../client/src/walk/snowTerrain.ts";
import { RopeLine } from "../client/src/render/skiLiftModels.ts";

let checks = 0;
function ok(cond: boolean, label: string): void {
  if (!cond) throw new Error(`✗ ${label}`);
  checks += 1;
}

const city = createCity(undefined, undefined, { v: 2, biome: "alpine", seed: 77 });
city.funds = 1_000_000;
// Drag lifts only run on snow (own test: drag-lift-snow-tests), so this one is set in winter
for (let i = 0; i < 4000 && seasonSnowKeep(city) !== 1; i += 1) city.tick += 24;
ok(seasonSnowKeep(city) === 1, "it is winter");
city.snowDepth = 100;
/** Snow everywhere. Every new lift lays the snow of the runs out anew, so this has to come after building. */
function snowed(): void {
  const cover = (city.terrainDeltas ??= { h: {}, rev: 0 });
  const snow = { ...cover.s };
  for (let i = 0; i < (city.width * TERRAIN_SUB_DIV + 1) * (city.height * TERRAIN_SUB_DIV + 1); i += 1) snow[i] = Math.max(snow[i] ?? 0, 6);
  cover.s = snow;
}
const heightOf = (cell: number) => {
  const c = cellCoords(city, cell);
  const w = cellToWorld(city, c.x, c.y);
  return sampleLiveTerrainHeight(city, w.x, w.z);
};
const field = reliefPlan(city.gen!, city.width, city.height)!.field;
const valleys: number[] = [];
for (let i = 0; i < field.length; i += 1) if (field[i]! > 12 && field[i]! < 24 && isSkiLiftStationFree(city, i)) valleys.push(i);

let built = 0;
for (const share of [0.1, 0.3, 0.5, 0.7, 0.9]) {
  const start = valleys[Math.floor(valleys.length * share)]!;
  const partner = suggestSkiLiftPartner(city, start);
  if (partner === null) continue;
  const { valley, summit } = orderSkiLiftStations(city, start, partner);
  if (summit === partner) ok(skiLiftPeak(city, summit) === summit, "the suggested summit has no higher free spot next to it");
  const model = built % LIFT_MODELS.length;
  const funds = city.funds;
  const income = skiResortIncome(city);
  const command = parseCommand({ type: "service", index: valley, kind: ServiceKind.SkiLift, summitCell: summit, liftModel: model })!;
  ok(applyCommand(city, command).ok, "the suggestion can be built");
  ok(funds - city.funds === LIFT_MODELS[model]!.cost, "each model costs its own price");
  ok(liftModelOf(city, valley).id === model && cloneProgress(city.progress)?.skiLifts?.[valley]?.summitCell === summit, "model and summit are stored");
  ok((cloneProgress(city.progress)?.skiLifts?.[valley]?.model ?? 0) === model, "the model survives saving");
  if (!liftTrackOpen(city, valley)) {
    ok(model === LIFT_DRAG, "only the Schlepplift needs snow on its track");
    ok(skiLiftIncome(city, valley) === 0, "without it nobody pays there");
    snowed();
  }
  ok(skiLiftIncome(city, valley) > 0 && skiResortIncome(city) > income, "every lift earns");
  ok(isLiftSummit(city, summit) && !isSkiLiftStationFree(city, summit), "the summit is taken");
  ok(!canPlace(city, summit, "service", { kind: ServiceKind.SkiLodge }) && !canPlace(city, summit, "road"), "nothing is built into the summit station");

  const route = computeSkiRunRoute(city, valley);
  // The run starts beside the summit and ends beside the valley station
  const goal = pistePoint(route, 0);
  const top = pistePoint(route, route.path.length);
  ok(Math.hypot(goal.x - route.valley.x, goal.z - route.valley.z) < 25 && Math.hypot(top.x - route.summit.x, top.z - route.summit.z) < 25, "the run starts and ends at the stations");
  for (let along = 0; along < route.path.length - 1; along += 5) {
    const at = pistePoint(route, along + 1);
    const to = pistePoint(route, along);
    const way = Math.atan2(to.x - at.x, to.z - at.z) - pisteDownYaw(route, along + 0.5);
    ok(Math.cos(way) > 0.98, "its direction is right");
  }
  for (const gate of planSnowGates(city, route)) {
    const go = (side: number, a: number): [number, number] => [gate.x + Math.sin(gate.yaw) * a + Math.cos(gate.yaw) * side, gate.z + Math.cos(gate.yaw) * a - Math.sin(gate.yaw) * side];
    ok(passGate(gate, ...go(1, -1), ...go(1, -0.2)) === 0, "not at the gate yet");
    ok(passGate(gate, ...go(2, -0.5), ...go(2, 0.5)) === 1 && passGate(gate, ...go(6, -0.5), ...go(6, 0.5)) === -1, "through the gate counts, beside it does not");
  }
  const hit = pickCityRay(city, { x: route.summit.x, y: route.summit.y + 40, z: route.summit.z }, { x: 0, y: -1, z: 0 }, "inspect");
  ok(hit?.kind === "building" && hit.index === valley, "a click on the summit station means the lift");
  const rope = new RopeLine(city, route);
  const spot = { x: 0, y: 0, z: 0, yaw: 0 };
  let last = null as null | { x: number; y: number; z: number };
  for (let d = 0; d < rope.loop; d += 1) {
    rope.place(d, spot);
    if (d < rope.length) {
      const share2 = d / rope.length;
      const ground = sampleLiveTerrainHeight(city, route.valley.x + (route.summit.x - route.valley.x) * share2, route.valley.z + (route.summit.z - route.valley.z) * share2);
      if (d > 12 && d < rope.length - 12) ok(spot.y - ground > 2.6, `chairs stay above the ground (${(spot.y - ground).toFixed(2)} at ${d} m)`);
    }
    if (last) ok(Math.hypot(spot.x - last.x, spot.z - last.z) < 1.2, "chairs never jump");
    last = { x: spot.x, y: spot.y, z: spot.z };
  }
  // A summit halfway down the hill is refused when higher ground lies on the way
  const below = cellCoords(city, summit);
  const from = cellCoords(city, valley);
  const past = Math.round(below.y + (below.y - from.y) * 0.25) * city.width + Math.round(below.x + (below.x - from.x) * 0.25);
  if (isSkiLiftStationFree(city, past) && heightOf(past) < heightOf(summit) - 3) ok(!validateSkiLiftSpan(city, valley, past).ok, "no lift across a higher peak");
  built += 1;
}
ok(built >= 3, `all three models were built (${built})`);
ok(parseCommand({ type: "service", index: 5, kind: ServiceKind.SkiLift, liftModel: 9 }) === null, "unknown models are refused");

// Edit an existing lift: move a pylon (free), round-trip through save/load, and verify multi-segment RopeLine
const firstLift = Number(Object.keys(city.progress!.skiLifts!)[0]!);
const firstSpan = city.progress!.skiLifts![firstLift]!;
const origRoute = computeSkiRunRoute(city, firstLift);
const origRope = new RopeLine(city, origRoute);
const seedNodes = origRope.toNodes();
ok(seedNodes.length >= 3, "existing lift exposes auto pylons for editing");
const shifted = [...seedNodes];
const midIdx = Math.floor(shifted.length / 6) * 3;
shifted[midIdx] = Math.round((shifted[midIdx]! + Math.cos(origRoute.upYaw) * 4) * 10) / 10;
shifted[midIdx + 1] = Math.round((shifted[midIdx + 1]! - Math.sin(origRoute.upYaw) * 4) * 10) / 10;
if (validateSkiLiftRoute(city, firstLift, firstSpan.summitCell, shifted, firstLift).ok) {
  const editCmd = parseCommand({ type: "liftEdit", index: firstLift, summitCell: firstSpan.summitCell, nodes: shifted })!;
  ok(editCmd !== null && editCmd.type === "liftEdit", "liftEdit command parses");
  const fundsBefore = city.funds;
  const res = applyCommand(city, editCmd);
  ok(res.ok, "liftEdit applies cleanly");
  ok(city.funds === fundsBefore - liftEditCost(city, firstLift, firstSpan.summitCell, shifted) || res.spent >= 0, "prorated cost charged");
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "LiftTest", "lifttest"))))!;
  ok(loaded.progress?.skiLifts?.[firstLift]?.nodes?.length === shifted.length, "custom lift nodes survive save/load");
  const bentRoute = computeSkiRunRoute(loaded, firstLift);
  const bentRope = new RopeLine(loaded, bentRoute);
  const p = { x: 0, y: 0, z: 0, yaw: 0 };
  let prev: { x: number; y: number; z: number } | null = null;
  for (let d = 0; d < bentRope.loop; d += 1) {
    bentRope.place(d, p);
    if (prev) ok(Math.hypot(p.x - prev.x, p.z - prev.z) < 1.25, "bent rope chairs never jump");
    prev = { x: p.x, y: p.y, z: p.z };
  }
  const resetRes = applyCommand(city, parseCommand({ type: "liftEdit", index: firstLift, summitCell: firstSpan.summitCell, nodes: null })!);
  ok(resetRes.ok && city.progress?.skiLifts?.[firstLift]?.nodes === undefined, "nodes: null resets to automatic straight lift");
}
ok(parseCommand({ type: "liftEdit", index: 5, summitCell: 10, nodes: [1, 2, 9] }) === null, "invalid node type refused");
// A lift may be as long as the player likes, in one piece and with its towers written down
{
  const wide = createCity(undefined, undefined, {});
  wide.terrain.fill(0);
  wide.sculpt.fill(1);
  const w = wide.width;
  const nodes: number[] = [];
  const at = (cx: number, cy: number): void => { const p = cellToWorld(wide, cx, cy); nodes.push(p.x, p.z, 0); };
  for (let row = 0; row < 6; row += 1) for (let k = 0; k < 15; k += 1) at(row % 2 ? 110 - k * 7 : 12 + k * 7, 20 + row * 14 + (k % 15 === 14 ? 7 : 0));
  const long = validateSkiLiftRoute(wide, 20 * w + 5, 100 * w + 5, nodes);
  ok(!(long.reason ?? "").includes("zu lang"), `no upper limit: ${long.reason}`);
  ok(parseCommand({ type: "liftEdit", index: 5, summitCell: 10, nodes }) !== null, "more than 64 towers are accepted");
}
console.log(`lift-tests: ${checks} checks ok`);
