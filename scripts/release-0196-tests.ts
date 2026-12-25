/**
 * Release 0.196.0 regression tests:
 *  - Monorail & Haltestelle removed from buildMenu categories
 *  - Legacy saves with monorail tracks/stations load cleanly with rail stripped & city intact
 *  - Utility vehicles carry util- IDs and non-family metadata
 */
import { applyCommand, createCity } from "../shared/src/city.ts";
import { cellIndex, GRID_SIZE } from "../shared/src/grid.ts";
import { streetCars } from "../shared/src/people.ts";
import { cityToSave, saveToCity } from "../shared/src/save.ts";
import { ServiceKind, Zone } from "../shared/src/types.ts";
import { BUILD_MENU } from "../client/src/ui/buildMenu.ts";

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error("FAIL: " + msg);
}

// 1. Build menu has zero monorail tools
const allTools = BUILD_MENU.flatMap((c) => c.items.map((i) => i.tool));
assert(!allTools.includes("rail"), "rail still in buildMenu");
assert(!allTools.includes("railstation"), "railstation still in buildMenu");
assert(!allTools.includes("railerase"), "railerase still in buildMenu");

// 2. Legacy save with monorail track & station loads cleanly with rail stripped and city intact
const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 42, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
city.terrain.fill(0);
city.funds = 100_000;
const road = [cellIndex(city, 10, 10), cellIndex(city, 11, 10), cellIndex(city, 12, 10)];
assert(applyCommand(city, { type: "road", cells: road }).ok, "road");
const track = [cellIndex(city, 10, 12), cellIndex(city, 11, 12), cellIndex(city, 12, 12)];
assert(applyCommand(city, { type: "rail", cells: track }).ok, "legacy rail");
assert(applyCommand(city, { type: "station", index: track[1]! }).ok, "legacy station");
const saved = cityToSave(city, "legacy-rail-test");
const loaded = saveToCity(saved);
assert(loaded !== null, "saveToCity returned null");
assert(loaded!.rail.every((v) => v === 0), "legacy monorail was not stripped on load");
assert(loaded!.roads[road[0]!] !== 0 && loaded!.roads[road[2]!] !== 0, "roads lost on load");

// 3. Utility vehicles have util- IDs and clean non-family labels
for (let x = 8; x <= 15; x += 1) {
  const c = cellIndex(city, x, 9);
  city.zones[c] = x % 2 === 0 ? Zone.Commercial : Zone.Industrial;
  city.levels[c] = 2;
  city.utility[c] = 3;
}
const harborCell = cellIndex(city, 16, 9);
city.services[harborCell] = ServiceKind.Harbor;
city.utility[harborCell] = 3;
city.tick = 40;
const cars = streetCars(city, 40);
const utilCars = cars.filter((c) => c.id.startsWith("util-"));
assert(utilCars.length > 0, "expected utility vehicles around active commercial/harbor cells");
for (const u of utilCars) {
  assert(!u.surname.startsWith("Familie "), "utility surname should not start with Familie");
  assert(u.label.length > 0, "utility label missing");
}

console.log(`release-0196-tests ok (0 monorail tools, legacy save stripped, ${utilCars.length} utility cars checked)`);
