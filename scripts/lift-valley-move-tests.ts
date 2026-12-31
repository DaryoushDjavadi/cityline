
/** Moving the valley station of an existing lift to another free cell. */
import { applyCommand, createCity } from "../shared/src/city.ts";
import { cellCoords, cellToWorld } from "../shared/src/grid.ts";
import { parseCommand } from "../shared/src/protocol.ts";
import { isSkiLiftStationFree, orderSkiLiftStations, suggestSkiLiftPartner, validateSkiLiftRoute } from "../shared/src/ski.ts";
import { saveToCity, cityToSave } from "../shared/src/save.ts";
import { ServiceKind } from "../shared/src/types.ts";
import { reliefPlan } from "../shared/src/relief.ts";

let checks = 0;
function ok(cond: boolean, label: string): void {
  if (!cond) throw new Error("✗ " + label);
  checks += 1;
}

const city = createCity(undefined, undefined, { v: 2, biome: "alpine", seed: 77 });
city.funds = 1_000_000;
const field = reliefPlan(city.gen!, city.width, city.height)!.field;
const valleys: number[] = [];
for (let i = 0; i < field.length; i += 1) if (field[i]! > 12 && field[i]! < 24 && isSkiLiftStationFree(city, i)) valleys.push(i);
let valley = -1;
let summit = -1;
for (const share of [0.1, 0.3, 0.5, 0.7, 0.9]) {
  const start = valleys[Math.floor(valleys.length * share)]!;
  const partner = suggestSkiLiftPartner(city, start);
  if (partner === null) continue;
  const pair = orderSkiLiftStations(city, start, partner);
  const res = applyCommand(city, { type: "service", index: pair.valley, kind: ServiceKind.SkiLift, summitCell: pair.summit });
  if (res.ok) { valley = pair.valley; summit = pair.summit; break; }
}
ok(valley >= 0, "built a lift");
const runBefore = city.progress!.skiLifts![valley]!.run?.slice() ?? null;
ok(!!runBefore, "lift has a piste");

const parsed = parseCommand({ type: "liftEdit", index: valley, summitCell: summit, valleyCell: valley });
ok(parsed?.type === "liftEdit" && parsed.valleyCell === valley, "valleyCell parses");
ok(parseCommand({ type: "liftEdit", index: valley, summitCell: summit, valleyCell: -3 }) === null, "bad valleyCell refused");

const vc = cellCoords(city, valley);
let target = -1;
for (let dy = -6; dy <= 6 && target < 0; dy += 1) {
  for (let dx = -6; dx <= 6; dx += 1) {
    const x = vc.x + dx, y = vc.y + dy;
    if (x < 0 || y < 0 || x >= city.width || y >= city.height) continue;
    const cell = y * city.width + x;
    if (cell === valley || !isSkiLiftStationFree(city, cell)) continue;
    if (validateSkiLiftRoute(city, cell, summit, city.progress!.skiLifts![valley]!.nodes, valley).ok) { target = cell; break; }
  }
}
ok(target >= 0, "found a free valley spot " + target);
const moved = applyCommand(city, { type: "liftEdit", index: valley, summitCell: summit, valleyCell: target });
ok(moved.ok, "valley move accepted " + (moved.reason ?? ""));
ok(city.services[valley] !== ServiceKind.SkiLift, "old valley cleared");
ok(city.services[target] === ServiceKind.SkiLift, "new valley is the lift");
ok(city.progress!.skiLifts![target]?.summitCell === summit, "summit kept");
ok(!city.progress!.skiLifts![valley], "old key gone");
const runAfter = city.progress!.skiLifts![target]!.run;
ok(!!runAfter && runAfter.length >= 6, "piste still exists after valley move");
const loaded = saveToCity(cityToSave(city));
ok(loaded.services[target] === ServiceKind.SkiLift && loaded.progress?.skiLifts?.[target]?.summitCell === summit, "moved valley survives save");
console.log("ok", checks, "target", target, "run kept", JSON.stringify(runAfter) === JSON.stringify(runBefore));
