import assert from "node:assert/strict";
import {
  applyCommand,
  cellIndex,
  cityLedger,
  computeStats,
  constructionCapacity,
  createCity,
  goalMask,
  goalProgress,
  houseHappiness,
  houseJobsAt,
  houseUpgradesAt,
  cityToSave,
  saveToCity,
  ServiceKind,
  stepSimulation,
  Zone,
} from "../shared/src/index.ts";

const city = createCity(undefined, undefined, { seed: 42, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
city.funds = 250_000;
city.wood = 100;

// Build a clean road & two residential cottages + power/water
city.terrain.fill(0);
const roadCells = [cellIndex(city, 14, 16), cellIndex(city, 15, 16), cellIndex(city, 16, 16), cellIndex(city, 17, 16), cellIndex(city, 18, 16), cellIndex(city, 19, 16)];
assert.equal(applyCommand(city, { type: "road", cells: roadCells }).ok, true);

const homeA = cellIndex(city, 15, 15);
const homeB = cellIndex(city, 17, 15);
assert.equal(applyCommand(city, { type: "build", cells: [homeA], kind: "cottage" }).ok, true);
assert.equal(applyCommand(city, { type: "build", cells: [homeB], kind: "cottage" }).ok, true);
assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, 14, 15), kind: ServiceKind.Power }).ok, true);
assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, 16, 15), kind: ServiceKind.Water }).ok, true);
stepSimulation(city);

// 1. Before Baufirma: capacity is no_company and houseUpgrade fails cleanly
assert.equal(constructionCapacity(city).status, "no_company");
const failNoComp = applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pool" });
assert.equal(failNoComp.ok, false);
assert.equal(failNoComp.reason, "no_company");

// 2. Place Baufirma: capacity is no_workers until a worker is hired
const compCell = cellIndex(city, 18, 15);
assert.equal(applyCommand(city, { type: "service", index: compCell, kind: ServiceKind.Construction }).ok, true);
assert.equal(constructionCapacity(city).status, "no_workers");
const failNoWorkers = applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pool" });
assert.equal(failNoWorkers.ok, false);
assert.equal(failNoWorkers.reason, "no_workers");

// 3. Hire 2 workers -> ready!
assert.equal(applyCommand(city, { type: "construction", index: compCell, action: "hire" }).ok, true);
assert.equal(applyCommand(city, { type: "construction", index: compCell, action: "hire" }).ok, true);
assert.equal(constructionCapacity(city).status, "ready");
assert.equal(constructionCapacity(city).freeWorkers, 2);

// Baseline stats before upgrades
const baseStats = computeStats(city);
const baseLedger = cityLedger(city);
const baseMood = houseHappiness(city, homeA).score;

// 4. Order Pool & Solar on homeA (occupies both workers -> all_busy)
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pool" }).ok, true);
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "solar" }).ok, true);
assert.equal(constructionCapacity(city).status, "all_busy");
assert.equal(houseJobsAt(city, homeA).length, 2);
const failBusy = applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pavilion" });
assert.equal(failBusy.ok, false);
assert.equal(failBusy.reason, "all_busy");

// Step simulation until both complete (max 18 ticks)
for (let i = 0; i < 20; i += 1) stepSimulation(city);
assert.equal(houseJobsAt(city, homeA).length, 0);
assert.deepEqual([...houseUpgradesAt(city, homeA)].sort(), ["pool", "solar"]);

// Order Greenhouse, Pavilion, Garage as well
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "greenhouse" }).ok, true);
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pavilion" }).ok, true);
for (let i = 0; i < 18; i += 1) stepSimulation(city);
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "garage" }).ok, true);
for (let i = 0; i < 15; i += 1) stepSimulation(city);
assert.equal(houseUpgradesAt(city, homeA).length, 5);

// 5. Verify real bonuses
const afterStats = computeStats(city);
const afterLedger = cityLedger(city);
const afterMood = houseHappiness(city, homeA).score;
assert.ok(afterStats.powerCapacity >= baseStats.powerCapacity + 4, "Solar should add +4 power capacity");
assert.ok(afterStats.foodCapacity >= baseStats.foodCapacity + 2, "Greenhouse should add +2 food capacity");
assert.ok(afterLedger.income > baseLedger.income, "House upgrades should increase city tax/rent income");
assert.ok(afterMood > baseMood, "House upgrades should increase house happiness");

// 6. Verify new quests (4096 police, 8192 logistics+driver, 16384 construction+worker, 32768 house upgrade)
assert.notEqual(goalMask(city) & 16384, 0, "Baufirma quest bit 16384 should be satisfied");
assert.notEqual(goalMask(city) & 32768, 0, "House upgrade quest bit 32768 should be satisfied");
assert.equal(goalMask(city) & 4096, 0, "Police quest bit 4096 not yet done");
assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, 19, 15), kind: ServiceKind.Police }).ok, true);
assert.notEqual(goalMask(city) & 4096, 0, "Police quest bit 4096 should be satisfied");

const depotCell = cellIndex(city, 16, 17);
assert.equal(applyCommand(city, { type: "service", index: depotCell, kind: ServiceKind.Logistics }).ok, true);
assert.equal(applyCommand(city, { type: "logistics", index: depotCell, action: "hire" }).ok, true);
assert.notEqual(goalMask(city) & 8192, 0, "Logistics quest bit 8192 should be satisfied");
assert.equal(goalProgress(city, 32768).ratio, 1);

// 7. Save & Reload round-trip preserves Baufirma workers & all 5 house upgrades
const raw = cityToSave(city, "Teststadt");
const restored = saveToCity(JSON.parse(JSON.stringify(raw)));
assert.ok(restored, "Save should parse cleanly");
assert.equal(houseUpgradesAt(restored!, homeA).length, 5, "Upgrades should survive save/load");
assert.equal(constructionCapacity(restored!).totalWorkers, 2, "Workers should survive save/load");

console.log("ALL CONSTRUCTION, UPGRADE & QUEST TESTS PASSED!");
